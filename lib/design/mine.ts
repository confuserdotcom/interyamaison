// "Save again" keeps the same link (CON-60). Pure helpers for what the browser keeps; the
// studio reads and writes the storage itself (components/studio/SaveDesign.tsx).
//
// Two things are kept, never in the address:
// - MINE (localStorage): the tokens this browser saved. Only those are saved over. A link
//   someone sent you opens fine, but saving it makes a new link, so their design stays theirs.
// - OPEN (sessionStorage, this tab only): the link the studio was opened from or last saved to,
//   with the address it showed. It applies only while the studio shows that same design.
import { TOKEN_RE } from "./share";

export const MINE_KEY = "interya.designs.mine";
export const OPEN_KEY = "interya.design.open";
const MAX_MINE = 20;

export type OpenDesign = { token: string; address: string };

const json = (raw: string | null): unknown => {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
};

export function parseMine(raw: string | null): string[] {
  const v = json(raw);
  return Array.isArray(v) ? v.filter((t): t is string => typeof t === "string" && TOKEN_RE.test(t)) : [];
}

/** the list with `token` first, once, cut to the newest few */
export function remember(mine: string[], token: string): string[] {
  return [token, ...mine.filter((t) => t !== token)].slice(0, MAX_MINE);
}

export function parseOpen(raw: string | null): OpenDesign | null {
  const v = json(raw) as Partial<OpenDesign> | null;
  return v && typeof v.token === "string" && TOKEN_RE.test(v.token) && typeof v.address === "string"
    ? { token: v.token, address: v.address } : null;
}

/** the saved link that still shows exactly this design, whoever saved it: a request for a price points at it (CON-21) */
export function openToken(open: OpenDesign | null, address: string): string | null {
  return open && open.address === address ? open.token : null;
}

/** the token to save over, or null for a new link */
export function resumeToken(open: OpenDesign | null, mine: string[], address: string): string | null {
  return open && open.address === address && mine.includes(open.token) ? open.token : null;
}
