import "server-only";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { pushSender } from "@/lib/integrations/push";
import { notifyNow } from "@/lib/push/server";
import { SITE_URL } from "@/lib/site";
import { supabaseService } from "@/lib/supabase/service";
import { trackUrl } from "@/lib/track/messages";
import { sendWhatsApp } from "@/lib/whatsapp/send";
import { type AutomationDb, type Report, runAutomations } from "./run";

/** the scheduler's database calls, with the service key (server only) */
export function automationDb(): AutomationDb {
  const svc = supabaseService();
  const must = <T>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  return {
    async due(now) {
      const p_now = now.toISOString();
      const [base, reminders] = await Promise.all([svc.rpc("automation_due", { p_now }), svc.rpc("client_reminders", { p_now })]);
      return { ...(must(base) as object), ...(must(reminders) as object) } as never;
    },
    async claim(key, subjects) {
      return (must(await svc.rpc("automation_claim", { p_key: key, p_subjects: subjects })) ?? []) as string[];
    },
    async done(key, subjects, ok, detail) {
      must(await svc.rpc("automation_done", { p_key: key, p_subjects: subjects, p_ok: ok, p_detail: (detail ?? null) as never }));
    },
    async token(quoteId) {
      const l = must(await svc.rpc("link_of_quote", { p_quote: quoteId })) as { token?: string } | null;
      return l?.token ?? null;
    },
    async note(on, text, emailId, key) {
      if ("order" in on) {
        const meta = key === "review_request" ? { auto: true, review: true, email_id: emailId } : { auto: true, reminder: key, email_id: emailId };
        must(await svc.from("order_events").insert({ order_id: on.order, kind: "email", body: text, meta }));
        return;
      }
      if ("request" in on) {
        must(await svc.from("request_events").insert({ request_id: on.request, kind: "email", body: text, meta: { auto: true, reminder: key, email_id: emailId } }));
        return;
      }
      const q = must(await svc.from("quotes").select("request_id, number").eq("id", on.quote).maybeSingle());
      if (q?.request_id) must(await svc.from("request_events").insert({ request_id: q.request_id, kind: "email", body: text, meta: { auto: true, followup: q.number, email_id: emailId } }));
    },
    async log(row) {
      await svc.from("integration_events").insert({ service: "email", direction: "out", ...row });
    },
    async whatsapp({ on, ...p }) {
      let target: { request: string } | { order: string };
      if ("order" in on) target = { order: on.order };
      else if ("request" in on) target = { request: on.request };
      else {
        const q = must(await svc.from("quotes").select("request_id").eq("id", on.quote).maybeSingle());
        if (!q?.request_id) return false;
        target = { request: q.request_id };
      }
      return (await sendWhatsApp({ ...p, on: target })).sent;
    },
  };
}

/** one run with this deployment's keys */
export async function runNow(now = new Date()): Promise<Report> {
  const b = await getBusiness();
  const place = [b.street, b.city].filter(Boolean).join(", ") || null;
  return runAutomations({ db: automationDb(), sender: emailSender(), notify: pushSender() ? notifyNow : null, now, atelier: { name: b.name, email: b.email, place }, admin: SITE_URL, track: trackUrl });
}
