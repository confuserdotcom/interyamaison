import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { OrderRecordPage } from "./record";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Commande") };
}

export default async function OrderPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requireCan("sales.read");
  return <OrderRecordPage number={(await params).number} asked={(await searchParams).tab} />;
}
