"use client";

import { colorLabel, isTube, nearestLed } from "@/lib/neon/spectrum";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { capture } from "@/lib/analytics/send";
import { requestCopy } from "@/lib/requestCopy";
import { Consent, ContactFields, SentHeading, readContact } from "@/components/request/RequestFields";
import { useRequest } from "@/components/request/useRequest";
import { WaFollow } from "@/components/ContactForm";
import { track } from "@vercel/analytics";
import { exportName } from "@/lib/exportSize";
import { traceBudget } from "@/lib/traceMaterial";
import { measure, toQuery } from "@/lib/mirror";
import { mountKey } from "@/lib/rooms";
import { sizeRows } from "@/lib/requests/design";
import { CONTACT_EMAIL, type Locale, dicts, shapeName } from "@/lib/site";
import { cart } from "@/components/shop/cart";
import { useDeal } from "@/components/shop/Deal";
import { Price } from "@/components/shop/Price";
import { shopCopy } from "@/lib/shop/copy";
import { mad, productLineText } from "@/lib/shop/order";
import { neonHeight, pieceToQuery } from "@/lib/shop/pieces";
import { type Rates, priceFor } from "@/lib/shop/pricing";
import type { Product } from "@/lib/shop/catalog";
import { usePriceCount } from "@/components/motion/usePriceCount";
import { Btn } from "@/components/site/Btn";
import { Toggle } from "./controls";
import { PL } from "./studioCopy";
import { SaveDesign } from "./SaveDesign";
import type { Capture } from "./exportImage";
import type { StudioState } from "./useStudioState";

/**
 * The studio's form: the option panels it is given, then the summary, the price, the ways to
 * order and the downloadable picture. Sending the form orders the piece.
 */
export function OrderPanel({ lang, st, rates, depositPct, whatsapp, products, shoot, children }: {
  lang: Locale; st: StudioState; rates: Rates; depositPct: number; whatsapp: string | null; products: Product[]; shoot: Capture | null; children: ReactNode;
}) {
  const t = dicts[lang];
  const s = t.studio;
  const sc = shopCopy[lang].studio;
  const pl = PL[lang];
  const router = useRouter();
  const { kind, piece, pieceImage, spec, upload, fromSlug } = st;
  const [imageOnly, setImageOnly] = useState(false);
  const [exporting, setExporting] = useState<"idle" | "busy" | "failed">("idle");
  // the realistic photo (CON-28): how far it is, and how to stop it
  const [photo, setPhoto] = useState<number | null>(null);
  const stopPhoto = useRef<AbortController | null>(null);
  useEffect(() => () => stopPhoto.current?.abort(), []);

  // opened from a product page: its catalogue price holds while the size is one it is sold in (eng D3)
  const product = fromSlug ? products.find((p) => p.slug === fromSlug && (p.config?.type ?? null) === kind) ?? null : null;
  // the promotion running now, applied as the checkout will (CON-81)
  const quote = priceFor({ from: "studio", spec: piece ?? spec, product }, rates, useDeal());
  const deal = quote.promotion ? { was: quote.was, promo: quote.promotion } : {};
  const estimate = { price: quote.total, low: quote.low, high: quote.high };
  const approx = quote.estimate ? "≈ " : "";
  const shownPrice = usePriceCount(estimate.price);
  const pieceTitle = sc.types[kind];

  const wall = spec.mount === "wall";
  const { glassArea, weightKg, totalKg } = measure(spec);
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });

  const rows: [string, string][] = [
    [s.room, s.rooms[spec.room]],
    [t.config.shape, shapeName(t, spec.shape)],
    ...sizeRows(spec, lang),
    [t.config.glass, t.config.glasses[spec.glass] + (spec.bevel ? `, ${s.bevel.toLowerCase()}` : "") + (spec.antifog ? `, ${t.config.fog.toLowerCase()}` : "")],
    [t.config.led, spec.led === "none" ? s.leds.none : `${s.leds[spec.led]}, ${s.tones[spec.tone].toLowerCase()}`],
    [s.mount, wall ? `${s.mounts.wall}, ${s.fromFloor(spec.y)}` : s.mounts[mountKey("floor", spec.room)]],
    [s.qty, String(spec.qty)],
  ];

  const pieceRows = (): [string, string][] => {
    if (!piece) return rows.filter(([k]) => k !== s.room && k !== s.mount);
    switch (piece.kind) {
      case "neon": return [[pl.neon.text, piece.image ? pl.neon.drawing : `« ${piece.text.replace(/\n/g, " / ")} »`], [pl.neon.font, pl.neon.fonts[piece.font]], [pl.neon.color, isTube(piece.color) || piece.color === "rgb" ? colorLabel(piece.color, lang) : `${colorLabel(piece.color, lang)} (${nearestLed(piece.color).tube.label[lang]})`], [s.dimensions, `${piece.width} × ${neonHeight(piece)} cm`], [pl.neon.backing, pl.neon.backings[piece.backing]]];
      case "art": return [[pl.art.art, piece.image ? pl.art.own : piece.art], [pl.art.size, `${piece.width} × ${piece.height} cm`], [pl.art.frame, pl.art.frames[piece.frame]]];
      case "wood": return [[pl.wood.style, pl.wood.styles[piece.style]], [pl.wood.wood, pl.wood.woods[piece.wood]], [s.dimensions, `${piece.width} × ${piece.height} cm`]];
      case "wallpaper": return [[pl.paper.pattern, pl.paper.patterns[piece.pattern]], [pl.paper.color, pl.paper.colors[piece.color]], [pl.paper.area, `${piece.area} m²`]];
    }
  };

  const download = async (hd = false) => {
    if (!shoot || exporting === "busy") return;
    setExporting("busy");
    const stop = hd ? new AbortController() : null;
    stopPhoto.current = stop;
    if (hd) setPhoto(0);
    try {
      // the picture carries what the summary says, and the link to open this mirror again
      const pick = [t.config.shape, s.dimensions, t.config.frame, t.config.glass, t.config.led];
      const lines = rows.filter(([k]) => pick.includes(k)).map(([, v]) => v);
      const blob = await shoot({
        strip: imageOnly ? null : { lines, link: window.location.href },
        hd: stop ? { budget: traceBudget(window.matchMedia("(pointer: coarse)").matches), progress: setPhoto, signal: stop.signal } : undefined,
      });
      if (stop) track("studio_photo", { type: kind });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = exportName(spec.shape, spec.width, spec.height);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setExporting("idle");
    } catch (e) {
      // a cancelled photo is not a failure: back to where the client was
      setExporting(e instanceof DOMException && e.name === "AbortError" ? "idle" : "failed");
    } finally {
      setPhoto(null);
      stopPhoto.current = null;
    }
  };

  const addToOrder = (go: boolean) => {
    const q = piece ? pieceToQuery(piece) : toQuery({ ...spec, qty: 1 });
    const img = pieceImage && !pieceImage.startsWith("data:") ? pieceImage : undefined;
    if (product && !quote.estimate) {
      // the same piece the product page sells: a catalogue line, priced the same way in the cart
      const v = product.variants.find((x) => x.id === quote.variant)!;
      const f = product.finishes?.find((x) => x.id === quote.finish);
      cart.add({
        kind: "product", slug: product.slug, variant: v.id, finish: f?.id, ...productLineText(product, v, f, lang), image: product.images[0]?.src,
        qty: quote.qty, unit: quote.unit, ...deal, estimate: false, madeToOrder: product.madeToOrder, fragile: !!product.fragile,
      });
      track("studio_add", { type: kind, value: quote.total });
      if (go) router.push(`/${lang}/commande`);
      return;
    }
    cart.add({
      kind: "custom", config: { type: kind, query: q }, upload: upload ?? (piece && "image" in piece && piece.image !== "session" ? piece.image : undefined),
      title: `${pieceTitle} ${lang === "fr" ? "sur mesure" : "made to measure"}`,
      detail: pieceRows().map(([, v]) => v).join(", ").slice(0, 380),
      image: img, qty: quote.qty, unit: quote.unit, ...deal,
      estimate: true, madeToOrder: true, fragile: kind === "mirror",
    });
    track("studio_add", { type: kind, value: estimate.price });
    if (go) router.push(`/${lang}/commande`);
  };

  // a price asked for this mirror: the request goes to the atelier's inbox, the design with it.
  // The first tap opens the fields under the actions; the order button keeps ordering.
  const r = requestCopy[lang];
  const formRef = useRef<HTMLFormElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const req = useRequest(formRef);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    capture({ name: "configurator_quote_open", props: { shape: spec.shape } });
    sheetRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    sheetRef.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus({ preventScroll: true });
    // only when the fields open, not on every change of the mirror
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asking]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const by = (e.nativeEvent as SubmitEvent).submitter;
    if (!by?.hasAttribute("data-request")) { addToOrder(true); return; }
    const f = new FormData(e.currentTarget);
    const who = readContact(f);
    const message = String(f.get("message") ?? "").trim();
    // no database on this site yet, or sending failed: write the e-mail as before
    const mail = () => {
      const contact = [`${r.name} : ${who.name}`, who.phone && `${r.phone} : ${who.phone}`, who.email && `${r.email} : ${who.email}`, who.city && `${r.city} : ${who.city}`].filter(Boolean);
      const body = `${rows.map(([k, v]) => `${k} : ${v}`).join("\n")}\n\n${window.location.href}\n\n${contact.join("\n")}${message ? `\n\n${message}` : ""}`;
      window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t.config.subject)}&body=${encodeURIComponent(body)}`;
    };
    req.send({ source: "configurator", lang, ...who, message, design: toQuery(spec) }, mail);
  };

  const openWhatsApp = () => {
    if (!whatsapp) return;
    const text = `${lang === "fr" ? "Bonjour, j’ai composé cette pièce :" : "Hello, I designed this piece:"} ${pieceTitle} — ${pieceRows().map(([k, v]) => `${k}: ${v}`).join(", ")} — ${approx}${mad(estimate.price, lang)}${quote.was ? (lang === "fr" ? ` (promotion, au lieu de ${mad(quote.was * quote.qty, lang)})` : ` (on promotion, instead of ${mad(quote.was * quote.qty, lang)})`) : ""}\n${window.location.href}`;
    track("whatsapp_click", { from: "/configurateur" });
    window.location.assign(`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`);
  };

  return (
    <form ref={formRef} className="studio-panel" onSubmit={submit} noValidate>
      {children}
        <div className="studio-sheet">
          <dl className="sheet-rows">
            {pieceRows().map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          {!piece && (
            <dl className="sheet-figures">
              <div><dt>{s.area}</dt><dd>{nf.format(glassArea)} m²</dd></div>
              <div><dt>{spec.qty > 1 ? s.weightEach : s.weight}</dt><dd>≈ {nf.format(weightKg)} kg</dd></div>
              {spec.qty > 1 && <div><dt>{s.weightAll}</dt><dd>≈ {nf.format(totalKg)} kg</dd></div>}
            </dl>
          )}
        </div>

        <div className="studio-price">
          <p className="tag">{quote.estimate ? sc.estimate : sc.catalogPrice}</p>
          <p className="studio-amount-wrap" aria-live="polite" data-price={estimate.price}>
            <Price className="studio-amount" unit={estimate.price} was={quote.was && quote.was * quote.qty} approx={quote.estimate} shown={shownPrice} lang={lang} />
          </p>
          {quote.estimate
            ? <p className="studio-note">{sc.estimateRange(mad(estimate.low, lang), mad(estimate.high, lang))}. {sc.estimateNote}</p>
            : <p className="studio-note">{sc.catalogNote(product!.name)}</p>}
          {product && <p className="studio-note"><a className="link" href={`/${lang}/produit/${product.slug}`}>{sc.backTo(product.name)}</a></p>}
          <p className="studio-note">{shopCopy[lang].trust.deposit(Math.round(depositPct * 100))}.</p>
        </div>

        <Btn type="submit" className="btn--full">{sc.order}</Btn>
        {/* on a phone the price and the button stay in reach while the options scroll */}
        <div className="studio-bar" aria-hidden="true">
          <Price unit={estimate.price} was={quote.was && quote.was * quote.qty} approx={quote.estimate} lang={lang} />
          <button className="btn btn--primary" type="submit" tabIndex={-1}>{sc.order}</button>
        </div>
        <div className="studio-actions">
          <Btn variant="secondary" onClick={() => addToOrder(false)}>{sc.add}</Btn>
          {whatsapp && <Btn variant="text" onClick={openWhatsApp}>{sc.whatsapp}</Btn>}
          {!piece && !asking && req.state.phase !== "sent" && <Btn variant="text" onClick={() => setAsking(true)}>{t.config.cta}</Btn>}
        </div>

        {!piece && (req.state.phase === "sent" ? (
          <div className="studio-request request-sent" role="status" data-request-sent={req.state.number ?? ""}>
            <SentHeading>{r.sentH}</SentHeading>
            <p>{r.sent(req.state.number)}</p>
            <WaFollow whatsapp={whatsapp} number={req.state.number} lang={lang} />
            <Btn variant="secondary" onClick={() => { req.reset(); setAsking(false); }}>{r.back}</Btn>
          </div>
        ) : asking && (
          <div className="studio-request" ref={sheetRef}>
            <h2>{r.studioH}</h2>
            <p className="studio-note">{r.studioLede}</p>
            <ContactFields c={r} bad={req.bad} />
            <label>
              <span>{r.studioMessage} <em className="field-optional">({r.optional})</em></span>
              <textarea name="message" rows={3} placeholder={r.studioMessageHint} />
            </label>
            <Consent c={r} lang={lang} bad={req.bad} />
            {req.state.phase === "error" && <p className="form-error" role="alert">{req.state.kind === "rate" ? r.rate : r.failed}</p>}
            <button type="submit" data-request className="btn btn--primary btn--full" disabled={req.state.phase === "sending"}>
              {req.state.phase === "sending" ? r.sending : r.send}
            </button>
            <p className="studio-note">{r.note}</p>
          </div>
        ))}

        <SaveDesign lang={lang} design={st.design} title={`${pieceTitle} ${lang === "fr" ? "sur mesure" : "made to measure"}`} />

        <div className="studio-export">
          {photo === null ? (
            <>
              <button type="button" className="btn btn--secondary" disabled={!shoot || exporting === "busy"} onClick={() => download()}>
                {exporting === "busy" ? s.exporting : s.download}
              </button>
              <button type="button" className="btn btn--secondary" data-photo disabled={!shoot || exporting === "busy"} onClick={() => download(true)}>
                {s.photo}
              </button>
            </>
          ) : (
            <div className="studio-photo">
              <label className="studio-photo__label">
                {s.photoBusy}
                <progress max={1} value={photo} aria-valuetext={`${Math.round(photo * 100)} %`} />
              </label>
              <button type="button" className="btn btn--secondary" onClick={() => stopPhoto.current?.abort()}>{s.photoCancel}</button>
            </div>
          )}
          <Toggle on={imageOnly} label={s.imageOnly} onChange={setImageOnly} />
          <p className="studio-note" aria-live="polite">{exporting === "failed" ? s.exportFailed : `${s.downloadNote} ${s.photoNote}`}</p>
        </div>
    </form>
  );
}
