/* Rejuvini as a pearl of living light: a glass sphere with threads of light inside that move with its voice. No logo, no frame.
   make(host, orb, opts) returns { level(v), leave(), remove() }. orb.dataset.mode is 'listen' | 'think' | 'speak' | 'idle'.
   The canvas is larger than the orb element (see css) so the aura has room; the sphere itself fills the element. */
(function (root) {
  'use strict';
  const d = root.document, RADIUS = 1 / 1.8;   // canvas is 180% of the orb, so this lands the glass edge on the orb edge
  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';
  const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uT, uAmp, uSpeak, uThink, uRest, uBirth, uCalm, uR;

float hash(vec3 p){ p = fract(p*0.3183099 + vec3(0.11,0.17,0.13)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ return 0.57*noise(p) + 0.29*noise(p*2.03+vec3(3.1,1.7,5.3)) + 0.14*noise(p*4.11+vec3(7.7,2.9,1.1)); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

/* one thread of light on the glass: a tilted circle round the sphere that waves with the voice, brightest along one travelling arc */
float thread(vec3 n, float k, float amp, float width){
  n.xy = rot(k*1.31 + uT*0.13*(mod(k,2.0) < 0.5 ? 1.0 : -1.0)) * n.xy;
  n.yz = rot(k*0.83 + 0.5*sin(uT*0.23 + k*2.1)) * n.yz;
  n.xz = rot(uT*(0.34 + 0.09*k)) * n.xz;
  float lon = atan(n.z, n.x);
  float wave = amp*(0.62*sin(2.0*lon + uT*1.7 + k) + 0.38*sin(3.0*lon - uT*2.3 + k*2.0));
  float dist = abs(n.y - wave);
  float arc = 0.5 + 0.5*sin(lon - uT*(0.9 + 0.15*k) + k*1.9);
  return (exp(-dist*dist/(width*width)) + 0.28*exp(-dist*7.0)) * (0.16 + 0.84*arc*arc);
}

void main(){
  vec2 p = (gl_FragCoord.xy - 0.5*uRes) / (0.5*uRes.y);
  float r = length(p), ang = atan(p.y, p.x), px = 2.0/uRes.y;
  vec3 c1 = mix(mix(vec3(0.16,0.95,0.90), vec3(0.72,0.52,1.00), uThink), vec3(1.00,0.78,0.42), uSpeak);
  vec3 c2 = mix(mix(vec3(0.24,0.56,1.00), vec3(0.98,0.38,0.92), uThink), vec3(1.00,0.36,0.66), uSpeak);
  vec3 c3 = mix(mix(vec3(0.52,0.30,1.00), vec3(0.26,0.42,1.00), uThink), vec3(0.54,0.34,1.00), uSpeak);
  vec3 deep = mix(vec3(0.012,0.012,0.105), vec3(0.090,0.008,0.110), uSpeak);

  float edge = noise(vec3(cos(ang)*1.7, sin(ang)*1.7, uT*0.9)) - 0.5;
  float R = max(uR*uBirth*(1.0 + edge*(0.020 + uAmp*(0.045 + 0.075*uSpeak))*(1.0 - uCalm)), 0.001);
  float inside = 1.0 - smoothstep(R - px*1.1, R + px*1.1, r);

  vec3 col = vec3(0.0);
  if (inside > 0.0) {
    vec2 q = p / R;
    float rr = min(dot(q,q), 1.0), z = sqrt(1.0 - rr);
    vec3 n = vec3(q, z);
    /* the glass body: night at the base, violet light gathering toward the top */
    col = mix(deep, c3*0.34, smoothstep(-0.7, 1.30, q.y*0.75 - q.x*0.40));
    /* slow clouds of light turning inside */
    vec3 s = n; s.xz = rot(uT*0.31)*s.xz; s.xy = rot(uT*0.17)*s.xy;
    float f = fbm(s*1.55 + vec3(0.0, uT*0.22, -uT*0.15));
    float g = fbm(s*2.20 + f*1.9 + vec3(-uT*0.19, 0.0, uT*0.12));
    col += c2 * smoothstep(0.50, 0.80, g) * 0.62;
    col += c1 * smoothstep(0.57, 0.86, f) * 0.55;
    /* threads of light: bright on the near side, faint on the far side, seen through the glass */
    float amp = 0.085 + uAmp*(0.17 + 0.24*uSpeak) - uThink*0.045;
    float w = 0.026 + uAmp*0.018;
    vec3 far = vec3(q, -z);
    float t0 = thread(n, 0.0, amp, w), t1 = thread(n, 1.0, amp*1.2, w), t2 = thread(n, 2.0, amp*0.8, w*0.7);
    col += c1*t0*1.35 + c1*thread(far, 0.0, amp, w*2.2)*0.30;
    col += c2*t1*1.20 + c2*thread(far, 1.0, amp*1.2, w*2.2)*0.28;
    col += mix(c3, vec3(1.0), 0.45)*t2*0.95 + c3*thread(far, 2.0, amp*0.8, w*2.0)*0.30;
    col += vec3(1.0) * (max(t0 - 0.62, 0.0) + max(t1 - 0.62, 0.0) + max(t2 - 0.62, 0.0)) * 0.9;   // white hot where a thread is brightest
    /* a heart of light that beats with the voice */
    float heart = exp(-dot(q,q)*(11.0 - 4.0*uAmp));
    col += mix(vec3(0.36,0.78,1.0), vec3(1.0,0.72,0.36), uSpeak) * heart * (0.34 + 1.15*uAmp) + vec3(1.0) * heart*heart * (0.10 + 0.50*uAmp);
    col *= 1.0 - 0.34*smoothstep(0.45, 1.0, rr)*(1.0 - smoothstep(0.88, 1.0, rr));
    /* the rim: thin film colour, like a pearl */
    float fres = pow(1.0 - z, 2.4);
    vec3 film = 0.60 + 0.40*cos(6.2831853*(vec3(0.00,0.34,0.66) + ang*0.15915 + uT*0.05 + fres*0.6));
    col += mix(film, c1, 0.42) * fres * (1.05 + 0.7*uAmp);
    col += c2 * fres * smoothstep(0.15, 1.0, -q.y) * 0.8;
    col = vec3(1.0) - exp(-col*1.70);
    col = clamp(mix(vec3(dot(col, vec3(0.299,0.587,0.114))), col, 1.24), 0.0, 1.0);   // keep the colours rich
    col *= 1.0 - 0.38*uRest;
    /* glass shine */
    vec2 h = rot(-0.55)*(q - vec2(-0.36, 0.52)); h.y *= 2.3;
    col += vec3(0.94,0.97,1.0) * exp(-dot(h,h)*19.0) * 0.44;
    vec2 h2 = q - vec2(-0.50, 0.40); col += vec3(1.0)*exp(-dot(h2,h2)*520.0)*0.62;
  }

  /* the aura around it */
  float dd = max(r - R, 0.0);
  float glow = exp(-dd*13.0)*0.66 + exp(-dd*3.4)*0.34;
  glow *= (0.80 + uAmp*0.85 + uSpeak*0.20) * (1.0 - uRest*0.55) * min(uBirth, 1.0);
  vec3 aura = mix(c3, c2, 0.5 + 0.5*sin(ang*2.0 + uT*0.8));
  aura = mix(aura, c1, 0.5 + 0.5*sin(ang - uT*0.55 + 2.0));
  /* rings travel out while it speaks */
  float ring = 0.0;
  for (int i = 0; i < 2; i++) {
    float ph = fract(uT*0.40 + float(i)*0.5);
    float rd = (dd - 0.02 - ph*0.30)*42.0;
    ring += exp(-rd*rd) * (1.0 - ph)*(1.0 - ph);
  }
  ring *= uSpeak*(0.14 + uAmp*0.70)*(1.0 - uCalm)*step(px, dd);
  /* arriving: a ring of light opens out */
  float fl = (r - uR*(0.30 + 1.40*min(uBirth, 1.0)))*17.0;
  ring += exp(-fl*fl) * max(1.0 - uBirth, 0.0) * 0.9 * min(uBirth*6.0, 1.0);
  float fade = 1.0 - smoothstep(0.70, 1.0, r);
  float a = clamp((glow + ring)*fade, 0.0, 1.0);
  vec3 halo = mix(aura, vec3(1.0), clamp(ring*0.5 + exp(-dd*36.0)*0.30, 0.0, 1.0));

  /* motes: small thoughts circling it */
  float m = 0.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float th = uT*(0.42 + 0.07*fi)*(mod(fi,2.0) < 0.5 ? 1.0 : -1.0) + fi*2.4;
    vec2 o = rot(fi*1.1 + 0.4)*(vec2(cos(th), sin(th)*(0.34 + 0.09*fi)) * uR*(1.20 + 0.06*fi));
    vec2 e = p - o;
    float tw = 0.5 + 0.5*sin(uT*2.1 + fi*3.7);
    m += (exp(-dot(e,e)*6500.0) + 0.22*exp(-dot(e,e)*700.0)) * (0.3 + 0.7*tw) * step(R, length(o));
  }
  m = clamp(m*(0.55 + 0.45*uThink + 0.45*uAmp)*min(uBirth, 1.0)*(1.0 - uRest), 0.0, 1.0) * fade;

  vec3 rgb = col*inside + halo*a*(1.0 - inside);
  float alpha = inside + a*(1.0 - inside);
  rgb = rgb*(1.0 - m) + vec3(0.96,0.97,1.0)*m;
  alpha = alpha*(1.0 - m) + m;
  rgb += (hash(vec3(gl_FragCoord.xy, 3.7)) - 0.5) / 255.0 * alpha;
  gl_FragColor = vec4(rgb, alpha);
}`;

  function glPaint(cv) {
    let gl = null;
    try { gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }); } catch (_) { /* no GPU */ }
    if (!gl) return null;
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG); if (!vs || !fs) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const u = {}; ['uRes', 'uT', 'uAmp', 'uSpeak', 'uThink', 'uRest', 'uBirth', 'uCalm', 'uR'].forEach((n) => { u[n] = gl.getUniformLocation(pr, n); });
    return {
      draw(s) {
        gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(u.uRes, cv.width, cv.height);
        gl.uniform1f(u.uT, s.t); gl.uniform1f(u.uAmp, s.amp); gl.uniform1f(u.uSpeak, s.speak); gl.uniform1f(u.uThink, s.think);
        gl.uniform1f(u.uRest, s.rest); gl.uniform1f(u.uBirth, s.birth); gl.uniform1f(u.uCalm, s.calm); gl.uniform1f(u.uR, s.r);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      free() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    };
  }

  /* a phone without WebGL still gets a sphere of light */
  function flatPaint(cv) {
    const g = cv.getContext('2d'); if (!g) return { draw() {}, free() {} };
    const TONE = { listen: ['#8fe6ff', '#3b6cff', '#0b1a66'], think: ['#c3b0ff', '#6a48f0', '#140e58'], speak: ['#ffd998', '#ff6fa8', '#2a1670'] };
    const disc = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    const radial = (x, y, r0, r1, stops) => { const gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((s) => gr.addColorStop(s[0], s[1])); return gr; };
    return {
      draw(s) {
        const c = TONE[s.speak > 0.5 ? 'speak' : s.think > 0.5 ? 'think' : 'listen'], w = cv.width, m = w / 2, R = Math.max(1, s.r * s.birth * m), t = s.t;
        g.clearRect(0, 0, w, w); g.globalCompositeOperation = 'source-over';
        disc(m, m, m, radial(m, m, R * 0.8, m, [[0, c[1] + '99'], [0.45, c[1] + '2a'], [1, c[1] + '00']]));
        g.save(); g.beginPath(); g.arc(m, m, R, 0, Math.PI * 2); g.clip();
        disc(m, m, R, radial(m - R * 0.3, m - R * 0.35, R * 0.05, R * 1.35, [[0, c[0]], [0.45, c[1]], [1, c[2]]]));
        g.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3; k++) { g.strokeStyle = '#ffffff' + (k ? '40' : '66'); g.lineWidth = R * 0.035; g.beginPath(); g.ellipse(m, m, R * (0.9 - k * 0.18), R * (0.3 + 0.2 * Math.sin(t * 1.4 + k) + s.amp * 0.25), t * (k % 2 ? -0.7 : 0.9) + k * 2.1, 0, Math.PI * 1.5); g.stroke(); }
        g.restore(); g.globalCompositeOperation = 'source-over';
        disc(m - R * 0.34, m - R * 0.42, R * 0.34, radial(m - R * 0.34, m - R * 0.42, 0, R * 0.34, [[0, '#ffffffd0'], [1, '#ffffff00']]));
      },
      free() {}
    };
  }

  /* arrives with a little overshoot */
  const spring = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);

  function make(host, orb) {
    const still = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let cv = d.createElement('canvas'), paint = glPaint(cv);
    if (!paint) { cv = d.createElement('canvas'); paint = flatPaint(cv); }
    cv.setAttribute('aria-hidden', 'true'); orb.replaceChildren(cv);
    const S = { t: 2.4, amp: 0, speak: 0, think: 0, rest: 0, birth: 0, r: RADIUS, calm: still ? 1 : 0 };
    let heard = 0, heardAt = -1e9, last = 0, grow = still ? 1 : 0, going = false, dead = false, seen = false, frames = 0, slow = 0, cap = 2, raf = 0;
    const size = () => { const w = cv.clientWidth || orb.clientWidth || 200, px = Math.round(w * Math.min(cap, root.devicePixelRatio || 1)); if (cv.width !== px) { cv.width = px; cv.height = px; } };
    const free = () => { if (dead) return; dead = true; root.cancelAnimationFrame(raf); paint.free(); };
    function frame(now) {
      if (dead) return;
      if (cv.isConnected) seen = true; else if (seen || !host.isConnected) { free(); return; }
      const dt = last ? Math.min(0.1, Math.max(0, (now - last) / 1000)) : 1 / 60; last = now;
      if (frames % 30 === 0) size();
      if (frames < 90 && dt > 0.034) slow++;
      if (++frames === 90 && slow > 45) { cap = 1.25; size(); }   // a phone that struggles gets a lighter picture
      const mode = orb.dataset.mode || 'listen', k = 1 - Math.exp(-dt * 5);
      S.speak += ((mode === 'speak' ? 1 : 0) - S.speak) * k; S.think += ((mode === 'think' ? 1 : 0) - S.think) * k; S.rest += ((mode === 'idle' ? 1 : 0) - S.rest) * k;
      /* the voice moves it; with no level to follow (a browser that cannot measure the answer) it still talks */
      const hum = 0.045 + 0.035 * Math.sin(S.t * 2.2), talk = mode === 'speak' && now - heardAt > 500 ? 0.38 + 0.3 * Math.sin(S.t * 7.1) * Math.sin(S.t * 2.7) : 0;
      const want = mode === 'idle' ? 0 : Math.max(hum, heard, talk);
      S.amp += (want - S.amp) * (1 - Math.exp(-dt * (want > S.amp ? 22 : 8))); heard *= Math.exp(-dt * 9);
      S.t += dt * (still ? 0.12 : 0.62 + S.think * 1.1 + S.speak * (0.2 + S.amp * 1.3) - S.rest * 0.4);
      grow = going ? Math.max(0, grow - dt / 0.3) : Math.min(1, grow + dt / 0.7);
      S.birth = going ? grow * grow : spring(grow);
      S.r = RADIUS * (1 + (still ? 0 : 0.016 * Math.sin(now / 590)) + S.speak * 0.13 + S.amp * (0.02 + 0.10 * S.speak) - S.think * 0.035 - S.rest * 0.05);
      paint.draw(S);
      raf = root.requestAnimationFrame(frame);
    }
    raf = root.requestAnimationFrame(frame);
    return {
      level: (v) => { heard = Math.max(heard, Math.min(1, v * 6)); heardAt = root.performance.now(); },
      leave: () => { going = true; },
      remove: () => { free(); cv.remove(); }
    };
  }
  root.GenesisOrb = { make };
})(window);
