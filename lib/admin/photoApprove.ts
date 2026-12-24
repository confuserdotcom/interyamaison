import type { Img, ImgSource, Product } from "@/lib/shop/catalog";
import { BG, imgShows, isIllustration, showsLabel, slotOf } from "@/lib/shop/images";

const SHOT_ALT: Record<string, { fr: string; en: string }> = {
  packshot: { fr: "de face", en: "front view" },
  angle: { fr: "de trois-quarts", en: "three-quarter view" },
  profile: { fr: "de profil", en: "side view" },
  macro: { fr: "en gros plan", en: "close-up" },
  room: { fr: "dans une pièce", en: "in a room" },
  scale: { fr: "à l’échelle d’un mur", en: "on a wall, to scale" },
};

/** the shot names the contact sheet may send; anything else is refused */
export const isShot = (shot: string) => Object.hasOwn(SHOT_ALT, shot);

/** a picture may only be approved from the product's own folder of the public `products` bucket (eng D9) */
export function isOwnPhotoUrl(url: string, supabaseUrl: string | undefined, slug: string): boolean {
  if (!supabaseUrl || !/^[a-z0-9-]+$/.test(slug)) return false;
  const prefix = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/products/${slug}/`;
  return url.startsWith(prefix) && !url.slice(prefix.length).includes("..") && /^[a-z0-9-]+\.(jpg|png|webp)$/.test(url.slice(prefix.length));
}

/**
 * A proposed picture as a catalogue image (ADR 0013): what it shows, where it comes from, and an
 * alt text that names the choices it shows and, for an AI picture or a render, says it is an illustration.
 * An AI picture's alt names AI as well (CON-416): the gallery caption says it for the whole set, the
 * alt says which picture, and a screen reader hears it on the picture itself, in the lightbox too.
 */
export function approvedImage(
  p: Product, url: string, w: number, h: number, shot: string,
  shows: Record<string, string> = {}, meta: { source?: ImgSource; sha256?: string; bytes?: number; bg?: string } = {},
): Img {
  const source = meta.source ?? "ai";
  const s = SHOT_ALT[shot] ?? { fr: "", en: "" };
  const illus = isIllustration({ source });
  const alt = (lang: "fr" | "en", note: string) => {
    const what = showsLabel(p, shows, lang);
    return `${p.kind[lang]} ${p.name}${what ? `, ${what}` : ""}${s[lang] ? `, ${s[lang]}` : ""}${illus ? ` (${note})` : ""}`;
  };
  return {
    src: url, w, h, shot, ...(Object.keys(shows).length ? { shows } : {}), source,
    ...(meta.sha256 ? { sha256: meta.sha256 } : {}), ...(meta.bytes ? { bytes: meta.bytes } : {}),
    ...(meta.bg && BG.test(meta.bg) ? { bg: meta.bg } : {}),
    alt: source === "ai"
      ? { fr: alt("fr", "illustration générée par IA"), en: alt("en", "AI-generated illustration") }
      : source === "ambiance" ? { fr: alt("fr", "image d’ambiance"), en: alt("en", "ambiance picture") }
      : { fr: alt("fr", "visuel d’illustration"), en: alt("en", "illustration") },
  };
}

/**
 * The product's images with this one approved: replaces the picture of the same shot showing the
 * same choices if there is one, else adds it. A packshot that shows no choice goes first (the main picture).
 * Ambiance pictures (CON-453) replace only each other and stay last, after every picture of the atelier's.
 */
export function withApproved(images: Img[], img: Img): Img[] {
  const key = (i: Img) => JSON.stringify([slotOf(i), Object.entries(imgShows(i)).sort()]);
  const rest = images.filter((i) => i.src !== img.src && !(i.shot && key(i) === key(img)));
  const own = rest.filter((i) => i.source !== "ambiance"), ambiance = rest.filter((i) => i.source === "ambiance");
  if (img.source === "ambiance") return [...own, ...ambiance, img];
  return img.shot === "packshot" && !Object.keys(imgShows(img)).length ? [img, ...rest] : [...own, img, ...ambiance];
}
