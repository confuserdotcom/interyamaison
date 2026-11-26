import type { Img, Product } from "@/lib/shop/catalog";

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

/** the generated shot as a catalogue image, with an alt text that says what it shows and that it is an illustration */
export function approvedImage(p: Product, url: string, w: number, h: number, shot: string, finish?: string): Img {
  const label = p.finishes?.find((f) => f.id === finish)?.label;
  const s = SHOT_ALT[shot] ?? { fr: "", en: "" };
  return {
    src: url, w, h, shot, ...(finish ? { finish } : {}),
    alt: {
      fr: `${p.kind.fr} ${p.name}${label ? `, ${label.fr}` : ""}, ${s.fr} (visuel d’illustration)`.replace(/ ,/g, ","),
      en: `${p.kind.en} ${p.name}${label ? `, ${label.en}` : ""}, ${s.en} (illustration)`.replace(/ ,/g, ","),
    },
  };
}

/**
 * The product's images with this one approved: replaces the image of the same shot and finish
 * if there is one, else adds it. A packshot without finish goes first (it becomes the main picture).
 */
export function withApproved(images: Img[], img: Img): Img[] {
  const same = (i: Img) => i.src === img.src || (!!i.shot && i.shot === img.shot && (i.finish ?? "") === (img.finish ?? ""));
  const rest = images.filter((i) => !same(i));
  return img.shot === "packshot" && !img.finish ? [img, ...rest] : [...rest, img];
}
