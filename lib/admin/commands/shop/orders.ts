import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { convertRefusal } from "@/lib/admin/convert";
import { orderStatuses } from "@/lib/admin/orders";
import { toE164 } from "@/lib/admin/phone";
import { parseMAD } from "@/lib/money";
import { PAY_METHOD, type PayMethod } from "@/lib/quotes/labels";
import { ORDER_REF } from "@/lib/shop/order";
import { invalidField, refusedBy } from "../said";
import { type Ctx, command } from "../types";

/* Web orders from the shop (shop_orders), until they become atelier orders. */

const REF = z.string().regex(ORDER_REF);
const DAY = z.iso.date();
const METHODS = (Object.keys(PAY_METHOD) as PayMethod[]).filter((m) => m !== "cmi") as [PayMethod, ...PayMethod[]];

function refreshShopOrder(ctx: Ctx, ref?: string) {
  if (ref) ctx.refresh.path(`/admin/commandes/${ref}`);
  ctx.refresh.path("/admin/orders");
}

/** a web order's step and the team's note, at the version read. Rung "undo": the client is not told */
export const saveShopOrder = command<{ ref: string; version: number; status: string; staffNote: string }, { version: number }>({
  name: "shop.save_order",
  cap: "sales.write",
  rung: "undo",
  label: { fr: "Changer l'étape ou la note d'une commande du site", en: "Change a web order's step or note" },
  input: z.object({ ref: REF, version: z.number().int(), status: z.enum(orderStatuses as [string, ...string[]]), staffNote: z.string().max(2000) }),
  async run(ctx, { ref, version, status, staffNote }) {
    const { data, error } = await ctx.sb.from("shop_orders").update({ status, staff_note: staffNote } as never).eq("ref", ref).eq("version", version).select("version").maybeSingle();
    if (error) return { ok: false, failed: fr("Enregistrement impossible. Réessayez.") };
    if (!data) return { ok: false, conflict: fr("Modifiée entre-temps par quelqu'un d'autre. Rechargez la page.") };
    refreshShopOrder(ctx, ref);
    return { ok: true, value: { version: (data as { version: number }).version } };
  },
});

/**
 * "Convert to atelier order" (CON-24, ADR 0002): one database call does it all or nothing, copies
 * the amounts as the website charged them, and gives back the same atelier order if it was
 * converted already. Rung "tap": it makes an order and moves the money record.
 */
export const convertShopOrder = command<{ ref: string; version: number }, { order: string }>({
  name: "shop.convert_order",
  cap: "sales.write",
  rung: "tap",
  label: { fr: "Transformer une commande du site en commande atelier", en: "Turn a web order into an atelier order" },
  input: z.object({ ref: REF, version: z.number().int() }),
  async run(ctx, { ref, version }) {
    const { data: o } = await ctx.sb.from("shop_orders").select("phone").eq("ref", ref).maybeSingle();
    if (!o) return { ok: false, conflict: convertRefusal({ message: "not_found" }) };
    const { data: number, error } = await ctx.sb.rpc("convert_shop_order", {
      p_ref: ref, p_version: version,
      // an unreadable number gives null, and the function then finds the client by e-mail;
      // the generated types cannot say "or null", hence the cast
      p_phone: toE164(o.phone) as string,
    });
    if (error || !number) return { ok: false, invalid: convertRefusal(error) };
    refreshShopOrder(ctx, ref);
    return { ok: true, value: { order: number } };
  },
});

/**
 * Money the team took for a web order (cash, transfer, cheque, terminal, cash on delivery): a row in
 * the one payments ledger (CON-52, ADR 0020). Whole dirhams until CON-210. Rung "tap".
 */
export const recordShopPayment = command<{ ref: string; method: PayMethod; amount: string; receivedOn: string; note?: string }, { amount: number }>({
  name: "shop.record_payment",
  cap: "payments.write",
  rung: "tap",
  label: { fr: "Noter un paiement sur une commande du site", en: "Record a payment on a web order" },
  input: z.object({ ref: REF, method: z.enum(METHODS), amount: z.string().max(20), receivedOn: DAY, note: z.string().max(500).optional() }),
  async run(ctx, { ref, method, amount: typed, receivedOn, note }) {
    const amount = parseMAD(typed.trim());
    if (!amount || amount % 100 !== 0) return invalidField("amount", fr("Le montant n'est pas valable : en dirhams entiers (par exemple 1 200)."));
    const { error } = await ctx.sb.rpc("record_shop_payment", { p_ref: ref, p_method: method, p_amount_c: amount, p_on: receivedOn, p_note: note?.trim() || (null as unknown as string) });
    if (error) return refusedBy(error);
    refreshShopOrder(ctx, ref);
    ctx.refresh.path("/admin");
    return { ok: true, value: { amount } };
  },
});

/**
 * What the team says of a client's receipt (CON-298, ADR 0027): the money arrived, which writes one
 * row in the payments ledger, or it did not, with the reason the client reads on their order page.
 */
export const decideReceipt = command<{ id: string; act: "confirm" | "refuse"; amount?: string; receivedOn?: string; reason?: string }, { act: "confirm" | "refuse"; amount: number | null }>({
  name: "shop.decide_receipt",
  cap: "payments.write",
  rung: "tap",
  label: { fr: "Confirmer ou refuser le reçu d'un client", en: "Confirm or refuse a client's receipt" },
  input: z.object({ id: z.uuid(), act: z.enum(["confirm", "refuse"]), amount: z.string().max(20).optional(), receivedOn: z.string().max(10).optional(), reason: z.string().max(300).optional() }),
  async run(ctx, { id, act, amount: typed, receivedOn, reason }) {
    let error;
    let amount: number | null = null;
    if (act === "refuse") {
      const why = reason?.trim();
      if (!why) return invalidField("reason", fr("Écrivez la raison : le client la lira."));
      ({ error } = await ctx.sb.rpc("refuse_shop_receipt", { p_id: id, p_reason: why }));
    } else {
      amount = parseMAD((typed ?? "").trim());
      if (!amount) return invalidField("amount", fr("Le montant n'est pas valable."));
      if (!receivedOn || !DAY.safeParse(receivedOn).success) return invalidField("receivedOn", fr("Indiquez la date du paiement."));
      ({ error } = await ctx.sb.rpc("confirm_shop_receipt", { p_id: id, p_amount_c: amount, p_on: receivedOn }));
    }
    if (error) return refusedBy(error);
    // every web order page: the receipt row does not say which order here
    ctx.refresh.path("/admin/commandes/[ref]", "page");
    ctx.refresh.path("/admin/orders");
    ctx.refresh.path("/admin");
    return { ok: true, value: { act, amount } };
  },
});
