import gsap from "gsap";

/**
 * Pinned scroll scenes on the home page. Both no-op when their markup is absent.
 *
 * families: <section data-scene="families"> … <div class="families-track"> (a wide flex row) </div></section>
 *   The section pins and the track slides left until its last item meets the right gutter.
 * wall: <section data-scene="wall"> with
 *   [data-step="1"]  the piece: fades in and grows 0.96 → 1
 *   [data-step="2"]  an <svg> of dimension lines: every path/line/polyline draws in
 *   [data-step="3"]  holds .wall-dim (opacity 0 → 0.55) and .piece-glow (0 → 1); they may sit anywhere in the section
 */
export function scenes(): () => void {
  const ctx = gsap.context(() => {
    const families = document.querySelector<HTMLElement>('[data-scene="families"]');
    const track = families?.querySelector<HTMLElement>(".families-track");
    if (families && track) {
      const gutter = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--gutter")) || 0;
      const dist = () => Math.max(0, track.scrollWidth - innerWidth + gutter());
      gsap.to(track, {
        x: () => -dist(),
        ease: "none",
        scrollTrigger: {
          trigger: families, start: "top top", end: () => `+=${dist()}`,
          pin: true, scrub: 0.6, invalidateOnRefresh: true,
        },
      });
    }

    const wall = document.querySelector<HTMLElement>('[data-scene="wall"]');
    if (wall) {
      const piece = wall.querySelector('[data-step="1"]');
      const lines = Array.from(wall.querySelectorAll<SVGGeometryElement>('[data-step="2"] :is(path, line, polyline)'));
      const dim = wall.querySelector(".wall-dim");
      const glow = wall.querySelector(".piece-glow");
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: wall, start: "top top", end: "+=200%", pin: true, scrub: true },
      });
      if (piece) tl.fromTo(piece, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 1 });
      if (lines.length) {
        for (const l of lines) {
          const len = typeof l.getTotalLength === "function" ? l.getTotalLength() : 0;
          gsap.set(l, { strokeDasharray: len, strokeDashoffset: len });
        }
        tl.to(lines, { strokeDashoffset: 0, duration: 1, stagger: 0.1 });
      }
      if (dim) tl.fromTo(dim, { opacity: 0 }, { opacity: 0.55, duration: 1 }, "step3");
      if (glow) tl.fromTo(glow, { opacity: 0 }, { opacity: 1, duration: 1 }, "step3");
    }
  });
  return () => ctx.revert();
}
