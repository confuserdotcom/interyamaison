import type { Business } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { type Locale, SITE_URL } from "@/lib/site";

/** schema.org data about the shop, so search engines can show its address, hours and phone */
export function businessLd(b: Business, lang: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "HomeGoodsStore",
    name: b.name,
    url: `${SITE_URL}/${lang}`,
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
    areaServed: { "@type": "Country", name: "Morocco" },
    sameAs: [b.instagram, b.facebook, b.tiktok].filter(Boolean),
  };
}

export async function BusinessLd({ lang }: { lang: Locale }) {
  const ld = businessLd(await getBusiness(), lang);
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />;
}
