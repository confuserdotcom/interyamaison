import Link from "next/link";
import { notFound } from "next/navigation";
import { FirstRun } from "@/components/admin/ui";
import { primaryLook } from "@/components/admin/ui/looks";
import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Agenda") };
}

/**
 * The first-run panel of an empty page (CON-314), drawn as the Agenda shows it, so its look can be
 * checked on a database where every page has rows. Not served in production.
 */
export default async function EmptyPreview() {
  if (process.env.NODE_ENV === "production" && process.env.ADMIN_PREVIEW !== "1") notFound();
  await requireCan("team");
  const t = await adminT();
  return (
    <FirstRun
      icon="calendar" help="rendez-vous" lang={t.lang} title={t("Rien de prévu pour l'instant.")}
      line={t("L'agenda montre la semaine de l'atelier : prises de mesures, visites au showroom, livraisons et poses, jour par jour et pour chacun.")}
      action={<Link className={primaryLook} href="/admin/calendar/nouveau" data-first-action>{t("Ajouter un rendez-vous")}</Link>}
    />
  );
}
