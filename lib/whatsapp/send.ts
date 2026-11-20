import "server-only";
import { waDigits, whatsappSender } from "@/lib/integrations/whatsapp";
import { supabaseService } from "@/lib/supabase/service";
import { planSend } from "./policy";

/**
 * Every WhatsApp message the atelier sends goes through here. Never throws: `sent: false`
 * tells the caller to use e-mail or the one-tap button instead. Free unless templates are on.
 * Sent by the system (no `by`), it is noted as automatic and does not count as the atelier's
 * answer; typed by a member of the team (`by`), it counts like a reply on WhatsApp.
 */
export async function sendWhatsApp(p: {
  phone: string; text: string; lang: string; template: { name: string; params: string[] } | null;
  on: { request: string } | { order: string }; by?: string; now?: Date;
}): Promise<{ sent: boolean; id?: string; mode?: "text" | "template" }> {
  const wa = whatsappSender();
  if (!wa) return { sent: false };
  const svc = supabaseService();
  const now = p.now ?? new Date();
  try {
    const [{ data: until }, { data: t }] = await Promise.all([
      svc.rpc("whatsapp_window", { p_phone: p.phone, p_now: now.toISOString() }),
      svc.from("automations").select("enabled").eq("id", "wa_templates").maybeSingle(),
    ]);
    const plan = planSend({ windowUntil: (until as string | null) ?? null, now, templatesOn: !!t?.enabled, template: p.template });
    if (plan.mode === "none") return { sent: false };
    const to = waDigits(p.phone);
    const { id } = plan.mode === "text"
      ? await wa.text({ to, text: p.text })
      : await wa.template({ to, name: plan.name, lang: p.lang === "en" ? "en" : "fr", params: plan.params });
    await svc.from("integration_events").insert({ service: "whatsapp", direction: "out", kind: plan.mode, ok: true, external_id: id, detail: { to: p.phone } });
    await svc.from("whatsapp_contacts").update({ last_out_at: now.toISOString() }).eq("phone", p.phone);
    const meta = { channel: "whatsapp", auto: !p.by, wamid: id, mode: plan.mode };
    if ("request" in p.on) {
      await svc.from("request_events").insert({ request_id: p.on.request, actor: p.by ?? null, kind: p.by ? "whatsapp" : "auto_reply", body: p.text, meta });
    } else {
      await svc.from("order_events").insert({ order_id: p.on.order, actor: p.by ?? null, kind: "whatsapp", body: p.text, meta });
    }
    return { sent: true, id, mode: plan.mode };
  } catch (e) {
    await svc.from("integration_events").insert({ service: "whatsapp", direction: "out", kind: "send", ok: false, detail: { to: p.phone, message: String(e).slice(0, 500) } });
    return { sent: false };
  }
}
