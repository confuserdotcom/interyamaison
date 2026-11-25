import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/** the page gutter in px, as laid out (`.wrap` padding), else the token's clamp(16px, 4vw, 56px) */
const gutter = () => {
  const wrap = document.querySelector(".wrap");
  const pad = wrap ? parseFloat(getComputedStyle(wrap).paddingLeft) : NaN;
  return Number.isFinite(pad) ? pad : Math.min(56, Math.max(16, innerWidth * 0.04));
};

/**
 * Pinned scroll scenes on the home page. Both no-op when their markup is absent.
 * gsap pins the inner `.scene-pin` when present (so its pin-spacer lives inside the
 * section React owns), else the section itself.
 *
 * families: <section data-scene="families"><div class="scene-pin"> … <div class="families-track"> (a wide flex row) </div></div></section>
 *   The pin holds and the track slides left until its last item meets the right gutter.
 * wall: <section data-scene="wall"><div class="scene-pin"> with
 *   [data-step="1"]  the piece: fades in and grows 0.96 → 1
 *   [data-step="2"]  an <svg> of dimension lines: every path/line/polyline draws in
 *   .wall-dim (opacity 0 → 0.55) and .piece-glow (0 → 1), together, last
 */
export function scenes(): () => void {
  let unfocus: (() => void) | undefined;
  const ctx = gsap.context(() => {
    const families = document.querySelector<HTMLElement>('[data-scene="families"]');
    const track = families?.querySelector<HTMLElement>(".families-track");
    if (families && track) {
      const pin = families.querySelector<HTMLElement>(".scene-pin") ?? families;
      const dist = () => Math.max(0, track.scrollWidth - innerWidth + gutter());
      const tween = gsap.to(track, {
        x: () => -dist(),
        ease: "none",
        scrollTrigger: {
          trigger: pin, start: "top top", end: () => `+=${dist()}`,
          pin, scrub: 0.6, invalidateOnRefresh: true,
        },
      });
      // keyboard focus on a tile that the track has slid off screen: scroll to the progress that shows it
      const onFocus = (e: FocusEvent) => {
        const st = tween.scrollTrigger as ScrollTrigger | undefined;
        const tile = (e.target as HTMLElement).closest<HTMLElement>(".families-track > li");
        if (!st || !tile) return;
        const g = gutter();
        const x = Number(gsap.getProperty(track, "x")) || 0;
        const left = tile.getBoundingClientRect().left - x; // where the tile sits with the track at rest
        let want = x;
        if (left + x + tile.offsetWidth > innerWidth - g) want = innerWidth - g - left - tile.offsetWidth;
        if (left + want < g) want = g - left;
        if (want === x || dist() === 0) return;
        const p = Math.min(1, Math.max(0, -want / dist()));
        window.scrollTo({ top: st.start + p * (st.end - st.start), behavior: "instant" });
      };
      track.addEventListener("focusin", onFocus);
      unfocus = () => track.removeEventListener("focusin", onFocus);
    }

    const wall = document.querySelector<HTMLElement>('[data-scene="wall"]');
    if (wall) {
      const pin = wall.querySelector<HTMLElement>(".scene-pin") ?? wall;
      const piece = wall.querySelector('[data-step="1"]');
      const lines = Array.from(wall.querySelectorAll<SVGGeometryElement>('[data-step="2"] :is(path, line, polyline)'));
      const dim = wall.querySelector(".wall-dim");
      const glow = wall.querySelector(".piece-glow");
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: pin, start: "top top", end: "+=200%", pin, scrub: true },
      });
      if (piece) tl.fromTo(piece, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 1 });
      if (lines.length) {
        for (const l of lines) {
          let len = 0;
          try { len = l.getTotalLength(); } catch { /* not rendered: no dash */ }
          gsap.set(l, { strokeDasharray: len, strokeDashoffset: len });
        }
        tl.to(lines, { strokeDashoffset: 0, duration: 1, stagger: 0.1 });
      }
      tl.addLabel("step3");
      if (dim) tl.fromTo(dim, { opacity: 0 }, { opacity: 0.55, duration: 1 }, "step3");
      if (glow) tl.fromTo(glow, { opacity: 0 }, { opacity: 1, duration: 1 }, "step3");
    }
  });
  return () => { unfocus?.(); ctx.revert(); };
}
