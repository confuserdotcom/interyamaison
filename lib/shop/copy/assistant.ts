// The shop's words for "assistant", in French and English. One file per area so a browser component loads
// only the words it shows, not the whole shop's (CON-352); lib/shop/copy.ts puts them back together.

const fr = {
  open: "Un conseil ?",
  title: "Conseiller Interya",
  hello: "Bonjour ! Je peux vous aider à choisir une taille, une finition, ou à estimer le prix d’une pièce sur mesure. Qu’est-ce que vous cherchez ?",
  placeholder: "Votre question…",
  send: "Envoyer",
  close: "Fermer",
  off: "Le conseiller n’est pas disponible pour le moment. Écrivez-nous sur WhatsApp, on répond vite.",
  error: "Je n’ai pas pu répondre. Réessayez, ou écrivez-nous sur WhatsApp.",
  human: "Parler à l’atelier sur WhatsApp",
};

export type AssistantWords = typeof fr;

const en: AssistantWords = {
  open: "Need advice?",
  title: "Interya advisor",
  hello: "Hello! I can help you pick a size or a finish, or estimate the price of a made-to-measure piece. What are you looking for?",
  placeholder: "Your question…",
  send: "Send",
  close: "Close",
  off: "The advisor isn’t available right now. Message us on WhatsApp, we reply quickly.",
  error: "I couldn’t answer. Try again, or message us on WhatsApp.",
  human: "Talk to the atelier on WhatsApp",
};

export const assistantWords = { fr, en };
