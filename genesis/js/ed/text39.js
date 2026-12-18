/* Step 3.9: F278 image or video fill inside text, F292 vertical text, F309 text tracking to a subject, F299 template pack (540).
   Everything draws inside EdEngine.prototype._text, so the preview and the MP4 export are the same pixels.
   Clip data:  c.text.fill = { clip, area:'stage'|'box' }   (the fill source is another clip; it is marked fillHidden so it is not drawn by itself)
               c.text.vert = 'stack' | 'turn'
               c.ttrack = { target, pts:[{t,dx,dy,s}] }      (canvas fractions, t relative to the text clip) */
(function (root) {
  'use strict';
  const L = root.EdText39, M = root.EdModel, E = root.EdEngine, U = root.EdUI, G = root.EdMaskGeom, C = root.EdM36Core;
  if (!L || !M || !E) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function install(Eng) {
    const P = Eng.prototype, origText = P._text, origLayer = P._layer; if (origText.__t39) return;
    const baseDraw = (eng, c, t) => {
      const T = c.text, x = eng.x, w = eng.w, h = eng.h, lt = t - c.start;
      if (!T || !T.vert || T.gfx) return origText.call(eng, c, t);
      const px = M.propAt(c, 'x', lt), py = M.propAt(c, 'y', lt), cx = w / 2 + px * w, cy = h / 2 + py * h;
      if (T.vert === 'turn') {
        x.save(); x.translate(cx, cy); x.rotate(Math.PI / 2); x.translate(-cx, -cy);
        try { origText.call(eng, c, t); } finally { x.restore(); } const b = eng.boxes[c.id]; if (b) b.r = (b.r || 0) + 90; return;
      }
      const cols = L.columns(T.str, T.vdir), pitch = L.columnPitch(T.size, T.lineH) * w / 360, rot = (M.propAt(c, 'r', lt)) * Math.PI / 180, s = M.propAt(c, 's', lt);
      let u = null;
      cols.forEach((k) => {
        const c2 = Object.assign({}, c, { text: Object.assign({}, T, { str: k.str, vert: null, align: 'center', boxW: 1 }) }), off = k.off * pitch;
        x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(s, s); x.translate(off, 0); x.scale(1 / s, 1 / s); x.rotate(-rot); x.translate(-cx, -cy);
        try { origText.call(eng, c2, t); } finally { x.restore(); }
        const b = eng.boxes[c.id]; if (b) { const ox = Math.cos(rot) * off * s, oy = Math.sin(rot) * off * s; const bb = { l: b.cx + ox - b.w / 2, r: b.cx + ox + b.w / 2, t: b.cy + oy - b.h / 2, b: b.cy + oy + b.h / 2 }; u = u ? { l: Math.min(u.l, bb.l), r: Math.max(u.r, bb.r), t: Math.min(u.t, bb.t), b: Math.max(u.b, bb.b), rot: b.r } : Object.assign(bb, { rot: b.r }); }
      });
      if (u) eng.boxes[c.id] = { cx: (u.l + u.r) / 2, cy: (u.t + u.b) / 2, w: u.r - u.l, h: u.b - u.t, r: u.rot || 0 };
    };
    const trackedDraw = (eng, c, t) => {
      const tk = c.ttrack, w = eng.w, h = eng.h; if (!tk || !tk.pts || !tk.pts.length) return baseDraw(eng, c, t);
      const r = L.trackAt(tk.pts, t - c.start), x = eng.x; x.save(); x.translate(r.dx * w, r.dy * h);
      try { baseDraw(eng, c, t); } finally { x.restore(); } const b = eng.boxes[c.id]; if (b) { b.cx += r.dx * w; b.cy += r.dy * h; }
    };
    const fn = function (c, t) {
      const f = c.text && c.text.fill; const fc = f && f.clip ? (M.findClip(this.p, f.clip) || {}).c : null;
      if (!fc || t < fc.start || t >= fc.start + fc.dur || (fc.type !== 'video' && fc.type !== 'image')) return trackedDraw(this, c, t);
      const src = this._src(fc, t); if (!src) return trackedDraw(this, c, t);
      const w = this.w, h = this.h, sc = this._t39 && this._t39.width === w && this._t39.height === h ? this._t39 : (this._t39 = Object.assign(root.document.createElement('canvas'), { width: w, height: h })), sx = sc.getContext('2d');
      sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalAlpha = 1; sx.globalCompositeOperation = 'source-over'; sx.filter = 'none'; sx.clearRect(0, 0, w, h);
      const main = this.x; this.x = sx; try { trackedDraw(this, c, t); } finally { this.x = main; }
      const b = this.boxes[c.id], sw = src.videoWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.naturalHeight || src.height; if (!sw || !sh) { main.drawImage(sc, 0, 0); return; }
      const area = f.area === 'box' && b ? { x: b.cx - b.w / 2, y: b.cy - b.h / 2, w: b.w, h: b.h } : { x: 0, y: 0, w, h }, k = Math.max(area.w / sw, area.h / sh);
      sx.globalCompositeOperation = 'source-in'; sx.drawImage(src, area.x + (area.w - sw * k) / 2, area.y + (area.h - sh * k) / 2, sw * k, sh * k); sx.globalCompositeOperation = 'source-over';
      main.save(); main.setTransform(1, 0, 0, 1, 0, 0); main.globalAlpha = 1; main.globalCompositeOperation = 'source-over'; main.filter = 'none'; main.drawImage(sc, 0, 0); main.restore();
    };
    fn.__t39 = true; P._text = fn;
    const lay = function (c, t, Lr) { if (c.fillHidden) return false; return origLayer.call(this, c, t, Lr); }; lay.__t39 = true; P._layer = lay;
  }
  install(E);

  /* ---------- tracking ---------- */
  async function trackText(c, targetId, onProgress) {
    const eng = U.S.eng, p = U.S.p, f = targetId ? M.findClip(p, targetId) : null; let target = f && f.c;
    if (!target) { let best = 0; p.tracks.forEach((tr) => tr.clips.forEach((k) => { if (k.type !== 'video' || k.fillHidden) return; const ov = Math.min(k.start + k.dur, c.start + c.dur) - Math.max(k.start, c.start); if (ov > best) { best = ov; target = k; } })); }
    if (!target) throw new Error('There is no video under this text to follow');
    const a = eng.assets[target.assetId]; if (!a || !a.url) throw new Error('Could not read that video');
    const t0 = Math.max(c.start, target.start), t1 = Math.min(c.start + c.dur, target.start + target.dur); if (t1 - t0 < 0.2) throw new Error('The text and the video barely overlap');
    const prev = eng.t; await eng.seek(t0); const box = eng.boxes[target.id]; if (!box) throw new Error('Move the playhead onto the video and try again');
    const lt0 = t0 - c.start, cx = eng.w / 2 + M.propAt(c, 'x', lt0) * eng.w, cy = eng.h / 2 + M.propAt(c, 'y', lt0) * eng.h, crop = M.cropOf(target), uv = G.canvasToSource(box, target.tf, crop, cx, cy) || { u: 0.5, v: 0.5 };
    const el = root.document.createElement('video'); el.muted = true; el.preload = 'auto'; el.playsInline = true; el.src = a.url;
    await new Promise((res, rej) => { el.onloadeddata = res; el.onerror = () => rej(new Error('Could not read the video')); setTimeout(() => rej(new Error('The video took too long to open')), 15000); });
    const vw = el.videoWidth, vh = el.videoHeight, k = Math.min(1, 160 / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k), cv = root.document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d', { willReadFrequently: true }), step = Math.max(0.1, (t1 - t0) / 150), n = Math.floor((t1 - t0) / step) + 1, frames = [];
    for (let i = 0; i < n; i++) {
      const lt = Math.min(target.dur - 0.001, t0 + i * step - target.start); el.currentTime = M.srcAt(target, lt);
      await new Promise((res) => { let d = false; const g = () => { if (!d) { d = true; res(); } }; el.onseeked = g; setTimeout(g, 2500); });
      x.drawImage(el, 0, 0, w, h); frames.push(C.gray(x.getImageData(0, 0, w, h).data, w, h)); if (onProgress) onProgress((i + 1) / n); if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0));
    }
    el.removeAttribute('src'); el.load();
    const bs = Math.max(16, 0.3 * Math.min(w, h)), region = { x: clamp(uv.u * w - bs / 2, 0, w - bs), y: clamp(uv.v * h - bs / 2, 0, h - bs), w: bs, h: bs }, res = C.trackBox(frames, w, h, region);
    let hold = { dx: 0, dy: 0 }; const pts = res.map((r, i) => { const cc = L.toCanvas(r, w, h, box, crop, !!target.tf.fx, !!target.tf.fy, eng.w, eng.h); if (r.conf < 0.25) return Object.assign({ t: Math.round((t0 + i * step - c.start) * 1000) / 1000, s: 1 }, hold, { lost: true }); hold = cc; return { t: Math.round((t0 + i * step - c.start) * 1000) / 1000, dx: Math.round(cc.dx * 10000) / 10000, dy: Math.round(cc.dy * 10000) / 10000, s: 1 }; });
    await eng.seek(prev); const lost = pts.filter((q) => q.lost).length / pts.length; pts.forEach((q) => { delete q.lost; }); return { target: target.id, pts, lost };
  }

  const api = { install, trackText };
  root.EdText39Engine = api;
  if (!U || !U.hooks || !U.PANELS) return;
  const S = U.S, h = U.h, edit = U.edit, toast = U.toast, st = { busy: 0, q: '', cat: 'All', n: 48 };
  const chip = (label, on, fn, extra) => h('button', Object.assign({ class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: fn }, extra || {}), label);
  const sect = (t) => h('div', { class: 'sect' }, t), note = (t) => h('p', { class: 'mut small' }, t);
  const textClip = () => { const f = U.selClip(); return f && f.c.type === 'text' ? f.c : null; };

  U.hooks.clipActions.push((c, out) => { if (c.type === 'text') out.push(['text39', 'Fill, vertical & track', 'text']); });
  U.PANELS.text39 = {
    title: 'Fill, vertical & track', keep: true, needsSel: true,
    build(body) {
      const c = textClip(); if (!c) { body.append(h('p', { class: 'empty' }, 'Select a text clip first.')); return; }
      const T = c.text, fill = T.fill || null, again = () => U.renderSheet();
      const cands = []; S.p.tracks.forEach((tr) => tr.clips.forEach((k) => { if ((k.type === 'video' || k.type === 'image') && k.start < c.start + c.dur && k.start + k.dur > c.start) cands.push(k); }));
      const nm = (k) => { const a = S.eng.assets[k.assetId] || (S.p.assets && S.p.assets[k.assetId]) || {}; return (k.type === 'video' ? 'Video: ' : 'Photo: ') + (a.name || 'clip'); };
      const setFill = (k, area) => edit(() => {
        S.p.tracks.forEach((tr) => tr.clips.forEach((q) => { if (q.fillHidden && (!k || q.id !== k.id)) { delete q.fillHidden; if (q.fillMuted) { q.muted = false; delete q.fillMuted; } } }));
        if (!k) { delete T.fill; return; } T.fill = { clip: k.id, area: area || (fill && fill.area) || 'stage' }; k.fillHidden = true; if (k.type === 'video' && !k.muted) { k.muted = true; k.fillMuted = true; }
      });
      body.append(sect('Picture or video inside the letters'), note('Pick a photo or video clip that plays at the same time as this text. The letters become a window onto it. That clip is hidden from the picture and its sound is muted. Put it on an overlay track.'),
        h('div', { class: 'chips', 'data-box': 't39-fill' }, chip('None', !fill, () => { setFill(null); again(); }), cands.map((k) => chip(nm(k), fill && fill.clip === k.id, () => { setFill(k); again(); }, { 'data-fill': k.id }))));
      if (!cands.length) body.append(note('No photo or video overlaps this text yet. Add one to the timeline first.'));
      if (fill) body.append(h('div', { class: 'chips' }, chip('Fills the whole picture', fill.area !== 'box', () => { edit(() => { T.fill.area = 'stage'; }); again(); }), chip('Fits the text box', fill.area === 'box', () => { edit(() => { T.fill.area = 'box'; }); again(); })));
      body.append(sect('Vertical text'), h('div', { class: 'chips' }, [[null, 'Off'], ['stack', 'Stacked letters'], ['turn', 'Turned']].map((o) => chip(o[1], (T.vert || null) === o[0], () => { edit(() => { if (o[0]) T.vert = o[0]; else delete T.vert; }); again(); }, { 'data-vert': o[0] || 'off' }))),
        note('Stacked puts one letter under the next; each line you type becomes a column (right to left for Chinese, Japanese and Korean). Turned rotates the whole text a quarter turn.'));
      const tk = c.ttrack;
      body.append(sect('Follow a subject'), note('Tracks the part of the video under the text, starting from where the text sits now, and moves the text with it. It follows picture detail, so it works best on a clear, textured subject. If the video clip itself moves or zooms with keyframes, track before animating it.'),
        h('div', { class: 'chips' }, chip(st.busy ? 'Tracking… ' + Math.round(st.busy * 100) + '%' : tk ? 'Track again' : 'Track subject', false, async () => {
          if (st.busy) return; st.busy = 0.01; again();
          try { const r = await trackText(c, tk && tk.target, (p) => { st.busy = Math.max(0.01, p); const b = body.querySelector('[data-act=t39-track]'); if (b) b.textContent = 'Tracking… ' + Math.round(p * 100) + '%'; });
            edit(() => { c.ttrack = { target: r.target, pts: r.pts }; }); toast(r.lost > 0.3 ? 'Tracked, but the subject was lost for part of the clip. Check it, or split the text.' : 'Text now follows the subject.'); }
          catch (e) { toast(e.message || 'Tracking failed'); } finally { st.busy = 0; again(); } }, { 'data-act': 't39-track' }),
          tk ? chip('Clear tracking', false, () => { edit(() => { delete c.ttrack; }); again(); }, { 'data-act': 't39-untrack' }) : null));
    }
  };

  /* ---------- template pack ---------- */
  let ALL = null; const all = () => ALL || (ALL = L.templates());
  U.PANELS.tpl500 = {
    title: () => 'Text templates (' + all().length + ')', keep: true,
    build(body) {
      const cats = ['All'].concat(Array.from(new Set(all().map((t) => t.cat)))), q = st.q.trim().toLowerCase();
      const list = all().filter((t) => (st.cat === 'All' || t.cat === st.cat) && (!q || t.n.toLowerCase().includes(q)));
      const inp = h('input', { type: 'search', placeholder: 'Search styles, fonts or colours', 'aria-label': 'Search templates', value: st.q, class: 'srch' }); inp.addEventListener('input', () => { st.q = inp.value; st.n = 48; const pos = inp.selectionStart; U.renderSheet(); const i2 = U.$('#sheetBody input.srch'); if (i2) { i2.focus(); try { i2.setSelectionRange(pos, pos); } catch (_) { /* ignore */ } } });
      body.append(inp, h('div', { class: 'chips' }, cats.map((k) => chip(k, st.cat === k, () => { st.cat = k; st.n = 48; U.renderSheet(); }, { 'data-cat': k }))), note(list.length + ' templates. Tap one to add it at the playhead, then change the words.'));
      body.append(h('div', { class: 'grid tx', 'data-box': 'tpl500' }, list.slice(0, st.n).map((tp) => {
        const t = tp.t, vert = !!t.vert, prev = h('b', { style: 'color:' + t.color + ';font-family:' + t.font + ';font-size:15px;' + (t.bg ? 'background:' + t.bg + ';padding:2px 8px;border-radius:6px;' : '') + (t.stroke ? '-webkit-text-stroke:1px ' + t.stroke + ';' : '') + (t.glow ? 'text-shadow:0 0 8px ' + t.glow + ';' : '') + (t.italic ? 'font-style:italic;' : '') + (vert ? 'writing-mode:vertical-rl;text-orientation:upright;' : '') + (t.case === 'upper' ? 'text-transform:uppercase;' : '') }, tp.str.length > 16 ? tp.str.slice(0, 15) + '…' : tp.str);
        return h('button', { class: 'tile tp', 'data-tpl': tp.id, title: tp.n, onclick: () => { edit(() => { const c = M.templateClip(S.eng.t, tp); M.addClip(S.p, c); S.sel = c.id; S.sub = 'text'; }); toast('Added "' + tp.n + '"'); } }, prev, h('span', { class: 'mut small' }, tp.cat));
      })));
      if (list.length > st.n) body.append(h('button', { class: 'btn', 'data-act': 'tpl-more', onclick: () => { st.n += 48; U.renderSheet(); } }, 'Show more (' + (list.length - st.n) + ' left)'));
    }
  };
  api.templates = all;
})(typeof window !== 'undefined' ? window : globalThis);
