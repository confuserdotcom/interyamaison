import { adminT } from "@/lib/admin/lang-server";
import { FormSection } from "@/components/admin/ui";
import { requireCan } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/admin/time";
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
  const t = await adminT();
  await requireCan("practice.wipe");
  const sb = await supabaseServer();
  const [{ data }, { data: run }] = await Promise.all([sb.rpc("demo_state"), sb.from("demo_run").select("ends_at").maybeSingle()]);
  const ends = run?.ends_at ?? null;
  const n = (data ?? { clients: 0, orders: 0, materials: 0, suppliers: 0 }) as { clients: number; orders: number; materials: number; suppliers: number };
  const loaded = n.clients + n.materials + n.suppliers > 0;
  return (
    <FormSection title={t("Données de démo")} data-demo={loaded ? "loaded" : "empty"}>
      {loaded ? (
        <p className="text-sm text-[var(--color-text-secondary)]">
          {t("La démo est chargée. Clients : {clients}, commandes : {orders}, matériaux : {materials}, fournisseurs : {suppliers}.", n)}{" "}
          {t("Tout ce qui touche un client de démo (devis, paiements, livraisons, visites, photos) part avec elle.")}{" "}
          {ends
            ? <strong className="font-semibold text-[var(--color-text-primary)]" data-demo-ends>{t("Elle s'efface toute seule le {at}.", { at: formatDateTime(ends) })}</strong>
            : t("Supprimez-la avant de saisir les vraies commandes.")}
        </p>
      ) : (
        <p className="text-sm text-[var(--color-text-secondary)]">
          {t("Remplit le panneau avec une semaine de travail inventée pour le montrer : neuf demandes du site, des devis, quatre commandes à des étapes différentes, un paiement, une livraison, une visite de métrage et un stock de douze matériaux. Les numéros de téléphone et e-mails sont fictifs : aucun message n'est envoyé.")}{" "}
          {t("Choisissez quand elle se termine : à ce moment, tout ce qu'elle a créé s'efface tout seul, et la numérotation reprend après le dernier document réel. Une commande de démo ne se facture pas et n'a pas de lien de paiement par carte.")}
        </p>
      )}
      <DemoPanel loaded={loaded} ends={ends} />
    </FormSection>
  );
}
