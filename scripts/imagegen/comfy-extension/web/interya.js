// Interya studio (scripts/imagegen/ui.mjs). When ComfyUI opens on an empty canvas or on its own
// stock example, open the "Interya - Place a product" workflow instead, so the first thing on the
// screen is the one we use. A canvas with anything else on it is left alone.
import { app } from "../../scripts/app.js";

const NAME = "Interya - Place a product";
// the page's own stock example, whatever this ComfyUI version makes it (0.49: a 10-node graph)
const types = (nodes) => nodes.map((n) => n.type).sort().join(",");
const stockTypes = () => types(window.comfyAPI?.defaultGraph?.defaultGraph?.nodes ?? []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

const isStockOrEmpty = () => {
  const nodes = app.graph?._nodes ?? [];
  return nodes.length === 0 || types(nodes) === stockTypes();
};

async function openWhenReady() {
  // the page restores the last workflow, or loads its stock one, after the extensions are set
  // up: wait until it has a canvas and its graph has stopped changing for half a second
  let last = -1;
  for (let i = 0, still = 0; i < 80 && still < 2; i++) {
    await sleep(250);
    const count = app.canvas?.canvas ? (app.graph?._nodes?.length ?? 0) : -1;
    still = count >= 0 && count === last ? still + 1 : 0;
    last = count;
  }
  if (!isStockOrEmpty()) return;
  const res = await fetch(`/api/userdata/${encodeURIComponent(`workflows/${NAME}.json`)}`);
  if (!res.ok) return; // not saved yet: npm run imagegen:ui
  const workflow = await res.json();
  await frame();
  // it opens at the view saved in it (ui.mjs): your pictures, the settings and the result
  await app.loadGraphData(workflow, true, true, NAME);
}

app.registerExtension({
  name: "interya.openPlaceWorkflow",
  setup() {
    // never awaited: holding the page's own start-up up made its image previews draw before
    // the page had a canvas (an error on every start, measured in headless Chrome)
    void openWhenReady();
  },
});
