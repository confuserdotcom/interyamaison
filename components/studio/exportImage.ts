"use client";

import type { RootState } from "@react-three/fiber";
import { BloomEffect, EffectComposer, EffectPass, LUT3DEffect, LookupTexture, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { N8AOPostPass } from "n8ao";
import * as THREE from "three";
import { anotherFrame, exportSize, jitter } from "@/lib/exportSize";
import { lutData } from "@/lib/grade";
import { applyFrame, plain } from "./frameView";
import { type PhotoTiming, lightPhoto } from "./lightPhoto";
import { type Look, POST } from "./postLook";

export type { Look } from "./postLook";

/** What the cream strip under the picture says. */
export type Strip = { lines: string[]; link: string };
export type Capture = (o: { strip: Strip | null }) => Promise<Blob>;

/** the largest picture this card can draw in one piece, px */
function gpuMaxOf(gl: THREE.WebGLRenderer) {
  const ctx = gl.getContext();
  const dims = ctx.getParameter(ctx.MAX_VIEWPORT_DIMS) as Int32Array;
  return Math.min(gl.capabilities.maxTextureSize, ctx.getParameter(ctx.MAX_RENDERBUFFER_SIZE) as number, dims[0], dims[1]);
}

const frames = (n: number) => new Promise<void>((done) => {
  const step = (k: number) => (k <= 0 ? done() : requestAnimationFrame(() => step(k - 1)));
  step(n);
});

/**
 * Draws the scene again at export size, `JITTER_FRAMES` times with a
 * sub-pixel nudge each, and returns the summed pixels (rows bottom-up, as
 * WebGL reads them). It all happens in one go, between two frames of the
 * page: the canvas is resized without touching its CSS size, drawn, read and
 * put back, then the normal view is drawn again before the browser shows
 * anything, so the screen never flickers.
 */
function render(state: RootState, retry: number, look: Look, photo?: THREE.Texture, slow = false) {
  const { gl } = state;
  // with a photo, its light goes through the same chain once: its edges and its shade are already in it
  const shown = photo ? picture(photo) : null;
  const scene = shown?.scene ?? state.scene;
  const camera = state.camera as THREE.PerspectiveCamera;
  const ctx = gl.getContext();
  const { width, height } = exportSize(state.size.width, state.size.height, gpuMaxOf(gl), retry);
  const ratio = gl.getPixelRatio(), old = gl.getSize(new THREE.Vector2());
  let lut: LookupTexture | null = null;
  const composer = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: Math.min(4, gl.capabilities.maxSamples) });
  try {
    gl.setPixelRatio(1);
    gl.setSize(width, height, false);
    // a browser short of memory quietly gives a smaller canvas than asked: treat it as too big
    if (ctx.drawingBufferWidth !== width || ctx.drawingBufferHeight !== height) throw new Error("canvas too big");
    composer.addPass(new RenderPass(scene, shown?.camera ?? camera));
    if (!shown) {
      const ao = new N8AOPostPass(scene, camera, width, height);
      Object.assign(ao.configuration, { ...POST.ao, color: new THREE.Color(POST.ao.color) });
      // a device too slow for the photo gets a lighter shade pass: same picture size, seconds saved (CON-307)
      ao.setQualityMode(slow ? "Low" : "High");
      composer.addPass(ao);
    }
    lut = new LookupTexture(lutData(look.grade), 16);
    composer.addPass(new EffectPass(
      camera,
      new BloomEffect(POST.bloom),
      new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
      new LUT3DEffect(lut),
      new VignetteEffect(POST.vignette),
    ));
    composer.setSize(width, height);
    const sum = new Uint16Array(width * height * 4), buf = new Uint8Array(width * height * 4);
    const nudges: [number, number][] = shown ? [[0, 0]] : jitter();
    // the photo has no controls over it: the plain lens, not the phone's framing above them
    plain(camera);
    // as many nudged frames as fit in the time budget: all of them on a graphics card, one where 3D
    // is drawn in software (CON-307). The first is drawn unnudged, so one frame alone sits in place.
    const t0 = performance.now();
    let n = 0;
    do {
      const [jx, jy] = n === 0 ? [0, 0] : nudges[n];
      camera.setViewOffset(width, height, jx, jy, width, height);
      composer.render();
      ctx.readPixels(0, 0, width, height, ctx.RGBA, ctx.UNSIGNED_BYTE, buf);
      for (let i = 0; i < buf.length; i++) sum[i] += buf[i];
      n++;
    } while (anotherFrame(n, performance.now() - t0, nudges.length));
    if (ctx.isContextLost()) throw new Error("context lost");
    // for the browser test: how many frames the picture averages, and how long they took
    (window as unknown as { __studioFrames?: { n: number; ms: number } }).__studioFrames = { n, ms: Math.round(performance.now() - t0) };
    return { width, height, sum, n };
  } finally {
    camera.clearViewOffset();
    applyFrame(camera, state.size.width, state.size.height);
    composer.dispose();
    shown?.dispose();
    lut?.dispose();
    gl.setPixelRatio(ratio);
    gl.setSize(old.x, old.y, false);
    // draw the normal view now, so the resized-and-back canvas is never shown blank
    state.advance(performance.now(), true);
  }
}

/** a scene that only shows a picture across the whole frame */
function picture(texture: THREE.Texture) {
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, depthTest: false }));
  scene.add(quad);
  return { scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), dispose: () => { quad.geometry.dispose(); quad.material.dispose(); } };
}

/**
 * The many-light photo (lightPhoto.ts), through the export's own post chain. Null when this device
 * cannot make it (too slow, short of memory, the view changed under it): the plain export runs instead.
 */
async function photo(get: () => RootState, look: Look): Promise<ReturnType<typeof render> | null> {
  const state = get(), loop = state.frameloop;
  const camera = state.camera as THREE.PerspectiveCamera;
  const controls = state.controls as { enabled: boolean } | null;
  const turns = controls?.enabled ?? false;
  const note = window as unknown as { __studioPhoto?: PhotoTiming | { failed: string } };
  let p: Awaited<ReturnType<typeof lightPhoto>> | null = null;
  // the view holds still meanwhile: the room on it is being lit for the photo
  state.setFrameloop("never");
  if (controls) controls.enabled = false;
  try {
    const { width, height } = exportSize(state.size.width, state.size.height, gpuMaxOf(state.gl));
    plain(camera);
    p = await lightPhoto(state, width, height);
    const shot = render(state, 0, look, p.texture);
    note.__studioPhoto = p.timing; // for the browser test: which picture was made, and how long it took
    return shot;
  } catch (e) {
    note.__studioPhoto = { failed: String(e) };
    console.warn("[studio] plain export instead of the photo:", e);
    return null;
  } finally {
    p?.dispose();
    applyFrame(camera, state.size.width, state.size.height);
    if (controls) controls.enabled = turns;
    state.setFrameloop(loop);
    state.invalidate();
  }
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

/** Splits a link into lines no wider than `room`, breaking after "?" or "&". */
function wrapLink(g: CanvasRenderingContext2D, link: string, room: number): string[] {
  const parts = link.split(/(?<=[?&])/);
  const lines: string[] = [];
  let cur = "";
  for (const p of parts) {
    if (cur && g.measureText(cur + p).width > room) { lines.push(cur); cur = p; } else cur += p;
  }
  if (cur) lines.push(cur);
  return lines;
}

type StripPlan = { height: number; lines: string[]; links: string[]; size: number; logo: HTMLImageElement | null; textX: number; pad: number; family: string };

/** Lays out the cream strip for a picture `width` px wide: the link wraps rather than shrinking out of reach. */
async function planStrip(width: number, strip: Strip): Promise<StripPlan> {
  const g = document.createElement("canvas").getContext("2d")!;
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  // type sized to the picture, never under 18 px so it reads on a phone screen
  const size = Math.max(18, Math.round(width * 0.016));
  const pad = Math.round(size * 1.6);
  const logo = await loadImage("/brand/interya-horizontal-gold.svg");
  const logoH = size * 2.2;
  const logoW = logo ? (logo.naturalWidth / logo.naturalHeight || 4) * logoH : 0;
  // on a narrow picture the logo sits above the text, else beside it
  const beside = width >= 1400;
  const textX = beside && logo ? pad + logoW + pad : pad;
  const room = width - textX - pad;
  g.font = `600 ${size}px ${family}`;
  const line = strip.lines.join("  ·  ");
  const lines = g.measureText(line).width <= room ? [line] : splitWords(g, strip.lines.join(" · "), room);
  g.font = `400 ${Math.round(size * 0.8)}px ${family}`;
  const links = wrapLink(g, strip.link.replace(/^https?:\/\//, ""), room);
  const textH = lines.length * size * 1.35 + links.length * size * 1.1;
  const top = beside || !logo ? 0 : logoH + size;
  const height = Math.round(pad * 2 + Math.max(beside ? logoH : 0, top + textH));
  return { height, lines, links, size, logo, textX, pad, family };
}

/** Splits text into lines at spaces. */
function splitWords(g: CanvasRenderingContext2D, text: string, room: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && g.measureText(next).width > room) { out.push(cur); cur = w; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

/** The cream strip: logo, the mirror in a line, the link to open it again. */
function drawStrip(g: CanvasRenderingContext2D, top: number, width: number, plan: StripPlan) {
  const { height, lines, links, size, logo, textX, pad, family } = plan;
  g.fillStyle = "#fafaf7";
  g.fillRect(0, top, width, height);
  g.fillStyle = "#2b2420";
  g.fillRect(0, top, width, Math.max(2, Math.round(size * 0.12)));
  const logoH = size * 2.2;
  let y = top + pad;
  if (logo) {
    const lw = (logo.naturalWidth / logo.naturalHeight || 4) * logoH;
    const beside = textX > pad;
    g.drawImage(logo, pad, beside ? top + (height - logoH) / 2 : y, lw, logoH);
    if (!beside) y += logoH + size;
  }
  if (textX > pad) y = top + (height - (lines.length * size * 1.35 + links.length * size * 1.1)) / 2;
  g.textBaseline = "top";
  g.fillStyle = "#2b2420";
  g.font = `600 ${size}px ${family}`;
  for (const l of lines) { g.fillText(l, textX, y); y += size * 1.35; }
  g.fillStyle = "#7a5c33";
  g.font = `400 ${Math.round(size * 0.8)}px ${family}`;
  for (const l of links) { g.fillText(l, textX, y); y += size * 1.1; }
}

/**
 * Makes the downloadable picture: the many-light photo, or the plain export where that cannot be
 * made. For the plain one `setHigh` switches the view to its export quality (bigger shadow map,
 * sharper reflection, glow on) and back.
 */
export async function capture(get: () => RootState, setHigh: (on: boolean) => void, strip: Strip | null, look: Look): Promise<Blob> {
  const t0 = performance.now();
  const lit = await photo(get, look);
  // for the browser test: where the time goes (CON-307)
  const note = window as unknown as { __studioExportMs?: Record<string, number> };
  note.__studioExportMs = { photo: Math.round(performance.now() - t0) };
  if (lit) return encode(lit, strip);
  const failed = (window as unknown as { __studioPhoto?: { failed?: string } }).__studioPhoto?.failed ?? "";
  const slow = /too slow/.test(failed);
  setHigh(true);
  let shot: ReturnType<typeof render> | null = null;
  try {
    // let the sharper shadows and reflection take effect
    await frames(4);
    for (let retry = 0; retry < 3 && !shot; retry++) {
      try { shot = render(get(), retry, look, undefined, slow); } catch (e) { if (retry === 2) throw e; await frames(2); }
    }
  } finally {
    setHigh(false);
  }
  if (!shot) throw new Error("export failed");
  note.__studioExportMs.plain = Math.round(performance.now() - t0) - note.__studioExportMs.photo;
  const t1 = performance.now();
  const blob = await encode(shot, strip);
  note.__studioExportMs.encode = Math.round(performance.now() - t1);
  return blob;
}

/** averages the drawn frames and writes the JPEG, with the cream strip when asked */
async function encode({ width, height, sum, n }: ReturnType<typeof render>, strip: Strip | null): Promise<Blob> {
  const plan = strip ? await planStrip(width, strip) : null;
  const stripH = plan?.height ?? 0;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height + stripH;
  // a canvas kept in memory, not on the graphics card: it is written once and encoded, and where 3D is
  // drawn in software a card-backed canvas took seconds to do that (CON-307)
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  const img = g.createImageData(width, height);
  // average the frames, and turn WebGL's bottom-up rows the right way up
  const row = width * 4;
  for (let y = 0; y < height; y++) {
    const from = (height - 1 - y) * row, to = y * row;
    if (n === 1) img.data.set(sum.subarray(from, from + row), to);
    else for (let i = 0; i < row; i++) img.data[to + i] = (sum[from + i] + (n >> 1)) / n;
  }
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  g.putImageData(img, 0, 0);
  if (plan) drawStrip(g, height, width, plan);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("encode failed"))), "image/jpeg", 0.92));
}
