export type Plan = { mode: "text" } | { mode: "template"; name: string; params: string[] } | { mode: "none"; reason: "closed" };

/**
 * The one rule that keeps WhatsApp free: free text only inside the 24 h window the client
 * opened; outside it, a paid template only when the manager switched templates on.
 */
export function planSend(p: { windowUntil: string | null; now: Date; templatesOn: boolean; template: { name: string; params: string[] } | null }): Plan {
  if (p.windowUntil && new Date(p.windowUntil).getTime() > p.now.getTime()) return { mode: "text" };
  if (p.templatesOn && p.template) return { mode: "template", name: p.template.name, params: p.template.params };
  return { mode: "none", reason: "closed" };
}
