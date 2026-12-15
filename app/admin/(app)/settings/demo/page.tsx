import { adminT } from "@/lib/admin/lang-server";
import { FormSection } from "@/components/admin/ui";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { DemoPanel } from "./DemoPanel";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Démo") };
}
// loading runs some eighty database calls in a row
export const maxDuration = 60;

/** a week of made-up work to show the panel, removed in one step before real use */
export default async function Demo() {
  await requireCan("practice.wipe");
  const sb = await supabaseServer();
  const { data } = await sb.rpc("demo_state");
  const n = (data ?? { clients: 0, orders: 0, materials: 0, suppliers: 0 }) as { clients: number; orders: number; materials: number; suppliers: number };
  const loaded = n.clients + n.materials + n.suppliers > 0;
  return (
    <FormSection title="Données de démo" data-demo={loaded ? "loaded" : "empty"}>
      {loaded ? (
        <p className="text-sm text-[var(--color-text-secondary)]">
          La démo est chargée : {n.clients} clients, {n.orders} commandes, {n.materials} matériaux, {n.suppliers} fournisseurs.
          Tout ce qui touche un client de démo (devis, paiements, livraisons, visites, photos) part avec elle.
          Supprimez-la avant de saisir les vraies commandes.
        </p>
      ) : (
        <p className="text-sm text-[var(--color-text-secondary)]">
          Remplit le panneau avec une semaine de travail inventée pour le montrer : neuf demandes du site, des devis,
          quatre commandes à des étapes différentes, un paiement, une livraison, une visite de métrage et un stock de douze matériaux.
          Les numéros de téléphone et e-mails sont fictifs : aucun message n&apos;est envoyé. Tout s&apos;enlève ensuite en un clic.
        </p>
      )}
      <DemoPanel loaded={loaded} />
    </FormSection>
  );
}
