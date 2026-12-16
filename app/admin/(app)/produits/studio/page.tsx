import { adminT } from "@/lib/admin/lang-server";
import Link from "next/link";
import { requireCan } from "@/lib/auth/session";
import { ContactSheet } from "./ContactSheet";
import { PhotoStudio } from "./PhotoStudio";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Studio photo") };
}
/** the photos are made after the answer (next/server after), within this limit */
export const maxDuration = 300;

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const t = await adminT();
  await requireCan("sales.read");
  const sheet = (await searchParams).vue === "planche";
  return (
    <>
      <header className="page-head">
        <div>
          <p className="meta row"><Link className="link" href="/admin/produits">{t("Produits")}</Link></p>
          <h1>{t("Studio photo")}</h1>
          <p className="meta">{t("D’une photo prise au téléphone, des photos de catalogue sous les bons angles.")}</p>
        </div>
      </header>
      <nav className="sheet-tabs" aria-label={t("Vues du studio")}>
        <Link href="/admin/produits/studio" aria-current={sheet ? undefined : "page"}>{t("Nouvelle pièce")}</Link>
        <Link href="/admin/produits/studio?vue=planche" aria-current={sheet ? "page" : undefined}>{t("Planche contact")}</Link>
      </nav>
      {sheet ? <ContactSheet /> : <PhotoStudio />}
    </>
  );
}
