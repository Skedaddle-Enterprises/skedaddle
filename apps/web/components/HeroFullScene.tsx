'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';

// Flagship 3D visualization for the hero, built on React Three Fiber +
// GSAP: hundreds of "people" particles drift through the space; every few
// seconds, a handful of them are tweened (by GSAP, with proper easing) into
// a connected "Tribe" cluster, hold, then disperse back into the crowd — a
// direct, continuously-animated visual metaphor for Skedaddle's
// Assimilation Engine matching strangers into small groups.

const AMBER = new THREE.Color(0xc8784a);
const MUTED = new THREE.Color(0x9fae9a);
const ACTOR_COUNT = 36;
const MAX_EDGES = 40;

function makePersonTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(32, 18, 12, 0, Math.PI * 2);
  g.fill();
  g.fillRect(26, 27, 12, 7);
  g.beginPath();
  g.moveTo(8, 94);
  g.lineTo(8, 70);
  g.quadraticCurveTo(8, 40, 32, 38);
  g.quadraticCurveTo(56, 40, 56, 70);
  g.lineTo(56, 94);
  g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function AmbientCrowd({ texture }: { texture: THREE.Texture }) {
  const pointsRef = useRef<THREE.Points>(null);
  const { positions, colors } = useMemo(() => {
    const COUNT = 260;
    const pos = new Float32Array(COUNT * 3);
    const col = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 14 - 4;
      const c = Math.random() > 0.75 ? AMBER : MUTED;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return { positions: pos, colors: col };
  }, []);

  useFrame((state) => {
    if (pointsRef.current) pointsRef.current.rotation.y = state.clock.elapsedTime * 0.015;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.34}
        map={texture}
        vertexColors
        transparent
        opacity={0.6}
        alphaTest={0.2}
        sizeAttenuation
      />
    </points>
  );
}

function TribeActors({ texture }: { texture: THREE.Texture }) {
  const spriteRefs = useRef<(THREE.Sprite | null)[]>([]);
  const edgeRef = useRef<THREE.LineSegments>(null);
  const edgePositions = useMemo(() => new Float32Array(MAX_EDGES * 2 * 3), []);
  const activeClustersRef = useRef<number[][]>([]);
  const phasesRef = useRef<number[]>([]);

  const homes = useMemo(
    () =>
      Array.from({ length: ACTOR_COUNT }, () => {
        phasesRef.current.push(Math.random() * Math.PI * 2);
        return new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6);
      }),
    []
  );

  useEffect(() => {
    function formClusters() {
      const pool = [...Array(ACTOR_COUNT).keys()];
      const clusterCount = 2 + Math.floor(Math.random() * 2);
      const clusters: number[][] = [];

      // Everyone not picked this round eases back home.
      spriteRefs.current.forEach((sprite, i) => {
        if (!sprite) return;
        gsap.to(sprite.position, { ...homes[i], duration: 2.4, ease: 'power2.inOut' });
        gsap.to(sprite.material.color, { r: MUTED.r, g: MUTED.g, b: MUTED.b, duration: 1.6 });
      });

      for (let c = 0; c < clusterCount && pool.length >= 5; c++) {
        const size = 5 + Math.floor(Math.random() * 3);
        const members: number[] = [];
        for (let k = 0; k < size && pool.length; k++) {
          const idx = Math.floor(Math.random() * pool.length);
          members.push(pool.splice(idx, 1)[0]);
        }
        const center = new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 3);
        members.forEach((mi, j) => {
          const a = (Math.PI * 2 * j) / members.length;
          const sprite = spriteRefs.current[mi];
          if (!sprite) return;
          const target = center.clone().add(new THREE.Vector3(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0));
          gsap.to(sprite.position, { x: target.x, y: target.y, z: target.z, duration: 2.2, ease: 'back.out(1.4)' });
          gsap.to(sprite.material.color, { r: AMBER.r, g: AMBER.g, b: AMBER.b, duration: 1.4 });
        });
        clusters.push(members);
      }
      activeClustersRef.current = clusters;
    }

    formClusters();
    const interval = setInterval(formClusters, 7000);
    return () => {
      clearInterval(interval);
      spriteRefs.current.forEach((s) => s && gsap.killTweensOf([s.position, s.material.color]));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    spriteRefs.current.forEach((sprite, i) => {
      if (!sprite) return;
      sprite.position.x += Math.sin(t * 0.6 + phasesRef.current[i]) * 0.0015;
      sprite.position.y += Math.cos(t * 0.5 + phasesRef.current[i]) * 0.0015;
    });

    let edgeCount = 0;
    activeClustersRef.current.forEach((members) => {
      for (let i = 0; i < members.length && edgeCount < MAX_EDGES; i++) {
        const a = spriteRefs.current[members[i]]?.position;
        const b = spriteRefs.current[members[(i + 1) % members.length]]?.position;
        if (!a || !b) continue;
        const o = edgeCount * 6;
        edgePositions[o] = a.x;
        edgePositions[o + 1] = a.y;
        edgePositions[o + 2] = a.z;
        edgePositions[o + 3] = b.x;
        edgePositions[o + 4] = b.y;
        edgePositions[o + 5] = b.z;
        edgeCount++;
      }
    });
    const geo = edgeRef.current?.geometry;
    if (geo) {
      geo.setDrawRange(0, edgeCount * 2);
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  });

  return (
    <>
      {homes.map((home, i) => (
        <sprite
          key={i}
          ref={(el) => {
            spriteRefs.current[i] = el;
          }}
          position={home}
          scale={[0.55, 0.82, 1]}
        >
          <spriteMaterial map={texture} color={MUTED.clone()} transparent depthWrite={false} />
        </sprite>
      ))}
      <lineSegments ref={edgeRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[edgePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={AMBER} transparent opacity={0.55} />
      </lineSegments>
    </>
  );
}

function ParallaxRig({ children }: { children: React.ReactNode }) {
  const groupRef = useRef<THREE.Group>(null);
  const mouse = useRef({ x: 0, y: 0 });

  useEffect(() => {
    function onMove(e: MouseEvent) {
      mouse.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    }
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      groupRef.current.rotation.y = mouse.current.x * 0.08 + Math.sin(t * 0.05) * 0.05;
      groupRef.current.rotation.x = -mouse.current.y * 0.05;
    }
    state.camera.position.x += (mouse.current.x * 1.2 - state.camera.position.x) * 0.02;
    state.camera.position.y += (-mouse.current.y * 0.8 - state.camera.position.y) * 0.02;
    state.camera.lookAt(0, 0, 0);
  });

  return <group ref={groupRef}>{children}</group>;
}

export default function HeroFullScene() {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    setTexture(makePersonTexture());
  }, []);

  if (!texture) return <div style={{ position: 'absolute', inset: 0 }} aria-hidden="true" />;

  return (
    <div style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
      <Canvas
        camera={{ position: [0, 0, 14], fov: 50 }}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <ParallaxRig>
          <AmbientCrowd texture={texture} />
          <TribeActors texture={texture} />
        </ParallaxRig>
      </Canvas>
    </div>
  );
}
