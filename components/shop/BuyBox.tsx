"use client";
import Link from "@/components/site/Link";
import { Box, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { track } from "@vercel/analytics";
import { capture } from "@/lib/analytics/send";
import { type Product, finishOf, onQuote } from "@/lib/shop/catalog";
import { type Choices, choiceLabels, defaultChoices, unseenInStudio } from "@/lib/shop/choices";
import type { NeonColor } from "@/lib/neon/spectrum";
import { neonFonts } from "@/lib/neon/fonts";
import { NeonPicker } from "@/components/neon/NeonPicker";
import { productWords } from "@/lib/shop/copy/product";
import { productLineText } from "@/lib/shop/lineText";
import { mad } from "@/lib/shop/money";
import { type Rates, priceFor, studioQuery } from "@/lib/shop/pricing";
import { largeFee, productSide } from "@/lib/shop/delivery";
import type { ShopSettings } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";
import { Btn } from "@/components/site/Btn";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { DressIt } from "@/components/boiserie/DressIt";
import { shapeOf } from "@/lib/boiserie";
import { ArButton } from "@/components/shop/ArButton";
import { flyToCart } from "@/components/motion/flyToCart";
import { usePriceCount } from "@/components/motion/usePriceCount";
import { galleryFor } from "@/lib/shop/images";
import { type Configuration, type Moved, settle } from "@/lib/shop/rules";
import { CONFIG_EVENT, PEEK_EVENT, announce } from "./configEvents";
import { cart } from "./cart";
import { StickyBuy } from "./StickyBuy";
import { useDeal } from "./Deal";
import { Price } from "./Price";
import { LeadForm } from "./LeadForm";
import { OwnSize } from "./OwnSize";
import { Qty } from "./Qty";
import { ReplyPromise } from "./ReplyPromise";
import type { Business } from "@/lib/business";

/** size, finish, quantity and the two buttons: the decision, in one place */
export function BuyBox({ p, lang, whatsapp, hours = [], rates, large }: { p: Product; lang: Locale; whatsapp: string | null; hours?: Business["openingHours"]; rates: Rates; large: ShopSettings["large"] }) {
  const t = productWords[lang];
  const [variant, setVariant] = useState(p.variants[0].id);
  const [finish, setFinish] = useState(p.finishes?.[0]?.id);
  const [choices, setChoices] = useState<Choices>(() => defaultChoices(p));
  const [qty, setQty] = useState(1);
  // what a rule just changed by itself, said in words (ADR 0014); empty when nothing moved
  const [moved, setMoved] = useState<Moved[]>([]);
  const router = useRouter();
  // taps and choices made before this box worked are carried out now (CON-429)
  const box = useRef<HTMLDivElement>(null);
  useEarlyTaps(box);
  const [added, setAdded] = useState(false);
  const v = p.variants.find((x) => x.id === variant)!;
  const f = finishOf(p, finish);
  const quote = onQuote(p);
  const askBox = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const neon = p.config?.type === "neon";
  const [evening, setEvening] = useState(true);
  // the promotion running now, if any, is applied here as at the checkout (CON-81)
  const { unit, was, promotion } = priceFor({ from: "product", product: p, variant, finish, choices }, undefined, useDeal());
  const total = usePriceCount(unit * qty);
  // what this size adds to the delivery, said before the cart (CON-299)
  const largeExtra = largeFee({ unit, side: productSide(p, variant) }, large) * qty;
  // "see it at home in 3D" carries what was chosen here, so the studio shows the same piece and price
  const studio = studioQuery(p, variant, finish, qty, choices);
  // options the client chose here that the 3D view will not draw: said next to the link (CON-169)
  const unseen = unseenInStudio(p).map((g) => g.label[lang].toLocaleLowerCase(lang)).join(", ");
  const hasChoices = Object.keys(choices).length > 0;

  // "Order now" right after "Add" must not put the same piece in twice
  const lastAdded = useRef<string | null>(null);
  const key = `${variant}|${finish}|${JSON.stringify(choices)}|${qty}`;
  // via: which button put it in the cart, so the redesign proof can count "order now" apart (CON-376)
  const add = (via: "add" | "buy_now") => {
    lastAdded.current = key;
    cart.add({
      kind: "product", slug: p.slug, variant, finish, ...(hasChoices ? { choices } : {}), ...productLineText(p, v, f, lang, choices), image: (galleryFor(p.images, { size: variant, finish, choices }).images[0] ?? p.images[0])?.src,
      qty, unit, ...(promotion ? { was, promo: promotion } : {}), estimate: false, madeToOrder: p.madeToOrder, fragile: !!p.fragile,
    });
    track("add_to_cart", { slug: p.slug, value: unit * qty });
    capture({ name: "add_to_cart", props: { slug: p.slug, value: unit * qty, via } });
  };

  const onAdd = () => {
    // the gallery image actually on screen: the first whose box meets the viewport
    const imgs = [...document.querySelectorAll<HTMLImageElement>(".gal-track img")];
    const img = imgs.find((i) => { const r = i.getBoundingClientRect(); return r.width > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; }) ?? imgs[0];
    if (img) void flyToCart(img);
    add("add");
    setAdded(true);
    setTimeout(() => setAdded(false), 2200);
  };

  // every pick goes through the product's rules: the value picked stays, a clashing one moves
  const settled = (key: string, value: string) => {
    const now: Configuration = { size: variant, finish, choices };
    const next: Configuration = key === "size" ? { ...now, size: value } : key === "finish" ? { ...now, finish: value } : { ...now, choices: { ...choices, [key]: value } };
    return settle(p, next, key);
  };
  // the gallery shows what is chosen (configEvents.ts); the 3D link goes with it for "see it in 3D"
  const tell = (type: typeof CONFIG_EVENT | typeof PEEK_EVENT, c: Configuration) =>
    announce(type, { configuration: c, studio: studioQuery(p, c.size, c.finish, qty, c.choices) });
  const pick = (key: string, value: string) => {
    const s = settled(key, value);
    setVariant(s.configuration.size);
    setChoices(s.configuration.choices);
    setMoved(s.moved);
    if (s.configuration.finish) setFinish(s.configuration.finish);
    tell(CONFIG_EVENT, s.configuration);
  };
  // the quantity is in the 3D link too: the gallery's "see it in 3D" keeps up with it
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (qty > 1) tell(CONFIG_EVENT, { size: variant, finish, choices }); }, [qty]);
  // a choice under the pointer or the focus: the gallery fetches its picture before the click
  const peek = (key: string, value: string) => () => tell(PEEK_EVENT, settled(key, value).configuration);
  const pickFinish = (id: string) => pick("finish", id);

  // the moved choice in the client's words: "Anti-fog: Without."
  const movedText = (m: Moved) => {
    const g = p.options?.find((x) => x.id === m.key);
    const what = m.key === "size" ? t.size : m.key === "finish" ? t.finish : g?.label[lang] ?? m.key;
    const to = m.key === "size" ? p.variants.find((x) => x.id === m.to)?.label[lang]
      : m.key === "finish" ? finishOf(p, m.to)?.label[lang] : g?.values.find((x) => x.id === m.to)?.label[lang];
    return `${m.rule.why[lang]} ${t.moved(what, to ?? m.to)}`;
  };

  // the piece as chosen: "Toubkal (300 cm, Noyer)"
  const chosen = `${p.name} (${[v.label[lang], f?.label[lang], ...choiceLabels(p, choices, lang)].filter(Boolean).join(", ")})`;
  const wa = whatsapp ? `${whatsapp}${encodeURIComponent(` ${chosen}`)}` : null;

  return (
    <div className="buybox" ref={box} data-early="">
      <p className="buy-price-wrap" aria-live="polite">
        <Price className="buy-price" unit={unit * qty} was={was && was * qty} shown={total} lang={lang} />
        {qty > 1 && <small aria-hidden="true"> ({mad(unit, lang)} × {qty})</small>}
      </p>

      {neon && finish && (
        <div className="opt">
          <NeonPicker
            lang={lang} name="finish" value={finish as NeonColor} onChange={pickFinish}
            presets={(p.finishes ?? []).map((x) => ({ id: x.id as NeonColor, label: x.label[lang], swatch: x.swatch, extra: x.delta ? `+${mad(x.delta, lang)}` : undefined }))}
            preview={new URLSearchParams(p.config!.query).get("text") ?? p.name} font={neonFonts.find((f) => f === new URLSearchParams(p.config!.query).get("font"))} evening={evening} onEvening={setEvening}
          />
        </div>
      )}

      {p.finishes && !neon && (
        <fieldset className="opt">
          <legend>{t.finish} : <b>{f?.label[lang]}</b>{f?.delta ? ` (+${mad(f.delta, lang)})` : ""}</legend>
          <div className="opt-row">
            {p.finishes.map((x) => (
              <label key={x.id} className="swatch" title={x.label[lang]} onPointerEnter={peek("finish", x.id)}>
                <input type="radio" name="finish" checked={finish === x.id} onChange={() => pickFinish(x.id)} onFocus={peek("finish", x.id)} aria-label={x.label[lang]} />
                <span><i style={{ background: x.swatch }} /></span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {(p.options ?? []).map((g) => {
        const cur = g.values.find((x) => x.id === choices[g.id]);
        const swatches = g.values.every((x) => x.swatch);
        return (
          <fieldset key={g.id} className="opt">
            <legend>{g.label[lang]} : <b>{cur?.label[lang]}</b>{cur?.delta ? ` (+${mad(cur.delta, lang)})` : ""}</legend>
            <div className="opt-row">
              {g.values.map((x) => {
                const choose = () => pick(g.id, x.id);
                return swatches ? (
                  <label key={x.id} className="swatch" title={x.label[lang]} onPointerEnter={peek(g.id, x.id)}>
                    <input type="radio" name={`opt-${g.id}`} checked={cur?.id === x.id} onChange={choose} onFocus={peek(g.id, x.id)} aria-label={x.label[lang]} />
                    <span><i style={{ background: x.swatch }} /></span>
                  </label>
                ) : (
                  <label key={x.id} className="opt-btn" onPointerEnter={peek(g.id, x.id)}>
                    <input type="radio" name={`opt-${g.id}`} checked={cur?.id === x.id} onChange={choose} onFocus={peek(g.id, x.id)} />
                    <span>{x.label[lang]}{x.delta ? ` +${mad(x.delta, lang)}` : ""}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      {p.variants.length > 1 && (
        <fieldset className="opt">
          <legend>{t.size}</legend>
          <div className="opt-row">
            {p.variants.map((x) => (
              <label key={x.id} className="opt-btn" onPointerEnter={peek("size", x.id)}>
                <input type="radio" name="variant" checked={variant === x.id} onChange={() => pick("size", x.id)} onFocus={peek("size", x.id)} />
                <span>{x.label[lang]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {largeExtra > 0 && <p className="buy-note" data-large={largeExtra}>{t.largeDelivery(large.over, mad(largeExtra, lang))}</p>}

      {!quote && <OwnSize p={p} lang={lang} rates={rates} chosen={{ variant, finish, choices, qty }} />}

      {/* always in the page, so a screen reader hears the change when it happens */}
      <p className="buy-moved" role="status" aria-live="polite" data-moved={moved.length ? moved.map((m) => m.key).join(" ") : undefined}>
        {moved.map((m) => <span key={m.key}>{movedText(m)}</span>)}
      </p>

      {quote ? (
        <div ref={askBox} className="buy-ask" data-quote="">
          {asking ? (
            <LeadForm lang={lang} whatsapp={null} about={t.ask.about(`${chosen}, ${p.slug}`)} messageLabel={t.ask.message} />
          ) : (
            <Btn className="buy-now" onClick={() => { setAsking(true); requestAnimationFrame(() => askBox.current?.querySelector("input")?.focus()); }}>{t.ask.cta}</Btn>
          )}
          <p className="buy-note">{t.ask.lede}</p>
        </div>
      ) : (<>
      <Btn className="buy-now" onClick={() => {
        // counted on every tap, also when "Ajouter" already put the piece in the cart
        capture({ name: "buy_now", props: { slug: p.slug } });
        if (lastAdded.current !== key) add("buy_now");
        router.push(`/${lang}/commande`);
      }}>{t.buy}</Btn>
      <div className="buy-row">
        <Qty value={qty} onChange={setQty} name={t.qty} lang={lang} />
        <Btn variant="secondary" className="buy-add" onClick={onAdd}>
          {added ? <><Check aria-hidden="true" strokeWidth={1.5} /> {t.added}</> : t.add}
        </Btn>
      </div>
      </>)}

      {p.category === "miroirs" && <DressIt lang={lang} shape={shapeOf(p)} />}

      <div className="buy-links">
        {studio && (
          <Link className="link" href={`/${lang}/configurateur?${studio}`} aria-describedby={unseen ? "buy-unseen-3d" : undefined}>
            <Box aria-hidden="true" strokeWidth={1.25} /> {t.view3d}
          </Link>
        )}
        {studio && p.config?.type === "mirror" && <ArButton studio={studio} title={p.name} slug={p.slug} lang={lang} />}
        {wa && <a className="link" href={wa} aria-describedby={hours.length ? "buy-reply" : undefined}>{t.whatsapp}</a>}
      </div>
      {wa && hours.length > 0 && <ReplyPromise hours={hours} lang={lang} />}
      {studio && unseen && <p id="buy-unseen-3d" className="buy-note buy-unseen-3d">{t.unseen3d(unseen)}</p>}
      {!quote && <p className="buy-note">{p.madeToOrder ? t.madeToOrder : t.inStock} {t.lead(p.leadDays[0], p.leadDays[1])}.</p>}
      {!asking && <StickyBuy name={p.name} price={quote ? "" : mad(unit * qty, lang)} lang={lang} action={quote ? t.ask.cta : undefined} />}
    </div>
  );
}
