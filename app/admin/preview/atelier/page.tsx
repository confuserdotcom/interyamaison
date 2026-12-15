import { adminT } from "@/lib/admin/lang-server";
import { notFound } from "next/navigation";
import { DEFAULT_UI } from "@/lib/admin/ui-cookie";
import { Shell } from "../../(app)/Shell";
import { AtelierPreview } from "./AtelierPreview";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Atelier (aperçu)") };
}

/**
 * CON-72: a clickable prototype of the redesigned workshop page, on made-up orders, so the
 * owner judges a real screen built from the real kit and not a drawing. It never touches the
 * database and does not exist in production.
 */
export default function AtelierPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Shell name="Alae" role="owner" unanswered={3} ui={DEFAULT_UI}>
      <AtelierPreview />
    </Shell>
  );
}
