'use client';

import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';

// 3D flow visualization behind the "How it works" carousel, on React Three
// Fiber + GSAP: four nodes in an arc, one per step, connected by a line.
// The node matching the active step glows amber and scales up (GSAP spring
// easing); the rest stay muted. Transparent background so it sits behind
// the real (accessible) step text.

const NAVY = new THREE.Color(0x2c3b2f);
const AMBER = new THREE.Color(0xc8784a);

function FlowNodes({ step, stepCount }: { step: number; stepCount: number }) {
  const nodeRefs = useRef<(THREE.Mesh | null)[]>([]);
  const groupRef = useRef<THREE.Group>(null);

  const positions = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i < stepCount; i++) {
      const a = (i / (stepCount - 1)) * Math.PI * 0.7 - Math.PI * 0.35;
      pts.push([Math.sin(a) * 2.4, Math.cos(a) * 0.6 - 0.3, 0]);
    }
    return pts;
  }, [stepCount]);

  const linePositions = useMemo(() => {
    const arr: number[] = [];
    for (let i = 1; i < positions.length; i++) arr.push(...positions[i - 1], ...positions[i]);
    return new Float32Array(arr);
  }, [positions]);

  useEffect(() => {
    nodeRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      const isActive = i === step;
      gsap.to(mesh.scale, {
        x: isActive ? 1.5 : 1,
        y: isActive ? 1.5 : 1,
        z: isActive ? 1.5 : 1,
        duration: 0.6,
        ease: 'back.out(2)',
      });
      gsap.to((mesh.material as THREE.MeshBasicMaterial).color, {
        r: isActive ? AMBER.r : NAVY.r,
        g: isActive ? AMBER.g : NAVY.g,
        b: isActive ? AMBER.b : NAVY.b,
        duration: 0.5,
      });
    });
  }, [step]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    nodeRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.position.y = positions[i][1] + Math.sin(t * 0.8 + i) * 0.05;
    });
    if (groupRef.current) groupRef.current.rotation.y = Math.sin(t * 0.15) * 0.1;
  });

  return (
    <group ref={groupRef}>
      {positions.map((p, i) => (
        <mesh
          key={i}
          position={p}
          ref={(el) => {
            nodeRefs.current[i] = el;
          }}
        >
          <sphereGeometry args={[0.16, 20, 20]} />
          <meshBasicMaterial color={NAVY.clone()} />
        </mesh>
      ))}
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[linePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={NAVY} transparent opacity={0.3} />
      </lineSegments>
    </group>
  );
}

export default function HowItWorksScene({ step, stepCount }: { step: number; stepCount: number }) {
  return (
    <div style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
      <Canvas
        camera={{ position: [0, 0, 6.5], fov: 38 }}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <FlowNodes step={step} stepCount={stepCount} />
      </Canvas>
    </div>
  );
}
