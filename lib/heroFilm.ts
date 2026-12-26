import type { Locale } from "@/lib/site";

/**
 * The home hero's films (CON-412): a mirror being made, looping with no jump. 3D renders the owner approved
 * on 2026-12-22, made in Blender; the files are cut from those masters, see docs/runbooks/assets.md.
 * Files in public/hero, Vercel's static files, never Supabase storage (CON-259).
 * The owner picks one of them in the admin, Réglages, "Page d'accueil" (CON-424, ADR 0037).
 *
 * The poster is the film's first frame: it is the page's main picture, and the film starts from it.
 * Two encodes of the same film: AV1 is lighter and cleaner, H.264 plays where AV1 does not (most Safari).
 * `sun`: the seconds, from and to, when the picture is so bright that pale words would vanish:
 * the hero deepens its shade for that stretch only, so the rest of the film keeps its light.
 */
export type HeroFilm = { poster: string; w: number; h: number; av1: string; h264: string; phone?: { av1: string; h264: string }; sun: [number, number] };

// upright screens get their own render: the wide film cropped to a phone would show a quarter of each scene
const V5_TALL: HeroFilm = { poster: "/hero/film-9x16.webp", w: 1080, h: 1920, av1: "/hero/film-9x16-av1.mp4", h264: "/hero/film-9x16-h264.mp4", sun: [1.9, 4] };

/** a wide and an upright cut; `ownTall` is false while the upright one is borrowed from another film */
export type HeroFilmPair = { wide: HeroFilm; tall: HeroFilm; ownTall: boolean };

/** every film prepared for the hero, newest first. The keys are stored in the database: never rename one. */
export const HERO_FILMS = {
  v7: {
    wide: { poster: "/hero/film-v7-16x9.webp", w: 1920, h: 1080, av1: "/hero/film-v7-16x9-av1.mp4", h264: "/hero/film-v7-16x9-h264.mp4", sun: [2.5, 12.2] },
    tall: { poster: "/hero/film-v7-9x16.webp", w: 1080, h: 1920, av1: "/hero/film-v7-9x16-av1.mp4", h264: "/hero/film-v7-9x16-h264.mp4", phone: { av1: "/hero/film-v7-9x16-mobile-av1.mp4", h264: "/hero/film-v7-9x16-mobile-h264.mp4" }, sun: [1.5, 16] },
    ownTall: true,
  },
  v5: {
    wide: { poster: "/hero/film-16x9.webp", w: 1920, h: 1080, av1: "/hero/film-16x9-av1.mp4", h264: "/hero/film-16x9-h264.mp4", sun: [1.9, 4] },
    tall: V5_TALL,
    ownTall: true,
  },
} satisfies Record<string, HeroFilmPair>;

export type HeroFilmId = keyof typeof HERO_FILMS;

/** what the site plays until the owner picks, and whenever the choice cannot be read */
export const DEFAULT_HERO_FILM: HeroFilmId = "v7";

export const isHeroFilm = (id: unknown): id is HeroFilmId => typeof id === "string" && Object.hasOwn(HERO_FILMS, id);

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
export function filmSrc(film: Pick<HeroFilm, "av1" | "h264">, canPlay: (type: string) => string): string {
  return canPlay('video/mp4; codecs="av01.0.08M.10"') === "probably" ? film.av1 : film.h264;
}
