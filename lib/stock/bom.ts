// What one order item uses: glass, frame, LED, driver, anti-fog pad, mount and box,
// worked out from the configurator design it was quoted with. Pure maths, no database.

import { numberFormat } from "@/lib/intl";
import { type T, frT } from "@/lib/admin/i18n/core";
import { area, outerOutline, perimeter, shapeOutline, studioOutlineIds, type MirrorSpec, type StudioOutlineId } from "@/lib/mirror";

export const MATERIAL_KINDS = ["glass", "frame", "led", "driver", "antifog", "mount", "fixing", "packaging", "other"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];
export const UNITS = ["m2", "m", "piece"] as const;
export type Unit = (typeof UNITS)[number];

export const KIND_LABEL: Record<MaterialKind, string> = {
  glass: "Verre", frame: "Profilé de cadre", led: "Ruban LED", driver: "Alimentation LED",
  antifog: "Pastille anti-buée", mount: "Fixation", fixing: "Visserie", packaging: "Emballage", other: "Autre",
};
export const UNIT_LABEL: Record<Unit, string> = { m2: "m²", m: "m", piece: "pièce" };
export const KIND_UNIT: Record<MaterialKind, Unit> = {
  glass: "m2", frame: "m", led: "m", driver: "piece", antifog: "piece", mount: "piece", fixing: "piece", packaging: "piece", other: "piece",
};

export const isKind = (v: unknown): v is MaterialKind => typeof v === "string" && (MATERIAL_KINDS as readonly string[]).includes(v);
export const isUnit = (v: unknown): v is Unit => typeof v === "string" && (UNITS as readonly string[]).includes(v);

/** one material an item needs: matched to a material by kind and variant */
export type Need = { kind: MaterialKind; variant: string | null; qty: number };

/** cutting waste on glass: curves waste more of the sheet */
export const GLASS_WASTE = { round: 0.15, straight: 0.1 } as const;
/** frame profile lost in mitre joints and offcuts */
export const FRAME_WASTE = 0.1;
/** a front LED strip runs inside the edge */
export const FRONT_LED = 0.9;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

type Spec = Pick<MirrorSpec, "shape" | "width" | "height" | "custom" | "frame" | "fo" | "pm" | "fill" | "double" | "glass" | "led" | "antifog" | "mount" | "qty">;

/** reads the spec out of a stored design ({ spec: {...} }), or null when it is not one */
export function specOf(design: unknown): Spec | null {
  const s = (design as { spec?: Partial<Spec> } | null)?.spec;
  if (!s || typeof s !== "object") return null;
  const width = Number(s.width), height = Number(s.height);
  if (!s.shape || !(width > 0) || !(height > 0)) return null;
  return {
    shape: s.shape, width, height, custom: s.custom ?? null,
    frame: s.frame ?? "none",
    // a frame of its own outline (CON-71); designs stored before it have none
    fo: studioOutlineIds.includes(s.fo as StudioOutlineId) ? (s.fo as StudioOutlineId) : "follow", pm: Number.isFinite(Number(s.pm)) ? Number(s.pm) : 10,
    // frame extras (CON-84); designs stored before them are plain
    fill: s.fill === "open" ? "open" : "panel", double: s.double === true,
    glass: s.glass ?? "clear", led: s.led ?? "none",
    antifog: Boolean(s.antifog), mount: s.mount ?? "wall", qty: Math.max(1, Math.trunc(Number(s.qty) || 1)),
  };
}

/** the materials for `itemQty` of this design (each design may be a row of `spec.qty` mirrors) */
export function needsFor(design: unknown, itemQty = 1): Need[] {
  const s = specOf(design);
  if (!s) return [];
  // the glass (fitted in its panel when the frame has its own outline); the frame and a light behind run round the outside
  const pts = shapeOutline(s, 96);
  const surface = area(pts), edge = perimeter(outerOutline(s, 96));
  const n = Math.max(1, Math.trunc(itemQty) || 1) * s.qty;
  const waste = s.shape === "rect" || s.shape === "custom" ? GLASS_WASTE.straight : GLASS_WASTE.round;

  const out: Need[] = [{ kind: "glass", variant: s.glass, qty: surface * (1 + waste) * n }];
  // a double line is a second run of moulding, inside the first
  if (s.frame !== "none") out.push({ kind: "frame", variant: s.frame, qty: edge * (1 + FRAME_WASTE) * (s.double ? 2 : 1) * n });
  if (s.led !== "none") {
    out.push({ kind: "led", variant: null, qty: (s.led === "front" ? perimeter(pts) * FRONT_LED : edge) * n });
    out.push({ kind: "driver", variant: null, qty: n });
  }
  if (s.antifog) out.push({ kind: "antifog", variant: null, qty: n });
  out.push({ kind: "mount", variant: s.mount, qty: n });
  out.push({ kind: "packaging", variant: null, qty: n });
  return out.map((x) => ({ ...x, qty: round3(x.qty) }));
}

/** adds up the same material across items */
export function sumNeeds(list: Need[]): Need[] {
  const m = new Map<string, Need>();
  for (const x of list) {
    const k = `${x.kind}|${x.variant ?? ""}`;
    const had = m.get(k);
    m.set(k, had ? { ...had, qty: round3(had.qty + x.qty) } : { ...x });
  }
  return [...m.values()];
}

/** "1,25 m²", "3 pièces" */
export function qtyLabel(qty: number, unit: Unit, t: T = frT): string {
  // numbers keep the French form ("1,25") in both languages, like amounts and dates (ADR 0017)
  const n = numberFormat("fr-FR", { maximumFractionDigits: unit === "piece" ? 0 : 2 }).format(qty);
  return unit === "piece" ? t.n(qty, "{q} pièce", "{q} pièces", { q: n }) : `${n} ${t(UNIT_LABEL[unit])}`;

}

/** reads a typed quantity, "1,5" or "1.5"; null when it is not a number in range */
export function parseQty(v: unknown, { signed = false } = {}): number | null {
  const s = String(v ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = round3(Number(s));
  if (!Number.isFinite(n) || Math.abs(n) > 100000 || (!signed && n < 0)) return null;
  return n;
}
