/* Scene detection: splits a video clip where the picture changes. Runs on this device; frames are read from the clip's own file.
   Samples in timeline time through M.srcAt, so trimmed, sped-up and reversed clips split in the right place. Finds hard cuts, not slow fades. */
(function (root) {
  'use strict';
  const SENS = { low: 45, normal: 30, high: 18 }, STEP = 0.25, MIN_SHOT = 0.6;
  const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };
  /* frame(t) -> pixels. A change is narrowed by halving; steady motion fails the check because no single half holds most of it. */
  async function find(frame, dur, thr, progress) {
    const cuts = []; let t0 = 0, f0 = await frame(0);
    while (t0 < dur - 0.05) {
      const t1 = Math.min(dur - 0.02, t0 + STEP); if (t1 <= t0) break; const f1 = await frame(t1);
      if (diff(f0, f1) > thr) {
        let a = t0, fa = f0, b = t1, fb = f1;
        while (b - a > 0.04) { const m = (a + b) / 2, fm = await frame(m); if (diff(fa, fm) > diff(fm, fb)) { b = m; fb = fm; } else { a = m; fa = fm; } }
        if (diff(fa, fb) > thr && b >= MIN_SHOT && dur - b >= MIN_SHOT && (!cuts.length || b - cuts[cuts.length - 1] >= MIN_SHOT)) cuts.push(b);
      }
      t0 = t1; f0 = f1; if (progress) progress(t0 / dur);
    }
    return cuts;
  }
  const api = { SENS, diff, find };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.EdScenes = api;
  const U = root.EdUI; if (!U || !U.PANELS) return;
  const { h, S, M } = U;
  let busy = false;
  function target() {
    const sel = S.sel && M.findClip(S.p, S.sel); if (sel && sel.c.type === 'video') return sel.c;
    const tr = S.p.tracks.find((t) => t.kind === 'main'); return tr && tr.clips.filter((c) => c.type === 'video').sort((a, b) => b.dur - a.dur)[0];
  }
  async function detect(c, thr, say) {
    const rec = await root.EdStore.getMedia(c.assetId); if (!rec || !rec.blob) throw new Error('The video file is missing');
    const v = document.createElement('video'), url = URL.createObjectURL(rec.blob), cv = document.createElement('canvas'); cv.width = 32; cv.height = 32;
    const x = cv.getContext('2d', { willReadFrequently: true });
    const wait = (ev) => new Promise((ok, no) => { const to = setTimeout(() => no(new Error('This video could not be read')), 8000); v.addEventListener(ev, () => { clearTimeout(to); ok(); }, { once: true }); });
    try {
      v.muted = true; v.playsInline = true; v.preload = 'auto'; const ready = wait('loadeddata'); v.src = url; await ready;
      return await find(async (lt) => {
        const t = Math.max(0, M.srcAt(c, lt)); if (Math.abs(v.currentTime - t) > 0.001) { const s = wait('seeked'); v.currentTime = t; await s; }
        x.drawImage(v, 0, 0, 32, 32); return x.getImageData(0, 0, 32, 32).data;
      }, c.dur, thr, say);
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  }
  U.PANELS.scenes = {
    title: () => 'Scenes',
    build(body) {
      const c = target(), msg = h('small', { class: 'mut', role: 'status', 'data-ctl': 'scenes-msg' }, c ? 'Splits your video where the picture changes. It finds sharp changes, not slow fades.' : 'Add a video first.');
      const row = h('div', { class: 'chips' });
      [['low', 'Big changes only'], ['normal', 'Normal'], ['high', 'Small changes too']].forEach(([id, label]) => {
        const b = h('button', { class: 'chip', 'data-scenes': id, onclick: async () => {
          if (busy) return; busy = true; const p = S.p;
          try {
            const cuts = await detect(c, SENS[id], (k) => { msg.textContent = 'Looking… ' + Math.round(k * 100) + '%'; });
            if (S.p !== p || !M.findClip(p, c.id)) return;                       /* project or clip changed while looking */
            const now = M.findClip(p, c.id).c, start = now.start;
            if (cuts.length) U.edit(() => { cuts.slice().reverse().forEach((t) => M.splitAt(p, c.id, start + t)); });
            msg.textContent = cuts.length ? 'Split into ' + (cuts.length + 1) + ' shots. Undo puts it back.' : 'No scene changes found.';
            U.toast(msg.textContent);
          } catch (e) { msg.textContent = e.message || 'Scene detection failed'; }
          finally { busy = false; }
        } }, label); b.disabled = !c; row.append(b);
      });
      body.append(msg, row);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
