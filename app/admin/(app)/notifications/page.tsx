import { adminT } from "@/lib/admin/lang-server";
import { PageHeader } from "@/components/admin/ui";
import { NotificationsContent } from "./NotificationsView";
import { loadNotifications } from "./actions";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Notifications") };
}

export default async function Notifications() {
  const t = await adminT();
  const data = await loadNotifications();
  return (
    <>
      <PageHeader
        title={t("Notifications")}
        subtitle={t("Les alertes de l'atelier sur votre téléphone. Chacun choisit les siennes.")}
      />
      <NotificationsContent data={data} />
    </>
  );
}
