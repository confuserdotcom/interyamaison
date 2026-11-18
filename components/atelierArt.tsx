import type { ReactNode } from "react";
import { type Pt, arch, blob, ellipse, line, poly, rect, rotate, sparkle } from "@/lib/sketch";
import { Sk } from "./Sk";

/*
 * The atelier, drawn: six scenes in a 480 × 340 box, in the same pencil and
 * crayon as the rest of the site. The showroom is drawn from the atelier's
 * own photograph (the big arch, the bamboo ladder, the plant, the round rug).
 */

const floor = (y: number, x0 = 24, x1 = 456, i = 9) => (
  <Sk pts={line([x0, y], [x1, y])} seed={y + 3} w={1.8} c="var(--muted)" double={false} i={i} />
);
const glint = (x: number, y: number, s = 1, i = 8) => (
  <>
    <Sk pts={line([x, y + 20 * s], [x + 20 * s, y])} seed={x} w={1.8} c="#fff" double={false} i={i} />
    <Sk pts={line([x + 7 * s, y + 36 * s], [x + 34 * s, y + 9 * s])} seed={x + 1} w={2.6} c="#fff" double={false} i={i} />
  </>
);
const rungs = (x0: number, y0: number, x1: number, y1: number, n: number, w: number): Pt[][] =>
  Array.from({ length: n }, (_, k) => {
    const t = (k + 1) / (n + 1);
    const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    return line([x - w / 2, y], [x + w / 2, y]);
  });

/** the storefront in Oujda: awning, sign, arched window, door and a plant */
const facade = (
  <>
    <Sk pts={blob(240, 176, 214, 150, 72, 4)} fill="var(--butter)" w={0} i={0} />
    <Sk pts={rect(240, 196, 340, 236, 4, 60)} closed seed={1} fill="var(--paper)" solid w={2.4} i={1} />
    <Sk pts={rect(240, 58, 188, 36, 8, 40)} closed seed={2} fill="var(--ink)" solid w={2} i={2} />
    <Sk pts={arch(206, 60, 16, 22, 20)} closed seed={3} c="var(--butter)" w={1.6} double={false} i={3} />
    <Sk pts={ellipse(226, 64, 8, 8, 16)} closed seed={4} c="var(--butter)" w={1.6} double={false} i={3} />
    <Sk pts={line([244, 60], [290, 60])} seed={5} c="var(--butter)" w={3} double={false} i={3} />
    <Sk pts={poly([[70, 96], [410, 96], [396, 126], [84, 126]], true)} closed seed={6} fill="var(--blush)" solid w={2.2} i={4} />
    {[118, 166, 214, 262, 310, 358].map((x, k) => (
      <Sk key={x} pts={line([x, 98], [x - 4, 124])} seed={20 + k} w={1.4} c="var(--brass-ink)" double={false} i={5} />
    ))}
    <Sk pts={arch(160, 226, 112, 150, 50)} closed seed={7} fill="var(--sky)" solid w={2.4} i={5} />
    <Sk pts={ellipse(160, 222, 26, 26, 30)} closed seed={8} c="var(--brass)" w={3} double={false} i={6} />
    <Sk pts={rect(150, 280, 70, 6, 2, 20)} closed seed={9} fill="var(--linen)" solid w={1.6} double={false} i={6} />
    {glint(124, 172, 1, 7)}
    <Sk pts={rect(316, 236, 76, 132, 4, 40)} closed seed={10} fill="var(--sage)" solid w={2.4} i={6} />
    <Sk pts={ellipse(338, 240, 4, 4, 12)} closed seed={11} fill="var(--brass)" solid w={1.4} double={false} i={7} />
    <Sk pts={rect(402, 286, 30, 32, 4, 24)} closed seed={12} fill="var(--blush)" solid w={2} i={7} />
    <Sk pts={line([402, 270], [394, 236])} seed={13} w={1.6} double={false} i={8} />
    <Sk pts={line([402, 270], [412, 230])} seed={14} w={1.6} double={false} i={8} />
    <Sk pts={blob(392, 232, 10, 14, 20, 2)} closed seed={15} fill="var(--sage)" solid w={1.4} double={false} i={8} />
    <Sk pts={blob(414, 226, 10, 14, 20, 5)} closed seed={16} fill="var(--sage)" solid w={1.4} double={false} i={8} />
    {floor(314, 30, 450, 9)}
    <Sk pts={sparkle(430, 54, 9)} closed seed={17} amp={0.4} w={1.6} double={false} i={9} />
  </>
);

/** the showroom, from the atelier's photo: the big arch, mirrors, the ladder, the plant */
const showroom = (
  <>
    <Sk pts={blob(240, 170, 220, 150, 72, 9)} fill="var(--sage)" w={0} i={0} />
    <Sk pts={arch(240, 196, 176, 250, 60)} closed seed={1} fill="var(--linen)" solid w={2.6} i={1} />
    <Sk pts={arch(240, 196, 150, 226, 60)} closed seed={2} c="var(--brass)" w={2} double={false} i={2} />
    <Sk pts={ellipse(212, 170, 16, 16, 20)} closed seed={3} fill="var(--sky)" solid w={1.6} double={false} i={3} />
    <Sk pts={arch(250, 170, 20, 34, 20)} closed seed={4} fill="var(--sky)" solid w={1.6} double={false} i={3} />
    <Sk pts={blob(282, 172, 12, 16, 20, 3)} closed seed={5} fill="var(--sky)" solid w={1.6} double={false} i={3} />
    <Sk pts={line([166, 238], [314, 238])} seed={6} w={1.4} c="var(--muted)" double={false} i={4} />
    <Sk pts={ellipse(240, 304, 120, 18, 50)} closed seed={7} fill="var(--cream)" solid w={1.8} i={4} />
    <Sk pts={ellipse(78, 150, 34, 34, 40)} closed seed={8} fill="var(--sky)" solid w={2.4} i={5} />
    <Sk pts={ellipse(78, 150, 41, 41, 40)} closed seed={9} c="var(--brass)" w={3} double={false} i={5} />
    {glint(60, 130, 0.8, 8)}
    <Sk pts={blob(404, 140, 30, 44, 30, 11)} closed seed={10} fill="var(--sky)" solid w={2.4} i={5} />
    <Sk pts={blob(404, 140, 38, 52, 30, 11)} closed seed={11} c="var(--butter)" w={6} double={false} amp={2} i={6} />
    <Sk pts={line([346, 312], [392, 120])} seed={12} w={2.2} c="var(--brass-ink)" i={6} />
    <Sk pts={line([372, 314], [418, 122])} seed={13} w={2.2} c="var(--brass-ink)" i={6} />
    {rungs(359, 313, 405, 121, 5, 26).map((pts, k) => <Sk key={k} pts={pts} seed={30 + k} w={2} c="var(--brass-ink)" double={false} i={7} />)}
    <Sk pts={rect(110, 290, 34, 40, 6, 24)} closed seed={14} fill="#fff" solid w={2} i={6} />
    <Sk pts={line([110, 270], [104, 200])} seed={15} w={1.6} double={false} i={7} />
    <Sk pts={blob(92, 210, 18, 12, 20, 2)} closed seed={16} fill="var(--sage)" solid w={1.6} double={false} i={8} />
    <Sk pts={blob(124, 196, 20, 13, 20, 6)} closed seed={17} fill="var(--sage)" solid w={1.6} double={false} i={8} />
    <Sk pts={blob(104, 236, 16, 11, 20, 8)} closed seed={18} fill="var(--sage)" solid w={1.6} double={false} i={8} />
    {floor(320, 24, 456, 9)}
  </>
);

/** the CNC machine cutting an arch out of a sheet */
const cnc = (
  <>
    <Sk pts={blob(240, 180, 214, 140, 72, 13)} fill="var(--sky)" w={0} i={0} />
    <Sk pts={rect(240, 262, 380, 46, 6, 60)} closed seed={1} fill="var(--linen)" solid w={2.4} i={1} />
    <Sk pts={line([66, 286], [62, 318])} seed={2} w={2.4} i={1} />
    <Sk pts={line([414, 286], [418, 318])} seed={3} w={2.4} i={1} />
    <Sk pts={rect(230, 236, 260, 18, 3, 40)} closed seed={4} fill="var(--butter)" solid w={2} i={2} />
    <Sk pts={line([84, 70], [84, 240])} seed={5} w={2.6} i={2} />
    <Sk pts={line([396, 70], [396, 240])} seed={6} w={2.6} i={2} />
    <Sk pts={rect(240, 72, 340, 22, 4, 50)} closed seed={7} fill="var(--paper)" solid w={2.4} i={3} />
    <Sk pts={rect(280, 112, 46, 60, 8, 30)} closed seed={8} fill="var(--blush)" solid w={2.2} i={4} />
    <Sk pts={line([280, 142], [280, 196])} seed={9} w={2.4} i={5} />
    <Sk pts={line([272, 196], [288, 196])} seed={10} w={2} double={false} i={5} />
    <Sk pts={arch(200, 186, 100, 96, 50).filter(([, y]) => y <= 232)} seed={11} w={2.8} c="var(--ink)" double={false} i={6} />
    <Sk pts={poly([[250, 232], [266, 222], [280, 200]])} seed={12} w={1.6} c="var(--brass-ink)" dashed i={6} />
    <Sk pts={sparkle(300, 214, 8)} closed seed={13} amp={0.4} w={1.6} double={false} i={7} />
    <Sk pts={sparkle(262, 204, 5)} closed seed={14} amp={0.3} w={1.4} double={false} i={7} />
    {[[300, 232], [312, 226], [292, 238], [318, 236]].map(([x, y], k) => (
      <Sk key={k} pts={ellipse(x, y, 2.4, 2.4, 10)} closed seed={40 + k} fill="var(--brass)" solid w={1} double={false} i={8} />
    ))}
    {floor(320, 30, 450, 9)}
  </>
);

/** the workbench: a mirror waiting for its frame, the tape, the pencil, the square */
const workbench = (
  <>
    <Sk pts={blob(240, 170, 210, 146, 72, 17)} fill="var(--blush)" w={0} i={0} />
    <Sk pts={line([240, 20], [240, 56])} seed={1} w={1.6} double={false} i={1} />
    <Sk pts={poly([[212, 80], [268, 80], [256, 56], [224, 56]], true)} closed seed={2} fill="var(--butter)" solid w={2} i={1} />
    <Sk pts={rotate(arch(200, 170, 110, 150, 50), -6, 200, 170)} closed seed={3} fill="var(--sky)" solid w={2.6} i={2} />
    <Sk pts={rotate(arch(200, 170, 92, 132, 50), -6, 200, 170)} closed seed={4} c="var(--brass)" w={3} double={false} i={3} />
    {glint(168, 118, 1, 7)}
    <Sk pts={line([40, 248], [440, 248])} seed={5} w={3} i={3} />
    <Sk pts={line([40, 262], [440, 262])} seed={6} w={1.6} double={false} i={3} />
    <Sk pts={line([64, 262], [58, 322])} seed={7} w={2.4} i={4} />
    <Sk pts={line([416, 262], [422, 322])} seed={8} w={2.4} i={4} />
    <Sk pts={ellipse(330, 226, 22, 22, 30)} closed seed={9} fill="var(--butter)" solid w={2.2} i={5} />
    <Sk pts={ellipse(330, 226, 7, 7, 14)} closed seed={10} w={1.6} double={false} i={5} />
    <Sk pts={line([352, 240], [416, 240])} seed={11} w={2.2} c="var(--brass-ink)" double={false} i={6} />
    {[364, 376, 388, 400].map((x, k) => <Sk key={x} pts={line([x, 240], [x, 234])} seed={50 + k} w={1.2} double={false} i={7} />)}
    <Sk pts={poly([[96, 244], [160, 244], [96, 196]], true)} closed seed={12} fill="var(--sage)" solid w={2} i={6} />
    <Sk pts={rotate(rect(290, 240, 70, 8, 3, 24), -8, 290, 240)} closed seed={13} fill="var(--butter)" solid w={1.6} double={false} i={7} />
    <Sk pts={sparkle(300, 110, 9)} closed seed={14} amp={0.4} w={1.6} double={false} i={8} />
    {floor(322, 30, 450, 9)}
  </>
);

/** delivery across Morocco: the van, the wrapped mirror, the road to the next city */
const delivery = (
  <>
    <Sk pts={blob(240, 170, 214, 140, 72, 21)} fill="var(--butter)" w={0} i={0} />
    <Sk pts={poly([[24, 300], [120, 280], [240, 290], [360, 270], [456, 278]])} seed={1} w={1.8} c="var(--muted)" double={false} i={1} />
    <Sk pts={poly([[24, 300], [120, 280], [240, 290], [360, 270], [456, 278]])} seed={2} w={1.4} c="#fff" dashed i={1} />
    <Sk pts={rect(176, 212, 190, 108, 8, 50)} closed seed={3} fill="var(--paper)" solid w={2.4} i={2} />
    <Sk pts={poly([[272, 160], [330, 160], [362, 206], [362, 266], [272, 266]], true)} closed seed={4} fill="var(--sky)" solid w={2.4} i={3} />
    <Sk pts={poly([[284, 172], [326, 172], [346, 202], [284, 202]], true)} closed seed={5} fill="#fff" solid w={1.6} double={false} i={4} />
    <Sk pts={ellipse(130, 270, 22, 22, 30)} closed seed={6} fill="var(--ink)" solid w={2} i={4} />
    <Sk pts={ellipse(318, 270, 22, 22, 30)} closed seed={7} fill="var(--ink)" solid w={2} i={4} />
    <Sk pts={arch(176, 204, 54, 76, 40)} closed seed={8} fill="var(--sky)" solid w={2} i={5} />
    <Sk pts={line([140, 196], [212, 222])} seed={9} w={1.6} c="var(--brass-ink)" double={false} i={6} />
    <Sk pts={line([140, 222], [212, 196])} seed={10} w={1.6} c="var(--brass-ink)" double={false} i={6} />
    <Sk pts={line([30, 220], [60, 220])} seed={11} w={1.6} double={false} i={6} />
    <Sk pts={line([18, 240], [52, 240])} seed={12} w={1.6} double={false} i={6} />
    <Sk pts={poly([[404, 120], [392, 96], [404, 76], [416, 96]], true)} closed seed={13} fill="var(--blush)" solid w={2} i={7} />
    <Sk pts={ellipse(404, 92, 5, 5, 12)} closed seed={14} fill="#fff" solid w={1.2} double={false} i={8} />
    <Sk pts={poly([[404, 124], [408, 160], [396, 200], [412, 240]])} seed={15} w={1.4} c="var(--brass-ink)" dashed i={8} />
    <Sk pts={sparkle(80, 70, 8)} closed seed={16} amp={0.4} w={1.6} double={false} i={9} />
  </>
);

/** the fitting: the mirror at its height, the level, the measure from the floor */
const fitting = (
  <>
    <Sk pts={blob(240, 170, 212, 144, 72, 25)} fill="var(--sage)" w={0} i={0} />
    <Sk pts={ellipse(250, 138, 70, 70, 50)} closed seed={1} fill="var(--sky)" solid w={2.6} i={1} />
    <Sk pts={ellipse(250, 138, 82, 82, 50)} closed seed={2} c="var(--brass)" w={4} double={false} i={2} />
    {glint(216, 100, 1.1, 7)}
    <Sk pts={rect(250, 38, 120, 16, 4, 30)} closed seed={3} fill="var(--butter)" solid w={2} i={3} />
    <Sk pts={ellipse(250, 38, 10, 4, 14)} closed seed={4} fill="var(--sage)" solid w={1.2} double={false} i={4} />
    <Sk pts={line([368, 220], [368, 312])} seed={5} w={1.6} c="var(--brass-ink)" dashed i={4} />
    <Sk pts={line([358, 220], [378, 220])} seed={6} w={1.6} c="var(--brass-ink)" double={false} i={5} />
    <Sk pts={line([358, 312], [378, 312])} seed={7} w={1.6} c="var(--brass-ink)" double={false} i={5} />
    <Sk pts={line([250, 220], [358, 220])} seed={8} w={1.2} c="var(--brass-ink)" dashed i={5} />
    <Sk pts={rotate(rect(110, 290, 70, 30, 8, 30), -4, 110, 290)} closed seed={9} fill="var(--blush)" solid w={2.2} i={6} />
    <Sk pts={rotate(rect(152, 284, 34, 10, 3, 20), -4, 152, 284)} closed seed={10} fill="var(--ink)" solid w={1.6} double={false} i={6} />
    <Sk pts={line([96, 306], [92, 318])} seed={11} w={2.4} i={7} />
    {[[150, 238], [162, 246], [140, 250]].map(([x, y], k) => (
      <Sk key={k} pts={rect(x, y, 5, 12, 2, 10)} closed seed={60 + k} fill="var(--brass)" solid w={1} double={false} i={8} />
    ))}
    {floor(316, 30, 450, 9)}
  </>
);

export const atelierArt: ReactNode[] = [facade, showroom, cnc, workbench, delivery, fitting];
