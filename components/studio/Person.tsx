"use client";

/**
 * A person, drawn plainly, with an adult's proportions scaled to their height
 * (eyes at 0.936 of it, shoulders at 0.82, hips at 0.53, knees at 0.29). They
 * face the wall, so the mirror shows them from the front.
 */

const SKIN = "#b9aea2";

function Part({ at, r, len, sx = 1, sz = 1 }: { at: [number, number, number]; r: number; len: number; sx?: number; sz?: number }) {
  return (
    <mesh position={at} scale={[sx, 1, sz]} castShadow>
      <capsuleGeometry args={[r, Math.max(0.001, len), 6, 16]} />
      <meshStandardMaterial color={SKIN} roughness={1} />
    </mesh>
  );
}

export function Person({ height, x, z }: { height: number; x: number; z: number }) {
  const h = height / 100;
  // a capsule from y0 to y1 of the height, with radius r (all shares of the height)
  const span = (y0: number, y1: number, r: number) => ({ at: (y0 + y1) / 2, len: (y1 - y0 - 2 * r) * h, r: r * h });
  const torso = span(0.5, 0.83, 0.085);
  const leg = span(0.015, 0.5, 0.042);
  const arm = span(0.38, 0.82, 0.028);
  const neck = span(0.83, 0.89, 0.026);
  return (
    <group position={[x, 0, z]}>
      {/* head: a slightly tall egg, top at the full height */}
      <mesh position={[0, 0.935 * h, 0]} scale={[1, 1.12, 1.05]} castShadow>
        <sphereGeometry args={[0.058 * h, 24, 16]} />
        <meshStandardMaterial color={SKIN} roughness={1} />
      </mesh>
      {/* hair, at the back of the head: the glass shows the face, the room shows the back */}
      <mesh position={[0, 0.94 * h, 0.006 * h]} rotation={[0.6, 0, 0]} scale={[1.05, 1.1, 1.05]} castShadow>
        <sphereGeometry args={[0.058 * h, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
        <meshStandardMaterial color="#6f6257" roughness={0.9} />
      </mesh>
      <Part at={[0, neck.at * h, 0]} r={neck.r} len={neck.len} />
      <Part at={[0, torso.at * h, 0]} r={torso.r} len={torso.len} sx={1.45} sz={0.72} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Part at={[s * 0.058 * h, leg.at * h, 0]} r={leg.r} len={leg.len} />
          <Part at={[s * 0.152 * h, arm.at * h, 0]} r={arm.r} len={arm.len} />
          {/* feet point at the wall */}
          <mesh position={[s * 0.058 * h, 0.012 * h, -0.035 * h]} castShadow>
            <boxGeometry args={[0.055 * h, 0.024 * h, 0.15 * h]} />
            <meshStandardMaterial color={SKIN} roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
