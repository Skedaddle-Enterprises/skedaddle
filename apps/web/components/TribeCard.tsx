'use client';

import { useEffect, useRef } from 'react';
import Reveal from './Reveal';

export default function TribeCard() {
  const cardRef = useRef<HTMLDivElement>(null);
  const hoveringRef = useRef(false);

  // Always-on gentle 3D sway, so the effect is visible even without hover
  // (e.g. on touch devices) — hovering takes over with a stronger,
  // cursor-following tilt.
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    function loop(now: number) {
      const card = cardRef.current;
      if (card && !hoveringRef.current) {
        const t = (now - start) / 1000;
        const ry = Math.sin(t * 0.6) * 6;
        const rx = Math.cos(t * 0.5) * 4;
        card.style.transform = `perspective(900px) rotateY(${ry}deg) rotateX(${rx}deg) translateZ(0px)`;
        card.style.boxShadow = `${ry * 1.5}px ${20 - rx}px 40px rgba(44,59,47,.18)`;
      }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    hoveringRef.current = true;
    const card = cardRef.current;
    if (!card) return;
    const r = card.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = `perspective(900px) rotateY(${px * 22}deg) rotateX(${-py * 22}deg) translateZ(20px) scale(1.03)`;
    card.style.boxShadow = `${px * 30}px ${20 + py * 30}px 55px rgba(44,59,47,.3)`;
  }

  function handleMouseLeave() {
    hoveringRef.current = false;
    const card = cardRef.current;
    if (!card) return;
    card.style.transform = 'perspective(900px) rotateY(0deg) rotateX(0deg) translateZ(0px) scale(1)';
  }

  return (
    <section className="tribe-section">
      <div className="tribe-inner">
        <div
          ref={cardRef}
          className="tribe-card"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{ transition: 'transform 0.4s ease', transformStyle: 'preserve-3d', willChange: 'transform' }}
        >
          <div className="tribe-card-top">
            <div>
              <div className="tribe-proposal-label">New Proposal</div>
              <div className="tribe-card-title">
                Dawn
                <br />
                Runners
                <br />
                Tribe
              </div>
            </div>
            <div className="tribe-match-badge">
              <span className="pct">91%</span>
              <span className="lbl">Match</span>
            </div>
          </div>
          <div className="tribe-ai-quote">
            <span className="sparkle">✦</span>
            <p>
              &quot;You share a love of early mornings, trail runs, and the kind of brunch that
              earns it.&quot;
            </p>
          </div>
          <div className="tribe-members-label">Proposed Members</div>
          <div className="tribe-avatars">
            <div className="tribe-avatar" style={{ background: '#C8784A' }}>
              M
            </div>
            <div className="tribe-avatar" style={{ background: '#5A7D55' }}>
              P
            </div>
            <div className="tribe-avatar" style={{ background: '#94A37E' }}>
              J
            </div>
            <div className="tribe-avatar" style={{ background: '#E8A07F' }}>
              S
            </div>
            <div className="tribe-avatar-more">+1</div>
          </div>
          <div className="tribe-tags">
            <span className="sk-tag amber">🌅 Early Riser</span>
            <span className="sk-tag green">🏃 Trail Running</span>
            <span className="sk-tag violet">🥑 Avocado Toast</span>
          </div>
          {/* A sample tribe: both lead to the beta signup form. */}
          <a href="#waitlist" className="tribe-cta">
            Join This Tribe
          </a>
          <a href="#waitlist" className="tribe-see-another">
            See Another Option
          </a>
        </div>
        <Reveal className="tribe-text">
          <div className="sk-label" style={{ marginBottom: 8 }}>
            Tribes in action
          </div>
          <h2>
            Your perfect crew,
            <br />
            <em>proposed by AI.</em>
          </h2>
          <p>
            Skedaddle&apos;s Assimilation Engine analyzes your profile, schedule, and interests to
            propose a Tribe — a small cohort of 5–7 compatible people nearby. You see the match
            score, the AI&apos;s reasoning, and proposed members before you commit.
          </p>
          <p>
            No awkward introductions. No cold group chats. Just a ready-made crew and a first
            experience already planned.
          </p>
          <ul className="tribe-features">
            <li>
              <span className="feat-icon">✦</span> AI-written match explanation for every Tribe
              proposal
            </li>
            <li>
              <span className="feat-icon">✦</span> Compatibility score based on 5 behavioral
              dimensions
            </li>
            <li>
              <span className="feat-icon">✦</span> Don&apos;t like it? Request a new Tribe
              instantly
            </li>
            <li>
              <span className="feat-icon">✦</span> First experience proposed and coordinated
              automatically
            </li>
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
