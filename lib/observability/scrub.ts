import type { Event } from "@sentry/nextjs";

/**
 * What leaves the site in an error report (CON-105).
 *
 * Sentry is a third party: a failing checkout or admin action must not carry a client's
 * e-mail, phone number, cookies or form into it, nor the secret in a tracking (`/suivi/…`)
 * or pay (`/payer/…`) link, which opens that client's order to whoever holds it. Used as
 * `beforeSend` and `beforeSendTransaction` on the server and in the browser.
 *
 * Stack frames are left alone so the trace stays readable; they hold code, not client data.
 */

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// Moroccan numbers (06…, 07…, 05…, +212…, 00212…), then any +country number; separators: space . -
const PHONE_MA = /(?<![\w+])(?:\+212|00212|0)[\s.-]?[5-7](?:[\s.-]?\d){8}(?!\d)/g;
const PHONE_INTL = /(?<![\w+])\+\d{1,3}(?:[\s.-]?\d){6,12}(?!\d)/g;
const LINK_SECRET = /\/(suivi|payer)\/[^/?#\s"']+/g;
// a query string on a link: one-time login codes, design edit tokens, refs
const QUERY = /(?<=[\w/])\?(?=[^\s#"']*=)[^\s#"']+/g;

export function scrubText(s: string): string {
  return s
    .replace(EMAIL, "[email]")
    .replace(LINK_SECRET, "/$1/[token]")
    .replace(QUERY, "?[query]")
    .replace(PHONE_MA, "[phone]")
    .replace(PHONE_INTL, "[phone]");
}

const DROP_HEADER = /^(cookie|set-cookie|authorization|proxy-authorization|x-forwarded-for|x-real-ip|cf-connecting-ip|x-vercel-forwarded-for|x-vercel-proxy-signature)$|token|secret|signature|key/i;

function walk(v: unknown, seen: WeakSet<object>): unknown {
  if (typeof v === "string") return scrubText(v);
  if (!v || typeof v !== "object") return v;
  if (seen.has(v)) return "[circular]";
  seen.add(v);
  if (Array.isArray(v)) return v.map((x) => walk(x, seen));
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) out[k] = k === "stacktrace" ? x : walk(x, seen);
  return out;
}

export function scrubEvent<E extends Event>(event: E): E {
  const e = walk(event, new WeakSet()) as E;
  if (e.request) {
    const { headers } = e.request;
    delete e.request.cookies;
    delete e.request.data;
    delete e.request.query_string;
    delete e.request.headers;
    if (headers) {
      const kept = Object.fromEntries(Object.entries(headers).filter(([k]) => !DROP_HEADER.test(k)));
      if (Object.keys(kept).length) e.request.headers = kept;
    }
  }
  if (e.user) e.user = e.user.id === undefined ? {} : { id: e.user.id };
  return e;
}
