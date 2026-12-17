import { defineMiddleware } from 'astro:middleware';

/**
 * Header di sicurezza per le risposte servite dal server Node
 * (prima li aggiungeva nginx).
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const res = await next();
  const h = res.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (import.meta.env.PROD)
    h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  const p = context.url.pathname;
  if (/^\/(api|comanda|cassa|staff|ordina|account)(\/|$)/.test(p))
    h.set('Cache-Control', 'no-store');
  return res;
});
