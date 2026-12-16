// Shared Three.js engine for the "Omni Creature" 3D panda mascot — builds
// the character from primitive shapes, runs its animation loop, and exposes
// simple controls (emotion, gesture, walk, speak). Used by both the full
// "Meet Omni" homepage section and the smaller popup character.

export type OmniEngine = {
  setEmotion: (e: string) => void;
  gesture: (g: string) => void;
  walkTo: (x: number, z: number, then?: (() => void) | null) => void;
  speak: (text: string) => Promise<void>;
  setListening: (v: boolean) => void;
  setThinking: (v: boolean) => void;
  destroy: () => void;
};

export type OmniEngineOptions = {
  statusEl?: HTMLElement | null;
  speakEndpoint: string;
  clickToWalk?: boolean;
  transparent?: boolean;
  onAudioBlocked?: () => void;
  onAudioPlaying?: () => void;
};

export async function mountOmniScene(stage: HTMLElement, opts: OmniEngineOptions): Promise<OmniEngine> {
  const THREE = await import('three');
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');

  const statusEl = opts.statusEl ?? null;
  const OMNI_SPEAK_ENDPOINT = opts.speakEndpoint;
  const transparent = !!opts.transparent;

  const V3 = THREE.Vector3;
  const lerp = THREE.MathUtils.lerp;
  const clamp = THREE.MathUtils.clamp;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: transparent });
  if (transparent) renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);

  // Skedaddle brand tokens: navy #2C3B2F, cream #F5F0E1, amber #C8784A.
  const scene = new THREE.Scene();
  if (!transparent) {
    scene.background = new THREE.Color(0x24302a);
    scene.fog = new THREE.Fog(0x24302a, 6, 14);
  }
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

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(9, 64),
    new THREE.MeshStandardMaterial({ color: 0x1b2420, roughness: 0.8, transparent, opacity: transparent ? 0 : 1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = !transparent;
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

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const onClick = (ev: MouseEvent) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(floor)[0];
    if (hit) walkTo(hit.point.x, hit.point.z);
  };
  if (opts.clickToWalk !== false) {
    renderer.domElement.addEventListener('click', onClick);
  }

  const clean = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, ' ');

  async function speak(text: string) {
    talking = true;
    talkText = clean(text);
    talkStart = time;
    talkMs = -1;
    if (statusEl) statusEl.textContent = 'Speaking';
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
        let animationResolved = false;
        let cleanedUp = false;
        const resolveAnimation = () => {
          if (animationResolved) return;
          animationResolved = true;
          resolve();
        };
        const cleanup = () => {
          if (cleanedUp) return;
          cleanedUp = true;
          URL.revokeObjectURL(url);
          events.forEach((ev) => window.removeEventListener(ev, retry));
        };

        audio.onended = () => {
          cleanup();
          resolveAnimation();
        };
        audio.onerror = () => {
          cleanup();
          resolveAnimation();
        };

        const tryPlay = () =>
          audio.play().catch(() => {
            opts.onAudioBlocked?.();
          });
        tryPlay();
        // Browsers block autoplay without a user gesture — if blocked, keep
        // retrying on the visitor's next interaction (even after the
        // animation timeout below) instead of giving up on the audio.
        const retry = () => tryPlay();
        const events: (keyof WindowEventMap)[] = ['click', 'touchstart', 'keydown'];
        events.forEach((ev) => window.addEventListener(ev, retry));
        audio.addEventListener(
          'playing',
          () => {
            events.forEach((ev) => window.removeEventListener(ev, retry));
            opts.onAudioPlaying?.();
          },
          { once: true }
        );

        // Only ends the talking *animation* if audio hasn't started yet —
        // playback itself (and its eventual cleanup) is unaffected.
        setTimeout(resolveAnimation, Math.min(20000, 1200 + text.length * 90));
      });
    } catch {
      await new Promise((r) => setTimeout(r, Math.min(12000, 600 + text.length * 68)));
    }
    if (talkText === clean(text)) {
      talking = false;
      talkMs = -1;
      if (statusEl && !listening) {
        statusEl.textContent = 'Your turn';
        setTimeout(() => {
          if (!talking) setEmotion('neutral');
        }, 2500);
      }
    }
  }

  function setListening(v: boolean) {
    listening = v;
    if (v) talking = false;
  }
  function setThinking(v: boolean) {
    thinking = v;
  }

  function destroy() {
    cancelAnimationFrame(raf);
    ro.disconnect();
    if (opts.clickToWalk !== false) renderer.domElement.removeEventListener('click', onClick);
    renderer.dispose();
    if (renderer.domElement.parentNode === stage) stage.removeChild(renderer.domElement);
  }

  return { setEmotion, gesture, walkTo, speak, setListening, setThinking, destroy };
}
