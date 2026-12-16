"use client";
import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { Btn } from "@/components/site/Btn";
import { placeOrder, saveAbandoned } from "@/app/[lang]/commande/actions";
import { shopCopy } from "@/lib/shop/copy";
import { allowedPayments, mad, totals } from "@/lib/shop/order";
import { type PaymentId, type ShopSettings, paymentIds } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";
import { cart, useCart } from "./cart";
import { useLivePrices } from "./livePrices";
import type { Priced } from "@/lib/shop/pricing";
import { LineList } from "./CartView";

export const SNAPSHOT = "interya-last-order";

type Err = Partial<Record<"name" | "phone" | "city" | "lines" | "server" | "payment" | "zone" | "gone" | "rate" | "unsaved", true>>;

export function Checkout({ lang, s, products, whatsapp }: { lang: Locale; s: ShopSettings; products: Priced[]; whatsapp: string | null }) {
  const t = shopCopy[lang];
  const c = t.checkout;
  // priced as the server will price them, promotion included (CON-81)
  const lines = useLivePrices(useCart(), products, s.rates, lang);
  const [zone, setZone] = useState(s.zones[0].id);
  const tot = useMemo(() => totals(lines, zone, s), [lines, zone, s]);
  const allowed = allowedPayments(s, tot.custom);
  const [payment, setPayment] = useState<PaymentId>("cod");
  const pay = allowed.includes(payment) ? payment : allowed[0];
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Err>({});
  const savedPhone = useRef("");
  const started = useRef(false);
  const router = useRouter();

  if (!lines.length) {
    return (
      <div className="cart-empty">
        <p className="h2">{t.cart.empty}</p>
        <Btn href={`/${lang}/catalogue`}>{t.cart.emptyCta}</Btn>
      </div>
    );
  }

  const zoneObj = s.zones.find((z) => z.id === zone)!;

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const input = {
      lines, zone, payment: pay, lang,
      name: String(f.get("name") ?? ""), phone: String(f.get("phone") ?? ""), email: String(f.get("email") ?? ""),
      city: String(f.get("city") ?? ""), address: String(f.get("address") ?? ""), note: String(f.get("note") ?? ""),
      website: String(f.get("website") ?? "") || undefined,
    };
    const local: Err = {};
    if (input.name.trim().length < 2) local.name = true;
    if (!/^\+?[\d\s.-]{8,20}$/.test(input.phone.trim())) local.phone = true;
    if (input.city.trim().length < 2) local.city = true;
    setErr(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    const r = await placeOrder(input).catch(() => ({ ok: false as const, errors: { server: true as const } }));
    if (!r.ok) {
      setErr(r.errors);
      setBusy(false);
      return;
    }
    try { sessionStorage.setItem(SNAPSHOT, JSON.stringify({ ...r, name: input.name, zone })); } catch { /* the page still shows the essentials */ }
    track("order_submit", { value: r.totals.total, payment: r.payment, custom: r.totals.custom });
    cart.clear();
    router.push(`/${lang}/commande/${r.ref}`);
  };

  return (
    <form className="grid checkout" onSubmit={submit} noValidate
      onFocus={() => { if (!started.current) { started.current = true; track("checkout_start", { value: tot.total }); } }}>
      <div className="checkout-main">
        <fieldset className="co-block">
          <legend className="co-title">{c.you}</legend>
          <div className="field-row">
            <label className="field"><span>{c.name}</span><input name="name" autoComplete="name" required aria-invalid={err.name || undefined} />{err.name && <em className="form-error" role="alert">{c.errors.name}</em>}</label>
            <label className="field">
              <span>{c.phone}</span>
              <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required aria-invalid={err.phone || undefined}
                onBlur={(e) => {
                  const v = e.currentTarget.value.trim();
                  if (/^\+?[\d\s.-]{8,20}$/.test(v) && v !== savedPhone.current) {
                    savedPhone.current = v;
                    saveAbandoned({ phone: v, name: (e.currentTarget.form?.elements.namedItem("name") as HTMLInputElement | null)?.value, summary: lines.map((l) => `${l.qty} × ${l.title} (${l.detail})`).join("; ") }).catch(() => {});
                  }
                }} />
              {err.phone && <em className="form-error" role="alert">{c.errors.phone}</em>}
            </label>
          </div>
          <div className="field-row">
            <label className="field"><span>{c.city}</span><input name="city" autoComplete="address-level2" defaultValue="Oujda" required aria-invalid={err.city || undefined} />{err.city && <em className="form-error" role="alert">{c.errors.city}</em>}</label>
            <label className="field"><span>{c.email}</span><input name="email" type="email" autoComplete="email" /></label>
          </div>
          <label className="field"><span>{c.address}</span><input name="address" autoComplete="street-address" aria-describedby="addr-help" /><small id="addr-help">{c.addressHelp}</small></label>
        </fieldset>

        <fieldset className="co-block">
          <legend className="co-title">{c.zone}</legend>
          <div className="pay-cards">
            {s.zones.map((z) => (
              <label key={z.id} className="pay-card">
                <input type="radio" name="zone" value={z.id} checked={zone === z.id} onChange={() => setZone(z.id)} />
                <span><b>{z.name[lang]}</b><i>{z.id === "abroad" ? t.cart.quoted : z.price ? mad(z.price, lang) : t.cart.free} · {z.days[0]}–{z.days[1]} {lang === "fr" ? "j" : "d"}</i></span>
              </label>
            ))}
          </div>
          {err.zone && <p className="form-error" role="alert">{c.errors.zone}</p>}
        </fieldset>

        <fieldset className="co-block">
          <legend className="co-title">{c.pay}</legend>
          {tot.custom && <p className="co-note">{c.codDisabled}</p>}
          <div className="pay-cards">
            {paymentIds.filter((id) => s.payments[id]).map((id) => {
              const ok = allowed.includes(id);
              return (
                <label key={id} className="pay-card" data-off={!ok || undefined}>
                  <input type="radio" name="payment" value={id} checked={pay === id} disabled={!ok} onChange={() => setPayment(id)} />
                  <span><b>{t.pay[id].t}</b><i>{t.pay[id].d}</i></span>
                </label>
              );
            })}
          </div>
          {pay === "card" && <p className="co-note"><Lock aria-hidden="true" strokeWidth={1.25} className="inline-ic" /> {c.secure}</p>}
          {err.payment && <p className="form-error">{c.errors.server}</p>}
        </fieldset>

        <label className="field"><span>{c.note}</span><textarea name="note" rows={2} /></label>
        <input name="website" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
      </div>

      <aside className="checkout-sum">
        <h2 className="sum-title">{c.summary}</h2>
        <LineList lines={lines} lang={lang} editable={false} />
        <dl>
          <div><dt>{t.cart.subtotal}</dt><dd>{mad(tot.subtotal, lang)}</dd></div>
          <div><dt>{t.cart.delivery}</dt><dd>{zoneObj.id === "abroad" ? t.cart.quoted : tot.delivery ? mad(tot.delivery, lang) : t.cart.free}</dd></div>
          <div className="sum-total"><dt>{t.cart.total}</dt><dd>{tot.estimate ? "≈ " : ""}{mad(tot.total, lang)}</dd></div>
          {tot.deposit > 0 && (
            <>
              <div className="sum-dep"><dt>{t.cart.deposit} ({Math.round(s.depositPct * 100)} %)</dt><dd>{mad(tot.deposit, lang)}</dd></div>
              <div><dt>{t.cart.balance}</dt><dd>{mad(tot.balance, lang)}</dd></div>
            </>
          )}
        </dl>
        {tot.estimate && <p className="sum-note">{t.cart.estimateNote}</p>}
        {(err.rate || err.server || err.lines || err.gone || err.unsaved) && (
          <p className="form-error" role="alert"><WaLinked text={err.rate ? c.errors.rate : err.gone ? c.errors.gone : err.lines ? c.errors.lines : err.unsaved ? c.errors.unsaved : c.errors.server} href={whatsapp} /></p>
        )}
        <button className="btn btn--primary" disabled={busy}>{busy ? c.sending : c.submit}</button>
        <p className="sum-note">{c.noAccount}</p>
      </aside>
    </form>
  );
}

/** The error's own word "WhatsApp" becomes the link, so the sentence never says it twice; a sentence without it gets the link after. */
function WaLinked({ text, href }: { text: string; href?: string | null }) {
  if (!href) return <>{text}</>;
  const at = text.lastIndexOf("WhatsApp");
  if (at < 0) return <>{text} <a className="link" href={href}>WhatsApp</a></>;
  return <>{text.slice(0, at)}<a className="link" href={href}>WhatsApp</a>{text.slice(at + 8)}</>;
}
