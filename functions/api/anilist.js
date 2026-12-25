// Cloudflare Pages Function: /api/anilist
// Hardened, read-only allowlisted AniList GraphQL proxy for user "drynfr" (userId: 5307703).
// Combines stats, 5 newest ANIME_LIST activities, KV-curated favorites, and Ongoing/Watching lists.
// Protected by per-IP rate limit + canonical Edge Cache (caches.default) + KV stale-while-error cache (20m fresh / 60m stale).

import {
  checkIpBurstLimit,
  handleOptionsPreflight,
  jsonResponse,
  methodNotAllowed,
  sanitizeCleanText,
  sanitizeHttpsUrl,
} from '../../lib/backend/security.js';

const ALLOWED_METHODS = 'GET, HEAD, OPTIONS';
const DEFAULT_FAV_IDS = [108465, 20954, 5081, 9253, 107871];
const ANILIST_USER = 'drynfr';
const ANILIST_USER_ID = 5307703;
const FRESH_TTL_SEC = 1200; // 20 minutes (within 15-30 min window)
const STALE_KV_TTL_SEC = 3600; // 60 minutes stale fallback on upstream 429/5xx

const ALLOWLISTED_ANILIST_QUERY = `query ($userName: String, $userId: Int, $ids: [Int]) {
  User(name: $userName) {
    statistics {
      anime {
        count
        episodesWatched
        meanScore
        statuses { status count }
      }
    }
  }
  activitiesPage: Page(perPage: 5) {
    activities(userId: $userId, type: ANIME_LIST, sort: ID_DESC) {
      ... on ListActivity {
        id
        status
        progress
        createdAt
        siteUrl
        media {
          id
          siteUrl
          title { userPreferred english romaji }
          coverImage { medium large }
        }
      }
    }
  }
  Page(perPage: 25) {
    media(id_in: $ids, type: ANIME) {
      id
      siteUrl
      seasonYear
      episodes
      title { userPreferred english romaji }
      coverImage { extraLarge large color }
    }
  }
  MediaListCollection(userName: $userName, type: ANIME, status: CURRENT) {
    lists {
      name
      entries {
        progress
        score
        media {
          id
          siteUrl
          seasonYear
          episodes
          title { userPreferred english romaji }
          coverImage { extraLarge large color }
        }
      }
    }
  }
}`;

function sanitizeHexColor(raw, fallback = '#222227') {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function parseFavoriteIds(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_FAV_IDS;
    const seen = new Set();
    const valid = [];
    for (const item of parsed) {
      const n = Number(item);
      if (Number.isInteger(n) && n > 0 && n <= 9_999_999 && !seen.has(n)) {
        seen.add(n);
        valid.push(n);
        if (valid.length >= 25) break;
      }
    }
    return valid.length > 0 ? valid : DEFAULT_FAV_IDS;
  } catch {
    return DEFAULT_FAV_IDS;
  }
}

function sliceForScope(payload, scope) {
  if (scope === 'home') {
    return {
      stats: payload.stats,
      activities: payload.activities,
    };
  }
  return payload;
}

function transformAniListPayload(json, favIds) {
  const aStats = json?.data?.User?.statistics?.anime;
  const curStatus = (aStats?.statuses || []).find((s) => s?.status === 'CURRENT');

  const mediaMap = new Map();
  for (const m of json?.data?.Page?.media || []) {
    if (!m || !Number.isInteger(m.id)) continue;
    const rawTitle = m.title?.english || m.title?.userPreferred || m.title?.romaji || 'Untitled';
    mediaMap.set(m.id, {
      id: m.id,
      title: sanitizeCleanText(rawTitle, { singleLine: true }).slice(0, 160),
      cover: sanitizeHttpsUrl(m.coverImage?.extraLarge || m.coverImage?.large || ''),
      year: Number.isInteger(m.seasonYear) ? m.seasonYear : null,
      episodes: Number.isInteger(m.episodes) ? m.episodes : null,
      progress: 0,
      score: 0,
      siteUrl: sanitizeHttpsUrl(m.siteUrl, `https://anilist.co/anime/${m.id}`),
      accent: sanitizeHexColor(m.coverImage?.color, '#222227'),
    });
  }

  const mapEntries = (entries) =>
    (entries || [])
      .filter((e) => e && e.media && Number.isInteger(e.media.id))
      .map((e) => {
        const rawTitle =
          e.media.title?.english || e.media.title?.userPreferred || e.media.title?.romaji || 'Untitled';
        return {
          id: e.media.id,
          title: sanitizeCleanText(rawTitle, { singleLine: true }).slice(0, 160),
          cover: sanitizeHttpsUrl(e.media.coverImage?.extraLarge || e.media.coverImage?.large || ''),
          year: Number.isInteger(e.media.seasonYear) ? e.media.seasonYear : null,
          episodes: Number.isInteger(e.media.episodes) ? e.media.episodes : null,
          progress: Number.isFinite(Number(e.progress)) ? Math.max(0, Number(e.progress)) : 0,
          score: Number.isFinite(Number(e.score)) ? Math.max(0, Number(e.score)) : 0,
          siteUrl: sanitizeHttpsUrl(e.media.siteUrl, `https://anilist.co/anime/${e.media.id}`),
          accent: sanitizeHexColor(e.media.coverImage?.color, '#222227'),
        };
      })
      .sort((a, b) => {
        const scoreA = a.score > 0 ? a.score : 0;
        const scoreB = b.score > 0 ? b.score : 0;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return a.title.localeCompare(b.title, 'en', { sensitivity: 'base' });
      });

  const lists = json?.data?.MediaListCollection?.lists || [];
  const ongoing = lists.find((l) => l?.name?.toLowerCase() === 'ongoing');
  const watching = lists.find((l) => l?.name?.toLowerCase() === 'watching');

  const activities = (json?.data?.activitiesPage?.activities || [])
    .filter((x) => x && x.media && Number.isInteger(x.media.id))
    .slice(0, 5)
    .map((x) => {
      const rawTitle =
        x.media.title?.userPreferred || x.media.title?.english || x.media.title?.romaji || 'Untitled';
      return {
        id: Number.isInteger(x.id) ? x.id : 0,
        status: sanitizeCleanText(x.status || '', { singleLine: true }).slice(0, 48),
        progress: x.progress ? sanitizeCleanText(String(x.progress), { singleLine: true }).slice(0, 32) : null,
        createdAt: Number.isInteger(x.createdAt) ? x.createdAt : 0,
        siteUrl: sanitizeHttpsUrl(
          x.siteUrl || x.media.siteUrl,
          `https://anilist.co/anime/${x.media.id}`
        ),
        title: sanitizeCleanText(rawTitle, { singleLine: true }).slice(0, 160),
        cover: sanitizeHttpsUrl(x.media.coverImage?.medium || x.media.coverImage?.large || ''),
      };
    });

  return {
    stats: aStats
      ? {
          count: Number(aStats.count) || 0,
          episodesWatched: Number(aStats.episodesWatched) || 0,
          meanScore: Number(aStats.meanScore) || 0,
          watchingCount: curStatus ? Number(curStatus.count) || 0 : 0,
        }
      : null,
    activities,
    favorites: favIds.map((id) => mediaMap.get(id)).filter(Boolean),
    ongoing: mapEntries(ongoing?.entries),
    watching: mapEntries(watching?.entries),
  };
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return handleOptionsPreflight(request, env, ALLOWED_METHODS);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return methodNotAllowed(request, env, ALLOWED_METHODS);
  }

  // Per-IP burst rate limit (max 30 req / 60s per IP)
  const rate = await checkIpBurstLimit(request, env, 'api:anilist', 30, 60);
  if (!rate.allowed) {
    return jsonResponse(
      {
        error: `Too many requests. Please wait ${rate.retryAfter}s.`,
        retryAfterSeconds: rate.retryAfter,
      },
      429,
      request,
      env,
      {
        'Retry-After': String(rate.retryAfter),
        'Cache-Control': 'no-store',
      }
    );
  }

  // Allowlist scope query param only (prevents random query-string cache busting)
  const url = new URL(request.url);
  const rawScope = (url.searchParams.get('scope') || 'all').toLowerCase();
  const scope = rawScope === 'home' ? 'home' : 'all';

  let favIds = DEFAULT_FAV_IDS;
  if (env?.MOE_KV) {
    try {
      const rawFavs = await env.MOE_KV.get('favorites');
      if (rawFavs) favIds = parseFavoriteIds(rawFavs);
    } catch {}
  }

  const favKey = favIds.join('-');
  const kvCacheKey = `cache:anilist:v1:${favKey}`;
  const canonicalCacheReq = new Request(
    `https://moe.drynfr.my.id/__edge_cache/anilist/v1?favs=${encodeURIComponent(favKey)}`,
    { method: 'GET' }
  );

  // Layer 1: Cloudflare Edge Cache (caches.default)
  const edgeCache = typeof caches !== 'undefined' ? caches.default : null;
  if (edgeCache) {
    try {
      const cachedRes = await edgeCache.match(canonicalCacheReq);
      if (cachedRes) {
        const fullPayload = await cachedRes.json();
        return jsonResponse(sliceForScope(fullPayload, scope), 200, request, env, {
          'Cache-Control': `public, max-age=900, s-maxage=${FRESH_TTL_SEC}`,
          'X-Cache': 'HIT-EDGE',
        });
      }
    } catch {}
  }

  // Layer 2: Cloudflare KV Cache (fresh for 20 min, retained 60 min for stale-on-error)
  let stalePayload = null;
  if (env?.MOE_KV) {
    try {
      const rawCached = await env.MOE_KV.get(kvCacheKey);
      if (rawCached) {
        const parsedCache = JSON.parse(rawCached);
        if (parsedCache?.payload) {
          stalePayload = parsedCache.payload;
          const ageMs = Date.now() - Number(parsedCache.ts || 0);
          if (ageMs >= 0 && ageMs < FRESH_TTL_SEC * 1000) {
            if (edgeCache) {
              const putPromise = edgeCache.put(
                canonicalCacheReq,
                new Response(JSON.stringify(stalePayload), {
                  headers: {
                    'Content-Type': 'application/json',
                    'Cache-Control': `public, max-age=${FRESH_TTL_SEC}, s-maxage=${FRESH_TTL_SEC}`,
                  },
                })
              );
              context.waitUntil?.(putPromise);
            }
            return jsonResponse(sliceForScope(stalePayload, scope), 200, request, env, {
              'Cache-Control': `public, max-age=900, s-maxage=${FRESH_TTL_SEC}`,
              'X-Cache': 'HIT-KV',
            });
          }
        }
      }
    } catch {}
  }

  // Layer 3: Upstream AniList GraphQL fetch (strictly allowlisted query & variables)
  let upstream;
  try {
    upstream = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'drynfr-moe-pages-proxy/1.0 (+https://moe.drynfr.my.id)',
      },
      body: JSON.stringify({
        query: ALLOWLISTED_ANILIST_QUERY,
        variables: {
          userName: ANILIST_USER,
          userId: ANILIST_USER_ID,
          ids: favIds,
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    upstream = null;
  }

  if (!upstream || !upstream.ok) {
    if (stalePayload) {
      return jsonResponse(sliceForScope(stalePayload, scope), 200, request, env, {
        'Cache-Control': 'public, max-age=120',
        'X-Cache': 'STALE-KV',
      });
    }
    return jsonResponse(
      { error: 'AniList upstream temporarily unavailable.' },
      502,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  let upstreamJson;
  try {
    upstreamJson = await upstream.json();
  } catch {
    if (stalePayload) {
      return jsonResponse(sliceForScope(stalePayload, scope), 200, request, env, {
        'Cache-Control': 'public, max-age=120',
        'X-Cache': 'STALE-KV',
      });
    }
    return jsonResponse({ error: 'Invalid response from AniList upstream.' }, 502, request, env, {
      'Cache-Control': 'no-store',
    });
  }

  const payload = transformAniListPayload(upstreamJson, favIds);

  // Persist to Edge Cache & KV asynchronously
  if (edgeCache) {
    const edgeResp = new Response(JSON.stringify(payload), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${FRESH_TTL_SEC}, s-maxage=${FRESH_TTL_SEC}`,
      },
    });
    const edgePut = edgeCache.put(canonicalCacheReq, edgeResp).catch(() => {});
    context.waitUntil ? context.waitUntil(edgePut) : await edgePut;
  }

  if (env?.MOE_KV) {
    const kvPut = env.MOE_KV.put(
      kvCacheKey,
      JSON.stringify({ ts: Date.now(), payload }),
      { expirationTtl: STALE_KV_TTL_SEC }
    ).catch(() => {});
    context.waitUntil ? context.waitUntil(kvPut) : await kvPut;
  }

  return jsonResponse(sliceForScope(payload, scope), 200, request, env, {
    'Cache-Control': `public, max-age=900, s-maxage=${FRESH_TTL_SEC}`,
    'X-Cache': 'MISS',
  });
}
