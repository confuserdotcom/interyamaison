"use client";

import { colorLabel, isTube, nearestLed } from "@/lib/neon/spectrum";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { track } from "@vercel/analytics";
import { exportName } from "@/lib/exportSize";
import { isRound, measure, toQuery } from "@/lib/mirror";
import { type Locale, dicts } from "@/lib/site";
import { cart } from "@/components/shop/cart";
import { shopCopy } from "@/lib/shop/copy";
import { mad } from "@/lib/shop/order";
import { neonHeight, pieceToQuery } from "@/lib/shop/pieces";
import { type Rates, priceFor } from "@/lib/shop/pricing";
import type { Product } from "@/lib/shop/catalog";
import { usePriceCount } from "@/components/motion/usePriceCount";
import { Btn } from "@/components/site/Btn";
import { Toggle } from "./controls";
import { PL } from "./studioCopy";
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

  // opened from a product page: its catalogue price holds while the size is one it is sold in (eng D3)
  const product = fromSlug ? products.find((p) => p.slug === fromSlug && (p.config?.type ?? null) === kind) ?? null : null;
  const quote = priceFor({ from: "studio", spec: piece ?? spec, product }, rates);
  const estimate = { price: quote.total, low: quote.low, high: quote.high };
  const approx = quote.estimate ? "≈ " : "";
  const shownPrice = usePriceCount(estimate.price);
  const pieceTitle = sc.types[kind];

  const round = isRound(spec.shape);
  const wall = spec.mount === "wall";
  const { glassArea, weightKg, totalKg } = measure(spec);
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });

  const rows: [string, string][] = [
    [s.room, s.rooms[spec.room]],
    [t.config.shape, t.config.shapes[spec.shape]],
    [s.dimensions, round ? s.diameter(spec.width) : s.size(spec.width, spec.height)],
    [t.config.frame, spec.frame === "none" ? s.noFrame : `${t.config.frames[spec.frame]}, ${s.thicknesses[spec.thickness].toLowerCase()}`],
    [t.config.glass, t.config.glasses[spec.glass] + (spec.bevel ? `, ${s.bevel.toLowerCase()}` : "") + (spec.antifog ? `, ${t.config.fog.toLowerCase()}` : "")],
    [t.config.led, spec.led === "none" ? s.leds.none : `${s.leds[spec.led]}, ${s.tones[spec.tone].toLowerCase()}`],
    [s.mount, wall ? `${s.mounts.wall}, ${s.fromFloor(spec.y)}` : s.mounts.floor],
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

  const addToOrder = (go: boolean) => {
    const q = piece ? pieceToQuery(piece) : toQuery({ ...spec, qty: 1 });
    const img = pieceImage && !pieceImage.startsWith("data:") ? pieceImage : undefined;
    if (product && !quote.estimate) {
      // the same piece the product page sells: a catalogue line, priced the same way in the cart
      const v = product.variants.find((x) => x.id === quote.variant)!;
      const f = product.finishes?.find((x) => x.id === quote.finish);
      cart.add({
        kind: "product", slug: product.slug, variant: v.id, finish: f?.id, title: `${product.name} — ${product.kind[lang]}`,
        detail: [v.label[lang], f?.label[lang]].filter(Boolean).join(", "), image: product.images[0]?.src,
        qty: quote.qty, unit: quote.unit, estimate: false, madeToOrder: product.madeToOrder, fragile: !!product.fragile,
      });
      track("studio_add", { type: kind, value: quote.total });
      if (go) router.push(`/${lang}/commande`);
      return;
    }
    cart.add({
      kind: "custom", config: { type: kind, query: q }, upload: upload ?? (piece && "image" in piece && piece.image !== "session" ? piece.image : undefined),
      title: `${pieceTitle} ${lang === "fr" ? "sur mesure" : "made to measure"}`,
      detail: pieceRows().map(([, v]) => v).join(", ").slice(0, 380),
      image: img, qty: quote.qty, unit: quote.unit,
      estimate: true, madeToOrder: true, fragile: kind === "mirror",
    });
    track("studio_add", { type: kind, value: estimate.price });
    if (go) router.push(`/${lang}/commande`);
  };

  const openWhatsApp = () => {
    if (!whatsapp) return;
    const text = `${lang === "fr" ? "Bonjour, j’ai composé cette pièce :" : "Hello, I designed this piece:"} ${pieceTitle} — ${pieceRows().map(([k, v]) => `${k}: ${v}`).join(", ")} — ${approx}${mad(estimate.price, lang)}\n${window.location.href}`;
    track("whatsapp_click", { from: "/configurateur" });
    window.location.assign(`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`);
  };

  return (
    <form className="studio-panel" onSubmit={(e) => { e.preventDefault(); addToOrder(true); }}>
      {children}
        <div className="studio-sheet" aria-live="polite">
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
          <p className="studio-amount-wrap">
            <span className="sr-only" aria-live="polite">{approx}{mad(estimate.price, lang)}</span>
            <span className="studio-amount" aria-hidden="true" data-price={estimate.price}>{approx}{mad(shownPrice, lang)}</span>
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
          <span>{approx}{mad(estimate.price, lang)}</span>
          <button className="btn btn--primary" type="submit" tabIndex={-1}>{sc.order}</button>
        </div>
        <div className="studio-actions">
          <Btn variant="secondary" onClick={() => addToOrder(false)}>{sc.add}</Btn>
          {whatsapp && <Btn variant="text" onClick={openWhatsApp}>{sc.whatsapp}</Btn>}
        </div>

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
