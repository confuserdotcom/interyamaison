import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader, quietLook } from "@/components/admin/ui";
import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { EnterForm } from "./EnterForm";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Nouvelle demande") };
}

/**
 * A request for a client who phones or walks in (CON-313, ADR 0028). Once saved it opens like
 * any other request: reply, appointment, "Faire un devis".
 */
export default async function EnterRequestPage() {
  await requireCan("sales.write");
  const t = await adminT();
  return (
    <>
      <PageHeader title={t("Nouvelle demande")} subtitle={t("Pour un client qui appelle ou passe à l'atelier.")} />
      <div className="flex flex-col gap-4">
        <EnterForm />
        <Link className={`${quietLook} self-start`} href="/admin/requests">
          <ChevronLeft aria-hidden="true" size={16} strokeWidth={1.75} />{t("Retour à la boîte")}
        </Link>
      </div>
    </>
  );
}
