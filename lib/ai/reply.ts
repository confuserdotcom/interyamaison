/**
 * What the AI is told about a request to draft a reply. Pure: the route gathers the rows,
 * this turns them into text, so the wording can be tested without a database or a key.
 */
export type ReplyContext = {
  atelier: string;
  city: string;
  hours: string;
  phone: string | null;
  lang: string;
  client: { name: string; city: string | null };
  source: string;
  topic: string | null;
  message: string | null;
  details: [string, string][];
  /** the conversation so far, oldest first: what the client wrote and what the team noted */
  history: { who: "client" | "atelier"; text: string }[];
};

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

export function replyFacts(c: ReplyContext): string {
  return [
    `Atelier : ${c.atelier}, ${c.city}.`,
    `Horaires : ${c.hours}.`,
    c.phone ? `Téléphone de l'atelier : ${c.phone}.` : null,
  ].filter(Boolean).join("\n");
}

export function replyAsk(c: ReplyContext): string {
  const lines = [
    `Langue du client : ${c.lang === "en" ? "anglais" : "français"}.`,
    `Client : ${c.client.name}${c.client.city ? `, ${c.client.city}` : ""}.`,
    `Demande arrivée par : ${c.source}.`,
    c.topic ? `Sujet : ${clip(c.topic, 200)}` : null,
    c.message ? `Message du client :\n"""\n${clip(c.message, 2000)}\n"""` : "Le client n'a pas écrit de message.",
    c.details.length ? `Détails de la demande :\n${c.details.map(([k, v]) => `- ${k} : ${v}`).join("\n")}` : null,
    c.history.length ? `Échanges depuis :\n${c.history.slice(-8).map((h) => `- ${h.who === "client" ? "Client" : "Atelier"} : ${clip(h.text, 400)}`).join("\n")}` : null,
    "Rédige la prochaine réponse de l'atelier.",
  ];
  return lines.filter(Boolean).join("\n\n");
}

/** what the AI wrote, cleaned: no surrounding quotes, no markdown bold, at most 1500 characters */
export function tidyDraft(s: string): string {
  return s.trim().replace(/^["“«]\s*|\s*["”»]$/g, "").replace(/\*\*(.+?)\*\*/g, "$1").slice(0, 1500).trim();
}
