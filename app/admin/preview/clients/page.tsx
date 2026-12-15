import { adminT } from "@/lib/admin/lang-server";
import { notFound } from "next/navigation";
import { DEFAULT_UI } from "@/lib/admin/ui-cookie";
import { Suspense } from "react";
import { Shell } from "../../(app)/Shell";
import { ClientsPreview } from "./ClientsPreview";
import { PreviewNav } from "./PreviewNav";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Clients (aperçu)") };
}

/**
 * CON-72 prototype for CON-86 and CON-89: the new sidebar (sections that fold, a Prix section,
 * saved views under Clients, a rail folded with "[") and the Clients list / board / cards, on
 * made-up clients. Never touches the database; does not exist in production.
 */
export default function ClientsPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Shell name="Alae" role="owner" unanswered={3} ui={DEFAULT_UI} nav={<PreviewNav />}>
      <Suspense>
        <ClientsPreview />
      </Suspense>
    </Shell>
  );
}
