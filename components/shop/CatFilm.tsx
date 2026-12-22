"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import { FILM, openingFrom } from "@/lib/shop/opening";
import { useQuietVideo } from "./useQuietVideo";

const noop = () => () => {};

/**
 * The catalogue's film (CON-368), its default opening since the owner approved it (CON-369). It plays
 * over its own first frame, which the page draws as its main photo (coverPhoto), so a visitor first
 * sees a complete opening. The video follows useQuietVideo (after load, on screen, never under
 * reduced motion, Save-Data or a slow line) and fades in only once it really plays, so a refused
 * play() or a slow start never shows a black box. Not drawn when `?opening=wall` asks for the wall.
 */
export function CatFilm() {
  const ref = useRef<HTMLVideoElement>(null);
  const wall = useSyncExternalStore(noop, () => openingFrom(location.search) === "wall", () => false);
  const [playing, setPlaying] = useState(false);
  useQuietVideo(ref, FILM.video, wall);
  if (wall) return null;
  return (
    <video
      ref={ref} className="cat-film" data-film data-playing={playing || undefined} width={FILM.w} height={FILM.h}
      muted playsInline loop preload="none" aria-hidden="true" disablePictureInPicture onPlaying={() => setPlaying(true)}
    />
  );
}
