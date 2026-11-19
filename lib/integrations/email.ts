import { IntegrationError } from "./types";

export type Attachment = { filename: string; content: Buffer };
export type EmailMessage = { to: string; subject: string; html: string; text: string; replyTo?: string; attachments?: Attachment[] };
export interface EmailSender { send(m: EmailMessage): Promise<{ id: string }> }

export function resendSender(key: string, from: string, fetchImpl: typeof fetch = fetch, api = "https://api.resend.com"): EmailSender {
  return {
    async send(m) {
      // a hung email service must not hold a page: give up after 10 s
      const r = await fetchImpl(`${api}/emails`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text, ...(m.replyTo ? { reply_to: m.replyTo } : {}),
          ...(m.attachments?.length ? { attachments: m.attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })) } : {}) }),
      });
      if (!r.ok) throw new IntegrationError("email", `${r.status} ${(await r.text()).slice(0, 300)}`);
      return { id: (await r.json()).id as string };
    },
  };
}

export function fakeSender(): EmailSender & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return { sent, async send(m) { sent.push(m); return { id: `fake-${sent.length}` }; } };
}

/** the real sender when this deployment has a key, otherwise null (features then hide) */
export function emailSender(): EmailSender | null {
  const key = process.env.RESEND_API_KEY, from = process.env.EMAIL_FROM;
  return key && from ? resendSender(key, from, fetch, localApi(process.env.EMAIL_API_URL)) : null;
}

/** a stand-in mail server for the browser tests: only ever on this machine, never elsewhere */
export const localApi = (u: string | undefined) =>
  u && /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(u) ? u : "https://api.resend.com";
