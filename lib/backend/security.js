// Shared Security Baseline for Cloudflare Pages Functions (/api/*)
// Enforces strict CORS, security headers, method & Content-Type validation,
// streaming body byte-limit (413), XSS detection/sanitization, and per-IP burst rate limiting.

const DEFAULT_PROD_ORIGIN = 'https://moe.drynfr.my.id';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

// In-isolate sliding burst rate-limit store (augments KV & Cloudflare WAF)
const isolateRateMap = new Map();

export function isLocalRequest(request) {
  try {
    const url = new URL(request.url);
    return LOCAL_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Validates Origin header strictly against https://moe.drynfr.my.id
 * (plus http://localhost:* / http://127.0.0.1:* ONLY when serving locally).
 */
export function resolveCorsOrigin(request, env) {
  const configuredOrigin = String(env?.ALLOWED_ORIGIN || DEFAULT_PROD_ORIGIN)
    .trim()
    .replace(/\/+$/, '');
  const originHeader = request.headers.get('Origin');

  if (!originHeader) {
    return { allowed: true, corsOrigin: null, hasOrigin: false };
  }

  const normalizedOrigin = originHeader.trim().replace(/\/+$/, '');
  if (normalizedOrigin === configuredOrigin) {
    return { allowed: true, corsOrigin: normalizedOrigin, hasOrigin: true };
  }

  if (isLocalRequest(request)) {
    try {
      const parsed = new URL(normalizedOrigin);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        LOCAL_HOSTS.has(parsed.hostname.toLowerCase())
      ) {
        return { allowed: true, corsOrigin: normalizedOrigin, hasOrigin: true };
      }
    } catch {
      return { allowed: false, corsOrigin: null, hasOrigin: true };
    }
  }

  return { allowed: false, corsOrigin: null, hasOrigin: true };
}

/**
 * Blocks cross-site browser requests via Fetch Metadata (Sec-Fetch-Site) & Origin checks.
 */
export function verifySameSiteOrAllowedOrigin(request, env) {
  const cors = resolveCorsOrigin(request, env);
  if (!cors.allowed) {
    return { ok: false, reason: 'Origin not allowed.' };
  }

  const secFetchSite = (request.headers.get('Sec-Fetch-Site') || '').toLowerCase();
  if (secFetchSite === 'cross-site' && !cors.corsOrigin) {
    return { ok: false, reason: 'Cross-site request blocked.' };
  }

  // For state-changing requests, validate Referer if Origin header was omitted by client
  if (request.method === 'POST' && !cors.hasOrigin) {
    const referer = request.headers.get('Referer');
    if (referer) {
      try {
        const refOrigin = new URL(referer).origin.replace(/\/+$/, '');
        const configuredOrigin = String(env?.ALLOWED_ORIGIN || DEFAULT_PROD_ORIGIN)
          .trim()
          .replace(/\/+$/, '');
        const refHost = new URL(referer).hostname.toLowerCase();
        const localOk = isLocalRequest(request) && LOCAL_HOSTS.has(refHost);
        if (refOrigin !== configuredOrigin && !localOk) {
          return { ok: false, reason: 'Referer origin not allowed.' };
        }
      } catch {
        return { ok: false, reason: 'Malformed Referer header.' };
      }
    }
  }

  return { ok: true, corsOrigin: cors.corsOrigin };
}

/**
 * Builds hardened HTTP security headers for JSON API endpoints.
 */
export function buildApiHeaders(request, env, extraHeaders = {}) {
  const headers = new Headers();
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  );
  headers.set(
    'Permissions-Policy',
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()'
  );
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  headers.set('Vary', 'Origin');

  try {
    if (new URL(request.url).protocol === 'https:') {
      headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
  } catch {}

  const cors = resolveCorsOrigin(request, env);
  if (cors.allowed && cors.corsOrigin) {
    headers.set('Access-Control-Allow-Origin', cors.corsOrigin);
  }

  for (const [k, v] of Object.entries(extraHeaders)) {
    if (v === null || v === undefined) {
      headers.delete(k);
    } else {
      headers.set(k, String(v));
    }
  }

  return headers;
}

/**
 * JSON serializer that escapes <, >, &, U+2028, U+2029 as unicode escapes.
 * Prevents any MIME-sniffing HTML/script execution while decoding identically in JSON.parse().
 */
export function safeJsonStringify(payload) {
  return JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function jsonResponse(payload, status = 200, request, env, extraHeaders = {}) {
  const headers = buildApiHeaders(request, env, extraHeaders);
  if (status === 204 || request?.method === 'HEAD') {
    return new Response(null, { status, headers });
  }
  return new Response(safeJsonStringify(payload), { status, headers });
}

export function handleOptionsPreflight(request, env, allowedMethods = 'GET, HEAD, OPTIONS') {
  const cors = resolveCorsOrigin(request, env);
  if (!cors.allowed) {
    return jsonResponse({ error: 'Origin not allowed.' }, 403, request, env, {
      'Cache-Control': 'no-store',
    });
  }
  return new Response(null, {
    status: 204,
    headers: buildApiHeaders(request, env, {
      'Content-Type': null,
      Allow: allowedMethods,
      'Access-Control-Allow-Methods': allowedMethods,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
    }),
  });
}

export function methodNotAllowed(request, env, allowedMethods = 'GET, HEAD, OPTIONS') {
  return jsonResponse(
    { error: `Method ${request.method} not allowed.` },
    405,
    request,
    env,
    {
      Allow: allowedMethods,
      'Cache-Control': 'no-store',
    }
  );
}

/**
 * Strictly validates Content-Type: application/json and reads request body
 * with a hard streaming byte cap (413 Payload Too Large if exceeded).
 */
export async function readStrictJsonBody(request, maxBytes = 4096) {
  const contentType = (request.headers.get('Content-Type') || '').trim();
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    const err = new Error('Content-Type must be application/json.');
    err.status = 415;
    throw err;
  }

  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader !== null) {
    const declaredBytes = Number(contentLengthHeader);
    if (!Number.isFinite(declaredBytes) || declaredBytes < 0) {
      const err = new Error('Invalid Content-Length header.');
      err.status = 400;
      throw err;
    }
    if (declaredBytes > maxBytes) {
      const err = new Error(`Payload too large (max ${maxBytes} bytes).`);
      err.status = 413;
      throw err;
    }
  }

  if (!request.body) {
    const err = new Error('Request body is required.');
    err.status = 400;
    throw err;
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          try {
            await reader.cancel();
          } catch {}
          const err = new Error(`Payload too large (max ${maxBytes} bytes).`);
          err.status = 413;
          throw err;
        }
        chunks.push(value);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {}
  }

  if (totalBytes === 0) {
    const err = new Error('Empty JSON body.');
    err.status = 400;
    throw err;
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }

  let rawText;
  try {
    rawText = new TextDecoder('utf-8', { fatal: true }).decode(merged);
  } catch {
    const err = new Error('Invalid UTF-8 encoding.');
    err.status = 400;
    throw err;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const err = new Error('Malformed JSON payload.');
    err.status = 400;
    throw err;
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    const err = new Error('JSON payload must be an object.');
    err.status = 400;
    throw err;
  }

  return parsed;
}

/**
 * Extracts client IP without trusting spoofable X-Forwarded-For in production.
 */
export function getClientIp(request) {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp && cfIp.trim()) {
    return cfIp.trim();
  }
  if (isLocalRequest(request)) {
    return '127.0.0.1';
  }
  return '0.0.0.0';
}

export async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashClientIp(request, env) {
  const ip = getClientIp(request);
  const salt = String(env?.IP_HASH_SALT || 'moe-drynfr-edge-v1');
  return sha256Hex(`${salt}:${ip}`);
}

/**
 * Per-IP burst rate limiter for read endpoints (/api/anilist, /api/media, GET /api/guestbook).
 * Protects upstream APIs & D1/KV quotas against scraping bursts.
 */
export async function checkIpBurstLimit(request, env, scope, maxRequests = 40, windowSec = 60) {
  const ipHash = (await hashClientIp(request, env)).slice(0, 24);
  const now = Date.now();
  const windowMs = windowSec * 1000;
  const memKey = `${scope}:${ipHash}`;

  // Prune stale isolate entries periodically
  if (isolateRateMap.size > 2000) {
    for (const [k, v] of isolateRateMap.entries()) {
      if (now >= v.resetAt) isolateRateMap.delete(k);
    }
  }

  let entry = isolateRateMap.get(memKey);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
  }
  entry.count += 1;
  isolateRateMap.set(memKey, entry);

  if (entry.count > maxRequests) {
    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return { allowed: false, retryAfter };
  }

  return { allowed: true, retryAfter: 0 };
}

// Invisible / zero-width / bidi-override / control characters regex
const INVISIBLE_AND_CONTROL_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u034F\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF\uFFF9-\uFFFB\u{E0000}-\u{E007F}]/gu;

// Explicit XSS / HTML tag / event handler / script URI attack patterns
const XSS_ATTACK_PATTERNS = [
  /<\s*\/?\s*(?:script|iframe|svg|img|video|audio|object|embed|style|link|meta|base|form|input|button|textarea|select|body|html|head|math|marquee|details|applet|template|noscript|frame|frameset|xss)\b/i,
  /<\s*[a-z!/][^>]*>/i,
  /<!--|-->/,
  /\bon(?:abort|afterprint|animationend|animationiteration|animationstart|auxclick|beforeinput|beforeprint|beforetoggle|beforeunload|blur|cancel|canplay|change|click|close|contextmenu|copy|cuechange|cut|dblclick|drag|drop|error|focus|focusin|focusout|formdata|hashchange|input|invalid|keydown|keypress|keyup|load|loadeddata|loadedmetadata|loadstart|message|mousedown|mouseenter|mouseleave|mousemove|mouseout|mouseover|mouseup|offline|online|pagehide|pageshow|paste|pause|play|pointerdown|pointerenter|pointermove|pointerover|pointerup|popstate|progress|reset|resize|scroll|securitypolicyviolation|select|slotchange|submit|toggle|touchcancel|touchend|touchmove|touchstart|transitionend|unload|wheel)\s*=/i,
  /\b(?:javascript|vbscript)\s*:/i,
  /\bdata\s*:\s*(?:text\/html|application\/xhtml|image\/svg\+xml)/i,
  /(?:&lt;|&#0*60;|&#x0*3c;|%3c|\\u003c|\\x3c)\s*\/?\s*(?:script|iframe|svg|img|onload|onerror)/i,
  /\bexpression\s*\(/i,
];

/**
 * Returns true if the input contains HTML tags, script vectors, event handlers, or encoded XSS payloads.
 */
export function hasXssPayload(raw) {
  if (typeof raw !== 'string') return false;
  const normalized = raw.normalize('NFKC').replace(INVISIBLE_AND_CONTROL_RE, '');
  for (const re of XSS_ATTACK_PATTERNS) {
    if (re.test(normalized) || re.test(raw)) {
      return true;
    }
  }
  return false;
}

/**
 * Server-side text sanitizer:
 * 1. Unicode NFKC normalization
 * 2. Strips zero-width, bidi-override, & ASCII/Unicode control characters
 * 3. Strips any HTML tags & angle brackets (<, >)
 * 4. Collapses whitespace (single-line for names/subjects, multi-line max 2 newlines for messages)
 */
export function sanitizeCleanText(raw, { singleLine = false } = {}) {
  if (typeof raw !== 'string') return '';
  let text = raw
    .normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .replace(INVISIBLE_AND_CONTROL_RE, '')
    // Strip any HTML tag constructs & stray angle brackets
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '');

  if (singleLine) {
    text = text.replace(/\s+/g, ' ').trim();
  } else {
    text = text
      .split('\n')
      .map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  return text;
}

/**
 * Counts Unicode code points accurately (handles emoji / surrogate pairs).
 */
export function codePointLength(str) {
  return Array.from(String(str || '')).length;
}

/**
 * Sanitizes external URLs from upstream APIs (AniList) to strictly allow https:// only.
 */
export function sanitizeHttpsUrl(rawUrl, fallback = '') {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallback;
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return fallback;
    return u.toString();
  } catch {
    return fallback;
  }
}
