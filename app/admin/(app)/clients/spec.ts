import { z } from "zod";
import { CHANNELS } from "@/lib/clients/board";
import { STAGES, STAGE_LABEL } from "@/lib/clients/stage";
import { defineView } from "@/lib/admin/views/query";
import type { ViewField, ViewSortOption } from "@/components/admin/ui/views";

/*
 * The clients page's view (ADR 0007), shared by the server page (reads the address, loads rows)
 * and the client part (writes the address). Cities are whatever the atelier typed, so the city
 * filter takes any city key (`lib/clients/board.ts` cityKey) and the page lists the ones it has.
 */
export const clientsView = defineView({
  layouts: ["list", "board", "cards"],
  filters: {
    stage: z.enum(STAGES),
    city: z.string().regex(/^[a-z0-9-]{1,60}$/),
    source: z.enum(CHANNELS),
  },
  sorts: ["last", "name", "spent"],
  groups: ["stage", "city"],
  defaults: { view: "list", sort: "-last", group: "stage" },
});

export type Lang = "fr" | "en";

export const CHANNEL_LABEL = { atelier: { fr: "Atelier", en: "Workshop" }, web: { fr: "Boutique en ligne", en: "Web shop" } } as const;

/** the fields with their values in the page's language; cities come from the rows */
export function clientFields(lang: Lang, cities: readonly { value: string; label: string }[]): ViewField[] {
  return [
    { key: "stage", label: lang === "fr" ? "Étape" : "Stage", options: STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s][lang] })) },
    { key: "city", label: lang === "fr" ? "Ville" : "City", options: cities },
    { key: "source", label: lang === "fr" ? "Canal" : "Channel", options: CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABEL[c][lang] })) },
  ];
}

export const CLIENT_SORTS: Record<Lang, ViewSortOption[]> = {
  fr: [{ key: "last", label: "Dernier contact" }, { key: "name", label: "Nom" }, { key: "spent", label: "Total dépensé" }],
  en: [{ key: "last", label: "Last contact" }, { key: "name", label: "Name" }, { key: "spent", label: "Total spent" }],
};
