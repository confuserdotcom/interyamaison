"use client";

import { createContext, useContext, useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { SLAT, SLAT_GAP, type WoodOnWall } from "@/lib/placement";
import { WOOD_HEX } from "@/lib/shop/pieces";

/** true when the room is drawn straight to the screen, without the finishing passes (lib/quality.ts, post: false) */
export const Straight = createContext(false);

/** the wood wall the piece being drawn hangs on, null on the bare wall */
export const OnWood = createContext<WoodOnWall | null>(null);

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> };

/**
 * Light on wood takes the wood's colour and shape (CON-305). A layer of light simply added, as on a
 * pale wall, lay on dark slats like fog: it filled the gaps and turned walnut pink or cream. So the
 * light is multiplied by what it lands on, worked out here from where the point is on the wall: the
 * wood, the dark gap between two slats, the wall seen through a screen's stars (the pattern of
 * screenTexture, PieceModel.tsx), or the wall beside the wood.
 */
const LANDS: Record<WoodOnWall["style"], string> = {
  panel: "return uWood;",
  slats: `
    float u = mod(q.x + uHalf.x, ${(SLAT + SLAT_GAP).toFixed(3)}), e = max(fwidth(q.x), 0.0005);
    float slat = smoothstep(0.0, e, u) * (1.0 - smoothstep(${SLAT.toFixed(3)} - e, ${SLAT.toFixed(3)} + e, u));
    // far off, a slat is narrower than a pixel: their average instead of a flicker
    slat = mix(slat, ${(SLAT / (SLAT + SLAT_GAP)).toFixed(3)}, smoothstep(0.012, 0.03, e));
    return uWood * mix(0.1, 1.0, slat);`,
  screen: `
    vec2 t = fract((q / (2.0 * uHalf) + 0.5) * vec2(4.0, 6.0)) * 256.0, c = min(t, 256.0 - t);
    return star(t - 128.0, 70.0) || star(c, 46.0) ? vec3(0.8) : uWood;`,
};
const landing = (style: WoodOnWall["style"]) => `
  uniform vec2 uMid; uniform vec2 uHalf; uniform vec2 uTurn; uniform vec3 uWood; varying vec3 vOnWall;
  bool star(vec2 p, float r) {
    float a = mod(atan(p.y, p.x), 0.785398); a = min(a, 0.785398 - a);
    vec2 A = vec2(r, 0.0), B = 0.62 * r * vec2(0.92388, 0.382683), P = length(p) * vec2(cos(a), sin(a));
    return (B.x - A.x) * (P.y - A.y) - (B.y - A.y) * (P.x - A.x) > 0.0;
  }
  vec3 landing() {
    vec2 d = vOnWall.xy - uMid, q = vec2(d.x * uTurn.x - d.y * uTurn.y, d.x * uTurn.y + d.y * uTurn.x);
    if (abs(q.x) > uHalf.x || abs(q.y) > uHalf.y) return vec3(1.0);
    ${LANDS[style]}
  }
`;
/**
 * Wood gives back a little more than its flat colour says: the varnish catches the light beside it.
 * GLOSS is that part, the same on any wood, so a black one still shows that the LEDs are on.
 */
const SHEEN = 1.6, GLOSS = 0.035;

const ADD = { blending: THREE.AdditiveBlending, premultipliedAlpha: true } as const;

/**
 * Straight to the screen, light lands on finished colours (screen values s, not light). Adding light
 * h to a wall there should raise it by about h / 2s; h x GAIN x (1 - s) follows that closely from a
 * dark wall at night to a pale one at noon. The (1 - s) is the blend, the rest is in the shader,
 * which leaves h as light: turned into a screen value first, a faint glow came out far too strong.
 */
export const GAIN = 2.4;
/** names the material, so the photo can find it and add its light up as usual (lightPhoto.ts) */
export const STRAIGHT_LIGHT = "straight-light";
const STRAIGHT = {
  name: STRAIGHT_LIGHT,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, premultipliedAlpha: true,
  onBeforeCompile: (shader: Shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <colorspace_fragment>", `gl_FragColor.rgb *= ${GAIN.toFixed(1)};`);
  },
  customProgramCacheKey: () => STRAIGHT_LIGHT,
} as const;

/**
 * How a layer of light (an LED's halo, a neon's) lands on what is behind it: props for its
 * meshBasicMaterial, and a key for it, as the two ways are two shaders. With the finishing passes
 * light simply adds up and the tone curve holds it back; without them the same sum made the halo two
 * to three times too strong on a weak device (CON-45). The layer's strength goes in its alpha, not its
 * colour: see lightColors in lib/glow.ts. On a wood wall it is coloured by the wood (LANDS);
 * `lands`: false for a light caught by the piece's own plate, before it reaches any wood.
 */
export function useAddedLight(lands = true) {
  const straight = useContext(Straight);
  const on = useContext(OnWood), wood = lands ? on : null;
  // kept for the layer's life: moving the piece or the wood only changes their values
  const uniforms = useMemo(() => ({
    uMid: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(1, 1) }, uTurn: { value: new THREE.Vector2(1, 0) }, uWood: { value: new THREE.Color() },
  }), []);
  useLayoutEffect(() => {
    if (!wood) return;
    const { box, rot } = wood, a = (rot * Math.PI) / 180;
    uniforms.uMid.value.set(box.x / 100, (box.y + box.h / 2) / 100);
    uniforms.uHalf.value.set(box.w / 200, box.h / 200);
    uniforms.uTurn.value.set(Math.cos(a), Math.sin(a));
    const c = uniforms.uWood.value.set(wood.hex ?? WOOD_HEX[wood.wood]).multiplyScalar(SHEEN);
    c.setRGB(Math.min(1, c.r + GLOSS), Math.min(1, c.g + GLOSS), Math.min(1, c.b + GLOSS));
  });
  const style = wood?.style;
  return useMemo(() => {
    const plain = straight ? { key: "straight", props: STRAIGHT } : { key: "added", props: ADD };
    if (!style) return plain;
    const key = `${plain.key}-${style}`;
    return {
      key,
      props: {
        ...plain.props,
        onBeforeCompile: (shader: Shader) => {
          if (straight) STRAIGHT.onBeforeCompile(shader);
          Object.assign(shader.uniforms, uniforms);
          shader.vertexShader = `varying vec3 vOnWall;\n${shader.vertexShader}`.replace("#include <project_vertex>", "#include <project_vertex>\nvOnWall = (modelMatrix * vec4(transformed, 1.0)).xyz;");
          shader.fragmentShader = `${landing(style)}\n${shader.fragmentShader}`.replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.rgb *= landing();");
        },
        customProgramCacheKey: () => key,
      },
    };
  }, [straight, style, uniforms]);
}
