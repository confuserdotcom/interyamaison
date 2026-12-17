import type { MetadataRoute } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { getArticles } from "@/lib/journalData";
import { getCatalogue } from "@/lib/shop/data";
import { sitemapEntries, sitemapProducts } from "@/lib/seo";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [articles, catalogue] = await Promise.all([getArticles(), getCatalogue()]);
  return sitemapEntries(articles, sitemapProducts(catalogue, process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD));
}
