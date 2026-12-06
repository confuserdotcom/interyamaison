// Saved designs (CON-19, ADR 0001): the private link a client keeps or sends, and the words
// that go with it. Pure, so the studio and its tests share one definition.
import type { Locale } from "@/lib/site";

/** a design's token: 64 hex characters (public.new_token) */
export const TOKEN_RE = /^[0-9a-f]{64}$/;

/** the private link to a saved design; opening it brings the studio back as it was saved */
export const designPath = (lang: Locale, token: string) => `/${lang}/design/${token}`;

/** the WhatsApp message that carries the link: the piece's name, then the link on its own line */
export function shareText(lang: Locale, title: string, url: string): string {
  return lang === "fr" ? `Voici ma composition Interya : ${title}\n${url}` : `Here is my Interya design: ${title}\n${url}`;
}

/** a WhatsApp link with no number: the visitor picks who to send it to */
export const whatsappShare = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
