'use client';

import { useEffect, useRef, useState } from 'react';
import { mountOmniScene } from '@/lib/omniEngine';

const OMNI_SPEAK_ENDPOINT = process.env.NEXT_PUBLIC_OMNI_SPEAK_ENDPOINT || '/api/omniSpeak';

// A small, self-contained version of the 3D Omni character for use inside
// modals/popups — stands, waves and speaks a line once mounted, no chat UI.
export default function OmniPopupCharacter({ line }: { line: string }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [needsTap, setNeedsTap] = useState(false);

  useEffect(() => {
    let disposed = false;
    let destroy = () => {};

    (async () => {
      const stage = stageRef.current;
      if (!stage) return;
      const engine = await mountOmniScene(stage, {
        speakEndpoint: OMNI_SPEAK_ENDPOINT,
        clickToWalk: false,
        transparent: true,
        onAudioBlocked: () => setNeedsTap(true),
        onAudioPlaying: () => setNeedsTap(false),
      });
      if (disposed) {
        engine.destroy();
        return;
      }
      engine.walkTo(0, 0, () => {
        engine.gesture('wave');
        engine.setEmotion('happy');
        engine.speak(line);
      });
      destroy = engine.destroy;
    })();

    return () => {
      disposed = true;
      destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <style jsx>{`
        .omni-popup-stage :global(canvas) {
          display: block;
          width: 100% !important;
          height: 100% !important;
        }
        @keyframes omni-tap-hint {
          0%,
          100% {
            opacity: 0.6;
          }
          50% {
            opacity: 1;
          }
        }
        .omni-tap-hint {
          animation: omni-tap-hint 1.4s ease-in-out infinite;
        }
      `}</style>
      <div
        ref={stageRef}
        className="omni-popup-stage"
        style={{
          position: 'relative',
          width: 140,
          height: 170,
          margin: '0 auto 4px',
          borderRadius: 20,
          overflow: 'hidden',
        }}
      >
        {needsTap && (
          <div
            className="omni-tap-hint"
            style={{
              position: 'absolute',
              bottom: 6,
              left: 0,
              right: 0,
              textAlign: 'center',
              fontSize: 11,
              fontWeight: 600,
              color: '#2C3B2F',
              pointerEvents: 'none',
            }}
          >
            🔊 Tap to hear Omni
          </div>
        )}
      </div>
    </>
  );
}
