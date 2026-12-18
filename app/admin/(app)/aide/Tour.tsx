"use client";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/app/admin/Providers";
import { primaryLook, quietLook } from "@/components/admin/ui/looks";
import { cn } from "@/lib/admin/cn";
import { markSeen } from "@/lib/admin/prefsActions";
import { said } from "@/lib/admin/help/find";
import { type TourStep, tourFor } from "@/lib/admin/tour";
import type { Role } from "@/lib/auth/access";

type Box = { top: number; left: number; width: number; height: number };
const PAD = 6;

/** where a step points on this screen: the phone's bottom bar, the sidebar entry, its folded group, or another element */
function targetOf(s: TourStep): HTMLElement | null {
  const sels = [
    s.href && `[data-nav=bar] a[href="${s.href}"]`,
    s.nav && `[data-nav=side] [data-nav-key="${s.nav}"]`,
    s.group && `[data-section-toggle="${s.group}"]`,
    s.group && `[data-section-rail="${s.group}"]`,
    s.at,
  ].filter((x): x is string => !!x);
  for (const sel of sels) {
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && el.checkVisibility()) return el;
    }
  }
  return null;
}

/**
 * The day's tour (CON-310, step 3): the page dims and each stop lights up the real place in the menu,
 * with a short card beside it. Arrows or the buttons move on, Escape or "Passer" leaves; either way it
 * counts as seen. The keyboard stays in the card, and the focus goes back where it was.
 */
export default function Tour({ role, onClose }: { role: Role; onClose: () => void }) {
  const t = useT();
  const lang = t.lang;
  const steps = tourFor(role);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const phone = useMediaQuery("(max-width: 767px)", false);
  const card = useRef<HTMLDivElement>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const s = steps[i];
  const last = i === steps.length - 1;

  const measure = useCallback(() => {
    const el = targetOf(s);
    if (!el) { setBox(null); return; }
    const r = el.getBoundingClientRect();
    setBox({ top: r.top - PAD, left: r.left - PAD, width: r.width + 2 * PAD, height: r.height + 2 * PAD });
  }, [s]);

  // the person comes back to where they were; the page under the tour keeps its scroll
  // a modal <dialog>: the browser's top layer, above any panel still closing, the page behind inert
  useLayoutEffect(() => {
    back.current = document.activeElement as HTMLElement | null;
    const d = dlg.current;
    if (d && !d.open) d.showModal();
    return () => { d?.close(); back.current?.focus?.({ preventScroll: true }); };
  }, []);
  useLayoutEffect(() => {
    targetOf(s)?.scrollIntoView({ block: "nearest" });
    // measured on the next frame, once the scroll above has moved the place into view
    const raf = requestAnimationFrame(measure);
    card.current?.querySelector<HTMLElement>("[data-tour-next]")?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(raf);
  }, [s, measure]);
  useEffect(() => {
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    window.addEventListener("resize", on);
    window.addEventListener("scroll", on, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", on); window.removeEventListener("scroll", on, true); };
  }, [measure]);

  const close = useCallback(() => { void markSeen("tour:journee").catch(() => {}); onClose(); }, [onClose]);
  const go = useCallback((by: 1 | -1) => {
    if (by === 1 && last) close();
    else setI((x) => Math.min(steps.length - 1, Math.max(0, x + by)));
  }, [last, close, steps.length]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    else if (e.key === "Tab") {
      // the keyboard stays in the card while the tour is open
      const f = [...(card.current?.querySelectorAll<HTMLElement>("button") ?? [])];
      if (!f.length) return;
      const at = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && at <= 0) { e.preventDefault(); f.at(-1)!.focus(); }
      else if (!e.shiftKey && at === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  };

  // the card: beside the lit place on a desk, else under or over it; on a phone, across the bottom, over the bar
  const W = 340;
  let style: React.CSSProperties;
  if (phone) {
    const above = box && box.top > window.innerHeight / 2;
    style = above ? { left: 12, right: 12, bottom: window.innerHeight - box.top + 12 } : { left: 12, right: 12, bottom: 16 };
  } else if (!box) {
    style = { left: "50%", top: "50%", width: W, transform: "translate(-50%, -50%)" };
  } else if (box.left + box.width + 16 + W < window.innerWidth) {
    style = { left: box.left + box.width + 16, top: Math.max(16, Math.min(box.top, window.innerHeight - 260)), width: W };
  } else {
    const below = box.top + box.height + 16;
    style = below + 220 < window.innerHeight
      ? { top: below, left: Math.max(16, Math.min(box.left + box.width - W, window.innerWidth - W - 16)), width: W }
      : { bottom: window.innerHeight - box.top + 16, left: Math.max(16, Math.min(box.left + box.width - W, window.innerWidth - W - 16)), width: W };
  }

  return (
    <dialog
      ref={dlg} aria-labelledby="tour-title" aria-describedby="tour-body"
      // Escape: the dialog's own cancel, which counts as leaving the tour
      onCancel={(e) => { e.preventDefault(); close(); }} onKeyDown={onKey}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-transparent"
      data-tour={s.id}
    >
      {/* the dimmed page; a click on it changes nothing, so a stray tap never loses the place */}
      {box ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-[var(--radius-element)] shadow-[0_0_0_9999px_var(--color-overlay)] ring-2 ring-[var(--color-accent)] transition-all duration-300 motion-reduce:transition-none"
          style={box}
          data-tour-spot
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-[var(--color-overlay)]" />
      )}
      <div
        ref={card}
        className="fixed flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background-popover)] p-4 shadow-[var(--shadow-high)]"
        style={style} data-tour-card
      >
        <p className="text-xs font-medium tabular-nums text-[var(--color-text-secondary)]" data-tour-count>{t("{n} sur {total}", { n: i + 1, total: steps.length })}</p>
        <h2 id="tour-title" className="text-base font-semibold">{s.title[lang]}</h2>
        <p id="tour-body" className="text-sm leading-relaxed">{said(s.body[lang], lang)}</p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {!last && <button type="button" className={cn(quietLook, "me-auto border-transparent")} onClick={close} data-tour-skip>{t("Passer")}</button>}
          {i > 0 && <button type="button" className={quietLook} onClick={() => go(-1)} data-tour-prev>{t("Précédent")}</button>}
          <button type="button" className={cn(primaryLook, last && "ms-auto")} onClick={() => go(1)} data-tour-next>{last ? t("Terminer") : t("Suivant")}</button>
        </div>
      </div>
    </dialog>
  );
}
