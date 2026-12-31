"use client";

import { useRouter } from "next/navigation";
import { inDoor, leaveTo } from "@/lib/door";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { capture } from "@/lib/analytics/send";
import { requestCopy } from "@/lib/requestCopy";
import { Consent, ContactFields, SentHeading, readContact } from "@/components/request/RequestFields";
import { useRequest } from "@/components/request/useRequest";
import { WaFollow } from "@/components/ContactForm";
import { track } from "@vercel/analytics";
import { exportName } from "@/lib/exportSize";
import { type MirrorSpec, measure, toQuery } from "@/lib/mirror";
import { type DesignItem, type MirrorPiece, mirrorSpecOf, toAddress, withInHand } from "@/lib/design/document";
import { mountKey } from "@/lib/rooms";
import { sizeRows } from "@/lib/requests/design";
import { CONTACT_EMAIL, type Locale, dicts, shapeName } from "@/lib/site";
import { cart } from "@/components/shop/cart";
import { useDeal } from "@/components/shop/Deal";
import { Price } from "@/components/shop/Price";
import { studioWords } from "@/lib/shop/copy/studio";
import { trustWords } from "@/lib/shop/copy/trust";
import { catalogueLine } from "@/lib/shop/order";
import { mad } from "@/lib/shop/money";
import { type PieceSpec, pieceToQuery } from "@/lib/shop/pieces";
import { type Quote, type Rates, priceFor } from "@/lib/shop/pricing";
import type { Product } from "@/lib/shop/catalog";
import { CountingPrice } from "@/components/shop/CountingPrice";
import { decimal } from "@/lib/decimal";
import { Btn } from "@/components/site/Btn";
import { Toggle } from "./controls";
import { PL } from "./studioCopy";
import { SaveDesign } from "./SaveDesign";
import type { Capture } from "./exportImage";
import type { StudioState } from "./useStudioState";
import { itemName, pieceRows } from "@/lib/design/words";
import { OPEN_KEY, openToken, parseOpen } from "@/lib/design/mine";

const onQuoteWord = { fr: "Sur devis", en: "On quote" };
const onAskNote = {
  fr: "L’atelier vous donne le prix après avoir vu votre projet. Sans engagement.",
  en: "The atelier gives you the price once it has seen your project. No commitment.",
};

/** one piece of the wall as the order sees it: its spec (a piece, or a mirror), its product and its price */
type Line = { item: DesignItem; active: boolean; piece: PieceSpec | null; mirror: MirrorSpec; product: Product | null; quote: Quote };

/**
 * The studio's form: the option panels it is given, then the summary, the price, the ways to
 * order and the downloadable picture. Sending the form orders the piece.
 */
export function OrderPanel({ lang, st, rates, depositPct, whatsapp, products, shoot, children }: {
  lang: Locale; st: StudioState; rates: Rates; depositPct: number; whatsapp: string | null; products: Product[]; shoot: Capture | null; children: ReactNode;
}) {
  const t = dicts[lang];
  const s = t.studio;
  const sc = studioWords[lang];
  const pl = PL[lang];
  const router = useRouter();
  const { kind, piece, pieceImage, spec, upload, fromSlug } = st;
  const [imageOnly, setImageOnly] = useState(false);
  const [exporting, setExporting] = useState<"idle" | "busy" | "failed">("idle");

  // opened from a product page: its catalogue price, plus what the client's changes add (CON-278)
  const productFor = (k: string) => (fromSlug ? products.find((p) => p.slug === fromSlug && (p.config?.type ?? null) === k) ?? null : null);
  const product = productFor(kind);
  // the promotion running now, applied as the checkout will (CON-81)
  const dealNow = useDeal();
  const quote = priceFor({ from: "studio", spec: piece ?? spec, product }, rates, dealNow);
  // every piece on the wall (CON-32), each priced on its own by priceFor, as the cart will
  const lines: Line[] = st.wallItems.map((item, j) => {
    const active = j === st.activeAt;
    const p = item.piece.kind === "mirror" ? null : item.piece;
    const m = !active && item.piece.kind === "mirror" ? mirrorSpecOf(spec, item as DesignItem & { piece: MirrorPiece }) : spec;
    const prod = productFor(item.piece.kind);
    return { item, active, piece: p, mirror: m, product: prod, quote: active ? quote : priceFor({ from: "studio", spec: p ?? m, product: prod }, rates, dealNow) };
  });
  const many = lines.length > 1;
  // the sum of the lines, as the cart adds them up; a promotion shows on each line there
  const sum = (f: (q: Quote) => number) => lines.reduce((n, l) => n + f(l.quote), 0);
  const whole = { estimate: lines.some((l) => l.quote.estimate), price: sum((q) => q.total), low: sum((q) => q.low), high: sum((q) => q.high) };
  const shown = many ? whole : { estimate: quote.estimate, price: quote.total, low: quote.low, high: quote.high };
  const was = many ? undefined : quote.was && quote.was * quote.qty;
  // composed furniture and the atelier's pieces on quote have no price to order at: the main button asks for one (CON-457)
  const onAsk = lines.some((l) => l.quote.unit === 0);
  const orderWord = onAsk ? t.config.cta : many ? pl.many.order : sc.order;
  const approx = shown.estimate ? "≈ " : "";
  const pieceTitle = sc.types[kind];

  const { glassArea, weightKg, totalKg } = measure(spec);

  const mirrorRows = (m: MirrorSpec): [string, string][] => [
    [s.room, s.rooms[m.room]],
    [t.config.shape, shapeName(t, m.shape)],
    ...sizeRows(m, lang),
    [t.config.glass, t.config.glasses[m.glass] + (m.bevel ? `, ${s.bevel.toLowerCase()}` : "") + (m.antifog ? `, ${t.config.fog.toLowerCase()}` : "")],
    [t.config.led, m.led === "none" ? s.leds.none : `${s.leds[m.led]}, ${s.tones[m.tone].toLowerCase()}`],
    [s.mount, m.mount === "wall" ? `${s.mounts.wall}, ${s.fromFloor(m.y)}` : s.mounts[mountKey("floor", m.room)]],
    [s.qty, String(m.qty)],
  ];
  const rows = mirrorRows(spec);

  /** the summary rows of a piece, or of the mirror m when there is no piece */
  const rowsOf = (piece: PieceSpec | null, m: MirrorSpec): [string, string][] => {
    if (!piece) return mirrorRows(m).filter(([k]) => k !== s.room && k !== s.mount);
    return pieceRows(piece, lang);
  };

  /** a mirror's line in the order: "clear" and "warm" say what they are about, an option not taken and the quantity (the line has its own) are left out */
  const mirrorDetail = (r: [string, string][], m: MirrorSpec) => r
    .filter(([k]) => k !== s.qty && !(k === t.config.led && m.led === "none"))
    .map(([k, v]) => (k === t.config.glass || k === t.config.led ? `${k}${lang === "fr" ? " " : ""}: ${v.toLocaleLowerCase(lang)}` : v));

  const handRows = () => rowsOf(piece, spec);

  const download = async () => {
    if (!shoot || exporting === "busy") return;
    setExporting("busy");
    try {
      // the picture carries what the summary says, and the link to open this mirror again
      const pick = [t.config.shape, s.dimensions, t.config.frame, t.config.glass, t.config.led];
      const lines = rows.filter(([k]) => pick.includes(k)).map(([, v]) => v);
      const blob = await shoot({ strip: imageOnly ? null : { lines, link: window.location.href } });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = exportName(spec.shape, spec.width, spec.height);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setExporting("idle");
    } catch {
      setExporting("failed");
    }
  };

  /** one piece of the wall into the cart, as its own line, priced as the summary shows it */
  const addLine = (l: Line) => {
    const { quote: q, product: prod } = l;
    const k = l.item.piece.kind;
    const promo = q.promotion ? { was: q.was, promo: q.promotion } : {};
    // the whole wall goes with each piece, so the atelier sees it where the client put it (CON-20)
    const design = withInHand({ ...st.design, items: st.wallItems }, l.item);
    if (prod && q.variant && !q.changed) {
      // the same piece the product page sells: a catalogue line, priced the same way in the cart
      // with the options chosen in the studio, so the cart prices what the studio showed (CON-160)
      cart.add({
        ...catalogueLine(prod, q, lang), design, image: prod.images[0]?.src,
        qty: q.qty, unit: q.unit, ...promo, estimate: false, madeToOrder: prod.madeToOrder, fragile: !!prod.fragile,
      });
      track("studio_add", { type: k, value: q.total });
      return;
    }
    // the client's picture: the one in hand may come from this browser; a stored one travels, a drawn one does not
    const own = l.piece && "image" in l.piece && l.piece.image !== "session" ? l.piece.image : undefined;
    const shown = l.active ? pieceImage : own;
    cart.add({
      kind: "custom", design, ...(prod && q.changed ? { slug: prod.slug } : {}), config: { type: k, query: l.piece ? pieceToQuery(l.piece) : toQuery({ ...l.mirror, qty: 1 }) },
      upload: l.active ? upload ?? own : own,
      title: prod && q.changed ? `${prod.name}, ${lang === "fr" ? "modifié" : "changed"} — ${sc.types[k]}` : `${sc.types[k]} ${lang === "fr" ? "sur mesure" : "made to measure"}`,
      detail: (l.piece ? rowsOf(l.piece, l.mirror).map(([, v]) => v) : mirrorDetail(rowsOf(null, l.mirror), l.mirror)).join(", ").slice(0, 380),
      image: shown && !shown.startsWith("data:") ? shown : undefined, qty: q.qty, unit: q.unit, ...promo,
      estimate: q.estimate, madeToOrder: true, fragile: k === "mirror",
    });
    track("studio_add", { type: k, value: q.total });
  };
  // every piece on the wall goes in, each as its own line (CON-32)
  const addToOrder = (go: boolean) => {
    for (const l of lines) addLine(l);
    if (!go) return;
    if (inDoor()) leaveTo(`/${lang}/commande`); else router.push(`/${lang}/commande`);
  };

  // a price asked for what is on the wall: the request goes to the atelier's inbox, the design with it (CON-21).
  // The first tap opens the fields under the actions; the order button keeps ordering.
  const r = requestCopy[lang];
  const formRef = useRef<HTMLFormElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const req = useRequest(formRef);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    capture({ name: "configurator_quote_open", props: { shape: piece ? kind : spec.shape } });
    sheetRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    sheetRef.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus({ preventScroll: true });
    // only when the fields open, not on every change of the mirror
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asking]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const by = (e.nativeEvent as SubmitEvent).submitter;
    if (!by?.hasAttribute("data-request")) { if (onAsk) setAsking(true); else addToOrder(true); return; }
    const f = new FormData(e.currentTarget);
    const who = readContact(f);
    const message = String(f.get("message") ?? "").trim();
    // no database on this site yet, or sending failed: write the e-mail as before
    const mail = () => {
      const contact = [`${r.name} : ${who.name}`, who.phone && `${r.phone} : ${who.phone}`, who.email && `${r.email} : ${who.email}`, who.city && `${r.city} : ${who.city}`].filter(Boolean);
      const said = lines.map((l) => [itemName(l.item, lang), ...(l.piece ? pieceRows(l.piece, lang) : mirrorRows(l.mirror)).map(([k, v]) => `${k} : ${v}`)].join("\n")).join("\n\n");
      const body = `${said}\n\n${window.location.href}\n\n${contact.join("\n")}${message ? `\n\n${message}` : ""}`;
      leaveTo(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(r.studioSubject)}&body=${encodeURIComponent(body)}`);
    };
    // saved and unchanged since: the request points at that same saved design
    let saved: string | null = null;
    try { saved = openToken(parseOpen(sessionStorage.getItem(OPEN_KEY)), toAddress(st.design)); } catch { /* storage off: the design itself still goes */ }
    req.send({ source: "configurator", lang, ...who, message, document: st.design, token: saved }, mail);
  };

  /** a price in words; a piece on quote has none */
  const said = (q: Quote) => (q.unit === 0 ? onQuoteWord[lang].toLowerCase() : `${q.low !== q.high ? "≈ " : ""}${mad(q.total, lang)}`);
  const openWhatsApp = () => {
    if (!whatsapp) return;
    const total = onAsk ? onQuoteWord[lang].toLowerCase() : `${approx}${mad(shown.price, lang)}`;
    const text = many
      // several pieces: each one named with its price, then the sum, as the summary shows them
      ? `${lang === "fr" ? `Bonjour, j’ai composé ce mur de ${lines.length} pièces :` : `Hello, I designed this wall of ${lines.length} pieces:`}\n${lines.map((l) => `- ${itemName(l.item, lang)} — ${said(l.quote)}`).join("\n")}\n${lang === "fr" ? "Total :" : "Total:"} ${total}\n${window.location.href}`
      : `${lang === "fr" ? "Bonjour, j’ai composé cette pièce :" : "Hello, I designed this piece:"} ${pieceTitle} — ${handRows().map(([k, v]) => `${k}: ${v}`).join(", ")} — ${total}${quote.was ? (lang === "fr" ? ` (promotion, au lieu de ${mad(quote.was * quote.qty, lang)})` : ` (on promotion, instead of ${mad(quote.was * quote.qty, lang)})`) : ""}\n${window.location.href}`;
    track("whatsapp_click", { from: "/configurateur" });
    leaveTo(`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`);
  };

  return (
    <form ref={formRef} className="studio-panel" onSubmit={submit} noValidate>
      {children}
        {/* the drop-downs above already say it all; the whole list is one tap away */}
        <details className="fold studio-sheet">
          <summary><span className="fold-t">{pl.groups.summary}</span></summary>
          <div className="fold-body">
          <dl className="sheet-rows">
            {handRows().map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          {!piece && (
            <dl className="sheet-figures">
              <div><dt>{s.area}</dt><dd>{decimal(glassArea, lang, 1)} m²</dd></div>
              <div><dt>{spec.qty > 1 ? s.weightEach : s.weight}</dt><dd>≈ {decimal(weightKg, lang, 1)} kg</dd></div>
              {spec.qty > 1 && <div><dt>{s.weightAll}</dt><dd>≈ {decimal(totalKg, lang, 1)} kg</dd></div>}
            </dl>
          )}
          </div>
        </details>

        <div className="studio-price">
          <p className="tag">{many ? pl.many.total(lines.length) : quote.estimate ? sc.estimate : sc.catalogPrice}</p>
          <p className="studio-amount-wrap" aria-live="polite" data-price={shown.price}>
<<<<<<< origin/main
            <Price className="studio-amount" unit={onAsk ? 0 : shown.price} was={was} approx={shown.low !== shown.high} shown={onAsk ? 0 : shownPrice} lang={lang} />
||||||| 8b8a5799
            <Price className="studio-amount" unit={onAsk ? 0 : shown.price} was={was} approx={shown.estimate} shown={onAsk ? 0 : shownPrice} lang={lang} />
=======
            <CountingPrice className="studio-amount" unit={onAsk ? 0 : shown.price} was={was} approx={shown.low !== shown.high} to={shown.price} lang={lang} />
>>>>>>> HEAD
          </p>
          {many && (
            <dl className="onwall-lines" aria-label={pl.many.each}>
              {lines.map((l, j) => (
                <div key={j} className={l.active ? "is-on" : undefined}>
                  <dt>{itemName(l.item, lang)}</dt>
                  <dd data-line-price={l.quote.total}>{l.quote.unit === 0 ? onQuoteWord[lang] : said(l.quote)}</dd>
                </div>
              ))}
            </dl>
          )}
          {onAsk ? <p className="studio-note">{onAskNote[lang]}</p> : shown.estimate
            ? <p className="studio-note">{shown.low !== shown.high && `${sc.estimateRange(mad(shown.low, lang), mad(shown.high, lang))}. `}{sc.estimateNote}</p>
            : !many && product && <p className="studio-note">{sc.catalogNote(product.name)}</p>}
          {product && <p className="studio-note"><a className="link" href={`/${lang}/produit/${product.slug}`}>{sc.backTo(product.name)}</a></p>}
          {!onAsk && <p className="studio-note">{trustWords[lang].deposit(Math.round(depositPct * 100))}.</p>}
        </div>

        <Btn type="submit" className="btn--full">{orderWord}</Btn>
        {/* on a phone the price and the button stay in reach while the options scroll */}
        <div className="studio-bar" aria-hidden="true">
          <Price unit={onAsk ? 0 : shown.price} was={was} approx={shown.low !== shown.high} lang={lang} />
          <button className="btn btn--primary" type="submit" tabIndex={-1}>{orderWord}</button>
        </div>
        <div className="studio-actions">
          {!onAsk && <Btn variant="secondary" onClick={() => addToOrder(false)}>{sc.add}</Btn>}
          {whatsapp && <Btn variant="text" onClick={openWhatsApp}>{sc.whatsapp}</Btn>}
          {!onAsk && !asking && req.state.phase !== "sent" && <Btn variant="text" className="quote-open" onClick={() => setAsking(true)}>{many ? pl.many.quote : t.config.cta}</Btn>}
        </div>

        {req.state.phase === "sent" ? (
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
            {st.wallItems.some((i) => "image" in i.piece && i.piece.image === "session") && <p className="studio-note">{r.studioOwnImage}</p>}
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
        )}

        <SaveDesign lang={lang} design={st.design} title={`${pieceTitle} ${lang === "fr" ? "sur mesure" : "made to measure"}`} />

        <div className="studio-export">
          <button type="button" className="btn btn--secondary" disabled={!shoot || exporting === "busy"} onClick={download}>
            {exporting === "busy" ? s.exporting : s.download}
          </button>
          <Toggle on={imageOnly} label={s.imageOnly} onChange={setImageOnly} />
          <p className="studio-note" aria-live="polite">{exporting === "failed" ? s.exportFailed : s.downloadNote}</p>
        </div>
    </form>
  );
}
