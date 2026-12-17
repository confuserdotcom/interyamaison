import "server-only";
import { waDigits, whatsappSender } from "@/lib/integrations/whatsapp";
import { automationEnabled } from "@/lib/server/privileged/automations";
import { logService } from "@/lib/server/privileged/serviceLog";
import { noteOnOrder, noteOnRequest } from "@/lib/server/privileged/timeline";
import { noteWhatsAppSent, whatsappWindow } from "@/lib/server/privileged/whatsapp";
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
  const now = p.now ?? new Date();
  try {
    const [windowUntil, templatesOn] = await Promise.all([whatsappWindow(p.phone, now), automationEnabled("wa_templates")]);
    const plan = planSend({ windowUntil, now, templatesOn: !!templatesOn, template: p.template });
    if (plan.mode === "none") return { sent: false };
    const to = waDigits(p.phone);
    const { id } = plan.mode === "text"
      ? await wa.text({ to, text: p.text })
      : await wa.template({ to, name: plan.name, lang: p.lang === "en" ? "en" : "fr", params: plan.params });
    await logService({ service: "whatsapp", direction: "out", kind: plan.mode, ok: true, external_id: id, detail: { to: p.phone } });
    await noteWhatsAppSent(p.phone, now);
    const meta = { channel: "whatsapp", auto: !p.by, wamid: id, mode: plan.mode };
    if ("request" in p.on) {
      await noteOnRequest({ request_id: p.on.request, actor: p.by ?? null, kind: p.by ? "whatsapp" : "auto_reply", body: p.text, meta });
    } else {
      await noteOnOrder({ order_id: p.on.order, actor: p.by ?? null, kind: "whatsapp", body: p.text, meta });
    }
    return { sent: true, id, mode: plan.mode };
  } catch (e) {
    await logService({ service: "whatsapp", direction: "out", kind: "send", ok: false, detail: { to: p.phone, message: String(e).slice(0, 500) } });
    return { sent: false };
  }
}
