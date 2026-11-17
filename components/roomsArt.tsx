import { arch, blob, ellipse, line, poly, rect, rotate, scale } from "@/lib/sketch";
import { Sk } from "./Sk";

// The three drawn rooms of the landing page.

const glints = (x: number, y: number, s = 1) => (
  <>
    <Sk pts={line([x, y + 22 * s], [x + 22 * s, y])} seed={81} w={1.6} c="#fff" double={false} i={6} />
    <Sk pts={line([x + 6 * s, y + 40 * s], [x + 38 * s, y + 8 * s])} seed={82} w={2.4} c="#fff" double={false} i={7} />
  </>
);

export const roomsArt = [
  // hallway
  <>
    <Sk pts={blob(184, 172, 150, 142, 60, 2)} fill="var(--blush)" w={0} i={0} />
    <Sk pts={arch(180, 150, 112, 184, 48)} closed seed={1} fill="var(--sky)" solid i={1} />
    <Sk pts={scale(arch(180, 150, 112, 184, 48), 0.86, 180, 150)} closed seed={2} c="var(--brass)" w={3} double={false} i={3} />
    {glints(150, 112)}
    <Sk pts={line([66, 286], [294, 286])} seed={3} i={4} />
    <Sk pts={line([74, 298], [286, 298])} seed={4} double={false} i={4} />
    <Sk pts={line([94, 299], [89, 360])} seed={5} i={5} />
    <Sk pts={line([266, 299], [271, 360])} seed={6} i={5} />
    <Sk pts={line([250, 244], [243, 206])} seed={7} w={1.5} double={false} i={7} />
    <Sk pts={line([250, 244], [256, 192])} seed={8} w={1.5} double={false} i={7} />
    <Sk pts={line([250, 244], [266, 210])} seed={9} w={1.5} double={false} i={7} />
    <Sk pts={ellipse(242, 200, 7, 7, 12)} closed seed={10} amp={0.5} fill="var(--butter)" solid w={1.5} double={false} i={8} />
    <Sk pts={ellipse(257, 186, 7, 7, 12)} closed seed={11} amp={0.5} fill="var(--blush)" solid w={1.5} double={false} i={8} />
    <Sk pts={ellipse(268, 205, 6, 6, 12)} closed seed={12} amp={0.5} fill="var(--butter)" solid w={1.5} double={false} i={8} />
    <Sk pts={blob(250, 264, 15, 22, 20, 3)} closed seed={13} amp={0.6} fill="var(--butter)" solid i={6} />
    <Sk pts={line([28, 361], [332, 361])} seed={14} c="var(--muted)" w={1.6} i={9} />
  </>,
  // bathroom
  <>
    <Sk pts={blob(180, 168, 152, 140, 60, 8)} fill="var(--sage)" w={0} i={0} />
    <Sk pts={ellipse(180, 138, 94, 94, 44)} closed seed={1} c="var(--butter)" w={13} double={false} amp={2} i={1} />
    <Sk pts={ellipse(180, 138, 78, 78, 44)} closed seed={2} fill="var(--sky)" solid i={2} />
    {glints(146, 104)}
    <Sk pts={poly([[124, 262], [134, 280], [158, 290], [202, 290], [226, 280], [236, 262]])} seed={3} fill="#fff" solid i={4} />
    <Sk pts={line([120, 262], [240, 262])} seed={4} i={4} />
    <Sk pts={poly([[180, 262], [180, 236], [202, 236], [202, 247]])} seed={5} c="var(--brass)" w={3} double={false} i={5} />
    <Sk pts={line([56, 291], [304, 291])} seed={6} i={5} />
    <Sk pts={line([56, 305], [304, 305])} seed={7} double={false} i={5} />
    <Sk pts={line([78, 306], [78, 360])} seed={8} i={6} />
    <Sk pts={line([282, 306], [282, 360])} seed={9} i={6} />
    <Sk pts={ellipse(262, 258, 9, 9, 12)} closed seed={10} amp={0.5} fill="var(--sky)" solid w={1.4} double={false} i={8} />
    <Sk pts={ellipse(278, 240, 6, 6, 12)} closed seed={11} amp={0.4} fill="var(--sky)" solid w={1.4} double={false} i={9} />
    <Sk pts={ellipse(268, 224, 4, 4, 10)} closed seed={12} amp={0.3} w={1.4} double={false} i={10} />
    <Sk pts={line([28, 361], [332, 361])} seed={14} c="var(--muted)" w={1.6} i={9} />
  </>,
  // living room
  <>
    <Sk pts={blob(180, 170, 154, 142, 60, 11)} fill="var(--sky)" w={0} i={0} />
    <Sk pts={rect(180, 118, 152, 122, 3, 48)} closed seed={1} c="#7A5238" w={3.4} fill="#fff" solid i={1} />
    <Sk pts={rect(180, 118, 110, 82, 2, 40)} closed seed={2} w={1.4} double={false} c="var(--muted)" i={2} />
    <Sk pts={ellipse(204, 104, 13, 13, 16)} closed seed={3} amp={0.6} fill="var(--butter)" solid w={0} i={3} />
    <Sk pts={poly([[128, 156], [152, 128], [176, 142], [204, 122], [232, 156]], true)} closed seed={4} amp={0.8} fill="var(--sage)" solid w={0} i={3} />
    <Sk pts={rect(180, 262, 232, 72, 18, 56)} closed seed={5} fill="var(--blush)" solid i={4} />
    <Sk pts={rect(180, 302, 252, 44, 12, 56)} closed seed={6} fill="var(--blush)" solid i={5} />
    <Sk pts={rect(58, 290, 34, 72, 14, 36)} closed seed={7} fill="var(--blush)" solid i={5} />
    <Sk pts={rect(302, 290, 34, 72, 14, 36)} closed seed={8} fill="var(--blush)" solid i={5} />
    <Sk pts={rotate(rect(128, 262, 46, 42, 9, 28), -10, 128, 262)} closed seed={9} amp={0.8} fill="var(--butter)" solid i={7} />
    <Sk pts={line([86, 326], [83, 353])} seed={10} i={8} />
    <Sk pts={line([274, 326], [277, 353])} seed={11} i={8} />
    <Sk pts={line([20, 354], [340, 354])} seed={14} c="var(--muted)" w={1.6} i={9} />
  </>,
];

