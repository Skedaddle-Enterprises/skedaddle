'use client';

import { useEffect, useRef } from 'react';

// "Omni Creature" — a 3D plush panda mascot built from primitive shapes in
// Three.js (no sprite images). It walks the floor, waves, nods, shows
// emotion, lip-syncs while speaking, and answers questions about Skedaddle.
// The brain is our omniChat Firebase Function (Claude), the voice is our
// omniSpeak Firebase Function (ElevenLabs), and listening uses the browser's
// own SpeechRecognition — no artifact-only APIs.

const OMNI_CHAT_ENDPOINT =
  process.env.NEXT_PUBLIC_OMNI_CHAT_ENDPOINT ||
  process.env.NEXT_PUBLIC_OMNI_ENDPOINT ||
  'https://us-central1-skedaddle-websitelanding.cloudfunctions.net/omniChat';

const OMNI_SPEAK_ENDPOINT =
  process.env.NEXT_PUBLIC_OMNI_SPEAK_ENDPOINT ||
  'https://us-central1-skedaddle-websitelanding.cloudfunctions.net/omniSpeak';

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
      const THREE = await import('three');
      const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
      if (disposed) return;

      const stage = stageRef.current!;
      const statusEl = statusRef.current!;
      const bubble = bubbleRef.current!;
      const you = youRef.current!;
      const msg = msgRef.current!;
      const mic = micRef.current!;
      const send = sendRef.current!;

      const V3 = THREE.Vector3;
      const lerp = THREE.MathUtils.lerp;
      const clamp = THREE.MathUtils.clamp;

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      stage.prepend(renderer.domElement);

      // Skedaddle brand tokens: navy #2C3B2F, cream #F5F0E1, amber #C8784A.
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x24302a);
      scene.fog = new THREE.Fog(0x24302a, 6, 14);
      scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

      const key = new THREE.DirectionalLight(0xfff4e6, 2.0);
      key.position.set(2, 3.5, 3.5);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3, near: 0.5, far: 12 });
      key.shadow.bias = -0.0008;
      key.shadow.radius = 4;
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xd98f5c, 2.4);
      rim.position.set(-3, 2, -3);
      scene.add(rim);

      const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ color: 0x1b2420, roughness: 0.8 }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(0.1, 0.14, 32),
        new THREE.MeshBasicMaterial({ color: 0xc8784a, transparent: true, opacity: 0 })
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = 0.01;
      scene.add(marker);

      function resize() {
        const w = stage.clientWidth;
        const h = stage.clientHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      const ro = new ResizeObserver(resize);
      ro.observe(stage);
      resize();

      // ---------- build the panda from shapes ----------
      const plush = (c: number) =>
        new THREE.MeshPhysicalMaterial({
          color: c,
          roughness: 1,
          sheen: 1,
          sheenRoughness: 0.55,
          sheenColor: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.6),
        });
      const gloss = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.15 });
      const M = {
        white: plush(0xfaf5ec),
        dark: plush(0x352e33),
        cream: plush(0xf2e9d8),
        teal: plush(0x45594a),
        tealD: plush(0x2c3b2f),
        orange: plush(0xc8784a),
        pink: new THREE.MeshStandardMaterial({ color: 0xf59a94, roughness: 0.9, transparent: true, opacity: 0.6 }),
        pad: plush(0xf6b3ad),
        eye: gloss(0x2a1608),
        black: gloss(0x0c0c0e),
        line: new THREE.MeshStandardMaterial({ color: 0x121013, roughness: 0.6 }),
        mouth: new THREE.MeshStandardMaterial({ color: 0x7a2530, roughness: 0.7 }),
        tongue: new THREE.MeshStandardMaterial({ color: 0xf08a8f, roughness: 0.6 }),
        hi: new THREE.MeshBasicMaterial({ color: 0xffffff }),
        heart: new THREE.MeshStandardMaterial({ color: 0xf4605a, roughness: 0.4 }),
      };
      const SPH = new THREE.SphereGeometry(1, 40, 28);
      function add(parent: any, geo: any, mat: any, x: number, y: number, z: number) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        parent.add(m);
        return m;
      }
      function ball(parent: any, mat: any, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
        const m = add(parent, SPH, mat, x, y, z);
        m.scale.set(r * sx, r * sy, r * sz);
        return m;
      }
      function cap(parent: any, mat: any, r: number, len: number, x: number, y: number, z: number) {
        return add(parent, new THREE.CapsuleGeometry(r, len, 8, 20), mat, x, y, z);
      }
      function grp(parent: any, x: number, y: number, z: number) {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        parent.add(g);
        return g;
      }

      const root = new THREE.Group();
      scene.add(root);
      root.position.set(-3, 0, 0);
      const torso = grp(root, 0, 0.42, 0);
      ball(torso, M.white, 0.29, 0, 0, 0, 1, 1.05, 0.92);
      ball(torso, M.cream, 0.3, 0, 0.09, 0, 1.03, 0.84, 0.95);
      const hem = add(torso, new THREE.TorusGeometry(0.262, 0.04, 12, 40), M.cream, 0, -0.115, 0);
      hem.rotation.x = Math.PI / 2;
      hem.scale.set(1, 0.93, 1);
      ball(torso, M.cream, 0.12, 0, -0.04, 0.235, 1.35, 0.6, 0.4);
      for (const s of [-1, 1]) {
        const t = cap(torso, M.orange, 0.011, 0.07, s * 0.15, -0.04, 0.262);
        t.rotation.z = s * 0.45;
      }
      {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 128;
        const g = c.getContext('2d')!;
        const gr = g.createLinearGradient(40, 0, 216, 0);
        gr.addColorStop(0, '#C8784A');
        gr.addColorStop(0.48, '#C8784A');
        gr.addColorStop(0.56, '#45594a');
        gr.addColorStop(1, '#45594a');
        g.strokeStyle = gr;
        g.lineWidth = 20;
        g.lineCap = 'round';
        g.beginPath();
        for (let i = 0; i <= 100; i++) {
          const t = (i / 100) * Math.PI * 2;
          const d = 1 + Math.sin(t) ** 2;
          const x = 128 + (92 * Math.cos(t)) / d;
          const y = 64 + (120 * Math.sin(t) * Math.cos(t)) / d;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.closePath();
        g.stroke();
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const logo = new THREE.Mesh(
          new THREE.PlaneGeometry(0.2, 0.1),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -4 })
        );
        logo.position.set(0, 0.075, 0.29);
        logo.rotation.x = -0.02;
        torso.add(logo);
      }
      const collar = add(torso, new THREE.TorusGeometry(0.2, 0.062, 14, 40), M.teal, 0, 0.285, -0.015);
      collar.rotation.x = Math.PI / 2 - 0.12;
      collar.scale.set(1.12, 1, 1);
      ball(torso, M.teal, 0.17, 0, 0.25, -0.19, 1.25, 0.8, 0.8);
      for (const s of [-1, 1]) {
        cap(torso, M.orange, 0.011, 0.05, s * 0.05, 0.2, 0.272);
        ball(torso, M.orange, 0.017, s * 0.05, 0.165, 0.278);
      }
      ball(torso, M.teal, 0.2, 0, 0.04, -0.3, 1.08, 1.15, 0.7);
      ball(torso, M.orange, 0.12, 0, -0.05, -0.415, 1.1, 0.85, 0.5);
      ball(torso, M.tealD, 0.085, 0, -0.05, -0.46, 1.1, 0.8, 0.45);
      ball(torso, M.orange, 0.06, 0, 0.2, -0.4, 1.6, 0.5, 0.6);
      for (const s of [-1, 1]) {
        const st = add(torso, new THREE.TorusGeometry(0.275, 0.028, 10, 40), M.teal, s * 0.16, 0.07, -0.02);
        st.rotation.y = Math.PI / 2;
        st.scale.set(1, 0.95, 1);
        const bk = add(torso, new THREE.BoxGeometry(0.06, 0.035, 0.02), M.orange, s * 0.16, 0.02, 0.262);
        bk.rotation.x = 0.1;
      }
      function arm(s: number) {
        const g = grp(torso, s * 0.285, 0.2, 0);
        cap(g, M.white, 0.078, 0.13, 0, -0.12, 0);
        ball(g, M.dark, 0.092, 0, -0.275, 0, 1, 1.12, 1);
        ball(g, M.pad, 0.04, 0, -0.3, 0.068, 1, 1, 0.5);
        for (const k of [-1, 0, 1]) ball(g, M.pad, 0.017, k * 0.038, -0.355, 0.058, 1, 1, 0.6);
        return g;
      }
      const armL = arm(1);
      const armR = arm(-1);
      function leg(s: number) {
        const g = grp(torso, s * 0.13, -0.2, 0);
        cap(g, M.white, 0.1, 0.05, 0, -0.07, 0);
        add(g, new THREE.CylinderGeometry(0.105, 0.108, 0.055, 28), M.dark, 0, -0.105, 0);
        ball(g, M.white, 0.115, 0, -0.165, 0.035, 1, 0.52, 1.3);
        return g;
      }
      const legL = leg(1);
      const legR = leg(-1);
      const head = grp(torso, 0, 0.5, 0);
      ball(head, M.white, 0.3, 0, 0, 0, 1.1, 0.95, 1);
      const tuft = add(head, new THREE.TorusGeometry(0.05, 0.03, 12, 24, Math.PI * 1.5), M.white, 0.02, 0.33, 0);
      tuft.rotation.z = 0.6;
      ball(head, M.white, 0.07, 0, 0.28, 0);
      const brows: any[] = [];
      const eyes: any[] = [];
      const arcs: any[] = [];
      for (const s of [-1, 1]) {
        ball(head, M.white, 0.11, s * 0.25, 0.22, -0.03);
        ball(head, M.dark, 0.065, s * 0.245, 0.22, 0.062, 1, 1, 0.55);
        const patch = ball(head, M.dark, 0.1, s * 0.128, 0.015, 0.232, 0.95, 1.25, 0.5);
        patch.rotation.set(-0.05, s * 0.42, s * 0.4);
        const e = grp(head, s * 0.118, 0.03, 0.272);
        ball(e, M.eye, 0.052, 0, 0, 0);
        ball(e, M.hi, 0.015, s * 0.012 + 0.012, 0.022, 0.044);
        ball(e, M.hi, 0.007, -0.016, -0.014, 0.048);
        eyes.push(e);
        const a = add(head, new THREE.TorusGeometry(0.04, 0.009, 8, 20, Math.PI), M.line, s * 0.118, 0.015, 0.305);
        a.rotation.y = s * 0.3;
        a.visible = false;
        arcs.push(a);
        const b = cap(head, M.dark, 0.012, 0.05, s * 0.13, 0.178, 0.262);
        b.rotation.set(0, 0, Math.PI / 2 + s * 0.25);
        brows.push(b);
        ball(head, M.pink, 0.055, s * 0.215, -0.075, 0.215, 1, 0.7, 0.35).rotation.y = s * 0.6;
      }
      ball(head, M.white, 0.1, 0, -0.075, 0.245, 1.3, 0.85, 0.75);
      ball(head, M.black, 0.034, 0, -0.03, 0.325, 1.35, 0.85, 0.8);
      const mouth = grp(head, 0, -0.105, 0.303);
      const mouthIn = ball(mouth, M.mouth, 0.05, 0, 0, 0, 1.1, 1, 0.4);
      const tongue = ball(mouth, M.tongue, 0.03, 0, -0.018, 0.012, 1, 0.6, 0.4);
      const smile = add(mouth, new THREE.TorusGeometry(0.04, 0.007, 8, 20, Math.PI), M.line, 0, 0.028, 0.012);
      smile.rotation.z = Math.PI;
      smile.castShadow = false;
      const shades = grp(head, 0, 0.03, 0.3);
      shades.visible = false;
      for (const s of [-1, 1]) {
        ball(shades, M.black, 0.09, s * 0.118, 0, 0, 1.15, 0.72, 0.3).rotation.y = s * 0.3;
      }
      const bridge = add(shades, new THREE.CylinderGeometry(0.01, 0.01, 0.08, 8), M.black, 0, 0.02, 0.02);
      bridge.rotation.z = Math.PI / 2;
      const hearts: any[] = [];
      {
        const sh = new THREE.Shape();
        sh.moveTo(0, -0.5);
        sh.bezierCurveTo(-0.95, 0.1, -0.5, 0.85, 0, 0.35);
        sh.bezierCurveTo(0.5, 0.85, 0.95, 0.1, 0, -0.5);
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 });
        geo.center();
        for (let i = 0; i < 3; i++) {
          const h = new THREE.Mesh(geo, M.heart);
          h.visible = false;
          root.add(h);
          hearts.push(h);
        }
      }

      // ---------- state ----------
      let emotion = 'neutral';
      let emoAt = 0;
      let yaw = Math.PI / 2;
      let dest: any = null;
      let onArrive: (() => void) | null = null;
      let phase = 0;
      let waveT = 0;
      let nodT = 0;
      let shakeT = 0;
      let talking = false;
      let listening = false;
      let thinking = false;
      let talkStart = 0;
      let talkText = '';
      let talkMs = -1;
      let blinkAt = 2;
      let blinkEnd = 0;
      const camMode: string = 'full';
      let ready = false;
      let time = 0;
      const pose: Record<string, number> = {
        lx: 0,
        lz: 0.3,
        rx: 0,
        rz: 0.3,
        hx: 0,
        hy: 0,
        hz: 0,
        ll: 0,
        lr: 0,
        open: 0.3,
        wide: 1,
        eye: 1,
        brow: 0,
        ty: 0,
        tz: 0,
      };
      const EMOS = ['neutral', 'happy', 'love', 'cool', 'surprised', 'sad'];
      function setEmotion(e: string) {
        emotion = EMOS.includes(e) ? e : 'neutral';
        emoAt = time;
      }
      function gesture(g: string) {
        if (g === 'wave') waveT = 2.2;
        else if (g === 'nod') nodT = 1.2;
        else if (g === 'shake') shakeT = 1.2;
      }
      function walkTo(x: number, z: number, then?: (() => void) | null) {
        dest = new V3(clamp(x, -2.2, 2.2), 0, clamp(z, -2.2, 1.3));
        onArrive = then || null;
        marker.position.x = dest.x;
        marker.position.z = dest.z;
        marker.material.opacity = 0.9;
      }
      const SPOTS: Record<string, [number, number]> = {
        left: [-1.1, 0],
        right: [1.1, 0],
        center: [0, 0],
        closer: [0, 1.1],
        back: [0, -1.4],
      };
      const OPEN: Record<string, number> = {
        a: 0.95,
        e: 0.6,
        i: 0.45,
        o: 0.8,
        u: 0.5,
        y: 0.4,
        w: 0.4,
        p: 0,
        b: 0,
        m: 0,
        f: 0.15,
        v: 0.15,
        ' ': 0.08,
      };
      const WIDE: Record<string, number> = { o: 0.6, u: 0.5, w: 0.5, e: 1.2, i: 1.25 };

      // ---------- frame loop ----------
      const clock = new THREE.Clock();
      const camPos = new V3(-1, 0.9, 5.5);
      const camLook = new V3(-1, 0.6, 0);
      const _cp = new V3();
      const _cl = new V3();
      let raf = 0;
      function frame() {
        const dt = Math.min(clock.getDelta(), 0.05);
        time += dt;
        let walking = false;
        if (ready && dest) {
          const dx = dest.x - root.position.x;
          const dz = dest.z - root.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.05) {
            walking = true;
            const want = Math.atan2(dx, dz);
            let d = want - yaw;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            yaw += clamp(d, -5 * dt, 5 * dt);
            if (Math.abs(d) < 1) {
              const s = Math.min(0.85 * dt, dist);
              root.position.x += Math.sin(yaw) * s;
              root.position.z += Math.cos(yaw) * s;
            }
            phase += dt * 10;
          } else {
            dest = null;
            marker.material.opacity = 0;
            if (onArrive) {
              const f = onArrive;
              onArrive = null;
              f();
            }
          }
        } else if (ready) {
          const want = Math.atan2(camera.position.x - root.position.x, camera.position.z - root.position.z);
          let d = want - yaw;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          yaw += clamp(d, -4 * dt, 4 * dt);
        }
        root.rotation.y = yaw;

        const emo = thinking ? 'thinking' : emotion;
        const t: Record<string, number> = {
          lx: 0,
          lz: 0.3,
          rx: 0,
          rz: 0.3,
          hx: 0,
          hy: 0,
          hz: 0,
          ll: 0,
          lr: 0,
          open: 0.3,
          wide: 1,
          eye: 1,
          brow: 0,
          ty: 0,
          tz: 0,
        };
        const sw = Math.sin(phase);
        t.ty = Math.sin(time * 1.8) * 0.006;
        if (walking) {
          t.ll = sw * 0.75;
          t.lr = -sw * 0.75;
          t.lx = -sw * 0.6;
          t.rx = sw * 0.6;
          t.ty = Math.abs(sw) * 0.03;
          t.tz = sw * 0.08;
          t.hz = -sw * 0.04;
        } else {
          if (emo === 'happy' && time - emoAt < 1.6) {
            t.lz = 2.3;
            t.rz = 2.3;
            t.ty += Math.abs(Math.sin(time * 9)) * 0.03;
          }
          if (emo === 'love') {
            t.lx = -1.15;
            t.rx = -1.15;
            t.lz = -0.45;
            t.rz = -0.45;
            t.hz = 0.1;
          }
          if (emo === 'thinking') {
            t.lx = -2.05;
            t.lz = -0.5;
            t.hz = -0.14;
            t.hx = -0.06;
            t.hy = -0.1;
          }
          if (emo === 'sad') {
            t.hx = 0.22;
            t.lz = 0.12;
            t.rz = 0.12;
          }
          if (emo === 'cool') {
            t.hz = 0.08;
            t.rx = -0.5;
            t.rz = 0.9;
          }
          if (emo === 'surprised') {
            t.lz = 0.9;
            t.rz = 0.9;
            t.hx = -0.08;
          }
          if (talking && emo !== 'love' && emo !== 'thinking') {
            t.lx = -0.7 + 0.25 * Math.sin(time * 2.3);
            t.lz = 0.35 + 0.2 * Math.sin(time * 1.7);
            t.rx = -0.6 + 0.25 * Math.sin(time * 1.9 + 1);
            t.rz = 0.35 + 0.2 * Math.sin(time * 2.6);
            t.hz += 0.05 * Math.sin(time * 2.9);
            t.hx += 0.04 * Math.sin(time * 5);
          }
          if (listening) {
            t.hz = 0.16;
            t.hx = -0.04;
          }
        }
        if (waveT > 0) {
          waveT -= dt;
          t.lz = 2.45 + 0.35 * Math.sin(time * 11);
          t.lx = -0.15;
        }
        if (nodT > 0) {
          nodT -= dt;
          t.hx += 0.28 * Math.sin((1.2 - nodT) * 13);
        }
        if (shakeT > 0) {
          shakeT -= dt;
          t.hy += 0.4 * Math.sin((1.2 - shakeT) * 13);
        }
        const closed = emo === 'happy' || emo === 'love';
        t.open = ({ neutral: 0.3, happy: 0.75, love: 0.12, cool: 0.1, surprised: 0.8, sad: 0.04, thinking: 0.05 } as Record<string, number>)[emo];
        t.wide = emo === 'surprised' ? 0.6 : emo === 'thinking' ? 0.6 : 1;
        t.brow = emo === 'surprised' ? 0.03 : emo === 'sad' ? -0.01 : 0;
        if (emo === 'surprised') t.eye = 1.25;
        if (talking && talkText) {
          const s = talkMs >= 0 ? talkMs / 1000 : time - talkStart;
          const ch = talkText[Math.floor(s * 14.5) % talkText.length];
          t.open = OPEN[ch] ?? 0.3;
          t.wide = WIDE[ch] ?? 1;
        }
        if (time > blinkAt) {
          blinkEnd = time + 0.13;
          blinkAt = time + 2 + Math.random() * 3.5;
        }
        const blink = time < blinkEnd;

        const k = Math.min(1, 10 * dt);
        const km = Math.min(1, 22 * dt);
        for (const n in t) pose[n] = lerp(pose[n], t[n], n === 'open' || n === 'wide' ? km : k);
        armL.rotation.set(pose.lx, 0, pose.lz);
        armR.rotation.set(pose.rx, 0, -pose.rz);
        legL.rotation.x = pose.ll;
        legR.rotation.x = pose.lr;
        torso.position.y = 0.42 + pose.ty;
        torso.rotation.z = pose.tz;
        torso.scale.setScalar(1 + Math.sin(time * 1.8) * 0.008);
        head.rotation.set(pose.hx, pose.hy, pose.hz);
        mouthIn.scale.set(0.05 * 1.1 * pose.wide, 0.05 * Math.max(0.04, pose.open), 0.05 * 0.4);
        tongue.visible = pose.open > 0.25;
        tongue.position.y = -0.018 * pose.open * 1.6;
        smile.visible = pose.open < 0.2;
        mouthIn.visible = pose.open >= 0.06;
        for (let i = 0; i < 2; i++) {
          eyes[i].visible = !closed && emo !== 'cool';
          arcs[i].visible = closed;
          eyes[i].scale.set(pose.eye, blink ? 0.1 : pose.eye, 1);
          brows[i].position.y = 0.178 + pose.brow;
          brows[i].rotation.z = Math.PI / 2 + (i ? 1 : -1) * (emo === 'sad' ? -0.35 : 0.25);
        }
        shades.visible = emo === 'cool';
        hearts.forEach((h, i) => {
          h.visible = emo === 'love';
          if (!h.visible) return;
          const u = (time * 0.45 + i / 3) % 1;
          const sc = 0.07 * Math.sin(u * Math.PI);
          h.position.set((i - 1) * 0.3 + Math.sin(time * 2 + i) * 0.03, 0.95 + u * 0.3, 0.2);
          h.scale.setScalar(Math.max(0.001, sc * 1.6));
          h.rotation.y = Math.sin(time * 1.5 + i) * 0.5;
        });

        const p = root.position;
        const close = !walking && (talking || listening || thinking || camMode === 'close');
        const narrow = camera.aspect < 0.8;
        if (close) {
          _cp.set(p.x * 0.9, 0.85, p.z + (narrow ? 4.3 : 3.3));
          _cl.set(p.x, 0.68, p.z);
        } else {
          _cp.set(p.x * 0.35, 0.95, narrow ? 7.5 : 5.6);
          _cl.set(p.x * 0.6, 0.55, p.z * 0.5);
        }
        const kf = Math.min(1, 2.2 * dt);
        camPos.lerp(_cp, kf);
        camLook.lerp(_cl, kf);
        camera.position.copy(camPos);
        camera.lookAt(camLook);
        if (marker.material.opacity > 0) marker.rotation.z += dt * 2;
        if (talkMs >= 0) talkMs += dt * 1000;
        renderer.render(scene, camera);
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
      ready = true;
      statusEl.textContent = 'Say hello';
      walkTo(0, 0, () => {
        gesture('wave');
        bubble.textContent = "Hi! I'm the Omni Creature. Ask me anything, or tap the floor and I'll walk over.";
      });

      const ray = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const onClick = (ev: MouseEvent) => {
        const r = renderer.domElement.getBoundingClientRect();
        ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObject(floor)[0];
        if (hit) walkTo(hit.point.x, hit.point.z);
      };
      renderer.domElement.addEventListener('click', onClick);

      // ---------- brain, voice, ears ----------
      let busy = false;
      let heard = '';
      const history: { role: string; content: string }[] = [];
      const clean = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, ' ');

      async function speak(text: string) {
        talking = true;
        talkText = clean(text);
        talkStart = time;
        talkMs = -1;
        statusEl.textContent = 'Speaking';
        try {
          const res = await fetch(OMNI_SPEAK_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
          });
          if (!res.ok) throw new Error('tts failed');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audio.ontimeupdate = () => {
            talkMs = audio.currentTime * 1000;
          };
          await new Promise<void>((resolve) => {
            audio.onended = () => {
              URL.revokeObjectURL(url);
              resolve();
            };
            audio.onerror = () => resolve();
            audio.play().catch(() => resolve());
          });
        } catch {
          await new Promise((r) => setTimeout(r, Math.min(12000, 600 + text.length * 68)));
        }
        if (talkText === clean(text)) {
          talking = false;
          talkMs = -1;
          if (!busy && !listening) {
            statusEl.textContent = 'Your turn';
            setTimeout(() => {
              if (!talking && !busy) setEmotion('neutral');
            }, 2500);
          }
        }
      }

      async function ask(text: string) {
        if (busy) return;
        busy = true;
        send.disabled = true;
        talking = false;
        msg.value = '';
        you.textContent = 'You: ' + text;
        history.push({ role: 'user', content: text });
        thinking = true;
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
        thinking = false;
        busy = false;
        send.disabled = false;
        bubble.textContent = reply.text;
        const go = () => {
          setEmotion(reply.emotion);
          gesture(reply.gesture);
          speak(reply.text);
        };
        if (SPOTS[reply.move]) walkTo(SPOTS[reply.move][0], SPOTS[reply.move][1], go);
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
        setEmotion(r.emotion);
        gesture(r.gesture);
        bubble.textContent = r.line;
        speak(r.line);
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
          mic.classList.remove('live');
          mic.textContent = 'Mic';
          statusEl.textContent = 'Say hello';
        };
        recognition.onend = () => {
          listening = false;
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
          mic.classList.add('live');
          mic.textContent = 'Stop';
          statusEl.textContent = 'Listening';
          talking = false;
        } catch {
          // already started; ignore
        }
      };
      mic.addEventListener('click', onMicClick);

      (window as any).omniAgent = { walkTo, gesture, setEmotion, speak, ask };

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        renderer.domElement.removeEventListener('click', onClick);
        mic.removeEventListener('click', onMicClick);
        formRef.current?.removeEventListener('submit', onSubmit);
        chipsRef.current?.removeEventListener('click', onChipsClick);
        actionsRef.current?.removeEventListener('click', onActionsClick);
        recognition?.stop();
        renderer.dispose();
        stage.removeChild(renderer.domElement);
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
