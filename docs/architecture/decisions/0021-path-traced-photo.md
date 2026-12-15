# 0021. The studio's realistic photo is path-traced with three-gpu-pathtracer 0.0.28

- Status: Proposed (the merge waits for the owner's yes on the new dependency)
- Date: 2026-12-15
- Decided by: Claude (Opus 5.5). A new dependency needs the owner's yes (AGENTS.md), so the pull request is not merged before it.
- Linear: CON-28. Spec: `docs/specs/2026-11-26-visualizer-v3-design.md`, step P6.

## Context

- The studio's download (`components/studio/exportImage.ts` `capture`) is already large and clean: the view drawn again at 2.5 times the screen size, 8 frames averaged, ambient occlusion, bloom, the colour grade and a vignette.
- It is still a rasterised picture. The mirror's reflection is a second camera drawn into a texture, light does not bounce from the walls, and contact shadows are a screen-space guess. The owner's bar is that a render must pass as a real photograph.
- Spec P6 asks for a "Photo HD" button: the same view path-traced, loaded only on click, with progress and cancel, about 10 to 25 s on a computer, fewer samples on a phone, and the normal export as the fallback.

## Options

1. **three-gpu-pathtracer 0.0.28, `WebGLPathTracer`, on the studio's own WebGL renderer.**
   - Good:
     - Same renderer, same scene, same materials: lit materials are read as they are.
     - The result is a float texture, so it goes through the existing post chain, strip and file name unchanged.
   - Bad:
     - 0.0.28 is the last WebGL release. Upstream moved to WebGPU in 0.0.29, so this version is frozen: no fixes.
     - It needed two small shims for three 0.187: an empty `cube_uv_reflection_fragment` shader chunk (included, never used), and the `isCompiling` getter is missing from its typings.
     - It pins `three-mesh-bvh` to 0.9.18 at the top level (drei keeps its own 0.8.3).
2. **three-gpu-pathtracer 0.0.29 or later, `WebGPUPathTracer`.**
   - Good: maintained.
   - Bad: needs a second renderer (WebGPU), which Safari on iPhone does not give everyone yet, and every custom shader (neon tube, sun patch, glow) rewritten in TSL. Weeks of work for one button.
3. **Render on a server (Blender, CON-142's pipeline).**
   - Good: the best quality.
   - Bad: a queue, a GPU machine, minutes per picture, and the client's scene sent to it. Not "click and get it".
4. **Keep the raster export only.**
   - Bad: the mirror's reflection and the room's light stay visibly computer-made.

## Decision

Option 1. The tracer is loaded only when the client presses "Realistic photo" (a dynamic `import()`), so the studio's normal page weight does not change.

- `lib/traceMaterial.ts` (pure, tested) says what each material becomes for the photo:
  - lit materials are kept;
  - painted-on light (additive or multiplied glows, halos, sun patches, soft shadow planes) is hidden, since the tracer makes real light and shadow;
  - the mirror's glass becomes a perfect mirror (metalness 1, roughness 0);
  - the neon's glow shader becomes an emissive tube at the same colour and gain;
  - unlit pictures (labels, LED bands) glow their own colour and keep their see-through edges.
- `components/studio/pathTrace.ts` swaps the materials, builds the scene, waits for the shader to compile (up to 60 s), samples until the budget runs out, and puts every material back.
- `exportImage.ts` `capture(…, hd)` runs it and passes the traced picture through the same post chain (bloom, tone mapping, grade, vignette; no ambient occlusion and no jitter, since the tracer already has both), then the strip and the JPEG.
- Budget (`traceBudget`): 20 s or 256 samples on a computer, 12 s or 96 samples on a phone, whichever comes first.
- Any failure (no float targets, a lost context, a compile that takes too long) falls back to the normal export, so the client always gets a picture. Cancelling is not a failure: nothing is downloaded.

## Consequences

- One new runtime dependency (`three-gpu-pathtracer`, about 1 MB of source, loaded on click only) and `three-mesh-bvh` pinned at 0.9.18.
- When the studio moves to WebGPU, this file is the one place to change: swap `WebGLPathTracer` for `WebGPUPathTracer`.
- The first photo in a session waits for the tracing shader to compile; see the measured times in the hand-over (`docs/status/log/2026-12-15-con-28.md`).
- A three.js upgrade must re-run the photo check (`window.__studioPhoto`), since the frozen tracer may break on a removed shader chunk again.
