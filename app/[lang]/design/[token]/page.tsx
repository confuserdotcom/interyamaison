import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/components/shop/Shell";
import { toAddress } from "@/lib/design/document";
import { parseDocument } from "@/lib/design/parseDocument";
import { TOKEN_RE } from "@/lib/design/share";
import { supabasePublic } from "@/lib/supabase/public";
import { OpenSaved } from "./OpenSaved";

type Props = { params: Promise<{ lang: string; token: string }> };

// a private link: never indexed, never cached between visitors
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, token } = await params;
  if (!isLocale(lang) || !TOKEN_RE.test(token)) notFound();
  return { robots: { index: false, follow: false } };
}
export const dynamic = "force-dynamic";

/**
 * A saved design's private link (CON-19, ADR 0001). Reads the design by its token and opens the
 * studio on it. The studio address holds the whole design (lib/design/document.ts). The hop
 * happens in the browser (OpenSaved) so the tab can keep the token for "Save again" (CON-60)
 * without putting it in the address. A wrong or unknown token is a plain 404, the same for
 * both, so the page says nothing about which tokens exist.
 */
export default async function SavedDesign({ params }: Props) {
  const { lang, token } = await params;
  if (!isLocale(lang) || !TOKEN_RE.test(token)) notFound();
  const sb = supabasePublic();
  if (!sb) notFound();
  const { data, error } = await sb.rpc("open_design", { p_token: token }).abortSignal(AbortSignal.timeout(8000));
  if (error) throw new Error(`open_design failed: ${error.code}`);
  // open_design returns { document, updated_at }, or null for an unknown token. The document is
  // checked again on the way out: one stored under older rules still opens within today's limits.
  const stored = (data as { document?: unknown } | null)?.document;
  const doc = stored === undefined ? null : parseDocument(stored);
  if (!doc) notFound();
  const address = toAddress(doc);
  return <OpenSaved token={token} address={address} href={`/${lang}/configurateur?${address}`} label={lang === "fr" ? "Ouvrir la composition" : "Open the design"} />;
}
