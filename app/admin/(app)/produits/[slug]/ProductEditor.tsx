"use client";
import { Badge } from "@astryxdesign/core/Badge";
import { ExternalLink, ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useT } from "@/app/admin/Providers";
import { ConfirmDialog, FormField, FormSection, RecordFact, RecordLayout, RowCell, RowTable, SaveBar, checkLook, fieldLook, invalidLook, linkLook, primaryLook, quietLook, toast } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import { type ProductValues, parseProduct, unseenOptions } from "@/lib/admin/productForm";
import { missingSheet, photoCoverage } from "@/lib/admin/photoCoverage";
import { readFinishes, readGroups, readImages, readRules, readSizes } from "@/lib/admin/productRows";
import { slugFrom } from "@/lib/admin/slug";
import { finishPresets, optionPresets } from "@/lib/admin/studioChoices";
import { roomSlugs } from "@/lib/roomPages";
import { CATEGORIES, type CategoryId, ROOM_LABELS } from "@/lib/shop/catalog";
import { showsLabel } from "@/lib/shop/images";
import { type PriceChange, priceRange } from "@/lib/shop/priceChanges";
import { type RuleFault, ruleFaults, ruleReach } from "@/lib/shop/rules";
import { shrinkImage } from "@/lib/shrink";
import { Alert } from "../../../Alert";
import { saveProduct, uploadProductPhoto } from "../actions";
import { ChoicesTable } from "./ChoicesTable";
import { Config3D } from "./Config3D";
import { OptionsEditor } from "./OptionsEditor";
import { PhotoCoverage, PhotosEditor, blankImage } from "./PhotosEditor";
import { type RuleNote, RulesEditor } from "./RulesEditor";
import { PriceConfirm } from "./PriceConfirm";
import { SizesTable } from "./SizesTable";
import { type Change, type Draft, type Guard, byKey, newKey, ruleTargets, toDraft, toValues } from "./draft";
import { useUnsaved } from "./useUnsaved";

const input = cn(fieldLook, invalidLook);
const area = cn(input, "py-2 leading-relaxed");
const errorLook = "field-error text-sm text-[var(--color-text-error)]";

const sizeOf = (file: File) => new Promise<[number, number]>((ok) => {
  const url = URL.createObjectURL(file);
  const im = new Image();
  im.onload = () => { ok([im.naturalWidth, im.naturalHeight]); URL.revokeObjectURL(url); };
  im.onerror = () => ok([1200, 1500]);
  im.src = url;
});

type Lists = "variants" | "finishes" | "options" | "materials" | "rules" | "images";

/**
 * The product as typed so far: its price range, what is wrong with its rules (the server's own check,
 * run as the person types), and which of its looks have their own picture.
 */
function readNow(d: Draft) {
  let bad = false, badRules = false;
  const v = toValues(d);
  const rows = { variants: readSizes(v.variants, () => { bad = true; }), finishes: readFinishes(v.finishes, () => { bad = true; }), options: readGroups(v.options, () => { bad = true; }) };
  // a reason not written yet does not stop the check: it is asked for on save, the choices are judged now
  const { rules, at } = readRules(v.rules, (path) => { if (!path.endsWith(".fr")) badRules = true; });
  const p = { ...rows, rules: badRules ? [] : rules };
  const range = bad ? null : priceRange({ ...p, slug: v.slug, name: v.name, kind: { fr: "", en: "" }, category: v.category as CategoryId, madeToOrder: v.made_to_order });
  // a rule can only be judged once the rows it names, and every rule, can be read
  // a rule still without its reason is judged on its choices alone: the reason is asked for on save
  const judged = p.rules.map((r) => (r.why.fr ? r : { ...r, why: { fr: "…", en: "…" } }));
  const faults: RuleFault[] = bad || badRules ? [] : ruleFaults({ ...p, rules: judged });
  // a picture's choice not picked yet only leaves that picture out of the count
  const coverage = bad ? null : photoCoverage({ ...p, images: readImages(v.images, v.name, () => {}) });
  return { ...p, range, faults, at, coverage, reach: (i: number) => (bad ? null : ruleReach(rows, rules[i])) };
}

/**
 * A product's page (CON-170): what the client reads and chooses on the left, where it stands on the
 * right. Nothing is saved until "Enregistrer"; the bar at the bottom appears with the first change.
 */
export function ProductEditor({ id, version: version0, initial, isNew }: { id?: string; version?: number; initial: ProductValues; isNew: boolean }) {
  const t = useT();
  const router = useRouter();
  const [d, setD] = useState<Draft>(() => toDraft(initial, 0));
  const [saved, setSaved] = useState(initial);
  const [version, setVersion] = useState(version0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [ask, setAsk] = useState<{ key: string; changes: PriceChange[] } | null>(null);
  const [up, setUp] = useState("");
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  /** counts the times the rows were replaced: after a save, or "Annuler" */
  const seq = useRef(0);
  const goToError = useRef(false);

  const dirty = useMemo(() => JSON.stringify(toValues(d)) !== JSON.stringify(saved), [d, saved]);
  const now = useMemo(() => readNow(d), [d]);
  const { leave, setLeave, release } = useUnsaved(dirty);

  // editing a field clears its message: that was about the value that stood there
  const forget = (path: string) => setErrors((e) => {
    const left = Object.entries(e).filter(([k]) => k !== path && !k.startsWith(`${path}.`));
    return left.length === Object.keys(e).length ? e : Object.fromEntries(left);
  });
  const set = <F extends keyof Draft>(k: F, v: Draft[F]) => { setD((x) => ({ ...x, [k]: v })); forget(k); };
  const list = <F extends Lists>(k: F): Change<Draft[F][number]> => (next) => {
    setD((x) => ({ ...x, [k]: typeof next === "function" ? (next as (r: Draft[F]) => Draft[F])(x[k]) : next }));
    forget(k);
  };
  const error = (path: string) => (errors[path] ? t(errors[path]) : undefined);

  // CON-311: a size, finish or option that photos name is not removed behind the person's back.
  // They choose: the photos go with it, or they stay and say again what they show. "Annuler" in the
  // toast puts back the row and the photos as they were.
  type Prune = { on: string; v?: string; name: string; photos: string[]; remove: Parameters<Guard>[1] };
  const [prune, setPrune] = useState<Prune | null>(null);
  const [dropPhotos, setDropPhotos] = useState(false);
  const names = (on: string, v?: string) => (p: { on: string; v: string }) => p.on === on && (v === undefined || p.v === v);
  const guard: Guard = (at, remove) => {
    const photos = d.images.filter((im) => im.shows.some(names(at.on, at.v))).map((im) => im.key);
    if (!photos.length) return false;
    setDropPhotos(false);
    setPrune({ ...at, photos, remove });
    return true;
  };
  const pruneNow = () => {
    if (!prune) return;
    const { on, v, photos, remove } = prune;
    const hit = names(on, v);
    setPrune(null);
    if (dropPhotos) {
      // each photo with its place, so "Annuler" puts it back where it was
      const gone = d.images.map((im, i) => [i, im] as const).filter(([, im]) => photos.includes(im.key));
      list("images")((x) => x.filter((im) => !photos.includes(im.key)));
      remove({ undo: () => list("images")((x) => { const next = [...x]; for (const [i, im] of gone) if (!next.some((y) => y.key === im.key)) next.splice(Math.min(i, next.length), 0, im); return next; }) });
      return;
    }
    // the photos stay; what they showed is to be picked again ("Choisir…", and saving asks for it)
    const was = new Map(d.images.filter((im) => photos.includes(im.key)).map((im) => [im.key, im.shows]));
    list("images")((x) => x.map((im) => (was.has(im.key) ? { ...im, shows: im.shows.map((p) => (hit(p) ? { ...p, on: v === undefined ? "" : p.on, v: "" } : p)) } : im)));
    remove({ undo: () => list("images")((x) => x.map((im) => (was.has(im.key) ? { ...im, shows: was.get(im.key)! } : im))) });
    // the cursor goes to the first photo to tell again, once the dialog is gone: closing, it gives the
    // focus back to where it was, and that would undo this
    const to = `[data-photo="${photos[0]}"] [data-pair] [data-pair-${v === undefined ? "on" : "v"}]`;
    const until = performance.now() + 1500;
    const focus = () => {
      if (document.querySelector("[data-prune]") && performance.now() < until) { requestAnimationFrame(focus); return; }
      requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(to)?.focus());
    };
    requestAnimationFrame(focus);
  };

  const refuse = (found: Record<string, string>, message: string) => { setErrors(byKey(found, d)); setProblem(message); goToError.current = true; };
  useEffect(() => {
    if (!goToError.current) return;
    goToError.current = false;
    const at = box.current?.querySelector<HTMLElement>("[aria-invalid=true], .field-error:not(:empty)");
    if (at?.matches("input, textarea, select")) at.focus({ preventScroll: true });
    at?.scrollIntoView({ block: "center" });
  }, [errors]);

  // a press while the last save is still running (its refresh of the page outlives the bar) is kept
  // and made when it ends; before, it was dropped without a word (CON-354)
  const again = useRef(false);
  const save = (confirmed?: string) => {
    if (pending) { again.current = !confirmed; return; }
    const values = toValues(d);
    setProblem("");
    // the same check the server makes, so a typing mistake is answered at once
    const local = parseProduct({ ...values, slug: values.slug.trim().toLowerCase() });
    if (!local.ok) return refuse(local.errors, "Corrigez les champs signalés.");
    start(async () => {
      let r;
      try { r = await saveProduct({ id, version, values, confirmed }); } catch { setProblem("Enregistrement impossible. Réessayez."); return; }
      if (!r.ok) {
        if ("confirm" in r) setAsk(r.confirm);
        else refuse(r.errors ?? {}, r.error);
        return;
      }
      if (isNew) {
        release();
        toast(t("Produit créé."));
        router.replace(`/admin/produits/${r.slug}`);
        return;
      }
      toast(t("Enregistré. La fiche est à jour sur le site."));
      setSaved(r.values);
      setD(toDraft(r.values, ++seq.current));
      setVersion(r.version);
      setErrors({});
      // the bar, and the button that had the focus, go away
      box.current?.querySelector<HTMLElement>("[data-record-title]")?.focus({ preventScroll: true });
    });
  };
  const reset = () => { setD(toDraft(saved, ++seq.current)); setErrors({}); setProblem(""); };

  // Ctrl/⌘ S saves, as in any other work tool
  const latest = useRef(() => {});
  useEffect(() => { latest.current = () => { if (dirty && !ask && !leave) save(); }; });
  // the kept press, once the save before it is over, if there is still something to save
  useEffect(() => { if (!pending && again.current) { again.current = false; latest.current(); } }, [pending]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "s") return;
      e.preventDefault();
      // a size being typed is tidied when its field is left
      if (document.activeElement instanceof HTMLInputElement) { const el = document.activeElement; el.blur(); el.focus(); }
      setTimeout(() => latest.current());
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUp(t("Envoi…"));
    for (const raw of Array.from(files)) {
      const f = await shrinkImage(raw, 2200);
      const [w, h] = await sizeOf(f);
      const fd = new FormData();
      fd.append("file", f);
      fd.append("slug", d.slug.trim().toLowerCase());
      const r = await uploadProductPhoto(fd);
      if (r.error || !r.url) { setUp(t(r.error ?? "Envoi impossible. Réessayez.")); return; }
      // no view and no choice yet; origin photo; the hash and size let check-images.mjs spot a changed file
      const row = blankImage(r.url, w, h, { source: "photo", sha256: r.sha256 ?? "", bytes: r.bytes ?? 0 });
      setD((x) => ({ ...x, images: [...x.images, row] }));
    }
    forget("images");
    setUp("");
  };

  const dh = (n: number) => `${n.toLocaleString(t.lang === "fr" ? "fr-FR" : "en")} DH`;
  const codeName = (k: string, v: string) => {
    const from = k === "size" ? now.variants : k === "finish" ? now.finishes : now.options.find((g) => g.id === k)?.values ?? [];
    return from.find((x) => x.id === v)?.label[t.lang] ?? "";
  };
  const targets = useMemo(() => ruleTargets(d), [d]);
  // a fault in the product's own words: "Taille : 60 × 90", never "size=60"
  const keyName = (k: string) => (k === "size" ? t("Taille") : k === "finish" ? t("Finition") : now.options.find((g) => g.id === k)?.label[t.lang] ?? k);
  const sayFault = (f: RuleFault): string => {
    switch (f.kind) {
      case "unknown-key": return t("« {code} » n’est plus un choix de ce produit : choisissez-en un autre.", { code: f.key });
      case "unknown-value": return t("{name} : « {code} » n’existe plus. Choisissez une autre valeur.", { name: keyName(f.key), code: f.value });
      case "never": return t("{name} : « {value} » ne peut jamais être choisi : les règles l’interdisent avec tout le reste.", { name: keyName(f.key), value: codeName(f.key, f.value) || f.value });
      case "opening": return t("Ce que la fiche propose à l’ouverture (première taille, première finition, premier choix de chaque option) est interdit. Changez l’ordre des choix ou la règle.");
      case "too-many": return t("Trop de combinaisons pour vérifier les règles (plus de 5 000) : séparez ce produit en plusieurs.");
      // the readers ask for these on the line itself; the shop's words are the fallback
      default: return t("Cette règle est incomplète.");
    }
  };
  const notes = useMemo(() => {
    const m = new Map<string, RuleNote>();
    now.at.forEach((row, i) => {
      const key = d.rules[row]?.key;
      if (!key) return;
      const reach = now.faults.length ? null : now.reach(i);
      m.set(key, { faults: now.faults.filter((f) => f.rule === i).map(sayFault), ...(reach ? { reach } : {}) });
    });
    return m;
    // sayFault reads `now` and the language, both covered
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, d.rules, t]);
  const setFaults = now.faults.filter((f) => f.rule === undefined).map(sayFault);
  const finishes = useMemo(() => finishPresets(d.config_type), [d.config_type]);
  const options = useMemo(() => optionPresets(d.config_type), [d.config_type]);
  // said as you type, never a refusal: the options the 3D view will not draw (CON-169)
  const unseen = useMemo(() => unseenOptions({ options: d.options, config_type: d.config_type }), [d.options, d.config_type]);
  const lookName = (shows: Record<string, string>) => Object.keys(shows).map((k) => showsLabel(now, { [k]: shows[k] }, t.lang)).join(" · ");

  const text = (k: "kind_fr" | "kind_en" | "collection_fr" | "collection_en", label: string, hint?: string) => (
    <FormField label={label} hint={hint} error={error(k)}>
      <input name={k} value={d[k]} lang={k.endsWith("_en") ? "en" : undefined} className={input} onChange={(e) => { set(k, e.target.value); if (k === "kind_en") forget("kind_fr"); }} />
    </FormField>
  );
  const check = (k: "active" | "featured" | "made_to_order" | "fragile", label: string) => (
    <label className={cn(checkLook, "-mx-2")}><input type="checkbox" name={k} checked={d[k]} onChange={(e) => set(k, e.target.checked)} />{label}</label>
  );

  const facts = (
    <>
      <RecordFact label={t("Prix client")} className="col-span-full">
        <p className={now.range ? "text-base font-semibold tabular-nums" : "text-sm text-[var(--color-text-secondary)]"} data-price-range>
          {!now.range ? t("Complétez les tailles et les suppléments.") : now.range.from === now.range.to ? dh(now.range.from) : t("{from} à {to}", { from: dh(now.range.from), to: dh(now.range.to) })}
        </p>
        {now.range && <p className="pt-0.5 text-sm text-[var(--color-text-secondary)]">{t("Du choix le moins cher au plus cher, hors promotion.")}</p>}
      </RecordFact>
      <div className="col-span-full flex flex-col">
        {check("active", t("En ligne"))}
        {check("featured", t("Mis en avant sur l’accueil"))}
        {check("made_to_order", t("Fabriqué sur commande (acompte demandé)"))}
        {check("fragile", t("Verre / fragile"))}
      </div>
      <fieldset className="col-span-full min-w-0">
        <legend className="pb-1.5 text-sm font-medium">{t("Délai (jours ouvrés)")}</legend>
        <div className="flex items-center gap-2 text-sm">
          <input aria-label={t("Délai minimum (jours ouvrés)")} name="lead_min" inputMode="numeric" value={d.lead_min} aria-invalid={errors.lead_min ? true : undefined} className={cn(input, "w-16 text-center tabular-nums")} onChange={(e) => set("lead_min", e.target.value)} />
          <span>{t("à")}</span>
          <input aria-label={t("Délai maximum")} name="lead_max" inputMode="numeric" value={d.lead_max} className={cn(input, "w-16 text-center tabular-nums")} onChange={(e) => { set("lead_max", e.target.value); forget("lead_min"); }} />
          <span className="text-[var(--color-text-secondary)]">{t("jours")}</span>
        </div>
        {errors.lead_min && <p className={cn(errorLook, "pt-1.5")}>{error("lead_min")}</p>}
      </fieldset>
      <FormField label={t("Famille")} error={error("category")} className="col-span-full">
        <select name="category" value={d.category} className={input} onChange={(e) => set("category", e.target.value)}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name[t.lang]}</option>)}</select>
      </FormField>
      <FormField label={t("Ordre dans la liste")} hint={t("Plus petit = plus haut.")} className="col-span-full">
        <input name="position" inputMode="numeric" value={d.position} className={cn(input, "w-24 tabular-nums")} onChange={(e) => set("position", e.target.value)} />
      </FormField>
      {!isNew && <a className={cn(linkLook, "col-span-full inline-flex min-h-11 items-center gap-1.5 text-sm md:min-h-9")} href={`/${t.lang}/produit/${saved.slug}`} target="_blank" rel="noopener">{t("Voir la fiche sur le site")}<ExternalLink aria-hidden size={14} /></a>}
    </>
  );

  return (
    <div ref={box} data-product-editor>
      <RecordLayout
        back={{ label: t("Produits"), href: "/admin/produits" }}
        title={isNew ? t("Nouveau produit") : saved.name}
        status={isNew ? undefined : <Badge variant={saved.active ? "success" : "neutral"} label={saved.active ? t("En ligne") : t("Masqué")} />}
        facts={facts}
      >
        <FormSection title={t("La pièce")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("Nom")} error={error("name")}>
              <input
                name="name" value={d.name} className={input}
                // a new product's address follows its name until someone writes their own
                onChange={(e) => { const name = e.target.value; setD((x) => ({ ...x, name, slug: isNew && x.slug === slugFrom(x.name) ? slugFrom(name) : x.slug })); forget("name"); forget("slug"); }}
              />
            </FormField>
            <FormField label={t("Adresse de la fiche")} hint={isNew ? t("Se remplit à partir du nom. À changer seulement pour la raccourcir.") : t("Ne change plus : le lien a pu être partagé.")} error={error("slug")}>
              <input name="slug" value={d.slug} readOnly={!isNew} autoCapitalize="none" spellCheck={false} className={cn(input, "read-only:bg-[var(--color-background-muted)] read-only:text-[var(--color-text-secondary)]")} onChange={(e) => set("slug", e.target.value)} />
            </FormField>
            {text("kind_fr", t("Type (FR)"), t("ex. Miroir organique"))}
            {text("kind_en", t("Type (EN)"))}
            {text("collection_fr", t("Collection (FR, facultatif)"))}
            {text("collection_en", t("Collection (EN)"))}
            <FormField label={t("Description (FR)")} error={error("description_fr")}><textarea name="description_fr" rows={5} value={d.description_fr} className={area} onChange={(e) => set("description_fr", e.target.value)} /></FormField>
            <FormField label={t("Description (EN)")}><textarea name="description_en" lang="en" rows={5} value={d.description_en} className={area} onChange={(e) => { set("description_en", e.target.value); forget("description_fr"); }} /></FormField>
          </div>
        </FormSection>

        <FormSection title={t("Tailles et prix")} hint={t("Tapez 60x90 : la taille s’écrit toute seule, en français et en anglais. La première est proposée d’abord au client.")} data-section="sizes">
          <SizesTable rows={d.variants} onChange={list("variants")} error={error} guard={guard} />
          {errors.variants && <p className={errorLook} role="alert">{error("variants")}</p>}
        </FormSection>

        <FormSection title={t("Finitions")} hint={t("Le cadre, la couleur ou le bois. Le supplément s’ajoute au prix de la taille.")} data-section="finishes">
          <ChoicesTable path="finishes" label={t("Finitions")} rows={d.finishes} onChange={list("finishes")} error={error} colours presets={finishes} addLabel={t("Ajouter une finition")} empty={t("Aucune finition. La pièce n’existe que d’une seule façon.")} guard={{ on: "finish", ask: guard }} />
        </FormSection>

        <FormSection title={t("Autres options")} hint={t("Anti-buée, fixation, coffret… Le premier choix de chaque option est proposé d’abord.")} data-section="options">
          {unseen.length > 0 && (
            <div data-unseen-3d>
              <Alert kind="warn">{t("Le 3D ne montre pas : {options}. La fiche le dit au client à côté de « Voir en 3D ».", { options: unseen.map((g) => g.label[t.lang] || g.label.fr).join(", ") })}</Alert>
            </div>
          )}
          <OptionsEditor rows={d.options} onChange={list("options")} error={error} presets={options} guard={guard} />
          {errors.options && <p className={errorLook} role="alert">{error("options")}</p>}
        </FormSection>

        <FormSection title={t("Ce qui ne va pas ensemble (facultatif)")} hint={t("Quand un choix en exclut un autre. Sur la fiche, le choix qui ne va plus change tout seul et le client lit la raison. Le prix ne change jamais.")} data-section="rules">
          <RulesEditor rows={d.rules} onChange={list("rules")} error={error} targets={targets} notes={notes} />
          {(setFaults.length > 0 || (errors.rules && !now.faults.length)) && (
            <div className="flex flex-col gap-1" data-rules-faults>
              {(setFaults.length ? setFaults : [error("rules")!]).map((m) => <p key={m} className={errorLook} role="alert">{m}</p>)}
            </div>
          )}
        </FormSection>

        <FormSection title={t("Matières")} hint={t("Ce dont la pièce est faite, une ligne par matière.")} data-section="materials">
          <RowTable
            name="materials" label={t("Matières")} rows={d.materials} onChange={list("materials")}
            columns={[{ label: t("Français"), width: "minmax(0,1fr)" }, { label: t("Anglais"), width: "minmax(0,1fr)" }]}
            nameOf={(r, i) => r.fr.trim() || t("Matière {n}", { n: i + 1 })} addLabel={t("Ajouter une matière")}
            add={() => { const key = newKey(); list("materials")((x) => [...x, { key, fr: "", en: "" }]); return key; }}
          >
            {(r) => (["fr", "en"] as const).map((l) => (
              <RowCell key={l} label={l === "fr" ? t("Français") : t("Anglais")} full>
                {(a) => <input {...a} lang={l} value={r[l]} placeholder={l === "en" ? r.fr : undefined} className={input} onChange={(e) => { const s = e.target.value; list("materials")((x) => x.map((m) => (m.key === r.key ? { ...m, [l]: s } : m))); }} />}
              </RowCell>
            ))}
          </RowTable>
        </FormSection>

        <FormSection
          data-section="photos" title={t("Photos")} hint={t("La première est la photo principale. Dites ce que chaque photo montre : la fiche ne montre jamais une photo d’un autre choix que celui du client.")}
          action={
            <label className={cn(quietLook, "focus-within:outline-2 focus-within:outline-solid focus-within:outline-offset-2 focus-within:outline-[var(--color-accent)]")}>
              <ImagePlus aria-hidden size={16} strokeWidth={1.75} />{t("Ajouter des photos")}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={async (e) => { const el = e.currentTarget; await upload(el.files); el.value = ""; }} />
            </label>
          }
        >
          <p className="text-sm text-[var(--color-text-secondary)] empty:hidden" role="status">{up}</p>
          <PhotosEditor rows={d.images} onChange={list("images")} error={error} targets={targets} name={d.name} />
          {errors.images && <p className={errorLook} role="alert">{error("images")}</p>}
          {now.coverage && d.images.length > 0 && (
            <PhotoCoverage
              coverage={now.coverage} images={d.images} keys={d.images.map((r) => r.key)} slug={d.slug}
              choiceName={keyName} lookName={lookName}
              sheet={() => missingSheet(now, now.coverage!, t.lang, { choice: keyName, codes: t("Codes") })}
            />
          )}
        </FormSection>

        <FormSection title={t("Où et comment")}>
          <fieldset className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-x-3" data-rooms>
            <legend className="pb-1 text-sm font-medium">{t("Pièces de la maison")}</legend>
            {roomSlugs.map((r) => (
              <label key={r} className={cn(checkLook, "-ms-2")}>
                <input type="checkbox" name="rooms" value={r} checked={d.rooms.includes(r)} onChange={(e) => set("rooms", roomSlugs.filter((x) => (x === r ? e.target.checked : d.rooms.includes(x))))} />{ROOM_LABELS[r][t.lang]}
              </label>
            ))}
          </fieldset>
          <Config3D type={d.config_type} query={d.config_query} onType={(v) => set("config_type", v)} onQuery={(v) => set("config_query", v)} />
        </FormSection>
      </RecordLayout>

      {(dirty || isNew || problem) && (
        <SaveBar className="mt-4">
          <div className="min-w-0 flex-1 text-sm">
            {problem ? <Alert kind="bad">{problem}</Alert> : <span className="text-[var(--color-text-secondary)]">{isNew ? t("Pas encore créé") : t("Modifications non enregistrées")}</span>}
          </div>
          <div className="flex gap-2 max-sm:[&>*]:flex-1">
            {!isNew && <button type="button" className={quietLook} disabled={pending} onClick={reset} data-product-reset>{t("Annuler")}</button>}
            {/* not the native attribute while it runs: that would drop the keyboard focus */}
            <button type="button" className={primaryLook} aria-disabled={pending || undefined} aria-busy={pending || undefined} onClick={() => save()} data-product-save>{pending ? t("Enregistrement…") : t("Enregistrer")}</button>
          </div>
        </SaveBar>
      )}

      <ConfirmDialog
        open={prune !== null} onOpenChange={(o) => { if (!o) setPrune(null); }} tone={dropPhotos ? "danger" : "default"}
        title={t("Retirer « {name} » ?", { name: prune?.name ?? "" })}
        description={prune?.photos.length === 1 ? t("Une photo montre ce choix.") : t("{n} photos montrent ce choix.", { n: prune?.photos.length ?? 0 })}
        confirmLabel={t("Retirer")} cancelLabel={t("Garder")} onConfirm={pruneNow} confirmProps={{ "data-prune-confirm": true }}
      >
        <fieldset className="flex flex-col" data-prune>
          <legend className="sr-only">{t("Et les photos ?")}</legend>
          <label className={cn(checkLook, "-mx-2 items-start py-2")}>
            <input type="radio" name="prune" checked={!dropPhotos} onChange={() => setDropPhotos(false)} data-prune-keep />
            <span>{t("Garder les photos")}<span className="block text-sm text-[var(--color-text-secondary)]">{t("Vous choisirez à nouveau ce qu’elles montrent.")}</span></span>
          </label>
          <label className={cn(checkLook, "-mx-2 items-start py-2")}>
            <input type="radio" name="prune" checked={dropPhotos} onChange={() => setDropPhotos(true)} data-prune-drop />
            <span>{prune?.photos.length === 1 ? t("Retirer aussi cette photo") : t("Retirer aussi ces photos")}<span className="block text-sm text-[var(--color-text-secondary)]">{t("« Annuler » les remet, avec le choix.")}</span></span>
          </label>
        </fieldset>
      </ConfirmDialog>
      <PriceConfirm changes={ask?.changes ?? null} live={d.active} onClose={() => setAsk(null)} onConfirm={() => { const key = ask?.key; setAsk(null); save(key); }} />
      <ConfirmDialog
        open={leave !== null} onOpenChange={(o) => { if (!o) setLeave(null); }} tone="danger"
        title={t("Quitter sans enregistrer ?")} description={t("Vos modifications de ce produit seront perdues.")}
        confirmLabel={t("Quitter sans enregistrer")} cancelLabel={t("Rester")} confirmProps={{ "data-leave-confirm": true }}
        onConfirm={() => { if (leave) { release(); router.push(leave); } }}
      />
    </div>
  );
}
