"use client";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuietVideo } from "@/components/shop/useQuietVideo";
import { filmSrc, HERO_WIDE, type HeroFilmPair, inSun, type HeroFilm as Film } from "@/lib/heroFilm";

type Cuts = Pick<HeroFilmPair, "wide" | "tall">;

const watchShape = (cb: () => void) => {
  const m = matchMedia(HERO_WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
/** the film for this screen; none on the server, so the still is all the first paint needs */
const useFilm = ({ wide, tall }: Cuts) => useSyncExternalStore<Film | null>(watchShape, () => (matchMedia(HERO_WIDE).matches ? wide : tall), () => null);

/** The film over the hero's still, once it really plays. The still under it is its first frame. */
export function HeroFilm({ cuts, play, pause }: { cuts: Cuts; play: string; pause: string }) {
  const film = useFilm(cuts);
  return film && <Loop key={film.av1} film={film} play={play} pause={pause} />;
}

function Loop({ film, play, pause }: { film: Film; play: string; pause: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  // Choose once per orientation so a resize never restarts the film.
  const [src] = useState(() => filmSrc(film.phone && matchMedia("(max-width: 540px)").matches ? film.phone : film, (t) => document.createElement("video").canPlayType(t)));
  const [held, setHeld] = useState(false);
  // shown, with its button, once it plays: neither appears where it never will (reduced motion, Save-Data)
  const [live, setLive] = useState(false);
  const covered = useCovered(ref);
  useQuietVideo(ref, src, held || covered);
  return (
    <>
      <video
        ref={ref} className="hero-film" data-hero-film data-live={live || undefined} width={film.w} height={film.h}
        muted playsInline loop preload="none" aria-hidden="true" disablePictureInPicture onTimeUpdate={(e) => { e.currentTarget.toggleAttribute("data-sun", inSun(film, e.currentTarget.currentTime)); }} onPlaying={() => setLive(true)}
      />
      {live && (
        <button type="button" className="hero-film-toggle" onClick={() => setHeld((h) => !h)} aria-label={held ? play : pause}>
          {held ? <Play aria-hidden="true" strokeWidth={1.5} /> : <Pause aria-hidden="true" strokeWidth={1.5} />}
        </button>
      )}
    </>
  );
}

/**
 * Whether the page has slid right over the hero. The hero stays pinned under the rest of the page,
 * so to the browser it never leaves the screen: without this the film would play on, unseen, all the
 * way down. True while the curtain crosses the top edge of the screen.
 */
function useCovered(ref: React.RefObject<HTMLElement | null>) {
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    const curtain = ref.current?.closest(".hero")?.nextElementSibling;
    if (!curtain) return;
    const io = new IntersectionObserver(([e]) => setCovered(e.isIntersecting), { rootMargin: "0px 0px -99% 0px" });
    io.observe(curtain);
    return () => io.disconnect();
  }, [ref]);
  return covered;
}
