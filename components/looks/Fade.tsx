"use client";
import { useState } from "react";
import Image from "next/image";
import { Room } from "./Room";
import { PAIRS } from "@/lib/looks";
import COLOURS from "@/lib/photoColours.json";

type Props = { salon?: boolean; magnify?: boolean; src: string; alt: string; size: readonly [number, number]; sizes: string; className?: string; /** pictures likely next: fetched early, never shown */ soon?: string[] };

/**
 * One scene in several finishes, pictures of the same framing laid over each other. The new one fades in
 * over the old only once it is downloaded, so a slow phone keeps the old picture instead of a blank.
 */
export function Fade({ salon, magnify, src, alt, size: [w, h], sizes, className = "", soon = [] }: Props) {
  const [first] = useState(src);
  const [ready, setReady] = useState<string[]>([src]); // in the order they were last shown
  const [asked, setAsked] = useState<string[]>([src]);
  if (!asked.includes(src)) setAsked([...asked, src]);
  const top = ready.includes(src) ? src : ready.at(-1);
  if (top === src && ready.at(-1) !== src) setReady([...ready.filter((s) => s !== src), src]);
  const under = ready.at(-2);
  const all = [...asked, ...soon.filter((s) => !asked.includes(s))];
  const layers = (
    <div className={salon ? "fade" : `fade ${className}`} data-showing={top} style={{ backgroundColor: (COLOURS as Record<string, string>)[first] }}>
      {all.map((s) => (
        <Image
          suppressHydrationWarning // picIn can set data-in before hydration
          key={s} src={s} alt={s === top ? alt : ""} aria-hidden={s === top ? undefined : true} width={w} height={h} sizes={sizes} quality={78}
          loading={s === first ? "lazy" : "eager"} data-at={s === top ? "top" : s === under ? "under" : undefined}
          onLoad={() => setReady((r) => (r.includes(s) ? r : [s, ...r]))}
        />
      ))}
      {magnify && <span aria-hidden="true" className="mirror-lens" style={{ "--detail": `url("${top}")` } as React.CSSProperties} />}
    </div>
  );
  if (!salon) return layers;
  return (
    <div className={className} data-showing={top}>
      <Room room="salon" base={<Image suppressHydrationWarning src={PAIRS.salon.before} width={w} height={h} alt="" sizes={sizes} quality={78} />} finish={layers} />
      <span className="ba-evening" aria-hidden="true" />
    </div>
  );
}
