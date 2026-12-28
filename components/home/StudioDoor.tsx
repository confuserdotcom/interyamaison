"use client";
import { type MouseEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play } from "lucide-react";
import { flushSync } from "react-dom";
import { useQuietVideo } from "@/components/shop/useQuietVideo";
import { DOOR, DOOR_KIND, type Door, FILM } from "@/lib/door";
import { filmSrc } from "@/lib/heroFilm";
import type { Locale } from "@/lib/site";

const T = {
  fr: { pause: "Mettre l’aperçu en pause", play: "Animer l’aperçu", enter: "Entrer dans la pièce", resume: "Reprendre mon projet", leave: "Fermer", title: "Le studio 3D", wait: "La pièce s’installe…" },
  en: { pause: "Pause preview", play: "Play preview", enter: "Step into the room", resume: "Resume my design", leave: "Close", title: "The 3D studio", wait: "Setting up the room…" },
};
/** the room behind the door: the riad living room, a lit round mirror on its wall. The film and its first pictures show it (scripts/studio/door-film.mjs). */
const ROOM = "r=living&st=riad&s=round&w=100&h=100&l=back";
const film = (cut: "wide" | "tall") => ({ av1: `/studio/drone-${cut}-av1.mp4`, h264: `/studio/drone-${cut}-h264.mp4` });
/** the film for this screen, in the format this browser plays best */
let chosen = "";
const myFilm = () => (chosen ||= filmSrc(film(innerWidth > innerHeight ? "wide" : "tall"), (x) => document.createElement("video").canPlayType(x)));
const never = () => () => {};
const RETURN = { duration: 580, easing: "cubic-bezier(0.32, 0, 0.14, 1)", fill: "both" } as const;
const GROW = { duration: 950, easing: "cubic-bezier(0.22, 1, 0.36, 1)" } as const;
/** the film fading off the live view, in ms: the same in studio3d.css */
const FADE = 450;

const motionQuery = "(prefers-reduced-motion: reduce)";
const still = () => matchMedia(motionQuery).matches;
function onMotionChange(update: () => void) {
  const query = matchMedia(motionQuery);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
 * The home page's way into the 3D studio (CON-454). On the page a film of the room plays: the live 3D there cost
 * a quarter of a second of frozen scroll on a fast laptop and a whole second on a phone, so none of it runs while
 * the visitor scrolls. A tap grows the film to the whole screen; the studio's own page, in a frame under it
 * (lib/door.ts), takes over standing exactly where the film is, and the camera comes in.
 * The studio starts when the pointer rests on a button here, or else once the film has the whole screen.
 * The frame never moves in the page (that would reload it): shown in the top layer, it covers everything.
 * Without scripts, or with a modified click, the links open the studio's own page.
 */
export function StudioDoor({ lang, types, nav, picture }: { lang: Locale; types: [string, string, ReactNode][]; nav: string; picture: ReactNode }) {
  const t = T[lang];
  const href = (kind: string) => `/${lang}/configurateur?type=${kind}`;
  const room = `${href("mirror")}&${ROOM}`;
  const holder = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null), video = useRef<HTMLVideoElement>(null), leaveBtn = useRef<HTMLButtonElement>(null);
  const kind = useRef("mirror"), from = useRef<HTMLElement | null>(null), busy = useRef(false), dwell = useRef(0);
  const [src, setSrc] = useState<string | null>(null);
  // the studio has drawn its room; live: it has taken the film's place
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState(false);
  const [stage, setStage] = useState<"shut" | "opening" | "open" | "closing">("shut");
  const parked = useRef(false);
  const [resumeUrl, setResumeUrl] = useState<string>();
  const cut = useSyncExternalStore(never, myFilm, () => "");
  const reduced = useSyncExternalStore(onMotionChange, still, () => true);
  const travel = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  useQuietVideo(video, cut, !cut || live || reduced || paused, true);

  // The compositor moves the existing room, leaving the WebGL canvas on
  // demand. Preserve the point in the movement when out of view or paused.
  useEffect(() => {
    const layer = travel.current;
    if (!layer || !live || reduced || paused || stage !== "shut") return;
    let seen = false;
    const sync = () => layer.toggleAttribute("data-moving", seen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      sync();
    });
    observer.observe(holder.current!);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      layer.removeAttribute("data-moving");
    };
  }, [live, paused, reduced, stage]);

  // shut, the world is as large as the screen and drawn smaller, so growing it changes no size inside
  const fit = useCallback(() => {
    const h = holder.current, i = inner.current;
    if (!h || !i) return "none";
    const w = document.documentElement.clientWidth, tall = window.innerHeight, r = h.getBoundingClientRect();
    // The editor stays mounted. Only its actual view (without the side
    // panel or phone sheet) fills the card. Never read pixels back from WebGL.
    const view = parked.current ? frame.current?.contentDocument?.querySelector(".studio-view")?.getBoundingClientRect() : null;
    const width = view?.width || w, height = view?.height || tall;
    const s = Math.max(r.width / width, r.height / height);
    i.style.width = `${w}px`;
    i.style.height = `${tall}px`;
    return `translate(${(r.width - width * s) / 2}px, ${(r.height - height * s) / 2}px) scale(${s})`;
  }, []);
  useLayoutEffect(() => {
    if (stage !== "shut") return;
    const lay = () => { if (inner.current) inner.current.style.transform = fit(); };
    lay();
    const ro = new ResizeObserver(lay);
    ro.observe(holder.current!);
    const view = frame.current?.contentDocument?.querySelector(".studio-view");
    if (view && parked.current) ro.observe(view);
    return () => ro.disconnect();
  }, [stage, fit]);

  const tell = useCallback((door: Door, at = 0) => {
    try {
      const root = frame.current?.contentDocument?.documentElement;
      if (frame.current) frame.current.dataset.door = door;
      if (root) { root.setAttribute("data-at", String(at)); root.setAttribute("data-door", door); }
    } catch { /* the frame has left the site */ }
  }, []);

  // the studio is there once its room is drawn; one slow to furnish shows after a while as it is
  useEffect(() => {
    if (!src || ready) return;
    const since = performance.now();
    let set = 0;
    const id = setInterval(() => {
      try {
        const w = frame.current?.contentWindow as Studio | null | undefined, d = w?.__studioDrawn;
        // no 3D on this device: the flat drawing shows instead. Every canvas also holds one, unseen, as its spare
        const flat = !!w && [...w.document.querySelectorAll(".studio-flat")].some((e) => !e.closest("canvas"));
        // the furniture fades in over the plain shapes it replaces: shown once that is done
        if (d?.set) set ||= performance.now();
        if (!(d?.last && ((set && performance.now() - set > 800) || performance.now() - since > 12000)) && !flat) return;
        if (!w) return;
        w.dispatchEvent(new (w as unknown as typeof globalThis).CustomEvent(DOOR_KIND, { detail: kind.current }));
        setReady(true);
      } catch { /* not there yet */ }
    }, 120);
    return () => clearInterval(id);
  }, [src, ready]);

  // in, and the room is drawn: the live view stands where the film is, the film fades off it, the camera comes in
  useEffect(() => {
    if (stage !== "open" || !ready || parked.current) return;
    let gone = false;
    void (async () => {
      const v = video.current, w = frame.current?.contentWindow as Studio | null | undefined;
      v?.pause();
      if (still()) {
        tell("open");
        setLive(true);
        return;
      }
      const drawn = w?.__studioDrawn?.last ?? 0;
      tell("posed", v?.currentTime ? v.currentTime / FILM.seconds : 0);
      for (let i = 0; i < 30 && !gone && (w?.__studioDrawn?.last ?? 0) <= drawn; i++) await sleep(20);
      await sleep(60);
      if (gone) return;
      setLive(true);
      if (!still()) await sleep(FADE);
      if (!gone) tell("open");
    })();
    return () => { gone = true; };
  }, [stage, ready, tell]);

  /** the pointer rests on a button: the studio starts, while nothing scrolls */
  const intend = (k: string) => {
    clearTimeout(dwell.current);
    dwell.current = window.setTimeout(() => { kind.current = k; setSrc((s) => s ?? room); }, 120);
  };
  const forget = () => clearTimeout(dwell.current);

  const shut = useCallback(async () => {
    if (busy.current || !world.current?.dataset.top) return;
    busy.current = true;
    const w = world.current, i = inner.current!, r = holder.current!.getBoundingClientRect();
    const resume = live && !!frame.current?.contentDocument?.querySelector(".studio-view");
    parked.current = resume;
    tell(resume ? "parked" : "shut");
    const address = resume ? frame.current?.contentWindow?.location.href : undefined;
    flushSync(() => {
      setStage("closing");
      setLive(resume);
      setResumeUrl(address);
    });
    const animations: Animation[] = [];
    if (!still()) {
      const to = fit();
      i.style.transform = "none";
      const box = { width: document.documentElement.clientWidth, height: window.innerHeight };
      animations.push(
        w.animate([{ clipPath: "inset(0)" }, { clipPath: `inset(${r.top}px ${box.width - r.right}px ${box.height - r.bottom}px ${r.left}px)` }], RETURN),
        i.animate([{ transform: "none" }, { transform: `translate(${r.left}px, ${r.top}px) ${to}` }], RETURN),
      );
      await Promise.allSettled(animations.map(a => a.finished));
    }
    if (w.hasAttribute("popover")) { w.hidePopover?.(); w.removeAttribute("popover"); }
    delete w.dataset.top;
    document.documentElement.removeAttribute("data-immersed");
    document.documentElement.style.removeProperty("--bar");
    unshelve();
    flushSync(() => setStage("shut"));
    animations.forEach(a => a.cancel());
    const trigger = from.current;
    (trigger?.isConnected ? trigger : w.querySelector<HTMLElement>(".s3d-enter"))?.focus({ preventScroll: true });
    busy.current = false;
  }, [fit, live, tell]);

  // the browser's back button closes it, like leaving a page
  useEffect(() => {
    if (stage !== "open") return;
    const back = () => { void shut(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") history.back(); };
    const doc = frame.current?.contentDocument;
    const inside = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !doc?.querySelector("dialog[open], .studio-menu")) history.back();
    };
    doc?.addEventListener("keydown", inside);
    addEventListener("popstate", back);
    addEventListener("keydown", key);
    return () => { doc?.removeEventListener("keydown", inside); removeEventListener("popstate", back); removeEventListener("keydown", key); };
  }, [stage, shut, ready]);

  const enter = async (e: MouseEvent<HTMLAnchorElement>, k?: string) => {
    const w = world.current, i = inner.current, h = holder.current;
    if (!w || !i || !h || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || busy.current) return;
    e.preventDefault();
    busy.current = true;
    clearTimeout(dwell.current);
    from.current = e.currentTarget;
    const next = k ?? "mirror";
    kind.current = next;
    if (ready && !parked.current) {
      const win = frame.current?.contentWindow;
      win?.dispatchEvent(new (win as unknown as typeof globalThis).CustomEvent(DOOR_KIND, { detail: next }));
    }
    // most of it out of sight: bring it in first, so the visitor sees where they go in
    let r = h.getBoundingClientRect();
    if (r.top > window.innerHeight * 0.55 || r.bottom < window.innerHeight * 0.35) { h.scrollIntoView({ block: "center", behavior: "instant" }); r = h.getBoundingClientRect(); }
    // the strip kept for a scrollbar (Windows, Linux) goes to the room; the page behind keeps its width meanwhile
    const root = document.documentElement;
    root.style.setProperty("--bar", `${window.innerWidth - root.clientWidth}px`);
    root.setAttribute("data-immersed", "");
    // Compose the current card motion into the first full-screen keyframe.
    const pan = travel.current && parked.current ? getComputedStyle(travel.current).transform : "none";
    const start = (pan === "none" ? "" : pan + " ") + fit();
    // everything else on the page is behind it: out of reach of the keyboard
    shelve(w);
    w.dataset.top = "1";
    if ("showPopover" in w) { w.setAttribute("popover", "manual"); w.showPopover(); }
    flushSync(() => setStage("opening"));
    i.style.transform = "none";
    if (!still()) {
      const box = { width: document.documentElement.clientWidth, height: window.innerHeight };
      const grow = parked.current ? { ...GROW, duration: RETURN.duration } : GROW;
      await Promise.all([
        w.animate([{ clipPath: `inset(${r.top}px ${box.width - r.right}px ${box.height - r.bottom}px ${r.left}px)` }, { clipPath: "inset(0)" }], grow).finished,
        i.animate([{ transform: `translate(${r.left}px, ${r.top}px) ${start}` }, { transform: "none" }], grow).finished,
      ]).catch(() => {});
    }
    i.style.width = i.style.height = "";
    history.pushState(null, "", location.href);
    // not started yet (a finger gives no warning): now, so that starting it never catches on the way in
    flushSync(() => { setStage("open"); setSrc((s) => s ?? room); });
    if (parked.current) {
      // The main card resumes the user's piece. Only an explicit category
      // choice changes it, after the transition has finished.
      if (k) {
        const win = frame.current?.contentWindow;
        win?.dispatchEvent(new (win as unknown as typeof globalThis).CustomEvent(DOOR_KIND, { detail: k }));
      }
      tell("open");
    }
    leaveBtn.current?.focus({ preventScroll: true });
    busy.current = false;
  };

  return (
    <>
      <nav className="wrap s3d-types" aria-label={nav}>
        {types.map(([k, name, icon]) => <a key={k} className="s3d-type" href={href(k)} onPointerEnter={(e) => { if (e.pointerType === "mouse") intend(k); }} onPointerLeave={forget} onClick={(e) => void enter(e, k)}>{icon}{name}</a>)}
      </nav>
      <div className="s3d-holder" ref={holder}>
        <div className="s3d-world" ref={world} data-stage={stage} data-ready={ready || undefined} data-live={live || undefined} role={stage === "shut" ? undefined : "dialog"} aria-modal={stage === "shut" ? undefined : true} aria-label={stage === "shut" ? undefined : t.title}>
          <div className="s3d-travel" ref={travel}>
            <div className="s3d-inner" ref={inner}>
              {src && <iframe ref={frame} className="s3d-frame" name={DOOR} src={src} title={t.title} data-door="shut" tabIndex={stage === "open" ? 0 : -1} inert={stage !== "open"} aria-hidden={stage !== "open" || undefined} />}
              <div className="s3d-film" aria-hidden="true">
                {picture}
                <video ref={video} muted playsInline loop preload="none" tabIndex={-1} disablePictureInPicture />
              </div>
            </div>
          </div>
          {stage === "shut" && !reduced && (
            <button className="s3d-motion" type="button" aria-label={paused ? t.play : t.pause} onClick={() => setPaused(!paused)}>
              {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            </button>
          )}
          {stage === "shut"
            ? <a className="s3d-enter" href={resumeUrl ?? room} onClick={(e) => void enter(e)}><span onPointerEnter={(e) => { if (!live && e.pointerType === "mouse") intend("mirror"); }} onPointerLeave={forget}>{live ? t.resume : t.enter}</span></a>
            : <button type="button" className="s3d-leave" ref={leaveBtn} onClick={() => { if (stage === "open") history.back(); }}><span aria-hidden="true">×</span>{t.leave}</button>}
          {stage === "open" && !live && (
            <p className="s3d-wait" role="status">
              {/* the logo's arch, drawn while the room comes */}
              <svg viewBox="0 0 16 24" aria-hidden="true"><path pathLength={1} d="M2 23 V8 A6 6 0 0 1 14 8 V23 Z" /></svg>{t.wait}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
