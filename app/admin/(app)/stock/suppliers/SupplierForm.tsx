"use client";
import { useT } from "@/app/admin/Providers";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { FormField, Sheet, toast } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { type SupplierState, saveSupplier } from "../actions";
import { field, primary, quiet } from "../ui";

export type SupplierValues = { id?: string; version?: number; name: string; phone: string; email: string; lead: string; note: string; active: boolean };

const EMPTY: SupplierValues = { name: "", phone: "", email: "", lead: "", note: "", active: true };

/**
 * Add a supplier, or change one (manager), in a sheet over the list (CON-75: the old page
 * had every supplier's form open inline, 395 inputs on one page).
 */
export function SupplierButton({ v, label, primaryLook }: { v?: SupplierValues; label: string; primaryLook?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={primaryLook ? primary : quiet} onClick={() => setOpen(true)}
        aria-label={v ? t("Modifier {name}", { name: v.name }) : undefined} data-supplier-edit={v?.id ?? "new"}>
        {label}
      </button>
      {open && <SupplierSheet v={v ?? EMPTY} onClose={() => setOpen(false)} />}
    </>
  );
}

function SupplierSheet({ v, onClose }: { v: SupplierValues; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const [state, action, pending] = useActionState<SupplierState, FormData>(async (prev, f) => {
    const r = await saveSupplier(prev, f);
    if (r.ok) {
      toast(t(r.ok));
      router.refresh();
      onClose();
    }
    return r;
  }, { seq: 0 });
  const isNew = !v.id;
  // after a refusal, show what was typed: the fields remount with it (React empties a form after its action)
  const shown = state.values ? { ...v, ...state.values, active: isNew ? true : state.values.active } : v;
  const formId = `supplier-${v.id ?? "new"}`;

  return (
    <Sheet
      open
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={isNew ? t("Nouveau fournisseur") : v.name}
      purpose="form"
      width={560}
      footer={<>
        <button type="button" className={quiet} onClick={onClose}>Annuler</button>
        <button type="submit" form={formId} className={primary} disabled={pending} data-supplier-save>
          {pending ? "Enregistrement…" : isNew ? "Ajouter le fournisseur" : "Enregistrer"}
        </button>
      </>}
    >
      <form id={formId} key={state.seq} action={action} className="flex flex-col gap-4" noValidate data-supplier-form={v.id ?? "new"}>
        {v.id && <input type="hidden" name="id" value={v.id} />}
        <input type="hidden" name="version" value={v.version ?? 0} />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("Nom")}><input name="name" defaultValue={shown.name} maxLength={120} required className={field} data-supplier-name autoFocus={isNew} /></FormField>
          <FormField label={t("Téléphone")}><input name="phone" type="tel" defaultValue={shown.phone} maxLength={40} className={field} data-supplier-phone /></FormField>
          <FormField label="E-mail"><input name="email" type="email" defaultValue={shown.email} maxLength={200} className={field} /></FormField>
          <FormField label={t("Délai de livraison, en jours")}><input name="lead" inputMode="numeric" defaultValue={shown.lead} maxLength={3} className={field} data-supplier-lead /></FormField>
        </div>
        <FormField label={t("Note")}><input name="note" defaultValue={shown.note} maxLength={500} className={field} /></FormField>
        {isNew ? (
          <input type="hidden" name="active" value="on" />
        ) : (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" name="active" value="on" defaultChecked={shown.active} className="size-5 accent-[var(--color-accent)]" data-supplier-active />
            <span>{t("Fournisseur actif")}</span>
          </label>
        )}
        {state.error && <Alert kind="bad">{t(state.error)}</Alert>}

      </form>
    </Sheet>
  );
}
