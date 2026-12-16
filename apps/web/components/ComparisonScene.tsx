'use client';

import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';

// Replaces the plain dot/line/dot divider with a 3D visual, on React Three
// Fiber + GSAP: scattered nodes (chaos — "other apps") periodically tween
// into a neat connected chain (order — "Skedaddle") and back, looping.
// Transparent background so it sits on the existing dark comparison-section
// backdrop.

const AMBER = new THREE.Color(0xc8784a);
const MUTED = new THREE.Color(0x9fae9a);
const COUNT = 6;

function ChaosToOrder() {
  const nodeRefs = useRef<(THREE.Mesh | null)[]>([]);
  const groupRef = useRef<THREE.Group>(null);
  const lineRef = useRef<THREE.LineSegments>(null);
  const linePositions = useMemo(() => new Float32Array((COUNT - 1) * 2 * 3), []);

  const ordered = useMemo(
    () => Array.from({ length: COUNT }, (_, i) => new THREE.Vector3(0, 1 - (i / (COUNT - 1)) * 2, 0)),
    []
  );
  const scattered = useMemo(
    () =>
      Array.from(
        { length: COUNT },
        () => new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 1)
      ),
    []
  );

  useEffect(() => {
    const tl = gsap.timeline({ repeat: -1, yoyo: true });
    nodeRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      tl.to(
        mesh.position,
        { x: ordered[i].x, y: ordered[i].y, z: ordered[i].z, duration: 3, ease: 'power2.inOut' },
        0
      );
      tl.to(
        (mesh.material as THREE.MeshBasicMaterial).color,
        { r: AMBER.r, g: AMBER.g, b: AMBER.b, duration: 3, ease: 'power2.inOut' },
        0
      );
    });
    if (lineRef.current) {
      tl.to(lineRef.current.material as THREE.LineBasicMaterial, { opacity: 0.5, duration: 3, ease: 'power2.inOut' }, 0);
    }
    return () => {
      tl.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    nodeRefs.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.position.x += Math.sin(t * 1.3 + i) * 0.0008;
    });
    const positions = nodeRefs.current.map((m) => m?.position);
    for (let i = 0; i < COUNT - 1; i++) {
      const a = positions[i];
      const b = positions[i + 1];
      if (!a || !b) continue;
      const o = i * 6;
      linePositions[o] = a.x;
      linePositions[o + 1] = a.y;
      linePositions[o + 2] = a.z;
      linePositions[o + 3] = b.x;
      linePositions[o + 4] = b.y;
      linePositions[o + 5] = b.z;
    }
    const geo = lineRef.current?.geometry;
    if (geo) (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (groupRef.current) groupRef.current.rotation.y = Math.sin(t * 0.2) * 0.3;
  });

  return (
    <group ref={groupRef}>
      {scattered.map((pos, i) => (
        <mesh
          key={i}
          position={pos}
          ref={(el) => {
            nodeRefs.current[i] = el;
          }}
        >
          <sphereGeometry args={[0.1, 14, 14]} />
          <meshBasicMaterial color={MUTED.clone()} />
        </mesh>
      ))}
      <lineSegments ref={lineRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[linePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={AMBER} transparent opacity={0} />
      </lineSegments>
    </group>
  );
}

export default function ComparisonScene() {
  return (
    <div style={{ width: 40, height: 140 }} aria-hidden="true">
      <Canvas
        camera={{ position: [0, 0, 6], fov: 32 }}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <ChaosToOrder />
      </Canvas>
    </div>
  );
}
