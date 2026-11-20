import type { Locale } from "./site";

/** words of the public request forms (contact page and the 3D configurator) */
const fr = {
  name: "Votre nom",
  phone: "Téléphone",
  email: "E-mail",
  city: "Ville",
  optional: "facultatif",
  contactHint: "Un téléphone ou un e-mail, pour qu’on puisse vous répondre.",
  consent: "J’accepte que l’atelier utilise ces informations pour répondre à ma demande.",
  privacy: "Données personnelles",
  send: "Envoyer la demande",
  sending: "Envoi…",
  note: "La demande arrive directement à l’atelier, qui vous répond aux heures d’ouverture.",
  sentH: "Demande envoyée",
  waFollow: "Suivre sur WhatsApp",
  waFollowNote: "Envoyez le message tout prêt : l’atelier vous répond sur WhatsApp.",
  sent: (n: string | null) => n ? `Merci. Votre demande ${n} est arrivée à l’atelier. On vous répond très vite.` : "Merci. Votre demande est arrivée à l’atelier. On vous répond très vite.",
  again: "Envoyer une autre demande",
  errors: {
    name: "Indiquez votre nom.",
    contact: "Indiquez un téléphone ou un e-mail.",
    phone: "Ce numéro ne semble pas complet.",
    email: "Cette adresse e-mail ne semble pas complète.",
    message: "Écrivez votre message.",
    consent: "Cochez la case pour qu’on puisse vous répondre.",
  },
  rate: "Plusieurs demandes viennent d’être envoyées d’ici. Réessayez dans une heure, ou appelez l’atelier.",
  failed: "L’envoi n’a pas marché. Votre messagerie s’ouvre avec la demande déjà écrite : il ne reste qu’à l’envoyer.",
  studioH: "Recevoir un prix pour ce miroir",
  studioLede: "On vous répond avec un prix et un délai de fabrication.",
  studioMessage: "Un mot pour l’atelier",
  studioMessageHint: "Le mur, la pièce, une question…",
  back: "Revenir au miroir",
};

export type RequestCopy = typeof fr;

const en: RequestCopy = {
  name: "Your name",
  phone: "Phone",
  email: "Email",
  city: "City",
  optional: "optional",
  contactHint: "A phone number or an email, so we can reply.",
  consent: "I agree that the workshop uses this information to answer my request.",
  privacy: "Personal data",
  send: "Send the request",
  sending: "Sending…",
  note: "The request goes straight to the workshop, which replies during opening hours.",
  sentH: "Request sent",
  waFollow: "Follow on WhatsApp",
  waFollowNote: "Send the ready-made message: the workshop answers you on WhatsApp.",
  sent: (n) => n ? `Thank you. Your request ${n} has reached the workshop. We will reply very soon.` : "Thank you. Your request has reached the workshop. We will reply very soon.",
  again: "Send another request",
  errors: {
    name: "Please give your name.",
    contact: "Please give a phone number or an email.",
    phone: "This number does not look complete.",
    email: "This email address does not look complete.",
    message: "Please write your message.",
    consent: "Tick the box so we can reply to you.",
  },
  rate: "Several requests were just sent from here. Try again in an hour, or call the workshop.",
  failed: "Sending did not work. Your email app opens with the request already written: all that is left is to send it.",
  studioH: "Get a price for this mirror",
  studioLede: "We reply with a price and a making time.",
  studioMessage: "A word for the workshop",
  studioMessageHint: "The wall, the room, a question…",
  back: "Back to the mirror",
};

export const requestCopy: Record<Locale, RequestCopy> = { fr, en };
