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
  const { kind, pickKind, piece, pieceImage, spec, set, view, close, setClose, awake } = st;

  // the downloadable picture: the scene hands over how to make it once it is ready
  const [shoot, setShoot] = useState<Capture | null>(null);
  const onCapture = useCallback((c: Capture | null) => setShoot(() => c), []);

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
