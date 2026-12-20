// Cloudflare Pages Function: /api/badges
// Hardened dynamic badges endpoint reading KV key "badges":
//   [ { "label": "New Friends", "image": "https://...", "url": "https://..." }, ... ]
// Validates strictly HTTPS URLs and sanitizes labels; falls back to default 3 badges.

import {
  checkIpBurstLimit,
  handleOptionsPreflight,
  jsonResponse,
  methodNotAllowed,
  sanitizeCleanText,
  sanitizeHttpsUrl,
} from '../../lib/backend/security.js';

const ALLOWED_METHODS = 'GET, HEAD, OPTIONS';
const MAX_BADGES = 24;

const DEFAULT_BADGES = [
  {
    label: 'New Friends',
    image: 'https://i.postimg.cc/bwVj7PXN/newfriends-badge.png',
    url: 'https://anilist.co/activity/360585462',
  },
  {
    label: 'Intimate Friends',
    image: 'https://i.postimg.cc/G2kVmwfD/intimatefriends-badge.png',
    url: 'https://anilist.co/activity/360585462',
  },
  {
    label: 'Best Friends',
    image: 'https://i.postimg.cc/yNTpMX3h/bestfriends-badge.png',
    url: 'https://anilist.co/activity/360585462',
  },
];

function sanitizeBadgesList(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_BADGES;

    const clean = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const label = sanitizeCleanText(String(item.label || ''), { singleLine: true }).slice(0, 40);
      const image = sanitizeHttpsUrl(String(item.image || ''));
      const url = sanitizeHttpsUrl(String(item.url || ''), 'https://anilist.co/user/drynfr');
      if (!label || !image) continue;
      clean.push({ label, image, url });
      if (clean.length >= MAX_BADGES) break;
    }

    return clean.length > 0 ? clean : DEFAULT_BADGES;
  } catch {
    return DEFAULT_BADGES;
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

  const rate = await checkIpBurstLimit(request, env, 'api:badges', 45, 60);
  if (!rate.allowed) {
    return jsonResponse(
      {
        error: `Too many requests. Wait ${rate.retryAfter}s.`,
        retryAfterSeconds: rate.retryAfter,
      },
      429,
      request,
      env,
      { 'Retry-After': String(rate.retryAfter), 'Cache-Control': 'no-store' }
    );
  }

  let badges = DEFAULT_BADGES;
  if (env?.MOE_KV) {
    try {
      const raw = await env.MOE_KV.get('badges');
      if (raw) badges = sanitizeBadgesList(raw);
    } catch {}
  }

  return jsonResponse({ badges }, 200, request, env, {
    'Cache-Control': 'public, max-age=180, s-maxage=300',
  });
}
