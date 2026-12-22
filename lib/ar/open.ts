// How a product page opens a mirror in augmented reality (CON-386, ADR 0036): which phone can,
// and the address that asks it to. Pure, so it is tested without a phone.

/**
 * The button ships off (CON-386): no phone in hand has yet confirmed the mirror's size and
 * orientation on a wall. NEXT_PUBLIC_AR_WALL=on in Vercel, then a redeploy, turns it on, once the
 * check in ADR 0036 has passed on a Galaxy A and an iPhone. The /ar/ files answer either way.
 */
export const arWallOn = (flag: string | undefined) => flag === "on";

/** bump when lib/mirrorParts.ts or the writers change what a file holds: the files are cached for a year */
export const AR_VERSION = "1";

/** Android's Scene Viewer, an iPhone's AR Quick Look, or nothing (a computer, a headset, an old phone) */
export type ArWay = "scene-viewer" | "quick-look" | null;

/**
 * `quickLook` is what the browser says of `<a rel="ar">` (relList.supports("ar")): true on
 * iPhone and iPad Safari and the browsers built on it, which open a USDZ in Quick Look. Android
 * opens Scene Viewer from an intent link; a phone without Google's AR services lands back on the
 * page (the intent's fallback), so the link is offered on every Android phone.
 */
export function arWay(userAgent: string, quickLook: boolean): ArWay {
  if (quickLook) return "quick-look";
  // a headset's browser says Android too, and has no Scene Viewer
  if (/Android/i.test(userAgent) && !/OculusBrowser|Quest|Pico|Wolvic/i.test(userAgent)) return "scene-viewer";
  return null;
}

/** where the mirror's file is made, from the studio's link for the chosen size and finish */
export const arFile = (studio: string, kind: "glb" | "usdz") => `/ar/mirror.${kind}?${studio}&v=${AR_VERSION}`;

/**
 * Scene Viewer's intent (developers.google.com/ar/develop/scene-viewer): AR first, on a wall
 * (or the floor), at its real size, which the client cannot pinch away. Without Google's AR
 * services the phone opens `fallback` instead.
 */
export function sceneViewerIntent(o: { file: string; title: string; fallback: string; wall: boolean }): string {
  const q = [
    ["file", o.file],
    ["mode", "ar_preferred"],
    ["resizable", "false"],
    ["title", o.title],
    ...(o.wall ? [["enable_vertical_placement", "true"]] : []),
  ].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  return `intent://arvr.google.com/scene-viewer/1.2?${q}#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(o.fallback)};end;`;
}

/** Quick Look's link: the client cannot scale the mirror, so it stays at its real size */
export const quickLookHref = (file: string) => `${file}#allowsContentScaling=0`;

/** the page's own address, marked so it can say AR did not open, when Scene Viewer sends the phone back */
export const NO_AR = "ar-indisponible";
export const fallbackOf = (href: string) => `${href.split("#")[0]}#${NO_AR}`;
