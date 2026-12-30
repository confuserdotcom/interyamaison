import type { Business } from "./business";
import { pageIds } from "./pages";
import { SHOWN_CATEGORIES, type Product, onQuote } from "./shop/catalog";
import { lowestPrice, priced } from "./shop/pricing";
import type { ShopSettings } from "./shop/settings";

/**
 * /llms.txt (llmstxt.org): what an AI answer engine needs to describe the atelier and point to
 * the right page, written from the same facts and prices the site shows, so the two never
 * disagree (CON-126). "From" prices are list prices from priceFor, without any promotion.
 */
export function llmsText(b: Business, products: Product[], s: Pick<ShopSettings, "zones" | "rates" | "depositPct" | "promise">, siteUrl: string): string {
  const url = (p: string) => `${siteUrl}/fr${p}`;
  const dh = (n: number) => `${n.toLocaleString("fr-FR").replace(/ /g, " ")} DH`;
  const live = products.filter((p) => p.active !== false);
  const cats = SHOWN_CATEGORIES.map((c) => {
    const inCat = live.filter((p) => p.category === c.id && !onQuote(p));
    const from = inCat.length ? Math.min(...inCat.map((p) => lowestPrice(priced(p), s.rates).unit)) : null;
    return `- [${c.name.fr} / ${c.name.en}](${url(`/catalogue/${c.id}`)}): ${c.line.en}.${from ? ` From ${dh(from)}.` : ""}`;
  });
  const zones = s.zones.map((z) => `- ${z.name.en}: ${z.price ? dh(z.price) : z.id === "abroad" ? "quoted" : "free"}, ${z.days[0]}–${z.days[1]} days`);
  const pageNames: Record<(typeof pageIds)[number], string> = {
    atelier: "The workshop and how pieces are made", "sur-mesure": "Made to measure: how to order a custom piece",
    professionnels: "For professionals: cafés, salons, hotels, clinics", cliniques: "For dental practices and beauty salons: lit mirrors, anti-fog, fitting", showroom: "The showroom in Oujda: address and hours",
    faq: "Questions and answers", livraison: "Delivery across Morocco and fitting in Oujda", entretien: "Care of mirrors, neon and wood",
    contact: "Contact and quotes",
  };
  return [
    `# ${b.name}`,
    "",
    `> ${b.name} is an atelier in ${b.city}, Morocco. It makes mirrors (cut, framed and hung), LED neon signs, wood wall panels, wallpaper and wall art, ready-made or made to measure, and delivers across Morocco. Prices are in Moroccan dirhams (DH), tax included.`,
    "",
    `- Address: ${[b.street, b.city].filter(Boolean).join(", ")}, Morocco${b.mapsUrl ? ` (${b.mapsUrl})` : ""}`,
    `- Phone and WhatsApp: ${b.phones.join(", ")}`,
    `- E-mail: ${b.email}`,
    ...(b.hours?.en ? [`- Hours: ${b.hours.en.join("; ")}`] : []),
    `- Made-to-measure orders: ${Math.round(s.depositPct * 100)}% deposit before making, the rest on delivery. Guarantee: ${s.promise.guaranteeYears} years. The atelier calls back within ${s.promise.callbackHours} h.`,
    `- Site languages: French (${siteUrl}/fr) and English (${siteUrl}/en)`,
    "",
    "## Catalogue",
    "",
    ...cats,
    "",
    "## Delivery",
    "",
    ...zones,
    "",
    "## Pages",
    "",
    ...pageIds.map((id) => `- [${pageNames[id]}](${url(`/${id}`)})`),
    `- [3D studio: place a piece on your own wall](${url("/configurateur")})`,
    `- [Send a photo of your wall for advice](${url("/photo")})`,
    "",
  ].join("\n");
}
