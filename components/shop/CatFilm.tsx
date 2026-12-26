"use client";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { FILM } from "@/lib/shop/opening";
import { useQuietVideo } from "./useQuietVideo";

/**
 * The catalogue's film (CON-368), its opening since the owner approved it (CON-369). It plays over
 * its own first frame, which the page draws as its main photo (coverPhoto), so a visitor first sees
 * a complete opening. The video follows useQuietVideo (after load, on screen, never under reduced
 * motion, Save-Data or a slow line) and fades in only once it really plays, so a refused play() or a
 * slow start never shows a black box. It is mounted once for the catalogue and all its categories
 * (app/[lang]/catalogue/layout.tsx), so picking one never restarts it (CON-425).
 */
export function CatFilm() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  // under another family's own picture nobody sees it: it waits there, and carries on from where it was
  useQuietVideo(ref, FILM.video, /\/catalogue\/(?!miroirs)/.test(usePathname() ?? ""));
  return (
    <video
      ref={ref} className="cat-film" data-film data-playing={playing || undefined} width={FILM.w} height={FILM.h}
      muted playsInline loop preload="none" aria-hidden="true" disablePictureInPicture onPlaying={() => setPlaying(true)}
    />
  );
}
