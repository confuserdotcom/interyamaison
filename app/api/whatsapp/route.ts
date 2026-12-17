import { after } from "next/server";
import { getBusiness } from "@/lib/businessFacts";
import { parseWebhook, verifySignature } from "@/lib/integrations/whatsapp";
import { automationEnabled, claimAutomation, finishAutomation } from "@/lib/server/privileged/automations";
import { logService, setWhatsAppStatus } from "@/lib/server/privileged/serviceLog";
import { linkOfRequest, storeInbound } from "@/lib/server/privileged/whatsapp";
import { trackUrl } from "@/lib/track/messages";
import { handleInbound } from "@/lib/whatsapp/inbound";
import { sendWhatsApp } from "@/lib/whatsapp/send";
import { whatsappPush } from "@/lib/push/messages";
import { notifyNow } from "@/lib/push/server";

export const dynamic = "force-dynamic";

/** Meta checks the address once, with the verify token chosen in its dashboard */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!token || u.searchParams.get("hub.mode") !== "subscribe" || u.searchParams.get("hub.verify_token") !== token) {
    return new Response("forbidden", { status: 403 });
  }
  return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
}

/** messages and delivery statuses; answered at once, handled after (Meta retries slow answers) */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)) {
    return new Response("bad signature", { status: 401 });
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const { messages, statuses } = parseWebhook(body);
  after(async () => {
    const b = await getBusiness();
    for (const m of messages) {
      await handleInbound(m, {
        atelier: b.name,
        store: async (x) => {
          const r = await storeInbound(x);
          if (!r.duplicate) await notifyNow("whatsapp_in", whatsappPush({ number: r.number, client: r.client }));
          return r;
        },
        // once per request, in the same ledger as the hourly jobs
        claimConfirm: async (id) => (await claimAutomation("auto_reply", [`wa:${id}`]).catch(() => [])).length > 0,
        autoReplyOn: async () => !!(await automationEnabled("auto_reply")),
        link: async (id) => {
          const token = await linkOfRequest(id);
          return token && trackUrl(token);
        },
        send: async (phone, text, id, lang) => {
          const { sent } = await sendWhatsApp({ phone, text, lang, template: null, on: { request: id } });
          // a failed send is given back, so the next message tries again
          await finishAutomation("auto_reply", [`wa:${id}`], sent).catch(() => {});
          return sent;
        },
      }).catch(async (e) => {
        await logService({ service: "whatsapp", direction: "in", kind: "error", ok: false, detail: { message: String(e).slice(0, 500) } });
      });
    }
    for (const s of statuses) {
      await setWhatsAppStatus(s.id, s.status !== "failed", { to: `+${s.to}`, status: s.status, ...(s.error ? { error: s.error } : {}) });
    }
  });
  return new Response("ok", { status: 200 });
}
