import { createHmac, timingSafeEqual } from "node:crypto";
import { IntegrationError } from "./types";

export type WaText = { to: string; text: string };
export type WaTemplate = { to: string; name: string; lang: "fr" | "en"; params: string[] };
export interface WhatsAppSender {
  text(m: WaText): Promise<{ id: string }>;
  template(m: WaTemplate): Promise<{ id: string }>;
}
export type WaInbound = { id: string; from: string; name: string | null; text: string; at: string };
export type WaStatus = { id: string; status: "sent" | "delivered" | "read" | "failed"; to: string; error?: string };

const GRAPH = "https://graph.facebook.com";
export const waDigits = (e164: string) => e164.replace(/^\+/, "");

export function cloudSender(token: string, phoneId: string, fetchImpl: typeof fetch = fetch, api = GRAPH): WhatsAppSender {
  const post = async (payload: Record<string, unknown>) => {
    const r = await fetchImpl(`${api}/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
    });
    if (!r.ok) throw new IntegrationError("whatsapp", `${r.status} ${(await r.text()).slice(0, 300)}`);
    const j = (await r.json()) as { messages?: { id: string }[] };
    return { id: j.messages?.[0]?.id ?? "" };
  };
  return {
    text: (m) => post({ to: m.to, type: "text", text: { body: m.text, preview_url: true } }),
    template: (m) => post({
      to: m.to, type: "template",
      template: { name: m.name, language: { code: m.lang }, components: [{ type: "body", parameters: m.params.map((text) => ({ type: "text", text })) }] },
    }),
  };
}

export function fakeWhatsApp(): WhatsAppSender & { sent: (WaText | WaTemplate)[] } {
  const sent: (WaText | WaTemplate)[] = [];
  const keep = async (m: WaText | WaTemplate) => { sent.push(m); return { id: `wamid.fake-${sent.length}` }; };
  return { sent, text: keep, template: keep };
}

/** a stand-in for Meta in the browser tests: only ever on this machine */
export const localWaApi = (u: string | undefined) => (u && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(u) ? u : GRAPH);

/** the real sender when this deployment has the keys, otherwise null (features then hide) */
export function whatsappSender(): WhatsAppSender | null {
  const token = process.env.WHATSAPP_TOKEN, phone = process.env.WHATSAPP_PHONE_ID;
  return token && phone ? cloudSender(token, phone, fetch, localWaApi(process.env.WHATSAPP_API_URL)) : null;
}

/** Meta signs each webhook body with the app secret (X-Hub-Signature-256: sha256=<hex>) */
export function verifySignature(raw: string, header: string | null, secret: string | undefined): boolean {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const a = Buffer.from(header.slice(7), "hex"), b = createHmac("sha256", secret).update(raw).digest();
  return a.length === b.length && timingSafeEqual(a, b);
}

type Raw = { entry?: { changes?: { value?: {
  contacts?: { wa_id?: string; profile?: { name?: string } }[];
  messages?: { id?: string; from?: string; timestamp?: string; type?: string; text?: { body?: string }; button?: { text?: string } }[];
  statuses?: { id?: string; status?: string; recipient_id?: string; errors?: { title?: string }[] }[];
} }[] }[] };

/** what the atelier needs from Meta's envelope: messages (text, or [type]) and delivery statuses */
export function parseWebhook(body: unknown): { messages: WaInbound[]; statuses: WaStatus[] } {
  const messages: WaInbound[] = [], statuses: WaStatus[] = [];
  for (const e of (body as Raw)?.entry ?? []) for (const c of e.changes ?? []) {
    const v = c.value ?? {};
    const names = new Map((v.contacts ?? []).map((x) => [x.wa_id, x.profile?.name ?? null]));
    for (const m of v.messages ?? []) {
      if (!m.id || !m.from) continue;
      const text = m.type === "text" ? (m.text?.body ?? "") : m.type === "button" ? (m.button?.text ?? "") : `[${m.type ?? "message"}]`;
      messages.push({ id: m.id, from: m.from, name: names.get(m.from) ?? null, text: text.slice(0, 4000), at: new Date(Number(m.timestamp) * 1000).toISOString() });
    }
    for (const s of v.statuses ?? []) {
      if (!s.id || !s.recipient_id || !["sent", "delivered", "read", "failed"].includes(s.status ?? "")) continue;
      statuses.push({ id: s.id, status: s.status as WaStatus["status"], to: s.recipient_id, ...(s.errors?.[0]?.title ? { error: s.errors[0].title } : {}) });
    }
  }
  return { messages, statuses };
}
