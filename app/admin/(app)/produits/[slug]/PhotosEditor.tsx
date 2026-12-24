"use client";
import { Badge } from "@astryxdesign/core/Badge";
import { ArrowDown, ArrowUp, Download, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/app/admin/Providers";
import { FormField, checkLook, fieldLook, invalidLook, quietLook, toast } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import { type Coverage, byShot } from "@/lib/admin/photoCoverage";
import { ChoicePick } from "./ChoicePick";
import { type Change, type ErrorAt, type ImageDraft, type RefPair, type RuleTarget, newKey } from "./draft";

const input = cn(fieldLook, invalidLook);
const icon = cn(quietLook, "min-w-11 px-0 md:min-w-9");
const errorLook = "field-error text-sm text-[var(--color-text-error)]";
const SHOTS = ["packshot", "angle", "macro", "room", "profile", "scale"] as const;

/** a picture's natural size, read by the browser; the shop's 4:5 when it cannot be read */
const measure = (src: string) => new Promise<[number, number]>((ok) => {
  const im = new Image();
  im.onload = () => ok([im.naturalWidth, im.naturalHeight]);
  im.onerror = () => ok([0, 0]);
  im.src = src;
});

export const blankImage = (src: string, w = 0, h = 0, more: Partial<ImageDraft> = {}): ImageDraft => (
  { key: newKey(), src, w, h, fr: "", en: "", shot: "", shows: [], source: "", sha256: "", bytes: 0, bg: "", ...more }
);

/**
 * "Photos" (ADR 0013, CON-170): each picture a card, in the shop's order (the first is the main one),
 * with the choices it shows picked from this product's own sizes, finishes and options. A picture
 * that shows none is shown whatever the client picks. No code is ever typed.
 */
export function PhotosEditor({ rows, onChange, error, targets, name }: {
  rows: ImageDraft[]; onChange: Change<ImageDraft>; error: ErrorAt; targets: RuleTarget[]; name: string;
}) {
  const t = useT();
  const box = useRef<HTMLUListElement>(null);
  const want = useRef<string | null>(null);
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  useEffect(() => {
    const at = want.current ? document.querySelector<HTMLElement>(want.current) : null;
    if (at) { want.current = null; at.focus(); }
  });

  const edit = (key: string, f: (r: ImageDraft) => ImageDraft) => onChange((now) => now.map((r) => (r.key === key ? f(r) : r)));
  const nameOf = (i: number) => t("Photo {n}", { n: i + 1 });
  const move = (i: number, by: -1 | 1) => {
    const r = rows[i];
    // the cursor stays on the arrow it pressed, or the other one at the end of the list
    const end = i + by === 0 || i + by === rows.length - 1;
    want.current = `[data-photo="${r.key}"] [data-photo-${end ? (by < 0 ? "down" : "up") : by < 0 ? "up" : "down"}]`;
    onChange((now) => {
      const at = now.findIndex((x) => x.key === r.key);
      const to = at + by;
      if (at < 0 || to < 0 || to >= now.length) return now;
      const next = [...now];
      [next[at], next[to]] = [next[to], next[at]];
      return next;
    });
  };
  const remove = (r: ImageDraft, i: number) => {
    want.current = "[data-photo-url]";
    onChange((now) => now.filter((x) => x.key !== r.key));
    toast(t("{name} : retirée", { name: nameOf(i) }), { action: { label: t("Annuler"), onAction: () => onChange((now) => (now.some((x) => x.key === r.key) ? now : [...now.slice(0, i), r, ...now.slice(i)])) } });
  };
  const addShow = (r: ImageDraft) => {
    // what most pictures show first: the finish, then an option that changes the look; the size last
    const free = (on: string) => !r.shows.some((p) => p.on === on);
    const on = targets.find((x) => x.on === "finish" && free(x.on))?.on ?? targets.find((x) => x.on !== "size" && free(x.on) && x.group?.looks !== false)?.on ?? targets.find((x) => free(x.on))?.on ?? "";
    const p: RefPair = { key: newKey(), on, v: "" };
    want.current = `[data-photo="${r.key}"] [data-pair="${p.key}"] [data-pair-${on ? "v" : "on"}]`;
    edit(r.key, (y) => ({ ...y, shows: [...y.shows, p] }));
  };
  const addUrl = async () => {
    const src = url.trim();
    if (!/^(\/|https:\/\/)\S+$/.test(src)) { setUrlError(t("L’adresse de la photo doit commencer par https:// ou /.")); return; }
    const [w, h] = await measure(src);
    const r = blankImage(src, w, h);
    want.current = `[data-photo="${r.key}"] [data-photo-shot]`;
    onChange((now) => [...now, r]);
    setUrl("");
    setUrlError("");
  };

  const source = (s: string) => ({ ai: t("Illustration IA"), render: t("Rendu 3D"), standin: t("Provisoire"), ambiance: t("Ambiance") })[s];
  const shotName = useShotName();

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {rows.length > 0 && (
        <ul ref={box} className="m-0 flex list-none flex-col gap-3 p-0" data-photos>
          {rows.map((r, i) => {
            const shows = error(`images.${r.key}.shows`);
            const own = error(`images.${r.key}`);
            return (
              <li key={r.key} className="grid min-w-0 gap-3 rounded-[var(--radius-container)] border border-[var(--color-border)] p-3 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-4 sm:p-4" data-photo={r.key}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={r.src} alt="" width={r.w || 1200} height={r.h || 1500} loading="lazy"
                  className="aspect-[4/5] w-24 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] object-cover sm:w-full"
                />
                <fieldset className="flex min-w-0 flex-col gap-3">
                  <legend className="sr-only">{nameOf(i)}</legend>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{nameOf(i)}</span>
                    {i === 0 && <Badge variant="info" label={t("Photo principale")} />}
                    {source(r.source) && <Badge variant="neutral" label={source(r.source)!} />}
                    <div className="ms-auto flex">
                      <button type="button" className={icon} aria-label={t("Monter {name}", { name: nameOf(i) })} disabled={i === 0} onClick={() => move(i, -1)} data-photo-up><ArrowUp aria-hidden size={16} strokeWidth={1.75} /></button>
                      <button type="button" className={icon} aria-label={t("Descendre {name}", { name: nameOf(i) })} disabled={i === rows.length - 1} onClick={() => move(i, 1)} data-photo-down><ArrowDown aria-hidden size={16} strokeWidth={1.75} /></button>
                      <button type="button" className={cn(icon, "hover:text-[var(--color-text-error)]")} aria-label={t("Retirer {name}", { name: nameOf(i) })} onClick={() => remove(r, i)} data-photo-remove><Trash2 aria-hidden size={16} strokeWidth={1.75} /></button>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2" data-photo-shows>
                      <span className="w-full text-sm font-medium sm:w-auto">{t("Elle montre")}</span>
                      {r.shows.map((p, j, all) => (
                        <ChoicePick
                          key={p.key} p={p} targets={targets} which={nameOf(i)} taken={(on) => all.some((y) => y.on === on)}
                          joiner={j > 0 ? t("et") : undefined} verb=":"
                          onSet={(x) => edit(r.key, (y) => ({ ...y, shows: y.shows.map((q) => (q.key === p.key ? { ...q, ...x } : q)) }))}
                          onDrop={() => { want.current = `[data-photo="${r.key}"] [data-add-show]`; edit(r.key, (y) => ({ ...y, shows: y.shows.filter((q) => q.key !== p.key) })); }}
                        />
                      ))}
                      {!r.shows.length && <span className="text-sm text-[var(--color-text-secondary)]">{t("tous les choix : la fiche la montre quoi que le client choisisse.")}</span>}
                      {r.shows.length < targets.length && (
                        <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => addShow(r)} data-add-show>
                          <Plus aria-hidden size={16} strokeWidth={1.75} />{r.shows.length ? t("et…") : t("Un choix précis")}
                        </button>
                      )}
                    </div>
                    {shows && <p className={errorLook} role="alert">{shows}</p>}
                  </div>

                  <div className="grid min-w-0 gap-3 sm:grid-cols-3">
                    <FormField label={t("Vue")}>
                      <select value={r.shot} className={input} onChange={(e) => { const s = e.target.value; edit(r.key, (y) => ({ ...y, shot: s })); }} data-photo-shot>
                        <option value="">{t("Sans précision")}</option>
                        {[...SHOTS, ...(r.shot && !(SHOTS as readonly string[]).includes(r.shot) ? [r.shot] : [])].map((s) => <option key={s} value={s}>{shotName(s)}</option>)}
                      </select>
                    </FormField>
                    <FormField label={t("Description (français)")} hint={t("Lue par les lecteurs d’écran et Google.")}>
                      <input value={r.fr} placeholder={name} className={input} onChange={(e) => { const s = e.target.value; edit(r.key, (y) => ({ ...y, fr: s })); }} data-photo-fr />
                    </FormField>
                    <FormField label={t("Description (anglais)")}>
                      <input lang="en" value={r.en} placeholder={r.fr || name} className={input} onChange={(e) => { const s = e.target.value; edit(r.key, (y) => ({ ...y, en: s })); }} data-photo-en />
                    </FormField>
                  </div>
                  {own && <p className={errorLook} role="alert" data-photo-fault>{own}</p>}
                </fieldset>
              </li>
            );
          })}
        </ul>
      )}
      {!rows.length && (
        <p className="rounded-[var(--radius-element)] border border-dashed border-[var(--color-border-emphasized)] px-4 py-5 text-center text-sm text-[var(--color-text-secondary)]">
          {t("Aucune photo. Il en faut au moins une pour enregistrer la fiche.")}
        </p>
      )}
      <FormField label={t("Ou collez l’adresse d’une photo déjà en ligne")} error={urlError || undefined}>
        <div className="flex gap-2">
          <input
            value={url} inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="https://…" aria-invalid={urlError ? true : undefined} className={input}
            onChange={(e) => { setUrl(e.target.value); setUrlError(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addUrl(); } }} data-photo-url
          />
          <button type="button" className={quietLook} onClick={() => void addUrl()} disabled={!url.trim()} data-photo-url-add>{t("Ajouter")}</button>
        </div>
      </FormField>
    </div>
  );
}

/**
 * "Une photo pour chaque aspect" (CON-170): every look of the product (finish × the options that
 * show), whether it has its own picture, and the list of those still to photograph, to download.
 */
/** a shot in words: "Fond uni, de face", never "packshot" */
function useShotName() {
  const t = useT();
  return (s: string) => ({ packshot: t("Fond uni, de face"), angle: t("De biais"), macro: t("Détail"), room: t("En situation"), profile: t("De profil"), scale: t("Avec repère d’échelle") })[s] ?? s;
}

export function PhotoCoverage({ coverage, images, keys, choiceName, lookName, sheet, slug }: {
  coverage: Coverage; images: { src: string; shot?: string }[]; keys: string[];
  choiceName: (k: string) => string; lookName: (shows: Record<string, string>) => string;
  sheet: () => string; slug: string;
}) {
  const t = useT();
  const shotName = useShotName();
  const [onlyMissing, setOnlyMissing] = useState(false);
  // by look (one line each), or by shot: a column per shot, as the photo shoot and the render worklist count them (CON-311)
  const [view, setView] = useState<"looks" | "shots">("looks");
  const missing = coverage.rows.filter((r) => !r.own.length).length;
  const done = coverage.rows.length - missing;
  const shown = onlyMissing ? coverage.rows.filter((r) => !r.own.length) : coverage.rows;
  const jump = (i: number) => {
    const card = document.querySelector<HTMLElement>(`[data-photo="${keys[i]}"]`);
    card?.scrollIntoView({ block: "center", behavior: "smooth" });
    card?.querySelector<HTMLElement>("[data-photo-shows] select, [data-add-show]")?.focus({ preventScroll: true });
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([sheet()], { type: "text/csv;charset=utf-8" }));
    a.download = `photos-a-faire-${slug || "produit"}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <section className="flex min-w-0 flex-col gap-3 border-t border-[var(--color-border)] pt-4" aria-labelledby="coverage-title" data-coverage>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h3 id="coverage-title" className="text-sm font-semibold">{t("Une photo pour chaque aspect")}</h3>
          <p className="text-sm text-[var(--color-text-secondary)]" data-coverage-count>
            {t("{done} sur {of} ont leur propre photo ({dims}).", { done, of: coverage.rows.length, dims: coverage.dims.map(choiceName).join(" × ") })}
          </p>
        </div>
        <button type="button" className={cn(quietLook, "gap-1.5 max-sm:w-full")} onClick={download} disabled={!missing} data-export-missing>
          <Download aria-hidden size={16} strokeWidth={1.75} />{t("Exporter la liste")}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* two pressed-or-not buttons: plain, so each is a full-size target (44 px on a phone, 36 on a desk) */}
        <div role="group" aria-label={t("Afficher")} className="inline-flex gap-0.5 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] p-0.5">
          {(["looks", "shots"] as const).map((v) => (
            <button
              key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} data-coverage-view={v}
              className="min-h-11 rounded-[calc(var(--radius-element)-2px)] px-3 text-sm text-[var(--color-text-secondary)] aria-pressed:bg-[var(--color-background-card)] aria-pressed:text-[var(--color-text-primary)] aria-pressed:shadow-[var(--shadow-low)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] md:min-h-9"
            >
              {v === "looks" ? t("Par aspect") : t("Par prise de vue")}
            </button>
          ))}
        </div>
        {missing > 0 && done > 0 && (
          <label className={cn(checkLook, "-ms-2")}><input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />{t("Seulement celles à photographier")}</label>
        )}
      </div>
      {view === "shots" ? <ShotGrid coverage={coverage} rows={shown} images={images} lookName={lookName} shotName={shotName} jump={jump} /> : <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-element)] border border-[var(--color-border)] p-0">
        {shown.map((r) => (
          <li key={JSON.stringify(r.shows)} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5" data-look={r.own.length ? "done" : "missing"}>
            <span className="min-w-0 flex-1 text-sm">{lookName(r.shows)}</span>
            {r.own.length ? (
              <span className="flex gap-1">
                {r.own.slice(0, 4).map((i) => (
                  <button key={i} type="button" className="rounded-[var(--radius-element)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]" aria-label={t("Aller à la photo {n}", { n: i + 1 })} onClick={() => jump(i)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={images[i]?.src} alt="" width={36} height={45} className="h-11 w-9 rounded-[var(--radius-element)] border border-[var(--color-border)] object-cover" />
                  </button>
                ))}
                {r.own.length > 4 && <span className="self-center text-sm text-[var(--color-text-secondary)]">+{r.own.length - 4}</span>}
              </span>
            ) : (
              <Badge variant="neutral" label={coverage.general.length ? t("Photo générale seulement") : t("À photographier")} />
            )}
          </li>
        ))}
      </ul>}
      {coverage.capped && <p className="text-sm text-[var(--color-text-secondary)]">{t("Seuls les {n} premiers aspects sont listés.", { n: coverage.rows.length })}</p>}
    </section>
  );
}

/**
 * The coverage as a grid (CON-311): a line per look, a column per shot. A cell shows the look's own
 * picture of that shot, or says a general picture stands in, or that it is still to make. Wide, the
 * grid scrolls sideways inside its own box, which the keyboard can reach and scroll too.
 */
function ShotGrid({ coverage, rows, images, lookName, shotName, jump }: {
  coverage: Coverage; rows: Coverage["rows"]; images: { src: string; shot?: string }[];
  lookName: (shows: Record<string, string>) => string; shotName: (s: string) => string; jump: (i: number) => void;
}) {
  const t = useT();
  const grid = byShot({ ...coverage, rows }, images, SHOTS);
  const thumb = "rounded-[var(--radius-element)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]";
  return (
    <div className="min-w-0 overflow-x-auto rounded-[var(--radius-element)] border border-[var(--color-border)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]" tabIndex={0} role="region" aria-label={t("Photos par prise de vue")} data-shot-grid>
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{t("Pour chaque aspect, la photo de chaque prise de vue")}</caption>
        <thead>
          <tr className="border-b border-[var(--color-border)]">
            <th scope="col" className="sticky left-0 z-[1] min-w-36 bg-[var(--color-background-card)] px-3 py-2 text-left font-medium sm:min-w-48">{t("Aspect")}</th>
            {grid.shots.map((s) => <th key={s} scope="col" className="min-w-24 px-2 py-2 text-center font-medium">{shotName(s)}</th>)}
            {grid.unshot.some((u) => u.length) && <th scope="col" className="min-w-24 px-2 py-2 text-center font-medium">{t("Sans prise de vue")}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={JSON.stringify(r.shows)} className="border-b border-[var(--color-border)] last:border-0" data-look={r.own.length ? "done" : "missing"}>
              <th scope="row" className="sticky left-0 z-[1] min-w-36 bg-[var(--color-background-card)] px-3 py-1.5 text-left font-normal sm:min-w-48">{lookName(r.shows)}</th>
              {grid.cells[n].map((c, k) => (
                <td key={grid.shots[k]} className="px-2 py-1.5 text-center" data-shot={grid.shots[k]} data-cell={c ? ("own" in c ? "own" : "general") : "missing"}>
                  {c && "own" in c ? (
                    <button type="button" className={thumb} aria-label={t("Aller à la photo {n}", { n: c.own + 1 })} onClick={() => jump(c.own)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={images[c.own]?.src} alt="" width={36} height={45} className="inline-block h-11 w-9 rounded-[var(--radius-element)] border border-[var(--color-border)] object-cover" />
                    </button>
                  ) : c ? (
                    <button type="button" className={cn(thumb, "min-h-11 px-1 text-[var(--color-text-secondary)] underline-offset-2 hover:underline md:min-h-9")} onClick={() => jump(c.general)}>{t("générale")}</button>
                  ) : (
                    <span className="text-[var(--color-text-secondary)]"><span aria-hidden>—</span><span className="sr-only">{t("à faire")}</span></span>
                  )}
                </td>
              ))}
              {grid.unshot.some((u) => u.length) && (
                <td className="px-2 py-1.5 text-center">
                  {grid.unshot[n].length ? <button type="button" className={cn(thumb, "min-h-11 px-1 md:min-h-9")} onClick={() => jump(grid.unshot[n][0])}>{t("{n} photo(s)", { n: grid.unshot[n].length })}</button> : <span aria-hidden className="text-[var(--color-text-secondary)]">—</span>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
