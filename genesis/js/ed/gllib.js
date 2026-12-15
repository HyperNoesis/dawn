/* GPU transition library (assets/library/transitions.json, gl-transitions). Loaded only when used, so a plain edit
   downloads nothing extra. Preview and export both draw through Engine._trans, so they share this code. */
(function (root) {
  'use strict';
  let list = null, loading = null, byId = new Map(), gl = null, cv = null, tex = null, failed = new Set();
  const programs = new Map(), URL_ = 'assets/library/transitions.json';
  function load() {
    if (list) return Promise.resolve(list);
    return loading || (loading = fetch(URL_).then((r) => { if (!r.ok) throw new Error('Transition library not available (' + r.status + ')'); return r.json(); })
      .then((d) => { list = d; byId = new Map(d.map((t) => [t.id, t])); return d; })
      .catch((e) => { loading = null; throw e; }));
  }
  const uses = (p) => { let hit = false; const add = (c) => { if (c.tr && String(c.tr.type).startsWith('gl.')) hit = true; }; if (!p) return false; if (root.EdEdit) root.EdEdit.walk(p, add); else (p.tracks || []).forEach((t) => (t.clips || []).forEach(add)); return hit; };
  /* Await before rendering a frame that must be exact (seek, export). Offline with nothing cached: the crossfade fallback stays. */
  const ready = (p) => (list || !uses(p) ? Promise.resolve() : load().then(() => {}, () => {}));

  function init() {
    if (gl) return !gl.isContextLost();
    cv = document.createElement('canvas'); gl = cv.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) return false;
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; programs.clear(); });
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    tex = [0, 1].map((i) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
      return t;
    });
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    return true;
  }
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const head = (hp) => 'precision ' + (hp ? 'highp' : 'mediump') + ' float;varying vec2 v;uniform sampler2D _from,_to;uniform float progress,ratio;\n' +
    'vec4 getFromColor(vec2 u){return texture2D(_from,u);}vec4 getToColor(vec2 u){return texture2D(_to,u);}\n';
  function program(t) {
    if (programs.has(t.id)) return programs.get(t.id);
    const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision > 0;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, head(hp) + t.glsl + '\nvoid main(){gl_FragColor=transition(v);}'));
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    const ok = gl.getProgramParameter(p, gl.LINK_STATUS); if (!ok) failed.add(t.id);
    programs.set(t.id, ok ? p : null); return ok ? p : null;
  }
  function setParam(p, name, type, v) {
    const l = gl.getUniformLocation(p, name); if (l === null) return;
    const a = Array.isArray(v) ? v.map(Number) : [Number(v)];
    if (type === 'float') gl.uniform1f(l, a[0]); else if (type === 'int' || type === 'bool') gl.uniform1i(l, a[0]);
    else if (type === 'vec2') gl.uniform2fv(l, a); else if (type === 'vec3') gl.uniform3fv(l, a); else if (type === 'vec4') gl.uniform4fv(l, a);
    else if (type === 'ivec2') gl.uniform2iv(l, a);
  }
  /* Draw transition `id` at progress q (0..1) of canvases a -> b onto the 2D context x. False = caller must fall back. */
  function draw(x, id, q, a, b, w, h) {
    const t = byId.get(id);
    if (!t) { if (!list) load().catch(() => {}); return false; }
    if (!init()) return false;
    const p = program(t); if (!p) return false;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.useProgram(p);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    [a, b].forEach((src, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); });
    gl.uniform1i(gl.getUniformLocation(p, '_from'), 0); gl.uniform1i(gl.getUniformLocation(p, '_to'), 1);
    gl.uniform1f(gl.getUniformLocation(p, 'progress'), Math.max(0, Math.min(1, q))); gl.uniform1f(gl.getUniformLocation(p, 'ratio'), w / h);
    for (const k in t.params) setParam(p, k, t.params[k][0], t.params[k][1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); x.drawImage(cv, 0, 0); return true;
  }
  root.EdGL = { load, ready, uses, draw, get: (id) => byId.get(id), all: () => list || [], failed: () => Array.from(failed) };
})(typeof window !== 'undefined' ? window : globalThis);
