"use client";

import type { RootState } from "@react-three/fiber";
import * as THREE from "three";
import { floatGeometry, forTrace } from "@/lib/traceMaterial";

/** How long the photo may take, and how many samples are enough (CON-28, spec P6). */
export type TraceBudget = { ms: number; samples: number };
export type TraceProgress = (done: number) => void;

/** the longest the tracing shader may take to compile before the normal export is used instead, ms */
const COMPILE_MS = 60_000;

const nextFrame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

/**
 * Swaps every material for what the path tracer can read, and every quantized geometry for plain
 * floats (lib/traceMaterial.ts), and returns how to put the scene back exactly as it was.
 */
function prepare(scene: THREE.Scene) {
  const undo: (() => void)[] = [];
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const geometry = mesh.geometry;
    const plain = floatGeometry(geometry);
    if (plain) {
      mesh.geometry = plain;
      undo.push(() => { mesh.geometry = geometry; plain.dispose(); });
    }
    if (Array.isArray(mesh.material)) return;
    const was = mesh.material;
    const next = forTrace(was);
    if (next === was) return;
    if (next === null) {
      mesh.visible = false;
      undo.push(() => { mesh.visible = true; });
      return;
    }
    mesh.material = next;
    undo.push(() => { mesh.material = was; next.dispose(); });
  });
  return () => { for (const u of undo.reverse()) u(); };
}

/**
 * Renders the current view with three-gpu-pathtracer (loaded only now, ADR 0020) at
 * `width` x `height`, sample after sample, until the budget runs out or enough samples are in.
 * Returns the summed light as a texture (linear, not tone-mapped) for the export's post chain,
 * and a way to free it. The page's own drawing is paused meanwhile: the scene is changed for the
 * tracer and must not be shown like that.
 */
export async function pathTrace(state: RootState, width: number, height: number, budget: TraceBudget, progress: TraceProgress, signal?: AbortSignal) {
  const { WebGLPathTracer } = await import("three-gpu-pathtracer");
  // three 0.187 dropped this chunk; the tracer's cube-to-panorama shader includes it but uses none of it
  const chunks = THREE.ShaderChunk as Record<string, string>;
  chunks.cube_uv_reflection_fragment ??= "";
  const { gl, scene, camera } = state;
  const restore = prepare(scene);
  const tracer = new WebGLPathTracer(gl);
  try {
    tracer.renderToCanvas = false;
    tracer.rasterizeScene = false;
    tracer.dynamicLowRes = false;
    tracer.renderDelay = 0;
    tracer.minSamples = 0;
    tracer.fadeDuration = 0;
    // a few tiles per sample: one whole sample at export size can stall a phone's GPU long enough to lose it
    tracer.tiles.set(2, 2);
    tracer.bounces = 5;
    tracer.filterGlossyFactor = 0.5;
    const buf = gl.getDrawingBufferSize(new THREE.Vector2());
    tracer.renderScale = width / buf.x;
    tracer.synchronizeRenderSize = true;
    // built on the main thread: the room is a few tens of thousands of triangles, well under a second
    const t0 = performance.now();
    tracer.setScene(scene, camera);
    const built = performance.now();
    // the tracing shader compiles in the background (KHR_parallel_shader_compile): wait for it without
    // drawing, since a draw meanwhile can start the compile over. A card that takes longer than this
    // would not finish a photo in time either: the normal export runs instead.
    tracer.renderSample();
    const compiling = () => (tracer as unknown as { isCompiling: boolean }).isCompiling; // missing from the 0.0.28 typings
    while (compiling()) {
      if (signal?.aborted) throw new DOMException("cancelled", "AbortError");
      if (performance.now() - built > COMPILE_MS) throw new Error("shader compile too slow");
      await nextFrame();
    }
    const start = performance.now();
    while (tracer.samples < budget.samples && performance.now() - start < budget.ms) {
      if (signal?.aborted) throw new DOMException("cancelled", "AbortError");
      if (gl.getContext().isContextLost()) throw new Error("context lost");
      tracer.renderSample();
      progress(Math.min(1, Math.max(tracer.samples / budget.samples, (performance.now() - start) / budget.ms)));
      await nextFrame();
    }
    if (tracer.samples < 1) throw new Error("no samples");
    const timing = { build: Math.round(built - t0), compile: Math.round(start - built), trace: Math.round(performance.now() - start) };
    return { texture: tracer.target.texture, samples: tracer.samples, timing, dispose: () => tracer.dispose() };
  } catch (e) {
    tracer.dispose();
    throw e;
  } finally {
    restore();
  }
}
