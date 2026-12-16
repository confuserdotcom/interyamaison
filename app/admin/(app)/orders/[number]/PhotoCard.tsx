"use client";
import { fr } from "@/lib/admin/i18n/core";
import { useT } from "@/app/admin/Providers";
import { Camera, Eye, EyeOff } from "lucide-react";
import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { STEP_LABEL, type Step } from "@/lib/production/steps";
import { Alert } from "../../../Alert";
import { savePhoto, showPhoto, startPhoto } from "../photoActions";

export type Photo = { id: string; url: string | null; step: Step | null; delivery: boolean; shown: boolean; at: string; who: string };

/** phone photos are big: make them 1600 px on the long side, JPEG, before they leave the phone */
export async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", 0.82));
}

/** workshop photos: taken on the phone, sent straight to storage, shown to the client unless hidden */
export function PhotoCard({ orderId, number, photos, steps, locked }: { orderId: string; number: string; photos: Photo[]; steps: Step[]; locked: boolean }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [ok, setOk] = useState<string>();
  const [, run] = useTransition();
  const sel = useId();
  // shown/hidden flips at once; if the server refuses, the transition ends and the photo returns to what the server holds
  const [list, flip] = useOptimistic(photos, (cur, id: string) => cur.map((p) => (p.id === id ? { ...p, shown: !p.shown } : p)));

  async function send(file: File) {
    setBusy(true); setError(undefined); setOk(undefined);
    try {
      const blob = await shrink(file).catch(() => null);
      if (!blob) return setError(fr("Cette image n'a pas pu être lue. Prenez la photo en JPEG ou PNG."));
      const s = await startPhoto(orderId);
      if (s.error || !s.url || !s.path) return setError(s.error ?? fr("La photo n'a pas été envoyée. Réessayez."));
      // up to three tries: workshop Wi-Fi drops
      let up = false;
      for (let i = 0; i < 3 && !up; i++) {
        up = await fetch(s.url, { method: "PUT", body: blob, headers: { "content-type": "image/jpeg" } }).then((r) => r.ok, () => false);
      }
      if (!up) return setError(fr("La photo n'est pas partie : la connexion a coupé. Réessayez."));
      const r = await savePhoto(orderId, s.path, step || null);
      if (r.error) return setError(r.error);
      setOk(fr("Photo ajoutée."));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <section className="card stack" aria-labelledby="h-photos" data-photos={photos.length}>
      <div className="card-head">
        <h2 id="h-photos">{t("Photos")}</h2>
        <span className="meta">{photos.length ? `${photos.length}` : ""}</span>
      </div>
      {!locked && (
        <div className="photo-add">
          {steps.length > 0 && (
            <label className="field" htmlFor={sel}>
              <span>{t("Étape")} <small>{t("(facultatif)")}</small></span>
              <select id={sel} value={step} onChange={(e) => setStep(e.target.value)} data-photo-step>
                <option value="">{t("Aucune en particulier")}</option>
                {steps.map((s) => <option key={s} value={s}>{t(STEP_LABEL[s])}</option>)}
              </select>
            </label>
          )}
          <label className={busy ? "btn btn-quiet is-busy" : "btn btn-quiet"} data-photo-add aria-disabled={busy || undefined}>
            <Camera aria-hidden="true" strokeWidth={1.75} />{busy ? t("Envoi…") : t("Ajouter une photo")}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" capture="environment" className="sr-only" disabled={busy}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }} data-photo-input />
          </label>
        </div>
      )}
      {error && <Alert kind="bad">{error}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}
      {list.length === 0 ? (
        <p className="meta">{t("Aucune photo. Une photo prise à l'atelier ou à la livraison apparaît aussi sur le lien du client.")}</p>
      ) : (
        <ul className="photo-grid">
          {list.map((p) => (
            <li key={p.id} data-photo={p.shown ? "shown" : "hidden"}>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="photo-frame">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived private link, not a site image */}
                  <img src={p.url} alt={p.delivery ? t("Photo de la livraison") : (p.step ? t("Photo de l'atelier, {step}", { step: t(STEP_LABEL[p.step]) }) : t("Photo de l'atelier"))} width={300} height={300} loading="lazy" />
                </a>
              ) : <span className="photo-frame photo-missing">{t("Photo introuvable")}</span>}
              <span className="meta">{p.delivery ? t("Livraison, ") : p.step ? `${t(STEP_LABEL[p.step])}, ` : ""}{p.who}, {p.at}</span>
              {!locked && (
                <button type="button" className="btn btn-quiet btn-small" aria-pressed={!p.shown} data-photo-toggle
                  onClick={() => run(async () => { flip(p.id); setError(undefined); const r = await showPhoto(p.id, !p.shown, number); setError(r.error); })}>
                  {p.shown ? <><EyeOff aria-hidden="true" strokeWidth={1.75} />{t("Cacher au client")}</> : <><Eye aria-hidden="true" strokeWidth={1.75} />{t("Montrer au client")}</>}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
