"use client";
import { useT } from "@/app/admin/Providers";
import { ConfirmDialog } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import type { PriceChange } from "@/lib/shop/priceChanges";

/** "These prices will change": the server's own list, before and after, before anything is saved. */
export function PriceConfirm({ changes, onConfirm, onClose, live }: { changes: PriceChange[] | null; onConfirm: () => void; onClose: () => void; live: boolean }) {
  const t = useT();
  const dh = (n: number, plus: boolean) => `${plus ? "+ " : ""}${n.toLocaleString(t.lang === "fr" ? "fr-FR" : "en")} DH`;
  return (
    <ConfirmDialog
      open={!!changes} onOpenChange={(o) => { if (!o) onClose(); }} onConfirm={onConfirm} confirmLabel={t("Enregistrer ces prix")} confirmProps={{ "data-price-confirm": true }}
      title={changes ? t.n(changes.length, "Un prix change", "{n} prix changent") : ""}
      description={live ? t("Les clients verront ces prix dès l’enregistrement. Les commandes déjà passées gardent le leur.") : t("Le produit est masqué : les clients verront ces prix quand il sera en ligne.")}
    >
      <div className="max-h-[min(22rem,45vh)] overflow-y-auto rounded-[var(--radius-element)] border border-[var(--color-border)]" tabIndex={0} role="group" aria-label={t("Prix avant et après")}>
        <table className="w-full border-collapse text-sm tabular-nums" data-price-changes>
          <thead>
            <tr className="text-[var(--color-text-secondary)] [&>th]:border-b [&>th]:border-[var(--color-border)] [&>th]:px-3 [&>th]:py-2 [&>th]:font-medium">
              <th className="text-start">{t("Choix")}</th><th className="text-end">{t("Avant")}</th><th className="text-end">{t("Après")}</th>
            </tr>
          </thead>
          <tbody>
            {changes?.map((c) => (
              <tr key={`${c.what}/${c.id}`} className="[&:not(:last-child)>*]:border-b [&>*]:border-[var(--color-border)] [&>*]:px-3 [&>*]:py-2.5">
                <th scope="row" className="text-start font-normal [overflow-wrap:anywhere]">{c.label[t.lang]}</th>
                <td className={cn("text-end whitespace-nowrap text-[var(--color-text-secondary)]", c.after !== null && c.before !== null && "line-through")}>{c.before === null ? t("nouveau") : dh(c.before, c.what === "extra")}</td>
                <td className="text-end font-semibold whitespace-nowrap">{c.after === null ? t("retiré") : dh(c.after, c.what === "extra")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ConfirmDialog>
  );
}
