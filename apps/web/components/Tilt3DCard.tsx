'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import gsap from 'gsap';

// Reusable 3D perspective tilt, powered by GSAP: a gentle always-on sway
// (visible even without hover/touch) that gives way to a snappier,
// cursor-following tilt with proper spring-like easing on hover. Wraps
// existing content/markup — no overlay, so it can never obscure anything.
export default function Tilt3DCard({
  children,
  className,
  phaseOffset = 0,
}: {
  children: ReactNode;
  className?: string;
  phaseOffset?: number;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const idleTl = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    gsap.set(card, { transformPerspective: 900, transformStyle: 'preserve3d' });

    idleTl.current = gsap
      .timeline({ repeat: -1, yoyo: true, delay: phaseOffset * 0.3 })
      .to(card, { rotateY: 5, rotateX: 3.5, duration: 3, ease: 'sine.inOut' });

    function handleMouseMove(e: MouseEvent) {
      const r = card!.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      idleTl.current?.pause();
      gsap.to(card, {
        rotateY: px * 18,
        rotateX: -py * 18,
        z: 16,
        scale: 1.025,
        duration: 0.5,
        ease: 'power3.out',
      });
    }
    function handleMouseLeave() {
      gsap.to(card, {
        rotateY: 0,
        rotateX: 0,
        z: 0,
        scale: 1,
        duration: 0.6,
        ease: 'elastic.out(1, 0.5)',
        onComplete: () => idleTl.current?.resume(),
      });
    }

    card.addEventListener('mousemove', handleMouseMove);
    card.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      card.removeEventListener('mousemove', handleMouseMove);
      card.removeEventListener('mouseleave', handleMouseLeave);
      idleTl.current?.kill();
      gsap.killTweensOf(card);
    };
  }, [phaseOffset]);

  return (
    <div ref={cardRef} className={className} style={{ willChange: 'transform' }}>
      {children}
    </div>
  );
}
