/* Genesis Editor Pro: GPU colour grading (3D LUTs). WebGL does the lookup in a shader; a CPU path gives the same result when WebGL is missing or lost.
   LUTs: seven built-in looks (generated, no files) and any .cube file (3D, size 2..65). A LUT is { name, size, d: Uint8Array(size^3*4) } with red fastest, then green, then blue. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- .cube parser ---------- */
  function parseCube(text) {
    const lines = String(text || '').split(/\r?\n/); let size = 0, name = 'Imported look', dmin = [0, 0, 0], dmax = [1, 1, 1], oneD = false; const vals = [];
    for (let raw of lines) {
      const ln = raw.replace(/#.*/, '').trim(); if (!ln) continue; const w = ln.split(/\s+/), k = w[0].toUpperCase();
      if (k === 'TITLE') { const m = ln.match(/"([^"]*)"/); if (m && m[1]) name = m[1].slice(0, 40); }
      else if (k === 'LUT_3D_SIZE') size = parseInt(w[1], 10);
      else if (k === 'LUT_1D_SIZE') oneD = true;
      else if (k === 'DOMAIN_MIN') dmin = w.slice(1, 4).map(Number);
      else if (k === 'DOMAIN_MAX') dmax = w.slice(1, 4).map(Number);
      else if (/^[-+\d.]/.test(w[0]) && w.length >= 3) vals.push(+w[0], +w[1], +w[2]);
    }
    if (oneD && !size) throw new Error('This is a 1D LUT. Genesis reads 3D .cube files.');
    if (!(size >= 2 && size <= 65)) throw new Error('Not a valid 3D .cube file.');
    if (vals.length !== size * size * size * 3 || vals.some((v) => !isFinite(v))) throw new Error('The .cube file is incomplete or damaged.');
    const d = new Uint8Array(size * size * size * 4);
    for (let i = 0, n = size * size * size; i < n; i++) for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round(clamp((vals[i * 3 + c] - dmin[c]) / ((dmax[c] - dmin[c]) || 1), 0, 1) * 255); // output is clamped to 0..1
    for (let i = 3; i < d.length; i += 4) d[i] = 255;
    return { name, size, d };
  }
  /* base64 for storing inside the project (RGB only) */
  function pack(l) { const rgb = new Uint8Array(l.size * l.size * l.size * 3); for (let i = 0, n = l.size ** 3; i < n; i++) { rgb[i * 3] = l.d[i * 4]; rgb[i * 3 + 1] = l.d[i * 4 + 1]; rgb[i * 3 + 2] = l.d[i * 4 + 2]; } let s = ''; for (let i = 0; i < rgb.length; i += 8192) s += String.fromCharCode.apply(null, rgb.subarray(i, i + 8192)); return { name: l.name, size: l.size, b64: (typeof btoa !== 'undefined' ? btoa(s) : Buffer.from(s, 'binary').toString('base64')) }; }
  function unpack(o) { const bin = typeof atob !== 'undefined' ? atob(o.b64) : Buffer.from(o.b64, 'base64').toString('binary'), n = o.size ** 3, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { d[i * 4] = bin.charCodeAt(i * 3); d[i * 4 + 1] = bin.charCodeAt(i * 3 + 1); d[i * 4 + 2] = bin.charCodeAt(i * 3 + 2); d[i * 4 + 3] = 255; } return { name: o.name, size: o.size, d }; }

  /* ---------- built-in looks ---------- */
  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b, sat = (r, g, b, s) => { const l = lum(r, g, b); return [l + (r - l) * s, l + (g - l) * s, l + (b - l) * s]; };
  const curve = (v, c) => { v = clamp(v, 0, 1); return v < 0.5 ? 0.5 * Math.pow(2 * v, c) : 1 - 0.5 * Math.pow(2 * (1 - v), c); };
  const LOOKS = [
    { id: 'teal-orange', n: 'Teal & orange', f: (r, g, b) => { const l = lum(r, g, b), sh = 1 - clamp(l * 1.6, 0, 1), hi = clamp((l - 0.35) * 1.7, 0, 1); [r, g, b] = sat(r, g, b, 1.12); return [curve(r + 0.16 * hi - 0.08 * sh, 1.18), curve(g + 0.02 * hi + 0.02 * sh, 1.18), curve(b - 0.14 * hi + 0.12 * sh, 1.18)]; } },
    { id: 'film', n: 'Film fade', f: (r, g, b) => { [r, g, b] = sat(r, g, b, 0.82); return [0.06 + r * 0.9 + 0.02, 0.05 + g * 0.9, 0.07 + b * 0.86]; } },
    { id: 'noir2', n: 'Noir', f: (r, g, b) => { const l = curve(lum(r, g, b), 1.45); return [l, l, l * 1.01]; } },
    { id: 'golden', n: 'Golden hour', f: (r, g, b) => { [r, g, b] = sat(r, g, b, 1.08); return [clamp(r * 1.08 + 0.02, 0, 1), clamp(g * 1.01, 0, 1), clamp(b * 0.82, 0, 1)]; } },
    { id: 'frost2', n: 'Frost', f: (r, g, b) => { [r, g, b] = sat(r, g, b, 0.95); return [clamp(r * 0.9, 0, 1), clamp(g * 1.0 + 0.01, 0, 1), clamp(b * 1.1 + 0.02, 0, 1)]; } },
    { id: 'vivid2', n: 'Vivid pop', f: (r, g, b) => { [r, g, b] = sat(r, g, b, 1.45); return [curve(r, 1.12), curve(g, 1.12), curve(b, 1.12)]; } },
    { id: 'matte', n: 'Matte', f: (r, g, b) => { [r, g, b] = sat(r, g, b, 0.9); return [0.08 + r * 0.86, 0.08 + g * 0.86, 0.09 + b * 0.84]; } }
  ];
  const built = new Map();
  function bake(look, size) {
    size = size || 17; const d = new Uint8Array(size ** 3 * 4);
    for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) {
      const o = look.f(r / (size - 1), g / (size - 1), b / (size - 1)), i = (b * size * size + g * size + r) * 4;
      d[i] = Math.round(clamp(o[0], 0, 1) * 255); d[i + 1] = Math.round(clamp(o[1], 0, 1) * 255); d[i + 2] = Math.round(clamp(o[2], 0, 1) * 255); d[i + 3] = 255;
    }
    return { name: look.n, size, d };
  }
  function builtin(id) { const k = String(id).replace(/^b:/, ''); if (built.has(k)) return built.get(k); const lk = LOOKS.find((l) => l.id === k); if (!lk) return null; const l = bake(lk, 17); built.set(k, l); return l; }
  const identity = (size) => bake({ n: 'Identity', f: (r, g, b) => [r, g, b] }, size || 9);

  /* ---------- CPU lookup (trilinear). Reference for the shader; also the fallback. data: RGBA bytes, mutated. ---------- */
  function applyCPU(data, lut, k) {
    k = k == null ? 1 : clamp(k, 0, 1); if (k <= 0) return data;
    const N = lut.size, d = lut.d, S = N - 1, N2 = N * N;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3]; if (!a) continue;
      const r = data[i] / 255 * S, g = data[i + 1] / 255 * S, b = data[i + 2] / 255 * S;
      const r0 = Math.min(S - 1, r | 0), g0 = Math.min(S - 1, g | 0), b0 = Math.min(S - 1, b | 0), fr = r - r0, fg = g - g0, fb = b - b0;
      const base = (b0 * N2 + g0 * N + r0) * 4;
      for (let c = 0; c < 3; c++) {
        const p = base + c, c00 = d[p] * (1 - fr) + d[p + 4] * fr, c10 = d[p + N * 4] * (1 - fr) + d[p + N * 4 + 4] * fr, c01 = d[p + N2 * 4] * (1 - fr) + d[p + N2 * 4 + 4] * fr, c11 = d[p + (N + N2) * 4] * (1 - fr) + d[p + (N + N2) * 4 + 4] * fr;
        const v = (c00 * (1 - fg) + c10 * fg) * (1 - fb) + (c01 * (1 - fg) + c11 * fg) * fb; data[i + c] = Math.round(data[i + c] * (1 - k) + v * k);
      }
    }
    return data;
  }

  /* ---------- WebGL ---------- */
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*0.5+0.5;gl_Position=vec4(p,0.0,1.0);}';
  const FS = 'precision highp float;varying vec2 v;uniform sampler2D img;uniform sampler2D lut;uniform float N;uniform float k;' +
    'vec3 look(vec3 c){float S=N-1.0;float bz=c.b*S;float b0=floor(bz);float b1=min(b0+1.0,S);float fb=bz-b0;' +
    'float y=(c.g*S+0.5)/N;float x0=(c.r*S+0.5)/(N*N)+b0/N;float x1=(c.r*S+0.5)/(N*N)+b1/N;' +
    'return mix(texture2D(lut,vec2(x0,y)).rgb,texture2D(lut,vec2(x1,y)).rgb,fb);}' +
    'void main(){vec4 s=texture2D(img,v);vec3 o=mix(s.rgb,look(clamp(s.rgb,0.0,1.0)),k);gl_FragColor=vec4(o*s.a,s.a);}';
  let G = null, tried = false;
  function init() {
    if (G || tried) return G; tried = true;
    try {
      const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(16, 16) : document.createElement('canvas');
      const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); if (!gl) return null;
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
      gl.useProgram(pr); const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
      G = { cv, gl, pr, buf, active: pr, imgTex: tex(), lutTex: tex(), cur: null, u: { img: gl.getUniformLocation(pr, 'img'), lut: gl.getUniformLocation(pr, 'lut'), N: gl.getUniformLocation(pr, 'N'), k: gl.getUniformLocation(pr, 'k') }, lost: false };
      cv.addEventListener && cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); G.lost = true; });
      cv.addEventListener && cv.addEventListener('webglcontextrestored', () => { G = null; tried = false; });
      return G;
    } catch (e) { G = null; return null; }
  }
  const available = () => { const g = init(); return !!(g && !g.lost && !g.gl.isContextLost()); };
  function upload(g, lut) {
    if (g.cur === lut) return; const gl = g.gl; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, g.lutTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    /* slices of blue laid side by side: width size*size, height size; texel (b*size + r, g) */
    const N = lut.size, d = new Uint8Array(N * N * N * 4);
    for (let b = 0; b < N; b++) for (let gg = 0; gg < N; gg++) for (let r = 0; r < N; r++) { const si = (b * N * N + gg * N + r) * 4, di = (gg * N * N + b * N + r) * 4; d[di] = lut.d[si]; d[di + 1] = lut.d[si + 1]; d[di + 2] = lut.d[si + 2]; d[di + 3] = 255; }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N * N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); g.cur = lut;
  }
  /* Grade `src` (canvas) with `lut` at strength k (0..1) on the GPU; returns the GL canvas holding the result, or null when WebGL is not usable. */
  function gradeGL(src, lut, k) {
    const g = init(); if (!g || g.lost || g.gl.isContextLost()) return null; const gl = g.gl, w = src.width, h = src.height; usePr(g, g.pr);
    if (g.cv.width !== w || g.cv.height !== h) { g.cv.width = w; g.cv.height = h; } gl.viewport(0, 0, w, h);
    upload(g, lut); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.imgTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch (e) { return null; }
    gl.uniform1i(g.u.img, 0); gl.uniform1i(g.u.lut, 1); gl.uniform1f(g.u.N, lut.size); gl.uniform1f(g.u.k, clamp(k, 0, 1));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return g.cv;
  }
  /* Grade the pixels of a 2D context in place. GPU first, CPU if that is not possible. Returns 'gpu' | 'cpu'. */
  function applyToContext(x, lut, k) {
    const cv = x.canvas, w = cv.width, h = cv.height; k = clamp(k, 0, 1); if (k <= 0) return 'none';
    const out = gradeGL(cv, lut, k);
    if (out) { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.globalCompositeOperation = 'copy'; x.drawImage(out, 0, 0); x.restore(); return 'gpu'; }
    try { const im = x.getImageData(0, 0, w, h); applyCPU(im.data, lut, k); x.putImageData(im, 0, 0); } catch (_) { return 'skipped'; } return 'cpu';
  }


  /* ---------- GPU chroma key (same maths as EdCutout.keyPixels: YCbCr distance, smoothstep edge, despill) ---------- */
  const FSK = 'precision highp float;varying vec2 v;uniform sampler2D img;uniform vec2 kk;uniform float t0;uniform float t1;uniform float sp;uniform float dom;' +
    'vec2 cbcr(vec3 c){return vec2(-0.1687*c.r-0.3313*c.g+0.5*c.b,0.5*c.r-0.4187*c.g-0.0813*c.b);}' +
    'void main(){vec4 s=texture2D(img,v);vec3 c=s.rgb;float d=length(cbcr(c)-kk);float t=clamp((d-t0)/max(1e-6,t1-t0),0.0,1.0);float a=t*t*(3.0-2.0*t);' +
    'if(a>0.0&&sp>0.0){float vd=dom<0.5?c.r:(dom<1.5?c.g:c.b);float o1=dom<0.5?c.g:(dom<1.5?c.b:c.r);float o2=dom<0.5?c.b:(dom<1.5?c.r:c.g);float lim=(o1+o2)*0.5;' +
    'if(vd>lim){vd+= (lim-vd)*sp;if(dom<0.5)c.r=vd;else if(dom<1.5)c.g=vd;else c.b=vd;}}' +
    'float oa=s.a*a;gl_FragColor=vec4(c*oa,oa);}';
  function usePr(g, pr) { const gl = g.gl; if (g.active === pr) return; gl.useProgram(pr); const loc = gl.getAttribLocation(pr, 'p'); gl.bindBuffer(gl.ARRAY_BUFFER, g.buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); g.active = pr; }
  function keyProg(g) {
    if (g.kp) return g.kp; const gl = g.gl, sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FSK)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('key link');
    g.kp = { pr, u: { img: gl.getUniformLocation(pr, 'img'), kk: gl.getUniformLocation(pr, 'kk'), t0: gl.getUniformLocation(pr, 't0'), t1: gl.getUniformLocation(pr, 't1'), sp: gl.getUniformLocation(pr, 'sp'), dom: gl.getUniformLocation(pr, 'dom') } }; return g.kp;
  }
  const hex2rgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0x1fd04a; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  /* Key the pixels of a 2D context in place on the GPU; returns true on success, false when the caller should use the CPU path. */
  function keyToContext(x, w, h, ck) {
    try {
      const g = init(); if (!g || g.lost || g.gl.isContextLost()) return false; const gl = g.gl, kp = keyProg(g), kc = hex2rgb(ck.color), c = (r, gg, b) => [(-0.1687 * r - 0.3313 * gg + 0.5 * b) / 255, (0.5 * r - 0.4187 * gg - 0.0813 * b) / 255], kk = c(kc[0], kc[1], kc[2]);
      const t0 = clamp(ck.tol, 0, 1) * 0.5, t1 = t0 + Math.max(0.005, clamp(ck.soft, 0, 1) * 0.5), sp = clamp(ck.spill == null ? 0.5 : ck.spill, 0, 1), dom = kc[0] >= kc[1] && kc[0] >= kc[2] ? 0 : kc[1] >= kc[2] ? 1 : 2;
      if (g.cv.width !== w || g.cv.height !== h) { g.cv.width = w; g.cv.height = h; } gl.viewport(0, 0, w, h); usePr(g, kp.pr);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.imgTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x.canvas);
      gl.uniform1i(kp.u.img, 0); gl.uniform2f(kp.u.kk, kk[0], kk[1]); gl.uniform1f(kp.u.t0, t0); gl.uniform1f(kp.u.t1, t1); gl.uniform1f(kp.u.sp, sp); gl.uniform1f(kp.u.dom, dom);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.globalCompositeOperation = 'copy'; x.drawImage(g.cv, 0, 0); x.restore(); return true;
    } catch (e) { return false; }
  }

  /* ---------- tone (highlights, shadows, whites, blacks, vibrance) as a small LUT ---------- */
  function toneLut(a) {
    const f = (k) => clamp((a[k] || 0) / 100, -1, 1), hl = f('hl'), sh = f('sh'), wh = f('wh'), bk = f('bk'), vb = f('vb');
    return bake({ n: 'Tone', f: (r, g, b) => {
      const l = lum(r, g, b), d = 0.35 * sh * (1 - l) * (1 - l) * Math.min(1, l * 4) + 0.35 * hl * l * l * Math.min(1, (1 - l) * 4) + 0.25 * bk * Math.pow(1 - l, 4) + 0.25 * wh * Math.pow(l, 4);
      let c = [r + d, g + d, b + d];
      if (vb) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); c = sat(c[0], c[1], c[2], 1 + vb * (1 - (mx - mn))); } /* vibrance favours muted colours */
      return c.map((v) => clamp(v, 0, 1));
    } }, 17);
  }
  const FSS = 'precision highp float;varying vec2 v;uniform sampler2D img;uniform vec2 px;uniform float k;' +
    'void main(){vec4 s=texture2D(img,v);vec3 n=texture2D(img,v+vec2(px.x,0.0)).rgb+texture2D(img,v-vec2(px.x,0.0)).rgb+texture2D(img,v+vec2(0.0,px.y)).rgb+texture2D(img,v-vec2(0.0,px.y)).rgb;' +
    'vec3 o=clamp(s.rgb+(4.0*s.rgb-n)*k,0.0,1.0);gl_FragColor=vec4(o*s.a,s.a);}';
  function sharpenPixels(d, w, h, k) {
    const s = new Uint8ClampedArray(d);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let c = 0; c < 3; c++) { const i = (y * w + x) * 4 + c; d[i] = s[i] + (4 * s[i] - s[i - 4] - s[i + 4] - s[i - w * 4] - s[i + w * 4]) * k; }
  }
  function sharpenContext(x, amount) {
    const cv = x.canvas, w = cv.width, h = cv.height, k = clamp(amount / 100, 0, 1) * 0.6; if (k <= 0) return;
    const g = init();
    if (g && !g.lost && !g.gl.isContextLost()) {
      const gl = g.gl, mk = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; };
      if (!g.shp) { const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FSS)); gl.linkProgram(pr); g.shp = { pr, img: gl.getUniformLocation(pr, 'img'), px: gl.getUniformLocation(pr, 'px'), k: gl.getUniformLocation(pr, 'k') }; }
      usePr(g, g.shp.pr); if (g.cv.width !== w || g.cv.height !== h) { g.cv.width = w; g.cv.height = h; } gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.imgTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.uniform1i(g.shp.img, 0); gl.uniform2f(g.shp.px, 1 / w, 1 / h); gl.uniform1f(g.shp.k, k); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.globalCompositeOperation = 'copy'; x.drawImage(g.cv, 0, 0); x.restore(); return;
    }
    try { const im = x.getImageData(0, 0, w, h); sharpenPixels(im.data, w, h, k); x.putImageData(im, 0, 0); } catch (_) { /* locked picture: leave it unsharpened */ }
  }
  root.EdGpu = { toneLut, sharpenPixels, sharpenContext, parseCube, pack, unpack, LOOKS, builtin, identity, applyCPU, applyToContext, gradeGL, available, keyToContext };
  if (typeof module !== 'undefined') module.exports = root.EdGpu;
})(typeof window !== 'undefined' ? window : globalThis);
