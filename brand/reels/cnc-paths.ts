import { arch, blob, ellipse, spline, sun } from "../../lib/sketch.ts";
const shapes = {
  arch: arch(240, 186, 120, 170, 90),
  pebble: blob(240, 190, 78, 86, 90, 7),
  sun: sun(240, 190, 80, 120),
  oval: ellipse(240, 190, 62, 94, 90),
};
console.log(JSON.stringify(Object.fromEntries(Object.entries(shapes).map(([k, v]) => [k, spline(v, true)]))));
