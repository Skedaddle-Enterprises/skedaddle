'use client';

import { useEffect, useRef } from 'react';
import { mountOmniScene, type OmniEngine } from '@/lib/omniEngine';

// "Omni Creature" — a 3D plush panda mascot built from primitive shapes in
// Three.js (no sprite images). It walks the floor, waves, nods, shows
// emotion, lip-syncs while speaking, and answers questions about Skedaddle.
// The brain is our omniChat Firebase Function (Claude), the voice is our
// omniSpeak Firebase Function (ElevenLabs), and listening uses the browser's
// own SpeechRecognition — no artifact-only APIs.

// Routed through Firebase Hosting rewrites (/api/* -> the function) rather
// than the raw Cloud Functions URL — the functions are 2nd-gen and this
// project's org policy blocks granting them public (allUsers) invoker
// access directly, but Hosting can still reach them.
const OMNI_CHAT_ENDPOINT =
  process.env.NEXT_PUBLIC_OMNI_CHAT_ENDPOINT || process.env.NEXT_PUBLIC_OMNI_ENDPOINT || '/api/omniChat';

const OMNI_SPEAK_ENDPOINT = process.env.NEXT_PUBLIC_OMNI_SPEAK_ENDPOINT || '/api/omniSpeak';

const SPOTS: Record<string, [number, number]> = {
  left: [-1.1, 0],
  right: [1.1, 0],
  center: [0, 0],
  closer: [0, 1.1],
  back: [0, -1.4],
};

export default function Omni() {
  const stageRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLParagraphElement>(null);
  const youRef = useRef<HTMLParagraphElement>(null);
  const msgRef = useRef<HTMLInputElement>(null);
  const micRef = useRef<HTMLButtonElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const stage = stageRef.current!;
      const statusEl = statusRef.current!;
      const bubble = bubbleRef.current!;
      const you = youRef.current!;
      const msg = msgRef.current!;
      const mic = micRef.current!;
      const send = sendRef.current!;

      const engine: OmniEngine = await mountOmniScene(stage, { statusEl, speakEndpoint: OMNI_SPEAK_ENDPOINT });
      if (disposed) {
        engine.destroy();
        return;
      }

      statusEl.textContent = 'Say hello';
      engine.walkTo(0, 0, () => {
        engine.gesture('wave');
        bubble.textContent = "Hi! I'm the Omni Creature. Ask me anything, or tap the floor and I'll walk over.";
      });

      // ---------- brain, voice, ears ----------
      let busy = false;
      let listening = false;
      let heard = '';
      const history: { role: string; content: string }[] = [];

      async function ask(text: string) {
        if (busy) return;
        busy = true;
        send.disabled = true;
        msg.value = '';
        you.textContent = 'You: ' + text;
        history.push({ role: 'user', content: text });
        engine.setThinking(true);
        statusEl.textContent = 'Thinking';
        bubble.textContent = 'Hmm…';

        let reply: { text: string; emotion: string; gesture: string; move: string } = {
          text: "I'm having trouble connecting right now — try again in a moment.",
          emotion: 'sad',
          gesture: 'none',
          move: 'none',
        };

        try {
          const res = await fetch(OMNI_CHAT_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text, history: history.slice(-12) }),
          });
          const data = await res.json();
          if (res.ok && data.text) {
            reply = { text: data.text, emotion: data.emotion || 'neutral', gesture: data.gesture || 'none', move: data.move || 'none' };
          }
        } catch {
          // keep fallback reply
        }

        history.push({ role: 'assistant', content: reply.text });
        engine.setThinking(false);
        busy = false;
        send.disabled = false;
        bubble.textContent = reply.text;
        const go = () => {
          engine.setEmotion(reply.emotion);
          engine.gesture(reply.gesture);
          engine.speak(reply.text);
        };
        if (SPOTS[reply.move]) engine.walkTo(SPOTS[reply.move][0], SPOTS[reply.move][1], go);
        else go();
      }

      const onSubmit = (e: Event) => {
        e.preventDefault();
        const t = msg.value.trim();
        if (t) ask(t);
      };
      formRef.current?.addEventListener('submit', onSubmit);

      const onChipsClick = (e: Event) => {
        const target = e.target as HTMLElement;
        if (target.tagName === 'BUTTON') ask(target.textContent || '');
      };
      chipsRef.current?.addEventListener('click', onChipsClick);

      // Direct emotion/gesture triggers — instant, no round trip to the chat backend.
      const ACTION_REACTIONS: Record<string, { emotion: string; gesture: string; line: string }> = {
        happy: { emotion: 'happy', gesture: 'none', line: "I'm feeling great today!" },
        sad: { emotion: 'sad', gesture: 'none', line: 'Aw, that makes me a little sad.' },
        wave: { emotion: 'happy', gesture: 'wave', line: 'Hi there! So good to see you.' },
        love: { emotion: 'love', gesture: 'none', line: 'Sending you so much love!' },
      };
      const onActionsClick = (e: Event) => {
        const target = (e.target as HTMLElement).closest('button');
        const action = target?.dataset.action;
        if (!action) return;
        const r = ACTION_REACTIONS[action];
        if (!r) return;
        if (busy) return;
        engine.setEmotion(r.emotion);
        engine.gesture(r.gesture);
        bubble.textContent = r.line;
        engine.speak(r.line);
      };
      actionsRef.current?.addEventListener('click', onActionsClick);

      // Mic via the browser's own SpeechRecognition (no artifact API needed).
      const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      let recognition: any = null;
      if (SpeechRecognitionCtor) {
        mic.style.display = 'block';
        recognition = new SpeechRecognitionCtor();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.continuous = true;
        recognition.onresult = (event: any) => {
          let finalText = '';
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const r = event.results[i];
            if (r.isFinal) finalText += r[0].transcript;
            else interim += r[0].transcript;
          }
          if (finalText) heard = (heard + ' ' + finalText).trim();
          msg.value = (heard + ' ' + interim).trim();
        };
        recognition.onerror = () => {
          listening = false;
          engine.setListening(false);
          mic.classList.remove('live');
          mic.textContent = 'Mic';
          statusEl.textContent = 'Say hello';
        };
        recognition.onend = () => {
          listening = false;
          engine.setListening(false);
          mic.classList.remove('live');
          mic.textContent = 'Mic';
          statusEl.textContent = 'Say hello';
          const t = msg.value.trim();
          heard = '';
          if (t) ask(t);
        };
      }
      const onMicClick = () => {
        if (!recognition) return;
        if (listening) {
          recognition.stop();
          return;
        }
        if (busy) return;
        heard = '';
        msg.value = '';
        try {
          recognition.start();
          listening = true;
          engine.setListening(true);
          mic.classList.add('live');
          mic.textContent = 'Stop';
          statusEl.textContent = 'Listening';
        } catch {
          // already started; ignore
        }
      };
      mic.addEventListener('click', onMicClick);

      (window as any).omniAgent = { ...engine, ask };

      cleanup = () => {
        mic.removeEventListener('click', onMicClick);
        formRef.current?.removeEventListener('submit', onSubmit);
        chipsRef.current?.removeEventListener('click', onChipsClick);
        actionsRef.current?.removeEventListener('click', onActionsClick);
        recognition?.stop();
        engine.destroy();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <section id="omni" style={{ background: '#2C3B2F', color: '#F5F0E1' }}>
      <style jsx>{`
        .omni-layout {
          display: flex;
          flex-direction: column;
        }
        .omni-stage {
          position: relative;
          height: 46vh;
          min-height: 340px;
          max-height: 460px;
          background: #24302a;
          flex: none;
          overflow: hidden;
        }
        .omni-stage :global(canvas) {
          display: block;
          width: 100% !important;
          height: 100% !important;
          cursor: pointer;
        }
        .omni-panel {
          padding: 16px 20px 24px;
          background: #263326;
          border-top: 1px solid rgba(245, 240, 225, 0.12);
          display: flex;
          flex-direction: column;
          gap: 10px;
          align-items: center;
        }
        .omni-row {
          width: 100%;
          max-width: 640px;
        }
        .omni-chip {
          background: none;
          border: 1px solid rgba(245, 240, 225, 0.25);
          border-radius: 999px;
          padding: 6px 14px;
          font-size: 13.5px;
          cursor: pointer;
          color: #f5f0e1;
        }
        .omni-chip:hover {
          border-color: #c8784a;
        }
        .omni-input {
          flex: 1;
          min-width: 0;
          background: #1f2a22;
          border: 1px solid rgba(245, 240, 225, 0.2);
          border-radius: 12px;
          padding: 11px 14px;
          color: #f5f0e1;
          font-size: 14px;
        }
        .omni-btn {
          border: 0;
          border-radius: 12px;
          padding: 0 16px;
          min-height: 46px;
          cursor: pointer;
          font-weight: 600;
          font-size: 14px;
          flex-shrink: 0;
        }
        .omni-mic {
          display: none;
          background: #56695a;
          color: #f5f0e1;
        }
        .omni-mic.live {
          background: #c0523a;
        }
        .omni-send {
          background: #c8784a;
          color: #20130a;
        }
        @media (max-width: 480px) {
          .omni-stage {
            height: 38vh;
            min-height: 280px;
          }
          .omni-panel {
            padding: 12px 14px 18px;
          }
          .omni-btn {
            padding: 0 12px;
            min-height: 42px;
            font-size: 13px;
          }
          .omni-chip {
            font-size: 12.5px;
            padding: 5px 11px;
          }
        }
      `}</style>

      <div className="omni-layout">
      <div ref={stageRef} className="omni-stage">
        <div
          ref={statusRef}
          style={{
            position: 'absolute',
            top: 12,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(36,48,42,.85)',
            border: '1px solid rgba(245,240,225,0.2)',
            borderRadius: 999,
            padding: '4px 14px',
            fontSize: 13,
            color: '#D8E3D9',
            whiteSpace: 'nowrap',
          }}
        >
          Getting ready
        </div>
        <p
          style={{
            position: 'absolute',
            bottom: 8,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontSize: 12,
            color: '#D8E3D9',
            margin: 0,
            pointerEvents: 'none',
          }}
        >
          Tap the floor and Omni walks there
        </p>
      </div>

      <div className="omni-panel">
        <div className="omni-row">
          <p ref={youRef} style={{ margin: 0, color: '#D8E3D9', fontSize: 14, overflowWrap: 'anywhere' }} />
          <p ref={bubbleRef} style={{ margin: '4px 0 0', minHeight: 48, overflowWrap: 'anywhere' }}>
            One moment, Omni is on the way in.
          </p>
        </div>

        <div ref={actionsRef} className="omni-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {[
            { action: 'happy', label: '😊 Happy' },
            { action: 'sad', label: '😢 Sad' },
            { action: 'wave', label: '👋 Wave' },
            { action: 'love', label: '❤️ Send love' },
          ].map(({ action, label }) => (
            <button key={action} type="button" data-action={action} className="omni-chip">
              {label}
            </button>
          ))}
        </div>

        <div ref={chipsRef} className="omni-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {['Who are you?', 'Walk to the left and wave', 'Show me your cool look'].map((q) => (
            <button key={q} type="button" className="omni-chip">
              {q}
            </button>
          ))}
        </div>

        <form ref={formRef} className="omni-row" style={{ display: 'flex', gap: 8 }}>
          <input ref={msgRef} autoComplete="off" placeholder="Type a message" aria-label="Message" className="omni-input" />
          <button ref={micRef} type="button" aria-label="Speak" className="omni-btn omni-mic">
            Mic
          </button>
          <button ref={sendRef} type="submit" className="omni-btn omni-send">
            Send
          </button>
        </form>

        <p className="omni-row" style={{ margin: 0, fontSize: 12, color: '#D8E3D9' }}>
          Omni already knows all about Skedaddle — just ask.
        </p>
      </div>
      </div>
    </section>
  );
}
