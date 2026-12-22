// The catalogue's opening (CON-368, CON-369). The owner approved the film on 2026-12-22: it is the
// main catalogue's default, its first frame the page's main photo (lib/shop/arrival.ts, coverPhoto)
// and the video played over it (components/shop/CatFilm.tsx). The categories keep their own photo,
// which says which family the visitor is in. `?opening=wall`, a wall of real product photos drifting
// sideways, stays behind the switch while the owner decides on it.
//
// The catalogue is a cached page (CON-356): the server never reads the address. A tiny script in the
// page reads it before the first paint and marks <html data-opening="wall">, so the film's first
// frame is never drawn and then swapped; the wall's own component draws it once the page is live.

export const OPENINGS = ["film", "wall"] as const;
export type Opening = (typeof OPENINGS)[number];

export function openingFrom(search: string): Opening | null {
  const v = new URLSearchParams(search).get("opening");
  return (OPENINGS as readonly string[]).includes(v ?? "") ? (v as Opening) : null;
}

/** the film, in public/opening (Vercel's static files, never Supabase storage: CON-259). One wide
 *  film for every screen: the catalogue's banner is wider than tall on a phone too (about 1.4:1), so
 *  the wide film fills it with little lost, and its first frame matches the video exactly. */
export const FILM = { video: "/opening/mirrors-16x9.mp4", poster: "/opening/mirrors-16x9.webp", w: 1920, h: 1080 } as const;

/** Before the first paint: mark the wall when asked for. Plain ES5, inlined as is. */
export const OPENING_SCRIPT = `(function(){if(/[?&]opening=wall(&|$)/.test(location.search))document.documentElement.setAttribute('data-opening','wall')})()`;
