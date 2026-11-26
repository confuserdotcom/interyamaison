/**
 * The ready-written messages of phase 2. Plain text with {placeholders};
 * they become editable in Réglages with the automations (phase 9).
 */
export type Vars = { name: string; number: string; atelier: string; link?: string };

const TEXT = {
  fr: {
    whatsapp: "Bonjour {name}, ici l'atelier {atelier}. Merci pour votre demande {number}. ",
    emailSubject: "Votre demande {number}",
    emailBody: "Bonjour {name},\n\n\n\nL'atelier {atelier}",
    autoSubject: "Nous avons bien reçu votre demande {number}",
    autoBody: "Bonjour {name},\n\nMerci, votre demande {number} est bien arrivée à l'atelier {atelier}. Nous vous répondons aux heures d'ouverture, par téléphone ou par e-mail.\n\nÀ bientôt,\nL'atelier {atelier}",
  },
  en: {
    whatsapp: "Hello {name}, this is the {atelier} workshop. Thank you for your request {number}. ",
    emailSubject: "Your request {number}",
    emailBody: "Hello {name},\n\n\n\nThe {atelier} workshop",
    autoSubject: "We have received your request {number}",
    autoBody: "Hello {name},\n\nThank you, your request {number} has reached the {atelier} workshop. We reply during opening hours, by phone or by email.\n\nSee you soon,\nThe {atelier} workshop",
  },
} as const;

export type TemplateLang = keyof typeof TEXT;
export type TemplateId = keyof (typeof TEXT)["fr"];

/** the first name is friendlier, and what a person writes by hand */
export const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? "";

export function fill(id: TemplateId, lang: string, v: Vars): string {
  const t = TEXT[lang === "en" ? "en" : "fr"][id];
  return t.replace(/\{(\w+)\}/g, (m, k: string) => {
    if (k === "name") return firstName(v.name);
    const x = v[k as keyof Vars];
    return x ?? m;
  });
}

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

/** plain text into a simple, safe HTML e-mail: paragraphs and line breaks */
export const textToHtml = (s: string) =>
  s.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("\n");
