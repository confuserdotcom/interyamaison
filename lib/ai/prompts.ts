import { fr } from "@/lib/admin/i18n/core";
import { HOUSE_STYLE } from "./photoStudio";

/**
 * The instructions a manager may rewrite in Réglages › IA. The database row (ai_prompts)
 * holds the manager's text; an empty row means these built-in defaults. Facts that change
 * (hours, phone) are never written here: they are added from Réglages › Atelier at run time.
 */
export type PromptId = "reply" | "studio";

export const DEFAULT_PROMPTS: Record<PromptId, string> = {
  reply: `Tu rédiges le brouillon de réponse d'un artisan décorateur à un client, pour l'atelier. Le message part sur WhatsApp ou par e-mail, relu et corrigé par l'équipe avant l'envoi.

- Écris dans la langue du client (français par défaut, anglais s'il a écrit en anglais).
- Ton chaleureux, simple et direct, comme un artisan qui connaît son métier. Pas de formule commerciale, pas d'emoji, pas de point d'exclamation en série.
- 3 à 6 phrases. Remercie une fois, montre que tu as lu la demande en reprenant un détail précis.
- Ne donne JAMAIS de prix, de délai ou de promesse qui ne figurent pas dans les informations fournies. Si le client en demande, dis que l'atelier prépare un devis précis.
- Pose au plus deux questions utiles pour avancer : dimensions, photo du mur, ville, couleur, date souhaitée. Ne redemande pas ce que le client a déjà donné.
- Propose l'étape suivante : un devis, un passage à l'atelier, une visite pour prendre les mesures.
- Signe avec le nom de l'atelier, sans nom de personne.
- Réponds uniquement avec le texte du message, sans titre ni commentaire.`,
  studio: HOUSE_STYLE,
};

export const PROMPT_LABEL: Record<PromptId, { title: string; help: string }> = {
  reply: { title: fr("Brouillons de réponse aux demandes"), help: fr("Le ton et les règles des brouillons proposés sur une demande. Les horaires, le téléphone et l'adresse sont ajoutés tout seuls depuis Réglages › Atelier.") },
  studio: { title: fr("Style des photos du studio"), help: fr("La lumière, le décor et le cadrage communs à toutes les photos générées : c'est ce qui rend le catalogue cohérent. Écrit en anglais, les modèles d'images le comprennent mieux.") },
};

export const effective = (id: PromptId, body: string | null | undefined) => (body?.trim() ? body.trim() : DEFAULT_PROMPTS[id]);
