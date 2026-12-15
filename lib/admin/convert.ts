// "Convert to atelier order" (CON-24, ADR 0002): what the team reads when the database says no.
// The function is public.convert_shop_order; its refusals are short codes in the error message.

import { fr } from "@/lib/admin/i18n/core";

const WHY: Record<string, string> = {
  stale: fr("La commande a changé entre-temps. Rechargez la page, vérifiez, puis recommencez."),
  cancelled: fr("Cette commande est annulée : il n'y a rien à transformer."),
  totals_mismatch: fr("Les lignes ne donnent pas le total enregistré. Vérifiez la commande avant de la transformer."),
  no_contact: fr("Ni téléphone lisible ni e-mail sur la commande : créez le client à la main, puis la commande atelier."),
  not_found: fr("Commande introuvable."),
  forbidden: fr("Votre rôle ne permet pas de créer une commande atelier."),
};

/** the sentence to show for a refusal from convert_shop_order */
export function convertRefusal(e: { message?: string; code?: string } | null | undefined): string {
  if (e?.code === "42501") return WHY.forbidden;
  const key = Object.keys(WHY).find((k) => e?.message === k);
  return key ? WHY[key] : fr("La transformation n'a pas abouti. Rien n'a été créé ; réessayez.");
}
