"use client";
import { useT } from "@/app/admin/Providers";
import Link from "next/link";
import { type ReactNode, startTransition, useActionState } from "react";
import { FormField, cardLook, checkLook, fieldLook, legendLook, primaryLook } from "@/components/admin/ui";
import type { ShopSettings } from "@/lib/shop/settings";
import { paymentIds } from "@/lib/shop/settings";
import { OPTION_GROUPS, type OptionGroup, isRetired, optionGroups } from "@/lib/shop/options";
import { wallWords } from "@/lib/boiserie";
import { fr } from "@/lib/admin/i18n/core";
import { dicts, shapeName } from "@/lib/site";
import { Alert } from "../../Alert";
import { type ShopState, saveShop } from "./actions";
import { ZonesEditor } from "./ZonesEditor";

const PAY: Record<string, string> = { cod: fr("À la livraison"), card: fr("Carte en ligne (CMI)"), transfer: fr("Virement bancaire"), cashplus: "CashPlus", wafacash: "Wafacash", paypal: fr("PayPal (clients à l’étranger)"), showroom: fr("Au showroom") };

const GROUP: Record<OptionGroup, string> = {
  shape: fr("Formes"), frame: fr("Cadres"), glass: fr("Verres"), led: fr("Éclairage"),
  wallWork: fr("Ouvrages"), wallPanel: fr("Styles"), wallMaterial: fr("Matières"), wallWood: fr("Finitions"), wallStorage: fr("Rangements"), wallOpening: fr("Ouvertures"),
};
const wallGroups = optionGroups.filter((g) => g.startsWith("wall")), mirrorGroups = optionGroups.filter((g) => !g.startsWith("wall"));
/** an option's name as the site says it, in the admin's language (the site has both) */
const optionLabel = (g: OptionGroup, id: string, lang: keyof typeof dicts): string => {
  const d = dicts[lang], w = wallWords(lang);
  const wall: Partial<Record<OptionGroup, Record<string, string>>> = { wallWork: w.works, wallPanel: w.panels, wallMaterial: w.materials, wallWood: w.woods, wallStorage: w.storage, wallOpening: w.openings };
  if (wall[g]) return wall[g][id];
  return g === "shape" ? shapeName(d, id as Parameters<typeof shapeName>[1])
    : g === "frame" ? (id === "none" ? d.studio.noFrame : d.config.frames[id as keyof typeof d.config.frames])
    : g === "glass" ? d.config.glasses[id as keyof typeof d.config.glasses]
    : d.studio.leds[id as keyof typeof d.studio.leds];
};

const pair = "grid gap-4 sm:grid-cols-2";
const check = checkLook;
const legend = legendLook;
const checks = "grid grid-cols-1 gap-x-2 sm:grid-cols-2 lg:grid-cols-3";

function Section({ title, hint, children, ...rest }: { title: string; hint?: ReactNode; children?: ReactNode } & Record<`data-${string}`, string | boolean>) {
  return (
    <section className={cardLook} {...rest}>
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {hint && <p className="text-sm text-[var(--color-text-secondary)]">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** one switch per choice, ticked when the site offers it */
function Choices({ s, groups }: { s: ShopSettings; groups: OptionGroup[] }) {
  const t = useT();
  return (
    <>
      {groups.map((g) => (
        <fieldset key={g} className="flex flex-col gap-1">
          <legend className={legend}>{t(GROUP[g])}</legend>
          <div className={checks}>
            {(OPTION_GROUPS[g] as readonly string[]).filter((id) => !isRetired(g, id)).map((id) => (
              <label key={id} className={check}><input type="checkbox" name={`on_${g}_${id}`} defaultChecked={!(s.off[g] as readonly string[]).includes(id)} />{optionLabel(g, id, t.lang)}</label>
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}

/**
 * The shop's settings, one card per subject (CON-75). One form and one save, kept in a bar
 * pinned to the bottom of the screen so a long page never hides the button.
 */
export function ShopForm({ s }: { s: ShopSettings }) {
  const t = useT();
  const [state, action, pending] = useActionState<ShopState, FormData>(saveShop, { seq: 0 });
  return (
    // Sent from onSubmit, not `action`: React empties a form after an action runs, so a refusal
    // would wipe what was typed (a new zone's name, a changed price). Here every field stays.
    <form
      onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => action(f)); }}
      className="flex flex-col gap-4"
    >
      <Section title={t("Paiement")}>
        <fieldset className="flex flex-col gap-1">
          <legend className={legend}>{t("Moyens proposés au client")}</legend>
          <div className={checks}>
            {paymentIds.map((id) => <label key={id} className={check}><input type="checkbox" name={`pay_${id}`} defaultChecked={s.payments[id]} />{t(PAY[id])}</label>)}
          </div>
        </fieldset>
        <FormField label={t("Acompte sur mesure (%)")} hint={t("Demandé avant fabrication de toute pièce sur mesure. Le reste se paie à la livraison.")} className="sm:max-w-60">
          <input name="deposit" type="number" inputMode="numeric" min={0} max={100} defaultValue={Math.round(s.depositPct * 100)} className={fieldLook} />
        </FormField>
      </Section>

      <Section title={t("Virement bancaire")} hint={t("Affiché au client qui choisit le virement.")}>
        <div className={pair}>
          <FormField label={t("Titulaire")}><input name="holder" defaultValue={s.bank.holder} className={fieldLook} /></FormField>
          <FormField label={t("Banque")}><input name="bank" defaultValue={s.bank.bank} className={fieldLook} /></FormField>
        </div>
        <FormField label={t("RIB (24 chiffres)")} hint={t("Sur l'attestation de RIB donnée par la banque, ou dans son application.")}><input name="rib" inputMode="numeric" defaultValue={s.bank.rib} className={`${fieldLook} tabular-nums`} /></FormField>
        <div className={pair}>
          <FormField label={t("IBAN")} hint={t("Facultatif. Pour un client à l'étranger ; commence par MA.")}><input name="iban" defaultValue={s.bank.iban} className={`${fieldLook} tabular-nums`} /></FormField>
          <FormField label={t("SWIFT")} hint={t("Facultatif. Le code de la banque pour l'étranger, 8 ou 11 lettres.")}><input name="swift" defaultValue={s.bank.swift} className={fieldLook} /></FormField>
        </div>
      </Section>

      <Section title={t("CashPlus / Wafacash et PayPal")}>
        <div className={pair}>
          <FormField label={t("Bénéficiaire")}><input name="tname" defaultValue={s.transfer.name} className={fieldLook} /></FormField>
          <FormField label={t("Ville")}><input name="tcity" defaultValue={s.transfer.city} className={fieldLook} /></FormField>
        </div>
        <input type="hidden" name="tcin" defaultValue={s.transfer.cin} />
        <div className={pair}>
          <FormField label={t("Lien PayPal.me")} hint={t("Le client y paie le montant en euros.")}><input name="paypal" type="url" placeholder="https://paypal.me/interya" defaultValue={s.paypal.link} className={fieldLook} /></FormField>
          <FormField label={t("1 € = … DH")} hint={t("Pour PayPal : le total en dirhams est divisé par ce taux, arrondi à l'euro au-dessus.")}><input name="eurRate" type="number" inputMode="decimal" step="0.01" defaultValue={s.paypal.eurRate} className={fieldLook} /></FormField>
        </div>
      </Section>

      <Section title={t("Livraison")} hint={t("Les zones proposées au client à la commande, avec le délai de livraison en jours. Prix 0 : livraison offerte, ou sur devis pour l’étranger. Nom anglais vide : le nom français est repris.")}>
        {/* a new key once saved zones change, so a row just added picks up its stored code */}
        <ZonesEditor key={s.zones.map((z) => z.id).join()} zones={s.zones} />
        <FormField label={t("Supplément verre hors zone de pose (DH)")} hint={t("Ajouté à la livraison d'une pièce en verre hors des villes où l'atelier pose : emballage renforcé.")} className="sm:max-w-60">
          <input name="fragileExtra" type="number" inputMode="numeric" defaultValue={s.fragileExtra} className={fieldLook} />
        </FormField>
        <fieldset className="flex flex-col gap-3" data-large-rule>
          <legend className={legend}>{t("Grandes pièces")}</legend>
          <p className="text-sm text-[var(--color-text-secondary)]">{t("Ajouté à la livraison selon le plus grand côté, dans toutes les zones, Oujda compris. Le papier peint n’est jamais concerné. Une grande pièce en verre paie le plus élevé de ce supplément et du supplément verre, jamais les deux. 0 % : pas de supplément.")}</p>
          <div className={pair}>
            <FormField label={t("Au-dessus de (cm)")}><input name="largeOver" type="number" inputMode="numeric" min={1} defaultValue={s.large.over} className={fieldLook} /></FormField>
            <FormField label={t("En plus (% du prix)")}><input name="largePct" type="number" inputMode="decimal" min={0} max={100} step="0.5" defaultValue={Math.round(s.large.pct * 1000) / 10} className={fieldLook} /></FormField>
            <FormField label={t("Très grande, au-dessus de (cm)")}><input name="largeOverMore" type="number" inputMode="numeric" min={1} defaultValue={s.large.overMore} className={fieldLook} /></FormField>
            <FormField label={t("En plus, très grande (% du prix)")}><input name="largePctMore" type="number" inputMode="decimal" min={0} max={100} step="0.5" defaultValue={Math.round(s.large.pctMore * 1000) / 10} className={fieldLook} /></FormField>
          </div>
        </fieldset>
      </Section>

      <Section title={t("Promesses affichées")} hint={t("Écrites sur le site, à côté du bouton de commande.")}>
        <div className={pair}>
          <FormField label={t("Rappel sous (heures)")} hint={t("Le site promet un appel dans ce délai pour confirmer la commande.")}><input name="callback" type="number" inputMode="numeric" defaultValue={s.promise.callbackHours} className={fieldLook} /></FormField>
          <FormField label={t("Garantie (années)")} hint={t("Écrite sur le site, sur la commande et dans les réponses de l’assistant.")}><input name="guarantee" type="number" inputMode="numeric" defaultValue={s.promise.guaranteeYears} className={fieldLook} /></FormField>
        </div>
        <input type="hidden" name="returns" defaultValue={s.promise.returnDays} />
      </Section>

      <Section title={t("Configurateur")} data-options
        hint={t("Décochez un choix qui ne peut pas être fabriqué pour le moment (rupture, matière absente). Il disparaît du configurateur ; un lien partagé qui l’utilise passe au premier choix encore proposé. Gardez au moins un choix par groupe.")}>
        <Choices s={s} groups={mirrorGroups} />
      </Section>

      <Section title={t("Votre mur, en bois")} data-options-wall
        hint={t("Décochez ce que l’atelier ne fait pas, ou pas pour le moment. Le choix disparaît de la page d’accueil et de la page Boiserie. Gardez au moins un choix par groupe.")}>
        <Choices s={s} groups={wallGroups} />
      </Section>

      <Section title={t("Tarifs du sur-mesure")}
        hint={<>{t("Les prix estimés du configurateur 3D se changent dans")} <Link className="font-medium text-[var(--color-text-primary)]! underline underline-offset-2" href="/admin/boutique/prix">{t("Tarifs")}</Link>{t(" : un champ clair par tarif, des exemples avant et après, et un historique pour revenir en arrière.")}</>} />

      {/* the answer sits next to the button, so it is seen wherever the person scrolled to */}
      <div className="sticky bottom-[calc(var(--adm-tabbar-h,0px)+env(safe-area-inset-bottom))] z-10 -mx-1 flex flex-col gap-2 border-t border-[var(--color-border)] bg-[var(--color-background-surface)] px-1 py-3 sm:flex-row sm:items-center sm:justify-end"
        aria-live="polite">
        {state.error && <Alert kind="bad">{t(state.error)}</Alert>}
        {state.ok && !pending && <Alert kind="ok">{t(state.ok)}</Alert>}

        <button className={`${primaryLook} max-sm:w-full`} disabled={pending} data-shop-save>{pending ? t("Enregistrement…") : t("Enregistrer")}</button>
      </div>
    </form>
  );
}
