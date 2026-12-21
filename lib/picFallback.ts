/**
 * CON-395: when the image optimizer refuses (Vercel Hobby answers 402 once the month's
 * transformations are used up, for any size not cached yet), a photo would show as a broken
 * icon with its alt text. Instead the browser asks once for the original file, which needs no
 * optimizer: heavier, but a photo.
 *
 * It runs as an inline script in the head, like PIC_IN in app/[lang]/layout.tsx, so it also
 * catches photos that fail before React has loaded. `data-orig` marks a photo already switched:
 * if the original fails too, it stays broken, it never loops.
 */

/** the original file behind an optimizer URL (/_next/image?url=…), or null when it isn't one */
export function originalOf(current: string, page: string): string | null {
  let u: URL;
  try { u = new URL(current, page); } catch { return null; }
  if (u.pathname !== "/_next/image") return null;
  const raw = u.searchParams.get("url");
  if (!raw) return null;
  // only the site's own files or https photos (Supabase); never a javascript: or data: URL
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return /^https:\/\//.test(raw) ? raw : null;
}

export const PIC_FALLBACK = `(function(){var o=${originalOf.toString()};document.addEventListener('error',function(e){var t=e.target;if(!t||t.tagName!=='IMG'||t.hasAttribute('data-orig'))return;var s=o(t.currentSrc||t.src,location.href);if(!s)return;t.setAttribute('data-orig','');t.removeAttribute('srcset');t.removeAttribute('sizes');t.src=s},true)})()`;
