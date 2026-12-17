"use client";
import { useT } from "@/app/admin/Providers";
import { useActionState } from "react";
import { Alert } from "../../../Alert";
import { type OrderState, convertOrder } from "../actions";

/** "Convert to atelier order" (CON-24): one button, with what it does said before it is pressed */
export function ConvertForm({ o }: { o: { ref: string; version: number; total: string; paid: string | null; unrecorded: string | null; estimate: boolean } }) {
  const t = useT();
  const [state, action, pending] = useActionState<OrderState, FormData>(convertOrder, { seq: 0 });
  return (
    <form action={action} className="card stack" aria-labelledby="convert-title" id="convertir">
      <input type="hidden" name="ref" value={o.ref} />
      <input type="hidden" name="version" value={o.version} />
      <h2 id="convert-title">{t("Commande atelier")}</h2>
      <p className="help">
        {t("Pour une pièce à fabriquer : crée la commande atelier (production, livraison, facture, SAV) avec le client, les pièces et le total de {total}, sans retaper. Le prix n'est pas recalculé. Une seule commande atelier par commande web.", { total: o.total })}
      </p>
      {o.estimate && <p className="help">{t("Prix estimé : confirmez le prix final au client ; il se corrige ensuite dans la commande atelier.")}</p>}
      {o.paid && <p className="help">{t("Les {amount} déjà payés passent avec leurs paiements dans la commande atelier : rien à retaper.", { amount: o.paid })}</p>}
      {o.unrecorded && <p className="help">{t("Sauf {amount} notés à la main avant le registre, sans moyen ni date : enregistrez-les ensuite dans les paiements de la commande atelier.", { amount: o.unrecorded })}</p>}
      {state.error && <Alert kind="bad">{t(state.error)}</Alert>}

      {/* outlined: the page's one solid button is its next step, in the header (CON-251) */}
      <button className="btn btn-quiet" disabled={pending} aria-busy={pending}>{pending ? t("Création…") : t("Créer la commande atelier")}</button>
    </form>
  );
}
