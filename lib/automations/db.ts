import "server-only";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { pushSender } from "@/lib/integrations/push";
import { notifyNow } from "@/lib/push/server";
import { SITE_URL } from "@/lib/site";
import { automationsDue, claimAutomation, finishAutomation, linkTokenOfQuote, requestOfQuote } from "@/lib/server/privileged/automations";
import { logEmail } from "@/lib/server/privileged/serviceLog";
import { noteOnOrder, noteOnRequest } from "@/lib/server/privileged/timeline";
import { trackUrl } from "@/lib/track/messages";
import { sendWhatsApp } from "@/lib/whatsapp/send";
import { type AutomationDb, type Report, runAutomations } from "./run";

/** a note the timeline lost fails the send's bookkeeping, as it always did */
const noted = (error: { message: string } | null) => { if (error) throw new Error(error.message); };

/** the scheduler's database calls (server only) */
const db: AutomationDb = {
  due: async (now) => (await automationsDue(now)) as never,
  claim: claimAutomation,
  done: finishAutomation,
  token: linkTokenOfQuote,
  async note(on, text, emailId, key) {
    if ("order" in on) {
      const meta = key === "review_request" ? { auto: true, review: true, email_id: emailId } : { auto: true, reminder: key, email_id: emailId };
      noted(await noteOnOrder({ order_id: on.order, kind: "email", body: text, meta }));
      return;
    }
    if ("request" in on) {
      noted(await noteOnRequest({ request_id: on.request, kind: "email", body: text, meta: { auto: true, reminder: key, email_id: emailId } }));
      return;
    }
    const q = await requestOfQuote(on.quote);
    if (q?.request_id) noted(await noteOnRequest({ request_id: q.request_id, kind: "email", body: text, meta: { auto: true, followup: q.number, email_id: emailId } }));
  },
  log: logEmail,
  async whatsapp({ on, ...p }) {
    let target: { request: string } | { order: string };
    if ("order" in on) target = { order: on.order };
    else if ("request" in on) target = { request: on.request };
    else {
      const q = await requestOfQuote(on.quote);
      if (!q?.request_id) return false;
      target = { request: q.request_id };
    }
    return (await sendWhatsApp({ ...p, on: target })).sent;
  },
};

/** one run with this deployment's keys */
export async function runNow(now = new Date()): Promise<Report> {
  const b = await getBusiness();
  const place = [b.street, b.city].filter(Boolean).join(", ") || null;
  return runAutomations({ db, sender: emailSender(), notify: pushSender() ? notifyNow : null, now, atelier: { name: b.name, email: b.email, place }, admin: SITE_URL, track: trackUrl,
    // off until the owner says yes to asking real clients for a review (ADR 0035)
    reviewAsk: process.env.REVIEW_ASK_SEND === "on" });
}
