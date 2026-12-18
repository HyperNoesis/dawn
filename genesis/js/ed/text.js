/* Genesis Editor Pro: text layout and drawing (step 1.12), saved text styles and the bundled fonts.
   The same draw() paints the preview and every exported frame. Shaping of complex scripts is the browser's own. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const COMPLEX = /[֐-ࣿऀ-෿฀-໿က-႟ក-៿יִ-﷿ﹰ-﻿]/;
  const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/, STRONG = /\p{L}/u;
  const isComplex = (s) => COMPLEX.test(s);
  const isRTL = (s) => { for (const ch of String(s)) if (STRONG.test(ch)) return RTL.test(ch); return false; };
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter() : null;
  const graphemes = (s) => (seg ? Array.from(seg.segment(s), (g) => g.segment) : Array.from(s));
  /* F292: keep grapheme clusters intact while stacking them top-to-bottom. */
  function verticalize(s) { return graphemes(String(s || '').replace(/[\r\n]/g, '')).join('\n'); }

  const CASES = [['none', 'As typed'], ['upper', 'UPPER'], ['lower', 'lower'], ['title', 'Title Case']];
  function applyCase(s, mode) {
    s = String(s || '');
    if (mode === 'upper') return s.toLocaleUpperCase();
    if (mode === 'lower') return s.toLocaleLowerCase();
    if (mode === 'title') return s.toLocaleLowerCase().replace(/(^|[\s\-(“"])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase());
    return s;
  }
  /* -> [{ s, end }]; end marks the last line of a paragraph (never justified). Words wider than the box are broken. */
  function wrap(measure, str, maxW) {
    const out = [];
    String(str || '').split('\n').forEach((para) => {
      let line = '';
      para.split(' ').forEach((word) => {
        const test = line ? line + ' ' + word : word;
        if (measure(test) <= maxW) { line = test; return; }
        if (line) out.push({ s: line, end: false });
        line = '';
        if (measure(word) <= maxW) { line = word; return; }
        for (const g of graphemes(word)) { if (line && measure(line + g) > maxW) { out.push({ s: line, end: false }); line = g; } else line += g; }
      });
      out.push({ s: line, end: true });
    });
    return out;
  }
  const rgba = (hex, a) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); return m ? 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + a + ')' : hex; };
  /* '#abc', 'abc', '#aabbcc' -> '#aabbcc', otherwise null (F275) */
  function parseHex(s) { let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(s || '').trim()); if (!m) return null; m = m[1]; if (m.length === 3) m = m.replace(/./g, '$&$&'); return '#' + m.toLowerCase(); }
  const SHADOW = { color: '#000000', op: 0.6, blur: 8, dx: 3, dy: 4 };

  /* F294: per-word and per-letter styles. Spans count letters without spaces, so wrapping never moves them. */
  const inkCount = (s) => graphemes(String(s || '').replace(/\s+/g, '')).length;
  const styleAt = (spans, i) => { let out = null; (spans || []).forEach((s) => { if (i >= s.a && i < s.b) out = Object.assign(out || {}, s); }); return out; };
  /* F317: when each word is sung, in seconds from the clip start. Recorded caption timing wins; else the time is shared by length. */
  function wordTimes(c, str) {
    const ws = String(str).split(/\s+/).filter(Boolean);
    if (c.words && c.words.length === ws.length) return c.words;
    const total = ws.reduce((n, w) => n + w.length, 0) || 1, span = Math.max(0.1, c.dur * 0.92); let at = 0;
    return ws.map((w) => { const t = [at / total * span, (at + w.length) / total * span]; at += w.length; return t; });
  }
  const clock = (s) => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = s % 60, two = (v) => String(v).padStart(2, '0'); return h ? h + ':' + two(m) + ':' + two(r) : m + ':' + two(r); };
  /* F307: what a countdown or scoreboard says at local time lt */
  function gfxText(c, lt) {
    const g = c.text.gfx;
    if (!g) return c.text.str;
    if (g.type === 'countdown') { const from = g.from > 0 ? g.from : Math.ceil(c.dur), v = g.up ? Math.min(from, Math.floor(lt + 1e-6)) : Math.ceil(from - lt - 1e-6); return clock(v); }
    if (g.type === 'scoreboard') return (g.a || 'HOME') + '  ' + (g.as || 0) + ' - ' + (g.bs || 0) + '  ' + (g.b || 'AWAY');
    return c.text.str;
  }
  const mix = (a, b, u) => { const p = (s) => [1, 3, 5].map((i) => parseInt((parseHex(s) || '#ffffff').slice(i, i + 2), 16)), x = p(a), y = p(b); return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * clamp(u, 0, 1))).join(',') + ')'; };

  /* F293: speech, thought, shout and banner shapes around the text box (centre 0,0) */
  function bubblePath(x, kind, w, h, tail) {
    const l = -w / 2, t = -h / 2, sx = /l$/.test(tail) ? -1 : 1, sy = /^t/.test(tail) ? -1 : 1;
    x.beginPath();
    if (kind === 'thought') {
      x.ellipse(0, 0, w * 0.62, h * 0.78, 0, 0, Math.PI * 2);
      [[0.34, 0.92, 0.13], [0.46, 1.2, 0.08]].forEach(([fx, fy, r]) => { const cx = sx * w * fx, cy = sy * h * fy; x.moveTo(cx + h * r, cy); x.arc(cx, cy, h * r, 0, Math.PI * 2); });
    } else if (kind === 'shout') {
      const n = 18; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, r = i % 2 ? 0.66 : 0.86; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * w * r, Math.sin(a) * h * r * 1.25); } x.closePath();
    } else if (kind === 'banner') {
      const e = h * 0.55; x.moveTo(l - e, t); x.lineTo(-l + e, t); x.lineTo(-l + e * 0.45, 0); x.lineTo(-l + e, -t); x.lineTo(l - e, -t); x.lineTo(l - e * 0.45, 0); x.closePath();
    } else { /* speech */
      const r = Math.min(h * 0.32, w * 0.2);
      x.moveTo(l + r, t); x.arcTo(-l, t, -l, -t, r); x.arcTo(-l, -t, l, -t, r); x.arcTo(l, -t, l, t, r); x.arcTo(l, t, -l, t, r); x.closePath();
      const ex = sx * w * 0.2, ey = sy * h / 2; x.moveTo(ex - w * 0.09, ey - sy); x.lineTo(sx * w * 0.36, ey + sy * h * 0.42); x.lineTo(ex + w * 0.09, ey - sy);
    }
  }

  /* F307 ticker: one line that runs across the frame on its own bar */
  function ticker(x, c, o) {
    const T = c.text, w = o.w, k = w / 360, fs = T.size * k, h = fs * 1.7, cy = o.h / 2 + o.py * o.h;
    x.save(); x.globalAlpha = clamp(o.alpha, 0, 1); x.translate(0, cy);
    x.font = (T.italic ? 'italic ' : '') + (T.bold ? '700 ' : '500 ') + fs + 'px ' + T.font; x.textBaseline = 'middle'; x.textAlign = 'left';
    if (T.bg) { x.fillStyle = T.bg; x.globalAlpha *= T.bgOp == null ? 1 : T.bgOp; x.fillRect(0, -h / 2, w, h); x.globalAlpha = clamp(o.alpha, 0, 1); }
    const s = applyCase(T.str, T.case).replace(/\s*\n\s*/g, '  •  '), gap = fs * 2, tw = x.measureText(s).width + gap, speed = ((T.gfx && T.gfx.speed) || 60) * k;
    x.beginPath(); x.rect(0, -h / 2, w, h); x.clip(); x.fillStyle = T.color;
    for (let at = w - o.lt * speed; at < w; at += tw) if (at + tw > 0) x.fillText(s, at, 0);
    for (let at = w - o.lt * speed + tw; at < w; at += tw) x.fillText(s, at, 0);
    x.restore();
    return { cx: w / 2, cy, w, h, r: 0 };
  }

  /* o: { w, h (canvas), an (animation state), px, py, rot, scale, alpha, lt, ease, back, tri } -> hit box */
  function draw(x, c, o) {
    const T = c.text, w = o.w, an = o.an, lt = o.lt, k = w / 360;
    if (T.gfx && T.gfx.type === 'ticker') return ticker(x, c, o);
    const cx = w / 2 + o.px * w + an.dx * w, cy = o.h / 2 + o.py * o.h + an.dy * o.h;
    x.save(); x.translate(cx, cy); x.rotate((o.rot + an.rot) * Math.PI / 180); x.scale(o.scale, o.scale); x.globalAlpha = clamp(o.alpha, 0, 1);
    let mediaPattern = null;
    if (o.fillSrc && x.createPattern) {
      try {
        mediaPattern = x.createPattern(o.fillSrc, 'no-repeat');
        const sw = o.fillSrc.videoWidth || o.fillSrc.naturalWidth || o.fillSrc.width;
        const sh = o.fillSrc.videoHeight || o.fillSrc.naturalHeight || o.fillSrc.height;
        if (mediaPattern && mediaPattern.setTransform && sw > 0 && sh > 0) {
          mediaPattern.setTransform({ a: w / sw, b: 0, c: 0, d: o.h / sh, e: -w / 2, f: -o.h / 2 });
        } else if (mediaPattern) mediaPattern = x.createPattern(o.fillSrc, 'repeat');
      } catch (_) { mediaPattern = null; }
    }
    const raw = applyCase(gfxText(c, lt), T.case);
    const str = T.vertical ? verticalize(raw) : raw, complex = isComplex(str);
    const fs0 = T.size * k;
    const fs = T.vertical
      ? Math.min(fs0, Math.max(5, o.h * 0.84 / (Math.max(1, graphemes(raw).length) * clamp(T.lineH || 1.25, 0.7, 3))))
      : fs0;
    x.font = (T.italic ? 'italic ' : '') + (T.bold ? '700 ' : '500 ') + fs + 'px ' + T.font;
    x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    if (T.spacing && !complex && 'letterSpacing' in x) x.letterSpacing = (T.spacing * k) + 'px'; /* spacing would break joined scripts */
    const boxW = w * clamp(T.boxW || 0.86, 0.15, 1), lines = wrap((s) => x.measureText(s).width, str, boxW), lh = fs * clamp(T.lineH || 1.25, 0.7, 3), th = lines.length * lh;
    const outlines = (T.outlines || []).filter((q) => q && q.color && q.w > 0), curve = complex ? 0 : clamp(T.curve || 0, -100, 100);
    const rich = !!((T.spans && T.spans.length) || outlines.length || curve || T.kara || T.grad);
    const baseFont = x.font, fontOf = (st) => (st && (st.bold != null || st.italic != null) ? ((st.italic != null ? st.italic : T.italic) ? 'italic ' : '') + ((st.bold != null ? st.bold : T.bold) ? '700 ' : '500 ') + fs + 'px ' + T.font : baseFont);
    const per0 = an.chars < 1 || c.aLoop === 'wave' || c.aLoop === 'zigzag' || c.aLoop === 'rainbow' || an.glitch || (an.stag && an.pin < 1);
    /* rich layout: each line becomes units (a space, a run of one style, or one letter when something moves letters apart) */
    let layout = null;
    if (rich) {
      let ink = 0, word = 0;
      layout = lines.map((l) => {
        const units = [];
        l.s.split(/( )/).filter(Boolean).forEach((tok) => {
          if (tok === ' ') { x.font = baseFont; units.push({ s: tok, w: x.measureText(tok).width, space: true, n: 1 }); return; }
          const parts = complex ? [tok] : graphemes(tok); let run = null; const own = [];
          parts.forEach((g) => {
            const st = styleAt(T.spans, ink), key = st ? JSON.stringify([st.color, st.bold, st.italic, st.underline, st.mark]) : ''; const n = complex ? graphemes(g).length : 1;
            if (run && run.key === key && !curve && !per0) { run.s += g; run.n += n; } else { run = { s: g, st, key, n, wi: word }; own.push(run); }
            ink += n;
          });
          let off = 0; own.forEach((u) => { x.font = fontOf(u.st); u.w = x.measureText(u.s).width; u.off = off; off += u.w; }); own.forEach((u) => { u.wordW = off; units.push(u); });
          word++;
        });
        return units;
      });
      x.font = baseFont;
    }
    const widths = layout ? layout.map((us) => us.reduce((s, u) => s + u.w, 0)) : lines.map((l) => x.measureText(l.s).width), justify = T.align === 'justify', mw = Math.max(1, justify && lines.some((l) => !l.end) ? boxW : 0, ...widths);
    /* F328: a second language under the first, smaller, in its own colour */
    const fs2 = fs * 0.72, font2 = (T.italic ? 'italic ' : '') + (T.bold ? '700 ' : '500 ') + fs2 + 'px ' + T.font; let lines2 = [], mw2 = 0;
    if (T.str2) { x.font = font2; lines2 = wrap((s) => x.measureText(s).width, T.str2, boxW); mw2 = Math.max(0, ...lines2.map((l) => x.measureText(l.s).width)); x.font = baseFont; }
    const lh2 = fs2 * 1.25, th2 = lines2.length * lh2;
    /* F291: bend each line on a circle; 100 is a half circle */
    const theta = curve / 100 * Math.PI, R = curve ? mw / theta : 0, sag = curve ? R * (1 - Math.cos(theta / 2)) : 0;
    const top = -(th + th2) / 2;
    const pad = fs * (T.bgPad == null ? 0.4 : T.bgPad), bw = Math.max(mw, mw2) + pad * 2, bh = th + th2 + pad * 1.2 + Math.abs(sag);
    if (T.bubble) {
      x.save(); x.fillStyle = T.bg || '#ffffff'; x.globalAlpha = clamp(o.alpha, 0, 1) * (T.bgOp == null ? 1 : T.bgOp); bubblePath(x, T.bubble, bw + fs * 0.4, bh, T.tail || 'bl'); x.fill(); x.restore();
    } else if (T.bg) {
      x.save(); x.globalAlpha = clamp(o.alpha, 0, 1) * (T.bgOp == null ? 1 : T.bgOp); x.fillStyle = T.bg;
      const rr = T.bgR == null ? Math.min(fs * 0.3, bh / 2) : clamp(T.bgR, 0, 1) * Math.min(bw, bh) / 2, rx = -bw / 2, ry = -bh / 2;
      x.beginPath(); x.moveTo(rx + rr, ry); x.arcTo(rx + bw, ry, rx + bw, ry + bh, rr); x.arcTo(rx + bw, ry + bh, rx, ry + bh, rr); x.arcTo(rx, ry + bh, rx, ry, rr); x.arcTo(rx, ry, rx + bw, ry, rr); x.fill(); x.restore();
    }
    const parts = lines.map((l) => (complex ? [l.s] : graphemes(l.s))), total = lines.reduce((s, l) => s + graphemes(l.s).length, 0), vis = Math.ceil(an.chars * total);
    const loop = c.aLoop, per = an.chars < 1 || loop === 'wave' || loop === 'zigzag' || loop === 'rainbow' || an.glitch || (an.stag && an.pin < 1);
    const nWords = Math.max(1, str.split(/\s+/).filter(Boolean).length), shadow = T.shadow ? Object.assign({}, SHADOW, T.shadow) : null;
    let color = T.color;
    /* one pass paints either the shadow or the letters, so a shadow never lands on a neighbouring letter */
    const put = (s, xx, yy, isShadow) => {
      if (T.stroke) { x.lineWidth = (T.strokeW || 3) * k; x.lineJoin = 'round'; x.strokeStyle = T.stroke; x.strokeText(s, xx, yy); }
      x.fillStyle = mediaPattern && !isShadow ? mediaPattern : color; x.fillText(s, xx, yy);
      if (T.underline && !isShadow) { const uw = x.measureText(s).width, uy = yy + fs * 0.14, uh = Math.max(1, fs * 0.07); if (T.stroke) { x.lineWidth = (T.strokeW || 3) * k * 0.6; x.strokeRect(xx, uy, uw, uh); } x.fillRect(xx, uy, uw, uh); }
    };
    const paint = (isShadow) => {
      let gi = 0, wi = 0;
      lines.forEach((l, li) => {
        const y = top + (li + 0.5) * lh + fs * 0.32, rtl = isRTL(l.s), spread = justify && !l.end && !per && l.s.indexOf(' ') > 0;
        const lw = spread ? mw : widths[li], sx = T.align === 'left' || (justify && !rtl) ? -mw / 2 : T.align === 'right' || justify ? mw / 2 - lw : -lw / 2;
        x.direction = rtl ? 'rtl' : 'ltr';
        if (!per) {
          if (spread) {
            const words = l.s.split(' '), gap = (mw - words.reduce((s, q) => s + x.measureText(q).width, 0)) / (words.length - 1);
            let at = rtl ? sx + mw : sx; words.forEach((q) => { const qw = x.measureText(q).width; if (rtl) at -= qw; put(q, at, y, isShadow); at += rtl ? -gap : qw + gap; });
          } else put(l.s, sx, y, isShadow);
          return;
        }
        let done = '';
        for (const part of parts[li]) {
          const n = complex ? graphemes(part).length : 1; if (gi >= vis) break;
          let dy = 0, dx = 0, qa = 1; color = T.color;
          if (an.stag && an.pin < 1) { const SP = 1.2, idx = complex ? li / Math.max(1, lines.length - 0.5) : an.stag === 'words' ? wi / Math.max(1, nWords - 0.5) : gi / Math.max(1, total - 1), q = clamp(an.pin * (1 + SP) - idx * SP, 0, 1); qa = clamp(q * 1.6, 0, 1); dy += an.stag === 'rise' ? (1 - o.ease(q)) * fs * 0.7 : an.stag === 'cascade' ? -(1 - o.back(q)) * fs * 0.35 : (1 - o.ease(q)) * fs * 0.3; }
          const ph = complex ? li : gi;
          if (loop === 'rainbow') color = 'hsl(' + Math.round((lt * 120 + ph * 28) % 360) + ',90%,62%)';
          if (loop === 'wave') dy = Math.sin(lt * 6 + ph * 0.6) * fs * 0.18; else if (loop === 'zigzag') dy = o.tri(lt * 1.6 + ph * 0.25) * fs * 0.2;
          if (an.glitch) dx = ((an.jit == null ? 0.5 : an.jit) - 0.5) * fs * 0.3;
          const ga = x.globalAlpha; x.globalAlpha = ga * qa;
          if (complex) { /* keep the line whole so letters stay joined; typing reveals a prefix from the reading edge */
            const s = graphemes(part).slice(0, vis - gi).join('');
            put(s, (rtl ? sx + lw - x.measureText(s).width : sx) + dx, y + dy, isShadow);
          } else put(part, sx + x.measureText(done).width + dx, y + dy, isShadow);
          x.globalAlpha = ga; if (part === ' ') wi++; done += part; gi += n;
        }
      });
      color = T.color;
    };
    /* rich text is painted in passes (outlines, then highlight, then letters) so one letter never covers another's fill */
    const times = T.kara && rich ? wordTimes(c, str) : null, SP = 1.2;
    let grad = null;
    if (T.grad && !curve) { const a = (T.grad.angle == null ? 90 : T.grad.angle) * Math.PI / 180, dx = Math.cos(a) * mw / 2, dy = Math.sin(a) * th / 2; grad = x.createLinearGradient(-dx, -th2 / 2 - dy, dx, -th2 / 2 + dy); grad.addColorStop(0, T.color); grad.addColorStop(1, T.grad.color); }
    const paintRich = (pass, ring) => {
      let gi = 0;
      layout.forEach((units, li) => {
        const l = lines[li], rtl = isRTL(l.s), lw0 = widths[li], spaces = units.filter((u) => u.space).length, extra = justify && !l.end && spaces && !curve ? (mw - lw0) / spaces : 0, lw = lw0 + extra * spaces;
        const sx = T.align === 'left' || (justify && !rtl) ? -mw / 2 : T.align === 'right' || justify ? mw / 2 - lw : -lw / 2, mid = sx + lw / 2;
        const y0 = top + (li + 0.5) * lh + fs * 0.32 - sag / 2; let at = rtl ? sx + lw : sx;
        x.direction = rtl ? 'rtl' : 'ltr';
        for (const u of units) {
          if (gi >= vis) break;
          const uw = u.w + (u.space ? extra : 0); if (rtl) at -= uw; const left = at; if (!rtl) at += uw;
          if (u.space) { gi += 1; continue; }
          let dy = 0, dx = 0, qa = 1;
          const ph = complex ? li : gi;
          if (an.stag && an.pin < 1) { const idx = complex ? li / Math.max(1, lines.length - 0.5) : an.stag === 'words' ? u.wi / Math.max(1, nWords - 0.5) : gi / Math.max(1, total - 1), q = clamp(an.pin * (1 + SP) - idx * SP, 0, 1); qa = clamp(q * 1.6, 0, 1); dy += an.stag === 'rise' ? (1 - o.ease(q)) * fs * 0.7 : an.stag === 'cascade' ? -(1 - o.back(q)) * fs * 0.35 : (1 - o.ease(q)) * fs * 0.3; }
          if (loop === 'wave') dy = Math.sin(lt * 6 + ph * 0.6) * fs * 0.18; else if (loop === 'zigzag') dy = o.tri(lt * 1.6 + ph * 0.25) * fs * 0.2;
          if (an.glitch) dx = ((an.jit == null ? 0.5 : an.jit) - 0.5) * fs * 0.3;
          let fill = (u.st && u.st.color) || grad || T.color;
          if (loop === 'rainbow') fill = 'hsl(' + Math.round((lt * 120 + ph * 28) % 360) + ',90%,62%)';
          x.save(); x.globalAlpha *= qa; x.font = fontOf(u.st);
          let px = left + dx, py = y0 + dy;
          if (curve) { const a = (left + u.w / 2 - mid) / R; x.translate(mid + R * Math.sin(a) + dx, y0 + R * (1 - Math.cos(a)) + dy); x.rotate(a); px = -u.w / 2; py = 0; if (T.grad && !(u.st && u.st.color) && loop !== 'rainbow') fill = mix(T.color, T.grad.color, (left - sx) / Math.max(1, lw)); }
          const s = complex ? graphemes(u.s).slice(0, vis - gi).join('') : u.s;
          if (pass === 'ring') { x.lineWidth = ring.r * 2 * k; x.lineJoin = 'round'; x.strokeStyle = ring.color; x.strokeText(s, px, py); }
          else if (pass === 'mark') { if (u.st && u.st.mark) { x.fillStyle = u.st.mark; x.fillRect(px - fs * 0.06, py - fs * 0.86, u.w + fs * 0.12, fs * 1.12); } }
          else {
            if (T.stroke) { x.lineWidth = (T.strokeW || 3) * k; x.lineJoin = 'round'; x.strokeStyle = T.stroke; x.strokeText(s, px, py); }
            x.fillStyle = mediaPattern && pass !== 'shadow' ? mediaPattern : fill; x.fillText(s, px, py);
            if (((u.st && u.st.underline != null) ? u.st.underline : T.underline) && pass !== 'shadow') x.fillRect(px, py + fs * 0.14, u.w, Math.max(1, fs * 0.07));
            if (times && pass !== 'shadow' && times[u.wi]) {
              const p = clamp((lt - times[u.wi][0]) / Math.max(0.01, times[u.wi][1] - times[u.wi][0]), 0, 1), done = clamp(p * u.wordW - u.off, 0, u.w);
              if (done > 0) { x.beginPath(); x.rect(rtl ? px + u.w - done : px, py - fs * 1.2, done, fs * 1.7); x.clip(); x.shadowColor = 'transparent'; x.fillStyle = T.kara; x.fillText(s, px, py); }
            }
          }
          x.restore(); gi += u.n;
        }
      });
    };
    const paintSecond = () => {
      if (!lines2.length) return;
      x.save(); x.font = font2; x.textAlign = 'center';
      if ('letterSpacing' in x) x.letterSpacing = '0px';
      lines2.forEach((l, i) => { const y = top + th + Math.abs(sag) / 2 + (i + 0.5) * lh2 + fs2 * 0.32; x.direction = isRTL(l.s) ? 'rtl' : 'ltr'; if (T.stroke) { x.lineWidth = (T.strokeW || 3) * k * 0.8; x.lineJoin = 'round'; x.strokeStyle = T.stroke; x.strokeText(l.s, 0, y); } x.fillStyle = T.color2 || '#FFD966'; x.fillText(l.s, 0, y); });
      x.restore();
    };
    if (rich) { let r = T.stroke ? (T.strokeW || 3) / 2 : 0; const rings = outlines.map((q) => { r += q.w; return { r, color: q.color }; }).reverse(); rings.forEach((g) => paintRich('ring', g)); paintRich('mark'); }
    const body = (isShadow) => (rich ? paintRich(isShadow ? 'shadow' : 'fill') : paint(isShadow));
    if (shadow) {
      x.save(); x.shadowColor = rgba(shadow.color, shadow.op); x.shadowBlur = shadow.blur * k * o.scale; x.shadowOffsetX = shadow.dx * k * o.scale; x.shadowOffsetY = shadow.dy * k * o.scale; body(true); x.restore();
    }
    if (T.glow) { x.shadowColor = T.glow; x.shadowBlur = fs * 0.6; }
    body(false);
    paintSecond();
    x.restore();
    return { cx, cy, w: bw * o.scale, h: bh * o.scale, r: o.rot + an.rot };
  }

  /* ---------- styles (F300, F301) ---------- */
  const ANIM_KEYS = ['aIn', 'aOut', 'aLoop', 'aDur'];
  const CONTENT = ['str', 'str2', 'spans', 'gfx']; /* what the text says, never copied by a style */
  const styleOf = (c) => { const t = JSON.parse(JSON.stringify(c.text)); CONTENT.forEach((k) => delete t[k]); const a = {}; ANIM_KEYS.forEach((k) => { if (c[k] != null) a[k] = c[k]; }); return { text: t, anim: a }; };
  const applyStyle = (c, st) => { const keep = {}; CONTENT.forEach((k) => { if (c.text[k] != null) keep[k] = c.text[k]; }); c.text = Object.assign(JSON.parse(JSON.stringify(st.text)), keep); Object.assign(c, st.anim); };
  function applyToAll(p, src) { const st = styleOf(src); let n = 0; p.tracks.forEach((tr) => { if (tr.locked) return; tr.clips.forEach((c) => { if (c.type === 'text' && c !== src) { applyStyle(c, st); n++; } }); }); return n; }
  const KEY = 'genesis.textStyles';
  const saved = () => { try { const v = JSON.parse(root.localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((s) => s && s.name && s.text) : []; } catch (_) { return []; } };
  function store(list) { try { root.localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (_) { return false; } }
  const saveStyle = (c, name) => store(saved().filter((s) => s.name !== name).concat(Object.assign({ name }, styleOf(c))));
  const removeStyle = (name) => store(saved().filter((s) => s.name !== name));

  /* ---------- bundled fonts (F270), loaded only when used ---------- */
  const DIR = 'assets/textfonts/', jobs = new Map();
  const list = () => root.EdFontList || [];
  const family = (name) => 'GF ' + name;
  const cssFor = (name) => '"' + family(name) + '", sans-serif';
  /* F271: your own font files are media on this device ('font_...'), so they travel inside project files */
  const userCss = (id) => '"UF ' + id + '", sans-serif';
  const USER = 'genesis.userFonts';
  const userFonts = () => { try { const v = JSON.parse(root.localStorage.getItem(USER) || '[]'); return Array.isArray(v) ? v.filter((f) => f && f.id && f.name) : []; } catch (_) { return []; } };
  const rememberFont = (id, name) => { try { root.localStorage.setItem(USER, JSON.stringify(userFonts().filter((f) => f.id !== id).concat({ id, name }))); } catch (_) { /* private mode */ } };
  const forgetFont = (id) => { try { root.localStorage.setItem(USER, JSON.stringify(userFonts().filter((f) => f.id !== id))); } catch (_) { /* private mode */ } };
  async function addFontData(id, data) { const face = new root.FontFace('UF ' + id, data); await face.load(); root.document.fonts.add(face); jobs.set('user:' + id, { done: true, p: Promise.resolve(true) }); }
  function loadUser(name) {
    const job = { done: false, p: null }; jobs.set(name, job); const id = name.slice(5);
    job.p = (async () => { const rec = await root.EdStore.getMedia(id); if (!rec) return false; const face = new root.FontFace('UF ' + id, await rec.blob.arrayBuffer()); await face.load(); root.document.fonts.add(face); return true; })()
      .catch(() => false).then((ok) => { job.done = true; return ok; });
    return job.p;
  }
  const bundledName = (css) => { const m = /^"(GF|UF) ([^"]+)"/.exec(css || ''); return m ? (m[1] === 'UF' ? 'user:' : '') + m[2] : null; };
  function load(name) {
    if (jobs.has(name)) return jobs.get(name).p;
    if (String(name).startsWith('user:') && root.FontFace && root.EdStore) return loadUser(name);
    const f = list().find((q) => q[0] === name), job = { done: false, p: null }; jobs.set(name, job);
    if (!f || !root.FontFace || !root.document) { job.done = true; return (job.p = Promise.resolve(false)); }
    job.p = Promise.all(f[2].map((r) => { const face = new root.FontFace(family(name), 'url(' + DIR + r[1] + ')', Object.assign({ weight: String(r[0]) }, r[2] ? { unicodeRange: r[2] } : {})); root.document.fonts.add(face); return face.load(); }))
      .then(() => true).catch(() => false).then((ok) => { job.done = true; if (!ok) jobs.delete(name); return ok; }); /* a failed download is retried next time */
    return job.p;
  }
  const isLoaded = (css) => { const n = bundledName(css); return !n || !!(jobs.get(n) && jobs.get(n).done); };
  function ready(p) { const names = new Set(); const add = (c) => { if (c.type === 'text') { const n = bundledName(c.text.font); if (n) names.add(n); } }; if (root.EdEdit) root.EdEdit.walk(p, add); else p.tracks.forEach((tr) => tr.clips.forEach(add)); return Promise.all(Array.from(names, load)); }

  root.EdText = { CASES, SHADOW, applyCase, wrap, graphemes, verticalize, isRTL, isComplex, parseHex, draw, styleOf, applyStyle, applyToAll, saved, saveStyle, removeStyle, inkCount, styleAt, wordTimes, gfxText, userCss, userFonts, rememberFont, forgetFont, addFontData, list, cssFor, bundledName, load, isLoaded, ready };
})(typeof window !== 'undefined' ? window : globalThis);
