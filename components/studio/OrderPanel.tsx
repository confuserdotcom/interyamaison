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
import { type MirrorSpec, measure, toQuery } from "@/lib/mirror";
import { type DesignItem, type MirrorPiece, mirrorSpecOf } from "@/lib/design/document";
import { mountKey } from "@/lib/rooms";
import { sizeRows } from "@/lib/requests/design";
import { CONTACT_EMAIL, type Locale, dicts, shapeName } from "@/lib/site";
import { cart } from "@/components/shop/cart";
import { useDeal } from "@/components/shop/Deal";
import { Price } from "@/components/shop/Price";
import { shopCopy } from "@/lib/shop/copy";
import { mad, productLineText } from "@/lib/shop/order";
import { type PieceSpec, artworkName, neonHeight, neonIcon, neonSecondColor, pieceToQuery } from "@/lib/shop/pieces";
import { type Quote, type Rates, priceFor } from "@/lib/shop/pricing";
import type { Product } from "@/lib/shop/catalog";
import { usePriceCount } from "@/components/motion/usePriceCount";
import { Btn } from "@/components/site/Btn";
import { Toggle } from "./controls";
import { PL } from "./studioCopy";
import { SaveDesign } from "./SaveDesign";
import type { Capture } from "./exportImage";
import type { StudioState } from "./useStudioState";
import { itemName } from "./WallPieces";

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
  const sc = shopCopy[lang].studio;
  const pl = PL[lang];
  const router = useRouter();
  const { kind, piece, pieceImage, spec, upload, fromSlug } = st;
  const [imageOnly, setImageOnly] = useState(false);
  const [exporting, setExporting] = useState<"idle" | "busy" | "failed">("idle");

  // opened from a product page: its catalogue price holds while the size is one it is sold in (eng D3)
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
  const approx = shown.estimate ? "≈ " : "";
  const shownPrice = usePriceCount(shown.price);
  const pieceTitle = sc.types[kind];

  const { glassArea, weightKg, totalKg } = measure(spec);
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });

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
    switch (piece.kind) {
      case "neon": return [[pl.neon.text, piece.image ? pl.neon.drawing : `« ${piece.text.replace(/\n/g, " / ")} »`], [pl.neon.font, pl.neon.fonts[piece.font]], [pl.neon.color, isTube(piece.color) || piece.color === "rgb" ? colorLabel(piece.color, lang) : `${colorLabel(piece.color, lang)} (${nearestLed(piece.color).tube.label[lang]})`], ...(neonSecondColor(piece) ? [[pl.neon.color2, colorLabel(neonSecondColor(piece)!, lang)] as [string, string]] : []), ...(neonIcon(piece) ? [[pl.neon.icon, `${pl.neon.icons[neonIcon(piece)!]} (${pl.neon.iconAts[piece.iconAt ?? "end"].toLowerCase()})`] as [string, string]] : []), [s.dimensions, `${piece.width} × ${neonHeight(piece)} cm`], [pl.neon.backing, pl.neon.backings[piece.backing]], ...(piece.fx === "steady" ? [] : [[pl.neon.fx, pl.neon.fxs[piece.fx]] as [string, string]])];
      case "art": return [[pl.art.art, piece.image ? pl.art.own : artworkName(piece.art, lang)], [pl.art.size, `${piece.width} × ${piece.height} cm`], [pl.art.frame, pl.art.frames[piece.frame]]];
      case "wood": return [[pl.wood.style, pl.wood.styles[piece.style]], [pl.wood.wood, pl.wood.woods[piece.wood]], [s.dimensions, `${piece.width} × ${piece.height} cm`]];
      case "wallpaper": return [[pl.paper.pattern, pl.paper.patterns[piece.pattern]], [pl.paper.color, pl.paper.colors[piece.color]], [pl.paper.area, `${piece.area} m²`]];
    }
  };

  const pieceRows = () => rowsOf(piece, spec);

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
    if (prod && !q.estimate) {
      // the same piece the product page sells: a catalogue line, priced the same way in the cart
      const v = prod.variants.find((x) => x.id === q.variant)!;
      const f = prod.finishes?.find((x) => x.id === q.finish);
      cart.add({
        kind: "product", slug: prod.slug, variant: v.id, finish: f?.id, ...productLineText(prod, v, f, lang), image: prod.images[0]?.src,
        qty: q.qty, unit: q.unit, ...promo, estimate: false, madeToOrder: prod.madeToOrder, fragile: !!prod.fragile,
      });
      track("studio_add", { type: k, value: q.total });
      return;
    }
    // the client's picture: the one in hand may come from this browser; a stored one travels, a drawn one does not
    const own = l.piece && "image" in l.piece && l.piece.image !== "session" ? l.piece.image : undefined;
    const shown = l.active ? pieceImage : own;
    cart.add({
      kind: "custom", config: { type: k, query: l.piece ? pieceToQuery(l.piece) : toQuery({ ...l.mirror, qty: 1 }) },
      upload: l.active ? upload ?? own : own,
      title: `${sc.types[k]} ${lang === "fr" ? "sur mesure" : "made to measure"}`,
      detail: rowsOf(l.piece, l.mirror).map(([, v]) => v).join(", ").slice(0, 380),
      image: shown && !shown.startsWith("data:") ? shown : undefined, qty: q.qty, unit: q.unit, ...promo,
      estimate: true, madeToOrder: true, fragile: k === "mirror",
    });
    track("studio_add", { type: k, value: q.total });
  };
  // every piece on the wall goes in, each as its own line (CON-32)
  const addToOrder = (go: boolean) => {
    for (const l of lines) addLine(l);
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
    const text = many
      // several pieces: each one named with its price, then the sum, as the summary shows them
      ? `${lang === "fr" ? `Bonjour, j’ai composé ce mur de ${lines.length} pièces :` : `Hello, I designed this wall of ${lines.length} pieces:`}\n${lines.map((l) => `- ${itemName(l.item, lang)} — ${l.quote.estimate ? "≈ " : ""}${mad(l.quote.total, lang)}`).join("\n")}\n${lang === "fr" ? "Total :" : "Total:"} ${approx}${mad(shown.price, lang)}\n${window.location.href}`
      : `${lang === "fr" ? "Bonjour, j’ai composé cette pièce :" : "Hello, I designed this piece:"} ${pieceTitle} — ${pieceRows().map(([k, v]) => `${k}: ${v}`).join(", ")} — ${approx}${mad(shown.price, lang)}${quote.was ? (lang === "fr" ? ` (promotion, au lieu de ${mad(quote.was * quote.qty, lang)})` : ` (on promotion, instead of ${mad(quote.was * quote.qty, lang)})`) : ""}\n${window.location.href}`;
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
          <p className="tag">{many ? pl.many.total(lines.length) : quote.estimate ? sc.estimate : sc.catalogPrice}</p>
          <p className="studio-amount-wrap" aria-live="polite" data-price={shown.price}>
            <Price className="studio-amount" unit={shown.price} was={was} approx={shown.estimate} shown={shownPrice} lang={lang} />
          </p>
          {many && (
            <dl className="onwall-lines" aria-label={pl.many.each}>
              {lines.map((l, j) => (
                <div key={j} className={l.active ? "is-on" : undefined}>
                  <dt>{itemName(l.item, lang)}</dt>
                  <dd data-line-price={l.quote.total}>{l.quote.estimate ? "≈ " : ""}{mad(l.quote.total, lang)}</dd>
                </div>
              ))}
            </dl>
          )}
          {shown.estimate
            ? <p className="studio-note">{sc.estimateRange(mad(shown.low, lang), mad(shown.high, lang))}. {sc.estimateNote}</p>
            : !many && <p className="studio-note">{sc.catalogNote(product!.name)}</p>}
          {product && <p className="studio-note"><a className="link" href={`/${lang}/produit/${product.slug}`}>{sc.backTo(product.name)}</a></p>}
          <p className="studio-note">{shopCopy[lang].trust.deposit(Math.round(depositPct * 100))}.</p>
        </div>

        <Btn type="submit" className="btn--full">{many ? pl.many.order : sc.order}</Btn>
        {/* on a phone the price and the button stay in reach while the options scroll */}
        <div className="studio-bar" aria-hidden="true">
          <Price unit={shown.price} was={was} approx={shown.estimate} lang={lang} />
          <button className="btn btn--primary" type="submit" tabIndex={-1}>{many ? pl.many.order : sc.order}</button>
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
          <button type="button" className="btn btn--secondary" disabled={!shoot || exporting === "busy"} onClick={download}>
            {exporting === "busy" ? s.exporting : s.download}
          </button>
          <Toggle on={imageOnly} label={s.imageOnly} onChange={setImageOnly} />
          <p className="studio-note" aria-live="polite">{exporting === "failed" ? s.exportFailed : s.downloadNote}</p>
        </div>
    </form>
  );
}
