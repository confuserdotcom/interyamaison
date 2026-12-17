"use client";

import { useEffect, useMemo } from "react";
import { mannequinGeometry } from "@/lib/mannequin";

/**
 * A person for scale: a matte plaster mannequin (lib/mannequin.ts), scaled to their height.
 * They face the wall, so the mirror shows them from the front.
 */

const PLASTER = "#ddd4c6";

export function Person({ height, x, z }: { height: number; x: number; z: number }) {
  // one shape for every person, built once per mount; only the scale differs
  const geometry = useMemo(() => mannequinGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={[x, 0, z]} scale={height / 100} castShadow>
      <meshStandardMaterial color={PLASTER} roughness={0.92} />
    </mesh>
  );
}
