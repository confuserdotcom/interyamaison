import type { Locale } from "./site";

/** words of the professional project form (Professionnels page) */
const fr = {
  formH: "Décrivez votre projet",
  formLede: "Quelques mots suffisent. Joignez un plan, des photos du lieu ou votre fichier de découpe : l’atelier vous répond avec une proposition chiffrée.",
  company: "Société ou établissement",
  business: "Type d’établissement",
  businesses: {
    hotel: "Hôtel ou riad", salon: "Salon de coiffure ou de beauté", clinic: "Cabinet dentaire ou clinique", restaurant: "Café ou restaurant",
    office: "Bureau ou commerce", architect: "Architecte ou décorateur", other: "Autre",
  },
  choose: "Choisir…",
  pieces: "Nombre de pièces",
  piecesHint: "Une estimation suffit.",
  deadline: "Délai souhaité",
  deadlines: { month: "Moins d’un mois", quarter: "1 à 3 mois", later: "Plus de 3 mois", none: "Pas pressé" },
  budget: "Budget",
  budgets: {
    lt20: "Moins de 20 000 DH", "20to50": "20 000 à 50 000 DH", "50to150": "50 000 à 150 000 DH",
    gt150: "Plus de 150 000 DH", unknown: "Je ne sais pas encore",
  },
  message: "Votre projet",
  messageHint: "Les pièces, les dimensions, les matières, le lieu…",
  files: "Plans, photos ou fichiers de découpe",
  filesHint: "Jusqu’à 5 fichiers de 20 Mo : DXF, SVG, PDF, JPG, PNG, WebP, HEIC. Pour un DXF, enregistrez-le en texte (ASCII).",
  addFiles: "Ajouter des fichiers",
  remove: (name: string) => `Retirer ${name}`,
  fileErrors: {
    type: (name: string) => `${name} : ce type de fichier n’est pas accepté.`,
    size: (name: string) => `${name} : le fichier dépasse 20 Mo.`,
    count: "5 fichiers au maximum.",
  },
  uploading: "Envoi des fichiers…",
  uploadFailed: "Les fichiers n’ont pas pu être envoyés. Réessayez, ou envoyez la demande sans eux et joignez-les sur WhatsApp.",
  businessError: "Choisissez le type d’établissement.",
  topic: "Projet professionnel",
};

export type ProCopy = typeof fr;

const en: ProCopy = {
  formH: "Tell us about your project",
  formLede: "A few words are enough. Attach a plan, photos of the space or your cutting file: the workshop replies with a costed proposal.",
  company: "Company or venue",
  business: "Type of business",
  businesses: {
    hotel: "Hotel or riad", salon: "Hair or beauty salon", clinic: "Dental practice or clinic", restaurant: "Café or restaurant",
    office: "Office or shop", architect: "Architect or designer", other: "Other",
  },
  choose: "Choose…",
  pieces: "Number of pieces",
  piecesHint: "An estimate is fine.",
  deadline: "Wanted by",
  deadlines: { month: "Within a month", quarter: "1 to 3 months", later: "More than 3 months", none: "No rush" },
  budget: "Budget",
  budgets: {
    lt20: "Under 20,000 MAD", "20to50": "20,000 to 50,000 MAD", "50to150": "50,000 to 150,000 MAD",
    gt150: "Over 150,000 MAD", unknown: "Not sure yet",
  },
  message: "Your project",
  messageHint: "The pieces, sizes, materials, the space…",
  files: "Plans, photos or cutting files",
  filesHint: "Up to 5 files of 20 MB: DXF, SVG, PDF, JPG, PNG, WebP, HEIC. Save a DXF as text (ASCII).",
  addFiles: "Add files",
  remove: (name: string) => `Remove ${name}`,
  fileErrors: {
    type: (name: string) => `${name}: this type of file is not accepted.`,
    size: (name: string) => `${name}: the file is over 20 MB.`,
    count: "5 files at most.",
  },
  uploading: "Sending files…",
  uploadFailed: "The files could not be sent. Try again, or send the request without them and attach them on WhatsApp.",
  businessError: "Choose the type of business.",
  topic: "Business project",
};

export const proCopy: Record<Locale, ProCopy> = { fr, en };
