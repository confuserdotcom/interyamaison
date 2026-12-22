// The catalogue's opening (CON-368, CON-369): the mirror film, approved by the owner on 2026-12-22.
// Its first frame is the main photo of the catalogue and of every category (lib/shop/arrival.ts,
// coverPhoto) and the video plays over it (components/shop/CatFilm.tsx). One film for all of them,
// kept playing while the visitor goes from one category to another (CON-425, the owner's request).
//
// The other candidate, a wall of real product photos drifting sideways, was taken off the site the
// same day. It is kept, working, on the branch `archive/catalogue-product-wall`
// (components/shop/CatOpening.tsx, behind `?opening=wall`); see docs/runbooks/assets.md.

/** the film, in public/opening (Vercel's static files, never Supabase storage: CON-259). One wide
 *  film for every screen: the catalogue's banner is wider than tall on a phone too (about 1.4:1), so
 *  the wide film fills it with little lost, and its first frame matches the video exactly. */
export const FILM = { video: "/opening/mirrors-16x9.mp4", poster: "/opening/mirrors-16x9.webp", w: 1920, h: 1080 } as const;
