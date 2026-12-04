// Writes layouts/<room>-<style>.json for every room in slots/ and every style in kits.json.
// A room's slots say where things go (once per room); a style's kit says what goes there
// (once per style). Run from site/: node scripts/rooms/gen.mjs [room...]
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const kits = JSON.parse(readFileSync(join(HERE, "kits.json"), "utf8"));
const r3 = (v) => Math.round(v * 1000) / 1000;
const fit = (it, s = 1) => (it.w ? { width: r3(it.w * s) } : { height: r3(it.h * s) });

function pieces(slots, kit) {
  const out = [];
  const size = {}; // id -> [w, d, h, backZ] of a placed case or side, for what sits on it
  for (const sl of slots) {
    const k = sl.role === "fixed" ? true : kit[sl.role];
    if (!k || (sl.only && !sl.only.includes(kit.$name))) continue;
    const s = sl.scale ?? 1;
    const [x, , z] = sl.at ?? [0, 0, 0];
    switch (sl.role) {
      case "case":
      case "side": {
        const [w, d, h] = sl.size;
        if (sl.back) {
          // against the back wall, facing the mirror; z is that wall's z
          const bz = r3(z - d);
          out.push({ id: sl.id, proc: k.proc, args: { width: w, depth: d, height: h }, at: [x, 0, r3(z - d / 2)], face: "wall" });
          size[sl.id] = [w, d, h, bz, true];
          break;
        }
        const wall = sl.role === "case" || k.against;
        out.push({ id: sl.id, proc: k.proc, args: { width: w, depth: d, height: h }, at: [x, 0, wall ? z : r3(z + d / 2)], ...(wall ? { against: "wall", face: "room" } : {}) });
        size[sl.id] = [w, d, h, z];
        break;
      }
      case "rug":
        out.push({ id: sl.id, proc: k.proc, args: { width: sl.size[0], depth: sl.size[1] }, at: sl.at });
        break;
      case "bed":
        out.push({ id: sl.id, proc: k.proc, at: sl.at, rot: sl.rot ?? 0 });
        break;
      case "seat":
        if (k.proc) out.push({ id: sl.id, proc: k.proc, ...(k.args ? { args: k.args } : {}), at: sl.at });
        else out.push({ id: k.id, model: k.model, at: sl.at, face: "room", rot: k.rot ?? 0, fit: fit(k, s) });
        break;
      case "top": {
        const [w, d, , bz, back] = size[sl.on];
        const hx = slots.find((o) => o.id === sl.on).at[0];
        const reach = sl.spread ?? 0.63 * (w / 2);
        const y = sl.y ?? `top:${sl.on}`;
        for (const it of k.filter((it) => !sl.drop?.includes(it.id) && !(sl.clear === "right" && it.x > 0))) {
          // on a back-wall piece the arrangement is mirrored: its front faces -z
          const at = back ? [r3(hx - it.x * reach), y, r3(bz + d / 2 - 0.02 + it.dz)] : [r3(hx + it.x * reach), y, r3(bz + d / 2 + 0.02 - it.dz)];
          out.push({ id: it.id, model: it.model, at, face: back ? "wall" : "room", ...(it.rot ? { rot: it.rot } : {}), fit: fit(it, s) });
        }
        break;
      }
      case "side-top": {
        const [, d, , bz] = size[sl.on];
        const sx = slots.find((o) => o.id === sl.on).at[0];
        out.push({ id: k.id, model: k.model, at: [r3(sx + (sl.dx ?? 0)), `top:${sl.on}`, r3(bz + d / 2)], face: "room", ...(k.rot ? { rot: k.rot } : {}), fit: fit(k, s) });
        break;
      }
      case "plant":
        for (const it of k) {
          out.push({ id: it.id, model: it.model, ...(it.part ? { part: it.part } : {}), at: [x, it.stack ? `top:${k[0].id}` : 0, z], face: "room", fit: fit(it, s) });
        }
        break;
      case "sofa": {
        // along the back wall (z is that wall's z), facing the mirror
        const [len, dep] = sl.size;
        out.push({ id: sl.id, proc: k.proc, args: { length: len, depth: dep, ...(k.args ?? {}) }, at: [x, 0, r3(z - dep / 2)], face: "wall" });
        break;
      }
      case "fixed":
        out.push(sl.piece);
        break;
      case "cloth":
        // a throw, a towel, a scarf, dropped and draped by build.py (see drape()); the slot says
        // where and over what, the kit only its fabric
        out.push({ id: sl.id, cloth: { size: sl.size, mat: sl.mat ?? k.mat, ...(sl.frames ? { frames: sl.frames } : {}), ...(sl.on ? { on: sl.on } : {}), ...(sl.hang != null ? { hang: sl.hang } : {}) }, at: sl.at, rot: sl.rot ?? 0 });
        break;
      case "basket":
        out.push({ id: k.id, model: k.model, at: sl.at, face: "room", fit: fit(k, s) });
        break;
      default:
        throw new Error(`slot ${sl.id}: unknown role ${sl.role}`);
    }
  }
  return out;
}

const want = process.argv.slice(2);
for (const f of readdirSync(join(HERE, "slots")).filter((f) => f.endsWith(".json"))) {
  const room = f.replace(/\.json$/, "");
  if (want.length && !want.includes(room)) continue;
  const def = JSON.parse(readFileSync(join(HERE, "slots", f), "utf8"));
  for (const [style, kit] of Object.entries(kits)) {
    if (style.startsWith("$")) continue;
    kit.$name = style;
    const layout = {
      $comment: `GENERATED by gen.mjs from slots/${room}.json and kits.json (${style}): edit those, not this. ${def.$comment ?? ""}`.trim(),
      room: def.room,
      pieces: pieces(def.slots, kit),
    };
    writeFileSync(join(HERE, "layouts", `${room}-${style}.json`), JSON.stringify(layout, null, 2) + "\n");
    console.log(`${room}-${style}: ${layout.pieces.length} pieces`);
  }
}
