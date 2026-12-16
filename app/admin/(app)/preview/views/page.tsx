import { adminT } from "@/lib/admin/lang-server";
import { cookies } from "next/headers";
import { adminLang } from "@/lib/admin/lang-server";
import { notFound } from "next/navigation";
import { requireCan } from "@/lib/auth/session";
import { UI_COOKIE, parseUi } from "@/lib/admin/ui-cookie";
import { parseView } from "@/lib/admin/views/query";
import { TableKeys } from "../../TableKeys";
import { select } from "./data";
import { Demo } from "./Demo";
import { demoView } from "./spec";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Aperçu des vues") };
}

/**
 * The views kit on made-up data (CON-87): every layout, filter and keyboard path can be tried
 * here before a real page uses it. Not served in production.
 */
export default async function ViewsPreview({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  if (process.env.NODE_ENV === "production" && process.env.ADMIN_PREVIEW !== "1") notFound();
  await requireCan("sales.read");
  const sp = await searchParams;
  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const remembered = parseUi((await cookies()).get(UI_COOKIE)?.value).views["preview-views"];
  const query = parseView(demoView, params, remembered);
  const lang = await adminLang(params.get("lang"));
  return (
    <>
      <TableKeys />
      <Demo query={query} rows={select(query)} lang={lang} />
    </>
  );
}
