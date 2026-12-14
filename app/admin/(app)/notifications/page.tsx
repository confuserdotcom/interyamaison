import { PageHeader } from "@/components/admin/ui";
import { NotificationsContent } from "./NotificationsView";
import { loadNotifications } from "./actions";

export const metadata = { title: "Notifications" };

export default async function Notifications() {
  const data = await loadNotifications();
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Les alertes de l'atelier sur votre téléphone. Chacun choisit les siennes."
      />
      <NotificationsContent data={data} />
    </>
  );
}
