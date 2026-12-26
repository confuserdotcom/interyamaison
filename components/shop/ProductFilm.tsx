"use client";
import { useRef, useState } from "react";
import { useQuietVideo } from "./useQuietVideo";

export function ProductFilm({ id }: { id: "bois" | "neons" | "papier-peint" | "tableaux" | "sur-mesure" }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useQuietVideo(ref, `/${id}.webm`);
  return (
    <video ref={ref} className="cat-film" data-playing={playing || undefined}
      width={1440} height={id === "bois" ? 864 : 1080} muted playsInline loop preload="none"
      aria-hidden="true" disablePictureInPicture onPlaying={() => setPlaying(true)} />
  );
}

