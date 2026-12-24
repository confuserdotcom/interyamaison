import type { Business } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { BUSINESS_ID, ldJson, websiteLd } from "@/lib/ld";
import { SITE_URL } from "@/lib/site";

/**
 * schema.org data about the shop, so search engines can show its address, hours and phone.
 * HomeGoodsStore is both a LocalBusiness and an Organization. It is one business in every
 * language, so its id and address never change with the page (CON-445).
 */
export function businessLd(b: Business) {
  return {
    "@context": "https://schema.org",
    "@type": "HomeGoodsStore",
    "@id": BUSINESS_ID,
    name: b.name,
    alternateName: b.alternateName,
    url: `${SITE_URL}/`,
    logo: `${SITE_URL}/brand/interya-horizontal-gold.svg`,
    image: `${SITE_URL}/photos/showroom-arche.jpg`,
    email: b.email,
    telephone: b.phones[0]?.replace(/[^+\d]/g, "") || undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: b.street ?? undefined,
      addressLocality: b.city,
      addressCountry: "MA",
    },
    geo: { "@type": "GeoCoordinates", latitude: b.geo.lat, longitude: b.geo.lng },
    hasMap: b.mapsUrl ?? undefined,
    openingHoursSpecification: b.openingHours.map((o) => ({
      "@type": "OpeningHoursSpecification", dayOfWeek: o.days, opens: o.opens, closes: o.closes,
    })),
    currenciesAccepted: "MAD",
    areaServed: { "@type": "Country", name: "Morocco" },
    sameAs: [b.instagram, b.facebook, b.tiktok].filter(Boolean),
  };
}

export async function BusinessLd() {
  const b = await getBusiness();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(businessLd(b)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(websiteLd(b.name)) }} />
    </>
  );
}
