"use client";
import { type MouseEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { DOOR, DOOR_KIND, type Door } from "@/lib/door";
import type { Locale } from "@/lib/site";

const T = {
  fr: { enter: "Entrer dans la pièce", leave: "Fermer", title: "Le studio 3D", wait: "La pièce arrive…" },
  en: { enter: "Step into the room", leave: "Close", title: "The 3D studio", wait: "The room is on its way…" },
};
/** the room behind the door: the riad living room, a lit round mirror on its wall. The still picture is a capture of it. */
const ROOM = "r=living&st=riad&s=round&w=100&h=100&l=back";
const GROW = { duration: 950, easing: "cubic-bezier(0.22, 1, 0.36, 1)" } as const;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** a slow or counted line keeps the picture; the studio then loads on the tap */
const thrifty = () => {
  const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (!!c.saveData || /(^|-)2g|3g/.test(c.effectiveType ?? ""));
};
/** everything on the page but this element, out of reach; and back */
function shelve(el: HTMLElement) {
  for (let n = el; n.parentElement && n !== document.body; n = n.parentElement)
    for (const s of n.parentElement.children) if (s !== n && s instanceof HTMLElement && !s.inert && !/^(SCRIPT|STYLE|LINK)$/.test(s.tagName)) { s.inert = true; s.setAttribute("data-door-inert", ""); }
}
function unshelve() {
  document.querySelectorAll<HTMLElement>("[data-door-inert]").forEach((e) => { e.inert = false; e.removeAttribute("data-door-inert"); });
}
type Studio = Window & { __studioDrawn?: { last: number; set: boolean } };

/**
 * The home page's window onto the 3D studio (CON-454). It opens on a picture. Once the section is near, the
 * real studio loads behind it in a frame (lib/door.ts) and takes its place, turning slowly. A tap grows that
 * same frame to the whole screen while the camera swings home: nothing reloads, the visitor is in the room.
 * The frame never moves in the page (that would reload it): shown in the top layer, it covers everything.
 * Without scripts, or with a modified click, the links open the studio's own page.
 */
export function StudioDoor({ lang, types, nav, picture }: { lang: Locale; types: [string, string][]; nav: string; picture: ReactNode }) {
  const t = T[lang];
  const href = (kind: string) => `/${lang}/configurateur?type=${kind}`;
  const room = `${href("mirror")}&${ROOM}`;
  const holder = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null), leaveBtn = useRef<HTMLButtonElement>(null);
  const kind = useRef("mirror"), from = useRef<HTMLElement | null>(null), busy = useRef(false);
  const [src, setSrc] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [seen, setSeen] = useState(false);
  const [stage, setStage] = useState<"shut" | "opening" | "open">("shut");
  const door: Door = stage !== "shut" ? stage : seen ? "shut" : "away";

  // shut, the frame is as large as the screen and drawn smaller, so growing it changes no size inside
  const fit = useCallback(() => {
    const h = holder.current, i = inner.current;
    if (!h || !i) return "none";
    const w = document.documentElement.clientWidth, tall = window.innerHeight, r = h.getBoundingClientRect();
    const s = Math.max(r.width / w, r.height / tall);
    i.style.width = `${w}px`;
    i.style.height = `${tall}px`;
    return `translate(${(r.width - w * s) / 2}px, ${(r.height - tall * s) / 2}px) scale(${s})`;
  }, []);
  useLayoutEffect(() => {
    if (stage !== "shut") return;
    const lay = () => { if (inner.current) inner.current.style.transform = fit(); };
    lay();
    const ro = new ResizeObserver(lay);
    ro.observe(holder.current!);
    return () => ro.disconnect();
  }, [stage, fit]);

  // near the section: the studio loads. On screen: it moves
  useEffect(() => {
    const el = holder.current!;
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); if (!thrifty()) setSrc((s) => s ?? room); } }, { rootMargin: matchMedia("(max-width: 900px)").matches ? "0px" : "50% 0px" });
    const on = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.2 });
    near.observe(el); on.observe(el);
    return () => { near.disconnect(); on.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the studio inside learns the state of the door
  useEffect(() => {
    try { const root = frame.current?.contentDocument?.documentElement; if (root && frame.current?.contentWindow?.location.pathname.includes("/configurateur")) root.dataset.door = door; } catch { /* the frame has left the site */ }
  }, [door, ready, src]);
  // it takes the picture's place once its room is drawn; a room slow to furnish shows after a while as it is
  useEffect(() => {
    if (!src || ready) return;
    const since = performance.now();
    let set = 0;
    const id = setInterval(() => {
      try {
        const w = frame.current?.contentWindow as Studio | null | undefined, d = w?.__studioDrawn;
        // the furniture fades in over the plain shapes it replaces: shown once that is done
        if (d?.set) set ||= performance.now();
        if (!(d?.last && ((set && performance.now() - set > 900) || performance.now() - since > 12000)) && !w?.document.querySelector(".studio-flat")) return;
        w!.dispatchEvent(new (w as unknown as typeof globalThis).CustomEvent(DOOR_KIND, { detail: kind.current }));
        setReady(true);
      } catch { /* not there yet */ }
    }, 250);
    return () => clearInterval(id);
  }, [src, ready]);

  const shut = useCallback(async () => {
    if (busy.current || !world.current?.dataset.top) return;
    busy.current = true;
    const w = world.current, i = inner.current!, r = holder.current!.getBoundingClientRect();
    flushSync(() => setStage("opening"));
    if (!still()) {
      const to = fit();
      i.style.transform = "none";
      const box = { width: document.documentElement.clientWidth, height: window.innerHeight };
      await Promise.all([
        w.animate([{ clipPath: "inset(0)" }, { clipPath: `inset(${r.top}px ${box.width - r.right}px ${box.height - r.bottom}px ${r.left}px)` }], { ...GROW, duration: 600 }).finished,
        i.animate([{ transform: "none" }, { transform: `translate(${r.left}px, ${r.top}px) ${to}` }], { ...GROW, duration: 600 }).finished,
      ]).catch(() => {});
    }
    if (w.hasAttribute("popover")) { w.hidePopover?.(); w.removeAttribute("popover"); }
    delete w.dataset.top;
    document.documentElement.removeAttribute("data-immersed");
    unshelve();
    flushSync(() => setStage("shut"));
    from.current?.focus({ preventScroll: true });
    busy.current = false;
  }, [fit]);

  // the browser's back button closes it, like leaving a page
  useEffect(() => {
    if (stage !== "open") return;
    const back = () => { void shut(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") history.back(); };
    addEventListener("popstate", back);
    addEventListener("keydown", key);
    return () => { removeEventListener("popstate", back); removeEventListener("keydown", key); };
  }, [stage, shut]);

  const enter = async (e: MouseEvent<HTMLAnchorElement>, k: string) => {
    const w = world.current, i = inner.current, h = holder.current;
    if (!w || !i || !h || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || busy.current) return;
    e.preventDefault();
    busy.current = true;
    from.current = e.currentTarget;
    kind.current = k;
    if (ready) {
      const win = frame.current?.contentWindow;
      win?.dispatchEvent(new (win as unknown as typeof globalThis).CustomEvent(DOOR_KIND, { detail: k }));
    }
    // most of it out of sight: bring it in first, so the visitor sees where they go in
    let r = h.getBoundingClientRect();
    if (r.top > window.innerHeight * 0.55 || r.bottom < window.innerHeight * 0.35) { h.scrollIntoView({ block: "center", behavior: "instant" }); r = h.getBoundingClientRect(); }
    const start = fit();
    document.documentElement.setAttribute("data-immersed", "");
    // everything else on the page is behind it: out of reach of the keyboard
    shelve(w);
    w.dataset.top = "1";
    if ("showPopover" in w) { w.setAttribute("popover", "manual"); w.showPopover(); }
    flushSync(() => { setStage("opening"); setSrc((s) => s ?? (k === "mirror" ? room : href(k))); });
    i.style.transform = "none";
    if (!still()) {
      const box = { width: document.documentElement.clientWidth, height: window.innerHeight };
      await Promise.all([
        w.animate([{ clipPath: `inset(${r.top}px ${box.width - r.right}px ${box.height - r.bottom}px ${r.left}px)` }, { clipPath: "inset(0)" }], GROW).finished,
        i.animate([{ transform: `translate(${r.left}px, ${r.top}px) ${start}` }, { transform: "none" }], GROW).finished,
      ]).catch(() => {});
    }
    i.style.width = i.style.height = "";
    history.pushState(null, "", location.href);
    flushSync(() => setStage("open"));
    leaveBtn.current?.focus({ preventScroll: true });
    busy.current = false;
  };

  return (
    <>
      <nav className="wrap s3d-types" aria-label={nav}>
        {types.map(([k, name]) => <a key={k} className="s3d-type" href={href(k)} onClick={(e) => void enter(e, k)}>{name}</a>)}
      </nav>
      <div className="s3d-holder" ref={holder}>
        <div className="s3d-world" ref={world} data-stage={stage} data-ready={ready || undefined} role={stage === "shut" ? undefined : "dialog"} aria-modal={stage === "shut" ? undefined : true} aria-label={stage === "shut" ? undefined : t.title}>
          <div className="s3d-inner" ref={inner}>
            {src && <iframe ref={frame} className="s3d-frame" name={DOOR} src={src} title={t.title} data-door={door} tabIndex={stage === "open" ? 0 : -1} aria-hidden={stage === "shut" || undefined} />}
            <div className="s3d-still" aria-hidden="true">{picture}</div>
          </div>
          {stage === "shut"
            ? <a className="s3d-enter" href={room} onClick={(e) => void enter(e, kind.current)}><span>{t.enter}</span></a>
            : <button type="button" className="s3d-leave" ref={leaveBtn} onClick={() => { if (stage === "open") history.back(); }}><span aria-hidden="true">×</span>{t.leave}</button>}
          {stage !== "shut" && !ready && <p className="s3d-wait" role="status">{t.wait}</p>}
        </div>
      </div>
    </>
  );
}
