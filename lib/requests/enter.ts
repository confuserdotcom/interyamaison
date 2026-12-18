// A request the team writes down for a client who phones or walks in (CON-313, ADR 0028): the
// form's fields checked, and the row `enter_request()` takes. Pure, so it is tested.

import { fr } from "@/lib/admin/i18n/core";
import { toE164 } from "@/lib/admin/phone";

/** how the client asked; WhatsApp is also a website source, the other three only come from here */
export const CHANNELS = ["phone", "showroom", "whatsapp", "other"] as const;
export type EnterChannel = (typeof CHANNELS)[number];

export type EnterValues = { name: string; phone: string; email: string; city: string; channel: EnterChannel; message: string; width: string; height: string };
export type EnterField = keyof EnterValues;
export type EnterRow = { source: EnterChannel; name: string; phone: string; email: string | null; city: string | null; topic: string; message: string; lang: "fr" };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** a piece the atelier makes: a centimetre to ten metres */
const SIZE = /^\d{1,4}$/;
const MAX_CM = 1000;

export const EMPTY: EnterValues = { name: "", phone: "", email: "", city: "", channel: "phone", message: "", width: "", height: "" };

/** what was typed, trimmed to the lengths the database takes */
export function readEnter(get: (k: string) => unknown): EnterValues {
  const s = (k: string, max: number) => String(get(k) ?? "").trim().slice(0, max);
  const channel = s("channel", 20);
  return {
    name: s("name", 120), phone: s("phone", 40), email: s("email", 160).toLowerCase(), city: s("city", 80),
    channel: (CHANNELS as readonly string[]).includes(channel) ? (channel as EnterChannel) : "phone",
    message: s("message", 3900), width: s("width", 6), height: s("height", 6),
  };
}

/** the first words of what they want, for the lists: a line, cut at a word, at most 80 characters */
export function topicOf(message: string): string {
  const line = message.split("\n")[0].trim();
  if (line.length <= 80) return line;
  const cut = line.slice(0, 80);
  const at = cut.lastIndexOf(" ");
  return `${(at > 40 ? cut.slice(0, at) : cut).replace(/[\s,.;:]+$/, "")}…`;
}

export function parseEnter(v: EnterValues): { ok: true; row: EnterRow } | { ok: false; errors: Partial<Record<EnterField, string>> } {
  const errors: Partial<Record<EnterField, string>> = {};
  if (!v.name) errors.name = fr("Indiquez le nom du client.");
  const phone = v.phone ? toE164(v.phone) : null;
  if (!v.phone) errors.phone = fr("Indiquez son téléphone : c'est ce qui retrouve sa fiche.");
  else if (!phone) errors.phone = fr("Ce numéro ne semble pas complet.");
  if (v.email && !EMAIL.test(v.email)) errors.email = fr("Cette adresse ne semble pas complète.");
  if (!v.message) errors.message = fr("Dites ce qu'il veut, même en quelques mots.");
  const cm = (x: string) => (x === "" ? null : SIZE.test(x) && +x >= 1 && +x <= MAX_CM ? +x : NaN);
  const w = cm(v.width), h = cm(v.height);
  if (Number.isNaN(w)) errors.width = fr("Entre 1 et 1000 cm, en chiffres.");
  if (Number.isNaN(h)) errors.height = fr("Entre 1 et 1000 cm, en chiffres.");
  if (Object.keys(errors).length || !phone) return { ok: false, errors };

  // the sizes go with the request's text, where the quote is written from
  const size = w && h ? `${w} × ${h} cm` : w ? `largeur ${w} cm` : h ? `hauteur ${h} cm` : null;
  return {
    ok: true,
    row: {
      source: v.channel, name: v.name, phone, email: v.email || null, city: v.city || null,
      topic: topicOf(v.message), message: size ? `${v.message}\n\nDimensions : ${size}` : v.message, lang: "fr",
    },
  };
}
