/* Genesis landing: one continuous 3D studio. The page scroll flies the camera through it.
   Everything is drawn in code (three.js, self-hosted). The hero photo now lives in the HTML stage, so the 3D set is pure ambience. */
import * as THREE from '../vendor/three/three.module.min.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [].slice.call(r.querySelectorAll(s));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer:coarse)').matches;
const root = document.documentElement;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const mul = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* id = file in assets/landing/<id>.webp ; 4th value colours the platform rim */
const ROOMS = [
  ['spot-wall', 'Spotlight wall', 'Brick, shadow and one warm lamp. All eyes on you.', 0xF0B65A],
  ['gallery-chair', 'Gallery', 'Soft shapes, one statement seat. Quiet and expensive.', 0xE08A78],
  ['midnight', 'Midnight', 'Deep blue plaster and a single key light.', 0x5C8CFF],
  ['home-desk', 'Home studio', 'A warm desk lamp and a calm corner of home.', 0xF2A15A],
  ['sunset', 'Sunset', 'A wall of fire fading into dusk blue.', 0xFF6A3D],
  ['soundstage', 'Soundstage', 'Amber and ice lights over a clean backdrop.', 0x7FC4FF],
];
const N = ROOMS.length, STEP = TAU / N;

function boot() {
  const canvas = $('#gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' }); } catch (e) { root.classList.add('nogl'); return; }
  if (!renderer.getContext()) { root.classList.add('nogl'); return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = !coarse && !reduce;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x0F1114, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0F1114);
  scene.fog = new THREE.Fog(0x0F1114, 10, 58);
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 220);

  /* ---------- helpers ---------- */
  const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const glowTex = canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const halo = (color, size, op = .8, p) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: op })); s.scale.setScalar(size); if (p) p.add(s); return s; };
  const mc = {};
  const M = (color, r = .6, m = .1) => { const k = color + '|' + r + '|' + m; return mc[k] || (mc[k] = new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m })); };
  const E = (color, k = 1.5) => { const m = new THREE.MeshBasicMaterial({ color }); m.color.multiplyScalar(k); return m; };
  const mesh = (geo, mat, x = 0, y = 0, z = 0, p) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (p) p.add(m); return m; };
  const bx = (p, w, h, d, mat, x, y, z, ry = 0, rz = 0, rx = 0) => { const m = mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, p); m.rotation.set(rx, ry, rz); return m; };
  const cyl = (p, rt, rb, h, mat, x, y, z, seg = 28) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, p);
  const sph = (p, r, mat, x, y, z) => mesh(new THREE.SphereGeometry(r, 20, 14), mat, x, y, z, p);
  const tor = (p, R, r, mat, x, y, z, rx = 0) => { const m = mesh(new THREE.TorusGeometry(R, r, 16, 64), mat, x, y, z, p); m.rotation.x = rx; return m; };
  const rgeo = (w, h, d, r = .05) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, { depth: d - .02, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -(d - .02) / 2); return g;
  };
  const chrome = M(0xdfe3e8, .14, 1), champ = M(0xD6AD70, .28, .9), char = M(0x1a1d22, .5, .35), black = M(0x0b0c0e, .45, .3);

  /* ---------- environment (soft boxes the metals reflect) ---------- */
  (() => {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x07080a);
    const add = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    add(14, 7, -9, 8, 7, 0xffdfb0, 6); add(9, 9, 11, 3, -4, 0x9fe6ff, 2.4); add(24, 2, 0, 13, 0, 0xffffff, 2.2);
    add(12, 4, 0, -2, -13, 0xD6AD70, 1.8); add(8, 6, -12, 2, -6, 0xffffff, 1.2);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, .035).texture; pm.dispose();
  })();
  scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x20150c, .35));
  const key = new THREE.SpotLight(0xffe2bd, coarse ? 300 : 650, 60, .62, .7, 2); key.position.set(-5, 9, 6); key.target.position.set(2, 1.5, -2);
  key.castShadow = !coarse; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; key.shadow.camera.near = 3; key.shadow.camera.far = 40; scene.add(key, key.target);
  const rim = new THREE.PointLight(0x9fe6ff, coarse ? 24 : 60, 22, 2); rim.position.set(6, 3, -4); scene.add(rim);

  /* ---------- world floor + gates + dust ---------- */
  const gridTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(214,173,112,.55)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); });
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping; gridTex.repeat.set(24, 150);
  const floor = mesh(new THREE.PlaneGeometry(48, 300), new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: .32, metalness: .75 }), 0, 0, -120, scene); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  const grid = mesh(new THREE.PlaneGeometry(48, 300), new THREE.MeshBasicMaterial({ map: gridTex, transparent: true, opacity: .09, blending: THREE.AdditiveBlending, depthWrite: false }), 0, .004, -120, scene); grid.rotation.x = -Math.PI / 2;
  const gates = [];
  for (let z = -12; z > -112; z -= 6.5) {
    if ([0, -34, -62, -88, -114].some((s) => Math.abs(z - s) < 6)) continue;
    const g = new THREE.Group(); g.position.set(0, 3.6, z);
    { const gm = tor(g, 6.4, .025, E(0xD6AD70, .5), 0, 0, 0).material; gm.transparent = true; gm.opacity = .35; }
    tor(g, 6.4, .12, E(0xD6AD70, .35), 0, 0, 0).material.transparent = true; g.children[1].material.opacity = .06;
    scene.add(g); gates.push(g);
  }
  const N = coarse ? 180 : 560, pp = new Float32Array(N * 3), dr = mul(7);
  for (let i = 0; i < N; i++) { pp[i * 3] = (dr() - .5) * 30; pp[i * 3 + 1] = dr() * 10; pp[i * 3 + 2] = 10 - dr() * 135; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const dust = new THREE.Points(pg, new THREE.PointsMaterial({ map: glowTex, size: .12, color: 0xffe9c8, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true })); scene.add(dust);

  /* ---------- 1. HERO SET ---------- */
  const hero = new THREE.Group(); scene.add(hero);
  const wallTex = canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#15171b'); gr.addColorStop(1, '#241c15'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = (x / 16) % 2 ? 'rgba(0,0,0,.28)' : 'rgba(214,173,112,.05)'; g.fillRect(x, 0, 8, h); }
    const r = g.createRadialGradient(w * .62, h * .55, 0, w * .62, h * .55, w * .5); r.addColorStop(0, 'rgba(214,173,112,.28)'); r.addColorStop(1, 'rgba(214,173,112,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  const wall = mesh(new THREE.CylinderGeometry(12, 12, 11, 80, 1, true, Math.PI - 1.0, 2.0), new THREE.MeshStandardMaterial({ map: wallTex, roughness: .85, metalness: .1, side: THREE.BackSide }), 0, 5.5, 5, hero); wall.receiveShadow = true;
  for (let i = -3; i <= 3; i++) { const a = Math.PI + i * .24; const s = bx(hero, .06, 7.5, .05, E(0xF4F0E8, .22), 12 * Math.sin(a), 4.2, 5 + 12 * Math.cos(a) + .05); s.rotation.y = a; }

  const screen = new THREE.Group(); screen.position.set(4.2, 2.95, -3.6); screen.rotation.y = -.2; hero.add(screen);
  const frame = mesh(rgeo(3.6, 4.7, .22, .16), M(0x23262c, .3, .85), 0, 0, 0, screen); frame.castShadow = true;
  const heroTex = new THREE.Texture(); /* the person lives in the HTML hero stage now; this monitor stays hidden */ heroTex.colorSpace = THREE.SRGBColorSpace; heroTex.anisotropy = 4;
  const disp = mesh(new THREE.PlaneGeometry(3.3, 4.38), new THREE.MeshBasicMaterial({ map: heroTex, toneMapped: false }), 0, 0, .125, screen);
  const photoRim = new THREE.PointLight(0xD6AD70, coarse ? 8 : 20, 7, 2); photoRim.position.set(2.7, 2.9, -2.4); hero.add(photoRim);
  const heroReflection = mesh(new THREE.PlaneGeometry(3.3, 1.35), new THREE.MeshBasicMaterial({ map: heroTex, transparent: true, opacity: .12, depthWrite: false, toneMapped: false }), 4.2, .025, -2.9, hero);
  heroReflection.rotation.x = -Math.PI / 2; heroReflection.rotation.z = -.2;
  const sheen = mesh(new THREE.PlaneGeometry(3.3, 4.38), new THREE.MeshBasicMaterial({ map: canvasTex(64, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(0, 'rgba(255,255,255,.22)'); l.addColorStop(.35, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0, .13, screen);
  halo(0xD6AD70, 9, .35, screen).position.z = -.4;
  const tally = sph(screen, .05, E(0xD6AD70, 2), 1.55, 2.12, .14);
  screen.visible = false; heroReflection.visible = false;

  function cineCam() {
    const g = new THREE.Group();
    const body = bx(g, .95, .75, 1.45, char, 0, 0, 0); body.castShadow = true;
    bx(g, .96, .08, 1.0, champ, 0, .42, -.1);
    const lens = cyl(g, .3, .3, .8, chrome, 0, 0, -1.1); lens.rotation.x = Math.PI / 2; lens.castShadow = true;
    const ring = cyl(g, .33, .33, .14, black, 0, 0, -.85); ring.rotation.x = Math.PI / 2;
    const glass = mesh(new THREE.CircleGeometry(.25, 40), new THREE.MeshPhysicalMaterial({ color: 0x0a1722, roughness: .05, metalness: .2, clearcoat: 1 }), 0, 0, -1.505, g); glass.rotation.y = Math.PI;
    tor(g, .27, .02, champ, 0, 0, -1.5);
    bx(g, .8, .72, .26, black, 0, 0, -1.62);
    bx(g, .5, .4, .5, char, -.72, .12, -.1);
    bx(g, .04, .4, .9, chrome, 0, .56, -.1);
    sph(g, .045, E(0xD6AD70, 2.2), .36, .3, -.65);
    return g;
  }
  const rig = new THREE.Group(); rig.position.set(3.0, 0, 0.2); rig.scale.setScalar(.8); hero.add(rig);
  const cam = cineCam(); cam.position.set(0, 2.15, 0); cam.rotation.y = .5; rig.add(cam);
  cyl(rig, .16, .16, .3, chrome, 0, 1.7, 0);
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .4, leg = cyl(rig, .035, .045, 2.05, M(0x2a2d33, .3, .8), Math.sin(a) * .52, .98, Math.cos(a) * .52, 10); leg.rotation.set(Math.cos(a) * .27, 0, -Math.sin(a) * .27); leg.castShadow = true; }

  const ringL = new THREE.Group(); ringL.position.set(6.2, 0, -1.2); hero.add(ringL);
  cyl(ringL, .04, .04, 2.9, chrome, 0, 1.45, 0, 12);
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3, l = cyl(ringL, .025, .03, 1.1, chrome, Math.sin(a) * .42, .5, Math.cos(a) * .42, 8); l.rotation.set(Math.cos(a) * .6, 0, -Math.sin(a) * .6); }
  const lite = new THREE.Group(); lite.position.set(0, 3.05, 0); lite.rotation.y = -.6; ringL.add(lite);
  tor(lite, .95, .09, E(0xfff0d8, 2.6), 0, 0, 0); tor(lite, 1.05, .035, chrome, 0, 0, -.06);
  halo(0xffe2bd, 5.2, .55, lite).position.z = .3;
  const rlight = new THREE.PointLight(0xffe2bd, 28, 12, 2); rlight.position.set(0, 3.05, .8); ringL.add(rlight);

  const mic = new THREE.Group(); mic.position.set(.9, 0, .2); hero.add(mic);
  cyl(mic, .07, .09, 3.4, chrome, 5.6, 1.7, 0, 16); cyl(mic, .5, .6, .08, black, 5.6, .04, 0, 28);
  const boom = cyl(mic, .028, .028, 4.1, chrome, 3.6, 3.45, 0, 10); boom.rotation.z = Math.PI / 2 + .12;
  tor(mic, .1, .015, champ, 1.62, 3.2, 0, Math.PI / 2);
  const cap = mesh(new THREE.CapsuleGeometry(.14, .5, 8, 20), M(0x15171a, .35, .7), 1.62, 3.12, 0, mic); cap.rotation.z = .35;
  const grille = mesh(new THREE.CapsuleGeometry(.155, .3, 6, 18), M(0xD6AD70, .3, .9), 1.62, 3.15, 0, mic); grille.rotation.z = .35; grille.material = new THREE.MeshStandardMaterial({ color: 0xD6AD70, metalness: .9, roughness: .35, wireframe: true });
  const beamTex = canvasTex(8, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(255,255,255,.9)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); });
  [[-1.6, 10, 1.2, -.12], [2.4, 10, -1.5, .1]].forEach(([x, y, z, rz]) => { const b = mesh(new THREE.CylinderGeometry(.15, 2.4, 10, 36, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, color: 0xffe2bd, transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), x, 5.2, z, hero); b.rotation.z = rz; });
  const orbs = [];
  /* host desk: turns the loose props into one believable set (replaces the three floating spheres) */
  const desk = new THREE.Group(); desk.position.set(1.1, 0, 2.3); hero.add(desk);
  const deskTop = bx(desk, 5.2, .12, 1.6, M(0x5a4230, .38, .2), 0, 1.0, 0); deskTop.castShadow = true; deskTop.receiveShadow = true;
  bx(desk, 5.24, .035, 1.64, champ, 0, .93, 0);
  bx(desk, 5.0, .92, .08, M(0x3b3028, .45, .3), 0, .46, .7);
  bx(desk, 4.6, .05, .02, E(0xD6AD70, 1.6), 0, .8, .75);
  [-2.4, 2.4].forEach((x) => bx(desk, .1, .92, 1.3, M(0x3b3028, .45, .3), x, .46, -.05));
  const note = bx(desk, .9, .03, .62, M(0x15171a, .3, .6), -1.5, 1.07, .1, .35);
  bx(desk, .5, .02, .3, E(0xD6AD70, .55), -1.5, 1.09, .1, .35);
  hero.children.forEach((c) => c.traverse((o) => { if (o.isMesh && o !== wall && o !== disp && o !== sheen) o.castShadow = o.castShadow || false; }));

  /* ---------- 2. PHOTO ROOM GALLERY ---------- */
  const rooms = new THREE.Group(); rooms.position.set(0, 0, -34); scene.add(rooms);
  const platform = cyl(rooms, 7.05, 7.2, .3, M(0x191c20, .24, .86), 0, .15, 0, 96);
  const platRim = tor(platform, 7.04, .035, E(0xD6AD70, 1.05), 0, .16, 0, Math.PI / 2);
  const floorHalo = halo(0xD6AD70, 16, .16, rooms); floorHalo.position.set(0, .55, 0);
  const ring = new THREE.Group(); rooms.add(ring);
  const glareTex = canvasTex(256, 256, (g, w, h) => {
    const r = g.createRadialGradient(128, 128, 8, 128, 128, 124);
    r.addColorStop(0, 'rgba(255,255,255,.52)'); r.addColorStop(.26, 'rgba(255,255,255,.18)');
    r.addColorStop(.7, 'rgba(255,255,255,.025)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  const loader = new THREE.TextureLoader();
  const accent = new THREE.Color(ROOMS[0][3]), accentTgt = new THREE.Color(ROOMS[0][3]), accTmp = new THREE.Color();
  /* cover-crops any photo shape into the panel, tiny pointer shift for life, coloured glow until the file has loaded */
  const roomVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const roomFrag = [
    'uniform sampler2D map; uniform vec2 uShift; uniform vec2 uCover; uniform float uLoaded; uniform vec3 uTint; varying vec2 vUv;',
    'void main(){',
    '  vec2 uv = (vUv - .5) * uCover * .94 + .5 + uShift;',
    '  vec3 c = texture2D(map, clamp(uv, .002, .998)).rgb;',
    '  vec3 fb = mix(uTint * .12, uTint * .55, vUv.y);',
    '  gl_FragColor = vec4(mix(fb, c, uLoaded), 1.0);',
    '#include <colorspace_fragment>',
    '}'].join('\n');
  const PANEL = 3.3 / 2.17;
  const rItems = ROOMS.map(([id, , , col], i) => {
    const pivot = new THREE.Group(), g = new THREE.Group(); pivot.add(g);
    const photoMat = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, uShift: { value: new THREE.Vector2() }, uCover: { value: new THREE.Vector2(1, 1) }, uLoaded: { value: 0 }, uTint: { value: new THREE.Color(col) } }, vertexShader: roomVert, fragmentShader: roomFrag, side: THREE.DoubleSide });
    const tex = loader.load('assets/landing/' + id + '.webp', (t) => { const r = (t.image.width / t.image.height) / PANEL; photoMat.uniforms.uCover.value.set(r > 1 ? 1 / r : 1, r < 1 ? r : 1); photoMat.uniforms.uLoaded.value = 1; }, undefined, () => { g.userData.textureFailed = true; });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), coarse ? 2 : 4);
    photoMat.uniforms.map.value = tex;
    const outer = mesh(
      new THREE.CylinderGeometry(3.52, 3.52, 2.28, 52, 1, true, -.48, .96),
      new THREE.MeshStandardMaterial({ color: 0x25292e, metalness: .72, roughness: .3, side: THREE.BackSide }),
      0, 1.3, 0, g
    );
    const photo = mesh(
      new THREE.CylinderGeometry(3.43, 3.43, 2.17, 52, 1, true, -.48, .96),
      photoMat,
      0, 1.3, .015, g
    );
    /* edge lines follow the panel's arc only (they were full circles before) */
    const arcLine = (r, mat, y) => { const m = mesh(new THREE.TorusGeometry(3.48, r, 8, 40, .96), mat, 0, y, 0, g); m.rotation.set(Math.PI / 2, 0, Math.PI / 2 - .48); return m; };
    const topLine = arcLine(.018, E(0xD6AD70, .9), 2.44);
    arcLine(.012, E(0xF4F0E8, .65), .16);
    const glare = mesh(
      new THREE.CylinderGeometry(3.455, 3.455, 2.17, 52, 1, true, -.48, .96),
      new THREE.MeshBasicMaterial({ map: glareTex, color: 0xffedcf, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      0, 1.3, .025, g
    );
    const reflection = mesh(
      new THREE.PlaneGeometry(3.2, 1.28),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .105, depthWrite: false, side: THREE.DoubleSide }),
      0, .025, .94, g
    );
    reflection.rotation.x = -Math.PI / 2;
    const hit = mesh(new THREE.BoxGeometry(3.45, 2.3, .42), new THREE.MeshBasicMaterial({ visible: false }), 0, 1.3, .08, g);
    hit.userData.room = i;
    const a = i * STEP;
    pivot.position.set(Math.sin(a) * 4.55, .32, Math.cos(a) * 4.55);
    ring.add(pivot);
    return { pivot, g, hit, photo, photoMat, topLine, glare, reflection, a, lift: 0, s: 1 };
  });
  /* the presenter steps into whichever room is at the front, fading out while the ring turns */
  const amaraTex = loader.load('assets/landing/cutout-amara.webp'); amaraTex.colorSpace = THREE.SRGBColorSpace;
  const amaraMat = new THREE.MeshBasicMaterial({ map: amaraTex, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false, fog: false });
  const AH = 2.35, amara = mesh(new THREE.PlaneGeometry(AH * 537 / 1096, AH), amaraMat, 0, .62 + AH / 2, 9.35, rooms); amara.renderOrder = 5;
  const amaraShadow = halo(0x000000, 1.6, 0, rooms); amaraShadow.material.blending = THREE.NormalBlending; amaraShadow.position.set(0, .7, 9.3); amaraShadow.scale.set(1.7, .35, 1);
  const amaraGlow = halo(0xD6AD70, 3.2, 0, rooms); amaraGlow.position.set(0, 2.3, 9.2);
    /* ---------- 3. IRIS ---------- */
  const iris = new THREE.Group(); iris.position.set(0, 3.2, -62); scene.add(iris);
  const RP = 2.7, BL = 3.5;
  const blades = [];
  const shape = new THREE.Shape(); shape.moveTo(-.25, 0); shape.lineTo(BL, 0); shape.quadraticCurveTo(BL + .2, -.9, BL * .8, -1.7); shape.lineTo(-.25, -1.2); shape.closePath();
  const bgeo = new THREE.ExtrudeGeometry(shape, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .012, bevelSegments: 2 });
  for (let i = 0; i < 9; i++) { const ph = i * TAU / 9, b = new THREE.Group(); b.position.set(Math.cos(ph) * RP, Math.sin(ph) * RP, i * .018); const m = new THREE.Mesh(bgeo, new THREE.MeshStandardMaterial({ color: 0xd9dde3, metalness: 1, roughness: .2 + (i % 3) * .05 })); b.add(m); sph(b, .08, champ, 0, 0, .06); iris.add(b); blades.push({ b, ph }); }
  const lensTex = canvasTex(256, 256, (g, w, h) => { const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, '#ffe9c4'); r.addColorStop(.35, '#d6a766'); r.addColorStop(.75, '#4a3320'); r.addColorStop(1, '#14100c'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const back = mesh(new THREE.CircleGeometry(2.7, 64), new THREE.MeshBasicMaterial({ map: lensTex, toneMapped: false }), 0, 0, -.3, iris); halo(0xffe2bd, 11, .55, iris).position.z = -.4;
  tor(iris, 3.75, .16, chrome, 0, 0, .12); tor(iris, 3.45, .03, E(0xD6AD70, 1.6), 0, 0, .3); tor(iris, 4.1, .04, champ, 0, 0, .05);
  for (let i = 0; i < 24; i++) { const a = i * TAU / 24, t = bx(iris, .06, .26, .06, i % 6 ? M(0x2a2d33, .4, .8) : champ, Math.cos(a) * 3.75, Math.sin(a) * 3.75, .28); t.rotation.z = a; }

  /* ---------- 4. FEATURE OBJECTS ---------- */
  const feat = new THREE.Group(); feat.position.set(3.6, 2.2, -88); scene.add(feat); /* props hidden: the 3D is atmosphere, the page shows the product */
  const wave = []; for (let i = 0; i < 11; i++) { const b = bx(feat, .2, 1, .2, i % 3 ? champ : chrome, -1.6 + i * .32, 1.0, 0); wave.push(b); }
  const l3 = new THREE.Group(); l3.position.set(-.4, -.4, .5); feat.add(l3); mesh(rgeo(3.2, .62, .1, .12), M(0x23262c, .3, .8), 0, 0, 0, l3); mesh(rgeo(.9, .62, .12, .1), champ, -1.15, 0, .02, l3); bx(l3, 1.5, .09, .02, M(0xF4F0E8, .5, 0), .35, .08, .07); bx(l3, 1.0, .06, .02, M(0xB9B3A9, .5, 0), .1, -.1, .07);
  const btn = new THREE.Group(); btn.position.set(-2.1, -1.6, .4); feat.add(btn); cyl(btn, .6, .66, .2, M(0x23262c, .3, .8), 0, 0, 0, 40); const cap2 = cyl(btn, .5, .5, .12, champ, 0, .14, 0, 40);
  [[1.4, -1.5, .3, -.3], [2.1, -1.2, -.2, .4]].forEach(([x, y, z, ry]) => { const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = ry; feat.add(p); mesh(rgeo(.8, 1.6, .08, .12), M(0x1c1f24, .3, .8), 0, 0, 0, p); mesh(new THREE.PlaneGeometry(.7, 1.48), new THREE.MeshBasicMaterial({ map: heroTex, toneMapped: false }), 0, 0, .05, p); });
  halo(0xD6AD70, 9, .25, feat).position.set(0, 0, -1); feat.children.forEach((c) => { if (!c.isSprite) c.visible = false; });

  /* ---------- 5. COIN ---------- */
  const coin = new THREE.Group(); coin.position.set(0, 2.5, -114); scene.add(coin);
  const logoTex = new THREE.TextureLoader().load('assets/genesis-logo-atelier.png'); logoTex.colorSpace = THREE.SRGBColorSpace; logoTex.anisotropy = 8;
  const cbody = cyl(coin, 2, 2, .38, M(0x191C20, .3, .85), 0, 0, 0, 96); cbody.rotation.x = Math.PI / 2;
  const lmat = new THREE.MeshBasicMaterial({ map: logoTex, transparent: true });
  mesh(new THREE.PlaneGeometry(2.3, 2.46), lmat, 0, 0, .2, coin); const lb = mesh(new THREE.PlaneGeometry(2.3, 2.46), lmat, 0, 0, -.2, coin); lb.rotation.y = Math.PI;
  tor(coin, 2, .1, champ, 0, 0, 0); halo(0xD6AD70, 12, .4, coin); coin.children.forEach((c) => { if (!c.isSprite) c.visible = false; });
  const orbit = new THREE.Group(); coin.add(orbit); orbit.visible = false; for (let i = 0; i < 28; i++) { const a = i * TAU / 28, s = sph(orbit, .05 + (i % 4) * .015, i % 3 ? chrome : champ, Math.cos(a) * 3.3, Math.sin(a) * .5, Math.sin(a) * 3.3); }

  /* ---------- camera path driven by scroll ---------- */
  const secs = ['#hero', '#rooms', '#tools', '#how', '#close'].map((s) => $(s));
  let T = [0], K = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function layout() {
    const w = innerWidth, h = innerHeight, asp = w / h, port = asp < .85;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.25 : 1.8));
    renderer.setSize(w, h, false); camera.aspect = asp; camera.updateProjectionMatrix();
    const max = Math.max(1, document.documentElement.scrollHeight - h);
    T = secs.map((s) => clamp(s.offsetTop + (s.offsetHeight - h) / 2, 0, max)); T[0] = 0; T[T.length - 1] = max;
    const z = port ? 1.55 : 1;
    K = [
      { p: V(port ? 2.6 : .5, 1.9, 8.8 * z + (port ? 2 : 0)), l: V(port ? 3.0 : 1.2, 1.9, 0), fov: port ? 52 : 40, oy: port ? .2 : 0, ox: port ? 0 : -.12 },
      { p: port ? V(0, 4.6, -34 + 12.5 * 1.5) : V(0, 3.7, -34 + 11), l: port ? V(0, 1.1, -34 + 1.2) : V(0, 1.6, -34 + 1.2), fov: port ? 52 : 40, oy: port ? .05 : 0, ox: 0 },
      { p: V(0, 3.3, -62 + 10.5 * (port ? 1.4 : 1)), l: V(0, 3.1, -62), fov: port ? 56 : 44, oy: port ? .2 : 0, ox: port ? 0 : -.2 },
      { p: V(port ? 0 : .6, 2.6, -88 + 9.5 * (port ? 1.5 : 1)), l: V(port ? 0 : 1.4, 2.4, -88), fov: port ? 56 : 44, oy: port ? .16 : 0, ox: port ? 0 : .14 },
      { p: V(0, 2.5, -114 + 10 * (port ? 1.4 : 1)), l: V(0, 1.1, -114), fov: port ? 52 : 42, oy: port ? .12 : 0, ox: 0 },
    ];
  }
  const cur = { p: V(0, 2, 9), l: V(0, 2, 0), fov: 42, oy: 0, ox: 0, roll: 0 }, tgt = { p: V(), l: V(), fov: 42, oy: 0, ox: 0, roll: 0 };
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  let sy = 0, prog = 0, stopIdx = 0;
  function aim() {
    const y = scrollY; let i = 0; for (let k = 0; k < T.length - 1; k++) if (y >= T[k]) i = k; i = Math.min(i, T.length - 2);
    const span = Math.max(1, T[i + 1] - T[i]); const f = clamp((y - T[i]) / span, 0, 1); const e = smooth(clamp((f - .1) / .8, 0, 1)); const arc = Math.sin(Math.PI * e);
    const a = K[i], b = K[i + 1]; if (!a || !b) return;
    tgt.p.lerpVectors(a.p, b.p, e); tgt.l.lerpVectors(a.l, b.l, e);
    const dir = i % 2 ? -1 : 1; if (!reduce) { tgt.p.x += arc * 2.4 * dir; tgt.p.y += arc * .7; tgt.roll = arc * .07 * dir; } else tgt.roll = 0;
    tgt.fov = a.fov + (b.fov - a.fov) * e + (reduce ? 0 : arc * 7); tgt.oy = a.oy + (b.oy - a.oy) * e; tgt.ox = a.ox + (b.ox - a.ox) * e;
    prog = i + e; stopIdx = e < .5 ? i : i + 1;
  }
  const lookv = V();
  function applyCam(dt) {
    const k = reduce ? 1 : 1 - Math.exp(-dt * 5.5);
    cur.p.lerp(tgt.p, k); cur.l.lerp(tgt.l, k); cur.fov += (tgt.fov - cur.fov) * k; cur.oy += (tgt.oy - cur.oy) * k; cur.ox += (tgt.ox - cur.ox) * k; cur.roll += (tgt.roll - cur.roll) * k;
    ptr.sx += (ptr.x - ptr.sx) * (reduce ? 0 : .06); ptr.sy += (ptr.y - ptr.sy) * (reduce ? 0 : .06);
    camera.position.set(cur.p.x + ptr.sx * .55, cur.p.y - ptr.sy * .3, cur.p.z);
    lookv.set(cur.l.x + ptr.sx * .25, cur.l.y - ptr.sy * .12, cur.l.z); camera.lookAt(lookv); camera.rotateZ(cur.roll);
    if (Math.abs(camera.fov - cur.fov) > .01) { camera.fov = cur.fov; camera.updateProjectionMatrix(); }
    const w = innerWidth, h = innerHeight;
    if (cur.oy || cur.ox) camera.setViewOffset(w, h, cur.ox * w, cur.oy * h, w, h); else camera.clearViewOffset();
  }

  /* ---------- room picker ---------- */
  const stage = $('#stage'), chips = $('#roomChips'), nameEl = $('#roomName'), descEl = $('#roomDesc'), openEl = $('#roomOpen');
  let wasIn = false, ringV = 0, kSel = 0, ringTgt = 0, hover = -1, drag = null, idx = 0;
  ROOMS.forEach(([id, name], i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = name; b.dataset.i = i; b.setAttribute('aria-pressed', 'false'); chips.appendChild(b); });
  let shown = -1;
  function label(i) {
    if (i === shown) return; shown = i; $$('.chip', chips).forEach((c, j) => { c.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
    nameEl.textContent = ROOMS[i][1]; descEl.textContent = ROOMS[i][2];
  }
  function select(i) {
    idx = i;
    accentTgt.set(ROOMS[i][3]); document.documentElement.style.setProperty("--room", "#" + accentTgt.getHexString()); openEl.setAttribute('aria-label', 'Explore Genesis in the ' + ROOMS[i][1] + ' room');
  }
  function goto(i) { const cur0 = ((Math.round(-ringTgt / STEP) % N) + N) % N; const d = ((i - cur0 + N * 1.5) % N) - N / 2; kSel = Math.round(-ringTgt / STEP) + d; ringTgt = -kSel * STEP; select(i); }
  chips.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { idleAt = performance.now() + 4000; goto(+b.dataset.i); } });
  addEventListener('keydown', (e) => { if (!stage.matches(':hover') && document.activeElement !== stage && !chips.contains(document.activeElement)) return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const next = (idx + (e.key === 'ArrowRight' ? 1 : N - 1)) % N; goto(next); if (chips.contains(document.activeElement)) chips.querySelectorAll('.chip')[next].focus(); } });
  select(0); label(0);
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  function pick(e) { nd.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(nd, camera); const hit = ray.intersectObjects(rItems.map((r) => r.hit), false)[0]; return hit ? hit.object.userData.room : -1; }
  let vel = 0, lastX = 0, lastT = 0, idleAt = performance.now();
  stage.addEventListener('pointerdown', (e) => { idleAt = performance.now(); vel = 0; lastX = e.clientX; lastT = performance.now(); drag = { x: e.clientX, y: e.clientY, t: ringTgt, moved: 0 }; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => {
    if (drag) { const dx = e.clientX - drag.x; drag.moved = Math.max(drag.moved, Math.abs(dx)); if (drag.moved > 6) ringTgt = drag.t + dx * .0065; const now = performance.now(), dtm = Math.max(1, now - lastT); vel = vel * .6 + ((e.clientX - lastX) * .0065 / dtm) * .4; lastX = e.clientX; lastT = now; }
    else { const h = pick(e); if (h !== hover) { hover = h; stage.style.cursor = h >= 0 ? 'pointer' : 'grab'; } }
  });
  const endDrag = (e) => { if (!drag) return; const moved = drag.moved; drag = null; idleAt = performance.now(); if (moved > 6) { ringTgt += clamp(vel * 260, -STEP * 2.2, STEP * 2.2); kSel = Math.round(-ringTgt / STEP); ringTgt = -kSel * STEP; select(((kSel % N) + N) % N); } else { const h = pick(e); if (h >= 0) { if (h === idx) { stage.focus(); window.GenesisLanding?.openComingSoon?.(stage); } else goto(h); } } };
  stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', () => { drag = null; });
  stage.addEventListener('pointerleave', () => { hover = -1; });

  /* ---------- events ---------- */
  addEventListener('pointermove', (e) => { ptr.x = e.clientX / innerWidth - .5; ptr.y = e.clientY / innerHeight - .5; }, { passive: true });
  addEventListener('resize', () => { layout(); aim(); }, { passive: true });
  const bar = $('#prog'), top = $('#top');
  addEventListener('scroll', () => { aim(); const m = document.documentElement.scrollHeight - innerHeight; bar.style.setProperty('--p', m > 0 ? (scrollY / m).toFixed(4) : 0); top.classList.toggle('s', scrollY > 40); }, { passive: true });
  addEventListener('load', () => { layout(); aim(); });
  document.addEventListener('visibilitychange', () => { clock.running = !document.hidden; });

  /* ---------- loop ---------- */
  const clock = new THREE.Clock(); let pr = Math.min(devicePixelRatio || 1, coarse ? 1.25 : 1.8), acc = 0, frames = 0, ready = false;
  renderer.setPixelRatio(pr);
  layout(); aim(); cur.p.copy(tgt.p); cur.l.copy(tgt.l); cur.fov = tgt.fov; cur.oy = tgt.oy; cur.ox = tgt.ox;
  function tick() {
    requestAnimationFrame(tick);
    if (document.hidden) return;
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    acc += dt; frames++; if (frames === 90) { if (acc / 90 > .03 && pr > 1) { pr = Math.max(1, pr - .25); renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); } acc = 0; frames = 0; }
    aim(); applyCam(dt);
    const m = reduce ? 0 : 1;
    // hero
    screen.position.y = 2.95 + Math.sin(t * .8) * .06 * m; screen.rotation.y = -.2 + ptr.sx * -.2; screen.rotation.x = ptr.sy * .08;
    photoRim.intensity = (coarse ? 8 : 20) + Math.max(0, 1 - Math.abs(ptr.sx + .1) * 2) * (coarse ? 2 : 5);
    tally.material.color.setScalar(1.2 + Math.sin(t * 3) * .6 * m);
    cam.rotation.y = .5 + ptr.sx * -.5; cam.rotation.x = ptr.sy * .12;
    lite.rotation.y = -.6 + ptr.sx * .5; rlight.intensity = 26 + Math.sin(t * 2) * 2 * m + (1 - Math.min(1, Math.abs(ptr.sx + .1) * 3)) * 6;
    orbs.forEach((o) => { o.position.y = o.userData.y + Math.sin(t * .9 + o.userData.i * 2) * .12 * m; });
    gates.forEach((g, i) => { g.rotation.z = t * .08 * m * (i % 2 ? 1 : -1) + i; });
    dust.rotation.y = Math.sin(t * .05) * .02 * m;
    // rooms
    if (reduce) ring.rotation.y = ringTgt; else { ringV = ringV * .82 + (ringTgt - ring.rotation.y) * .028; ring.rotation.y += ringV; }
    label(((Math.round(-ring.rotation.y / STEP) % N) + N) % N);
    const inRooms = prog > .6 && prog < 1.4; if (inRooms && !wasIn) idleAt = performance.now(); wasIn = inRooms;
    if (!reduce && !drag && inRooms && performance.now() - idleAt > 7000) { idleAt = performance.now(); goto((idx + 1) % N); }
    rItems.forEach((it, i) => {
      const a = it.a + ring.rotation.y, f = Math.max(0, Math.cos(a)), isH = hover === i;
      const ts = .78 + .5 * f * f + (isH ? .06 : 0); it.s += (ts - it.s) * .12; it.g.scale.setScalar(it.s);
      it.lift += ((isH ? .22 : 0) - it.lift) * .12; it.pivot.position.y = .32 + it.lift + Math.sin(t * 1.1 + i * 1.3) * .05 * m;
      it.pivot.rotation.y = -ring.rotation.y - Math.sin(a) * .38 + (isH ? Math.sin(t * 1.6) * .035 : 0);
      it.glare.position.x = ptr.sx * .5; it.glare.position.y = 1.3 - ptr.sy * .25; it.glare.material.opacity = .09 + Math.min(.08, Math.abs(ptr.sx) * .09);
      it.reflection.material.opacity = coarse ? .055 : .105;
      it.photoMat.uniforms.uShift.value.set(
        ptr.sx * .016 + Math.sin(a) * .022 + Math.sin(t * .6 + i) * .008 * m,
        -ptr.sy * .012 + Math.cos(t * .5 + i * 1.7) * .005 * m);
      it.topLine.material.color.copy(accTmp.copy(accent).multiplyScalar(.9));
    });
    accent.lerp(accentTgt, reduce ? 1 : .06);
    { const still = Math.abs(ringTgt - ring.rotation.y) < .05 && !drag ? 1 : 0, o = amaraMat.opacity + (still - amaraMat.opacity) * (reduce ? 1 : 1 - Math.exp(-dt * (still ? 3.5 : 12)));
      amaraMat.opacity = o; amaraShadow.material.opacity = o * .45; amaraGlow.material.opacity = o * .35; amaraGlow.material.color.copy(accent);
      amara.position.y = .62 + AH / 2 + (1 - o) * .25 + Math.sin(t * 1.1) * .02 * m; amara.rotation.y = ptr.sx * .12; }
    floorHalo.material.color.copy(accent); platRim.material.color.copy(accTmp.copy(accent).multiplyScalar(1.05));
    // iris
    const openT = (stopIdx === 2 || prog > 1.5 && prog < 2.6) ? 1 : 0;
    const ia = clamp(1 - Math.abs(prog - 2) * 1.1, 0, 1), pulse = reduce ? 0 : (Math.sin(t * .8) * .5 + .5);
    const delta = .18 + (1 - smooth(ia)) * .95 + pulse * .1 * ia;
    blades.forEach((o) => { o.b.rotation.z = o.ph + Math.PI / 2 + delta; });
    iris.rotation.z = t * .04 * m + ptr.sx * .2; iris.rotation.y = ptr.sx * .25; iris.rotation.x = ptr.sy * .18;
    // features
    wave.forEach((b, i) => { const h = .35 + (Math.sin(t * 2.6 + i * .8) * .5 + .5) * 1.2 * m + (m ? 0 : .6); b.scale.y = h; b.position.y = 1.0 - .5 + h / 2; });
    feat.rotation.y = -.35 + ptr.sx * .5; feat.rotation.x = ptr.sy * .12; feat.position.y = 2.2 + Math.sin(t * .7) * .08 * m;
    btn.position.y = -1.6 + Math.sin(t * 1.4) * .05 * m; cap2.position.y = .14 - (Math.sin(t * 1.4) > .85 ? .05 : 0);
    // coin
    coin.rotation.y = Math.sin(t * .6) * .9 * m + ptr.sx * 1.4; coin.rotation.x = ptr.sy * .6; coin.position.y = 3.75 + Math.sin(t * 1.2) * .12 * m; orbit.rotation.y = t * .25 * m; orbit.rotation.z = .3;
    renderer.render(scene, camera);
    if (!ready) { ready = true; root.classList.add('gl-ready'); }
  }
  tick();
  $$('.btn-p').forEach((b) => { if (coarse || reduce) return; b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${((e.clientX - r.left) / r.width - .5) * 10}px,${((e.clientY - r.top) / r.height - .5) * 8 - 2}px)`; }); b.addEventListener('pointerleave', () => { b.style.transform = ''; }); });
}
try { boot(); } catch (e) { console.error(e); root.classList.add('nogl'); }
