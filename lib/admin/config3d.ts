// A product's 3D setting (`config`: a kind and a studio address) in words the atelier reads,
// and the two steps that let staff set it in the studio instead of copying an address (CON-137).
import { PL } from "@/components/studio/studioCopy";
import { fromQuery } from "@/lib/mirror";
import { colorLabel } from "@/lib/neon/spectrum";
import { sizeRows } from "@/lib/requests/design";
import type { ConfigType } from "@/lib/shop/catalog";
import { neonHeight, pieceFromQuery } from "@/lib/shop/pieces";
import { fr } from "@/lib/admin/i18n/core";
import { dicts, shapeName } from "@/lib/site";

/** what each kind is called in the admin's "Voir en 3D comme" list */
export const CONFIG_LABEL: Record<ConfigType, string> = {
  mirror: fr("Miroir"),
  neon: fr("Néon LED"),
  art: fr("Tableau"),
  wood: fr("Habillage bois"),
  wallpaper: fr("Papier peint"),
};

/**
 * The studio address that opens this setting. A mirror is the studio's default kind; any other
 * piece says its kind first, as the product page's own link does (`studioQuery`).
 */
export function openQuery(type: ConfigType, query: string): string {
  const q = new URLSearchParams(query.replace(/^\?/, ""));
  q.delete("type");
  const rest = q.toString();
  if (type === "mirror") return rest;
  return rest ? `type=${type}&${rest}` : `type=${type}`;
}

/**
 * What to keep from the studio's address once staff set the piece: the piece and its room, not
 * the kind (already chosen beside it) nor the context of a visit (`from`, `upload`) nor the
 * format version, so the saved value has the same shape as one typed by hand before.
 */
export function keepQuery(search: string): string {
  const q = new URLSearchParams(search.replace(/^\?/, ""));
  for (const k of ["type", "from", "upload", "v", "embed"]) q.delete(k);
  return q.toString();
}

/** the built-in paintings (`ARTWORKS` in lib/shop/pieces.ts) by the name the atelier uses */
const ART_NAME: Record<"fr" | "en", Record<string, string>> = {
  fr: { peony: "Pivoine", tree: "Arbre", medina: "Médina", boat: "Voilier", blue: "Plume bleue", flowers: "Fleurs d’or" },
  en: { peony: "Peony", tree: "Tree", medina: "Medina", boat: "Sailboat", blue: "Blue feather", flowers: "Golden flowers" },
};

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * One plain line for a saved setting, e.g. "Ovale, 60 × 120 cm, sans cadre, rétroéclairé, salle de bain".
 * An empty address means the studio's default piece of that kind.
 */
export function describeConfig(type: ConfigType, query: string, lang: "fr" | "en" = "fr"): string {
  const t = dicts[lang], s = t.studio, pl = PL[lang];
  const quote = (v: string) => (lang === "fr" ? `« ${v} »` : `“${v}”`);
  const q = new URLSearchParams(query.replace(/^\?/, ""));
  if (type === "mirror") {
    const spec = fromQuery(q);
    const [size, frame] = sizeRows(spec, lang).map(([, v]) => v);
    const led = spec.led === "none" ? (lang === "fr" ? "sans LED" : "no LED") : s.leds[spec.led];
    return [shapeName(t, spec.shape), size, frame, led, s.rooms[spec.room]].map((v, i) => (i ? lower(v) : v)).join(", ");
  }
  const p = pieceFromQuery(type, q);
  const parts: string[] = (() => {
    switch (p.kind) {
      case "neon": return [p.image ? pl.neon.drawing : quote(p.text.replace(/\n/g, " / ")), pl.neon.fonts[p.font], colorLabel(p.color, lang), s.size(p.width, neonHeight(p)), pl.neon.backings[p.backing]];
      case "art": return [p.image ? pl.art.own : `${lang === "fr" ? "Tableau" : "Painting"} ${quote(ART_NAME[lang][p.art] ?? p.art)}`
, s.size(p.width, p.height), pl.art.frames[p.frame]];
      case "wood": return [pl.wood.styles[p.style], pl.wood.woods[p.wood], s.size(p.width, p.height)];
      case "wallpaper": return [pl.paper.patterns[p.pattern], pl.paper.colors[p.color], `${p.area} m²`];

    }
  })();
  return parts.map((v, i) => (i ? lower(v) : v)).join(", ");
}
