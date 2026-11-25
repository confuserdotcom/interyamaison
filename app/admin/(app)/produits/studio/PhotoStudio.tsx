"use client";
import { Camera, Copy, Sparkles } from "lucide-react";
import { useState } from "react";
import { CATEGORIES } from "@/lib/shop/catalog";
import { shrinkImage } from "@/lib/shrink";
import { Alert } from "../../../Alert";
import { type StudioPlan, makeShot, planShots } from "./actions";

type ShotState = { busy?: boolean; url?: string; error?: string; copied?: boolean };

export function PhotoStudio() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [category, setCategory] = useState("miroirs");
  const [plan, setPlan] = useState<StudioPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [shots, setShots] = useState<Record<string, ShotState>>({});

  const analyse = async () => {
    if (!file) return;
    setBusy(true); setShots({});
    const fd = new FormData();
    fd.append("photo", file); fd.append("category", category);
    setPlan(await planShots(fd));
    setBusy(false);
  };

  const make = async (id: string, prompt: string) => {
    if (!file) return;
    setShots((s) => ({ ...s, [id]: { busy: true } }));
    const fd = new FormData();
    fd.append("photo", file); fd.append("prompt", prompt);
    const r = await makeShot(fd);
    setShots((s) => ({ ...s, [id]: r }));
  };

  const copy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {});
    setShots((s) => ({ ...s, [id]: { ...s[id], copied: true } }));
  };

  const made = Object.values(shots).filter((s) => s.url).map((s) => `${s.url} | 1080 | 1350 | ${plan?.name ?? ""} | ${plan?.name ?? ""}`);

  return (
    <div className="stack">
      <section className="card stack">
        <h2>1. La photo de départ</h2>
        <p className="help">Une photo au téléphone suffit : la pièce entière, de face, bien éclairée, sans reflet du photographe si possible.</p>
        <div className="grid-2">
          <label className="btn btn-quiet">
            <Camera aria-hidden="true" strokeWidth={1.75} /> {file ? "Changer de photo" : "Prendre ou choisir une photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={async (e) => {
              const raw = e.target.files?.[0];
              const f = raw ? await shrinkImage(raw, 1800) : null;
              setFile(f); setPlan(null); setShots({});
              setPreview(f ? URL.createObjectURL(f) : null);
            }} />
          </label>
          <div className="field">
            <label className="label" htmlFor="cat">Famille</label>
            <select id="cat" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name.fr}</option>)}</select>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview && <img src={preview} alt="" style={{ maxWidth: 260, borderRadius: 8 }} />}
        <button className="btn" disabled={!file || busy} onClick={analyse}><Sparkles aria-hidden="true" strokeWidth={1.75} /> {busy ? "Analyse…" : "Préparer les prises de vue"}</button>
      </section>

      {plan && (
        <section className="card stack">
          <h2>2. Les prises de vue</h2>
          {plan.error && <Alert kind="bad">{plan.error}</Alert>}
          {plan.ai && (
            <div className="stack-s">
              <p><strong>{plan.name}</strong> — {plan.kind}</p>
              <p className="muted">{plan.description}</p>
              {plan.issues.length > 0 && <p className="help">À savoir sur la photo : {plan.issues.join(" · ")}</p>}
            </div>
          )}
          {!plan.canGenerate && <p className="help">Pour générer les images ici, ajoutez la clé GEMINI_API_KEY (Réglages › Services). En attendant, copiez chaque prompt dans Gemini, ChatGPT ou votre outil d’images, avec la photo de départ jointe.</p>}
          <ul className="list">
            {plan.shots.map((s) => {
              const st = shots[s.id] ?? {};
              return (
                <li key={s.id}>
                  <div className="stack-s">
                    <p><strong>{s.angle}</strong> <span className="meta">— {s.purpose}</span></p>
                    <details><summary className="link">Voir le prompt</summary><p className="details-body"><code>{s.prompt}</code></p></details>
                    {st.error && <Alert kind="bad">{st.error}</Alert>}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {st.url && <a href={st.url} target="_blank" rel="noopener"><img src={st.url} alt={s.angle} style={{ maxWidth: 220, borderRadius: 8 }} /></a>}
                  </div>
                  <div className="list-actions">
                    <button type="button" className="btn btn-quiet btn-small" onClick={() => copy(s.id, s.prompt)}><Copy aria-hidden="true" strokeWidth={1.75} /> {st.copied ? "Copié" : "Copier le prompt"}</button>
                    {plan.canGenerate && <button type="button" className="btn btn-small" disabled={st.busy} onClick={() => make(s.id, s.prompt)}>{st.busy ? "Création…" : st.url ? "Refaire" : "Générer"}</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {made.length > 0 && (
        <section className="card stack">
          <h2>3. Ajouter à une fiche</h2>
          <p className="help">Copiez ces lignes dans le champ « Photos » de la fiche produit. Vérifiez toujours que la pièce n’a pas été modifiée par l’IA avant de publier.</p>
          <textarea readOnly rows={Math.min(8, made.length + 1)} value={made.join("\n")} />
        </section>
      )}
    </div>
  );
}
