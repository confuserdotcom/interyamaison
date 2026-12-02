import type { MetadataRoute } from "next";
import { getArticles } from "@/lib/journalData";
import { sitemapEntries } from "@/lib/seo";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapEntries(await getArticles());
}
