/* F532 reframe subject choice and smoothing, F543 scene-change detection, F548 script to teleprompter. */
(function (g) {
  'use strict';
  const W = 64, H = 36, SIDES = { auto: [0, 1], left: [0, 0.5], centre: [0.25, 0.75], right: [0.5, 1] };
  /* a, b: RGBA frames of W x H. Share of the picture whose colour moved between histogram bins, 0..1 */
  function sceneScore(a, b) {
    const hist = (d) => { const o = new Array(64).fill(0); for (let i = 0; i < d.length; i += 4) o[(d[i] >> 6) * 16 + (d[i + 1] >> 6) * 4 + (d[i + 2] >> 6)]++; return o; };
    const x = hist(a), y = hist(b); return x.reduce((s, v, i) => s + Math.abs(v - y[i]), 0) / (a.length / 2);
  }
  /* centre of movement between two frames, only inside the chosen side; null when nothing moved */
  function motionPoint(a, b, side) {
    const r = SIDES[side] || SIDES.auto; let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < H; y++) for (let x = Math.floor(r[0] * W); x < Math.ceil(r[1] * W); x++) {
      const i = (y * W + x) * 4, d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      if (d > 40) { sx += (x + 0.5) * d; sy += (y + 0.5) * d; n += d; }
    }
    return n ? { x: sx / n / W, y: sy / n / H } : null;
  }
  /* two-way exponential smoothing (no lag); amount 0..1 */
  function smooth(pts, amount) {
    const k = Math.min(0.95, Math.max(0, amount)), run = (l) => { let p = l[0]; return l.map((q) => (p = { x: p.x * k + q.x * (1 - k), y: p.y * k + q.y * (1 - k) })); };
    return pts.length ? run(run(pts).reverse()).reverse() : [];
  }
  const api = { W, H, sceneScore, motionPoint, smooth }; g.EdSmart = api; if (typeof module !== 'undefined') module.exports = api;

  const U = g.EdUI; if (!U || !U.PANELS) return;
  const { h, S, M, edit, toast } = U;
  async function frames(url, from, to, step) {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
    const wait = (ev) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), 8000); v.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); });
    const ready = wait('loadeddata'); v.src = url; await ready;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true }), out = [];
    for (let t = from; t < to; t += step) { const s = wait('seeked'); v.currentTime = Math.min(t + 0.001, v.duration - 0.05); await s; x.drawImage(v, 0, 0, W, H); out.push({ t, d: x.getImageData(0, 0, W, H).data }); }
    v.removeAttribute('src'); v.load(); return out;
  }
  function target() {
    const f = S.sel && M.findClip(S.p, S.sel), c = f && f.c;
    if (!c || c.type !== 'video' || M.hasCurve(c) || c.rev) { toast('Select a video clip with no speed curve or reverse.'); return null; }
    const e = S.eng.assets[c.assetId]; if (!e || !e.url) { toast('Could not read this clip'); return null; }
    return { c, url: e.url, a: S.p.assets[c.assetId] };
  }
  async function scenes() {
    const k = target(); if (!k) return; const { c } = k; toast('Looking for scene changes…');
    try {
      const l = await frames(k.url, c.in, c.in + c.dur * c.speed, 0.2), times = [];
      for (let i = 1; i < l.length; i++) { const t = c.start + (l[i].t - c.in) / c.speed; if (sceneScore(l[i - 1].d, l[i].d) > 0.5 && t - (times[times.length - 1] || c.start) > 0.5) times.push(t); }
      if (!times.length) { toast('No scene changes found'); return; }
      edit(() => { times.slice().reverse().forEach((t) => M.splitAt(S.p, c.id, t)); }); toast('Split at ' + times.length + ' scene change' + (times.length > 1 ? 's' : ''));
    } catch (_) { toast('Could not analyse this video'); }
  }
  async function reframe(side, amount) {
    const k = target(); if (!k) return; const { c, a } = k; if (!a.w || !a.h) return; toast('Following the subject…');
    try {
      const l = await frames(k.url, c.in, c.in + c.dur * c.speed, 0.5), r = SIDES[side], pts = []; let last = { x: (r[0] + r[1]) / 2, y: 0.5 };
      for (let i = 1; i < l.length; i++) pts.push((last = motionPoint(l[i - 1].d, l[i].d, side) || last));
      const ratio = M.ratioOf(S.p.ratio);
      edit(() => { c.fit = 'fill'; c.tf.s = 1; smooth(pts, amount).forEach((p, i) => { const o = M.reframeOffset(p.x, p.y, a.w / a.h, ratio.w / ratio.h), t = (l[i].t - c.in) / c.speed; M.upsertKf(c, 'x', t, o.x); M.upsertKf(c, 'y', t, o.y); }); });
      toast('Reframed with keyframes. Edit them in Animate.');
    } catch (_) { toast('Could not analyse this video'); }
  }
  U.PANELS.smart = {
    title: () => 'Smart tools', keep: true,
    build(body) {
      const side = h('select', { class: 'txt', 'aria-label': 'Subject' }, Object.keys(SIDES).map((s) => h('option', { value: s }, 'Subject: ' + s)));
      const sm = h('input', { type: 'range', min: 0, max: 0.9, step: 0.05, value: 0.6, 'aria-label': 'Smoothing' });
      const script = h('textarea', { class: 'txt', rows: 6, 'aria-label': 'Script', placeholder: 'Hook:\nMain point:\nExample:\nCall to action:' });
      try { script.value = JSON.parse(localStorage.getItem('vs_prompter') || '{}').text || ''; } catch (_) { /* start empty */ }
      body.append(h('div', { class: 'sect' }, 'Auto-reframe'), side, h('div', null, 'Smoothing', sm), h('button', { class: 'chip', onclick: () => reframe(side.value, +sm.value) }, 'Reframe selected clip'),
        h('div', { class: 'sect' }, 'Scenes'), h('button', { class: 'chip', onclick: scenes }, 'Split at scene changes'),
        h('div', { class: 'sect' }, 'Script'), script, h('button', { class: 'chip', onclick: () => {
          try { const o = JSON.parse(localStorage.getItem('vs_prompter') || '{}'); localStorage.setItem('vs_prompter', JSON.stringify(Object.assign(o, { text: script.value, show: true }))); toast('Sent to the teleprompter. Open Studio to read it.'); } catch (_) { toast('Could not save the script'); }
        } }, 'Send to teleprompter'));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
