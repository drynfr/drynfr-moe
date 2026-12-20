// Cloudflare Pages Function: /api/media
// Hardened dynamic YouTube media config endpoint reading KV key "media":
//   { "mode": "mv" | "audio", "youtubeId": "<11-char ID>", "defaultVolume": 0..100, "title"?: "..." }
// Strictly validates youtubeId (/^[a-zA-Z0-9_-]{11}$/) and caches YouTube oEmbed titles in Edge Cache + KV.

import {
  checkIpBurstLimit,
  handleOptionsPreflight,
  jsonResponse,
  methodNotAllowed,
  sanitizeCleanText,
} from '../../lib/backend/security.js';

const ALLOWED_METHODS = 'GET, HEAD, OPTIONS';
const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const OEMBED_TTL_SEC = 86400; // 24h cache for resolved YouTube video titles

const DEFAULT_MEDIA = Object.freeze({
  mode: 'mv',
  youtubeId: '2kp67GHIIXQ',
  title: '',
  defaultVolume: 25,
});

function normalizeMediaConfig(rawConfig) {
  const base = { ...DEFAULT_MEDIA };
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    return base;
  }

  if (rawConfig.mode === 'audio' || rawConfig.mode === 'mv') {
    base.mode = rawConfig.mode;
  }

  if (typeof rawConfig.youtubeId === 'string') {
    const candidate = rawConfig.youtubeId.trim();
    if (YOUTUBE_ID_RE.test(candidate)) {
      base.youtubeId = candidate;
    }
  }

  if (rawConfig.defaultVolume !== undefined && rawConfig.defaultVolume !== null) {
    const vol = Number(rawConfig.defaultVolume);
    if (Number.isFinite(vol)) {
      base.defaultVolume = Math.min(100, Math.max(0, Math.round(vol)));
    }
  }

  if (typeof rawConfig.title === 'string' && rawConfig.title.trim()) {
    base.title = sanitizeCleanText(rawConfig.title, { singleLine: true }).slice(0, 140);
  }

  return base;
}

async function resolveYoutubeTitle(youtubeId, env, context) {
  if (!YOUTUBE_ID_RE.test(youtubeId)) return '';

  const kvTitleKey = `cache:yt_oembed:${youtubeId}`;
  const edgeCache = typeof caches !== 'undefined' ? caches.default : null;
  const edgeReq = new Request(
    `https://moe.drynfr.my.id/__edge_cache/yt-oembed/${youtubeId}`,
    { method: 'GET' }
  );

  // 1. Check Edge Cache
  if (edgeCache) {
    try {
      const hit = await edgeCache.match(edgeReq);
      if (hit) {
        const data = await hit.json();
        if (typeof data?.title === 'string' && data.title) return data.title;
      }
    } catch {}
  }

  // 2. Check KV Cache
  if (env?.MOE_KV) {
    try {
      const cachedTitle = await env.MOE_KV.get(kvTitleKey);
      if (cachedTitle) {
        return sanitizeCleanText(cachedTitle, { singleLine: true }).slice(0, 140);
      }
    } catch {}
  }

  // 3. Fetch YouTube oEmbed server-side
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}&format=json`;
    const res = await fetch(oembedUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) return '';
    const meta = await res.json();
    const cleanTitle = sanitizeCleanText(meta?.title || '', { singleLine: true }).slice(0, 140);
    if (!cleanTitle) return '';

    if (edgeCache) {
      const putEdge = edgeCache
        .put(
          edgeReq,
          new Response(JSON.stringify({ title: cleanTitle }), {
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': `public, max-age=${OEMBED_TTL_SEC}, s-maxage=${OEMBED_TTL_SEC}`,
            },
          })
        )
        .catch(() => {});
      context.waitUntil ? context.waitUntil(putEdge) : await putEdge;
    }

    if (env?.MOE_KV) {
      const putKv = env.MOE_KV.put(kvTitleKey, cleanTitle, {
        expirationTtl: OEMBED_TTL_SEC,
      }).catch(() => {});
      context.waitUntil ? context.waitUntil(putKv) : await putKv;
    }

    return cleanTitle;
  } catch {
    return '';
  }
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return handleOptionsPreflight(request, env, ALLOWED_METHODS);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return methodNotAllowed(request, env, ALLOWED_METHODS);
  }

  // Per-IP burst rate limit (max 45 req / 60s per IP)
  const rate = await checkIpBurstLimit(request, env, 'api:media', 45, 60);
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

  let parsedKv = null;
  if (env?.MOE_KV) {
    try {
      const raw = await env.MOE_KV.get('media');
      if (raw) parsedKv = JSON.parse(raw);
    } catch {}
  }

  const config = normalizeMediaConfig(parsedKv);

  if (!config.title && config.youtubeId) {
    config.title = await resolveYoutubeTitle(config.youtubeId, env, context);
  }

  return jsonResponse(config, 200, request, env, {
    'Cache-Control': 'public, max-age=180, s-maxage=300',
  });
}
