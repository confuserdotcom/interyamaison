"use client";

import { createContext, useContext } from "react";
import * as THREE from "three";

/** true when the room is drawn straight to the screen, without the finishing passes (lib/quality.ts, post: false) */
export const Straight = createContext(false);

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
  onBeforeCompile: (shader: { fragmentShader: string }) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <colorspace_fragment>", `gl_FragColor.rgb *= ${GAIN.toFixed(1)};`);
  },
  customProgramCacheKey: () => STRAIGHT_LIGHT,
} as const;

/**
 * How a layer of light (an LED's halo, a neon's) lands on what is behind it: props for its
 * meshBasicMaterial, and a key for it, as the two ways are two shaders. With the finishing passes
 * light simply adds up and the tone curve holds it back; without them the same sum made the halo two
 * to three times too strong on a weak device (CON-45). The layer's strength goes in its alpha, not its
 * colour: see lightColors in lib/glow.ts.
 */
export function useAddedLight() {
  const straight = useContext(Straight);
  return straight ? { key: "straight", props: STRAIGHT } : { key: "added", props: ADD };
}
