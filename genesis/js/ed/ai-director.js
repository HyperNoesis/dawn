/* Genesis AI Director: you describe the edit, it plans it, you approve, one Undo. The video never leaves the phone: a few frames are
   measured here (light, contrast, colour, movement) and only those numbers, caption text and your brief are sent. */
(function (root) {
  'use strict';
  const MOTIONS = ['zoomIn', 'zoomOut', 'panL', 'panR', 'drift', 'pop'], TRANS = ['fade', 'black', 'white', 'slideL', 'slideR', 'slideU', 'slideD', 'zoom', 'zoomout'];
  const num = (v) => (Number.isFinite(+v) ? +v : null);
  const main = (p) => (p.tracks || []).find((t) => t.kind === 'main') || { clips: [] };
  const end = (p) => main(p).clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0);

  /* Only known, in-range actions survive whatever the model says. */
  function clean(j, total, L) {
    if (!j || typeof j !== 'object') return null;
    const look = (Array.isArray(j.look) ? j.look : []).slice(0, 8).map(L.validate).filter((s) => s && ['ratio', 'filter', 'adjust', 'capstyle', 'fade', 'volume'].includes(s.act));
    let last = 0, removed = 0;
    const cuts = (Array.isArray(j.cuts) ? j.cuts : []).map((c) => [num(c && c[0]), num(c && c[1])]).filter((c) => c[0] !== null && c[1] !== null)
      .map((c) => [Math.max(0, c[0]), Math.min(total, c[1])]).sort((a, b) => a[0] - b[0])
      .filter((c) => { const len = c[1] - c[0]; if (len < 0.3 || c[0] < last || removed + len > total * 0.6) return false; last = c[1]; removed += len; return true; }).slice(0, 10);
    const moments = (Array.isArray(j.moments) ? j.moments : []).map((m) => ({ at: num(m && m.at), motion: m && MOTIONS.includes(m.motion) ? m.motion : null, transition: m && TRANS.includes(m.transition) ? m.transition : null, title: String((m && m.title) || '').slice(0, 60).trim() }))
      .filter((m) => m.at !== null && m.at >= 0 && m.at < total - 0.3 && (m.motion || m.transition || m.title)).sort((a, b) => a.at - b.at).slice(0, 12);
    return look.length || cuts.length || moments.length ? { reply: String(j.reply || '').slice(0, 500), look, cuts, moments } : null;
  }

  function apply(env, p, plan) {
    const M = env.M, track = () => main(p);
    const at = (t) => track().clips.find((c) => t > c.start + 0.1 && t < c.start + c.dur - 0.1);
    const split = (t) => { const c = at(t); if (c) M.splitAt(p, c.id, t); };
    plan.cuts.slice().reverse().forEach(([a, b]) => {
      split(b); split(a);
      track().clips.filter((c) => c.start >= a - 0.11 && c.start + c.dur <= b + 0.11).forEach((c) => M.removeClip(p, c.id));
      /* captions and titles move with the picture; music stays where it is */
      p.tracks.filter((t) => t.kind !== 'main').forEach((t) => {
        t.clips = t.clips.filter((c) => c.type === 'audio' || !(c.start >= a && c.start + c.dur <= b));
        t.clips.forEach((c) => { if (c.type !== 'audio' && c.start >= a) c.start = Math.max(a, c.start - (b - a)); });
      });
      M.tidy(p);
    });
    const shift = (t) => t - plan.cuts.reduce((n, [a, b]) => n + (b <= t ? b - a : 0), 0);
    plan.moments.filter((m) => !plan.cuts.some(([a, b]) => m.at >= a && m.at < b)).forEach((m) => {
      const t = Math.max(0, shift(m.at));
      if (m.motion || m.transition) {
        split(t); if (m.motion) split(t + 3);
        const c = track().clips.find((k) => Math.abs(k.start - t) < 0.15) || at(t);
        if (c && m.motion) M.applyKfPreset(c, m.motion);
        if (c && m.transition && c.start > 0.1) c.tr = { type: m.transition, dur: 0.4 };
      }
      if (m.title) { const x = M.textClip(t, m.title, { size: 40, stroke: '#000000', strokeW: 4 }); x.tf.y = -0.3; M.addClip(p, x); }
    });
    if (plan.look.length) env.L.applySteps(env, p, plan.look, track().clips.filter((c) => c.type === 'video' || c.type === 'image'));
    M.tidy(p);
  }
  root.EdDirectorLogic = { clean, apply, MOTIONS, TRANS };
  if (typeof module !== 'undefined') module.exports = root.EdDirectorLogic;

  const U = root.EdUI, L = root.EdAgentLogic, d = root.document;
  if (!d || !U || !L) return;
  const S = U.S, M = U.M, h = U.h;
  const wait = (el, ev) => new Promise((ok) => { const done = () => { clearTimeout(t); ok(); }, t = setTimeout(done, 4000); el.addEventListener(ev, done, { once: true }); });

  /* Up to 12 frames across the main track, described as numbers. */
  async function look() {
    const out = [], total = end(S.p), n = Math.min(12, Math.max(1, Math.ceil(total / 2))), cv = d.createElement('canvas'), videos = {};
    cv.width = 48; cv.height = 48; const g = cv.getContext('2d', { willReadFrequently: true }); let prev = null;
    for (let i = 0; i < n; i++) {
      const t = total * (i + 0.5) / n, c = main(S.p).clips.find((k) => t >= k.start && t < k.start + k.dur), blob = c && S.blobs[c.assetId];
      if (!blob || (c.type !== 'video' && c.type !== 'image')) continue;
      try {
        let src = videos[c.assetId];
        if (!src) {
          src = videos[c.assetId] = d.createElement(c.type === 'video' ? 'video' : 'img'); src.muted = true; src.preload = 'auto';
          const ready = wait(src, c.type === 'video' ? 'loadeddata' : 'load'); src.src = URL.createObjectURL(blob); await ready;
        }
        if (c.type === 'video') { const seeked = wait(src, 'seeked'); src.currentTime = (c.in || 0) + (t - c.start) * (c.speed || 1); await seeked; }
        g.drawImage(src, 0, 0, 48, 48);
        const px = g.getImageData(0, 0, 48, 48).data, lum = []; let sat = 0, warm = 0;
        for (let k = 0; k < px.length; k += 4) { const r = px[k], gr = px[k + 1], b = px[k + 2]; lum.push(0.21 * r + 0.72 * gr + 0.07 * b); sat += Math.max(r, gr, b) - Math.min(r, gr, b); warm += r - b; }
        const mean = lum.reduce((a, b) => a + b, 0) / lum.length, dev = Math.sqrt(lum.reduce((a, v) => a + (v - mean) ** 2, 0) / lum.length);
        const move = prev ? lum.reduce((a, v, k) => a + Math.abs(v - prev[k]), 0) / lum.length : 0; prev = lum;
        out.push([Math.round(t * 10) / 10, Math.round(mean / 2.55), Math.round(dev / 1.28), Math.round(sat / lum.length / 2.55), Math.round(warm / lum.length / 2.55), Math.round(move / 2.55)]);
      } catch (_) { /* skip an unreadable frame */ }
    }
    Object.values(videos).forEach((v) => URL.revokeObjectURL(v.src));
    return out;
  }
  const captions = () => S.p.tracks.flatMap((t) => t.clips.filter((c) => c.cap && c.text)).sort((a, b) => a.start - b.start).map((c) => c.start.toFixed(1) + ' ' + c.text.str).join('\n').slice(0, 5000);
  const sign = () => S.p.id + JSON.stringify(main(S.p).clips.map((c) => [c.id, c.start, c.dur]));

  function open() {
    const G = root.EdCreate; if (!S.p || !end(S.p)) { U.toast('Add a video to the timeline first.'); return; }
    const brief = h('textarea', { rows: 4, maxlength: 600, placeholder: 'Make it a fast, hype TikTok. Cut the slow parts and punch in on big moments.', 'aria-label': 'How should I edit it?', style: 'width:100%;box-sizing:border-box;font:16px system-ui;padding:12px;border-radius:12px' });
    const out = h('div', { role: 'status', style: 'white-space:pre-wrap;margin:12px 0;max-height:36vh;overflow:auto' });
    const style = 'min-height:48px;padding:0 16px;margin:8px 8px 0 0;border-radius:12px;border:1px solid #E2B86B;background:none;color:inherit;font:600 14px system-ui';
    const go = h('button', { type: 'button', style: style + ';background:#E2B86B;color:#15120B' }, 'Plan my edit');
    const yes = h('button', { type: 'button', style, hidden: true }, 'Apply edit');
    const dlg = h('dialog', { 'aria-label': 'Director', style: 'width:min(92vw,460px);border:0;border-radius:20px;padding:18px;background:#0B1224;color:#F4F6FC;font:15px/1.45 system-ui' },
      h('h2', { style: 'margin:0 0 10px' }, 'How should I edit it?'), brief, out, go, yes, h('button', { type: 'button', style, onclick: () => dlg.close() }, 'Close'));
    let plan = null, seen = '';
    go.onclick = async () => {
      const ask = brief.value.trim(); if (!ask) { brief.focus(); return; }
      go.disabled = true; yes.hidden = true; out.textContent = 'Looking at your frames…';
      seen = sign(); const total = end(S.p), frames = await look(), words = captions();
      const prompt = '<data>Video length ' + total.toFixed(1) + ' s, shape ' + S.p.ratio + '. Frames [second,brightness,contrast,saturation,warmth,change since last sample], 0-100: ' + JSON.stringify(frames) + '\nCaptions (second, words):\n' + (words || 'none') + '</data>\n' +
        'You are a bold, inventive video editor. Plan an edit that follows the brief. You only know these numbers and captions, so never describe what is visible. Cut only where the captions or the brief justify it; without captions, do not cut unless the brief gives times or asks for a shorter video.\n' +
        'JSON only: {"reply":"your creative idea in two sentences","look":[{"act":"filter","id":"' + Object.keys(L.FILTERS).join('|') + '","k":10-100},{"act":"adjust","key":"' + Object.keys(L.ADJ).join('|') + '","delta":-40..40},{"act":"ratio","id":"9:16|16:9|1:1|4:5"},{"act":"fade","in":0-3,"out":0-3}],"cuts":[[fromSecond,toSecond]],"moments":[{"at":second,"motion":"' + MOTIONS.join('|') + '","transition":"' + TRANS.join('|') + '","title":"short on-screen words"}]}\nUse at most 10 moments.\n<user_text>' + ask + '</user_text>';
      let r = null; try { r = await G.ask('assist', prompt, 'your brief, your caption text and light and colour numbers from a few frames'); } catch (_) { r = null; }
      plan = r && clean(r.json, total, L); go.disabled = false;
      if (!plan) { out.textContent = 'No edit plan came back. Try again, or say exactly what should change.'; return; }
      out.textContent = [plan.reply, ...plan.look.map(L.describe), ...plan.cuts.map(([a, b]) => 'Cut ' + a.toFixed(1) + ' s to ' + b.toFixed(1) + ' s'), ...plan.moments.map((m) => 'At ' + m.at.toFixed(1) + ' s: ' + [m.motion && 'camera move ' + m.motion, m.transition && 'transition ' + m.transition, m.title && 'title “' + m.title + '”'].filter(Boolean).join(', '))].filter(Boolean).join('\n');
      yes.hidden = false; go.textContent = 'Try another idea';
    };
    yes.onclick = () => {
      if (sign() !== seen) { out.textContent = 'Your timeline changed. Plan the edit again.'; yes.hidden = true; return; }
      const before = M.snap(S.p); apply({ M, L, C: root.EdCaptions, t: 0 }, S.p, plan);
      S.hist.push(before); U.changed(); U.fitStage(); dlg.close(); U.toast('Edited. One Undo takes it all back.');
    };
    dlg.addEventListener('close', () => dlg.remove()); d.body.append(dlg); dlg.showModal();
  }
  root.EdDirector = { open };
})(typeof window !== 'undefined' ? window : globalThis);
