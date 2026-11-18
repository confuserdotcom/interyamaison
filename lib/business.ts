import { CONTACT_EMAIL } from "./site";

/**
 * Everything the site says about the business itself, in one place.
 * A null value is not known yet: the pages then say so politely
 * instead of inventing it.
 *
 * TODO(client): fill these in before launch.
 */
export const BUSINESS = {
  name: "Interya Maison",
  email: CONTACT_EMAIL,
  /** international format, digits only, e.g. "2125xxxxxxxx" */
  whatsapp: null as string | null,
  /** from the public Facebook page; which one is on WhatsApp is still to confirm */
  phones: ["+212 713-520615", "+212 620-855555"],
  /** the Facebook page says "Oujda City 48"; the exact street is still to confirm */
  city: "Oujda",
  /** street and district, no house number */
  street: null as string | null,
  /** one line per day group, e.g. ["Lun–Sam : 10h–19h"] */
  hours: { fr: null as string[] | null, en: null as string[] | null },
  mapsUrl: null as string | null,
  facebook: "https://www.facebook.com/profile.php?id=100079946632211",
  instagram: "https://www.instagram.com/interya.ma/",
  tiktok: "https://www.tiktok.com/@interya.ma",
};

export const mailto = (subject: string, body = "") =>
  `mailto:${BUSINESS.email}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}`;

export const whatsappLink = (text: string) =>
  BUSINESS.whatsapp ? `https://wa.me/${BUSINESS.whatsapp}?text=${encodeURIComponent(text)}` : null;
