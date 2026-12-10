"use client";

import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useCallback, useContext, useId, useMemo, useState, useTransition } from "react";
import { Truck } from "lucide-react";
import { fieldLook, primaryLook, quietLook, type RowSelect, SelectBox, SelectionBar, Sheet, toast, useSelection } from "@/components/admin/ui";
import { SLOT_LABEL, SLOTS } from "@/lib/deliveries/plan";
import { planDeliveries } from "./bulkActions";

/** an order that can be planned from the list: a "Prête" atelier order */
export type PlannableOrder = { id: string; number: string; client: string };

const Ctx = createContext<RowSelect | null>(null);

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/**
 * Ticking ready orders on Commandes and planning their delivery together (CON-124): one day and
 * one slot, in the atelier's van. The sheet is the question before anything changes; planning
 * sends nothing to the clients (their message goes when the van leaves), and a planned delivery
 * is changed or cancelled from its order, so the toast has no Annuler.
 */
export function OrdersBulk({ orders, today, children }: { orders: PlannableOrder[]; today: string; children: ReactNode }) {
  const order = useMemo(() => orders.map((o) => o.id), [orders]);
  const byId = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const name = useCallback((id: string) => {
    const o = byId.get(id);
    return o ? `${o.number} ${o.client}` : "";
  }, [byId]);
  const { select, ids, count, clear } = useSelection(order, name);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const router = useRouter();
  const dayId = useId(), slotId = useId(), errId = useId();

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
      if (!r.failed.length) toast(`${plural(r.planned, "livraison prévue", "livraisons prévues")}.`);
      else {
        const first = byId.get(r.failed[0].id);
        toast(`${plural(r.planned, "livraison prévue", "livraisons prévues")}, ${plural(r.failed.length, "refusée", "refusées")}. ${first?.number ?? ""} : ${r.failed[0].error}`);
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
          Prévoir la livraison
        </button>
      </SelectionBar>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        purpose="form"
        title={`Livrer ${plural(count, "commande", "commandes")}`}
      >
        <form action={submit} className="flex flex-col gap-4" data-bulk-plan-form>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Une livraison par commande, dans la camionnette de l&apos;atelier, à l&apos;adresse du client. Pour un coursier ou une autre adresse, prévoyez-la depuis la commande.
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={dayId} className="text-sm font-medium">Jour</label>
            <input id={dayId} type="date" name="planned_on" min={today} defaultValue={today} required className={fieldLook}
              aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={slotId} className="text-sm font-medium">Moment <span className="font-normal text-[var(--color-text-secondary)]">(facultatif)</span></label>
            <select id={slotId} name="slot" defaultValue="" className={fieldLook}>
              <option value="">À fixer</option>
              {SLOTS.map((s) => <option key={s} value={s}>{SLOT_LABEL[s]}</option>)}
            </select>
          </div>
          {error && <p id={errId} role="alert" className="text-sm text-[var(--color-text-error)]">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" className={quietLook} onClick={() => setOpen(false)}>Annuler</button>
            <button type="submit" className={primaryLook} disabled={busy} data-bulk-plan-go>
              {busy ? "…" : `Prévoir ${plural(count, "livraison", "livraisons")}`}
            </button>
          </div>
        </form>
      </Sheet>
    </Ctx.Provider>
  );
}

/** the box on one order; an order that cannot be planned from here, or a list outside OrdersBulk, has none */
export function OrderBox({ id }: { id: string }) {
  const select = useContext(Ctx);
  if (!select) return null;
  return <SelectBox checked={select.on(id)} onToggle={(range) => select.toggle(id, range)} label={select.label(id)} />;
}

/** the header box: every ready order on the page */
export function AllOrdersBox() {
  const select = useContext(Ctx);
  if (!select) return null;
  return <SelectBox checked={select.all} onToggle={select.toggleAll} label="Sélectionner toutes les commandes prêtes" />;
}
