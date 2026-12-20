// Cloudflare Pages Function: /api/guestbook
// Production-hardened Guestbook API backed by Cloudflare D1 (MOE_DB) + KV rate-limiting (MOE_KV).
// Enforces:
//   - Strict 1 message / 15 minutes (900s) per IP (KV TTL + D1 strong consistency + isolate memory)
//   - Strict length bounds: Name 1..50 chars, Message 1..500 chars (rejects empty or over-limit)
//   - XSS payload detection & server-side sanitization before DB storage & Resend email
//   - Very strict ID/EN profanity, hate-speech, SARA, NSFW & link/phishing filter (anti-leetspeak/spacing)
//   - Honeypot field + SHA-256 message deduplication + optional Cloudflare Turnstile verification
//   - Resend email notification to env.NOTIFY_TO_EMAIL only when notify === true

import { checkContentSafety } from '../../lib/backend/profanity.js';
import {
  checkIpBurstLimit,
  codePointLength,
  getClientIp,
  handleOptionsPreflight,
  hashClientIp,
  hasXssPayload,
  isLocalRequest,
  jsonResponse,
  methodNotAllowed,
  readStrictJsonBody,
  sanitizeCleanText,
  sha256Hex,
} from '../../lib/backend/security.js';

const ALLOWED_METHODS = 'GET, HEAD, POST, OPTIONS';
const DEFAULT_FROM_EMAIL = 'drynfr moe Guestbook <noreply@drynfr.my.id>';
const COOLDOWN_SECONDS = 900; // 15 minutes strict rate limit per IP
const MAX_BODY_BYTES = 4096; // 4 KB strict payload cap -> 413 if exceeded
const MAX_NAME_LEN = 50;
const MAX_MESSAGE_LEN = 500;

// Isolate-level state for schema auto-init & immediate race-free IP cooldown
let d1Initialized = false;
const isolateIpCooldown = new Map();

function formatRemainingWait(seconds) {
  const sec = Math.max(1, Math.ceil(seconds));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins > 0 && rem > 0) return `${mins}m ${rem}s`;
  if (mins > 0) return `${mins}m`;
  return `${rem}s`;
}

async function ensureD1Schema(db) {
  if (d1Initialized || !db) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS guestbook_entries (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(name) >= 1 AND length(name) <= 50),
        message TEXT NOT NULL CHECK (length(message) >= 1 AND length(message) <= 500),
        message_hash TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        notified INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )
    `),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_guestbook_created_at ON guestbook_entries (created_at DESC)'
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_guestbook_message_hash ON guestbook_entries (message_hash)'
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_guestbook_ip_hash_created ON guestbook_entries (ip_hash, created_at DESC)'
    ),
  ]);
  d1Initialized = true;
}

/**
 * Checks 15-minute per-IP cooldown across 3 layers:
 * 1. In-isolate memory (instant 0ms atomic guard)
 * 2. Cloudflare KV key `rl:gb:<ipHash>` (TTL 900s across edge workers)
 * 3. Cloudflare D1 `guestbook_entries.ip_hash` timestamp (strong SQLite consistency)
 */
async function checkGuestbookCooldown(ipHash, env) {
  const now = Date.now();
  const cooldownMs = COOLDOWN_SECONDS * 1000;

  // Prune expired entries in isolate memory
  if (isolateIpCooldown.size > 1000) {
    for (const [k, exp] of isolateIpCooldown.entries()) {
      if (now >= exp) isolateIpCooldown.delete(k);
    }
  }

  // 1. Isolate memory check
  const memExpiresAt = isolateIpCooldown.get(ipHash);
  if (memExpiresAt && now < memExpiresAt) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((memExpiresAt - now) / 1000)),
    };
  }

  // 2. Cloudflare KV check
  if (env?.MOE_KV) {
    try {
      const raw = await env.MOE_KV.get(`rl:gb:${ipHash}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        const lastTs = Number(parsed?.ts || 0);
        if (lastTs > 0 && now - lastTs < cooldownMs) {
          const expiresAt = lastTs + cooldownMs;
          isolateIpCooldown.set(ipHash, expiresAt);
          return {
            allowed: false,
            retryAfterSeconds: Math.max(1, Math.ceil((expiresAt - now) / 1000)),
          };
        }
      }
    } catch {}
  }

  // 3. Cloudflare D1 strong-consistency check
  if (env?.MOE_DB) {
    try {
      await ensureD1Schema(env.MOE_DB);
      const row = await env.MOE_DB.prepare(
        'SELECT created_at FROM guestbook_entries WHERE ip_hash = ? ORDER BY created_at DESC LIMIT 1'
      )
        .bind(ipHash)
        .first();
      if (row?.created_at) {
        const lastTs = Date.parse(row.created_at);
        if (Number.isFinite(lastTs) && now - lastTs < cooldownMs) {
          const expiresAt = lastTs + cooldownMs;
          isolateIpCooldown.set(ipHash, expiresAt);
          return {
            allowed: false,
            retryAfterSeconds: Math.max(1, Math.ceil((expiresAt - now) / 1000)),
          };
        }
      }
    } catch {}
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

async function lockGuestbookCooldown(ipHash, nowMs, env) {
  isolateIpCooldown.set(ipHash, nowMs + COOLDOWN_SECONDS * 1000);
  if (env?.MOE_KV) {
    await env.MOE_KV.put(`rl:gb:${ipHash}`, JSON.stringify({ ts: nowMs }), {
      expirationTtl: COOLDOWN_SECONDS,
    });
  }
}

async function verifyTurnstileToken(token, request, env) {
  const secret = String(env?.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) return { ok: true };

  if (!token || typeof token !== 'string' || token.trim().length === 0 || token.length > 2048) {
    return { ok: false, error: 'Captcha verification required.', code: 'TURNSTILE_REQUIRED' };
  }

  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token.trim());
    const ip = getClientIp(request);
    if (ip && ip !== '0.0.0.0') form.set('remoteip', ip);

    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(5000),
    });

    if (!verifyRes.ok) {
      return { ok: false, error: 'Captcha service unavailable.', code: 'TURNSTILE_UPSTREAM' };
    }
    const result = await verifyRes.json();
    if (!result?.success) {
      return { ok: false, error: 'Captcha verification failed.', code: 'TURNSTILE_FAILED' };
    }
    const returnedHost = String(result.hostname || '').toLowerCase();
    const expectedOriginHost = new URL(String(env?.ALLOWED_ORIGIN || 'https://moe.drynfr.my.id')).hostname.toLowerCase();
    const allowedLocal = isLocalRequest(request) && (returnedHost === 'localhost' || returnedHost === '127.0.0.1');
    if (returnedHost !== expectedOriginHost && !allowedLocal) {
      return { ok: false, error: 'Captcha hostname mismatch.', code: 'TURNSTILE_HOSTNAME_MISMATCH' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Captcha verification error.', code: 'TURNSTILE_ERROR' };
  }
}

async function isDuplicateMessage(messageHash, env) {
  if (env?.MOE_KV) {
    try {
      const hit = await env.MOE_KV.get(`dedup:gb:${messageHash}`);
      if (hit) return true;
    } catch {}
  }

  if (env?.MOE_DB) {
    try {
      await ensureD1Schema(env.MOE_DB);
      const existing = await env.MOE_DB.prepare(
        'SELECT id FROM guestbook_entries WHERE message_hash = ? LIMIT 1'
      )
        .bind(messageHash)
        .first();
      if (existing?.id) return true;
    } catch {}
  }

  return false;
}

async function sendResendNotification({ id, name, message, createdAt }, env) {
  const apiKey = String(env?.RESEND_API_KEY || '').trim();
  const notifyTo = String(env?.NOTIFY_TO_EMAIL || '').trim();
  if (!apiKey || apiKey === 're_xxxxxxxxx' || !notifyTo) {
    return false;
  }

  // Re-sanitize subject & body defensively to prevent CRLF / email header injection
  const safeSubjectName = sanitizeCleanText(name, { singleLine: true })
    .replace(/[\r\n]+/g, ' ')
    .slice(0, MAX_NAME_LEN);
  const safeBodyMessage = sanitizeCleanText(message, { singleLine: false }).slice(0, MAX_MESSAGE_LEN);
  const fromAddr = String(env?.RESEND_FROM_EMAIL || DEFAULT_FROM_EMAIL)
    .replace(/[\r\n]+/g, '')
    .trim();

  const plainText = [
    'New guestbook message on moe.drynfr.my.id',
    '----------------------------------------',
    `From: ${safeSubjectName}`,
    `Time: ${createdAt}`,
    `ID:   ${id}`,
    '',
    'Message:',
    safeBodyMessage,
  ].join('\n');

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [notifyTo], // Server-side env recipient — never trusts client input
        subject: `[drynfr moe] Guestbook note from ${safeSubjectName}`,
        text: plainText,
      }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function handleGet(request, env) {
  const rate = await checkIpBurstLimit(request, env, 'api:guestbook:get', 45, 60);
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

  let entries = [];

  if (env?.MOE_DB) {
    await ensureD1Schema(env.MOE_DB);
    const { results } = await env.MOE_DB.prepare(
      'SELECT id, name, message, created_at AS createdAt FROM guestbook_entries ORDER BY created_at DESC LIMIT 100'
    ).all();

    entries = (results || []).map((row) => ({
      id: sanitizeCleanText(String(row.id || ''), { singleLine: true }).slice(0, 64),
      name: sanitizeCleanText(String(row.name || ''), { singleLine: true }).slice(0, MAX_NAME_LEN),
      message: sanitizeCleanText(String(row.message || ''), { singleLine: false }).slice(
        0,
        MAX_MESSAGE_LEN
      ),
      createdAt: sanitizeCleanText(String(row.createdAt || ''), { singleLine: true }).slice(0, 40),
    }));
  } else if (env?.MOE_KV) {
    try {
      const raw = await env.MOE_KV.get('guestbook_entries');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          entries = parsed.slice(0, 100).map((row) => ({
            id: sanitizeCleanText(String(row?.id || ''), { singleLine: true }).slice(0, 64),
            name: sanitizeCleanText(String(row?.name || ''), { singleLine: true }).slice(
              0,
              MAX_NAME_LEN
            ),
            message: sanitizeCleanText(String(row?.message || ''), { singleLine: false }).slice(
              0,
              MAX_MESSAGE_LEN
            ),
            createdAt: sanitizeCleanText(String(row?.createdAt || ''), { singleLine: true }).slice(
              0,
              40
            ),
          }));
        }
      }
    } catch {}
  }

  const turnstileSiteKey = String(env?.TURNSTILE_SITE_KEY || '').trim() || null;

  return jsonResponse({ entries, turnstileSiteKey }, 200, request, env, {
    'Cache-Control': 'no-cache',
  });
}

async function handlePost(context) {
  const { request, env } = context;

  // Anti-fuzzing burst cap: max 10 POST attempts / 60s per IP (even invalid payloads)
  const attemptBurst = await checkIpBurstLimit(request, env, 'api:guestbook:attempt', 10, 60);
  if (!attemptBurst.allowed) {
    return jsonResponse(
      {
        error: `Too many attempts. Wait ${attemptBurst.retryAfter}s.`,
        code: 'ATTEMPT_RATE_LIMITED',
        retryAfterSeconds: attemptBurst.retryAfter,
      },
      429,
      request,
      env,
      { 'Retry-After': String(attemptBurst.retryAfter), 'Cache-Control': 'no-store' }
    );
  }

  // 1. Strict Content-Type: application/json & streaming 4 KB body cap (413 on jumbo payloads)
  const body = await readStrictJsonBody(request, MAX_BODY_BYTES);

  // 2. Honeypot trap check (hidden fields filled by automated bots)
  const honeypotValue = String(body.website ?? body.hp_url ?? body.company ?? '').trim();
  if (honeypotValue.length > 0) {
    return jsonResponse(
      { error: 'Automated spam rejected.', code: 'HONEYPOT_TRIGGERED' },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  // 3. Check 15-minute strict IP cooldown BEFORE accepting new post
  const ipHash = await hashClientIp(request, env);
  const cooldown = await checkGuestbookCooldown(ipHash, env);
  if (!cooldown.allowed) {
    const waitLabel = formatRemainingWait(cooldown.retryAfterSeconds);
    return jsonResponse(
      {
        error: `Rate limit: wait ${waitLabel}.`,
        detail: `Maximum 1 message per 15 minutes per IP. Please wait ${waitLabel} (${cooldown.retryAfterSeconds}s).`,
        code: 'RATE_LIMITED',
        retryAfterSeconds: cooldown.retryAfterSeconds,
      },
      429,
      request,
      env,
      {
        'Retry-After': String(cooldown.retryAfterSeconds),
        'Cache-Control': 'no-store',
      }
    );
  }

  // 4. Strict field type validation
  if (typeof body.name !== 'string' || typeof body.message !== 'string') {
    return jsonResponse(
      { error: 'Name and message must be strings.', code: 'INVALID_TYPES' },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  // 5. Reject XSS / HTML / script payloads outright before sanitizing
  if (hasXssPayload(body.name) || hasXssPayload(body.message)) {
    return jsonResponse(
      {
        error: 'HTML or script tags are not allowed.',
        code: 'XSS_REJECTED',
      },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  // Check raw trimmed lengths as well as sanitized lengths so over-limit inputs are never truncated silently
  const rawTrimmedNameLen = codePointLength(body.name.trim());
  const rawTrimmedMsgLen = codePointLength(body.message.trim());

  const cleanName = sanitizeCleanText(body.name, { singleLine: true });
  const cleanMessage = sanitizeCleanText(body.message, { singleLine: false });

  const nameLen = codePointLength(cleanName);
  const msgLen = codePointLength(cleanMessage);

  if (nameLen === 0 || msgLen === 0) {
    return jsonResponse(
      { error: 'Name and message are required.', code: 'EMPTY_FIELDS' },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  if (rawTrimmedNameLen > MAX_NAME_LEN || nameLen > MAX_NAME_LEN) {
    return jsonResponse(
      {
        error: `Name max ${MAX_NAME_LEN} characters.`,
        code: 'NAME_TOO_LONG',
      },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  if (rawTrimmedMsgLen > MAX_MESSAGE_LEN || msgLen > MAX_MESSAGE_LEN) {
    return jsonResponse(
      {
        error: `Message max ${MAX_MESSAGE_LEN} characters.`,
        code: 'MESSAGE_TOO_LONG',
      },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  // Reject single-character floods (e.g. "aaaaaaaaaaaaaaaaaaaa")
  if (/(.)\1{14,}/u.test(cleanName) || /(.)\1{19,}/u.test(cleanMessage)) {
    return jsonResponse(
      { error: 'Excessive repeated characters.', code: 'CHAR_FLOOD' },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  // 6. Very strict ID + EN profanity, hate-speech, SARA, NSFW & link/phishing check
  const nameSafety = checkContentSafety(cleanName);
  if (!nameSafety.clean) {
    return jsonResponse(
      {
        error:
          nameSafety.category === 'link_spam'
            ? 'Links are not allowed in name.'
            : 'Blocked word detected in name.',
        detail: nameSafety.reason,
        code: 'PROFANITY_REJECTED',
      },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  const msgSafety = checkContentSafety(cleanMessage);
  if (!msgSafety.clean) {
    return jsonResponse(
      {
        error:
          msgSafety.category === 'link_spam'
            ? 'Links and spam URLs are blocked.'
            : 'Blocked word detected.',
        detail: msgSafety.reason,
        code: 'PROFANITY_REJECTED',
      },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  const combinedSafety = checkContentSafety(`${cleanName} ${cleanMessage}`);
  if (!combinedSafety.clean) {
    return jsonResponse(
      {
        error: 'Blocked word or spam detected.',
        detail: combinedSafety.reason,
        code: 'PROFANITY_REJECTED',
      },
      400,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  // 7. Optional Cloudflare Turnstile verification (active whenever TURNSTILE_SECRET_KEY is configured)
  const turnstileToken = body.turnstileToken ?? body['cf-turnstile-response'] ?? '';
  const turnstileCheck = await verifyTurnstileToken(turnstileToken, request, env);
  if (!turnstileCheck.ok) {
    return jsonResponse(
      { error: turnstileCheck.error, code: turnstileCheck.code },
      403,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  // 8. Identical message deduplication
  const normalizedForHash = cleanMessage.toLowerCase().replace(/\s+/g, ' ');
  const messageHash = await sha256Hex(normalizedForHash);
  if (await isDuplicateMessage(messageHash, env)) {
    return jsonResponse(
      { error: 'Duplicate message already posted.', code: 'DUPLICATE_MESSAGE' },
      409,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  // 9. Persist entry to Cloudflare D1 (or KV fallback) + lock 15-minute IP rate limit
  const nowMs = Date.now();
  const notify = body.notify === true;
  const entry = {
    id: crypto.randomUUID(),
    name: cleanName,
    message: cleanMessage,
    createdAt: new Date(nowMs).toISOString(),
  };

  await lockGuestbookCooldown(ipHash, nowMs, env);

  if (env?.MOE_DB) {
    await ensureD1Schema(env.MOE_DB);
    await env.MOE_DB.prepare(
      `INSERT INTO guestbook_entries (id, name, message, message_hash, ip_hash, notified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        entry.id,
        entry.name,
        entry.message,
        messageHash,
        ipHash,
        notify ? 1 : 0,
        entry.createdAt
      )
      .run();
  } else if (env?.MOE_KV) {
    const existingRaw = await env.MOE_KV.get('guestbook_entries');
    const existing = existingRaw ? JSON.parse(existingRaw) : [];
    const next = [entry, ...(Array.isArray(existing) ? existing : [])].slice(0, 100);
    await env.MOE_KV.put('guestbook_entries', JSON.stringify(next));
  }

  if (env?.MOE_KV) {
    const dedupPut = env.MOE_KV.put(`dedup:gb:${messageHash}`, '1', {
      expirationTtl: 86400 * 7,
    }).catch(() => {});
    context.waitUntil ? context.waitUntil(dedupPut) : await dedupPut;
  }

  // 10. Optional Resend email notification to server-configured NOTIFY_TO_EMAIL
  let emailSent = false;
  if (notify) {
    emailSent = await sendResendNotification(entry, env);
  }

  return jsonResponse({ ok: true, entry, emailSent }, 201, request, env, {
    'Cache-Control': 'no-store',
  });
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return handleOptionsPreflight(request, env, ALLOWED_METHODS);
  }
  if (request.method === 'GET' || request.method === 'HEAD') {
    return handleGet(request, env);
  }
  if (request.method === 'POST') {
    return handlePost(context);
  }

  return methodNotAllowed(request, env, ALLOWED_METHODS);
}
