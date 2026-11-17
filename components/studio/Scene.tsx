"use client";

import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { ReactNode } from "react";
import type { MirrorSpec } from "@/lib/mirror";
import { MirrorModel, placement } from "./MirrorModel";

// The room, in metres. The mirror hangs on the wall at z = 0 and reflects
// everything behind the camera, so the back of the room is furnished too.
const ROOM = { w: 6, h: 3, d: 5.4 };
const C = { wall: "#efe9df", floor: "#d9c4a4", blush: "#f1c4b8", sage: "#c3d4b5", sky: "#bcd6e6", butter: "#f3dc94", walnut: "#6f4a33" };

function Box({ at, size, color, rough = 0.85 }: { at: [number, number, number]; size: [number, number, number]; color: string; rough?: number }) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={rough} />
    </mesh>
  );
}

function Room({ consoleTable }: { consoleTable: boolean }) {
  const { w, h, d } = ROOM;
  return (
    <group>
      <mesh position={[0, h / 2, 0]} receiveShadow>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color={C.wall} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0, d / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={C.floor} roughness={0.8} />
      </mesh>
      <mesh position={[0, h, d / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial color="#f3efe8" />
      </mesh>
      <mesh position={[-w / 2, h / 2, d / 2]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[d, h]} />
        <meshStandardMaterial color={C.wall} roughness={0.95} />
      </mesh>
      <mesh position={[w / 2, h / 2, d / 2]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[d, h]} />
        <meshStandardMaterial color={C.wall} roughness={0.95} />
      </mesh>
      <mesh position={[0, h / 2, d]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color={C.sky} roughness={0.95} />
      </mesh>

      {/* the window on the far wall: what the mirror catches first */}
      <mesh position={[-1.1, 1.65, d - 0.01]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1.5, 1.7]} />
        <meshBasicMaterial color="#fffaf0" toneMapped={false} />
      </mesh>
      <Box at={[-1.1, 1.65, d - 0.03]} size={[0.05, 1.7, 0.04]} color="#ffffff" />
      <Box at={[-1.1, 1.65, d - 0.03]} size={[1.5, 0.05, 0.04]} color="#ffffff" />

      {/* sofa, behind the camera */}
      <Box at={[0.9, 0.24, 4.5]} size={[2.1, 0.3, 0.85]} color={C.blush} />
      <Box at={[0.9, 0.62, 4.86]} size={[2.1, 0.55, 0.2]} color={C.blush} />
      <Box at={[-0.08, 0.42, 4.5]} size={[0.2, 0.5, 0.85]} color={C.blush} />
      <Box at={[1.88, 0.42, 4.5]} size={[0.2, 0.5, 0.85]} color={C.blush} />
      <Box at={[0.45, 0.52, 4.58]} size={[0.42, 0.4, 0.14]} color={C.butter} />

      {/* rug */}
      <mesh position={[0.4, 0.006, 3]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.25, 48]} />
        <meshStandardMaterial color={C.sage} roughness={1} />
      </mesh>

      {/* floor lamp */}
      <mesh position={[2.35, 0.75, 4.4]}>
        <cylinderGeometry args={[0.015, 0.015, 1.5, 8]} />
        <meshStandardMaterial color={C.walnut} />
      </mesh>
      <mesh position={[2.35, 1.6, 4.4]}>
        <sphereGeometry args={[0.19, 24, 16]} />
        <meshBasicMaterial color="#ffe7b3" toneMapped={false} />
      </mesh>

      {/* plant */}
      <mesh position={[-2.3, 0.22, 3.9]} castShadow>
        <cylinderGeometry args={[0.2, 0.15, 0.44, 20]} />
        <meshStandardMaterial color={C.butter} roughness={0.8} />
      </mesh>
      {[[-2.3, 0.8, 3.9, 0.34], [-2.12, 1.12, 3.98, 0.24], [-2.44, 1.18, 3.82, 0.27]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} castShadow>
          <sphereGeometry args={[r, 20, 14]} />
          <meshStandardMaterial color={C.sage} roughness={0.9} />
        </mesh>
      ))}

      {consoleTable && (
        <group>
          <Box at={[0, 0.8, 0.19]} size={[1.3, 0.035, 0.34]} color={C.walnut} rough={0.6} />
          <Box at={[-0.6, 0.39, 0.06]} size={[0.035, 0.78, 0.035]} color={C.walnut} rough={0.6} />
          <Box at={[0.6, 0.39, 0.06]} size={[0.035, 0.78, 0.035]} color={C.walnut} rough={0.6} />
          <Box at={[-0.6, 0.39, 0.32]} size={[0.035, 0.78, 0.035]} color={C.walnut} rough={0.6} />
          <Box at={[0.6, 0.39, 0.32]} size={[0.035, 0.78, 0.035]} color={C.walnut} rough={0.6} />
        </group>
      )}
    </group>
  );
}

export default function Scene({ spec, steam, fallback }: { spec: MirrorSpec; steam: boolean; fallback: ReactNode }) {
  const { base } = placement(spec);
  const centre = base + spec.height / 200;
  const consoleTable = spec.mount === "wall" && base >= 0.95 && spec.width <= 125;

  return (
    <Canvas
      shadows dpr={[1, 2]} fallback={fallback}
      camera={{ position: [1.3, 1.45, 3.55], fov: 48, near: 0.05, far: 30 }}
    >
      <color attach="background" args={[C.wall]} />
      <ambientLight intensity={0.6} />
      <directionalLight
        position={[-1.4, 2.6, 4.4]} intensity={1.8} castShadow
        shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004}
        shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-1}
      />
      <pointLight position={[2.35, 1.6, 4.4]} color="#ffe2b0" intensity={2} distance={5} />

      {/* studio lights that only exist in reflections: they make the brass read as metal */}
      <Environment resolution={256} frames={1}>
        <color attach="background" args={["#7d776f"]} />
        <Lightformer form="rect" intensity={2} position={[0, 4, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[8, 6, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#fff1dc" position={[-4, 1.6, 2]} rotation={[0, Math.PI / 2, 0]} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#dfeaf2" position={[4, 1.6, 2]} rotation={[0, -Math.PI / 2, 0]} scale={[6, 3, 1]} />
      </Environment>

      <Room consoleTable={consoleTable} />
      <MirrorModel spec={spec} steam={steam} />

      <OrbitControls
        makeDefault enablePan={false} enableDamping dampingFactor={0.08}
        target={[0, centre, 0]}
        minDistance={1.5} maxDistance={3.7}
        minAzimuthAngle={-0.95} maxAzimuthAngle={0.95}
        minPolarAngle={1.05} maxPolarAngle={1.62}
      />
    </Canvas>
  );
}
