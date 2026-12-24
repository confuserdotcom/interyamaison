import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/** the page gutter in px, as laid out (`.wrap` padding), else the token's clamp(16px, 4vw, 56px) */
const gutter = () => {
  const wrap = document.querySelector(".wrap");
  const pad = wrap ? parseFloat(getComputedStyle(wrap).paddingLeft) : NaN;
  return Number.isFinite(pad) ? pad : Math.min(56, Math.max(16, innerWidth * 0.04));
};

/**
 * The pinned scroll scene on the home page. It does nothing when its markup is absent.
 * gsap pins the inner `.scene-pin` when present (so its pin-spacer lives inside the
 * section React owns), else the section itself.
 *
 * families: <section data-scene="families"><div class="scene-pin"> … <div class="families-track"> (a wide flex row) </div></div></section>
 *   The pin holds and the track slides left until its last item meets the right gutter.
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
  });
  return () => { unfocus?.(); ctx.revert(); };
}
