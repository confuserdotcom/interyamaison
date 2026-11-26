import { after } from "next/server";
import { getBusiness } from "@/lib/businessFacts";
import { parseWebhook, verifySignature } from "@/lib/integrations/whatsapp";
import { supabaseService } from "@/lib/supabase/service";
import { trackUrl } from "@/lib/track/messages";
import { handleInbound } from "@/lib/whatsapp/inbound";
import { sendWhatsApp } from "@/lib/whatsapp/send";
import { whatsappPush } from "@/lib/push/messages";
import { notifyNow } from "@/lib/push/server";
import type { StoreResult } from "@/lib/whatsapp/inbound";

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
    const svc = supabaseService();
    const b = await getBusiness();
    for (const m of messages) {
      await handleInbound(m, {
        atelier: b.name,
        store: async (x) => {
          const { data, error } = await svc.rpc("whatsapp_inbound", { p_msg: x });
          if (error) throw new Error(error.message);
          const r = data as unknown as StoreResult;
          if (!r.duplicate) await notifyNow("whatsapp_in", whatsappPush({ number: r.number, client: r.client }));
          return r as never;
        },
        // once per request, in the same ledger as the hourly jobs
        claimConfirm: async (id) => ((await svc.rpc("automation_claim", { p_key: "auto_reply", p_subjects: [`wa:${id}`] })).data ?? []).length > 0,
        autoReplyOn: async () => !!(await svc.from("automations").select("enabled").eq("id", "auto_reply").maybeSingle()).data?.enabled,
        link: async (id) => {
          const { data } = await svc.from("client_links").select("token, expires_at").eq("request_id", id).maybeSingle();
          return data && (!data.expires_at || data.expires_at > new Date().toISOString()) ? trackUrl(data.token) : null;
        },
        send: async (phone, text, id, lang) => {
          const { sent } = await sendWhatsApp({ phone, text, lang, template: null, on: { request: id } });
          // a failed send is given back, so the next message tries again
          await svc.rpc("automation_done", { p_key: "auto_reply", p_subjects: [`wa:${id}`], p_ok: sent, p_detail: null as never });
          return sent;
        },
      }).catch(async (e) => {
        await svc.from("integration_events").insert({ service: "whatsapp", direction: "in", kind: "error", ok: false, detail: { message: String(e).slice(0, 500) } });
      });
    }
    for (const s of statuses) {
      await svc.from("integration_events").update({ ok: s.status !== "failed", detail: { to: `+${s.to}`, status: s.status, ...(s.error ? { error: s.error } : {}) } })
        .eq("service", "whatsapp").eq("external_id", s.id);
    }
  });
  return new Response("ok", { status: 200 });
}
