/**
 * Product pictures tied to a configuration (ADR 0013, CON-157). Pure, and only type imports, so
 * the scripts in scripts/catalogue/ and scripts/photos/ load it with Node's own type stripping and
 * vitest tests it. The page, the admin and the scripts all go through these rules.
 */
import type { Img, ImgSource, Product, ProposedImg } from "./catalog";

export const IMG_SOURCES: readonly ImgSource[] = ["photo", "standin", "ai", "render"];
/** the shots a picture may name (lib/ai/shotPlan.ts), plus "photo" for a picture uploaded by hand */
export const SHOTS = ["packshot", "angle", "macro", "room", "profile", "scale"] as const;
export const SHA256 = /^[0-9a-f]{64}$/;
const SLUG = /^[a-z0-9-]+$/;

type Offer = Pick<Product, "variants" | "finishes" | "options">;

/** what a picture shows: `shows`, or the old single `finish` read as `{ finish }` */
export function imgShows(img: Pick<Img, "shows" | "finish">): Record<string, string> {
  return img.shows ?? (img.finish ? { finish: img.finish } : {});
}

/** where a picture comes from; an old record without `source` is guessed from `shot` (generated pictures carry one) */
export const imgSource = (img: Pick<Img, "source" | "shot">): ImgSource => img.source ?? (img.shot ? "ai" : "photo");

/** pictures the gallery labels as illustrations, not photographs of the piece */
export const isIllustration = (img: Pick<Img, "source" | "shot">) => ["ai", "render"].includes(imgSource(img));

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
 * The checks of ADR 0013 on a product's pictures, in French for the admin (empty when all is well):
 * a `shows` group or value the product does not offer; two pictures of the same shot showing the
 * same choices; an illustration whose alt text does not say so; a malformed hash or size.
 */
export function checkImages(p: Offer & Pick<Product, "images">): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  p.images.forEach((img, i) => {
    const where = `Photo ${i + 1}`;
    const shows = imgShows(img);
    out.push(...showsErrors(p, shows, where));
    if (img.source && !IMG_SOURCES.includes(img.source)) out.push(`${where} : origine « ${img.source} » inconnue (photo, standin, ai, render).`);
    if (isIllustration(img) && img.source && !(/illustration/i.test(img.alt.fr) && /illustration/i.test(img.alt.en)))
      out.push(`${where} : une image ${img.source} doit dire « illustration » dans son texte, en français et en anglais.`);
    if (img.sha256 !== undefined && !SHA256.test(img.sha256)) out.push(`${where} : empreinte sha256 mal formée.`);
    if (img.bytes !== undefined && !(Number.isInteger(img.bytes) && img.bytes > 0)) out.push(`${where} : taille en octets mal formée.`);
    if (img.shot) {
      const k = key(img.shot, shows);
      if (seen.has(k)) out.push(`${where} : une autre photo « ${img.shot} » montre déjà exactement les mêmes choix.`);
      seen.add(k);
    }
  });
  return out;
}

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
  if (!IMG_SOURCES.includes(o.source as ImgSource)) return { ok: false, error: `source : photo, standin, ai ou render, pas ${String(o.source)}` };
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

/** `finish=oak, size=80x120` in the admin text field, both ways */
export const showsToText = (shows: Record<string, string>) => Object.entries(shows).map(([k, v]) => `${k}=${v}`).join(", ");
export function textToShows(text: string): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const part of text.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [k, v, ...rest] = part.split("=").map((s) => s.trim());
    if (!k || !v || rest.length) return null;
    out[k] = v;
  }
  return out;
}
