// Delivery zones from the shop settings form, one row of labelled fields per zone (CON-177).
// Replaces the "id | nom FR | … | pose" pipe text. The stored shape (Zone) does not change, so the
// site, checkout and priceFor read the same data. A zone's id is never typed: an existing row sends
// its id back hidden (orders keep it), a new row gets one made from its French name.
import type { Zone } from "@/lib/shop/settings";
import { slugFrom } from "./slug";

const MAX_ROWS = 50;
const ID = /^[a-z0-9-]{2,20}$/;
const NUM = /^\d+(\.\d+)?$/;
const INT = /^\d+$/;

export type ZonesResult = { zones: Zone[] } | { error: string };

export function zonesFromForm(f: FormData): ZonesResult {
  const count = Math.min(MAX_ROWS, Math.max(0, Number(f.get("zone_count")) || 0));
  const get = (i: number, k: string) => String(f.get(`zone_${i}_${k}`) ?? "").trim();
  const zones: Zone[] = [];
  const taken = new Set<string>();
  for (let i = 0; i < count; i++) {
    // a removed row leaves a gap in the indexes: nothing was sent for it
    if (!["id", "fr", "en", "price", "min", "max"].some((k) => f.has(`zone_${i}_${k}`))) continue;
    const fr = get(i, "fr");
    if (!fr) return { error: `Zone ${zones.length + 1} : écrivez son nom en français.` };
    const named = `Zone « ${fr} »`;
    const price = get(i, "price");
    if (!NUM.test(price)) return { error: `${named} : le prix est un nombre positif ou zéro, en dirhams, sans unité.` };
    const min = get(i, "min") || "0", max = get(i, "max") || min;
    if (!INT.test(min) || !INT.test(max)) return { error: `${named} : les délais sont des nombres de jours, positifs ou zéro.` };
    if (Number(max) < Number(min)) return { error: `${named} : le délai maximum est plus court que le minimum.` };
    let id = get(i, "id");
    if (!ID.test(id)) {
      const base = (slugFrom(fr, 17) || "zone").padEnd(2, "z");
      id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    }
    if (taken.has(id)) return { error: `${named} : deux zones ont le même code.` };
    taken.add(id);
    zones.push({ id, name: { fr, en: get(i, "en") || fr }, price: Number(price), days: [Number(min), Number(max)], hanging: f.get(`zone_${i}_hang`) === "on" });
  }
  if (!zones.length) return { error: "Gardez au moins une zone de livraison." };
  return { zones };
}
