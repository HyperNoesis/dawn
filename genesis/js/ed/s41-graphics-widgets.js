/* Step 2.15 F505/F506: timeline-deterministic progress, timer and social/subscribe graphics. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hex = (v, fallback) => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : fallback;

  function progressAt(localTime, duration) {
    const d = Number(duration); if (!(d > 0) || !Number.isFinite(d)) return 0;
    return clamp((Number(localTime) || 0) / d, 0, 1);
  }
  function timerText(localTime, duration) {
    const remain = Math.max(0, Math.ceil((Number(duration) || 0) - (Number(localTime) || 0)));
    const mm = Math.floor(remain / 60), ss = remain % 60;
    return String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
  }
  function cleanGraphic(input) {
    const o = input || {}, kinds = ['progress', 'timer', 'handle', 'subscribe'];
    const kind = kinds.includes(o.kind) ? o.kind : 'progress';
    const duration = clamp(Math.round(Number(o.duration) || 10), 1, 600);
    const fallback = kind === 'subscribe' ? 'Your channel' : '@yourhandle';
    const text = String(o.text == null ? fallback : o.text).trim().slice(0, 60) || fallback;
    return { version: 1, kind, duration, color: hex(o.color, '#d6ad70'), text };
  }
  function graphicBounds(graphic) {
    const kind = graphic && graphic.kind;
    if (kind === 'progress') return { cx: 0.5, cy: 0.37, w: 0.84, h: 0.025 };
    if (kind === 'timer') return { cx: 0.5, cy: 0.32, w: 0.5, h: 0.105 };
    return { cx: 0.5, cy: 0.28, w: 0.72, h: 0.13 };
  }

  function drawGraphic(ctx, graphic, width, height, localTime) {
    if (!ctx || typeof ctx.fillRect !== 'function' || typeof ctx.fillText !== 'function')
      throw new TypeError('A canvas context is required');
    const W = Number(width), H = Number(height);
    if (!(W > 0) || !(H > 0)) throw new TypeError('Canvas dimensions must be positive');
    const g = cleanGraphic(graphic), b = graphicBounds(g);
    if (ctx.save) ctx.save();
    ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (g.kind === 'progress') {
      const bw = W * 0.84, bh = Math.max(6, W * 0.014), bx = -bw / 2, by = H * 0.37 - bh / 2;
      ctx.fillStyle = 'rgba(8,12,18,0.82)'; ctx.fillRect(bx, by, bw, bh);
      const p = progressAt(localTime, g.duration);
      if (p > 0) { ctx.fillStyle = g.color; ctx.fillRect(bx, by, bw * p, bh); }
    } else if (g.kind === 'timer') {
      const bw = W * 0.5, bh = H * 0.105, bx = -bw / 2, by = H * 0.32 - bh / 2;
      ctx.fillStyle = 'rgba(8,12,18,0.9)'; ctx.fillRect(bx, by, bw, bh);
      if (ctx.strokeRect) { ctx.strokeStyle = g.color; ctx.lineWidth = Math.max(2, W * 0.002); ctx.strokeRect(bx, by, bw, bh); }
      ctx.fillStyle = '#ffffff'; ctx.font = '700 ' + Math.round(H * 0.052) + 'px system-ui, sans-serif';
      ctx.fillText(timerText(localTime, g.duration), 0, by + bh / 2);
    } else {
      const bw = W * 0.72, bh = H * 0.13, bx = -bw / 2, by = H * 0.28 - bh / 2;
      const accentW = Math.max(5, W * 0.008), ctaW = Math.min(W * 0.22, 180);
      ctx.fillStyle = 'rgba(8,12,18,0.92)'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = g.color; ctx.fillRect(bx, by, accentW, bh);
      const cta = g.kind === 'subscribe' ? 'SUBSCRIBE' : 'FOLLOW';
      const ctaX = bx + bw - ctaW - W * 0.02, ctaY = by + bh * 0.2, ctaH = bh * 0.6;
      ctx.fillStyle = g.color; ctx.fillRect(ctaX, ctaY, ctaW, ctaH);
      ctx.fillStyle = '#ffffff'; ctx.font = '700 ' + Math.round(H * 0.026) + 'px system-ui, sans-serif';
      ctx.fillText(cta, ctaX + ctaW / 2, ctaY + ctaH / 2);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left';
      const maxTextW = Math.max(20, ctaX - bx - W * 0.06); let label = g.text;
      if (ctx.measureText) while (label.length > 2 && ctx.measureText(label).width > maxTextW) label = label.slice(0, -2) + '…';
      ctx.font = '700 ' + Math.round(H * 0.036) + 'px system-ui, sans-serif';
      ctx.fillText(label, bx + W * 0.035, by + bh / 2);
    }
    if (ctx.restore) ctx.restore();
    return b;
  }

  const API = { progressAt, timerText, cleanGraphic, graphicBounds, drawGraphic };
  root.EdGraphicWidgets = API;
  if (typeof module !== 'undefined') module.exports = API;

  const U = root.EdUI, doc = root.document, M = root.EdModel;
  if (!doc || !U || !M || !U.PANELS || !U.PANELS.sticker || !root.EdEngine) return;
  const panel = U.PANELS.sticker, originalBuild = panel.build;
  if (panel.__s41GraphicsInstalled || typeof originalBuild !== 'function') return;
  panel.__s41GraphicsInstalled = true;

  function selectedGraphic() {
    const f = U.selClip && U.selClip(); return f && f.c && f.c.graphic ? f : null;
  }
  function makeClip(graphic) {
    const S = U.S, c = M.stickerClip(S.eng.t, '');
    c.graphic = cleanGraphic(graphic); c.dur = c.graphic.duration;
    c.tf.x = 0; c.tf.y = 0; c.tf.s = 1;
    U.edit(() => { M.addClip(S.p, c); S.sel = c.id; });
    U.toast('Graphic added to the timeline. Undo removes it.');
  }
  function updateClip(graphic) {
    const f = selectedGraphic(); if (!f) { U.toast('Select a progress, timer or social graphic first'); return; }
    const g = cleanGraphic(Object.assign({}, f.c.graphic, graphic));
    U.edit(() => { f.c.graphic = g; f.c.dur = g.duration; });
    U.toast('Graphic updated');
  }
  function colorInput(value, act) { return U.h('input', { type: 'color', value, 'aria-label': 'Graphic colour', 'data-act': act }); }
  function textInput(value, act, label, max) { return U.h('input', { class: 'txt', type: 'text', value, maxlength: max || 60, placeholder: label, 'aria-label': label, 'data-act': act }); }
  function durationInput(value) { return U.h('input', { class: 'txt', type: 'number', min: 1, max: 600, step: 1, value, 'aria-label': 'Graphic duration in seconds', 'data-act': 'graphic-duration' }); }
  panel.build = function (body) {
    const result = originalBuild.apply(this, arguments);
    if (body.querySelector('[data-act="graphics-widgets"]')) return result;
    const current = selectedGraphic(), g = current ? current.c.graphic : null;
    const duration = durationInput(g ? g.duration : 10), color = colorInput(g ? g.color : '#d6ad70', 'graphic-color');
    const handleText = textInput(g && g.kind === 'handle' ? g.text : '@yourhandle', 'graphic-handle-text', 'Social handle', 60);
    const subscribeText = textInput(g && g.kind === 'subscribe' ? g.text : 'Your channel', 'graphic-subscribe-text', 'Channel name', 60);
    const getGraphic = (kind, text) => cleanGraphic({ kind, duration: duration.value, color: color.value, text });
    const section = U.h('div', { class: 's41-graphics-widgets', 'data-act': 'graphics-widgets' },
      U.h('b', null, 'Timeline graphics'),
      U.h('p', { class: 'mut small' }, 'These graphics follow the project playhead, so scrubbing and export show the same progress or timer state.'),
      U.h('label', { class: 's41-field' }, 'Duration (seconds)', duration),
      U.h('label', { class: 's41-field' }, 'Accent colour', color),
      U.h('div', { class: 'row' },
        U.h('button', { class: 'btn', 'data-act': 'graphic-progress', onclick: () => makeClip(getGraphic('progress')) }, 'Add progress bar'),
        U.h('button', { class: 'btn', 'data-act': 'graphic-timer', onclick: () => makeClip(getGraphic('timer')) }, 'Add countdown timer')),
      U.h('div', { class: 's41-field' }, handleText, U.h('button', { class: 'btn', 'data-act': 'graphic-handle', onclick: () => makeClip(getGraphic('handle', handleText.value)) }, 'Add social handle')),
      U.h('div', { class: 's41-field' }, subscribeText, U.h('button', { class: 'btn', 'data-act': 'graphic-subscribe', onclick: () => makeClip(getGraphic('subscribe', subscribeText.value)) }, 'Add subscribe card')));
    if (current) section.append(U.h('button', { class: 'btn key', 'data-act': 'graphic-update', onclick: () => {
      const kind = g.kind, text = kind === 'handle' ? handleText.value : kind === 'subscribe' ? subscribeText.value : g.text;
      updateClip(getGraphic(kind, text));
    } }, 'Update selected graphic'));
    if (!doc.getElementById('s41-graphics-style')) {
      const style = doc.createElement('style'); style.id = 's41-graphics-style';
      style.textContent = '.s41-graphics-widgets{display:flex;flex-direction:column;gap:9px;padding:12px 0;border-top:1px solid var(--wb-line,rgba(255,255,255,.12));margin-top:10px}.s41-graphics-widgets .s41-field{display:flex;flex-direction:column;gap:5px;font-size:.78rem;color:var(--mut,#aaa)}.s41-graphics-widgets input.txt{min-height:42px;box-sizing:border-box}.s41-graphics-widgets input[type=color]{width:52px;height:40px}.s41-graphics-widgets .row{display:flex;gap:8px;flex-wrap:wrap}.s41-graphics-widgets .btn{min-height:42px;flex:1}';
      doc.head.append(style);
    }
    body.append(section); return result;
  };

  const proto = root.EdEngine.prototype, originalSticker = proto._sticker;
  if (!proto.__s41GraphicsRender && typeof originalSticker === 'function') {
    proto.__s41GraphicsRender = true;
    proto._sticker = function (c, t) {
      if (!c || !c.graphic) return originalSticker.apply(this, arguments);
      const x = this.x, w = this.w, h = this.h, lt = t - c.start, an = this._anim(c, lt);
      const px = M.propAt(c, 'x', lt), py = M.propAt(c, 'y', lt), ps = M.propAt(c, 's', lt) * an.s;
      const pr = M.propAt(c, 'r', lt), po = M.propAt(c, 'o', lt) * an.a;
      const baseX = w / 2 + px * w + an.dx * w, baseY = h / 2 + py * h + an.dy * h;
      const b = graphicBounds(c.graphic), angle = (pr + an.rot) * Math.PI / 180, cs = Math.cos(angle), sn = Math.sin(angle);
      const dx = (b.cx - 0.5) * w * ps, dy = (b.cy - 0.5) * h * ps;
      const cx = baseX + dx * cs - dy * sn, cy = baseY + dx * sn + dy * cs;
      const bw = (b.w * w * Math.abs(cs) + b.h * h * Math.abs(sn)) * ps;
      const bh = (b.w * w * Math.abs(sn) + b.h * h * Math.abs(cs)) * ps;
      x.save(); x.translate(baseX, baseY); x.rotate(angle); x.scale(ps, ps); x.globalAlpha = clamp(po, 0, 1);
      drawGraphic(x, c.graphic, w, h, lt); x.restore();
      this.boxes[c.id] = { cx, cy, w: Math.max(24, bw), h: Math.max(24, bh), r: pr + an.rot };
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
