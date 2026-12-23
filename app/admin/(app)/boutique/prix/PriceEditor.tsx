"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useAdminLang, useT } from "@/app/admin/Providers";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { Input } from "@ui-sdk/react/input";
import { ChevronDown } from "lucide-react";
import { ConfirmDialog, FormField, NumberField, toast } from "@/components/admin/ui";
import { Segmented } from "@/components/admin/ui/segmented";
import { cn } from "@/lib/admin/cn";
import type { Rates } from "@/lib/shop/pricing";
import { type Family, type Unit, FAMILIES, RATE_FIELDS, diffRates, scaleFamily } from "@/lib/shop/rateEdit";
import type { ExampleResult } from "@/lib/shop/rateExamples";
import { previewPrices, publishPrices, restorePrices } from "./actions";

export type HistoryRow = { id: string; at: string; by: string; note: string | null; restored: boolean };

type Lang = "fr" | "en";
type Tab = Family | "general";

const T = {
  fr: {
    families: { mirror: "Miroirs", neon: "Néons", art: "Tableaux", wood: "Bois", wallpaper: "Papier peint", general: "Général" } as Record<Tab, string>,
    plural: { mirror: "miroirs", neon: "néons", art: "tableaux", wood: "murs en bois", wallpaper: "papiers peints" } as Record<Family, string>,
    families_aria: "Famille de produits",
    up: "Augmenter", down: "Baisser", direction: "Sens du changement",
    by: "de", all: "tous les",
    pct: "Pourcentage", apply: "Appliquer ce changement",
    pctHint: "Seuls les tarifs en dirhams bougent (verre, cadre, LED, minimum…). Les suppléments en % ne changent pas. Chaque tarif est arrondi à 10 DH (à 5 DH sous 100 DH).",
    examples: "Exemples", before: "Avant", after: "Après", noExamples: "Aucun exemple pour cet onglet.",
    detail: "Réglages détaillés", review: "Vérifier et mettre en ligne", nothing: "Aucun changement à mettre en ligne.",
    dialogTitle: "Mettre ces prix en ligne ?", changed: (n: number) => `${n} tarif${n > 1 ? "s" : ""} change${n > 1 ? "nt" : ""}.`,
    kept: "Les devis déjà envoyés gardent leur prix. Vous pourrez revenir en arrière depuis l'historique.",
    note: "Note (facultatif)", noteHint: "Par exemple : hausse du verre de 5 %.", publish: "Mettre en ligne", cancel: "Annuler",
    live: "Prix mis en ligne", undo: "Annuler", undone: "Anciens prix remis en ligne", undoNote: "Annulation de la dernière mise en ligne",
    undoFailed: "Les anciens prix n'ont pas été remis en ligne. Utilisez l'historique.",
    history: "Historique", restore: "Remettre ces prix", restoreTitle: "Remettre ces prix en ligne ?",
    restoreText: "Les prix actuels sont remplacés par ceux de ce jour. Cette remise en ligne reste dans l'historique.",
    restored: "Remis en ligne", noHistory: "Aucun jeu de prix gardé pour l'instant.", dh: "DH",
    unit: { dhM2: "DH/m²", dhM: "DH/m", dh: "DH", pct: "%", factor: "×" } as Record<Unit, string>,
  },
  en: {
    families: { mirror: "Mirrors", neon: "Neons", art: "Artworks", wood: "Wood", wallpaper: "Wallpaper", general: "General" } as Record<Tab, string>,
    plural: { mirror: "mirrors", neon: "neons", art: "artworks", wood: "wood walls", wallpaper: "wallpapers" } as Record<Family, string>,
    families_aria: "Product family",
    up: "Raise", down: "Lower", direction: "Direction of the change",
    by: "by", all: "all",
    pct: "Percentage", apply: "Apply this change",
    pctHint: "Only the dirham rates move (glass, frame, LED, minimum…). Percentage surcharges do not change. Each rate is rounded to 10 DH (5 DH under 100 DH).",
    examples: "Examples", before: "Before", after: "After", noExamples: "No example for this tab.",
    detail: "Detailed settings", review: "Review and publish", nothing: "No change to publish.",
    dialogTitle: "Publish these prices?", changed: (n: number) => `${n} rate${n > 1 ? "s" : ""} change${n > 1 ? "" : "s"}.`,
    kept: "Quotes already sent keep their price. You can go back from the history.",
    note: "Note (optional)", noteHint: "For example: glass up 5 %.", publish: "Publish", cancel: "Cancel",
    live: "Prices published", undo: "Undo", undone: "Previous prices are live again", undoNote: "Undo of the last publish",
    undoFailed: "The previous prices were not put back. Use the history.",
    history: "History", restore: "Put these prices back", restoreTitle: "Put these prices back online?",
    restoreText: "The current prices are replaced by those of this day. This is kept in the history too.",
    restored: "Put back", noHistory: "No set of prices kept yet.", dh: "DH",
    unit: { dhM2: "DH/m²", dhM: "DH/m", dh: "DH", pct: "%", factor: "×" } as Record<Unit, string>,
  },
} as const;

const get = (r: Rates, path: string) => path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], r) as number;
function set(r: Rates, path: string, v: number): Rates {
  const out = structuredClone(r);
  const keys = path.split(".");
  const holder = keys.slice(0, -1).reduce<Record<string, unknown>>((o, k) => o[k] as Record<string, unknown>, out as unknown as Record<string, unknown>);
  holder[keys[keys.length - 1]] = v;
  return out;
}

const btn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-element)] border px-4 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9";
const primary = cn(btn, "border-transparent bg-[var(--color-accent)] text-[var(--color-on-accent)] hover:opacity-90");
const quiet = cn(btn, "border-[var(--color-border)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-overlay-hover)]");

const fmt = (n: number, lang: Lang) => new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en", { useGrouping: true, maximumFractionDigits: 0 }).format(n);
// the atelier's clock, named: the server (UTC) and the browser render the same text, so hydration matches
const when = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" });

export function PriceEditor({ live, version, history, initialExamples, lang: langProp }: {
  live: Rates; version: number; history: HistoryRow[]; initialExamples: ExampleResult[]; lang?: Lang;
}) {
  // the admin language unless a test or story forces one
  const adminLang = useAdminLang().lang;
  const at = useT(); // the admin dictionary, for messages the server sends
  const lang: Lang = langProp ?? adminLang;
  const t = T[lang];
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("mirror");
  const [dir, setDir] = useState<"up" | "down">("up");
  const [pct, setPct] = useState<number | null>(null);
  const [draft, setDraft] = useState<Rates>(live);
  const [examples, setExamples] = useState<ExampleResult[]>(initialExamples);
  const [review, setReview] = useState(false);
  const [note, setNote] = useState("");
  const [restoring, setRestoring] = useState<HistoryRow | null>(null);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();

  // what the owner would publish now: the draft, plus the percentage typed but not yet applied
  const pending = tab !== "general" && pct != null && pct > 0 ? (dir === "up" ? pct : -pct) : 0;
  const effective = useMemo(() => {
    if (!pending || tab === "general") return draft;
    try { return scaleFamily(draft, tab, pending); } catch { return draft; }
  }, [draft, pending, tab]);
  const changes = useMemo(() => diffRates(live, effective), [live, effective]);

  // examples from the server (priceFor), a moment after the last keystroke; an older answer never overwrites a newer one
  const ticket = useRef(0);
  useEffect(() => {
    const mine = ++ticket.current;
    const id = setTimeout(() => {
      previewPrices(effective).then((r) => { if (mine === ticket.current && r.ok) setExamples(r.examples); });
    }, 250);
    return () => clearTimeout(id);
  }, [effective]);

  const applyPending = () => { setDraft(effective); setPct(null); };
  // the typed % belongs to the family it was typed for: keep it there before showing another family,
  // or "+5 %" typed on mirrors would silently move to neons
  const changeTab = (next: Tab) => { if (pending) applyPending(); else setPct(null); setTab(next); };

  // leaving with prices not yet published asks first
  useEffect(() => {
    if (!changes.length) return;
    const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [changes.length]);

  const fields = RATE_FIELDS.filter((f) => f.family === tab);
  const shown = examples.filter((e) => tab === "general" || e.family === tab);
  const dialogExamples = useMemo(() => {
    // the pieces that move first; when fewer than three do, fill with ones that stay, so the owner also sees what is not touched
    const moved = examples.filter((e) => e.before !== e.after);
    return [...moved, ...examples.filter((e) => e.before === e.after)].slice(0, 3);
  }, [examples]);

  const publish = async () => {
    const r = await publishPrices(effective, version, note);
    if (!r.ok) { setError(at(r.error)); return; }
    setError(undefined);
    setReview(false);
    setNote("");
    // undo: the prices that were live a moment ago go back online, as a new entry in the history
    const before = live;
    toast(t.live, {
      action: {
        label: t.undo,
        onAction: () => {
          void publishPrices(before, r.version, t.undoNote).then((u) => {
            if (u.ok) { toast(t.undone); router.refresh(); } else { toast.error(t.undoFailed); setError(at(u.error)); }
          });
        },
      },
    });
    router.refresh();
  };

  const restore = async () => {
    if (!restoring) return;
    const r = await restorePrices(restoring.id, version);
    if (!r.ok) { setError(at(r.error)); return; }
    setError(undefined);
    setRestoring(null);
    toast(t.restored);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6 pb-24 md:pb-6" data-price-editor>
      <div className="overflow-x-auto">
        <Segmented<Tab>
          label={t.families_aria}
          value={tab}
          onValueChange={changeTab}
          options={[...FAMILIES, "general" as const].map((f) => ({ value: f, label: t.families[f], attrs: { "data-price-tab": f } }))}
        />
      </div>

      {tab !== "general" && (
        <section className="flex flex-col gap-4 rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-4" aria-labelledby="pct-h">
          <h2 id="pct-h" className="text-base font-semibold">
            {t.up} / {t.down.toLowerCase()} {t.by} … % {t.all} {t.plural[tab]}
          </h2>
          <div className="flex flex-wrap items-end gap-3">
            <Segmented<"up" | "down"> label={t.direction} value={dir} onValueChange={setDir} options={[{ value: "up", label: t.up }, { value: "down", label: t.down }]} />
            <NumberField label={t.pct} unit="%" value={pct} onValueChange={setPct} min={0} max={dir === "down" ? 90 : 200} step={0.1} largeStep={1} lang={lang} controlProps={{ "data-price-pct": "" }} className="w-40" />
            <button type="button" className={quiet} disabled={!pending} onClick={applyPending} data-price-apply>{t.apply}</button>
          </div>
          <p className="text-sm text-[var(--color-text-secondary)]">{t.pctHint}</p>
        </section>
      )}

      {tab !== "general" && (
        <section aria-labelledby="ex-h" className="flex flex-col gap-2" data-price-examples>
          <h2 id="ex-h" className="text-base font-semibold">{t.examples}</h2>
          {shown.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">{t.noExamples}</p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)]">
              {shown.map((e) => <ExampleRow key={e.id} e={e} lang={lang} />)}
            </ul>
          )}
        </section>
      )}

      <Collapsible className="rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)]">
        <CollapsibleTrigger className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-4 text-start text-base font-semibold outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)] md:min-h-10" data-price-detail>
          {t.detail}
          <ChevronDown aria-hidden size={16} />
        </CollapsibleTrigger>
        <CollapsiblePanel className="grid gap-4 border-t border-[var(--color-border)] p-4 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((f) => {
            const isPct = f.unit === "pct";
            const v = get(effective, f.path);
            return (
              <NumberField
                key={f.path}
                label={f.label[lang]}
                unit={t.unit[f.unit]}
                value={isPct ? Math.round(v * 10000) / 100 : v}
                onValueChange={(n) => {
                  if (n == null || n < 0) return;
                  // typing in a detail field first keeps the percentage that was typed above
                  setDraft(set(effective, f.path, isPct ? Math.round(n * 100) / 10000 : n));
                  setPct(null);
                }}
                min={0}
                // the finest value the owner may type: the control snaps a typed value to its step
                step={f.unit === "factor" ? 0.01 : isPct ? 0.1 : 1}
                largeStep={f.unit === "factor" ? 0.1 : isPct ? 1 : 10}
                lang={lang}
                controlProps={{ "data-rate": f.path }}
              />
            );
          })}
        </CollapsiblePanel>
      </Collapsible>

      {error && <p role="alert" className="text-sm text-[var(--color-text-error)]" data-price-error>{error}</p>}

      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-[var(--color-border)] bg-[var(--color-background-popover)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:z-auto md:justify-start md:border-0 md:bg-transparent md:p-0">
        <span className="text-sm text-[var(--color-text-secondary)]">{changes.length ? t.changed(changes.length) : t.nothing}</span>
        <button type="button" className={primary} disabled={changes.length === 0} onClick={() => setReview(true)} data-price-review>{t.review}</button>
      </div>

      <section aria-labelledby="hist-h" className="flex flex-col gap-2">
        <h2 id="hist-h" className="text-base font-semibold">{t.history}</h2>
        {history.length === 0 ? (
          <p className="text-sm text-[var(--color-text-secondary)]">{t.noHistory}</p>
        ) : (
          <ul className="divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)]" data-price-history>
            {history.map((h, i) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <div className="flex min-w-0 flex-col">
                  <span className="font-medium">{when(h.at, lang)} · {h.by}</span>
                  <span className="text-[var(--color-text-secondary)]">{[h.restored ? t.restored : null, h.note].filter(Boolean).join(" · ") || "—"}</span>
                </div>
                {i > 0 && <button type="button" className={quiet} onClick={() => setRestoring(h)} data-price-restore={h.id}>{t.restore}</button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={review}
        onOpenChange={setReview}
        title={t.dialogTitle}
        description={t.changed(changes.length)}
        confirmLabel={t.publish}
        cancelLabel={t.cancel}
        lang={lang}
        confirmProps={{ "data-price-publish": "" }}
        onConfirm={() => new Promise<void>((resolve) => start(async () => { await publish(); resolve(); }))}
      >
        <ul className="flex flex-col gap-1 text-sm" data-price-dialog-examples>
          {dialogExamples.map((e) => <ExampleRow key={e.id} e={e} lang={lang} compact />)}
        </ul>
        <p className="text-sm text-[var(--color-text-secondary)]">{t.kept}</p>
        <FormField label={t.note} hint={t.noteHint}>
          <Input value={note} onValueChange={setNote} maxLength={200} className="min-h-11 w-full rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] px-3 text-base outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] md:min-h-9 md:text-sm" />
        </FormField>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!restoring}
        onOpenChange={(o) => { if (!o) setRestoring(null); }}
        title={t.restoreTitle}
        description={restoring ? `${when(restoring.at, lang)} · ${restoring.by}. ${t.restoreText}` : undefined}
        confirmLabel={t.restore}
        cancelLabel={t.cancel}
        lang={lang}
        confirmProps={{ "data-price-restore-confirm": "" }}
        onConfirm={restore}
      />
    </div>
  );
}

function ExampleRow({ e, lang, compact }: { e: ExampleResult; lang: Lang; compact?: boolean }) {
  const t = T[lang];
  const moved = e.before !== e.after;
  return (
    <li className={cn("flex items-center justify-between gap-3", compact ? "" : "p-3")} data-example={e.id}>
      <span className="min-w-0 text-sm">{e.label[lang]}</span>
      <span className="flex shrink-0 items-baseline gap-2 text-sm tabular-nums">
        <span className="sr-only">{t.before}</span>
        <span className={moved ? "text-[var(--color-text-secondary)] line-through" : ""}>{fmt(e.before, lang)} {t.dh}</span>
        {moved && (
          <>
            <span className="sr-only">{t.after}</span>
            <span className="font-semibold">{fmt(e.after, lang)} {t.dh}</span>
          </>
        )}
      </span>
    </li>
  );
}
