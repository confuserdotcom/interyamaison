import type { ReactNode } from "react";
import { type Pt, arch, blob, ellipse, line, poly, rect, rotate, scale, sparkle } from "@/lib/sketch";
import { Sk } from "./Sk";

/*
 * The drawings of the content pages, in the same pencil and crayon as the
 * landing page. Small ones live in a 240 × 200 box, the process steps in
 * 320 × 300.
 */

const ticks = (x0: number, x1: number, y: number, step: number, h: number): Pt[][] => {
  const out: Pt[][] = [];
  for (let x = x0; x <= x1; x += step) out.push(line([x, y], [x, y - h]));
  return out;
};

const floor = (y: number, x0 = 20, x1 = 220, i = 6) => (
  <Sk pts={line([x0, y], [x1, y])} seed={y} w={1.6} c="var(--muted)" double={false} i={i} />
);

const glint = (x: number, y: number, i = 7) => (
  <>
    <Sk pts={line([x, y + 16], [x + 16, y])} seed={x} w={1.6} c="#fff" double={false} i={i} />
    <Sk pts={line([x + 5, y + 30], [x + 28, y + 7])} seed={x + 1} w={2.2} c="#fff" double={false} i={i} />
  </>
);

/* ── the four steps ─────────────────────────────────────── */

export const stepArt: ReactNode[] = [
  // measure: the tape runs along the wall where the mirror will go
  <>
    <Sk pts={blob(160, 150, 130, 118, 60, 4)} fill="var(--sky)" w={0} i={0} />
    <Sk pts={arch(160, 128, 120, 170, 60)} closed seed={1} dashed w={2} c="var(--brass-ink)" i={1} />
    <Sk pts={rect(70, 246, 64, 56, 14, 40)} closed seed={2} fill="var(--butter)" solid i={2} />
    <Sk pts={ellipse(70, 246, 14, 14, 20)} closed seed={3} w={1.8} double={false} i={3} />
    <Sk pts={line([102, 236], [282, 230])} seed={4} w={9} c="var(--butter)" double={false} i={3} />
    <Sk pts={line([102, 236], [282, 230])} seed={4} w={1.4} amp={0.6} i={3} />
    {ticks(116, 276, 234, 16, 6).map((p, k) => (
      <Sk key={k} pts={p} seed={10 + k} w={1.2} double={false} amp={0.3} i={4} />
    ))}
    <Sk pts={line([220, 40], [262, 92])} seed={5} w={7} c="var(--blush)" double={false} i={5} />
    <Sk pts={line([220, 40], [262, 92])} seed={5} w={1.4} amp={1.2} i={5} />
  </>,
  // cut: the machine's head follows the arch, chips fly
  <>
    <Sk pts={rect(160, 200, 250, 150, 6, 60)} closed seed={1} fill="var(--linen)" solid i={0} />
    <Sk pts={line([24, 44], [24, 280])} seed={2} w={2.4} i={1} />
    <Sk pts={line([296, 44], [296, 280])} seed={3} w={2.4} i={1} />
    <Sk pts={line([16, 52], [304, 52])} seed={4} w={3} i={2} />
    <Sk pts={rect(196, 78, 40, 48, 6, 30)} closed seed={5} fill="var(--butter)" solid i={3} />
    <Sk pts={line([196, 102], [196, 140])} seed={6} w={2.4} i={4} />
    <Sk pts={arch(160, 206, 96, 120, 60).slice(0, 44)} seed={7} w={2.6} c="var(--brass-ink)" i={5} />
    <Sk pts={arch(160, 206, 96, 120, 60)} closed seed={8} dashed w={1.4} c="var(--muted)" i={5} />
    <Sk pts={sparkle(222, 146, 9)} closed seed={9} amp={0.4} w={1.5} double={false} i={6} />
    <Sk pts={sparkle(176, 132, 6)} closed seed={10} amp={0.3} w={1.4} double={false} i={7} />
    <Sk pts={sparkle(240, 168, 5)} closed seed={11} amp={0.3} w={1.4} double={false} i={7} />
  </>,
  // finish: framed, bevelled, lit
  <>
    <Sk pts={ellipse(160, 140, 116, 124, 48)} fill="var(--butter)" w={0} amp={3} i={0} />
    <Sk pts={arch(160, 146, 128, 196, 64)} closed seed={1} fill="var(--sky)" solid w={2.6} i={1} />
    <Sk pts={scale(arch(160, 146, 128, 196, 64), 0.86, 160, 146)} closed seed={2} c="var(--brass)" w={3} double={false} i={2} />
    {glint(128, 92, 3)}
    <Sk pts={sparkle(256, 64, 13)} closed seed={3} amp={0.5} w={1.8} double={false} i={4} />
    <Sk pts={sparkle(64, 210, 10)} closed seed={4} amp={0.4} w={1.6} double={false} i={5} />
    <Sk pts={line([238, 262], [278, 210])} seed={5} w={2} i={6} />
    <Sk pts={rotate(rect(286, 198, 18, 30, 4, 24), 38, 286, 198)} closed seed={6} fill="var(--blush)" solid w={1.8} double={false} i={6} />
  </>,
  // hang: on the wall, level checked
  <>
    <Sk pts={rect(160, 140, 280, 220, 10, 60)} fill="var(--sage)" w={0} amp={2} i={0} />
    <Sk pts={line([160, 40], [126, 74])} seed={1} w={1.5} double={false} i={1} />
    <Sk pts={line([160, 40], [194, 74])} seed={2} w={1.5} double={false} i={1} />
    <Sk pts={ellipse(160, 38, 4, 4, 10)} closed seed={3} w={2} double={false} i={1} />
    <Sk pts={ellipse(160, 140, 70, 70, 60)} closed seed={4} fill="var(--sky)" solid w={2.6} i={2} />
    <Sk pts={ellipse(160, 140, 61, 61, 60)} closed seed={5} c="var(--brass)" w={2.4} double={false} i={3} />
    {glint(132, 106, 4)}
    <Sk pts={rect(160, 240, 150, 22, 6, 40)} closed seed={6} fill="var(--butter)" solid i={5} />
    <Sk pts={ellipse(160, 240, 12, 6, 16)} closed seed={7} fill="var(--sage)" solid w={1.4} double={false} i={6} />
    {floor(286, 10, 310, 7)}
  </>,
];

/* ── small drawings ─────────────────────────────────────── */

const machine = (
  <>
    <Sk pts={rect(120, 132, 190, 90, 6, 40)} closed seed={1} fill="var(--linen)" solid i={0} />
    <Sk pts={line([22, 40], [22, 184])} seed={2} w={2.2} i={1} />
    <Sk pts={line([218, 40], [218, 184])} seed={3} w={2.2} i={1} />
    <Sk pts={line([14, 46], [226, 46])} seed={4} w={2.6} i={2} />
    <Sk pts={rect(140, 66, 30, 34, 5, 24)} closed seed={5} fill="var(--butter)" solid i={3} />
    <Sk pts={line([140, 84], [140, 108])} seed={6} w={2} i={3} />
    <Sk pts={ellipse(120, 134, 36, 30, 40).slice(0, 28)} seed={7} w={2.4} c="var(--brass-ink)" i={4} />
    <Sk pts={sparkle(160, 108, 6)} closed seed={8} amp={0.3} w={1.4} double={false} i={5} />
  </>
);

const bench = (
  <>
    <Sk pts={blob(120, 96, 90, 74, 40, 3)} fill="var(--blush)" w={0} i={0} />
    <Sk pts={rect(108, 84, 76, 100, 4, 40)} closed seed={1} fill="var(--sky)" solid w={2.4} i={1} />
    <Sk pts={rect(108, 84, 62, 86, 2, 40)} closed seed={2} c="var(--brass)" w={2.2} double={false} i={2} />
    <Sk pts={line([24, 154], [216, 154])} seed={3} w={2.6} i={3} />
    <Sk pts={line([40, 156], [36, 192])} seed={4} i={4} />
    <Sk pts={line([200, 156], [204, 192])} seed={5} i={4} />
    <Sk pts={line([166, 150], [198, 112])} seed={6} w={2} i={5} />
    <Sk pts={rotate(rect(204, 104, 12, 20, 3, 20), 40, 204, 104)} closed seed={7} fill="var(--butter)" solid w={1.6} double={false} i={5} />
  </>
);

export const storefront = (
  <>
    <Sk pts={rect(120, 116, 190, 150, 4, 50)} closed seed={1} fill="var(--cream)" solid i={0} />
    <Sk pts={poly([[20, 58], [220, 58], [208, 82], [32, 82]], true)} closed seed={2} fill="var(--blush)" solid i={1} />
    {[44, 76, 108, 140, 172, 204].map((x, k) => (
      <Sk key={x} pts={line([x, 60], [x - 4, 80])} seed={20 + k} w={1.2} double={false} amp={0.3} i={2} />
    ))}
    <Sk pts={arch(78, 150, 52, 80, 40)} closed seed={3} fill="var(--sky)" solid w={2} i={3} />
    <Sk pts={rect(160, 140, 72, 60, 4, 30)} closed seed={4} fill="var(--sky)" solid w={2} i={3} />
    <Sk pts={ellipse(146, 136, 10, 16, 20)} closed seed={5} c="var(--brass)" w={1.8} double={false} i={4} />
    <Sk pts={arch(174, 140, 18, 32, 20)} closed seed={6} c="var(--brass)" w={1.8} double={false} i={4} />
    <Sk pts={rect(120, 34, 92, 22, 5, 30)} closed seed={7} fill="var(--butter)" solid w={1.8} i={5} />
    {floor(192, 10, 230, 6)}
  </>
);

const truck = (
  <>
    <Sk pts={rect(92, 108, 120, 78, 6, 40)} closed seed={1} fill="var(--butter)" solid i={0} />
    <Sk pts={poly([[154, 72], [196, 72], [216, 106], [216, 146], [154, 146]], true)} closed seed={2} fill="var(--sky)" solid i={1} />
    <Sk pts={poly([[164, 82], [192, 82], [204, 104], [164, 104]], true)} closed seed={3} fill="#fff" solid w={1.6} double={false} i={2} />
    <Sk pts={ellipse(66, 152, 16, 16, 24)} closed seed={4} fill="var(--ink)" solid w={2} i={3} />
    <Sk pts={ellipse(184, 152, 16, 16, 24)} closed seed={5} fill="var(--ink)" solid w={2} i={3} />
    <Sk pts={arch(92, 108, 36, 54, 30)} closed seed={6} c="var(--brass-ink)" w={2} double={false} i={4} />
    <Sk pts={line([8, 120], [24, 120])} seed={7} w={1.4} double={false} i={5} />
    <Sk pts={line([2, 136], [22, 136])} seed={8} w={1.4} double={false} i={5} />
    {floor(170, 10, 230, 6)}
  </>
);

const spray = (
  <>
    <Sk pts={blob(120, 104, 92, 78, 40, 6)} fill="var(--sage)" w={0} i={0} />
    <Sk pts={rect(92, 124, 50, 84, 10, 30)} closed seed={1} fill="var(--sky)" solid i={1} />
    <Sk pts={rect(92, 74, 30, 18, 4, 20)} closed seed={2} fill="var(--butter)" solid w={1.8} i={2} />
    <Sk pts={poly([[104, 68], [128, 64], [128, 76]], true)} closed seed={3} w={1.6} double={false} i={2} />
    {[0, 1, 2].map((k) => (
      <Sk key={k} pts={line([138, 66 + k * 6 - 6], [158, 58 + k * 10 - 10])} seed={30 + k} w={1.3} dashed i={3} />
    ))}
    <Sk pts={poly([[150, 130], [212, 120], [204, 176], [146, 172]], true)} closed seed={4} fill="var(--blush)" solid i={4} />
    <Sk pts={sparkle(188, 60, 10)} closed seed={5} amp={0.4} w={1.6} double={false} i={5} />
  </>
);

const question = (
  <>
    <Sk pts={blob(120, 98, 92, 80, 40, 8)} fill="var(--butter)" w={0} i={0} />
    <Sk pts={arch(108, 100, 96, 136, 50)} closed seed={1} fill="var(--sky)" solid w={2.4} i={1} />
    <Sk pts={[[92, 82], [96, 66], [112, 62], [124, 72], [120, 88], [108, 96], [108, 112]]} seed={2} w={3} c="var(--brass-ink)" i={2} />
    <Sk pts={ellipse(108, 128, 3, 3, 10)} closed seed={3} w={3} c="var(--brass-ink)" double={false} i={3} />
    <Sk pts={sparkle(186, 52, 12)} closed seed={4} amp={0.5} w={1.6} double={false} i={4} />
    <Sk pts={sparkle(178, 150, 8)} closed seed={5} amp={0.4} w={1.6} double={false} i={5} />
  </>
);

const series = (
  <>
    {[56, 120, 184].map((x, k) => (
      <Sk key={x} pts={arch(x, 96, 46, 92, 40)} closed seed={k + 1} fill={["var(--sky)", "var(--sage)", "var(--blush)"][k]} solid w={2.2} i={k} />
    ))}
    {[56, 120, 184].map((x, k) => (
      <Sk key={x} pts={rect(x, 168, 50, 26, 6, 30)} closed seed={k + 9} fill="var(--butter)" solid w={1.8} double={false} i={k + 3} />
    ))}
    {floor(186, 14, 226, 6)}
  </>
);

const shapes = (
  <>
    <Sk pts={blob(80, 92, 52, 64, 50, 11)} closed seed={1} fill="var(--sky)" solid w={2.4} i={0} />
    <Sk pts={rotate(arch(170, 82, 52, 84, 40), 8, 170, 82)} closed seed={2} fill="var(--sage)" solid w={2.2} i={1} />
    <Sk pts={ellipse(160, 160, 30, 22, 30)} closed seed={3} fill="var(--butter)" solid w={2} i={2} />
    <Sk pts={line([24, 182], [104, 160])} seed={4} w={2} dashed c="var(--brass-ink)" i={3} />
    <Sk pts={sparkle(212, 30, 10)} closed seed={5} amp={0.4} w={1.6} double={false} i={4} />
  </>
);

const emptyFrame = (
  <>
    <Sk pts={blob(120, 104, 94, 84, 40, 9)} fill="var(--blush)" w={0} i={0} />
    <Sk pts={rect(120, 100, 120, 150, 6, 48)} closed seed={1} fill="var(--paper)" solid w={4} c="var(--brass)" i={1} />
    <Sk pts={rect(120, 100, 96, 126, 2, 48)} closed seed={2} dashed w={1.5} c="var(--muted)" i={2} />
    <Sk pts={line([120, 8], [92, 26])} seed={3} w={1.4} double={false} i={3} />
    <Sk pts={line([120, 8], [148, 26])} seed={4} w={1.4} double={false} i={3} />
    <Sk pts={sparkle(206, 46, 10)} closed seed={5} amp={0.4} w={1.6} double={false} i={4} />
  </>
);

/* things the CNC makes */
const makeArt: ReactNode[] = [
  shapes,
  // sign
  <>
    <Sk pts={rect(120, 96, 180, 70, 10, 40)} closed seed={1} fill="var(--butter)" solid i={0} />
    <Sk pts={line([60, 86], [180, 84])} seed={2} w={5} c="var(--ink)" double={false} amp={0.5} i={1} />
    <Sk pts={line([80, 108], [160, 107])} seed={3} w={2} c="var(--brass-ink)" double={false} amp={0.5} i={2} />
    <Sk pts={line([60, 50], [60, 62])} seed={4} w={1.4} double={false} i={3} />
    <Sk pts={line([180, 50], [180, 62])} seed={5} w={1.4} double={false} i={3} />
    <Sk pts={line([40, 50], [200, 50])} seed={6} w={2.4} i={3} />
  </>,
  // pierced panel
  <>
    <Sk pts={rect(120, 100, 170, 150, 4, 40)} closed seed={1} fill="var(--linen)" solid i={0} />
    {[0, 1, 2].flatMap((r) =>
      [0, 1, 2, 3].map((c) => (
        <Sk key={`${r}${c}`} pts={arch(66 + c * 36, 56 + r * 44, 22, 32, 24)} closed seed={r * 4 + c + 2} fill="var(--paper)" solid w={1.4} double={false} amp={0.5} i={1 + r} />
      ))
    )}
  </>,
  // headboard
  <>
    <Sk pts={arch(120, 90, 170, 120, 50)} closed seed={1} fill="var(--sage)" solid i={0} />
    <Sk pts={arch(120, 92, 70, 84, 40)} closed seed={2} fill="var(--sky)" solid w={2} i={1} />
    <Sk pts={rect(120, 160, 200, 40, 10, 40)} closed seed={3} fill="var(--blush)" solid i={2} />
    <Sk pts={rect(82, 140, 54, 20, 8, 24)} closed seed={4} fill="var(--paper)" solid w={1.6} double={false} i={3} />
    <Sk pts={rect(158, 140, 54, 20, 8, 24)} closed seed={5} fill="var(--paper)" solid w={1.6} double={false} i={3} />
  </>,
  // shelf and stand
  <>
    <Sk pts={ellipse(120, 70, 46, 46, 40)} closed seed={1} fill="var(--sky)" solid w={2.2} i={0} />
    <Sk pts={line([40, 136], [200, 136])} seed={2} w={5} c="var(--brass)" double={false} i={1} />
    <Sk pts={line([40, 136], [200, 136])} seed={2} w={1.6} i={1} />
    <Sk pts={line([60, 138], [70, 160])} seed={3} w={1.6} double={false} i={2} />
    <Sk pts={line([180, 138], [170, 160])} seed={4} w={1.6} double={false} i={2} />
    <Sk pts={rect(82, 120, 22, 28, 6, 20)} closed seed={5} fill="var(--butter)" solid w={1.6} double={false} i={3} />
    <Sk pts={line([82, 106], [74, 88])} seed={6} w={1.4} double={false} i={4} />
    <Sk pts={line([82, 106], [92, 90])} seed={7} w={1.4} double={false} i={4} />
  </>,
  series,
];

/* the people we work with */
const forArt: ReactNode[] = [
  // hotel
  <>
    <Sk pts={rect(120, 60, 64, 64, 8, 30)} closed seed={1} fill="var(--sky)" solid w={2} i={0} />
    <Sk pts={rect(120, 140, 180, 44, 8, 40)} closed seed={2} fill="var(--paper)" solid i={1} />
    <Sk pts={rect(120, 128, 170, 22, 8, 40)} closed seed={3} fill="var(--blush)" solid w={1.6} double={false} i={2} />
    <Sk pts={rect(64, 114, 40, 16, 6, 20)} closed seed={4} fill="var(--butter)" solid w={1.4} double={false} i={3} />
    {floor(176, 20, 220, 4)}
  </>,
  // salon
  <>
    <Sk pts={ellipse(120, 62, 44, 44, 40)} closed seed={1} fill="var(--sky)" solid w={2.2} i={0} />
    <Sk pts={rect(120, 128, 60, 44, 12, 30)} closed seed={2} fill="var(--ink)" solid w={2} i={1} />
    <Sk pts={rect(120, 104, 50, 30, 10, 30)} closed seed={3} fill="var(--ink)" solid w={2} i={1} />
    <Sk pts={line([120, 150], [120, 176])} seed={4} w={2.4} i={2} />
    <Sk pts={line([96, 178], [144, 178])} seed={5} w={2.4} i={2} />
    <Sk pts={ellipse(180, 52, 8, 8, 16)} closed seed={6} fill="var(--butter)" solid w={1.4} double={false} i={3} />
    <Sk pts={ellipse(60, 52, 8, 8, 16)} closed seed={7} fill="var(--butter)" solid w={1.4} double={false} i={3} />
  </>,
  // café
  <>
    <Sk pts={arch(120, 66, 70, 96, 40)} closed seed={1} fill="var(--sage)" solid w={2} i={0} />
    <Sk pts={line([60, 140], [180, 140])} seed={2} w={3} i={1} />
    <Sk pts={line([120, 142], [120, 182])} seed={3} w={2.4} i={1} />
    <Sk pts={rect(96, 128, 18, 20, 4, 20)} closed seed={4} fill="var(--paper)" solid w={1.6} double={false} i={2} />
    <Sk pts={[[104, 116], [100, 106], [106, 98]]} seed={5} w={1.2} double={false} i={3} />
    <Sk pts={rect(146, 126, 14, 24, 3, 20)} closed seed={6} fill="var(--blush)" solid w={1.6} double={false} i={2} />
  </>,
  // office
  <>
    <Sk pts={rect(120, 58, 120, 60, 6, 40)} closed seed={1} fill="var(--sky)" solid w={2} i={0} />
    <Sk pts={line([40, 140], [200, 140])} seed={2} w={3} i={1} />
    <Sk pts={line([52, 142], [52, 182])} seed={3} w={2} i={1} />
    <Sk pts={line([188, 142], [188, 182])} seed={4} w={2} i={1} />
    <Sk pts={poly([[88, 136], [96, 108], [140, 108], [132, 136]], true)} closed seed={5} fill="var(--butter)" solid w={1.6} double={false} i={2} />
    <Sk pts={rect(168, 124, 16, 22, 4, 20)} closed seed={6} fill="var(--sage)" solid w={1.4} double={false} i={3} />
  </>,
  // architects
  <>
    <Sk pts={rotate(rect(120, 104, 150, 110, 4, 40), -4, 120, 104)} closed seed={1} fill="var(--paper)" solid i={0} />
    <Sk pts={rotate(arch(100, 104, 40, 64, 30), -4, 120, 104)} closed seed={2} dashed w={1.4} c="var(--brass-ink)" i={1} />
    <Sk pts={poly([[140, 150], [196, 150], [140, 94]], true)} closed seed={3} fill="var(--sage)" solid i={2} />
    <Sk pts={line([60, 40], [100, 80])} seed={4} w={6} c="var(--blush)" double={false} i={3} />
    <Sk pts={line([60, 40], [100, 80])} seed={4} w={1.4} amp={1} i={3} />
  </>,
];

const howArt: ReactNode[] = [
  // send: a sketch on paper
  <>
    <Sk pts={rotate(rect(120, 100, 120, 150, 4, 40), -6, 120, 100)} closed seed={1} fill="var(--paper)" solid i={0} />
    <Sk pts={rotate(arch(120, 104, 54, 82, 30), -6, 120, 100)} closed seed={2} w={2} c="var(--brass-ink)" i={1} />
    <Sk pts={rotate(line([88, 160], [152, 160]), -6, 120, 100)} seed={3} w={1.4} dashed i={2} />
    <Sk pts={sparkle(196, 40, 10)} closed seed={4} amp={0.4} w={1.6} double={false} i={3} />
  </>,
  // check: magnifier over the drawing
  <>
    <Sk pts={rect(108, 100, 130, 120, 4, 40)} closed seed={1} fill="var(--sky)" solid i={0} />
    <Sk pts={ellipse(140, 92, 36, 36, 40)} closed seed={2} fill="var(--paper)" solid w={2.6} i={1} />
    <Sk pts={line([166, 118], [204, 158])} seed={3} w={6} double={false} i={2} />
    <Sk pts={[[124, 94], [136, 106], [158, 78]]} seed={4} w={3} c="var(--brass-ink)" double={false} i={3} />
  </>,
  truck,
];

export const pageArt = { machine, bench, storefront, truck, spray, question, series, shapes, emptyFrame, makeArt, forArt, howArt };
