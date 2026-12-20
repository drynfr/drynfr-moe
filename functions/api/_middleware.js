// Cloudflare Pages Functions Middleware for /api/*
// Centralizes origin/CORS enforcement, cross-site protection, unhandled error masking,
// and ensures every /api/* response carries strict security headers.

import {
  buildApiHeaders,
  jsonResponse,
  verifySameSiteOrAllowedOrigin,
} from '../../lib/backend/security.js';

export async function onRequest(context) {
  const { request, env, next } = context;

  // Enforce strict CORS & Fetch Metadata origin checks across all /api/* routes
  const originCheck = verifySameSiteOrAllowedOrigin(request, env);
  if (!originCheck.ok) {
    return jsonResponse(
      { error: originCheck.reason || 'Forbidden origin.' },
      403,
      request,
      env,
      { 'Cache-Control': 'no-store' }
    );
  }

  try {
    const response = await next();
    // Guarantee security headers exist on every downstream /api/* response
    const hardenedHeaders = buildApiHeaders(request, env);
    const merged = new Headers(response.headers);
    for (const [k, v] of hardenedHeaders.entries()) {
      if (response.status === 204 && k.toLowerCase() === 'content-type') continue;
      if (!merged.has(k)) {
        merged.set(k, v);
      }
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: merged,
    });
  } catch (err) {
    const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600
      ? err.status
      : 500;
    const message = status < 500 ? err.message : 'Internal server error.';
    return jsonResponse({ error: message }, status, request, env, {
      'Cache-Control': 'no-store',
    });
  }
}
