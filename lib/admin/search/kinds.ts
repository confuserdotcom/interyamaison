import { type Cap, type Role, can } from "@/lib/admin/permissions/matrix";

/** search hits as the palette and the search page show them (admin_search, D7) */
export type Hit = { kind: Kind; id: string; ref: string; title: string; subtitle: string | null; status: string | null; href: string };
export type Kind = "client" | "request" | "quote" | "order" | "material" | "supplier";

export const KIND_LABEL: Record<Kind, string> = {
  client: "Clients", request: "Demandes", quote: "Devis", order: "Commandes", material: "Matériaux", supplier: "Fournisseurs",
};
const ORDER: Kind[] = ["client", "order", "quote", "request", "material", "supplier"];

/** hits grouped by kind in a fixed order; empty groups left out; the database order kept inside a group */
export function groupHits(hits: Hit[]): { kind: Kind; label: string; hits: Hit[] }[] {
  return ORDER.map((kind) => ({ kind, label: KIND_LABEL[kind], hits: hits.filter((h) => h.kind === kind) })).filter((g) => g.hits.length > 0);
}

/** who may find what: a kind shows only to a role holding one of its capabilities */
const KIND_CAP: Record<Kind, Cap[]> = {
  client: ["sales.read"], request: ["sales.read"], quote: ["sales.read"], order: ["sales.read"],
  material: ["stock.read"], supplier: ["purchasing.read", "stock.move"],
};
export function kindsFor(role: Role): Set<Kind> {
  return new Set((Object.keys(KIND_CAP) as Kind[]).filter((k) => KIND_CAP[k].some((c) => can(role, c))));
}
