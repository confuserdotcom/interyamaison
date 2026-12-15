"use client";
import Link from "next/link";
import { type ReactNode, useActionState } from "react";
import { FormField, cardLook, checkLook, fieldLook, legendLook, primaryLook } from "@/components/admin/ui";
import type { ShopSettings } from "@/lib/shop/settings";
import { paymentIds } from "@/lib/shop/settings";
import { OPTION_GROUPS, optionGroups } from "@/lib/shop/options";
import { dicts, shapeName } from "@/lib/site";
import { Alert } from "../../Alert";
import { type ShopState, saveShop } from "./actions";

const PAY: Record<string, string> = { cod: "À la livraison", card: "Carte en ligne (CMI)", transfer: "Virement bancaire", cashplus: "CashPlus", wafacash: "Wafacash", paypal: "PayPal (clients à l’étranger)", showroom: "Au showroom" };

const fr = dicts.fr;
const GROUP: Record<string, string> = { shape: "Formes", frame: "Cadres", glass: "Verres", led: "Éclairage" };
const optionLabel = (g: string, id: string): string =>
  g === "shape" ? shapeName(fr, id as Parameters<typeof shapeName>[1])
    : g === "frame" ? (id === "none" ? fr.studio.noFrame : fr.config.frames[id as keyof typeof fr.config.frames])
    : g === "glass" ? fr.config.glasses[id as keyof typeof fr.config.glasses]
    : fr.studio.leds[id as keyof typeof fr.studio.leds];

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

/**
 * The shop's settings, one card per subject (CON-75). One form and one save, kept in a bar
 * pinned to the bottom of the screen so a long page never hides the button.
 */
export function ShopForm({ s }: { s: ShopSettings }) {
  const [state, action, pending] = useActionState<ShopState, FormData>(saveShop, { seq: 0 });
  const zones = s.zones.map((z) => `${z.id} | ${z.name.fr} | ${z.name.en} | ${z.price} | ${z.days[0]} | ${z.days[1]} | ${z.hanging ? "oui" : "non"}`).join("\n");
  return (
    <form action={action} className="flex flex-col gap-4">
      <Section title="Paiement">
        <fieldset className="flex flex-col gap-1">
          <legend className={legend}>Moyens proposés au client</legend>
          <div className={checks}>
            {paymentIds.map((id) => <label key={id} className={check}><input type="checkbox" name={`pay_${id}`} defaultChecked={s.payments[id]} />{PAY[id]}</label>)}
          </div>
        </fieldset>
        <FormField label="Acompte sur mesure (%)" hint="Demandé avant fabrication de toute pièce sur mesure. Le reste se paie à la livraison." className="sm:max-w-60">
          <input name="deposit" type="number" inputMode="numeric" min={0} max={100} defaultValue={Math.round(s.depositPct * 100)} className={fieldLook} />
        </FormField>
      </Section>

      <Section title="Virement bancaire" hint="Affiché au client qui choisit le virement.">
        <div className={pair}>
          <FormField label="Titulaire"><input name="holder" defaultValue={s.bank.holder} className={fieldLook} /></FormField>
          <FormField label="Banque"><input name="bank" defaultValue={s.bank.bank} className={fieldLook} /></FormField>
        </div>
        <FormField label="RIB (24 chiffres)" hint="Sur l'attestation de RIB donnée par la banque, ou dans son application."><input name="rib" inputMode="numeric" defaultValue={s.bank.rib} className={`${fieldLook} tabular-nums`} /></FormField>
        <div className={pair}>
          <FormField label="IBAN" hint="Facultatif. Pour un client à l'étranger ; commence par MA."><input name="iban" defaultValue={s.bank.iban} className={`${fieldLook} tabular-nums`} /></FormField>
          <FormField label="SWIFT" hint="Facultatif. Le code de la banque pour l'étranger, 8 ou 11 lettres."><input name="swift" defaultValue={s.bank.swift} className={fieldLook} /></FormField>
        </div>
      </Section>

      <Section title="CashPlus / Wafacash et PayPal">
        <div className={pair}>
          <FormField label="Bénéficiaire"><input name="tname" defaultValue={s.transfer.name} className={fieldLook} /></FormField>
          <FormField label="Ville"><input name="tcity" defaultValue={s.transfer.city} className={fieldLook} /></FormField>
        </div>
        <input type="hidden" name="tcin" defaultValue={s.transfer.cin} />
        <div className={pair}>
          <FormField label="Lien PayPal.me" hint="Le client y paie le montant en euros."><input name="paypal" type="url" placeholder="https://paypal.me/interya" defaultValue={s.paypal.link} className={fieldLook} /></FormField>
          <FormField label="1 € = … DH" hint="Pour PayPal : le total en dirhams est divisé par ce taux, arrondi à l'euro au-dessus."><input name="eurRate" type="number" inputMode="decimal" step="0.01" defaultValue={s.paypal.eurRate} className={fieldLook} /></FormField>
        </div>
      </Section>

      <Section title="Livraison">
        <FormField label="Zones" hint="Une ligne par zone : id | nom FR | nom EN | prix DH | jours min | jours max | pose incluse (oui/non). La zone « abroad » est sur devis.">
          <textarea name="zones" rows={5} defaultValue={zones} className={`${fieldLook} py-2 font-mono text-sm! leading-relaxed`} />
        </FormField>
        <FormField label="Supplément verre hors zone de pose (DH)" hint="Ajouté à la livraison d'une pièce en verre hors des villes où l'atelier pose : emballage renforcé." className="sm:max-w-60">
          <input name="fragileExtra" type="number" inputMode="numeric" defaultValue={s.fragileExtra} className={fieldLook} />
        </FormField>
      </Section>

      <Section title="Promesses affichées" hint="Écrites sur le site, à côté du bouton de commande.">
        <div className={pair}>
          <FormField label="Rappel sous (heures)" hint="Le site promet un appel dans ce délai pour confirmer la commande."><input name="callback" type="number" inputMode="numeric" defaultValue={s.promise.callbackHours} className={fieldLook} /></FormField>
          <FormField label="Garantie (années)" hint="Écrite sur le site, sur la commande et dans les réponses de l’assistant."><input name="guarantee" type="number" inputMode="numeric" defaultValue={s.promise.guaranteeYears} className={fieldLook} /></FormField>
        </div>
        <input type="hidden" name="returns" defaultValue={s.promise.returnDays} />
      </Section>

      <Section title="Configurateur" data-options
        hint="Décochez un choix qui ne peut pas être fabriqué pour le moment (rupture, matière absente). Il disparaît du configurateur ; un lien partagé qui l’utilise passe au premier choix encore proposé. Gardez au moins un choix par groupe.">
        {optionGroups.map((g) => (
          <fieldset key={g} className="flex flex-col gap-1">
            <legend className={legend}>{GROUP[g]}</legend>
            <div className={checks}>
              {(OPTION_GROUPS[g] as readonly string[]).map((id) => (
                <label key={id} className={check}><input type="checkbox" name={`on_${g}_${id}`} defaultChecked={!(s.off[g] as readonly string[]).includes(id)} />{optionLabel(g, id)}</label>
              ))}
            </div>
          </fieldset>
        ))}
      </Section>

      <Section title="Tarifs du sur-mesure"
        hint={<>Les prix estimés du configurateur 3D se changent dans <Link className="font-medium text-[var(--color-text-primary)]! underline underline-offset-2" href="/admin/boutique/prix">Prix</Link> : un champ clair par tarif, des exemples avant et après, et un historique pour revenir en arrière.</>} />

      {/* the answer sits next to the button, so it is seen wherever the person scrolled to */}
      <div className="sticky bottom-[calc(var(--adm-tabbar-h,0px)+env(safe-area-inset-bottom))] z-10 -mx-1 flex flex-col gap-2 border-t border-[var(--color-border)] bg-[var(--color-background-surface)] px-1 py-3 sm:flex-row sm:items-center sm:justify-end"
        aria-live="polite">
        {state.error && <Alert kind="bad">{state.error}</Alert>}
        {state.ok && !pending && <Alert kind="ok">{state.ok}</Alert>}
        <button className={`${primaryLook} max-sm:w-full`} disabled={pending} data-shop-save>{pending ? "Enregistrement…" : "Enregistrer"}</button>
      </div>
    </form>
  );
}
