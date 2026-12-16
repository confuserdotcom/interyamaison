import { notFound } from "next/navigation";
import { adminLang } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { Demo } from "./Demo";

export async function generateMetadata() {
  return { title: (await adminLang()) === "en" ? "Record page preview" : "Aperçu d'une fiche" };
}

/**
 * RecordLayout and the fields that save themselves, on a made-up order (CON-182), so each state
 * can be tried before a real page uses them: saved, undone, refused, slow, offline. Nothing is
 * read or written. Not served in production, like ../views.
 */
export default async function RecordPreview() {
  if (process.env.NODE_ENV === "production" && process.env.ADMIN_PREVIEW !== "1") notFound();
  await requireCan("sales.read");
  return <Demo />;
}
