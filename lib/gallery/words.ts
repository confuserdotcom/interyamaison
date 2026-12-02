/** The public "Our work" page and the client's question, in both languages. Plain data: no server code. */
export const GALLERY_BUCKET = "gallery";

export type GalleryItem = { path: string; width: number; height: number; fr: string | null; en: string | null };

/** where the public copy is served from; the path is checked so nothing else can be pointed at */
export function galleryUrl(base: string, path: string): string | null {
  if (!/^[0-9a-f-]{36}\.webp$/.test(path)) return null;
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/${GALLERY_BUCKET}/${path}`;
}

/** a caption as stored: trimmed, one line, 140 characters at most, empty is none */
export function caption(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, 140);
  return t || null;
}

/** the caption a visitor reads: their language first, the other one if that is all there is */
export function captionFor(item: Pick<GalleryItem, "fr" | "en">, lang: "fr" | "en"): string | null {
  return (lang === "en" ? item.en ?? item.fr : item.fr ?? item.en) ?? null;
}

export const galleryCopy = {
  fr: {
    nav: "Nos réalisations",
    title: "Nos réalisations",
    lead: "Des pièces sorties de l'atelier, chez ceux qui les ont commandées. Chaque photo est montrée avec leur accord.",
    empty: "Les premières photos arrivent bientôt. En attendant, regardez le catalogue ou créez votre miroir en 3D.",
    catalogue: "Voir le catalogue",
    create: "Créer en 3D",
    alt: "Une pièce de l'atelier Interya chez un client",
    description: "Miroirs et pièces faits main à Oujda, photographiés chez nos clients avec leur accord.",
  },
  en: {
    nav: "Our work",
    title: "Our work",
    lead: "Pieces from the workshop, in the homes of the people who ordered them. Every photo is shown with their agreement.",
    empty: "The first photos are on their way. Meanwhile, browse the catalogue or design your mirror in 3D.",
    catalogue: "See the catalogue",
    create: "Design in 3D",
    alt: "A piece from the Interya workshop in a client's home",
    description: "Mirrors and pieces handmade in Oujda, photographed in our clients' homes with their agreement.",
  },
} as const;
