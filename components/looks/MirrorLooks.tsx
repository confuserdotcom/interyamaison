"use client";
import { type ComponentProps, type PointerEvent, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { ShapeIcon } from "@/components/boiserie/WallScene";
import Link from "@/components/site/Link";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { wallWords } from "@/lib/boiserie";
import { LOOK_SIZE, type LitShape, type LookShape, frameLook, lightLook, litShapes, lookFrames, lookShapes, lookTones } from "@/lib/looks";
import type { ToneId } from "@/lib/mirror";
import type { FrameId, Locale } from "@/lib/site";
import { Fade } from "./Fade";
import { Picks } from "./Picks";
import "./looks.css";

const T = {
  fr: { frame: "Le cadre.", light: "La lumière.", shape: "Forme", frames: "Cadre", tones: "Lumière", go: "Ouvrir ce miroir en 3D",
    frameNames: { brass: "Laiton brossé", oak: "Chêne clair", walnut: "Noyer", black: "Noir mat" }, toneNames: { warm: "Chaude", neutral: "Neutre", cool: "Froide" },
    alt: (s: string, f: string) => `Miroir ${s}, cadre ${f}`, altLight: (s: string, l: string) => `Miroir ${s}, lumière ${l}` },
  en: { frame: "The frame.", light: "The light.", shape: "Shape", frames: "Frame", tones: "Light", go: "Open this mirror in 3D",
    frameNames: { brass: "Brushed brass", oak: "Light oak", walnut: "Walnut", black: "Matt black" }, toneNames: { warm: "Warm", neutral: "Neutral", cool: "Cool" },
    alt: (s: string, f: string) => `${s} mirror, ${f} frame`, altLight: (s: string, l: string) => `${s} mirror, ${l} light` },
};
const SIZES = "(min-width:700px) 50vw, 100vw";

function dismissLens(event: PointerEvent<HTMLDivElement>) {
  event.currentTarget.querySelector(".mirror-lens")?.removeAttribute("data-active");
}

// Match the photograph's cover crop. Only the lens moves, with no React render per pointer event.
function inspect(event: PointerEvent<HTMLDivElement>) {
  // A connected mouse can hover even when the device reports a touch-only display.
  if (event.pointerType !== "mouse" && event.pointerType !== "pen") return dismissLens(event);
  const view = event.currentTarget;
  const lens = view.querySelector<HTMLElement>(".mirror-lens");
  if (!lens) return;
  const rect = view.getBoundingClientRect();
  const x = event.clientX - rect.left, y = event.clientY - rect.top;
  const d = lens.offsetWidth;
  const left = Math.max(0, Math.min(rect.width - d, x - d / 2));
  const top = Math.max(0, Math.min(rect.height - d, y - d / 2));
  const zoom = 2.4;
  const [w, h] = LOOK_SIZE.mirror;
  const crop = (rect.width * h / w - rect.height) * 0.34;
  lens.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  lens.style.backgroundSize = `${rect.width * zoom}px auto`;
  lens.style.backgroundPosition = `${-left - x * (zoom - 1)}px ${-top - y * (zoom - 1) - crop * zoom}px`;
  lens.dataset.active = "";
}

function MirrorPhoto(props: ComponentProps<typeof Fade>) {
  return (
    <div
      className="mirror-inspect"
      onPointerEnter={inspect}
      onPointerMove={inspect}
      onPointerDown={inspect}
      onPointerLeave={dismissLens}
      onPointerCancel={dismissLens}
    >
      <Fade {...props} magnify />
    </div>
  );
}

/** Two mirrors edge to edge: one to try frames on, one to try lights on. Each opens as chosen in the 3D studio; `studio` holds those links, made on the server. */
export function MirrorLooks({ lang, studio }: { lang: Locale; studio: Record<string, string> }) {
  const t = T[lang], shapes = wallWords(lang).mirrors;
  const low = (s: string) => s.toLocaleLowerCase(lang);
  const root = useRef<HTMLDivElement>(null);
  useEarlyTaps(root);
  const [a, setA] = useState<{ shape: LookShape; frame: FrameId }>({ shape: "round", frame: "brass" });
  const [b, setB] = useState<{ shape: LitShape; tone: ToneId }>({ shape: "capsule", tone: "warm" });
  const [soonA, setSoonA] = useState<string[]>([]), [soonB, setSoonB] = useState<string[]>([]);
  const add = (src: string) => (s: string[]) => (s.includes(src) ? s : [...s, src]);
  const icon = (s: LookShape) => <ShapeIcon shape={s} />;
  return (
    <div className="looks-pair" ref={root} data-early="">
      <section className="look-card" aria-labelledby="look-frame-h" data-look="frame">
        <MirrorPhoto src={frameLook(a.shape, a.frame)} soon={soonA} alt={t.alt(low(shapes[a.shape]), low(t.frameNames[a.frame]))} size={LOOK_SIZE.mirror} sizes={SIZES} />
        <div className="look-bar">
          <h3 id="look-frame-h">{t.frame}</h3>
          <Picks name="look-shape" legend={t.shape} list={lookShapes} names={shapes} value={a.shape} look="shape" draw={icon}
            onPick={(shape) => setA({ ...a, shape })} onSoon={(s) => setSoonA(add(frameLook(s, a.frame)))} />
          <Picks name="look-frame" legend={t.frames} list={lookFrames} names={t.frameNames} value={a.frame} look="wood" draw={(f) => <i data-frame={f} />}
            onPick={(frame) => { setA({ ...a, frame }); track("look_frame", { frame }); }} onSoon={(f) => setSoonA(add(frameLook(a.shape, f)))} />
          <Link className="link link--tap" href={studio[`${a.shape}-${a.frame}`]} prefetch={false}>{t.go}</Link>
        </div>
      </section>
      <section className="look-card" aria-labelledby="look-light-h" data-look="light">
        <MirrorPhoto src={lightLook(b.shape, b.tone)} soon={soonB} alt={t.altLight(low(shapes[b.shape]), low(t.toneNames[b.tone]))} size={LOOK_SIZE.mirror} sizes={SIZES} />
        <div className="look-bar">
          <h3 id="look-light-h">{t.light}</h3>
          <Picks name="look-lit" legend={t.shape} list={litShapes} names={shapes} value={b.shape} look="shape" draw={icon}
            onPick={(shape) => setB({ ...b, shape })} onSoon={(s) => setSoonB(add(lightLook(s, b.tone)))} />
          <Picks name="look-tone" legend={t.tones} list={lookTones} names={t.toneNames} value={b.tone} look="tone"
            onPick={(tone) => { setB({ ...b, tone }); track("look_tone", { tone }); }} onSoon={(v) => setSoonB(add(lightLook(b.shape, v)))} />
          <Link className="link link--tap" href={studio[`${b.shape}-${b.tone}`]} prefetch={false}>{t.go}</Link>
        </div>
      </section>
    </div>
  );
}
