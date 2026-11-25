import gsap from "gsap";

/**
 * [data-parallax="0.15"]: the element drifts against the scroll by that fraction of its own
 * height while it crosses the screen. Desktop layer only (pictures, never text); the frame that
 * holds it must clip (overflow: hidden), so the picture is scaled up a little to keep its edges covered.
 */
export function parallax(): () => void {
  const ctx = gsap.context(() => {
    document.querySelectorAll<HTMLElement>("[data-parallax]").forEach((el) => {
      const k = Math.min(0.4, Math.max(0, Number(el.dataset.parallax) || 0.15));
      gsap.fromTo(el, { yPercent: -k * 50, scale: 1 + k }, {
        yPercent: k * 50, scale: 1 + k, ease: "none",
        scrollTrigger: { trigger: el.parentElement ?? el, start: "top bottom", end: "bottom top", scrub: true },
      });
    });
  });
  return () => ctx.revert();
}
