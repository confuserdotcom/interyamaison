import { z } from "zod";
import { defineView } from "@/lib/admin/views/query";
import type { ViewField } from "@/components/admin/ui/views";

/*
 * A page's view setup lives in its own module, imported by both the server page (to read the
 * address and load rows) and its client part (to write the address). The spec holds zod
 * schemas, which cannot cross from server to client as props.
 */
export const STAGES = ["new", "quoted", "ordered", "delivered", "follow-up"] as const;
export const CITIES = ["oujda", "berkane", "nador", "saidia"] as const;

export const demoView = defineView({
  layouts: ["list", "board", "cards"],
  filters: { stage: z.enum(STAGES), city: z.enum(CITIES) },
  sorts: ["last", "name", "spent"],
  groups: ["stage", "city"],
  defaults: { view: "list", sort: "-last", group: "stage" },
});

export const FIELDS: Record<"fr" | "en", ViewField[]> = {
  fr: [
    {
      key: "stage",
      label: "Étape",
      options: [
        { value: "new", label: "Nouveau" },
        { value: "quoted", label: "Devis envoyé" },
        { value: "ordered", label: "Commandé" },
        { value: "delivered", label: "Livré" },
        { value: "follow-up", label: "À relancer" },
      ],
    },
    { key: "city", label: "Ville", options: [{ value: "oujda", label: "Oujda" }, { value: "berkane", label: "Berkane" }, { value: "nador", label: "Nador" }, { value: "saidia", label: "Saïdia" }] },
  ],
  en: [
    {
      key: "stage",
      label: "Stage",
      options: [
        { value: "new", label: "New" },
        { value: "quoted", label: "Quote sent" },
        { value: "ordered", label: "Ordered" },
        { value: "delivered", label: "Delivered" },
        { value: "follow-up", label: "Follow up" },
      ],
    },
    { key: "city", label: "City", options: [{ value: "oujda", label: "Oujda" }, { value: "berkane", label: "Berkane" }, { value: "nador", label: "Nador" }, { value: "saidia", label: "Saïdia" }] },
  ],
};

export const SORTS = {
  fr: [{ key: "last", label: "Dernière activité" }, { key: "name", label: "Nom" }, { key: "spent", label: "Montant" }],
  en: [{ key: "last", label: "Last activity" }, { key: "name", label: "Name" }, { key: "spent", label: "Amount" }],
};
