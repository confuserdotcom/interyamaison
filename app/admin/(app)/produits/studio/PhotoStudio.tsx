"use client";
import { useT } from "@/app/admin/Providers";
import { fr } from "@/lib/admin/i18n/core";

import { Camera, Check, Copy, RotateCcw, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CATEGORIES } from "@/lib/shop/catalog";
import { shrinkImage } from "@/lib/shrink";
import { Alert } from "../../../Alert";
import { type ShotStatus, type StudioPlan, planShots, queueShot, shotStatus } from "./actions";

/** one shot on screen: the job runs on the server; the page only asks how it is going */
type ShotState = { job?: string; status?: ShotStatus["status"] | "sending"; url?: string; error?: string; copied?: boolean; kept?: boolean };

const POLL_MS = 2500;

export function PhotoStudio() {
  const t = useT();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [category, setCategory] = useState("miroirs");
  const [plan, setPlan] = useState<StudioPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [shots, setShots] = useState<Record<string, ShotState>>({});
  const shotsRef = useRef(shots);
  useEffect(() => { shotsRef.current = shots; }, [shots]);

  const pending = Object.values(shots).some((s) => s.job && (s.status === "queued" || s.status === "running"));

  // while a picture is being made, ask every few seconds; stop as soon as none is left
  useEffect(() => {
    if (!pending) return;
    let stop = false;
    const tick = async () => {
      const live = Object.entries(shotsRef.current).filter(([, s]) => s.job && (s.status === "queued" || s.status === "running"));
      if (!live.length) return;
      const got = await shotStatus(live.map(([, s]) => s.job!)).catch(() => []);
      if (stop) return;
      setShots((cur) => {
        const next = { ...cur };
        for (const [id, s] of live) {
          const g = got.find((x) => x.id === s.job);
          if (g) next[id] = { ...next[id], status: g.status, url: g.url, error: g.status === "failed" ? g.error : undefined, kept: g.status === "done" ? true : next[id].kept };
        }
        return next;
      });
    };
    const t = setInterval(tick, POLL_MS);
    return () => { stop = true; clearInterval(t); };
  }, [pending]);

  const analyse = async () => {
    if (!file) return;
    setBusy(true); setShots({});
    const fd = new FormData();
    fd.append("photo", file); fd.append("category", category);
    setPlan(await planShots(fd).catch(() => null) ?? { ai: false, canGenerate: false, product: "", category: "miroirs" as StudioPlan["category"], issues: [], shots: [], error: fr("Le serveur ne répond pas. Réessayez.") });
    setBusy(false);
  };

  const make = async (id: string, prompt: string, angle: string) => {
    if (!plan?.source) return;
    // the card turns to "en file" at once; the server answers in a few hundred ms
    setShots((s) => ({ ...s, [id]: { status: "sending" } }));
    const r = await queueShot(plan.source, prompt, angle).catch(() => ({ error: fr("Le serveur ne répond pas. Réessayez."), job: undefined }));
    setShots((s) => ({ ...s, [id]: r.job ? { job: r.job, status: "queued" } : { status: "failed", error: r.error } }));
  };

  const makeAll = () => plan?.shots.forEach((s) => { const st = shots[s.id]; if (!st?.status || st.status === "failed") void make(s.id, s.prompt, s.angle); });

  const copy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setShots((s) => ({ ...s, [id]: { ...s[id], copied: true } }));
  };
  const keep = (id: string, kept: boolean) => setShots((s) => ({ ...s, [id]: { ...s[id], kept } }));

  const made = Object.values(shots).filter((s) => s.url && s.kept).map((s) => `${s.url} | 1080 | 1350 | ${plan?.name ?? ""} | ${plan?.name ?? ""}`);
  const canMake = !!(plan?.canGenerate && plan.source);

  return (
    <div className="stack">
      <section className="card stack">
        <h2>{t("1. La photo de départ")}</h2>
        <p className="help">{t("Une photo au téléphone suffit : la pièce entière, de face, bien éclairée, sans reflet du photographe si possible.")}</p>
        <div className="grid-2">
          <label className="btn btn-quiet">
            <Camera aria-hidden="true" strokeWidth={1.75} /> {file ? t("Changer de photo") : t("Prendre ou choisir une photo")}
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden data-studio-photo onChange={async (e) => {
              const raw = e.target.files?.[0];
              const f = raw ? await shrinkImage(raw, 1800) : null;
              setFile(f); setPlan(null); setShots({});
              setPreview(f ? URL.createObjectURL(f) : null);
            }} />
          </label>
          <div className="field">
            <label className="label" htmlFor="cat">{t("Famille")}</label>
            <select id="cat" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name[t.lang]}</option>)}</select>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview && <img src={preview} alt="" className="studio-preview" />}
        <button className="btn" disabled={!file || busy} onClick={analyse} data-studio-plan><Sparkles aria-hidden="true" strokeWidth={1.75} /> {busy ? t("Analyse…") : t("Préparer les prises de vue")}</button>
      </section>

      {plan && (
        <section className="card stack" data-studio-shots>
          <div className="card-head">
            <h2>{t("2. Les prises de vue")}</h2>
            {canMake && plan.shots.length > 0 && <button type="button" className="btn btn-small" onClick={makeAll} data-studio-all><Sparkles aria-hidden="true" strokeWidth={1.75} />{t("Tout générer")}</button>}
          </div>
          {plan.error && <Alert kind="bad">{t(plan.error)}</Alert>}
          {plan.ai && (
            <div className="stack-s">
              <p><strong>{plan.name}</strong> — {plan.kind}</p>
              <p className="muted">{plan.description}</p>
              {plan.issues.length > 0 && <p className="help">{t("À savoir sur la photo : {issues}", { issues: plan.issues.join(" · ") })}</p>}
            </div>
          )}
          {!plan.canGenerate && <p className="help" data-studio-nokey>{t("Pour générer les images ici, ajoutez une clé d’images (Gemini, Higgsfield ou OpenAI) : voir Réglages › IA. En attendant, copiez chaque prompt dans votre outil d’images, avec la photo de départ jointe.")}</p>}
          {canMake && <p className="help">{t("Les photos se font en arrière-plan (10 s à 2 min chacune) : vous pouvez continuer à travailler, elles s’affichent ici dès qu’elles sont prêtes.")}</p>}
          <ul className="studio-shots">
            {plan.shots.map((s) => {
              const st = shots[s.id] ?? {};
              const working = st.status === "sending" || st.status === "queued" || st.status === "running";
              return (
                <li key={s.id} className="studio-shot" data-shot={s.id} data-state={st.status ?? "idle"}>
                  <div className="studio-frame" aria-busy={working}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {st.url ? <a href={st.url} target="_blank" rel="noopener"><img src={st.url} alt={s.angle} /></a>
                      : working ? <span className="studio-wait">{st.status === "running" ? t("Création…") : t("En file…")}</span>
                      : <span className="studio-wait muted">4:5</span>}
                  </div>
                  <div className="stack-s">
                    <p><strong>{s.angle}</strong> <span className="meta">— {s.purpose}</span></p>
                    {st.error && <Alert kind="bad">{st.status === "queued" ? t("Nouvel essai en cours ({why})", { why: st.error }) : t(st.error)}</Alert>}
                    <details><summary className="link">{t("Voir le prompt")}</summary><p className="details-body"><code>{s.prompt}</code></p></details>
                    <div className="list-actions">
                      <button type="button" className="btn btn-quiet btn-small" onClick={() => copy(s.id, s.prompt)}><Copy aria-hidden="true" strokeWidth={1.75} /> {st.copied ? t("Copié") : t("Copier le prompt")}</button>
                      {canMake && !working && (
                        <button type="button" className="btn btn-small" onClick={() => make(s.id, s.prompt, s.angle)} data-studio-make>
                          {st.url ? <><RotateCcw aria-hidden="true" strokeWidth={1.75} />{t("Refaire")}</> : <><Sparkles aria-hidden="true" strokeWidth={1.75} />{t("Générer")}</>}
                        </button>
                      )}
                      {st.url && (st.kept
                        ? <button type="button" className="btn btn-quiet btn-small" aria-pressed="true" onClick={() => keep(s.id, false)} data-studio-keep><Check aria-hidden="true" strokeWidth={1.75} />{t("Gardée")}</button>
                        : <button type="button" className="btn btn-quiet btn-small" aria-pressed="false" onClick={() => keep(s.id, true)} data-studio-keep><X aria-hidden="true" strokeWidth={1.75} />{t("Écartée")}</button>)}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {made.length > 0 && (
        <section className="card stack" data-studio-lines>
          <h2>{t("3. Ajouter à une fiche")}</h2>
          <p className="help">{t("Copiez ces lignes dans le champ « Photos » de la fiche produit. Vérifiez que la pièce n’a pas été modifiée par l’IA : une photo écartée ne figure pas ici. La mise en ligne reste validée par un responsable.")}</p>
          <textarea readOnly rows={Math.min(8, made.length + 1)} value={made.join("\n")} />
        </section>
      )}
    </div>
  );
}
