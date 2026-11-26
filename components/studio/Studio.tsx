"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { type Locale, dicts } from "@/lib/site";
import { shopCopy } from "@/lib/shop/copy";
import { DEFAULT_RATES, type Rates } from "@/lib/shop/pricing";
import type { Product } from "@/lib/shop/catalog";
import { Choice, Group } from "./controls";
import { KINDS, PL } from "./studioCopy";
import { useStudioState } from "./useStudioState";
import { PiecePanel } from "./PiecePanel";
import { PositionPanel } from "./PositionPanel";
import { WallPanel } from "./WallPanel";
import { ViewPanel } from "./ViewPanel";
import { OrderPanel } from "./OrderPanel";
import type { Capture } from "./exportImage";
import { type Box, type Guide, furnitureOf, guides as wallGuides, pieceSize, setBox, snap } from "@/lib/placement";

// three.js only loads here, when someone opens the configurator
const Scene = dynamic(() => import("./Scene"), { ssr: false });

/**
 * The 3D studio: the view on one side, the panel on the other. The state lives in
 * `useStudioState` (the link is its source); each panel edits one part of it.
 */
export function Studio({ lang, rates = DEFAULT_RATES, depositPct = 0.3, whatsapp = null, products = [] }: { lang: Locale; rates?: Rates; depositPct?: number; whatsapp?: string | null; products?: Product[] }) {
  const s = dicts[lang].studio;
  const sc = shopCopy[lang].studio;
  const pl = PL[lang];
  const st = useStudioState();
  const { kind, pickKind, piece, pieceImage, spec, set, view, close, setClose, awake, place, setPlace } = st;

  // while a piece is dragged it snaps to the wall's lines within 3 cm; the lines it found show until it is let go
  const [shown, setShown] = useState<Guide[]>([]);
  const snapTo = (b: Box, done?: boolean) => {
    const res = snap(b, wallGuides(furnitureOf(spec.room)));
    setShown(done ? [] : res.hit);
    return res.box;
  };
  const placeMirror = (x: number, y: number, done?: boolean) => {
    setClose(false);
    const b = setBox({ x, y }, "row", spec.qty, spec.width, spec.height);
    const s2 = snapTo(spec.mount === "wall" ? b : { ...b, y: 0 }, done);
    set({ x: Math.round(x + s2.x - b.x), y: spec.mount === "wall" ? Math.round(y + s2.y - b.y) : spec.y });
  };
  const placePiece = (x: number, y: number, done?: boolean) => {
    const size = piece && pieceSize(piece);
    if (!size) return;
    const b = snapTo({ x, y, ...size }, done);
    setPlace(b.x, b.y);
  };

  // the downloadable picture: the scene hands over how to make it once it is ready
  const [shoot, setShoot] = useState<Capture | null>(null);
  const onCapture = useCallback((c: Capture | null) => setShoot(() => c), []);

  return (
    <div className="studio">
      <div className="studio-view" data-lenis-prevent>
        {awake && (
          <Scene
            spec={spec} view={view} piece={piece} pieceImage={pieceImage}
            onPlace={placeMirror} close={close && !piece} onCapture={onCapture}
            place={place} onPlacePiece={placePiece} guides={shown}
            fallback={<p className="studio-fallback">{s.noWebgl}</p>}
          />
        )}
        <ViewPanel lang={lang} st={st} />
      </div>

      <OrderPanel lang={lang} st={st} rates={rates} depositPct={depositPct} whatsapp={whatsapp} products={products} shoot={shoot}>
        <fieldset className="kind-switch">
          <legend className="tag">{sc.type}</legend>
          <Choice name="kind" ids={KINDS} value={kind} label={(id) => sc.types[id]} onPick={pickKind} />
        </fieldset>
        <h1>{kind === "mirror" ? s.h1 : `${sc.types[kind]} ${lang === "fr" ? "sur mesure" : "made to measure"}`}</h1>

        <PiecePanel lang={lang} st={st} />

        <Group title={pl.advanced} onZoom={setClose}>
          <WallPanel lang={lang} st={st} />
          <PositionPanel lang={lang} st={st} />
        </Group>
      </OrderPanel>
    </div>
  );
}
