"use client";
import { useActionState } from "react";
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

export function ShopForm({ s }: { s: ShopSettings }) {
  const [state, action, pending] = useActionState<ShopState, FormData>(saveShop, { seq: 0 });
  const zones = s.zones.map((z) => `${z.id} | ${z.name.fr} | ${z.name.en} | ${z.price} | ${z.days[0]} | ${z.days[1]} | ${z.hanging ? "oui" : "non"}`).join("\n");
  return (
    <form action={action} className="stack">
      <section className="card stack">
        <h2>Paiement</h2>
        <div className="row">{paymentIds.map((id) => <label key={id} className="row"><input type="checkbox" name={`pay_${id}`} defaultChecked={s.payments[id]} /> {PAY[id]}</label>)}</div>
        <div className="field"><label className="label" htmlFor="deposit">Acompte sur mesure (%)</label><p className="help">Demandé avant fabrication de toute pièce sur mesure. Le reste se paie à la livraison.</p><input id="deposit" name="deposit" type="number" min={0} max={100} defaultValue={Math.round(s.depositPct * 100)} /></div>
      </section>
      <section className="card stack">
        <h2>Virement bancaire</h2>
        <div className="grid-2">
          <div className="field"><label className="label" htmlFor="holder">Titulaire</label><input id="holder" name="holder" defaultValue={s.bank.holder} /></div>
          <div className="field"><label className="label" htmlFor="bank">Banque</label><input id="bank" name="bank" defaultValue={s.bank.bank} /></div>
        </div>
        <div className="field"><label className="label" htmlFor="rib">RIB (24 chiffres)</label><input id="rib" name="rib" defaultValue={s.bank.rib} /></div>
        <div className="grid-2">
          <div className="field"><label className="label" htmlFor="iban">IBAN</label><input id="iban" name="iban" defaultValue={s.bank.iban} /></div>
          <div className="field"><label className="label" htmlFor="swift">SWIFT</label><input id="swift" name="swift" defaultValue={s.bank.swift} /></div>
        </div>
      </section>
      <section className="card stack">
        <h2>CashPlus / Wafacash et PayPal</h2>
        <div className="grid-2">
          <div className="field"><label className="label" htmlFor="tname">Bénéficiaire</label><input id="tname" name="tname" defaultValue={s.transfer.name} /></div>
          <div className="field"><label className="label" htmlFor="tcity">Ville</label><input id="tcity" name="tcity" defaultValue={s.transfer.city} /></div>
        </div>
        <input type="hidden" name="tcin" defaultValue={s.transfer.cin} />
        <div className="grid-2">
          <div className="field"><label className="label" htmlFor="paypal">Lien PayPal.me</label><input id="paypal" name="paypal" placeholder="https://paypal.me/interya" defaultValue={s.paypal.link} /></div>
          <div className="field"><label className="label" htmlFor="eurRate">1 € = … DH</label><input id="eurRate" name="eurRate" type="number" step="0.01" defaultValue={s.paypal.eurRate} /></div>
        </div>
      </section>
      <section className="card stack">
        <h2>Livraison</h2>
        <div className="field"><label className="label" htmlFor="zones">Zones</label><p className="help">Une ligne par zone : id | nom FR | nom EN | prix DH | jours min | jours max | pose incluse (oui/non). La zone « abroad » est sur devis.</p><textarea id="zones" name="zones" rows={5} defaultValue={zones} /></div>
        <div className="field"><label className="label" htmlFor="fragileExtra">Supplément verre hors zone de pose (DH)</label><input id="fragileExtra" name="fragileExtra" type="number" defaultValue={s.fragileExtra} /></div>
      </section>
      <section className="card stack">
        <h2>Promesses affichées</h2>
        <div className="grid-2">
          <div className="field"><label className="label" htmlFor="callback">Rappel sous (heures)</label><input id="callback" name="callback" type="number" defaultValue={s.promise.callbackHours} /></div>
          <div className="field"><label className="label" htmlFor="guarantee">Garantie (années)</label><input id="guarantee" name="guarantee" type="number" defaultValue={s.promise.guaranteeYears} /></div>
        </div>
        <input type="hidden" name="returns" defaultValue={s.promise.returnDays} />
      </section>
      <section className="card stack" data-options>
        <h2>Configurateur</h2>
        <p className="help">Décochez un choix qui ne peut pas être fabriqué pour le moment (rupture, matière absente). Il disparaît du configurateur ; un lien partagé qui l’utilise passe au premier choix encore proposé. Gardez au moins un choix par groupe.</p>
        {optionGroups.map((g) => (
          <fieldset key={g} className="stack">
            <legend className="label">{GROUP[g]}</legend>
            <div className="row">
              {(OPTION_GROUPS[g] as readonly string[]).map((id) => (
                <label key={id} className="check"><input type="checkbox" name={`on_${g}_${id}`} defaultChecked={!(s.off[g] as readonly string[]).includes(id)} /> {optionLabel(g, id)}</label>
              ))}
            </div>
          </fieldset>
        ))}
      </section>
      <section className="card stack">
        <h2>Tarifs du sur-mesure</h2>
        <p className="help">Les prix estimés du configurateur 3D. En DH : m² de verre, mètre de cadre, mètre de tube néon, m² de bois ou de papier peint, minimums. « spread » = marge affichée autour de l’estimation (0.1 = ±10 %).</p>
        <textarea name="rates" rows={18} defaultValue={JSON.stringify(s.rates, null, 2)} style={{ fontFamily: "ui-monospace, monospace", fontSize: 13 }} />
      </section>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      <div className="savebar"><button className="btn" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</button></div>
    </form>
  );
}
