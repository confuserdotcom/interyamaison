"use client";
import { useT } from "@/app/admin/Providers";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormField, Sheet, toast } from "@/components/admin/ui";
import { Segmented } from "@/components/admin/ui/segmented";
import { UNIT_LABEL, type Unit } from "@/lib/stock/bom";
import { fr } from "@/lib/admin/i18n/core";
import { Alert } from "../../Alert";
import { moveStock } from "./actions";
import { field, primary, quiet } from "./ui";

const WORDS = {
  receive: { btn: fr("Recevoir"), qty: fr("Quantité reçue"), help: fr("Ce qui arrive du fournisseur."), go: fr("Ajouter au stock") },
  adjust: { btn: fr("Corriger"), qty: fr("Différence"), help: fr("Par exemple -2 pour deux de moins (casse), 3 pour trois de plus."), go: fr("Enregistrer la correction") },
  count: { btn: fr("Compter"), qty: fr("Quantité sur l'étagère"), help: fr("Ce que vous comptez maintenant ; l'écart est enregistré."), go: fr("Enregistrer l'inventaire") },
} as const;
type K = keyof typeof WORDS;

/**
 * Receive, correct or count one material. One button per row opens a sheet (CON-75: the old
 * list had three buttons and an inline form per row); receiving is the usual move, so it is
 * the one picked first.
 */
export function MoveForm({ id, version, unit, name, main = false, receives = true }: {
  id: string; version: number; unit: Unit; name: string;
  /** it is the page's next step (the material's own page): the solid button */
  main?: boolean;
  /** may write down what came in, and its price; the database refuses the artisan, who counts and takes out */
  receives?: boolean;
}) {
  const t = useT();
  const kinds = (Object.keys(WORDS) as K[]).filter((k) => receives || k !== "receive");
  const first: K = receives ? "receive" : "count";
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<K>(first);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const router = useRouter();

  const submit = (f: FormData) => {
    start(async () => {
      const r = await moveStock(id, version, kind, String(f.get("qty") ?? ""), String(f.get("cost") ?? ""), String(f.get("reason") ?? ""));
      if (r.error) { setError(t(r.error)); return; }
      setOpen(false);
      toast(r.ok ? t(r.ok) : t("Enregistré"));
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
      <button type="button" className={main ? primary : quiet} onClick={() => { setKind(first); setError(undefined); setOpen(true); }}
        aria-label={t("Mouvement de stock : {name}", { name })} data-move-open>
        {t("Mouvement")}
      </button>
      {open && (
        <Sheet
          open
          onOpenChange={(o) => { if (!o) setOpen(false); }}
          title={name}
          purpose="form"
          footer={<>
            <button type="button" className={quiet} onClick={() => setOpen(false)}>{t("Fermer")}</button>
            <button type="submit" form={formId} className={primary} disabled={pending} data-move-save>{pending ? t("Enregistrement…") : t(w.go)}</button>
          </>}
        >
          {/* key: a new kind starts with empty fields */}
          <form id={formId} key={kind} action={submit} className="flex flex-col gap-4" aria-label={`${t(w.btn)} : ${name}`} data-move-form={kind} data-move-for={id}>
            <Segmented<K> label={t("Mouvement")} value={kind} onValueChange={(k) => { setKind(k); setError(undefined); }} className={`grid ${receives ? "grid-cols-3" : "grid-cols-2"} md:inline-flex`}
              options={kinds.map((k) => ({ value: k, label: t(WORDS[k].btn), attrs: { "data-move-kind": k } }))} />
            <FormField label={`${t(w.qty)} (${t(UNIT_LABEL[unit])})`} hint={t(w.help)}>

              <input name="qty" inputMode="decimal" autoComplete="off" required className={field} data-move-qty autoFocus />
            </FormField>
            {kind === "receive" ? (
              <>
                <FormField label={t("Prix à l'unité, en MAD (facultatif)")}>
                  <input name="cost" inputMode="decimal" autoComplete="off" className={field} data-move-cost />
                </FormField>
                <FormField label={t("Note (facultatif)")}>
                  <input name="reason" maxLength={300} placeholder={t("Bon de livraison, facture…")} className={field} data-move-reason />
                </FormField>
              </>
            ) : (
              <FormField label={t("Raison")}>
                <input name="reason" maxLength={300} required placeholder={kind === "count" ? t("Inventaire du mois") : t("Casse, erreur de saisie…")} className={field} data-move-reason />
              </FormField>
            )}
            {error && <Alert kind="bad">{error}</Alert>}
          </form>
        </Sheet>
      )}
    </>
  );
}
