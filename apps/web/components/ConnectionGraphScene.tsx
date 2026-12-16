'use client';

import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';

// Renders the graph's node labels as real, readable DOM text, but positions
// them in actual 3D space using drei's <Html> (which projects DOM content
// at a 3D point and scales it by depth) and connects them with animated 3D
// lines — a genuine 3D scene, not a decorative background, while keeping
// every label accessible/selectable text.

const AMBER = 0xc8784a;
const CREAM = 0xf2e9d8;

function GraphNodes({ labels }: { labels: string[] }) {
  const groupRef = useRef<THREE.Group>(null);
  const count = labels.length;

  const positions = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      pts.push(new THREE.Vector3(1.9 * Math.sin(phi) * Math.cos(theta), 1.9 * Math.sin(phi) * Math.sin(theta), 1.9 * Math.cos(phi)));
    }
    return pts;
  }, [count]);

  const edgePositions = useMemo(() => {
    const arr: number[] = [];
    for (let i = 0; i < count; i++) {
      let nearest = -1;
      let nearestDist = Infinity;
      for (let j = 0; j < count; j++) {
        if (i === j) continue;
        const d = positions[i].distanceTo(positions[j]);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = j;
        }
      }
      if (nearest >= 0) arr.push(...positions[i], ...positions[nearest]);
    }
    return new Float32Array(arr);
  }, [positions, count]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      groupRef.current.rotation.y = t * 0.12;
      groupRef.current.rotation.x = Math.sin(t * 0.08) * 0.2;
    }
  });

  return (
    <group ref={groupRef}>
      {positions.map((p, i) => (
        <group key={labels[i]} position={p}>
          <mesh>
            <sphereGeometry args={[0.035, 10, 10]} />
            <meshBasicMaterial color={AMBER} />
          </mesh>
          <Html center distanceFactor={6} style={{ pointerEvents: 'none' }}>
            <span className="graph-node" style={{ whiteSpace: 'nowrap' }}>
              {labels[i]}
            </span>
          </Html>
        </group>
      ))}
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[edgePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={CREAM} transparent opacity={0.25} />
      </lineSegments>
    </group>
  );
}

export default function ConnectionGraphScene({ labels }: { labels: string[] }) {
  return (
    <div style={{ position: 'relative', width: '100%', height: 260 }}>
      <Canvas camera={{ position: [0, 0, 6], fov: 42 }} gl={{ alpha: true, antialias: true }} onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}>
        <GraphNodes labels={labels} />
      </Canvas>
    </div>
  );
}
