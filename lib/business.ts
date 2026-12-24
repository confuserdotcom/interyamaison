import { CONTACT_EMAIL } from "./site";

/**
 * Everything the site says about the business itself, in one place.
 * Confirmed by the client on 2026-11-18 unless marked otherwise.
 */
export const BUSINESS = {
  name: "Interya",
  /** what its Google Maps page and its posts call the shop: tells it apart from the other companies named Interya */
  alternateName: "Interya Décoration Oujda",
  email: CONTACT_EMAIL,
  /** international format, digits only: 07 13 52 06 15 */
  whatsapp: "212713520615" as string | null,
  /** the first one is also the WhatsApp number; the second is from the Facebook page */
  phones: ["+212 713-520615", "+212 620-855555"],
  city: "Oujda",
  /** street and district, no house number */
  street: "Bd Mbarek Bekkay" as string | null,
  /** Google plus code of the shop, M3J8+3CM Oujda */
  plusCode: "8C6WM3J8+3CM",
  geo: { lat: 34.6802, lng: -1.9339 },
  /** one line per day group */
  hours: {
    fr: ["Samedi – jeudi : 10h30 – 13h et 16h – 20h", "Vendredi : fermé"] as string[] | null,
    en: ["Saturday – Thursday: 10:30 – 13:00 and 16:00 – 20:00", "Friday: closed"] as string[] | null,
  },
  /** schema.org openingHoursSpecification, same hours as above */
  openingHours: [
    { days: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"], opens: "10:30", closes: "13:00" },
    { days: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"], opens: "16:00", closes: "20:00" },
  ],
  /** the atelier's own page on Google Maps, given by the owner (CON-292) */
  mapsUrl: "https://maps.app.goo.gl/GvjZSDx8rQYPTu9d6" as string | null,
  facebook: "https://www.facebook.com/profile.php?id=100079946632211",
  instagram: "https://www.instagram.com/interya.ma/",
  tiktok: "https://www.tiktok.com/@interya.ma",
};

/** the link stored before the owner gave the page's: it opens a bare point on the map */
const POINT_ONLY = "https://www.google.com/maps/search/?api=1&query=8C6WM3J8%2B3CM";
/** the stored map link, except the old one to a bare point, which now means the atelier's page */
export const mapsPage = (stored: string | null) => (stored === POINT_ONLY ? BUSINESS.mapsUrl : stored);

export type Business = typeof BUSINESS;

export const mailto = (b: Business, subject: string, body = "") =>
  `mailto:${b.email}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}`;

export const whatsappLink = (b: Business, text: string) =>
  b.whatsapp ? `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(text)}` : null;
