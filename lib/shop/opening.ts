// The catalogue's opening, behind a switch while the owner picks one on a phone (CON-369, owner's
// decision 2026-12-20). Today's banner photo stays the default. `?opening=film` shows the
// mirror-cylinder film (CON-368), `?opening=wall` a wall of real product photos drifting sideways.
//
// The catalogue is a cached page (CON-356): the server never reads the address. A tiny script in the
// page reads it before the first paint and marks <html data-opening>, so the banner photo is never
// drawn and then swapped; the opening's own component draws the rest once the page is live.

export const OPENINGS = ["film", "wall"] as const;
export type Opening = (typeof OPENINGS)[number];

export function openingFrom(search: string): Opening | null {
  const v = new URLSearchParams(search).get("opening");
  return (OPENINGS as readonly string[]).includes(v ?? "") ? (v as Opening) : null;
}

/** the film's files, in public/opening (Vercel's static files, never Supabase storage: CON-259) */
export const FILM = {
  wide: { video: "/opening/mirrors-16x9.mp4", poster: "/opening/mirrors-16x9.webp", w: 1920, h: 1080 },
  tall: { video: "/opening/mirrors-4x5.mp4", poster: "/opening/mirrors-4x5.webp", w: 1080, h: 1350 },
} as const;
/** the phone's crop under this width, as the film's poster and video both follow */
export const FILM_TALL = "(max-width: 760px)";

/**
 * Before the first paint: mark the opening, and for the film start its poster now, at high priority,
 * since the poster is the page's main picture. Plain ES5, inlined as is.
 */
export const OPENING_SCRIPT = `(function(){var m=/[?&]opening=(film|wall)(&|$)/.exec(location.search);if(!m)return;var d=document.documentElement;d.setAttribute('data-opening',m[1]);if(m[1]!=='film')return;var l=document.createElement('link');l.rel='preload';l.as='image';l.setAttribute('fetchpriority','high');l.href=matchMedia('${FILM_TALL}').matches?'${FILM.tall.poster}':'${FILM.wide.poster}';document.head.appendChild(l)})()`;
