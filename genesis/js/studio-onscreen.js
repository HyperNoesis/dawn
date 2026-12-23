/* Studio extras borrowed from the Editor: a chart on screen, tap reactions and a talk timer bar.
   Drawn as layers on the graphics overlay (js/graphics.js), so they are in the recording and the live stream. */
(function (root) {
  'use strict';
  const G = root.VS && root.VS.Graphics, C = root.EdChartLogic, Ch = root.EdChart, doc = root.document;
  if (!G || !G.layers || !doc) return;
  const W = 960, H = 540, LIFE = 2200, EMOJI = [['👏', 'Clap'], ['🎉', 'Celebrate'], ['❤️', 'Love'], ['🔥', 'Fire'], ['💡', 'Idea']];
  const chart = { cv: doc.createElement('canvas'), shownAt: null, hiddenAt: null };
  chart.cv.width = 600; chart.cv.height = 450;
  let bits = [];
  const bar = { start: null, ms: 0 };

  function drawChart(ctx, now) {
    if (chart.shownAt == null) return false;
    const out = chart.hiddenAt != null ? Math.min(1, (now - chart.hiddenAt) / 300) : 0;
    if (out >= 1) { chart.shownAt = chart.hiddenAt = null; return false; }
    const p = Math.min(1, (now - chart.shownAt) / 450), e = 1 - Math.pow(1 - p, 3), h = H * 0.52, w = h * 4 / 3;
    ctx.save(); ctx.globalAlpha = e * (1 - out); ctx.drawImage(chart.cv, W - w - 28 + (1 - e) * 60, H * 0.17, w, h); ctx.restore();
    return true;
  }
  function drawReactions(ctx, now) {
    bits = bits.filter((b) => now - b.t < LIFE);
    bits.forEach((b) => {
      const k = Math.max(0, (now - b.t) / LIFE);
      ctx.save(); ctx.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3; ctx.font = b.size + 'px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(b.e, b.x + Math.sin(k * 6 + b.phase) * 18, H - 40 - k * H * 0.6); ctx.restore();
    });
    return bits.length > 0;
  }
  function drawBar(ctx, now) {
    if (bar.start == null) return false;
    const k = Math.min(1, (now - bar.start) / bar.ms);
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(0, 0, W, 6);
    ctx.fillStyle = k > 0.9 ? '#ff6b5e' : '#d6ad70'; ctx.fillRect(0, 0, W * k, 6);
    return true;
  }
  G.layers.push({ draw: drawChart }, { draw: drawReactions }, { draw: drawBar, clear: () => { bar.start = null; bits = []; chart.shownAt = chart.hiddenAt = null; } });

  const api = {
    showChart(text, kind, title) {
      const spec = { kind, points: C.parse(text).points, title: String(title || '').slice(0, 60), theme: 'dark', color: G.state.brand.primary };
      const r = Ch.draw(chart.cv, spec);
      if (!r.ok) return r;
      chart.shownAt = performance.now(); chart.hiddenAt = null; G.kick(); return r;
    },
    hideChart() { if (chart.shownAt != null) { chart.hiddenAt = performance.now(); G.kick(); } },
    chartOn: () => chart.shownAt != null && chart.hiddenAt == null,
    react(e) {
      const now = performance.now();
      for (let i = 0; i < 5; i++) bits.push({ e, t: now + i * 90, x: W * 0.78 + Math.random() * W * 0.16, size: 30 + Math.random() * 18, phase: Math.random() * 6 });
      bits = bits.slice(-40); G.kick();
    },
    startBar(minutes) { bar.ms = Math.max(0.5, Math.min(180, +minutes || 5)) * 60000; bar.start = performance.now(); G.kick(); },
    stopBar() { bar.start = null; G.kick(); },
  };
  root.VS.OnScreen = api;

  const at = doc.getElementById('gfxClearAll');
  if (!at || !C || !Ch) return;
  const el = (tag, props, ...kids) => { const n = Object.assign(doc.createElement(tag), props || {}); n.append(...kids); return n; };
  const btn = (label, fn, cls) => el('button', { type: 'button', className: 'btn ' + (cls || 'ghost'), textContent: label, onclick: fn, style: 'min-height:44px;flex:1;' });
  const field = (label, input) => { input.style.width = '100%'; return el('div', { className: 'field' }, el('label', { htmlFor: input.id, textContent: label }), input); };
  const row = (...kids) => el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;' }, ...kids);
  const fold = (title, ...kids) => el('details', {}, el('summary', { textContent: title, style: 'min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:600;' }), ...kids);

  const data = el('textarea', { id: 'osData', rows: 4, placeholder: 'Mon, 12\nTue, 18\nWed, 9' });
  const kind = el('select', { id: 'osKind' }, ...[['bar', 'Bars'], ['hbar', 'Rows'], ['line', 'Line'], ['pie', 'Pie'], ['donut', 'Donut']].map(([v, t]) => el('option', { value: v, textContent: t })));
  const title = el('input', { id: 'osTitle', type: 'text', maxLength: 60 });
  const note = el('p', { className: 'honesty-note' }); note.setAttribute('role', 'status');
  const show = btn('Show chart', () => {
    if (api.chartOn()) { api.hideChart(); show.textContent = 'Show chart'; return; }
    const r = api.showChart(data.value, kind.value, title.value);
    note.textContent = r.ok ? '' : r.error; if (r.ok) show.textContent = 'Hide chart';
  }, 'primary');
  const mins = el('input', { id: 'osMins', type: 'number', min: 0.5, max: 180, step: 0.5, value: 5 });

  at.before(
    fold('Chart on screen', field('One row each: label, number', data), field('Type', kind), field('Title (optional)', title), row(show), note),
    fold('Reactions', row(...EMOJI.map(([e, name]) => { const b = btn(e, () => api.react(e)); b.setAttribute('aria-label', name); return b; }))),
    fold('Talk timer bar', field('Minutes', mins), row(btn('Start', () => api.startBar(mins.value)), btn('Stop', () => api.stopBar()))),
  );
  G.listeners.push(() => { show.textContent = api.chartOn() ? 'Hide chart' : 'Show chart'; });
})(typeof window !== 'undefined' ? window : globalThis);
