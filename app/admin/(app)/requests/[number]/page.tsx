import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { RequestRecordPage } from "./record";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Demande") };
}

export default async function RequestPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ erreur?: string }> }) {
  await requireCan("sales.read");
  return <RequestRecordPage number={(await params).number} erreur={(await searchParams).erreur} />;
}
