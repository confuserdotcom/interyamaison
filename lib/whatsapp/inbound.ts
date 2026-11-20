import type { WaInbound } from "@/lib/integrations/whatsapp";
import { confirmText, genericReply } from "./messages";

export type StoreResult = { duplicate: true } | {
  duplicate: false; request_id: string; number: string; created: boolean; named: boolean; lang: string; client: string;
};
export type InboundDeps = {
  store(m: WaInbound): Promise<StoreResult>;
  /** once per request: the ledger (automation_sends, key auto_reply, subject "wa:<request id>") */
  claimConfirm(requestId: string): Promise<boolean>;
  autoReplyOn(): Promise<boolean>;
  link(requestId: string): Promise<string | null>;
  send(phone: string, text: string, requestId: string, lang: string): Promise<boolean>;
  atelier: string;
};

/** one client message: stored once; the first one about a request gets a free answer */
export async function handleInbound(m: WaInbound, d: InboundDeps): Promise<"duplicate" | "confirmed" | "generic" | "stored"> {
  const r = await d.store(m);
  if (r.duplicate) return "duplicate";
  if (!(await d.autoReplyOn())) return "stored";
  if (!(await d.claimConfirm(r.request_id))) return "stored";
  const phone = `+${m.from}`;
  if (r.named) {
    const url = await d.link(r.request_id);
    await d.send(phone, confirmText({ lang: r.lang, client: r.client, atelier: d.atelier, number: r.number, url }), r.request_id, r.lang);
    return "confirmed";
  }
  await d.send(phone, genericReply({ lang: r.lang, atelier: d.atelier }), r.request_id, r.lang);
  return "generic";
}
