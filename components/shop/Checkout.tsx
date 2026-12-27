"use client";
import {
  Banknote, CalendarDays, CreditCard, Globe, KeyRound, Landmark, Lock, type LucideIcon, MapPin,
  MessageCircle, MessageSquareText, Phone, Store, Truck, UserRound, Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { track } from "@vercel/analytics";
import { type PlaceResult, placeOrder, saveAbandoned } from "@/app/[lang]/commande/actions";
import { type ContactField, RETURNING, type Returning, contactErrors, readReturning, returningJson } from "@/lib/shop/checkoutFields";
import { cartWords } from "@/lib/shop/copy/cart";
import { checkoutWords } from "@/lib/shop/copy/checkout";
import { payWords } from "@/lib/shop/copy/pay";
import { PayGuide } from "./PayGuide";
import { deliveryFor } from "@/lib/shop/delivery";
import { allowedPayments, totals } from "@/lib/shop/order";
import { mad } from "@/lib/shop/money";
import { type PaymentId, type ShopSettings, paymentIds } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";
import { cartSlotLine } from "@/lib/shop/nextSlot";
import { cart, useCart } from "./cart";
import { useLivePrices } from "./livePrices";
import type { Priced } from "@/lib/shop/pricing";
import { CartView, EmptyOrder, LineList, WaLinked, showGone } from "./CartView";

export const SNAPSHOT = "interya-last-order";

type Err = Partial<Record<ContactField | "lines" | "server" | "payment" | "zone" | "gone" | "rate" | "unsaved" | "raised", true>>;
type Values = Record<ContactField, string>;

// one picture per way to pay, so the list reads at a glance
const PAY_ICON: Record<PaymentId, LucideIcon> = {
  cod: Banknote, card: CreditCard, transfer: Landmark, cashplus: Store, wafacash: Store, paypal: Globe, showroom: MapPin,
};
const ic = { "aria-hidden": true, strokeWidth: 1.5 } as const;

const BLANK: Values = { name: "", phone: "", email: "", city: "Oujda", address: "" };

// the returning client's details, read after hydration so the server and the first paint agree
const noSub = () => () => {};
const readKept = () => { try { return localStorage.getItem(RETURNING); } catch { return null; } };

/**
 * The checkout (CON-225): one calm page, phone first. Fields are checked with the server's own
 * rules when the client leaves them, then as they type; a returning client finds their details
 * filled in (this device only); the card choice says plainly what happens at the CMI. Prices come
 * from useLivePrices and totals(), never computed here.
 */
export function Checkout({ lang, s, products, unreadable = false, whatsapp, phone, slot = null }: { lang: Locale; s: ShopSettings; products: Priced[]; unreadable?: boolean; whatsapp: string | null; phone: string | null; /** the slot sentence for made-to-order pieces, worked out on the server (CON-388) */ slot?: string | null }) {
  const t = { cart: cartWords[lang], checkout: checkoutWords[lang], pay: payWords[lang] };
  const c = t.checkout;
  // priced as the server will price them, promotion included (CON-81)
  const lines = useLivePrices(useCart(), products, s.rates, lang);
  const [zone, setZone] = useState(s.zones[0].id);
  // a line no longer sold is shown, never added up, and the order waits until it is removed (CON-106)
  const sold = useMemo(() => lines.filter((l) => !l.gone), [lines]);
  const gone = lines.length - sold.length;
  const tot = useMemo(() => totals(sold, zone, s), [sold, zone, s]);
  const allowed = allowedPayments(s, tot.custom, zone);
  const slotNote = cartSlotLine(slot, sold);
  const [payment, setPayment] = useState<PaymentId>("cod");
  const pay = allowed.includes(payment) ? payment : allowed[0];
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState<Err>({});
  const [forgot, setForgot] = useState(false);
  const kept = useSyncExternalStore(noSub, readKept, () => null);
  const known = forgot ? null : readReturning(kept);
  const started = useRef(false);
  // one key per attempt, kept while the order is unchanged: a second tap after a lost answer is
  // the same attempt, and the server stores it once (CON-393)
  const attempt = useRef<{ sig: string; key?: string } | null>(null);
  const router = useRouter();
  // the order costs more than this page was showing: the client agrees to the new total before it is
  // sent (CON-420). Kept for the order it was said about: another area or quantity starts afresh.
  const [raised, setRaised] = useState<{ from: number; to: number; about: string } | null>(null);
  const about = JSON.stringify([zone, sold.map((l) => [l.id, l.qty])]);
  // the page's own prices follow a moment later: it shows the old total, then the new one
  const up = raised?.about === about && (tot.total === raised.from || tot.total === raised.to) ? raised : null;
  const raisedNote = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!raised) return;
    // on a phone the summary is under the fields: bring the new total into view, clear of the bottom bar
    raisedNote.current?.scrollIntoView({ block: "center" });
    raisedNote.current?.focus({ preventScroll: true });
  }, [raised]);

  if (!lines.length) {
    return <EmptyOrder lang={lang} />;
  }

  // the catalogue did not answer: no form to fill in vain, the cart with a "try again" (CON-279)
  if (unreadable) return <CartView lang={lang} products={products} rates={s.rates} delivery={s} unreadable whatsapp={whatsapp} />;

  // nothing left to order: the cart itself, with what to remove
  if (!sold.length) return <CartView lang={lang} products={products} rates={s.rates} delivery={s} />;

  const zoneObj = s.zones.find((z) => z.id === zone)!;
  // each area's price for these pieces, so the one picked is the one charged (CON-299)
  const priceAt = (z: ShopSettings["zones"][number]) => deliveryFor(sold, z, s).amount;
  const card = pay === "card";
  const nowAmount = tot.deposit > 0 ? tot.deposit : tot.total;

  const notYou = () => {
    try { localStorage.removeItem(RETURNING); } catch { /* nothing kept */ }
    setForgot(true);
  };

  const submit = async (v: Values, remember: boolean, website: string, note: string) => {
    if (gone) return showGone();
    const input = { lines, zone, payment: pay, lang, ...v, note, website: website || undefined, seen: up ? up.to : tot.total };
    const sig = JSON.stringify(input);
    // randomUUID needs a secure page (https, localhost); elsewhere the order simply has no key
    if (attempt.current?.sig !== sig) attempt.current = { sig, key: globalThis.crypto?.randomUUID?.() };
    setBusy(true);
    const r: PlaceResult = await placeOrder({ ...input, key: attempt.current.key }).catch(() => ({ ok: false as const, errors: { server: true as const } }));
    if (!r.ok) {
      setServerErr(r.errors);
      // sold when this page was opened, not any more: read the catalogue again so the line is marked
      if (r.errors.gone || r.errors.raised) router.refresh();
      setRaised(r.errors.raised && r.total !== undefined ? { from: input.seen, to: r.total, about } : null);
      setBusy(false);
      return;
    }
    try {
      if (remember) localStorage.setItem(RETURNING, returningJson(v as Returning));
      else localStorage.removeItem(RETURNING);
    } catch { /* a private window keeps nothing */ }
    try { sessionStorage.setItem(SNAPSHOT, JSON.stringify({ ...r, name: v.name, zone })); } catch { /* the page still shows the essentials */ }
    track("order_submit", { value: r.totals.total, payment: r.payment, custom: r.totals.custom });
    cart.clear();
    router.push(`/${lang}/commande/${r.ref}`);
  };

  const sendLabel = busy ? c.sending : up ? c.confirmRaised(mad(up.to, lang)) : card ? `${c.submitCard} · ${mad(nowAmount, lang)}` : c.submit;
  const shownErr = serverErr.rate || serverErr.server || serverErr.lines || (serverErr.gone && !gone) || serverErr.unsaved;

  return (
    <>
    {slotNote && <p className="buy-note next-slot" data-next-slot>{slotNote}</p>}
    <Form key={known ? "known" : "new"} initial={known ? { ...known, email: "" } : BLANK} known={!!known} lang={lang} busy={busy} onSend={submit}
      onStart={() => { if (!started.current) { started.current = true; track("checkout_start", { value: tot.total }); } }}
      onPhone={(p, name) => saveAbandoned({ phone: p, name, summary: sold.map((l) => `${l.qty} × ${l.title} (${l.detail})`).join("; ") }).catch(() => {})}
      notYou={notYou} serverErr={serverErr} card={card}
      middle={<>
        <fieldset className="co-block">
          <legend className="co-title"><Truck {...ic} className="co-title-ic" />{c.zone}</legend>
          <div className="pay-cards">
            {s.zones.map((z) => (
              <label key={z.id} className="pay-card">
                <input type="radio" name="zone" aria-labelledby={`zone-name-${z.id}`} aria-describedby={`zone-info-${z.id}`} value={z.id} checked={zone === z.id} onChange={() => setZone(z.id)} />
                <span><b id={`zone-name-${z.id}`}>{z.name[lang]}</b><i id={`zone-info-${z.id}`}>{z.id === "abroad" ? t.cart.quoted : priceAt(z) ? mad(priceAt(z), lang) : t.cart.free} · {z.days[0]}–{z.days[1]} {lang === "fr" ? "j" : "d"}</i></span>
              </label>
            ))}
          </div>
          {serverErr.zone && <p className="form-error" role="alert">{c.errors.zone}</p>}
        </fieldset>

        <fieldset className="co-block">
          <legend className="co-title"><Wallet {...ic} className="co-title-ic" />{c.pay}</legend>
          {tot.custom && <p className="co-note">{c.codDisabled}</p>}
          {/* the way chosen went away with the delivery area: said, never swapped in silence (CON-291) */}
          <p className="co-note" role="status" data-pay-moved={payment === "showroom" && pay !== payment ? pay : undefined}>{payment === "showroom" && pay !== payment ? c.payMoved(t.pay[pay].t) : ""}</p>
          <div className="pay-cards pay-cards--side">
            {paymentIds.filter((id) => s.payments[id]).map((id) => {
              const ok = allowed.includes(id);
              const Icon = PAY_ICON[id];
              return (
                <label key={id} className="pay-card" data-off={!ok || undefined} data-pay={id}>
                  <input type="radio" name="payment" aria-labelledby={`pay-name-${id}`} aria-describedby={`pay-info-${id}`} value={id} checked={pay === id} disabled={!ok} onChange={() => setPayment(id)} />
                  <span><Icon {...ic} className="pay-ic" /><b id={`pay-name-${id}`}>{t.pay[id].t}</b><i id={`pay-info-${id}`}>{id === "showroom" && !ok ? c.showroomOff : t.pay[id].d}</i></span>
                </label>
              );
            })}
          </div>
          <PayGuide id={pay} lang={lang} open={false} facts={{ amount: mad(nowAmount, lang), callbackHours: s.promise.callbackHours }} />
          {card && (
            <section className="co-card" aria-labelledby="co-card-h" data-card-step>
              <h3 id="co-card-h" className="co-card-title"><Lock {...ic} className="inline-ic" /> {c.card.title}</h3>
              <p>{c.card.cmi}</p>
              {/* where the card details go: not on this page, by design (CMI 3D Pay Hosting) */}
              <p className="co-card-lead">{c.card.fields}</p>
              <ul className="co-card-list">
                <li><CreditCard {...ic} />{c.card.number}</li>
                <li><CalendarDays {...ic} />{c.card.expiry}</li>
                <li><KeyRound {...ic} />{c.card.cvv}</li>
                <li><MessageSquareText {...ic} />{c.card.sms}</li>
              </ul>
              <p className="co-card-now">{tot.deposit > 0 ? c.card.deposit(mad(tot.deposit, lang), mad(tot.balance, lang)) : c.card.full(mad(tot.total, lang))}</p>
              <CardMarks label={c.card.marks} />
              {allowed.some((id) => id !== "card") && <p className="co-note">{c.card.other}</p>}
            </section>
          )}
          {serverErr.payment && <p className="form-error">{c.errors.server}</p>}
        </fieldset>
      </>}
      aside={<>
        <h2 className="sum-title">{c.summary}</h2>
        <LineList lines={lines} lang={lang} editable={false} onDrop={() => setServerErr({})} />
        <dl>
          <div><dt>{t.cart.subtotal}</dt><dd>{mad(tot.subtotal, lang)}</dd></div>
          <div><dt>{t.cart.delivery}</dt><dd>{zoneObj.id === "abroad" ? t.cart.quoted : tot.delivery ? mad(tot.delivery, lang) : t.cart.free}</dd></div>
          <div className="sum-total"><dt>{t.cart.total}</dt><dd data-total={tot.total}>{tot.estimate ? "≈ " : ""}{mad(tot.total, lang)}</dd></div>
          {tot.deposit > 0 && (
            <>
              <div className="sum-dep"><dt>{t.cart.deposit} ({Math.round(s.depositPct * 100)} %)</dt><dd>{mad(tot.deposit, lang)}</dd></div>
              <div><dt>{t.cart.balance}</dt><dd>{mad(tot.balance, lang)}</dd></div>
            </>
          )}
        </dl>
        {!!tot.large && <p className="sum-note" data-large={tot.large}>{t.cart.large(s.large.over, mad(tot.large, lang))}</p>}
        {tot.estimate && <p className="sum-note">{t.cart.estimateNote}</p>}
        {shownErr && (
          <p className="form-error" role="alert"><WaLinked text={serverErr.rate ? c.errors.rate : serverErr.gone ? c.errors.gone : serverErr.lines ? c.errors.lines : serverErr.unsaved ? c.errors.unsaved : c.errors.server} href={whatsapp} /></p>
        )}
        {up && <p className="form-error" role="alert" tabIndex={-1} ref={raisedNote} data-raised={up.to}>{c.raised(mad(up.to, lang), mad(up.from, lang))}</p>}
        {gone > 0 && <p className="form-error" role="status">{t.cart.goneNote(gone)}</p>}
        {gone > 0
          ? <button type="button" className="btn btn--primary co-send" onClick={showGone}>{t.cart.goneShow}</button>
          : <button className="btn btn--primary co-send" disabled={busy}>{sendLabel}</button>}
        <p className="sum-note">{card ? c.cardAfter : c.noCharge}</p>
        <Help lang={lang} whatsapp={whatsapp} phone={phone} />
      </>}
      bar={<>
        {/* With a card, the bar shows what the bank is asked for now, not the whole order. */}
        <p className="co-bar-total">{card
          ? <><span>{c.nowBar}</span><b>{mad(nowAmount, lang)}</b></>
          : <><span>{c.totalBar}</span><b>{tot.estimate ? "≈ " : ""}{mad(tot.total, lang)}</b></>}</p>
        {gone > 0
          ? <button type="button" className="btn btn--primary" onClick={showGone}>{t.cart.goneShow}</button>
          : <button className="btn btn--primary" disabled={busy}>{busy ? c.sending : up ? c.confirmRaised(mad(up.to, lang)) : card ? c.submitCard : c.submit}</button>}
      </>}
    />
    </>
  );
}

/**
 * The form and the client's details. Keyed by whether details were kept on this device, so "Not
 * you?" starts again from empty fields. A field shows its error once the client has left it (or
 * pressed send), and then follows what they type.
 */
function Form({ initial, known, lang, busy, card, onSend, onStart, onPhone, notYou, serverErr, middle, aside, bar }: {
  initial: Values; known: boolean; lang: Locale; busy: boolean; card: boolean; serverErr: Err;
  onSend: (v: Values, remember: boolean, website: string, note: string) => void;
  onStart: () => void; onPhone: (phone: string, name: string) => void; notYou: () => void;
  middle: React.ReactNode; aside: React.ReactNode; bar: React.ReactNode;
}) {
  const c = checkoutWords[lang];
  const [v, setV] = useState<Values>(initial);
  const [seen, setSeen] = useState<Partial<Record<ContactField, true>>>({});
  const savedPhone = useRef("");
  const errs = contactErrors(v);
  const show = (f: ContactField) => !!((seen[f] && errs[f]) || serverErr[f]);

  const field = (f: ContactField) => ({
    name: f, value: v[f], "aria-labelledby": `co-label-${f}`,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [f]: e.target.value })),
    onBlur: () => setSeen((x) => (x[f] ? x : { ...x, [f]: true })),
    "aria-invalid": show(f) || undefined,
    "aria-describedby": show(f) ? `co-err-${f}` : undefined,
  });
  const error = (f: ContactField) => show(f) && <em className="form-error" id={`co-err-${f}`}>{c.errors[f]}</em>;

  const send = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    if (Object.keys(errs).length) {
      setSeen({ name: true, phone: true, email: true, city: true, address: true });
      // the first wrong field takes the focus, so a screen reader reads its error next
      const first = (["name", "phone", "email", "city", "address"] as ContactField[]).find((k) => errs[k]);
      const input = e.currentTarget.elements.namedItem(first!) as HTMLInputElement | null;
      // Wait for the error description to be in the accessibility tree.
      requestAnimationFrame(() => input?.focus());
      return;
    }
    onSend(v, f.get("remember") === "on", String(f.get("website") ?? ""), String(f.get("note") ?? ""));
  };

  return (
    <form className="grid checkout" onSubmit={send} noValidate onFocus={onStart}>
      <div className="checkout-main">
        <Steps lang={lang} card={card} />
        <fieldset className="co-block">
          <legend className="co-title"><UserRound {...ic} className="co-title-ic" />{c.you}</legend>
          {known && <p className="co-known" role="status">{c.welcomeBack(initial.name.split(" ")[0])} <button type="button" className="link co-notyou" onClick={notYou}>{c.notYou}</button></p>}
          <div className="field-row">
            <label className="field"><span id="co-label-name">{c.name}</span><input {...field("name")} autoComplete="name" required />{error("name")}</label>
            <label className="field">
              <span id="co-label-phone">{c.phone}</span>
              <input {...field("phone")} type="tel" inputMode="tel" autoComplete="tel" required
                onBlur={(e) => {
                  setSeen((x) => (x.phone ? x : { ...x, phone: true }));
                  const p = e.currentTarget.value.trim();
                  if (!errs.phone && p !== savedPhone.current) { savedPhone.current = p; onPhone(p, v.name); }
                }} />
              {error("phone")}
            </label>
          </div>
          <div className="field-row">
            <label className="field"><span id="co-label-city">{c.city}</span><input {...field("city")} autoComplete="address-level2" required />{error("city")}</label>
            <label className="field"><span id="co-label-email">{c.email}</span><input {...field("email")} type="email" inputMode="email" autoComplete="email" />{error("email")}</label>
          </div>
          <label className="field"><span id="co-label-address">{c.address}</span><input {...field("address")} autoComplete="street-address" aria-describedby={show("address") ? "co-err-address" : "addr-help"} /><small id="addr-help">{c.addressHelp}</small>{error("address")}</label>
          <label className="co-remember"><input type="checkbox" name="remember" defaultChecked /> <span>{c.remember}</span></label>
        </fieldset>

        {middle}

        <label className="field"><span>{c.note}</span><textarea name="note" rows={2} maxLength={800} /></label>
        <input name="website" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
      </div>

      <aside className="checkout-sum">{aside}</aside>
      <div className="co-bar">{bar}</div>
    </form>
  );
}

/**
 * Where the client is, said truthfully: this page, then the CMI's card page only when paying by
 * card, then the confirmation. Without a card there is no payment page, so no such step.
 */
function Steps({ lang, card }: { lang: Locale; card: boolean }) {
  const c = checkoutWords[lang].steps;
  const steps = card ? [c.here, c.card, c.done] : [c.here, c.done];
  return (
    <ol className="co-steps" aria-label={c.label} data-steps={steps.length}>
      {steps.map((label, k) => (
        <li key={label} aria-current={k === 0 ? "step" : undefined}>
          <span className="co-step-n" aria-hidden="true">{k + 1}</span>
          <span>{label}{k === 0 && <span className="sr-only"> {c.now}</span>}</span>
        </li>
      ))}
    </ol>
  );
}

/** the cards the CMI takes, drawn in their own colours (Mastercard's circles, Visa's blue), plus the CMI */
function CardMarks({ label }: { label: string }) {
  return (
    <p className="co-card-marks">
      <span className="sr-only">{label} : Visa, Mastercard, CMI</span>
      <span className="co-mark co-mark--visa" aria-hidden="true">VISA</span>
      <span className="co-mark" aria-hidden="true">
        <svg viewBox="0 0 38 24" width="34" height="22" focusable="false">
          <circle cx="15" cy="12" r="8" fill="#EB001B" />
          <circle cx="23" cy="12" r="8" fill="#F79E1B" />
          <path d="M19 5.07A8 8 0 0 1 19 18.93A8 8 0 0 1 19 5.07Z" fill="#FF5F00" />
        </svg>
      </span>
      <span className="co-mark co-mark--cmi" aria-hidden="true">CMI</span>
    </p>
  );
}

/** a real person nearby: the atelier's WhatsApp and phone, next to the send button */
function Help({ lang, whatsapp, phone }: { lang: Locale; whatsapp: string | null; phone: string | null }) {
  const c = checkoutWords[lang];
  if (!whatsapp && !phone) return null;
  return (
    <div className="co-help">
      <p>{c.help}</p>
      <p className="co-help-links">
        {whatsapp && <a className="link" href={whatsapp}><MessageCircle aria-hidden="true" strokeWidth={1.5} className="inline-ic" /> {c.helpWa}</a>}
        {phone && <a className="link" href={`tel:${phone.replace(/[^\d+]/g, "")}`}><Phone aria-hidden="true" strokeWidth={1.5} className="inline-ic" /> {c.helpCall(phone)}</a>}
      </p>
    </div>
  );
}
