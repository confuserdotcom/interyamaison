"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormField, Sheet, toast } from "@/components/admin/ui";
import { Segmented } from "@/components/admin/ui/segmented";
import { UNIT_LABEL, type Unit } from "@/lib/stock/bom";
import { Alert } from "../../Alert";
import { moveStock } from "./actions";
import { field, primary, quiet } from "./ui";

const WORDS = {
  receive: { btn: "Recevoir", qty: "Quantité reçue", help: "Ce qui arrive du fournisseur.", go: "Ajouter au stock" },
  adjust: { btn: "Corriger", qty: "Différence", help: "Par exemple -2 pour deux de moins (casse), 3 pour trois de plus.", go: "Enregistrer la correction" },
  count: { btn: "Compter", qty: "Quantité sur l'étagère", help: "Ce que vous comptez maintenant ; l'écart est enregistré.", go: "Enregistrer l'inventaire" },
} as const;
type K = keyof typeof WORDS;

/**
 * Receive, correct or count one material. One button per row opens a sheet (CON-75: the old
 * list had three buttons and an inline form per row); receiving is the usual move, so it is
 * the one picked first.
 */
export function MoveForm({ id, version, unit, name }: { id: string; version: number; unit: Unit; name: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<K>("receive");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const router = useRouter();

  const submit = (f: FormData) => {
    start(async () => {
      const r = await moveStock(id, version, kind, String(f.get("qty") ?? ""), String(f.get("cost") ?? ""), String(f.get("reason") ?? ""));
      if (r.error) { setError(r.error); return; }
      setOpen(false);
      toast(r.ok ?? "Enregistré");
      // the list is paged: name the material just moved so it stays on screen when it leaves the low group
      const u = new URL(window.location.href);
      u.searchParams.set("vu", id);
      router.replace(`${u.pathname}${u.search}`, { scroll: false });
    });
  };
  const w = WORDS[kind];
  const formId = `move-${id}`;

  return (
    <>
      <button type="button" className={quiet} onClick={() => { setKind("receive"); setError(undefined); setOpen(true); }}
        aria-label={`Mouvement de stock : ${name}`} data-move-open>
        Mouvement
      </button>
      {open && (
        <Sheet
          open
          onOpenChange={(o) => { if (!o) setOpen(false); }}
          title={name}
          purpose="form"
          footer={<>
            <button type="button" className={quiet} onClick={() => setOpen(false)}>Fermer</button>
            <button type="submit" form={formId} className={primary} disabled={pending} data-move-save>{pending ? "Enregistrement…" : w.go}</button>
          </>}
        >
          {/* key: a new kind starts with empty fields */}
          <form id={formId} key={kind} action={submit} className="flex flex-col gap-4" aria-label={`${w.btn} : ${name}`} data-move-form={kind} data-move-for={id}>
            <Segmented<K> label="Mouvement" value={kind} onValueChange={(k) => { setKind(k); setError(undefined); }} className="grid grid-cols-3 md:inline-flex"
              options={(Object.keys(WORDS) as K[]).map((k) => ({ value: k, label: WORDS[k].btn, attrs: { "data-move-kind": k } }))} />
            <FormField label={`${w.qty} (${UNIT_LABEL[unit]})`} hint={w.help}>
              <input name="qty" inputMode="decimal" autoComplete="off" required className={field} data-move-qty autoFocus />
            </FormField>
            {kind === "receive" ? (
              <>
                <FormField label="Prix à l'unité, en MAD (facultatif)">
                  <input name="cost" inputMode="decimal" autoComplete="off" className={field} data-move-cost />
                </FormField>
                <FormField label="Note (facultatif)">
                  <input name="reason" maxLength={300} placeholder="Bon de livraison, facture…" className={field} data-move-reason />
                </FormField>
              </>
            ) : (
              <FormField label="Raison">
                <input name="reason" maxLength={300} required placeholder={kind === "count" ? "Inventaire du mois" : "Casse, erreur de saisie…"} className={field} data-move-reason />
              </FormField>
            )}
            {error && <Alert kind="bad">{error}</Alert>}
          </form>
        </Sheet>
      )}
    </>
  );
}
