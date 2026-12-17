import { toE164 } from "@/lib/admin/phone";
import { type DesignDocument } from "@/lib/design/document";
import { readDesign } from "@/lib/design/orderLine";
import { TOKEN_RE } from "@/lib/design/share";
import { mirrorOf } from "@/lib/design/words";
import { fromQuery, toQuery, type MirrorSpec } from "@/lib/mirror";
import { BUDGETS, BUSINESSES, DEADLINES } from "./brief";
import { MAX_FILES, PATH_RE, cleanName } from "./files";

/** what a public form sends; nothing in it is trusted */
export type RequestInput = {
  source?: unknown; lang?: unknown; name?: unknown; phone?: unknown; email?: unknown; city?: unknown;
  topic?: unknown; message?: unknown; replyBy?: unknown; consent?: unknown;
  /** the studio: the whole wall as a design document, and the saved link that shows it, if any. Before CON-21, a mirror's address in `design` */
  design?: unknown; document?: unknown; token?: unknown;
  /** the pro form: what the project is, and the files already uploaded for it */
  brief?: unknown; files?: unknown;
  /** honeypot: a field people never see, so only robots fill it */
  website?: unknown;
  /** ms the form was open before sending; robots send at once */
  openMs?: unknown;
};

export type RequestField = "name" | "contact" | "phone" | "email" | "message" | "consent" | "business";

/** a configurator design, frozen as it was sent: its format version, the link, the parsed mirror */
export type Design = { v: 1; query: string; spec: MirrorSpec };

/** a professional project, as the pro form describes it */
export type Brief = {
  business: (typeof BUSINESSES)[number]; company: string | null; pieces: number | null;
  deadline: (typeof DEADLINES)[number] | null; budget: (typeof BUDGETS)[number] | null;
};
export type UploadedFile = { path: string; name: string };

export type CleanRequest = {
  source: "contact" | "configurator" | "pro"; lang: "fr" | "en"; name: string; phone: string | null; email: string | null;
  city: string | null; topic: string | null; message: string | null; reply_by: "phone" | "email" | null; design: Design | null;
  /** the whole design, kept as a saved design the request points at (CON-21) */
  design_doc: DesignDocument | null; design_token: string | null;
  brief: Brief | null; files: UploadedFile[];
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

const oneOf = <T extends readonly string[]>(list: T, x: unknown): T[number] | null =>
  typeof x === "string" && (list as readonly string[]).includes(x) ? (x as T[number]) : null;

export function parseBrief(x: unknown): Brief | null {
  const b = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const business = oneOf(BUSINESSES, b.business);
  if (!business) return null;
  const n = typeof b.pieces === "number" ? b.pieces : typeof b.pieces === "string" ? Number(b.pieces.trim() || NaN) : NaN;
  return {
    business,
    company: str(b.company, 120) || null,
    pieces: Number.isInteger(n) && n >= 1 && n <= 10000 ? n : null,
    deadline: oneOf(DEADLINES, b.deadline),
    budget: oneOf(BUDGETS, b.budget),
  };
}

/** uploaded files the form says it sent: well-formed paths only, each once, at most five */
export function parseFiles(x: unknown): UploadedFile[] {
  if (!Array.isArray(x)) return [];
  const seen = new Set<string>();
  const out: UploadedFile[] = [];
  for (const f of x.slice(0, MAX_FILES)) {
    const path = f && typeof f === "object" ? (f as Record<string, unknown>).path : null;
    const name = f && typeof f === "object" ? (f as Record<string, unknown>).name : null;
    if (typeof path !== "string" || !PATH_RE.test(path) || seen.has(path)) continue;
    seen.add(path);
    out.push({ path, name: cleanName(typeof name === "string" ? name : "") });
  }
  // all from one form: one folder
  const folder = out[0]?.path.split("/")[1];
  return out.filter((f) => f.path.split("/")[1] === folder);
}

export function parseRequest(input: RequestInput): Parsed {
  if (str(input.website, 200) || typeof input.openMs !== "number" || input.openMs < MIN_OPEN_MS) return { ok: true, robot: true };

  const source = input.source === "configurator" ? "configurator" : input.source === "pro" ? "pro" : "contact";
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
  if (source !== "configurator" && !message) errors.message = true;
  const brief = source === "pro" ? parseBrief(input.brief) : null;
  if (source === "pro" && !brief) errors.business = true;
  if (input.consent !== true) errors.consent = true;
  if (Object.keys(errors).length) return { ok: false, errors };

  // the first mirror on the wall is also kept the way the admin has always read it (stock, steps, dashboard)
  const doc = source === "configurator" ? readDesign(input.document) : null;
  const mirror = doc?.items.map((i) => mirrorOf(doc, i)).find((m) => m) ?? null;

  return {
    ok: true,
    value: {
      source, lang, name, phone, email,
      city: str(input.city, 80) || null,
      topic: str(input.topic, 120) || null,
      message: message || null,
      reply_by: replyBy,
      design: mirror ? { v: 1, query: toQuery(mirror), spec: mirror } : !doc && source === "configurator" && typeof input.design === "string" ? designFromQuery(input.design) : null,
      design_doc: doc, design_token: doc && typeof input.token === "string" && TOKEN_RE.test(input.token) ? input.token : null,
      brief,
      files: source === "configurator" ? [] : parseFiles(input.files),
    },
  };
}
