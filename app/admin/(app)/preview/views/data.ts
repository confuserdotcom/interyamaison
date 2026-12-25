import type { ViewQuery } from "@/lib/admin/views/query";
import type { CITIES, STAGES } from "./spec";

/** made-up clients for the preview only: no real names, numbers or amounts */
export type DemoClient = {
  id: string;
  name: string;
  city: (typeof CITIES)[number];
  stage: (typeof STAGES)[number];
  piece: string;
  photo: string;
  spent: number;
  last: string;
};

const P = ["/photos/tableau-pivoine.jpg", "/photos/showroom-arche.jpg", "/catalog/pieces/neon-salam-pink.jpg", "/photos/organique-laiton.jpg", "/catalog/pieces/tasseaux-chene-oak.jpg", "/photos/tableau-arbre.jpg", "/catalog/pieces/papier-peint-arches-terracotta.jpg", "/photos/bain-organique-meuble.jpg"];

const ROWS: [string, DemoClient["city"], DemoClient["stage"], string, number, string][] = [
  ["Client A. Démo", "oujda", "new", "Miroir arche 120", 0, "2026-12-08"],
  ["Client B. Démo", "oujda", "quoted", "Néon sur mesure", 3200, "2026-12-07"],
  ["Client C. Démo", "berkane", "ordered", "Mur bois 3 m", 14800, "2026-12-06"],
  ["Client D. Démo", "nador", "delivered", "Miroir organique laiton", 6400, "2026-11-30"],
  ["Client E. Démo", "saidia", "follow-up", "Tableau pivoine", 2100, "2026-11-18"],
  ["Client F. Démo", "oujda", "quoted", "Papier peint salon", 4500, "2026-12-05"],
  ["Client G. Démo", "berkane", "new", "Tableau arbre", 0, "2026-12-09"],
  ["Client H. Démo", "nador", "ordered", "Miroir salle de bain", 3900, "2026-12-02"],
  ["Client I. Démo", "oujda", "delivered", "Néon enseigne", 5200, "2026-10-21"],
  ["Client J. Démo", "saidia", "quoted", "Mur bois chambre", 9900, "2026-11-25"],
];

export const DEMO: DemoClient[] = ROWS.map(([name, city, stage, piece, spent, last], i) => ({ id: `d${i + 1}`, name, city, stage, piece, spent, last, photo: P[i % P.length] }));

/** what the server does for a real page: filter, search, sort from the address */
export function select(q: ViewQuery): DemoClient[] {
  const needle = q.q.toLowerCase();
  const out = DEMO.filter(
    (c) =>
      (!q.f.stage || q.f.stage.includes(c.stage)) &&
      (!q.f.city || q.f.city.includes(c.city)) &&
      (!needle || `${c.name} ${c.piece} ${c.city}`.toLowerCase().includes(needle)),
  );
  const k = q.sort.key as "last" | "name" | "spent";
  const dir = q.sort.dir === "asc" ? 1 : -1;
  return out.sort((a, b) => (a[k] < b[k] ? -dir : a[k] > b[k] ? dir : 0));
}
