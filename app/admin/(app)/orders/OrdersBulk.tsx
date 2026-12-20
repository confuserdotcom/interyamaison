"use client";
import { useKitLang } from "@/lib/admin/lang-context";

import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useCallback, useContext, useId, useMemo, useState, useTransition } from "react";
import { Truck } from "lucide-react";
import { fieldLook, primaryLook, quietLook, type RowSelect, SelectionBar, Sheet, toast, useSelection } from "@/components/admin/ui";
import { SLOT_LABEL, SLOTS } from "@/lib/deliveries/plan";
import { Field } from "../deliveries/fields";
import { planDeliveries } from "./bulkActions";

/** an order that can be planned from the list: a "Prête" atelier order */
export type PlannableOrder = { id: string; number: string; client: string };

const Ctx = createContext<RowSelect | null>(null);

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

type Lang = "fr" | "en";
const T = {
  fr: {
    planned: (n: number) => plural(n, "livraison prévue", "livraisons prévues"),
    refused: (n: number) => plural(n, "refusée", "refusées"),
    plan: "Prévoir la livraison",
    title: (n: number) => `Livrer ${plural(n, "commande", "commandes")}`,
    hint: "Une livraison par commande, dans la camionnette de l'atelier, à l'adresse du client. Pour un coursier ou une autre adresse, prévoyez-la depuis la commande.",
    day: "Jour",
    slot: "Moment",
    noSlot: "Pas encore fixé",
    slots: SLOT_LABEL,
    cancel: "Annuler",
    go: (n: number) => `Prévoir ${plural(n, "livraison", "livraisons")}`,
    all: "Sélectionner toutes les commandes prêtes",
  },
  en: {
    planned: (n: number) => plural(n, "delivery planned", "deliveries planned"),
    refused: (n: number) => `${n} refused`,
    plan: "Plan delivery",
    title: (n: number) => `Deliver ${plural(n, "order", "orders")}`,
    hint: "One delivery per order, in the workshop's van, to the client's address. For a courier or another address, plan it from the order.",
    day: "Day",
    slot: "Time",
    noSlot: "Not set yet",
    slots: { morning: "Morning", afternoon: "Afternoon", evening: "Evening" } satisfies typeof SLOT_LABEL,
    cancel: "Cancel",
    go: (n: number) => `Plan ${plural(n, "delivery", "deliveries")}`,
    all: "Select every ready order",
  },
} as const;

/**
 * Ticking ready orders on Commandes and planning their delivery together (CON-124): one day and
 * one slot, in the atelier's van. The sheet is the question before anything changes; planning
 * sends nothing to the clients (their message goes when the van leaves), and a planned delivery
 * is changed or cancelled from its order, so the toast has no Annuler.
 */
export function OrdersBulk({ orders, today, lang: forcedLang, children }: { orders: PlannableOrder[]; today: string; lang?: Lang; children: ReactNode }) {
  const lang = useKitLang(forcedLang);
  const t = T[lang];
  const order = useMemo(() => orders.map((o) => o.id), [orders]);
  const byId = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const name = useCallback((id: string) => {
    const o = byId.get(id);
    return o ? `${o.number} ${o.client}` : "";
  }, [byId]);
  const { select, ids, count, clear } = useSelection(order, name, lang);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const router = useRouter();
  const errId = useId();

  const submit = (f: FormData) =>
    start(async () => {
      setError("");
      const r = await planDeliveries(ids, { planned_on: f.get("planned_on"), slot: f.get("slot") });
      if ("error" in r) {
        // a wrong day stays in the sheet, next to the field
        setError(r.error);
        return;
      }
      setOpen(false);
      if (!r.failed.length) toast(`${t.planned(r.planned)}.`);
      else {
        const first = byId.get(r.failed[0].id);
        toast.warning(`${t.planned(r.planned)}, ${t.refused(r.failed.length)}. ${first?.number ?? ""} : ${r.failed[0].error}`);
      }
      clear();
      router.refresh();
    });

  return (
    <Ctx.Provider value={select}>
      {children}
      <SelectionBar count={count} onClear={clear}>
        <button type="button" className={primaryLook} onClick={() => { setError(""); setOpen(true); }} data-bulk-plan>
          <Truck aria-hidden="true" size={16} />
          {t.plan}
        </button>
      </SelectionBar>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        purpose="form"
        title={t.title(count)}
      >
        <form action={submit} className="flex flex-col gap-5" data-bulk-plan-form>
          <p className="text-sm text-[var(--color-text-secondary)]">{t.hint}</p>
          <Field label={t.day}>
            {(a) => <input {...a} type="date" name="planned_on" min={today} defaultValue={today} required className={fieldLook}
              aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined} />}
          </Field>
          <Field label={t.slot} optional>
            {(a) => (
              <select {...a} name="slot" defaultValue="" className={fieldLook}>
                <option value="">{t.noSlot}</option>
                {SLOTS.map((s) => <option key={s} value={s}>{t.slots[s]}</option>)}
              </select>
            )}
          </Field>
          {error && <p id={errId} role="alert" className="text-sm text-[var(--color-text-error)]">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" className={quietLook} onClick={() => setOpen(false)}>{t.cancel}</button>
            <button type="submit" className={primaryLook} disabled={busy} data-bulk-plan-go>
              {busy ? "…" : t.go(count)}
            </button>
          </div>
        </form>
      </Sheet>
    </Ctx.Provider>
  );
}

/** the selection, for the list to draw its boxes (the Orders view, CON-133); null outside OrdersBulk */
export const useOrderSelect = () => useContext(Ctx);
