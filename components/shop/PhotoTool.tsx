"use client";
import { ImagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { track } from "@vercel/analytics";
import type { Reading } from "@/lib/ai/vision";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";
import { Btn } from "@/components/site/Btn";
import { LeadForm } from "./LeadForm";

export const UPLOAD_KEY = "interya-upload";

/** shrinks a picture in the browser: faster to send, and small enough to keep for the 3D view */
async function shrink(file: File, max: number, quality = 0.86): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("blob"))), "image/jpeg", quality));
}

const toDataUrl = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); });

const STEPS: Record<Locale, [string, string][]> = {
  fr: [["Envoyez", "Une photo, un dessin, un logo."], ["On reconnaît", "Le type de pièce, sa forme, ses couleurs."], ["Vous voyez en 3D", "Chez vous, avec son prix."]],
  en: [["Send it", "A photo, a drawing, a logo."], ["We read it", "The type of piece, its shape, its colours."], ["See it in 3D", "In your room, with its price."]],
};

type Result = { upload: string | null; reading: Reading | null; query?: string; off?: boolean; error?: string };

export function PhotoTool({ lang, whatsapp }: { lang: Locale; whatsapp: string | null }) {
  const t = shopCopy[lang].photo;
  const types = shopCopy[lang].studio.types;
  const [preview, setPreview] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [res, setRes] = useState<Result | null>(null);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const go = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    setState("busy"); setRes(null);
    try {
      const big = await shrink(file, 1600);
      const small = await shrink(file, 1100, 0.8);
      const url = await toDataUrl(small);
      setPreview(url);
      try { sessionStorage.setItem(UPLOAD_KEY, url); } catch { /* too big for this browser: the 3D view shows a placeholder */ }
      const fd = new FormData();
      fd.append("image", new File([big], "photo.jpg", { type: "image/jpeg" }));
      const r = await fetch("/api/vision", { method: "POST", body: fd });
      const j: Result = await r.json();
      setRes(j);
      setState(r.ok || j.off ? "done" : "error");
      track("photo_read", { type: j.reading?.type ?? "none", confidence: j.reading?.confidence ?? 0 });
    } catch {
      setState("error");
    }
  };

  const reading = res?.reading;
  const sure = !!reading && reading.type !== "other" && reading.confidence >= 0.5 && !!res?.query;
  const img = res?.upload ?? "session";
  const studio = (q: string) => `/${lang}/configurateur?${q}${res?.upload ? `&upload=${encodeURIComponent(res.upload)}` : ""}`;

  return (
    <div className="photo-tool">
      <ol className="photo-steps">
        {STEPS[lang].map(([h, p], i) => (
          <li key={h}><span className="tag">{`0${i + 1}`}</span><b>{h}</b><span>{p}</span></li>
        ))}
      </ol>
      <label
        className="drop" data-over={over || undefined} data-busy={state === "busy" || undefined} data-has={preview ? "" : undefined}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); go(e.dataTransfer.files[0]); }}
      >
        <svg className="drop-arch" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0.003,0.997 V0.5 A0.497,0.497 0 0 1 0.997,0.5 V0.997 Z" vectorEffect="non-scaling-stroke" />
        </svg>
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" />
        ) : (
          <span className="drop-empty">
            <ImagePlus aria-hidden="true" strokeWidth={1} />
            <b>{t.pick}</b>
            <span>{t.drop}</span>
            <small>{t.limits}</small>
          </span>
        )}
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={(e) => go(e.target.files?.[0])} />
        {state === "busy" && <span className="drop-busy" role="status">{t.analysing}</span>}
      </label>

      <div className="photo-result" aria-live="polite">
        {state === "idle" && (
          <div>
            <p className="tag">{t.examples}</p>
            <ul className="dash-list">{t.exampleList.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        )}
        {state === "error" && <p className="form-error">{t.error}</p>}
        {state === "done" && sure && reading && (
          <div className="found">
            <p className="tag">{t.found}</p>
            <p className="found-type">{types[reading.type as keyof typeof types]}</p>
            <p>{lang === "fr" ? reading.summary_fr : reading.summary_en}</p>
            <p className="note">{t.confidence} : {Math.round(reading.confidence * 100)} %</p>
            <Btn href={studio(res!.query!)}>{t.open3d}</Btn>
            <div className="row-links">
              {reading.type !== "art" && <Btn variant="text" href={studio(`type=art&w=60&h=80&frame=black&img=${encodeURIComponent(img)}`)}>{t.asIs}</Btn>}
              {reading.type !== "neon" && <Btn variant="text" href={studio(`type=neon&text=&w=90&color=pink&img=${encodeURIComponent(img)}`)}>{t.neonDraw}</Btn>}
            </div>
          </div>
        )}
        {(state === "done" || state === "error") && (
          <div className="photo-lead" data-secondary={sure || undefined}>
            {!sure && <p>{t.notSure}</p>}
            <LeadForm lang={lang} whatsapp={whatsapp} kind="photo" upload={res?.upload ?? undefined}
              analysis={reading ? (reading as unknown as Record<string, unknown>) : undefined} messageLabel={t.leadNote} />
          </div>
        )}
        {state !== "idle" && state !== "busy" && (
          <Btn variant="text" onClick={() => { setPreview(null); setRes(null); setState("idle"); if (inputRef.current) inputRef.current.value = ""; }}>{t.tryAgain}</Btn>
        )}
      </div>
    </div>
  );
}
