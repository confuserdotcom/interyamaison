import { BUSINESS } from "@/lib/business";
import { type Locale, SITE_URL } from "@/lib/site";

/** schema.org data about the shop, so search engines can show its address, hours and phone */
export function businessLd(lang: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "HomeGoodsStore",
    name: BUSINESS.name,
    url: `${SITE_URL}/${lang}`,
    logo: `${SITE_URL}/brand/interya-horizontal-gold.svg`,
    image: `${SITE_URL}/photos/showroom-arche.jpg`,
    email: BUSINESS.email,
    telephone: BUSINESS.phones[0].replace(/[^+\d]/g, ""),
    address: {
      "@type": "PostalAddress",
      streetAddress: BUSINESS.street ?? undefined,
      addressLocality: BUSINESS.city,
      addressCountry: "MA",
    },
    geo: { "@type": "GeoCoordinates", latitude: BUSINESS.geo.lat, longitude: BUSINESS.geo.lng },
    hasMap: BUSINESS.mapsUrl ?? undefined,
    openingHoursSpecification: BUSINESS.openingHours.map((o) => ({
      "@type": "OpeningHoursSpecification", dayOfWeek: o.days, opens: o.opens, closes: o.closes,
    })),
    areaServed: { "@type": "Country", name: "Morocco" },
    sameAs: [BUSINESS.instagram, BUSINESS.facebook, BUSINESS.tiktok].filter(Boolean),
  };
}

export function BusinessLd({ lang }: { lang: Locale }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(businessLd(lang)).replace(/</g, "\\u003c") }} />;
}
