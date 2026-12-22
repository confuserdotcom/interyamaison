"use client";
import { Pause, Play } from "lucide-react";
import { useRef, useState } from "react";
import type { Clip } from "@/lib/shop/clips";
import type { Locale } from "@/lib/site";
import { useQuietVideo } from "./useQuietVideo";

/**
 * One atelier clip: the poster until it is on screen after load, then a muted loop (useQuietVideo:
 * never under reduced motion, Save-Data or a slow connection). The caption says what it shows, and
 * a 44 px button pauses it, since a loop that moves on its own must be stoppable (WCAG 2.2.2).
 */
export function QuietClip({ clip, lang }: { clip: Clip; lang: Locale }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [held, setHeld] = useState(false);
  // the button shows once the clip really plays: none where it never will (reduced motion, Save-Data)
  const [live, setLive] = useState(false);
  useQuietVideo(ref, clip.video, held);
  const fr = lang === "fr";
  return (
    <figure className="pdp-clip" data-clip>
      <div className="pdp-clip-frame" style={{ aspectRatio: `${clip.w} / ${clip.h}` }}>
        <video
          ref={ref} poster={clip.poster} width={clip.w} height={clip.h}
          muted playsInline loop preload="none" disablePictureInPicture aria-hidden="true" onPlaying={() => setLive(true)}
        />
        {live && (
          <button type="button" className="pdp-clip-toggle" aria-pressed={held} onClick={() => setHeld((h) => !h)}
            aria-label={fr ? "Mettre la vidéo en pause" : "Pause the video"}>
            {held ? <Play aria-hidden="true" strokeWidth={1.5} /> : <Pause aria-hidden="true" strokeWidth={1.5} />}
          </button>
        )}
      </div>
      <figcaption>{clip.caption[lang]}</figcaption>
    </figure>
  );
}
