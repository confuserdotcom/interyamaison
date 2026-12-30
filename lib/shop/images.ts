/**
 * Product pictures tied to a configuration (ADR 0013, CON-157). Pure, and only type imports, so
 * the scripts in scripts/catalogue/ and scripts/photos/ load it with Node's own type stripping and
 * vitest tests it. The page, the admin and the scripts all go through these rules.
 */
import type { Img, ImgSource, Product, ProposedImg } from "./catalog";
import type { Configuration } from "./rules";

export const IMG_SOURCES: readonly ImgSource[] = ["photo", "standin", "ai", "render", "ambiance"];
/** the shots a picture may name (lib/ai/shotPlan.ts), plus "photo" for a picture uploaded by hand */
export const SHOTS = ["packshot", "angle", "macro", "room", "profile", "scale"] as const;
export const SHA256 = /^[0-9a-f]{64}$/;
/** a picture's placeholder colour */
export const BG = /^#[0-9a-f]{6}$/;

/**
 * What shows where a product has no picture, or none of the choice made (lib/shop/data.ts, the
 * gallery): a quiet cream card at the packshot's 4:5, never an empty box or a crash on images[0].
 */
export const PLACEHOLDER: Img = {
  src: "/catalog/placeholder.svg", w: 1000, h: 1250, bg: "#efe9df",
  alt: { fr: "Photo à venir", en: "Photo coming soon" },
};
/** a product's pictures, or the placeholder alone when it has none */
export const withPlaceholder = (images: Img[] | undefined): Img[] => (images?.length ? images : [PLACEHOLDER]);
const SLUG = /^[a-z0-9-]+$/;

type Offer = Pick<Product, "variants" | "finishes" | "options">;

/** what a picture shows: `shows`, or the old single `finish` read as `{ finish }` */
export function imgShows(img: Pick<Img, "shows" | "finish">): Record<string, string> {
  return img.shows ?? (img.finish ? { finish: img.finish } : {});
}

/** where a picture comes from; an old record without `source` is guessed from `shot` (generated pictures carry one) */
export const imgSource = (img: Pick<Img, "source" | "shot">): ImgSource => img.source ?? (img.shot ? "ai" : "photo");

/**
 * The place a picture takes among its product's shots. An ambiance picture (CON-453) has its own, so it
 * never replaces, hides or opens before the atelier's picture of the same shot.
 */
export const slotOf = (img: Pick<Img, "source" | "shot">) => (img.shot && img.source === "ambiance" ? `ambiance-${img.shot}` : img.shot);

/** pictures the gallery labels as illustrations, not photographs of the piece */
export const isIllustration = (img: Pick<Img, "source" | "shot">) => ["ai", "render", "ambiance"].includes(imgSource(img));

/**
 * What the gallery caption says (CON-405). One AI picture makes it say "AI-generated" in so many
 * words: the FLUX licence (ADR 0033) allows commercial use only when outputs are marked as AI-made,
 * and "illustrative" does not say AI. A Blender render alone keeps the illustrative wording. An
 * ambiance picture (CON-453, made with tools whose terms ask for no such mark) says what it is: ambiance,
 * not a photograph of a delivered job.
 */
export function galleryLabel(images: Pick<Img, "source" | "shot">[]): "ai" | "ambiance" | "illustration" | null {
  const sources = images.map(imgSource);
  if (sources.includes("ai")) return "ai";
  if (sources.includes("ambiance")) return "ambiance";
  return sources.includes("render") ? "illustration" : null;
}

/** every group a product offers, with its values: size, finish, then each option group */
export function offeredGroups(p: Offer): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>([["size", new Set(p.variants.map((v) => v.id))]]);
  if (p.finishes?.length) m.set("finish", new Set(p.finishes.map((f) => f.id)));
  for (const g of p.options ?? []) m.set(g.id, new Set(g.values.map((v) => v.id)));
  return m;
}

/** the problems of one `shows` against the product's offer, in French for the admin */
export function showsErrors(p: Offer, shows: Record<string, string>, where: string): string[] {
  const groups = offeredGroups(p);
  return Object.entries(shows).flatMap(([g, v]) => {
    const values = groups.get(g);
    if (!values) return [`${where} : le choix « ${g} » n’existe pas sur ce produit.`];
    return values.has(v) ? [] : [`${where} : « ${g} = ${v} » n’est pas proposé (retirez la photo ou corrigez ce qu’elle montre).`];
  });
}

const key = (shot: string | undefined, shows: Record<string, string>) =>
  `${shot}|${Object.keys(shows).sort().map((k) => `${k}=${shows[k]}`).join(",")}`;

/**
 * The checks of ADR 0013 on a product's pictures, each with the place of its picture (`at`), so the
 * admin shows it on that picture's card (CON-170): a `shows` group or value the product does not
 * offer; two pictures of the same shot showing the same choices; an illustration whose alt text
 * does not say so; a malformed hash or size. In French; empty when all is well.
 */
export function imageProblems(p: Offer & Pick<Product, "images">): { at: number; text: string }[] {
  const out: { at: number; text: string }[] = [];
  const seen = new Set<string>();
  p.images.forEach((img, i) => {
    const where = `Photo ${i + 1}`;
    const say = (text: string) => out.push({ at: i, text });
    const shows = imgShows(img);
    showsErrors(p, shows, where).forEach(say);
    if (img.source && !IMG_SOURCES.includes(img.source)) say(`${where} : origine « ${img.source} » inconnue (photo, standin, ai, render, ambiance).`);
    if (img.source === "ambiance") {
      if (!(/ambiance/i.test(img.alt.fr) && /ambiance/i.test(img.alt.en))) say(`${where} : une image d’ambiance doit dire « ambiance » dans son texte, en français et en anglais.`);
    } else if (isIllustration(img) && img.source && !(/illustration/i.test(img.alt.fr) && /illustration/i.test(img.alt.en)))
      say(`${where} : une image ${img.source} doit dire « illustration » dans son texte, en français et en anglais.`);
    if (img.sha256 !== undefined && !SHA256.test(img.sha256)) say(`${where} : empreinte sha256 mal formée.`);
    if (img.bytes !== undefined && !(Number.isInteger(img.bytes) && img.bytes > 0)) say(`${where} : taille en octets mal formée.`);
    if (img.bg !== undefined && !BG.test(img.bg)) say(`${where} : couleur de fond « ${img.bg} » mal formée (#rrggbb).`);
    if (img.shot) {
      const k = key(slotOf(img)!, shows);
      if (seen.has(k)) say(`${where} : une autre photo « ${img.shot} » montre déjà exactement les mêmes choix.`);
      seen.add(k);
    }
  });
  return out;
}

/** the same checks as plain sentences, for the scripts and the photo studio */
export const checkImages = (p: Offer & Pick<Product, "images">): string[] => imageProblems(p).map((x) => x.text);

/** the Storage name of a picture: `<shot>-<first 12 hex of its sha256>.<ext>` (ADR 0013); a new file never overwrites an old one */
export function hashedName(shot: string, sha256: string, ext: string): string {
  if (!/^[a-z]+$/.test(shot) || !SHA256.test(sha256) || !/^(jpg|png|webp)$/.test(ext)) throw new Error(`bad picture name parts: ${shot} ${ext}`);
  return `${shot}-${sha256.slice(0, 12)}.${ext}`;
}

/**
 * Reads a file name in a product's Storage folder: `<shot>-<hash12>.<ext>` (ADR 0013, its details
 * in the product's `proposed` or `images`) or the older `<shot>[-<finish>].<ext>` the photo script writes.
 */
export function readPictureName(name: string): { shot: string; hash?: string; finish?: string } | null {
  const m = /^([a-z]+)(?:-([a-z0-9-]+))?\.(jpg|png|webp)$/.exec(name);
  if (!m) return null;
  if (m[2] && /^[0-9a-f]{12}$/.test(m[2])) return { shot: m[1], hash: m[2] };
  return { shot: m[1], ...(m[2] ? { finish: m[2] } : {}) };
}

/** A proposed picture's details, before it has an address (Product.proposed adds src and at). */
export type Proposal = Omit<ProposedImg, "src" | "at">;

/** checks a proposal from a render batch or read back from a product; answers the reason when it is not one */
export function readProposal(x: unknown): { ok: true; value: Proposal } | { ok: false; error: string } {
  const o = (x ?? {}) as Record<string, unknown>;
  const shows = o.shows ?? {};
  if (typeof o.shot !== "string" || !(SHOTS as readonly string[]).includes(o.shot)) return { ok: false, error: `shot inconnu : ${String(o.shot)}` };
  if (typeof shows !== "object" || Array.isArray(shows) || Object.entries(shows).some(([k, v]) => !SLUG.test(k) || typeof v !== "string" || !/^[a-z0-9][a-z0-9-]{0,39}$/i.test(v)))
    return { ok: false, error: "shows doit être un objet { groupe: valeur }" };
  if (!IMG_SOURCES.includes(o.source as ImgSource)) return { ok: false, error: `source : photo, standin, ai, render ou ambiance, pas ${String(o.source)}` };
  if (typeof o.sha256 !== "string" || !SHA256.test(o.sha256)) return { ok: false, error: "sha256 : 64 caractères hexadécimaux" };
  for (const k of ["bytes", "w", "h"] as const) if (!(Number.isInteger(o[k]) && (o[k] as number) > 0)) return { ok: false, error: `${k} : entier positif` };
  if (o.from !== undefined && (typeof o.from !== "string" || o.from.length > 200)) return { ok: false, error: "from : texte court" };
  return { ok: true, value: { shot: o.shot, shows: shows as Record<string, string>, source: o.source as ImgSource, sha256: o.sha256, bytes: o.bytes as number, w: o.w as number, h: o.h as number, ...(o.from ? { from: o.from as string } : {}) } };
}

/** a picture's `shows` in words, for the admin and the alt text: "Chêne, 80 × 120 cm" */
export function showsLabel(p: Offer, shows: Record<string, string>, lang: "fr" | "en"): string {
  return Object.entries(shows).map(([g, v]) => {
    if (g === "size") return p.variants.find((x) => x.id === v)?.label[lang] ?? v;
    if (g === "finish") return p.finishes?.find((x) => x.id === v)?.label[lang] ?? v;
    return p.options?.find((x) => x.id === g)?.values.find((x) => x.id === v)?.label[lang] ?? v;
  }).join(", ");
}

/** the value a configuration has for a key a picture can show: size, finish or an option group */
const chosen = (c: Configuration, k: string) => (k === "size" ? c.size : k === "finish" ? c.finish : c.choices[k]);

/** ADR 0013 rule 1: a picture matches when every value it shows is the one chosen */
export const matchesConfiguration = (img: Pick<Img, "shows" | "finish">, c: Configuration) =>
  Object.entries(imgShows(img)).every(([k, v]) => chosen(c, k) === v);

const specific = (img: Pick<Img, "shows" | "finish">) => Object.keys(imgShows(img)).length > 0;

/**
 * The pictures the gallery shows for one configuration (ADR 0013, CON-159), in the admin's order:
 * 1. only pictures that match; a picture of another configuration is never shown as this one;
 * 2. of several matching pictures of the same shot, the one naming the most choices wins (ties: the first);
 * 3. the packshot opens the gallery (an ambiance one only when every picture is ambiance), else the first matching picture.
 * `exact` is false when the product has pictures of particular choices but none of this one:
 * the page then says a photo of this exact choice is still to come. The list can be empty
 * (every picture shows another choice); the gallery then shows its placeholder.
 */
export function galleryFor<I extends Pick<Img, "shot" | "shows" | "finish" | "source">>(images: I[], c: Configuration): { images: I[]; exact: boolean } {
  const matching = images.filter((im) => matchesConfiguration(im, c));
  const best = new Map<string, I>();
  for (const im of matching) {
    const slot = slotOf(im);
    if (!slot) continue;
    const was = best.get(slot);
    if (!was || Object.keys(imgShows(im)).length > Object.keys(imgShows(was)).length) best.set(slot, im);
  }
  const kept = matching.filter((im) => !im.shot || best.get(slotOf(im)!) === im);
  // an ambiance packshot opens the gallery only when there is no picture of the atelier's own to go first
  const lead = best.get("packshot") ?? (kept.every((im) => imgSource(im) === "ambiance") ? best.get("ambiance-packshot") : undefined);
  const out = lead ? [lead, ...kept.filter((im) => im !== lead)] : kept;
  return { images: out, exact: !images.some(specific) || out.some(specific) };
}

/**
 * Where the gallery lands when a choice changes its pictures (CON-230): on the same kind of
 * picture (`shot`) the client was looking at, when the new choice has one; otherwise at the same
 * place in the list when it exists; otherwise on the first. A client who opened the close-up and
 * changes the colour sees the close-up of the new colour.
 */
export function keepView(before: Pick<Img, "shot">[], at: number, after: Pick<Img, "shot">[]): number {
  const shot = before[at]?.shot;
  const same = shot ? after.findIndex((im) => im.shot === shot) : -1;
  if (same >= 0) return same;
  return at >= 0 && at < after.length ? at : 0;
}
