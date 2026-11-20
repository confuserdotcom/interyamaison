import webpush from "web-push";
import { SITE_URL } from "@/lib/site";

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string; tag?: string };
export type PushResult = "ok" | "gone" | "failed";
export interface PushSender { publicKey: string; send(s: PushSub, p: PushPayload): Promise<PushResult> }
type Keys = { publicKey: string; privateKey: string; subject: string };

/** a stand-in push service for the browser tests: only ever on this machine */
export const localPushApi = (u: string | undefined) => (u && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(u) ? u : undefined);

/** web-push encrypts and signs; we post it ourselves, so a stand-in can receive it and a timeout applies */
export function vapidSender(k: Keys, fetchImpl: typeof fetch = fetch, local?: string): PushSender {
  return {
    publicKey: k.publicKey,
    async send(s, p) {
      const safe = s.endpoint.startsWith("https://") || (!!local && s.endpoint.startsWith(`${local}/`));
      if (!safe) return "failed";
      try {
        const d = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(p), {
          vapidDetails: { subject: k.subject, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 24 * 3600, urgency: "high",
        });
        const r = await fetchImpl(d.endpoint, { method: d.method, headers: d.headers as Record<string, string>, body: d.body as BodyInit, signal: AbortSignal.timeout(10_000) });
        if (r.status === 404 || r.status === 410) return "gone";
        return r.ok ? "ok" : "failed";
      } catch (e) {
        console.error("[push] send failed:", String(e).slice(0, 200));
        return "failed";
      }
    },
  };
}

export function fakePush(results: Record<string, PushResult> = {}): PushSender & { sent: (PushSub & { payload: PushPayload })[] } {
  const sent: (PushSub & { payload: PushPayload })[] = [];
  return { publicKey: "fake", sent, send: async (s, payload) => { sent.push({ ...s, payload }); return results[s.endpoint] ?? "ok"; } };
}

/** push services accept only an https: or mailto: contact; a local http address falls back to mailto */
export const vapidSubject = (env: string | undefined, site: string) =>
  env && /^(https:|mailto:)/.test(env) ? env : site.startsWith("https://") ? site : "mailto:admin@localhost";

/** this deployment's sender, or null without keys (the features then hide) */
export function pushSender(): PushSender | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY, privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return vapidSender({ publicKey, privateKey, subject: vapidSubject(process.env.VAPID_SUBJECT, SITE_URL) }, fetch, localPushApi(process.env.PUSH_API_URL));
}
