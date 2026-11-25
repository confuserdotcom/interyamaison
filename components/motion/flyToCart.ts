const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** a copy of the product image arcs into the header cart icon, then the count bumps */
export async function flyToCart(img: HTMLImageElement): Promise<void> {
  const target = document.querySelector<HTMLElement>("[data-cart-icon]");
  if (reduced() || !target || typeof img.animate !== "function") return;
  // a header hidden on scroll sits above the viewport: bring it back, let it settle, then measure
  const header = target.closest<HTMLElement>("header");
  if (header?.hasAttribute("data-hidden")) {
    header.removeAttribute("data-hidden");
    await new Promise<void>((done) => {
      const end = () => { header.removeEventListener("transitionend", end); done(); };
      header.addEventListener("transitionend", end);
      setTimeout(end, 450);
    });
  }
  const a = img.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const inView = (r: DOMRect) => r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  if (!inView(b)) return;
  if (!inView(a)) return bump();
  const ghost = document.createElement("img");
  ghost.src = img.currentSrc || img.src;
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`,
    objectFit: "cover", zIndex: "9999", pointerEvents: "none", transformOrigin: "0 0", margin: "0",
  });
  document.body.appendChild(ghost);
  const dx = b.left + b.width / 2 - (a.left + (a.width * 0.1) / 2);
  const dy = b.top + b.height / 2 - (a.top + (a.height * 0.1) / 2);
  try {
    await ghost.animate(
      [
        { transform: "translate(0,0) scale(1)", offset: 0 },
        { transform: `translate(${dx * 0.6}px, ${dy * 0.6 - 80}px) scale(0.45)`, offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.1)`, offset: 1 },
      ],
      { duration: 700, easing: "cubic-bezier(.2,.7,.1,1)", fill: "forwards" },
    ).finished;
  } catch {
    /* cancelled: still clean up */
  }
  ghost.remove();
  bump();
}

function bump() {
  document.querySelector<HTMLElement>(".cart-n")?.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.45)" }, { transform: "scale(1)" }],
    { duration: 200, easing: "ease-out" },
  );
}
