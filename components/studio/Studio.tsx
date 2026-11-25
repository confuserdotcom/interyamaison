"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { exportName } from "@/lib/exportSize";
import {
  LIMITS, type MirrorSpec, enterRoom, fromQuery, heightRange, isRound, ledIds, measure, mountIds, normalize,
  slideRange, studioFrameIds, thicknessIds, toQuery, toneIds,
} from "@/lib/mirror";
import { WALLS, roomIds, wallIds } from "@/lib/rooms";
import { type Locale, dicts, glassIds, shapeIds } from "@/lib/site";
import { track } from "@vercel/analytics";
import { cart } from "@/components/shop/cart";
import { UPLOAD_KEY } from "@/components/shop/PhotoTool";
import { shopCopy } from "@/lib/shop/copy";
import { mad } from "@/lib/shop/order";
import {
  type PieceKind, type PieceSpec, PIECE_LIMITS, artFrames, defaultPiece, neonBackings, neonColors, neonFonts, paperColors, patterns,
  pieceFromQuery, pieceToQuery, woodStyles, woods, NEON_HEX, WOOD_HEX, PAPER_HEX, ART_FRAME_HEX, neonHeight,
} from "@/lib/shop/pieces";
import { DEFAULT_RATES, type Rates, priceFor } from "@/lib/shop/pricing";
import type { Product } from "@/lib/shop/catalog";
import { usePriceCount } from "@/components/motion/usePriceCount";
import { Btn } from "@/components/site/Btn";
import type { Capture } from "./exportImage";
import type { View } from "./Scene";

// three.js only loads here, when someone opens the configurator
const Scene = dynamic(() => import("./Scene"), { ssr: false });

// the link's query: nothing on the server (the page is built once for everyone), the real one in the browser
const noSubscribe = () => () => {};
const readSearch = () => window.location.search;
const serverSearch = () => null;

const SWATCH: Record<string, string> = {
  brass: "var(--brass)", oak: "#C9A77C", walnut: "#7A5238", black: "var(--ink)", none: "transparent",
  clear: "var(--sky)", bronze: "#E6CBAA", smoked: "#BDB7B2",
  warm: "#ffd49a", neutral: "#fff0dc", cool: "#dfeeff",
};

function Choice<T extends string>({ name, ids, value, label, swatch, onPick }: {
  name: string; ids: readonly T[]; value: T; label: (id: T) => string; swatch?: (id: T) => string; onPick: (id: T) => void;
}) {
  return (
    <div className="chips">
      {ids.map((id) => (
        <label key={id} className="chip">
          <input type="radio" name={name} checked={value === id} onChange={() => onPick(id)} />
          <span>{swatch && <b style={{ background: swatch(id) }} />}{label(id)}</span>
        </label>
      ))}
    </div>
  );
}

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <label className="chip">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function Slider({ label, value, min, max, step = 1, unit = "cm", onChange }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (n: number) => void;
}) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={min >= max} onChange={(e) => onChange(+e.target.value)} />
      <output>{value}{unit && ` ${unit}`}</output>
    </label>
  );
}

/**
 * A panel group. A `zoom` group (frame and glass, lighting) asks for the
 * close-up when it opens or when something in it is picked; it is let go
 * when no zoom group is left open. Opening any other group asks for the room.
 */
function Group({ title, open = false, zoom = false, onZoom, children }: {
  title: string; open?: boolean; zoom?: boolean; onZoom?: (on: boolean) => void; children: ReactNode;
}) {
  return (
    <details
      className="group" open={open} data-zoom={zoom || undefined}
      onChangeCapture={zoom ? () => onZoom?.(true) : undefined}
      onToggle={(e) => {
        const d = e.currentTarget as HTMLDetailsElement;
        if (zoom) onZoom?.(!!d.parentElement?.querySelector("details[data-zoom][open]"));
        else if (d.open) onZoom?.(false);
      }}
    >
      <summary>{title}</summary>
      <div className="group-body">{children}</div>
    </details>
  );
}

const KINDS = ["mirror", "neon", "art", "wood", "wallpaper"] as const;
type Kind = (typeof KINDS)[number];
const kindOf = (q: URLSearchParams): Kind => (KINDS.includes(q.get("type") as Kind) ? (q.get("type") as Kind) : "mirror");

const PL = {
  fr: {
    neon: { text: "Votre texte", textHelp: "Un mot, un prénom, une phrase (Entrée pour une 2e ligne).", font: "Écriture", fonts: { script: "Manuscrite", sans: "Moderne", serif: "Classique", arabic: "Arabe" }, color: "Couleur", colors: { warm: "Blanc chaud", white: "Blanc froid", pink: "Rose", red: "Rouge", blue: "Bleu", green: "Vert", purple: "Violet", rgb: "Multicolore" }, width: "Largeur", backing: "Support", backings: { clear: "Acrylique transparent", black: "Acrylique noir", cut: "Découpé à la forme" }, outdoor: "Usage extérieur (étanche)", drawing: "Votre dessin, tracé en néon" },
    art: { size: "Format", frame: "Cadre", frames: { none: "Sans cadre", black: "Noir", oak: "Chêne", brass: "Doré", white: "Blanc" }, art: "Œuvre", own: "Votre image" },
    wood: { style: "Style", styles: { slats: "Tasseaux", screen: "Claustra moucharabieh", panel: "Panneau plein" }, wood: "Bois", woods: { oak: "Chêne", walnut: "Noyer", black: "Noir", white: "Blanc" }, led: "Ruban LED en haut" },
    paper: { pattern: "Motif", patterns: { arches: "Arches", zellige: "Zellige", stripes: "Rayures", palms: "Palmes", plain: "Uni", custom: "Votre image" }, color: "Couleur", colors: { terracotta: "Terre cuite", sage: "Sauge", sand: "Sable", green: "Vert", blue: "Bleu de Fès", blush: "Rose poudré" }, area: "Surface du mur", hanging: "Pose par l’atelier" },
    groups: { piece: "La pièce", look: "Finition", size: "Taille" },
    advanced: "Pièce et mur",
  },
  en: {
    neon: { text: "Your text", textHelp: "A word, a name, a phrase (Enter for a second line).", font: "Lettering", fonts: { script: "Handwritten", sans: "Modern", serif: "Classic", arabic: "Arabic" }, color: "Colour", colors: { warm: "Warm white", white: "Cool white", pink: "Pink", red: "Red", blue: "Blue", green: "Green", purple: "Purple", rgb: "Multicolour" }, width: "Width", backing: "Backing", backings: { clear: "Clear acrylic", black: "Black acrylic", cut: "Cut to shape" }, outdoor: "Outdoor use (waterproof)", drawing: "Your drawing, traced in neon" },
    art: { size: "Size", frame: "Frame", frames: { none: "No frame", black: "Black", oak: "Oak", brass: "Gold", white: "White" }, art: "Artwork", own: "Your image" },
    wood: { style: "Style", styles: { slats: "Slats", screen: "Mashrabiya screen", panel: "Solid panel" }, wood: "Wood", woods: { oak: "Oak", walnut: "Walnut", black: "Black", white: "White" }, led: "LED strip on top" },
    paper: { pattern: "Pattern", patterns: { arches: "Arches", zellige: "Zellige", stripes: "Stripes", palms: "Palms", plain: "Plain", custom: "Your image" }, color: "Colour", colors: { terracotta: "Terracotta", sage: "Sage", sand: "Sand", green: "Green", blue: "Fez blue", blush: "Blush" }, area: "Wall area", hanging: "Hung by the atelier" },
    groups: { piece: "The piece", look: "Finish", size: "Size" },
    advanced: "Room and wall",
  },
};

export function Studio({ lang, rates = DEFAULT_RATES, depositPct = 0.3, whatsapp = null, products = [] }: { lang: Locale; rates?: Rates; depositPct?: number; whatsapp?: string | null; products?: Product[] }) {
  const t = dicts[lang];
  const s = t.studio;
  const st = shopCopy[lang].studio;
  const pl = PL[lang];
  const router = useRouter();
  // the page is built ahead of time with the default mirror, so the panel shows at once;
  // the mirror in the link (only the browser knows it) is read as soon as the page wakes up
  const search = useSyncExternalStore(noSubscribe, readSearch, serverSearch);
  const linkRead = search !== null;
  const query = useMemo(() => new URLSearchParams(search ?? ""), [search]);
  const fromLink = useMemo(() => fromQuery(query), [query]);
  const [ownKind, setOwnKind] = useState<Kind | null>(null);
  const kind = ownKind ?? kindOf(query);
  const [ownPiece, setOwnPiece] = useState<PieceSpec | null>(null);
  const piece: PieceSpec | null = kind === "mirror" ? null : ownPiece?.kind === kind ? ownPiece : (kindOf(query) === kind ? pieceFromQuery(kind as PieceKind, query) : defaultPiece(kind as PieceKind));
  const setPiece = (patch: Record<string, unknown>) => setOwnPiece({ ...(piece as PieceSpec), ...patch } as PieceSpec);
  const upload = query.get("upload") ?? undefined;
  const fromSlug = query.get("from") ?? undefined;
  // the customer's picture: a stored upload, or the one kept in this browser by the photo page
  const pieceImage = useMemo(() => {
    const im = piece && "image" in piece ? piece.image : undefined;
    if (im !== "session") return im;
    try { return sessionStorage.getItem(UPLOAD_KEY) ?? undefined; } catch { return undefined; }
  }, [piece]);
  // what the visitor changed; until then the mirror is the one in the link
  const [own, setOwn] = useState<MirrorSpec | null>(null);
  const spec = own ?? fromLink;
  const setSpec = (next: (cur: MirrorSpec) => MirrorSpec) => setOwn((cur) => next(cur ?? fromLink));
  // three.js waits until the page is ready to use, so loading it never holds up the first taps
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!linkRead) return;
    const ric = window.requestIdleCallback;
    if (!ric) {
      const id = setTimeout(() => setAwake(true), 200);
      return () => clearTimeout(id);
    }
    const id = ric(() => setAwake(true), { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }, [linkRead]);
  const [view, setView] = useState<View>({ steam: false, evening: false, figure: false, dims: true });

  // the close-up: opening "Frame and glass" or "Lighting", or picking in them, flies to the corner;
  // any other group, moving the mirror, or the button brings the room back
  const [close, setClose] = useState(false);
  // the downloadable picture: the scene hands over how to make it once it is ready
  const [shoot, setShoot] = useState<Capture | null>(null);
  const onCapture = useCallback((c: Capture | null) => setShoot(() => c), []);
  const [imageOnly, setImageOnly] = useState(false);
  const [exporting, setExporting] = useState<"idle" | "busy" | "failed">("idle");

  const set = (patch: Partial<MirrorSpec>) => setSpec((cur) => normalize({ ...cur, ...patch }));
  const show = (patch: Partial<View>) => setView((cur) => ({ ...cur, ...patch }));

  // the link always describes what is on screen, so it can be shared as is
  // (not before the link has been read: the default mirror would overwrite it)
  useEffect(() => {
    if (!linkRead) return;
    const extra = new URLSearchParams();
    if (upload) extra.set("upload", upload);
    if (fromSlug) extra.set("from", fromSlug);
    const room = `r=${spec.room}&c=${spec.wall}`;
    const q = piece ? `${pieceToQuery(piece)}&${room}` : toQuery(spec);
    window.history.replaceState(null, "", `?${q}${extra.size ? `&${extra}` : ""}`);
  }, [spec, piece, linkRead, upload, fromSlug]);

  // opened from a product page: its catalogue price holds while the size is one it is sold in (eng D3)
  const product = fromSlug ? products.find((p) => p.slug === fromSlug && (p.config?.type ?? null) === kind) ?? null : null;
  const quote = priceFor({ from: "studio", spec: piece ?? spec, product }, rates);
  const estimate = { price: quote.total, low: quote.low, high: quote.high };
  const approx = quote.estimate ? "≈ " : "";
  const shownPrice = usePriceCount(estimate.price);
  const pieceTitle = st.types[kind];

  const round = isRound(spec.shape);
  const wall = spec.mount === "wall";
  const [low, high] = heightRange(spec);
  const reach = slideRange(spec);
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

  const pieceRows = (): [string, string][] => {
    if (!piece) return rows.filter(([k]) => k !== s.room && k !== s.mount);
    switch (piece.kind) {
      case "neon": return [[pl.neon.text, piece.image ? pl.neon.drawing : `« ${piece.text.replace(/\n/g, " / ")} »`], [pl.neon.font, pl.neon.fonts[piece.font]], [pl.neon.color, pl.neon.colors[piece.color]], [s.dimensions, `${piece.width} × ${neonHeight(piece)} cm`], [pl.neon.backing, pl.neon.backings[piece.backing]]];
      case "art": return [[pl.art.art, piece.image ? pl.art.own : piece.art], [pl.art.size, `${piece.width} × ${piece.height} cm`], [pl.art.frame, pl.art.frames[piece.frame]]];
      case "wood": return [[pl.wood.style, pl.wood.styles[piece.style]], [pl.wood.wood, pl.wood.woods[piece.wood]], [s.dimensions, `${piece.width} × ${piece.height} cm`]];
      case "wallpaper": return [[pl.paper.pattern, pl.paper.patterns[piece.pattern]], [pl.paper.color, pl.paper.colors[piece.color]], [pl.paper.area, `${piece.area} m²`]];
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

  const pickKind = (k: Kind) => { setOwnKind(k); setOwnPiece(null); setClose(false); };

  return (
    <div className="studio">
      <div className="studio-view" data-lenis-prevent>
        {awake && (
          <Scene
            spec={spec} view={view} piece={piece} pieceImage={pieceImage}
            onPlace={(x, y) => { setClose(false); set({ x, y }); }} close={close && !piece} onCapture={onCapture}
            fallback={<p className="studio-fallback">{s.noWebgl}</p>}
          />
        )}
        {!close && !piece && <p className="studio-hint" aria-hidden="true">{wall ? s.hintWall : s.hint}</p>}
        {close && !piece && (
          <button type="button" className="chip studio-back" onClick={() => setClose(false)}>
            <span>{s.backToRoom}</span>
          </button>
        )}
        <div className="studio-quick">
          <Toggle on={view.evening} label={s.evening} onChange={(evening) => show({ evening })} />
          {!piece && <Toggle on={view.dims} label={s.dims} onChange={(dims) => show({ dims })} />}
          <Toggle on={view.figure} label={s.figure} onChange={(figure) => show({ figure })} />
        </div>
      </div>

      <form className="studio-panel" onSubmit={(e) => { e.preventDefault(); addToOrder(true); }}>
        <fieldset className="kind-switch">
          <legend className="tag">{st.type}</legend>
          <Choice name="kind" ids={KINDS} value={kind} label={(id) => st.types[id]} onPick={pickKind} />
        </fieldset>
        <h1>{kind === "mirror" ? s.h1 : `${pieceTitle} ${lang === "fr" ? "sur mesure" : "made to measure"}`}</h1>

        {piece?.kind === "neon" && (
          <>
            <Group title={pl.groups.piece} open onZoom={setClose}>
              {!piece.image && (
                <label className="text-field">
                  <span>{pl.neon.text}</span>
                  <textarea rows={2} maxLength={PIECE_LIMITS.neon.text} value={piece.text} onChange={(e) => setPiece({ text: e.target.value.slice(0, PIECE_LIMITS.neon.text) || " " })} />
                  <small>{pl.neon.textHelp}</small>
                </label>
              )}
              {piece.image && <p className="studio-note">{pl.neon.drawing}</p>}
              {!piece.image && (
                <fieldset>
                  <legend>{pl.neon.font}</legend>
                  <Choice name="font" ids={neonFonts} value={piece.font} label={(id) => pl.neon.fonts[id]} onPick={(font) => setPiece({ font })} />
                </fieldset>
              )}
              <fieldset>
                <legend>{pl.neon.color}</legend>
                <Choice name="ncolor" ids={neonColors} value={piece.color} label={(id) => pl.neon.colors[id]} swatch={(id) => NEON_HEX[id]} onPick={(color) => setPiece({ color })} />
              </fieldset>
            </Group>
            <Group title={pl.groups.size} open onZoom={setClose}>
              <Slider label={s.width} value={piece.width} min={PIECE_LIMITS.neon.width[0]} max={PIECE_LIMITS.neon.width[1]} step={5} onChange={(width) => setPiece({ width })} />
              <fieldset>
                <legend>{pl.neon.backing}</legend>
                <Choice name="backing" ids={neonBackings} value={piece.backing} label={(id) => pl.neon.backings[id]} onPick={(backing) => setPiece({ backing })} />
                <div className="chips gap-top"><Toggle on={piece.outdoor} label={pl.neon.outdoor} onChange={(outdoor) => setPiece({ outdoor })} /></div>
              </fieldset>
            </Group>
          </>
        )}

        {piece?.kind === "art" && (
          <Group title={pl.groups.piece} open onZoom={setClose}>
            <Slider label={s.width} value={piece.width} min={PIECE_LIMITS.art.width[0]} max={PIECE_LIMITS.art.width[1]} step={5} onChange={(width) => setPiece({ width })} />
            <Slider label={s.height} value={piece.height} min={PIECE_LIMITS.art.height[0]} max={PIECE_LIMITS.art.height[1]} step={5} onChange={(height) => setPiece({ height })} />
            <button type="button" className="text-btn" onClick={() => setPiece({ width: piece.height, height: piece.width })}>{s.rotate}</button>
            <fieldset>
              <legend>{pl.art.frame}</legend>
              <Choice name="aframe" ids={artFrames} value={piece.frame} label={(id) => pl.art.frames[id]} swatch={(id) => ART_FRAME_HEX[id]} onPick={(frame) => setPiece({ frame })} />
            </fieldset>
          </Group>
        )}

        {piece?.kind === "wood" && (
          <Group title={pl.groups.piece} open onZoom={setClose}>
            <fieldset>
              <legend>{pl.wood.style}</legend>
              <Choice name="wstyle" ids={woodStyles} value={piece.style} label={(id) => pl.wood.styles[id]} onPick={(style) => setPiece({ style })} />
            </fieldset>
            <fieldset>
              <legend>{pl.wood.wood}</legend>
              <Choice name="wood" ids={woods} value={piece.wood} label={(id) => pl.wood.woods[id]} swatch={(id) => WOOD_HEX[id]} onPick={(wood) => setPiece({ wood })} />
            </fieldset>
            <Slider label={s.width} value={piece.width} min={PIECE_LIMITS.wood.width[0]} max={PIECE_LIMITS.wood.width[1]} step={10} onChange={(width) => setPiece({ width })} />
            <Slider label={s.height} value={piece.height} min={PIECE_LIMITS.wood.height[0]} max={PIECE_LIMITS.wood.height[1]} step={10} onChange={(height) => setPiece({ height })} />
            {piece.style === "slats" && <div className="chips gap-top"><Toggle on={piece.led} label={pl.wood.led} onChange={(led) => setPiece({ led })} /></div>}
          </Group>
        )}

        {piece?.kind === "wallpaper" && (
          <Group title={pl.groups.piece} open onZoom={setClose}>
            <fieldset>
              <legend>{pl.paper.pattern}</legend>
              <Choice name="pattern" ids={piece.image ? patterns : patterns.filter((x) => x !== "custom")} value={piece.pattern} label={(id) => pl.paper.patterns[id]} onPick={(pattern) => setPiece({ pattern })} />
            </fieldset>
            {piece.pattern !== "custom" && (
              <fieldset>
                <legend>{pl.paper.color}</legend>
                <Choice name="pcolor" ids={paperColors} value={piece.color} label={(id) => pl.paper.colors[id]} swatch={(id) => PAPER_HEX[id]} onPick={(color) => setPiece({ color })} />
              </fieldset>
            )}
            <Slider label={pl.paper.area} value={piece.area} min={PIECE_LIMITS.wallpaper.area[0]} max={PIECE_LIMITS.wallpaper.area[1]} unit="m²" onChange={(area) => setPiece({ area })} />
            <div className="chips gap-top"><Toggle on={piece.hanging} label={pl.paper.hanging} onChange={(hanging) => setPiece({ hanging })} /></div>
          </Group>
        )}

        {!piece && (
          <>
            <Group title={s.groups.shape} open onZoom={setClose}>
              <fieldset>
                <legend>{t.config.shape}</legend>
                <Choice name="shape" ids={shapeIds} value={spec.shape} label={(id) => t.config.shapes[id]} onPick={(shape) => set({ shape })} />
              </fieldset>
              <fieldset>
                <legend>{s.dimensions}</legend>
                <Slider label={round ? s.diameterLabel : s.width} value={spec.width} min={LIMITS.width[0]} max={LIMITS.width[1]} step={LIMITS.step} onChange={(width) => set({ width })} />
                {!round && <Slider label={s.height} value={spec.height} min={LIMITS.height[0]} max={LIMITS.height[1]} step={LIMITS.step} onChange={(height) => set({ height })} />}
                {!round && (
                  <button type="button" className="text-btn" onClick={() => set({ width: spec.height, height: spec.width })}>{s.rotate}</button>
                )}
              </fieldset>
              <fieldset>
                <legend>{s.qty}</legend>
                <Slider label={s.qtyLabel} value={spec.qty} min={LIMITS.qty[0]} max={LIMITS.qty[1]} unit="" onChange={(qty) => set({ qty })} />
              </fieldset>
            </Group>

            <Group title={s.groups.finish} zoom onZoom={setClose}>
              <fieldset>
                <legend>{t.config.frame}</legend>
                <Choice
                  name="frame" ids={studioFrameIds} value={spec.frame} swatch={(id) => SWATCH[id]}
                  label={(id) => (id === "none" ? s.noFrame : t.config.frames[id])} onPick={(frame) => set({ frame })}
                />
              </fieldset>
              {spec.frame !== "none" && (
                <fieldset>
                  <legend>{s.thickness}</legend>
                  <Choice name="thickness" ids={thicknessIds} value={spec.thickness} label={(id) => s.thicknesses[id]} onPick={(thickness) => set({ thickness })} />
                </fieldset>
              )}
              <fieldset>
                <legend>{t.config.glass}</legend>
                <Choice name="glass" ids={glassIds} value={spec.glass} label={(id) => t.config.glasses[id]} swatch={(id) => SWATCH[id]} onPick={(glass) => set({ glass })} />
                <div className="chips gap-top">
                  <Toggle on={spec.bevel} label={s.bevel} onChange={(bevel) => set({ bevel })} />
                  <Toggle on={spec.antifog} label={t.config.fog} onChange={(antifog) => set({ antifog })} />
                  <Toggle on={view.steam} label={s.steam} onChange={(steam) => show({ steam })} />
                </div>
              </fieldset>
            </Group>

            <Group title={s.groups.light} zoom onZoom={setClose}>
              <fieldset>
                <legend>{t.config.led}</legend>
                <Choice name="led" ids={ledIds} value={spec.led} label={(id) => s.leds[id]} onPick={(led) => set({ led })} />
              </fieldset>
              {spec.led !== "none" && (
                <fieldset>
                  <legend>{s.tone}</legend>
                  <Choice name="tone" ids={toneIds} value={spec.tone} label={(id) => s.tones[id]} swatch={(id) => SWATCH[id]} onPick={(tone) => set({ tone })} />
                </fieldset>
              )}
            </Group>
          </>
        )}

        <Group title={pl.advanced} onZoom={setClose}>
          <fieldset>
            <legend>{s.room}</legend>
            <Choice name="room" ids={roomIds} value={spec.room} label={(id) => s.rooms[id]} onPick={(room) => setSpec((cur) => enterRoom(cur, room))} />
          </fieldset>
          <fieldset>
            <legend>{s.wall}</legend>
            <Choice name="wall" ids={wallIds} value={spec.wall} label={(id) => s.walls[id]} swatch={(id) => WALLS[id]} onPick={(c) => set({ wall: c })} />
          </fieldset>
          {!piece && (
            <>
              <fieldset>
                <legend>{s.mount}</legend>
                <Choice name="mount" ids={mountIds} value={spec.mount} label={(id) => s.mounts[id]} onPick={(mount) => set({ mount })} />
              </fieldset>
              <fieldset>
                <legend>{s.where}</legend>
                <Slider label={s.posX} value={spec.x} min={-reach} max={reach} onChange={(x) => set({ x })} />
                {wall && <Slider label={s.posY} value={spec.y} min={low} max={high} onChange={(y) => set({ y })} />}
              </fieldset>
            </>
          )}
        </Group>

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
          <p className="tag">{quote.estimate ? st.estimate : st.catalogPrice}</p>
          <p className="studio-amount-wrap">
            <span className="sr-only" aria-live="polite">{approx}{mad(estimate.price, lang)}</span>
            <span className="studio-amount" aria-hidden="true" data-price={estimate.price}>{approx}{mad(shownPrice, lang)}</span>
          </p>
          {quote.estimate
            ? <p className="studio-note">{st.estimateRange(mad(estimate.low, lang), mad(estimate.high, lang))}. {st.estimateNote}</p>
            : <p className="studio-note">{st.catalogNote(product!.name)}</p>}
          {product && <p className="studio-note"><a className="link" href={`/${lang}/produit/${product.slug}`}>{st.backTo(product.name)}</a></p>}
          <p className="studio-note">{shopCopy[lang].trust.deposit(Math.round(depositPct * 100))}.</p>
        </div>

        <Btn type="submit" className="btn--full">{st.order}</Btn>
        {/* on a phone the price and the button stay in reach while the options scroll */}
        <div className="studio-bar" aria-hidden="true">
          <span>{approx}{mad(estimate.price, lang)}</span>
          <button className="btn btn--primary" type="submit" tabIndex={-1}>{st.order}</button>
        </div>
        <div className="studio-actions">
          <Btn variant="secondary" onClick={() => addToOrder(false)}>{st.add}</Btn>
          {whatsapp && <Btn variant="text" onClick={openWhatsApp}>{st.whatsapp}</Btn>}
        </div>

        <div className="studio-export">
          <button type="button" className="btn btn--secondary" disabled={!shoot || exporting === "busy"} onClick={download}>
            {exporting === "busy" ? s.exporting : s.download}
          </button>
          <Toggle on={imageOnly} label={s.imageOnly} onChange={setImageOnly} />
          <p className="studio-note" aria-live="polite">{exporting === "failed" ? s.exportFailed : s.downloadNote}</p>
        </div>
      </form>
    </div>
  );
}
