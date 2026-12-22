import type { Locale } from "@/lib/site";

/**
 * The home hero's film (CON-412): a mirror being made, looping with no jump. Wide screens play version 7
 * (21 s, CON-423), upright ones the cut of version 5 (25 s) until version 7 has its own. 3D renders the owner
 * approved on 2026-12-22, made in Blender; the files are cut from those masters, see docs/runbooks/assets.md. Files in public/hero, Vercel's static files, never Supabase storage (CON-259).
 *
 * The poster is the film's first frame: it is the page's main picture, and the film starts from it.
 * Two encodes of the same film: AV1 is lighter and cleaner, H.264 plays where AV1 does not (most Safari).
 * `sun`: the seconds, from and to, when the picture is so bright that pale words would vanish:
 * the hero deepens its shade for that stretch only, so the rest of the film keeps its light.
 */
export type HeroFilm = { poster: string; w: number; h: number; av1: string; h264: string; sun: [number, number] };

export const HERO_FILM: { wide: HeroFilm; tall: HeroFilm } = {
  wide: { poster: "/hero/film-v7-16x9.webp", w: 1920, h: 1080, av1: "/hero/film-v7-16x9-av1.mp4", h264: "/hero/film-v7-16x9-h264.mp4", sun: [2.5, 12.2] },
  // its own render, framed for upright screens: the wide film cropped to a phone would show a quarter of each scene
  tall: { poster: "/hero/film-9x16.webp", w: 1080, h: 1920, av1: "/hero/film-9x16-av1.mp4", h264: "/hero/film-9x16-h264.mp4", sun: [1.9, 4] },
};

/** the most one file may weigh (heroFilm.test.ts): it loads after the page, but it is still the visitor's data */
export const HERO_FILM_BUDGET = { av1: 2.2 * 1024 * 1024, h264: 3.6 * 1024 * 1024 };

/** which film a screen gets; the still and the film must follow the same line */
export const HERO_WIDE = "(orientation: landscape)";
export const HERO_TALL = "(orientation: portrait)";

/** one text for both stills, since a <picture> has one alt: both films open on it */
export const HERO_ALT: Record<Locale, string> = {
  fr: "Miroir organique rétroéclairé, lumière chaude sur le mur",
  en: "Backlit organic mirror, warm light on the wall",
};

/** whether the film is in its bright stretch */
export const inSun = (film: HeroFilm, t: number) => t >= film.sun[0] && t < film.sun[1];

/** AV1 when the browser is sure it plays it, else H.264 */
export function filmSrc(film: HeroFilm, canPlay: (type: string) => string): string {
  return canPlay('video/mp4; codecs="av01.0.08M.10"') === "probably" ? film.av1 : film.h264;
}
