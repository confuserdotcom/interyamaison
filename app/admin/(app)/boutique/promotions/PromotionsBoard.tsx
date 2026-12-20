"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminLang } from "@/app/admin/Providers";
import { Badge } from "@astryxdesign/core/Badge";
import { Input } from "@ui-sdk/react/input";
import { ConfirmDialog, FirstRun, FormField, NumberField, Sheet, toast } from "@/components/admin/ui";
import { Segmented } from "@/components/admin/ui/segmented";
import { cn } from "@/lib/admin/cn";
import { utcToLocal } from "@/lib/admin/time";
import { type PromoField, type PromoForm, type PromoStatus, type Preview, splitByStatus, promoStatus } from "@/lib/shop/promoAdmin";
import { cToDh } from "@/lib/shop/orderMoney";
import type { Promotion } from "@/lib/shop/promotions";
import { previewPromotion, savePromotion, setPromotionActive, setPromotionCap } from "./actions";

export type Listed = Promotion & { version: number };
/** what web orders bought with each promotion; money in centimes (CON-210) */
export type Results = Record<string, { orders: number; pieces: number; salesC: number; discountC: number }>;
export type Cap = { maxPercent: number; maxAmount: number; version: number };
type Option = { id: string; label: string };
type ProductOption = { slug: string; label: string; category: string };
type Lang = "fr" | "en";
type Tab = "running" | "scheduled" | "ended";

const T = {
  fr: {
    tabs: { running: "En cours", scheduled: "À venir", ended: "Terminées" } as Record<Tab, string>,
    tabsAria: "Promotions par état",
    status: { running: "En cours", scheduled: "À venir", ended: "Terminée", off: "Arrêtée" } as Record<PromoStatus, string>,
    create: "Nouvelle promotion", edit: "Modifier", stop: "Arrêter", restart: "Remettre en route",
    empty: { running: "Aucune promotion en cours.", scheduled: "Aucune promotion prévue.", ended: "Aucune promotion terminée." } as Record<Tab, string>,
    emptyHint: "Créez-en une : elle s'affiche sur le site dès sa date de début.",
    first: {
      title: "Pas encore de promotion.",
      line: "Une promotion baisse le prix d'une catégorie, de quelques produits ou de toute la boutique, entre deux dates, avec un code si vous voulez. Le site l'affiche dès sa date de début.",
    },
    scope: { all: "Tout le site", categories: "Familles", products: "Produits choisis", custom: "Sur-mesure du studio" } as Record<Promotion["scope"], string>,
    from: "Du", to: "au", noEnd: "sans date de fin", code: "Code",
    productCount: (n: number) => `${n} produit${n > 1 ? "s" : ""}`,
    results: (o: number, s: string, d: string) => `${o} commande${o > 1 ? "s" : ""} · ${s} encaissés · ${d} de remise`,
    noResults: "Pas encore de commande.",
    form: {
      titleNew: "Nouvelle promotion", titleEdit: "Modifier la promotion",
      name: "Nom", nameHint: "Le nom que les clients voient, par exemple « Soldes d'hiver ».",
      scope: "Sur quoi", kind: "Remise", percent: "En %", amount: "En DH par pièce",
      value: "Remise", families: "Familles", products: "Produits",
      start: "Début", end: "Fin (facultatif)", endHint: "Sans fin, elle tourne jusqu'à ce que vous l'arrêtiez. Heure d'Oujda.",
      code: "Code (facultatif)", codeHint: "Avec un code, seuls les clients qui le tapent ont la remise.",
      save: "Enregistrer", cancel: "Annuler", saved: "Promotion enregistrée", created: "Promotion créée",
    },
    preview: "Aperçu", previewEmpty: "Aucun produit du catalogue n'est concerné.",
    previewCount: (n: number) => `${n} produit${n > 1 ? "s" : ""} concerné${n > 1 ? "s" : ""}, au plus petit format :`,
    previewMore: (n: number) => `et ${n} autre${n > 1 ? "s" : ""}.`,
    customToo: "Les devis sur-mesure du studio baissent aussi.",
    warn: (p: number) => `Attention : jusqu'à ${p} % de remise. Vérifiez que c'est voulu.`,
    overCap: (cap: string) => `Au-dessus du plafond (${cap}) : elle sera refusée.`,
    before: "Avant", after: "Après",
    stopTitle: "Arrêter cette promotion ?",
    stopText: "Elle disparaît du site tout de suite. Les commandes déjà passées gardent leur remise. Vous pourrez la remettre en route.",
    stopped: "Promotion arrêtée", restarted: "Promotion remise en route",
    cap: "Plafond des promotions", capText: (p: string, a: string) => `Aucune promotion ne peut dépasser ${p} ou ${a} par pièce.`,
    capOwner: "Seul le propriétaire change le plafond. La base refuse tout au-dessus de 90 %.",
    capPercent: "Plafond en %", capAmount: "Plafond en DH", capSave: "Enregistrer le plafond", capSaved: "Plafond enregistré",
    readOnly: "Lecture seule : le propriétaire et le gérant gèrent les promotions.",
  },
  en: {
    tabs: { running: "Running", scheduled: "Scheduled", ended: "Ended" } as Record<Tab, string>,
    tabsAria: "Promotions by state",
    status: { running: "Running", scheduled: "Scheduled", ended: "Ended", off: "Stopped" } as Record<PromoStatus, string>,
    create: "New promotion", edit: "Edit", stop: "Stop", restart: "Start again",
    empty: { running: "No promotion running.", scheduled: "No promotion planned.", ended: "No ended promotion." } as Record<Tab, string>,
    emptyHint: "Create one: it shows on the site from its start date.",
    first: {
      title: "No promotions yet.",
      line: "A promotion lowers the price of a category, a few products or the whole shop, between two dates, with a code if you like. The site shows it from its start date.",
    },
    scope: { all: "The whole site", categories: "Families", products: "Chosen products", custom: "Studio made-to-measure" } as Record<Promotion["scope"], string>,
    from: "From", to: "to", noEnd: "no end date", code: "Code",
    productCount: (n: number) => `${n} product${n === 1 ? "" : "s"}`,
    results: (o: number, s: string, d: string) => `${o} order${o > 1 ? "s" : ""} · ${s} taken · ${d} off`,
    noResults: "No order yet.",
    form: {
      titleNew: "New promotion", titleEdit: "Edit the promotion",
      name: "Name", nameHint: "The name clients see, for example “Winter sale”.",
      scope: "On what", kind: "Discount", percent: "In %", amount: "In DH per piece",
      value: "Discount", families: "Families", products: "Products",
      start: "Start", end: "End (optional)", endHint: "With no end, it runs until you stop it. Oujda time.",
      code: "Code (optional)", codeHint: "With a code, only clients who type it get the discount.",
      save: "Save", cancel: "Cancel", saved: "Promotion saved", created: "Promotion created",
    },
    preview: "Preview", previewEmpty: "No catalogue product is covered.",
    previewCount: (n: number) => `${n} product${n > 1 ? "s" : ""} covered, at the smallest size:`,
    previewMore: (n: number) => `and ${n} more.`,
    customToo: "Studio made-to-measure estimates go down too.",
    warn: (p: number) => `Careful: up to ${p} % off. Check that it is meant.`,
    overCap: (cap: string) => `Above the cap (${cap}): it will be refused.`,
    before: "Before", after: "After",
    stopTitle: "Stop this promotion?",
    stopText: "It leaves the site at once. Orders already placed keep their discount. You can start it again.",
    stopped: "Promotion stopped", restarted: "Promotion started again",
    cap: "Promotion cap", capText: (p: string, a: string) => `No promotion may go above ${p} or ${a} per piece.`,
    capOwner: "Only the owner changes the cap. The database refuses anything above 90 %.",
    capPercent: "Cap in %", capAmount: "Cap in DH", capSave: "Save the cap", capSaved: "Cap saved",
    readOnly: "Read only: the owner and the manager run promotions.",
  },
};

const btn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-element)] border px-4 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9";
const primary = cn(btn, "border-transparent bg-[var(--color-accent)] text-[var(--color-on-accent)] hover:opacity-90");
const quiet = cn(btn, "border-[var(--color-border)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-overlay-hover)]");
const field = "min-h-11 w-full rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] px-3 text-base outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] md:min-h-9 md:text-sm";
const card = "rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-4";

const fmt = (n: number, lang: Lang) => new Intl.NumberFormat(lang === "fr" ? "fr-MA" : "en", { maximumFractionDigits: 2 }).format(n);
const dh = (n: number, lang: Lang) => `${fmt(n, lang)} DH`;
// the atelier's clock, named: the server (UTC) and the browser render the same text
const when = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" });
const off = (p: Pick<Promotion, "kind" | "value">, lang: Lang) => (p.kind === "percent" ? `−${fmt(p.value, lang)} %` : `−${dh(p.value, lang)}`);
const TONE: Record<PromoStatus, "success" | "info" | "neutral" | "warning"> = { running: "success", scheduled: "info", ended: "neutral", off: "warning" };

const blank = (now: string): PromoForm => ({
  name: "", scope: "all", categories: [], products: [], kind: "percent", value: "",
  // starts on the next whole hour, Oujda time
  startsAt: utcToLocal(new Date(Math.ceil(Date.parse(now) / 3_600_000) * 3_600_000).toISOString()), endsAt: "", code: "",
});
const toForm = (p: Promotion): PromoForm => ({
  name: p.name, scope: p.scope, categories: p.categories, products: p.products, kind: p.kind, value: String(p.value),
  startsAt: utcToLocal(p.startsAt), endsAt: p.endsAt ? utcToLocal(p.endsAt) : "", code: p.code ?? "",
});

export function PromotionsBoard({ now, list, results, cap, canWrite, canCap, categories, products, lang: langProp }: {
  now: string; list: Listed[]; results: Results; cap: Cap; canWrite: boolean; canCap: boolean;
  categories: Option[]; products: ProductOption[]; lang?: Lang;
}) {
  // the admin language unless a test or story forces one
  const adminLang = useAdminLang().lang;
  const lang: Lang = langProp ?? adminLang;
  const t = T[lang];
  const router = useRouter();
  const at = useMemo(() => new Date(now), [now]);
  const split = useMemo(() => splitByStatus(list, at), [list, at]);
  const [tab, setTab] = useState<Tab>(split.running.length || !split.scheduled.length ? "running" : "scheduled");
  const [editing, setEditing] = useState<Listed | "new" | null>(null);
  const [stopping, setStopping] = useState<Listed | null>(null);
  const shown = split[tab];
  // the version each save returned, so a second change before the page refreshes is not refused as stale
  const [saved, setSaved] = useState<Record<string, number>>({});
  const versionOf = (p: Listed) => Math.max(p.version, saved[p.id] ?? 0);

  const switchTo = async (p: Listed, active: boolean) => {
    const r = await setPromotionActive(p.id, versionOf(p), active, lang);
    if (!r.ok) { toast.error(r.error); return; }
    setSaved((s) => ({ ...s, [p.id]: r.version }));
    toast(active ? t.restarted : t.stopped);
    router.refresh();
  };

  // no promotion at all yet: the page says what it is for instead of three empty tabs (CON-314)
  const fresh = list.length === 0;

  return (
    <div className="flex flex-col gap-6 pb-24 md:pb-6" data-promotions>
      {fresh ? (
        <FirstRun
          icon="ticket-percent" help="promotion" lang={lang} title={t.first.title} line={t.first.line}
          action={canWrite ? <button type="button" className={primary} onClick={() => setEditing("new")} data-promo-new>{t.create}</button> : undefined}
        />
      ) : (
        <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="overflow-x-auto">
            <Segmented<Tab>
              label={t.tabsAria}
              value={tab}
              onValueChange={setTab}
              options={(["running", "scheduled", "ended"] as const).map((k) => ({ value: k, label: `${t.tabs[k]} (${split[k].length})`, attrs: { "data-promo-tab": k } }))}
            />
          </div>
          {canWrite && <button type="button" className={primary} onClick={() => setEditing("new")} data-promo-new>{t.create}</button>}
        </div>
        {!canWrite && <p className="text-sm text-[var(--color-text-secondary)]">{t.readOnly}</p>}

        {shown.length === 0 ? (
          <div className={cn(card, "flex flex-col gap-1 text-center")} data-promo-empty>
            <p className="font-medium">{t.empty[tab]}</p>
            {canWrite && <p className="text-sm text-[var(--color-text-secondary)]">{t.emptyHint}</p>}
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {shown.map((p) => {
              const s = promoStatus(p, at);
              const r = results[p.id];
              const what = p.scope === "categories"
                ? p.categories.map((c) => categories.find((x) => x.id === c)?.label ?? c).join(", ")
                : p.scope === "products" ? t.productCount(p.products.length) : t.scope[p.scope];
              return (
                <li key={p.id} className={cn(card, "flex flex-col gap-3 md:flex-row md:items-center md:justify-between")} data-promo-row={p.id}>
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{p.name}</span>
                      <span className="font-semibold tabular-nums text-[var(--color-accent)]">{off(p, lang)}</span>
                      <Badge label={t.status[s]} variant={TONE[s]} />
                      {p.code && <Badge label={`${t.code} ${p.code}`} variant="neutral" />}
                    </div>
                    <p className="text-sm text-[var(--color-text-secondary)]">
                      {what} · {t.from} {when(p.startsAt, lang)} {p.endsAt ? `${t.to} ${when(p.endsAt, lang)}` : `(${t.noEnd})`}
                    </p>
                    <p className="text-sm tabular-nums text-[var(--color-text-secondary)]" data-promo-results>
                      {r ? t.results(r.orders, dh(cToDh(r.salesC), lang), dh(cToDh(r.discountC), lang)) : t.noResults}
                    </p>
                  </div>
                  {canWrite && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {s !== "ended" && <button type="button" className={quiet} onClick={() => setEditing(p)} data-promo-edit>{t.edit}</button>}
                      {s === "running" || s === "scheduled"
                        ? <button type="button" className={quiet} onClick={() => setStopping(p)} data-promo-stop>{t.stop}</button>
                        : s === "off" && <button type="button" className={quiet} onClick={() => void switchTo(p, true)} data-promo-restart>{t.restart}</button>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        </>
      )}

      <CapCard cap={cap} canCap={canCap} lang={lang} />

      {editing && (
        <PromoEditor
          key={editing === "new" ? "new" : editing.id}
          target={editing === "new" ? null : { ...editing, version: versionOf(editing) }}
          initial={editing === "new" ? blank(now) : toForm(editing)}
          cap={cap}
          categories={categories}
          products={products}
          lang={lang}
          onClose={() => setEditing(null)}
          onSaved={(id, version, created) => {
            setSaved((s) => ({ ...s, [id]: version }));
            setEditing(null);
            toast(created ? t.form.created : t.form.saved);
            router.refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={!!stopping}
        onOpenChange={(o) => { if (!o) setStopping(null); }}
        title={t.stopTitle}
        description={t.stopText}
        confirmLabel={t.stop}
        tone="danger"
        lang={lang}
        confirmProps={{ "data-promo-stop-confirm": "" }}
        onConfirm={async () => { if (stopping) await switchTo(stopping, false); setStopping(null); }}
      />
    </div>
  );
}

function CapCard({ cap, canCap, lang }: { cap: Cap; canCap: boolean; lang: Lang }) {
  const t = T[lang];
  const router = useRouter();
  const [pct, setPct] = useState<number | null>(cap.maxPercent);
  const [amount, setAmount] = useState<number | null>(cap.maxAmount);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const changed = pct !== cap.maxPercent || amount !== cap.maxAmount;
  const save = async () => {
    if (pct == null || amount == null) return;
    setBusy(true);
    const r = await setPromotionCap(pct, amount, cap.version, lang);
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setError(undefined);
    toast(t.capSaved);
    router.refresh();
  };
  return (
    <section className={cn(card, "flex flex-col gap-3")} aria-labelledby="cap-h" data-promo-cap>
      <h2 id="cap-h" className="text-base font-semibold">{t.cap}</h2>
      <p className="text-sm">{t.capText(`${fmt(cap.maxPercent, lang)} %`, dh(cap.maxAmount, lang))}</p>
      <p className="text-sm text-[var(--color-text-secondary)]">{t.capOwner}</p>
      {canCap && (
        <div className="flex flex-wrap items-end gap-3">
          <NumberField label={t.capPercent} unit="%" value={pct} onValueChange={setPct} min={1} max={90} step={1} lang={lang} className="w-40" controlProps={{ "data-cap-percent": "" }} />
          <NumberField label={t.capAmount} unit="DH" value={amount} onValueChange={setAmount} min={1} step={10} largeStep={100} lang={lang} className="w-44" controlProps={{ "data-cap-amount": "" }} />
          <button type="button" className={quiet} disabled={!changed || busy || pct == null || amount == null} onClick={() => void save()} data-cap-save>{t.capSave}</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-[var(--color-text-error)]">{error}</p>}
    </section>
  );
}

function PromoEditor({ target, initial, cap, categories, products, lang, onClose, onSaved }: {
  target: Listed | null; initial: PromoForm; cap: Cap; categories: Option[]; products: ProductOption[]; lang: Lang;
  onClose: () => void; onSaved: (id: string, version: number, created: boolean) => void;
}) {
  const t = T[lang];
  const f = t.form;
  const [form, setForm] = useState<PromoForm>(initial);
  const [errors, setErrors] = useState<Partial<Record<PromoField, string>>>({});
  const [error, setError] = useState<string>();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PromoForm>(k: K, v: PromoForm[K]) => setForm((x) => ({ ...x, [k]: v }));
  const toggle = (k: "categories" | "products", v: string) =>
    setForm((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));

  // the preview comes from the server (priceFor), a moment after the last keystroke; an older answer never overwrites a newer one
  const ticket = useRef(0);
  useEffect(() => {
    const mine = ++ticket.current;
    const id = setTimeout(() => {
      previewPromotion(form, lang).then((r) => { if (mine === ticket.current) setPreview(r.ok ? r.preview : null); }, () => {});
    }, 300);
    return () => clearTimeout(id);
  }, [form, lang]);

  const value = Number(form.value.replace(",", "."));
  const over = form.kind === "percent" ? value > cap.maxPercent : value > cap.maxAmount;
  const capText = form.kind === "percent" ? `${fmt(cap.maxPercent, lang)} %` : dh(cap.maxAmount, lang);

  const save = async () => {
    setBusy(true);
    const r = await savePromotion(form, target ? { id: target.id, version: target.version } : null, lang);
    setBusy(false);
    if (!r.ok) { setErrors(r.errors ?? {}); setError(r.errors ? undefined : r.error); return; }
    onSaved(r.id, r.version, !target);
  };

  return (
    <Sheet
      open
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={target ? f.titleEdit : f.titleNew}
      purpose="form"
      width={640}
      footer={<>
        <button type="button" className={quiet} onClick={onClose}>{f.cancel}</button>
        <button type="button" className={primary} disabled={busy} onClick={() => void save()} data-promo-save>{f.save}</button>
      </>}
    >
      <div className="flex flex-col gap-4" data-promo-form>
        <FormField label={f.name} hint={f.nameHint} error={errors.name}>
          <Input value={form.name} onValueChange={(v) => set("name", v)} maxLength={80} className={field} data-promo-name />
        </FormField>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{f.scope}</span>
          <div className="overflow-x-auto">
            {/* four choices do not fit one row on a phone: two by two there, one row on a desk */}
            <Segmented<Promotion["scope"]> label={f.scope} value={form.scope} onValueChange={(v) => set("scope", v)} className="grid grid-cols-2 md:inline-flex"
              options={(["all", "categories", "products", "custom"] as const).map((s) => ({ value: s, label: t.scope[s], attrs: { "data-promo-scope": s } }))} />
          </div>
        </div>

        {form.scope === "categories" && (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium">{f.families}</legend>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {categories.map((c) => (
                <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-element)] px-2 hover:bg-[var(--color-overlay-hover)] md:min-h-9">
                  <input type="checkbox" className="size-5" checked={form.categories.includes(c.id)} onChange={() => toggle("categories", c.id)} data-promo-category={c.id} />
                  {c.label}
                </label>
              ))}
            </div>
            {errors.categories && <p role="alert" className="text-sm text-[var(--color-text-error)]">{errors.categories}</p>}
          </fieldset>
        )}

        {form.scope === "products" && (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium">{f.products}</legend>
            <div className="max-h-64 overflow-y-auto rounded-[var(--radius-element)] border border-[var(--color-border)] p-1">
              {products.map((p) => (
                <label key={p.slug} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-element)] px-2 hover:bg-[var(--color-overlay-hover)] md:min-h-9">
                  <input type="checkbox" className="size-5" checked={form.products.includes(p.slug)} onChange={() => toggle("products", p.slug)} data-promo-product={p.slug} />
                  <span>{p.label}</span>
                  <span className="ml-auto text-xs text-[var(--color-text-secondary)]">{categories.find((c) => c.id === p.category)?.label}</span>
                </label>
              ))}
            </div>
            {errors.products && <p role="alert" className="text-sm text-[var(--color-text-error)]">{errors.products}</p>}
          </fieldset>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{f.kind}</span>
            <Segmented<Promotion["kind"]> label={f.kind} value={form.kind} onValueChange={(v) => set("kind", v)}
              options={[{ value: "percent", label: f.percent, attrs: { "data-promo-kind": "percent" } }, { value: "amount", label: f.amount, attrs: { "data-promo-kind": "amount" } }]} />
          </div>
          <FormField label={`${f.value} (${form.kind === "percent" ? "%" : "DH"})`} error={errors.value} className="w-40">
            <Input value={form.value} onValueChange={(v) => set("value", v)} inputMode="decimal" className={field} data-promo-value />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label={f.start} error={errors.startsAt}>
            <input type="datetime-local" value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} className={field} data-promo-start />
          </FormField>
          <FormField label={f.end} hint={f.endHint} error={errors.endsAt}>
            <input type="datetime-local" value={form.endsAt} min={form.startsAt || undefined} onChange={(e) => set("endsAt", e.target.value)} className={field} data-promo-end />
          </FormField>
        </div>

        <FormField label={f.code} hint={f.codeHint} error={errors.code}>
          <Input value={form.code} onValueChange={(v) => set("code", v.toUpperCase())} maxLength={20} autoCapitalize="characters" className={field} data-promo-code />
        </FormField>

        <section className="flex flex-col gap-2 rounded-[var(--radius-element)] bg-[var(--color-background-muted,transparent)] p-3" aria-live="polite" data-promo-preview>
          <h3 className="text-sm font-semibold">{t.preview}</h3>
          {over && form.value && <p className="text-sm font-medium text-[var(--color-text-error)]" data-promo-over-cap>{t.overCap(capText)}</p>}
          {preview?.warn && !over && <p className="text-sm font-medium text-[var(--color-text-warning)]" data-promo-warn>{t.warn(Math.round(preview.maxPercent))}</p>}
          {preview && (preview.rows.length ? (
            <>
              <p className="text-sm">{t.previewCount(preview.rows.length)}</p>
              <table className="w-full text-sm tabular-nums">
                <thead><tr className="text-left text-[var(--color-text-secondary)]"><th className="py-1 font-normal">&nbsp;</th><th className="py-1 text-right font-normal">{t.before}</th><th className="py-1 text-right font-normal">{t.after}</th></tr></thead>
                <tbody>
                  {preview.rows.slice(0, 6).map((r) => (
                    <tr key={r.slug} className="border-t border-[var(--color-border)]">
                      <td className="py-1">{r.name}</td>
                      <td className="py-1 text-right text-[var(--color-text-secondary)] line-through">{dh(r.before, lang)}</td>
                      <td className="py-1 text-right font-medium">{dh(r.after, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.rows.length > 6 && <p className="text-sm text-[var(--color-text-secondary)]">{t.previewMore(preview.rows.length - 6)}</p>}
            </>
          ) : <p className="text-sm text-[var(--color-text-secondary)]">{t.previewEmpty}</p>)}
          {preview?.custom && <p className="text-sm text-[var(--color-text-secondary)]">{t.customToo}</p>}
        </section>

        {error && <p role="alert" className="text-sm text-[var(--color-text-error)]" data-promo-error>{error}</p>}
      </div>
    </Sheet>
  );
}
