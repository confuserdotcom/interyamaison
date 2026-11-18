/**
 * Names of the moments worth counting (issue #31). They go to Vercel Web
 * Analytics as custom events: no cookie, no personal data, only the page the
 * click happened on.
 */
export type TrackEvent =
  | { name: "whatsapp_click"; props: { from: string } }
  | { name: "call_click"; props: { from: string } }
  | { name: "email_click"; props: { from: string } }
  | { name: "configurator_open"; props: { from: string } }
  | { name: "idea_open_3d"; props: { from: string } }
  | { name: "request_sent"; props: { topic: string } };

/**
 * Which event, if any, a click on this link means. `from` is the path of the
 * page the visitor clicked on, without the language prefix.
 */
export function eventForLink(href: string, origin: string, pathname: string): TrackEvent | null {
  const from = pathname.replace(/^\/(fr|en)(?=\/|$)/, "") || "/";
  if (href.startsWith("tel:")) return { name: "call_click", props: { from } };
  if (href.startsWith("mailto:")) return { name: "email_click", props: { from } };
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.hostname === "wa.me" || url.hostname === "api.whatsapp.com") return { name: "whatsapp_click", props: { from } };
  if (url.origin !== origin || !/^\/(fr|en)\/configurateur\/?$/.test(url.pathname)) return null;
  // a link that carries a mirror (a room idea, the sketch configurator) opens that idea in 3D
  if (url.search.length > 1) return { name: "idea_open_3d", props: { from } };
  return { name: "configurator_open", props: { from } };
}
