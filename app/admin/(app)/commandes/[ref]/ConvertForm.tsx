"use client";
import { useActionState } from "react";
import { Alert } from "../../../Alert";
import { type OrderState, convertOrder } from "../actions";

/** "Convert to atelier order" (CON-24): one button, with what it does said before it is pressed */
export function ConvertForm({ o }: { o: { ref: string; version: number; total: string; paid: string | null; estimate: boolean } }) {
  const [state, action, pending] = useActionState<OrderState, FormData>(convertOrder, { seq: 0 });
  return (
    <form action={action} className="card stack" aria-labelledby="convert-title">
      <input type="hidden" name="ref" value={o.ref} />
      <input type="hidden" name="version" value={o.version} />
      <h2 id="convert-title">Commande atelier</h2>
      <p className="help">
        Pour une pièce à fabriquer : crée la commande atelier (production, livraison, facture, SAV) avec le client, les pièces et
        le total de {o.total}, sans retaper. Le prix n&apos;est pas recalculé. Une seule commande atelier par commande web.
      </p>
      {o.estimate && <p className="help">Prix estimé : confirmez le prix final au client ; il se corrige ensuite dans la commande atelier.</p>}
      {o.paid && <p className="help">{o.paid} déjà encaissés sur la boutique : après la création, enregistrez-les dans les paiements de la commande atelier.</p>}
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      <button className="btn" disabled={pending} aria-busy={pending}>{pending ? "Création…" : "Créer la commande atelier"}</button>
    </form>
  );
}
