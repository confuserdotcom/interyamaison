import { getBusiness } from "@/lib/businessFacts";
import { llmsText } from "@/lib/llms";
import { getProducts, getShopSettings } from "@/lib/shop/data";
import { SITE_URL } from "@/lib/site";

// rebuilt at most once an hour: facts, prices and zones change rarely (CON-126)
export const revalidate = 3600;

export async function GET() {
  const [b, products, s] = await Promise.all([getBusiness(), getProducts(), getShopSettings()]);
  return new Response(llmsText(b, products, s, SITE_URL), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
