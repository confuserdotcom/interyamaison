/**
 * A photo shows once it has loaded, with a short fade over its average colour, instead of painting
 * in strips (CON-365). `html.js` hides a `.pic img` until it carries `data-in` (app/galerie.css), so
 * every way a photo can become ready must end in `data-in`, or the visitor sees only its colour box.
 *
 * It runs as an inline script in the head, before the body is parsed, so no load event is missed:
 * - a load or error event, caught on document (an image's load event never reaches window);
 * - an image inserted already loaded: React can build an image off the page, and a cached photo
 *   can load before it is inserted, so it is marked on insertion;
 * - an image inserted still loading also gets its own listeners: an event on an image that is off
 *   the page at that moment never reaches document;
 * - a sweep on the window's load and at the end of each scroll marks any image whose picture is
 *   there (`complete`, `naturalWidth > 0`) but whose event never came. Chrome can fill a lazy image
 *   from a copy another element fetched and hold its load event back (CON-403: one such photo
 *   stayed hidden on /fr at 390 in CI). The sweep is a cheap tag lookup, never a timer.
 */
export function picIn(d: Document, w: Window) {
  const m = (t: Element) => { if (!t.hasAttribute("data-in")) t.setAttribute("data-in", ""); };
  const f = (e: Event) => { const t = e.target as Element | null; if (t && t.tagName === "IMG") m(t); };
  const sweep = () => {
    const l = d.getElementsByTagName("img");
    for (let i = 0; i < l.length; i++) if (l[i].complete && l[i].naturalWidth > 0) m(l[i]);
  };
  d.documentElement.classList.add("js");
  d.addEventListener("load", f, true);
  d.addEventListener("error", f, true);
  new MutationObserver((r) => {
    for (let i = 0; i < r.length; i++) {
      const n = r[i].addedNodes;
      for (let k = 0; k < n.length; k++) {
        const e = n[k] as Element;
        if (e.nodeType !== 1) continue;
        const l = e.tagName === "IMG" ? [e as HTMLImageElement] : e.getElementsByTagName("img");
        for (let j = 0; j < l.length; j++) {
          const t = l[j];
          if (t.complete) m(t);
          else { t.addEventListener("load", f, { once: true }); t.addEventListener("error", f, { once: true }); }
        }
      }
    }
  }).observe(d.documentElement, { childList: true, subtree: true });
  w.addEventListener("load", sweep);
  // the page's own scroll ends on document (Chrome, Firefox); where scrollend is missing, the rest still holds
  d.addEventListener("scrollend", sweep, { passive: true });
}

export const PIC_IN = `(${picIn.toString()})(document,window)`;
