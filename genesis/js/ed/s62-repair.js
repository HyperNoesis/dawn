/* F217/F218 remove an area, F518 lens correction, F516 old footage, F491 morph cut, F044 import from a link, F153 second screen.
   Clip data: c.erase = [[l,t,r,b] in source fractions], c.lens = k, c.restore = true. Drawn by the engine, so preview equals export. */
(function (root) {
  'use strict';
  const L = root.EdS62, M = root.EdModel, E = root.EdEngine, U = root.EdUI; if (!L || !M || !E) return;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* one small WebGL helper for both passes */
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FIX = 'precision mediump float;varying vec2 v;uniform sampler2D a;uniform vec2 px,c;uniform float k,R,old;' +
    'void main(){vec2 d=(v/px-c)/R;vec2 uv=k==0.?v:(c+d*(1.+k*dot(d,d))*R)*px;if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.){gl_FragColor=vec4(0.);return;}vec4 s=texture2D(a,uv);' +
    'if(old>0.){vec3 n=texture2D(a,uv+vec2(px.x,0.)).rgb,w=texture2D(a,uv-vec2(px.x,0.)).rgb,e=texture2D(a,uv+vec2(0.,px.y)).rgb,f=texture2D(a,uv-vec2(0.,px.y)).rgb;' +
    'vec3 m=clamp(s.rgb,min(min(n,w),min(e,f)),max(max(n,w),max(e,f)));vec3 av=(n+w+e+f)*.25;m+=(m-av)*.5;m=(m-.5)*1.12+.5;float g=dot(m,vec3(.299,.587,.114));s.rgb=clamp(mix(vec3(g),m,1.18),0.,1.);}gl_FragColor=s;}';
  const MORPH = 'precision mediump float;varying vec2 v;uniform sampler2D a,b,f;uniform float t,m;uniform vec2 px;' +
    'void main(){vec2 d=(texture2D(f,v).rg*255.-128.)*m*px;vec4 x=texture2D(a,v-d*t),y=texture2D(b,v+d*(1.-t));gl_FragColor=mix(x,y,smoothstep(0.,1.,t));}';
  let G = null;
  function gl(w, h) {
    if (!G) {
      const cv = canvas(w, h), g = cv.getContext('webgl', { premultipliedAlpha: true }); if (!g) return null;
      const sh = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); return s; };
      const prog = (fs) => { const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, fs)); g.linkProgram(p); return p; };
      const buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
      const tex = [0, 1, 2].map((i) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T].forEach((k) => g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE)); [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER].forEach((k) => g.texParameteri(g.TEXTURE_2D, k, g.LINEAR)); return t; });
      G = { cv, g, tex, fix: prog(FIX), morph: prog(MORPH) };
      cv.addEventListener('webglcontextlost', () => { G = null; });
    }
    if (G.cv.width !== w || G.cv.height !== h) { G.cv.width = w; G.cv.height = h; }
    return G;
  }
  function run(G0, prog, sources, uni) {
    const g = G0.g; g.viewport(0, 0, G0.cv.width, G0.cv.height); g.useProgram(prog);
    const at = g.getAttribLocation(prog, 'p'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    sources.forEach(([name, src], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, G0.tex[i]); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); g.uniform1i(g.getUniformLocation(prog, name), i); });
    Object.entries(uni).forEach(([k, v]) => { const loc = g.getUniformLocation(prog, k); Array.isArray(v) ? g.uniform2f(loc, v[0], v[1]) : g.uniform1f(loc, v); });
    g.drawArrays(g.TRIANGLES, 0, 3);
  }

  const P = E.prototype, layer = P._layer, trans = P._trans;
  P._layer = function (c, t, Lr) {
    const ok = layer.call(this, c, t, Lr); if (!ok || !((c.erase && c.erase.length) || c.lens || c.restore)) return ok;
    const box = this.boxes[c.id]; if (!box) return ok; const x = Lr.x, W = Lr.cv.width, H = Lr.cv.height, cr = M.cropOf(c), tf = c.tf || {};
    const map = (u, v) => root.EdRetouchLogic.sourceToCanvas(box, tf, cr, u, v);
    (c.erase || []).forEach(([l, tp, r, b]) => {
      const q = [map(l, tp), map(r, tp), map(l, b), map(r, b)], xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
      const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 2), y0 = Math.max(0, Math.floor(Math.min(...ys)) - 2), w = Math.min(W, Math.ceil(Math.max(...xs)) + 2) - x0, h = Math.min(H, Math.ceil(Math.max(...ys)) + 2) - y0;
      if (w < 6 || h < 6) return; const d = x.getImageData(x0, y0, w, h); L.fillRect(d.data, w, h, 2, 2, w - 2, h - 2); x.putImageData(d, x0, y0);
    });
    if (c.lens || c.restore) {
      const g = gl(W, H); if (!g) return ok;
      run(g, g.fix, [['a', Lr.cv]], { px: [1 / W, 1 / H], c: [box.cx, box.cy], k: c.lens || 0, R: Math.hypot(box.w, box.h) / 2 || 1, old: c.restore ? 1 : 0 });
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none'; x.globalAlpha = 1; x.globalCompositeOperation = 'copy'; x.drawImage(g.cv, 0, 0); x.restore();
    }
    return ok;
  };

  /* morph cut: move the pixels of both sides towards each other while cross-fading. Best for a small head movement across a jump cut. */
  if (!M.TRANSITIONS.some((t) => t.id === 'morph')) M.TRANSITIONS.push({ id: 'morph', n: 'Morph cut' });
  const gw = 18, gh = 32, sw = 90, sh = 160;
  let small = null, field = null;
  const grey = (src) => { small = small || canvas(sw, sh); const x = small.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, sw, sh); x.drawImage(src, 0, 0, sw, sh); const d = x.getImageData(0, 0, sw, sh).data, out = new Uint8Array(sw * sh); for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10; return out; };
  P._trans = function (type, p, A, B, tr, ov) {
    if (type !== 'morph') return trans.apply(this, arguments);
    const g = gl(this.w, this.h); if (!g) return trans.call(this, 'fade', p, A, B, tr, ov);
    const f = L.flow(grey(A.cv), grey(B.cv), sw, sh, gw, gh, 7);
    field = field || canvas(gw, gh); const fx = field.getContext('2d'), im = fx.createImageData(gw, gh);
    for (let i = 0; i < gw * gh; i++) { im.data[i * 4] = Math.round(128 + f[i * 2] * 8); im.data[i * 4 + 1] = Math.round(128 + f[i * 2 + 1] * 8); im.data[i * 4 + 3] = 255; }
    fx.putImageData(im, 0, 0);
    run(g, g.morph, [['a', A.cv], ['b', B.cv], ['f', field]], { t: p, m: 1 / 8, px: [1 / sw, 1 / sh] });
    this.x.save(); this.x.drawImage(g.cv, 0, 0); this.x.restore();
  };

  if (!U || !U.PANELS) return;
  const { h, S, edit, toast, busy } = U;
  const selected = () => { const f = S.sel && M.findClip(S.p, S.sel); return f && f.c; };

  U.PANELS.repair = {
    title: () => 'Repair', keep: true,
    build(body) {
      const c = selected();
      if (!c || (c.type !== 'video' && c.type !== 'image')) { body.append(h('p', { class: 'mut' }, 'Tap a video or photo clip on the timeline first.')); return; }
      const set = (fn) => { edit(() => fn(c)); U.renderSheet(); };
      const chip = (label, on, fn, attr) => h('button', Object.assign({ class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: fn }, attr), label);
      const cv = h('canvas', { 'data-ctl': 'erase-cv', style: 'width:100%;max-width:420px;touch-action:none;border-radius:8px;background:#222' });
      const src = S.eng._src(c, S.eng.t) || (S.eng.assets[c.assetId] && S.eng.assets[c.assetId].img), w = src && (src.videoWidth || src.naturalWidth || src.width), ht = src && (src.videoHeight || src.naturalHeight || src.height);
      const paint = (box) => {
        const x = cv.getContext('2d'); x.drawImage(src, 0, 0, cv.width, cv.height); x.lineWidth = 3; x.strokeStyle = '#ffd54a';
        (c.erase || []).concat(box ? [box] : []).forEach(([l, t, r, b]) => x.strokeRect(l * cv.width, t * cv.height, (r - l) * cv.width, (b - t) * cv.height));
      };
      if (w && ht) {
        cv.width = Math.min(720, w); cv.height = Math.round(cv.width * ht / w); paint();
        let from = null;
        const at = (e) => { const b = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))]; };
        const rect = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
        cv.onpointerdown = (e) => { from = at(e); cv.setPointerCapture(e.pointerId); };
        cv.onpointermove = (e) => { if (from) paint(rect(from, at(e))); };
        cv.onpointerup = (e) => { if (!from) return; const r = rect(from, at(e)); from = null; if (r[2] - r[0] > 0.01 && r[3] - r[1] > 0.01) set((k) => { k.erase = (k.erase || []).concat([r]).slice(-6); }); };
      }
      body.append(h('div', { class: 'sect' }, 'Remove an object'), h('div', { class: 'chips' }, chip('Paint it out', false, () => root.EdS80 && root.EdS80.open(c), { 'data-act': 'er-open' })), h('div', { class: 'sect' }, 'Remove an area'), h('p', { class: 'mut' }, 'Drag a box over a logo or object you have the right to remove. Works best on plain backgrounds; the box stays in one place.'), cv,
        h('div', { class: 'chips' }, chip('Clear boxes (' + (c.erase || []).length + ')', false, () => set((k) => { delete k.erase; }), { 'data-act': 'erase-clear' })),
        h('div', { class: 'sect' }, 'Lens correction'), h('div', { class: 'chips' }, [[0.22, 'Fix bulge, strong'], [0.11, 'Fix bulge'], [0, 'Off'], [-0.11, 'Fix pinch']].map(([v, n]) => chip(n, (c.lens || 0) === v, () => set((k) => { if (v) k.lens = v; else delete k.lens; }), { 'data-lens': String(v) }))),
        h('div', { class: 'sect' }, 'Old footage'), h('div', { class: 'chips' }, chip('Clean up and sharpen', !!c.restore, () => set((k) => { if (k.restore) delete k.restore; else k.restore = true; }), { 'data-act': 'restore' })));
    },
  };

  const MAX = 300 * 1024 * 1024;
  async function fromLink(text) {
    const u = L.checkLink(text); if (u.error) { toast(u.error); return; }
    const done = busy('Downloading…'); let blob = null, why = '';
    try {
      const r = await fetch(u.url, { credentials: 'omit' });
      if (!r.ok) why = 'The site said no (' + r.status + ')';
      else if (!/^(video|audio|image)\//.test(r.headers.get('content-type') || '')) why = 'That link is a web page, not a video, sound or picture file';
      else if (+r.headers.get('content-length') > MAX) why = 'That file is over 300 MB';
      else { blob = await r.blob(); if (blob.size > MAX) { blob = null; why = 'That file is over 300 MB'; } }
    } catch (_) { why = 'That site does not allow direct downloads. Save the file to your phone, then import it.'; }
    finally { done(); }
    if (blob) await U.importBlobs([{ blob, name: u.name }]); else toast(why);
  }
  U.PANELS.link = {
    title: () => 'From a link', keep: true,
    build(body) {
      const inp = h('input', { class: 'txt', type: 'url', placeholder: 'https://…/file.mp4', 'aria-label': 'File link', 'data-ctl': 'link' });
      body.append(h('p', { class: 'mut' }, 'A direct link to a file you own. YouTube and social pages will not work.'), inp,
        h('div', { class: 'mbtns' }, h('button', { class: 'btn key', 'data-act': 'link-get', onclick: () => fromLink(inp.value) }, 'Import')));
    },
  };

  /* F153: a second window that mirrors the preview */
  let win = null;
  function secondScreen() {
    if (win && !win.closed) { win.focus(); return; }
    win = root.open('', 'genesis-preview', 'width=960,height=540'); if (!win) { toast('Allow pop-ups for this site, then try again'); return; }
    const d = win.document; d.title = 'Genesis preview'; d.body.style.cssText = 'margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh';
    const v = d.createElement('canvas'); v.style.cssText = 'max-width:100%;max-height:100%'; d.body.replaceChildren(v); v.ondblclick = () => v.requestFullscreen && v.requestFullscreen();
    const tick = () => { if (!win || win.closed) return; const s = S.eng.cv; if (v.width !== s.width || v.height !== s.height) { v.width = s.width; v.height = s.height; } v.getContext('2d').drawImage(s, 0, 0); win.requestAnimationFrame(tick); };
    tick();
  }
  U.PANELS.screen = {
    title: () => 'Second screen',
    build(body) { body.append(h('p', { class: 'mut' }, 'Opens the preview in its own window. Drag it to your other monitor and double tap it for full screen. For computers.'), h('div', { class: 'mbtns' }, h('button', { class: 'btn key', 'data-act': 'screen-open', onclick: secondScreen }, 'Open preview window'))); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
