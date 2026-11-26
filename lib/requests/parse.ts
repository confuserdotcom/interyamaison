import { toE164 } from "@/lib/admin/phone";
import { fromQuery, toQuery, type MirrorSpec } from "@/lib/mirror";

/** what a public form sends; nothing in it is trusted */
export type RequestInput = {
  source?: unknown; lang?: unknown; name?: unknown; phone?: unknown; email?: unknown; city?: unknown;
  topic?: unknown; message?: unknown; replyBy?: unknown; consent?: unknown; design?: unknown;
  /** honeypot: a field people never see, so only robots fill it */
  website?: unknown;
  /** ms the form was open before sending; robots send at once */
  openMs?: unknown;
};

export type RequestField = "name" | "contact" | "phone" | "email" | "message" | "consent";

/** a configurator design, frozen as it was sent: its format version, the link, the parsed mirror */
export type Design = { v: 1; query: string; spec: MirrorSpec };

export type CleanRequest = {
  source: "contact" | "configurator"; lang: "fr" | "en"; name: string; phone: string | null; email: string | null;
  city: string | null; topic: string | null; message: string | null; reply_by: "phone" | "email" | null; design: Design | null;
};

export type Parsed =
  | { ok: true; value: CleanRequest }
  | { ok: true; robot: true }
  | { ok: false; errors: Partial<Record<RequestField, true>> };

const str = (x: unknown, max: number) => (typeof x === "string" ? x.trim().replace(/\s+\n/g, "\n").slice(0, max) : "");
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** a robot is quicker than this; a person needs longer just to type a name */
export const MIN_OPEN_MS = 2500;

export function designFromQuery(q: string): Design {
  const spec = fromQuery(new URLSearchParams(q.slice(0, 600)));
  return { v: 1, query: toQuery(spec), spec };
}

export function parseRequest(input: RequestInput): Parsed {
  if (str(input.website, 200) || typeof input.openMs !== "number" || input.openMs < MIN_OPEN_MS) return { ok: true, robot: true };

  const source = input.source === "configurator" ? "configurator" : "contact";
  const lang = input.lang === "en" ? "en" : "fr";
  const name = str(input.name, 120);
  const phoneRaw = str(input.phone, 40);
  const emailRaw = str(input.email, 160).toLowerCase();
  const message = str(input.message, 4000);
  const replyBy = input.replyBy === "phone" || input.replyBy === "email" ? input.replyBy : null;

  const errors: Partial<Record<RequestField, true>> = {};
  if (!name) errors.name = true;
  const phone = phoneRaw ? toE164(phoneRaw) : null;
  if (phoneRaw && !phone) errors.phone = true;
  const email = emailRaw && EMAIL.test(emailRaw) ? emailRaw : null;
  if (emailRaw && !email) errors.email = true;
  if (!phoneRaw && !emailRaw) errors.contact = true;
  if (replyBy === "phone" && !phoneRaw) errors.phone = true;
  if (replyBy === "email" && !emailRaw) errors.email = true;
  if (source === "contact" && !message) errors.message = true;
  if (input.consent !== true) errors.consent = true;
  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    value: {
      source, lang, name, phone, email,
      city: str(input.city, 80) || null,
      topic: str(input.topic, 120) || null,
      message: message || null,
      reply_by: replyBy,
      design: source === "configurator" && typeof input.design === "string" ? designFromQuery(input.design) : null,
    },
  };
}
