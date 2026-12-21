/* Step 4.10 F507: charts and data graphics. Type or paste "label, number" rows, pick bar, row bars, line, pie or donut, and the chart is
   drawn on this device into a picture that sits on an overlay track like any sticker. The numbers stay on the clip (c.chart),
   so Update chart redraws it later. The picture is still: no animated growth yet. Maths and checks: s60-chart-logic.js. */
(function (root) {
  'use strict';
  const C = root.EdChartLogic, U = root.EdUI; if (!C) return;
  const W = 1200, H = 900, FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const THEMES = { dark: { bg: '#15161b', fg: '#f4f1ea', mute: '#9a9aa6', grid: 'rgba(255,255,255,.10)' }, light: { bg: '#ffffff', fg: '#17181c', mute: '#6b6e78', grid: 'rgba(0,0,0,.10)' }, clear: { bg: null, fg: '#ffffff', mute: '#e6e6ee', grid: 'rgba(255,255,255,.28)', shadow: true } };

  function fit(ctx, text, maxW, size, weight) {                      /* shrinks a label to fit, then cuts it with … */
    let s = size; ctx.font = weight + ' ' + s + 'px ' + FONT;
    while (ctx.measureText(text).width > maxW && s > size * 0.6) { s -= 2; ctx.font = weight + ' ' + s + 'px ' + FONT; }
    let t = text; while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -1);
    return { text: t === text ? text : t.replace(/\s+$/, '') + '…', size: s };
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function txt(ctx, s, x, y, o) { ctx.save(); ctx.font = (o.weight || 500) + ' ' + o.size + 'px ' + FONT; ctx.fillStyle = o.color; ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.base || 'alphabetic'; if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 8; } ctx.fillText(s, x, y); ctx.restore(); }

  /* Draws the chart onto canvas `cv` (any size; drawn at 1200x900 and scaled). Returns { ok, error }. */
  function draw(cv, spec) {
    const v = C.validate(spec); const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    if (!v.ok) return v;
    ctx.save(); ctx.scale(cv.width / W, cv.height / H);
    const th = THEMES[spec.theme] || THEMES.dark, pts = spec.points, n = pts.length, pie = spec.kind === 'pie' || spec.kind === 'donut', cols = C.palette(spec.color, pie ? n : 1);
    if (th.bg) { rr(ctx, 0, 0, W, H, 44); ctx.fillStyle = th.bg; ctx.fill(); }
    let top = 60;
    if (spec.title) { { const f = fit(ctx, spec.title, W - 120, 56, 700); txt(ctx, f.text, 60, 110, { size: f.size, weight: 700, color: th.fg, shadow: th.shadow }); } top = 150; }
    const tx = (s, x, y, size, color, align, weight) => txt(ctx, s, x, y, { size, color, align, weight, shadow: th.shadow });
    const fx = (s, maxW, size, weight, x, y, color, align) => { const f = fit(ctx, s, maxW, size, weight); tx(f.text, x, y, f.size, color, align, weight); };
    if (pie) {
      const sl = C.slices(pts), cx = 330, cy = top + (H - top - 40) / 2, R = Math.min(280, (H - top - 80) / 2), hole = spec.kind === 'donut' ? R * 0.58 : 0, off = -Math.PI / 2;
      sl.forEach((s, i) => { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, s.a0 + off, s.a1 + off); ctx.closePath(); ctx.fillStyle = cols[i]; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = th.bg || 'rgba(0,0,0,.35)'; ctx.stroke(); });
      if (hole) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(cx, cy, hole, 0, 7); ctx.fill(); ctx.restore(); if (th.bg) { ctx.beginPath(); ctx.arc(cx, cy, hole, 0, 7); ctx.fillStyle = th.bg; ctx.fill(); } tx(C.fmt(pts.reduce((a, p) => a + p.value, 0)), cx, cy + 16, 56, th.fg, 'center', 700); tx('total', cx, cy + 56, 30, th.mute, 'center'); }
      const rowH = Math.min(70, (H - top - 80) / n), ly = cy - rowH * n / 2 + rowH / 2;
      sl.forEach((s, i) => { const y = ly + i * rowH; ctx.fillStyle = cols[i]; rr(ctx, 650, y - 16, 32, 32, 8); ctx.fill(); fx(s.label, 300, 36, 500, 700, y + 12, th.fg, 'left'); tx(Math.round(s.pct * 10) / 10 + '%', W - 60, y + 12, 36, th.mute, 'right', 600); });
      ctx.restore(); return { ok: true };
    }
    const sc = C.niceScale(pts.map((p) => p.value)), col = cols[0];
    if (spec.kind === 'hbar') {
      const lw = 240, box = { x: 60 + lw, y: top, w: W - 60 - lw - 90, h: H - top - 70 }, slot = box.h / n, bh = Math.min(slot * 0.62, 90), X = (val) => box.x + (val - sc.min) / (sc.max - sc.min) * box.w, z = X(0);
      sc.ticks.forEach((t) => { ctx.strokeStyle = th.grid; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(t), box.y); ctx.lineTo(X(t), box.y + box.h); ctx.stroke(); });
      pts.forEach((p, i) => { const y = box.y + slot * i + (slot - bh) / 2, x0 = Math.min(z, X(p.value)), w = Math.abs(X(p.value) - z); ctx.fillStyle = col; rr(ctx, x0, y, Math.max(w, p.value === 0 ? 0 : 2), bh, 10); ctx.fill();
        fx(p.label, lw - 20, 34, 500, box.x - 18, y + bh / 2 + 12, th.fg, 'right'); tx(C.fmt(p.value), p.value < 0 ? x0 - 12 : x0 + w + 12, y + bh / 2 + 12, 34, th.fg, p.value < 0 ? 'right' : 'left', 700); });
      ctx.restore(); return { ok: true };
    }
    const box = { x: 130, y: top + 30, w: W - 130 - 60, h: H - top - 30 - 120 };
    sc.ticks.forEach((t) => { const y = box.y + box.h - (t - sc.min) / (sc.max - sc.min) * box.h; ctx.strokeStyle = t === 0 ? th.mute : th.grid; ctx.lineWidth = t === 0 ? 3 : 2; ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w, y); ctx.stroke(); tx(C.fmt(t), box.x - 16, y + 11, 30, th.mute, 'right'); });
    const slotW = box.w / n, label = (p, cx) => fx(p.label, slotW - 8, 30, 500, cx, box.y + box.h + 56, th.mute, 'center');
    if (spec.kind === 'bar') {
      const g = C.bars(pts, box, sc);
      g.bars.forEach((b, i) => { ctx.fillStyle = col; rr(ctx, b.x, b.y, b.w, b.h, Math.min(14, b.w / 3, b.h / 2 + 0.01)); ctx.fill(); tx(C.fmt(b.v), b.x + b.w / 2, b.v < 0 ? b.y + b.h + 40 : b.y - 14, 34, th.fg, 'center', 700); label(pts[i], b.x + b.w / 2); });
    } else {
      const g = C.line(pts, { x: box.x + slotW / 2, y: box.y, w: box.w - slotW, h: box.h }, sc);
      ctx.beginPath(); g.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.lineTo(g.pts[n - 1].x, g.zero); ctx.lineTo(g.pts[0].x, g.zero); ctx.closePath();
      const gr = ctx.createLinearGradient(0, box.y, 0, box.y + box.h); gr.addColorStop(0, col + '66'); gr.addColorStop(1, col + '00'); ctx.fillStyle = gr; ctx.fill();
      ctx.beginPath(); g.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
      g.pts.forEach((p, i) => { ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, 7); ctx.fillStyle = th.bg || '#000'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = col; ctx.stroke(); if (n <= 8) tx(C.fmt(p.v), p.x, p.y - 28, 32, th.fg, 'center', 700); label(pts[i], p.x); });
    }
    ctx.restore(); return { ok: true };
  }
  const api = { draw, THEMES }; root.EdChart = api; if (typeof module !== 'undefined') module.exports = api;
  if (!U || !U.PANELS) return;

  const { h, S, M, toast } = U, SAMPLE = 'Mon, 12\nTue, 18\nWed, 9\nThu, 24\nFri, 30';
  let draft = null;                                                    /* kept while the panel is redrawn, so typing is not lost */
  const brandColour = () => { try { const b = root.EdBrands.brands(localStorage); return JSON.parse(localStorage.getItem(b.kitKey(b.active())) || '{}').color; } catch (_) { return null; } };
  const ids = () => { const l = []; S.p.tracks.forEach((t) => t.clips.forEach((c) => l.push(c.id))); return l; };
  const blobOf = (spec) => new Promise((ok) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; draw(cv, spec); cv.toBlob(ok, 'image/png'); });

  async function place(spec, replaceId) {
    const blob = await blobOf(spec); if (!blob) { toast('Could not draw the chart'); return; }
    const had = new Set(ids()), name = (spec.title || 'Chart') + '.png';
    await U.importBlobs([{ blob, name }], { overlay: true }); const id = ids().find((i) => !had.has(i)); if (!id) return;
    const nf = M.findClip(S.p, id); if (!nf) return;
    if (replaceId && root.EdBrand && root.EdBrand.replaceSource(S.p, replaceId, id)) { const of = M.findClip(S.p, replaceId); if (of) { of.c.chart = JSON.parse(JSON.stringify(spec)); of.c.label = spec.title || 'Chart'; } }
    else { nf.c.tf.s = 0.9; nf.c.tf.x = 0; nf.c.tf.y = 0; nf.c.dur = 5; nf.c.chart = JSON.parse(JSON.stringify(spec)); nf.c.label = spec.title || 'Chart'; }
    U.changed();
  }

  U.PANELS.chart = {
    title: () => 'Chart', keep: true,
    build(body) {
      const sel = S.sel && M.findClip(S.p, S.sel), cur = sel && sel.c.chart;
      const st = draft && !cur ? draft : cur ? { kind: cur.kind, theme: cur.theme, color: cur.color, title: cur.title || '', text: cur.points.map((p) => p.label + ', ' + p.value).join('\n') } : { kind: 'bar', theme: 'dark', color: brandColour() || '#d6ad70', title: '', text: SAMPLE };
      draft = st;
      const area = h('textarea', { class: 'txt', rows: 6, 'aria-label': 'Chart rows', 'data-ctl': 'chart-rows', placeholder: 'One row per line: label, number', oninput: () => { st.text = area.value; redraw(); } }); area.value = st.text;
      const title = h('input', { class: 'txt', type: 'text', placeholder: 'Title (optional)', 'aria-label': 'Chart title', maxlength: 60, value: st.title, oninput: () => { st.title = title.value; redraw(); } });
      const col = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(st.color) ? st.color : '#d6ad70', 'aria-label': 'Chart colour', onchange: () => { st.color = col.value; redraw(); } });
      const cv = h('canvas', { width: 600, height: 450, 'data-ctl': 'chart-preview', style: 'width:100%;max-width:420px;border-radius:12px;background:#222' }), msg = h('small', { class: 'mut', role: 'status', 'data-ctl': 'chart-msg' });
      const chips = (list, key, label) => list.map(([v, t]) => h('button', { class: 'chip' + (st[key] === v ? ' on' : ''), 'aria-pressed': st[key] === v, ['data-' + key]: v, onclick: () => { st[key] = v; U.renderSheet(); } }, t));
      function spec() { const r = C.parse(st.text); return { kind: st.kind, theme: st.theme, color: col.value, title: st.title.trim(), points: r.points, _bad: r.bad }; }
      let add, upd;
      function redraw() {
        const s = spec(), r = draw(cv, s), ok = r.ok && !s._bad.length;
        msg.textContent = !r.ok ? r.error : s._bad.length ? 'Line ' + s._bad.join(', ') + ' could not be read. Use "label, number".' : '';
        if (add) add.disabled = !ok; if (upd) upd.disabled = !ok;
      }
      const go = (replaceId) => async () => { const s = spec(); delete s._bad; draft = null; await place(s, replaceId); };
      add = h('button', { class: 'btn key', 'data-act': 'chart-add', onclick: go(null) }, 'Add chart');
      const kids = [h('div', { class: 'sect' }, 'Rows'), area, h('div', { class: 'sect' }, 'Type'), h('div', { class: 'chips' }, chips([['bar', 'Bars'], ['hbar', 'Rows'], ['line', 'Line'], ['pie', 'Pie'], ['donut', 'Donut']], 'kind')), h('div', { class: 'sect' }, 'Look'), h('div', { class: 'chips' }, chips([['dark', 'Dark card'], ['light', 'Light card'], ['clear', 'No card']], 'theme').concat([col])), title, cv, msg];
      if (cur && sel) { upd = h('button', { class: 'btn key', 'data-act': 'chart-update', onclick: go(sel.c.id) }, 'Update this chart'); kids.push(h('div', { class: 'mbtns' }, upd, h('button', { class: 'btn', onclick: go(null) }, 'Add as new'))); }
      else kids.push(h('div', { class: 'mbtns' }, add));
      body.append(...kids); redraw();
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
