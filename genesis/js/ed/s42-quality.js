/* B23: quality report before export (the checks) and B25: scopes (the maths). Pure, no DOM. The screens are in s42-ui.js.
   An issue is { kind, sev: 'bad' | 'warn' | 'info', at: seconds on the timeline, clipId?, msg }. Every issue has `at`, so every one can jump to its place. */
(function (g) {
  'use strict';
  const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };

  /* ---------- audio ---------- */
  /* Runs of 3 or more samples at full scale in the mix. Nearby runs are one issue. */
  function clippedRuns(chs, fs, level) {
    level = level || 0.999; const out = []; let last = -1e9;
    chs.forEach((x) => { let run = 0; for (let i = 0; i < x.length; i++) {
      if (Math.abs(x[i]) >= level) { run++; if (run === 3) { const t = i / fs; if (t - last > 0.25 || !out.length) out.push({ t, n: 0 }); out[out.length - 1].n++; last = t; } else if (run > 3) out[out.length - 1].n++; } else run = 0; } });
    return out.sort((a, b) => a.t - b.t).reduce((m, r) => { const p = m[m.length - 1]; if (p && r.t - p.t < 0.25) p.n += r.n; else m.push(r); return m; }, []);
  }
  /* lufs: integrated loudness of the mix as it will be exported (after master volume). target: the export target or null. */
  function loudnessIssue(lufs, target, tpDb, tp, maxUp) {
    if (!isFinite(lufs)) return null;
    if (target == null) return { kind: 'loud', sev: 'info', at: 0, msg: 'Mix loudness is ' + lufs.toFixed(1) + ' LUFS. Loudness matching is off.' };
    const need = target - lufs;
    if (need > (maxUp == null ? 9 : maxUp)) return { kind: 'loud', sev: 'warn', at: 0, msg: 'Mix is ' + lufs.toFixed(1) + ' LUFS, ' + need.toFixed(0) + ' dB below the ' + target + ' target. Export cannot raise it that far; turn up the audio.' };
    if (tp != null && isFinite(tpDb) && tpDb > tp + 0.1 && need <= 0) return { kind: 'loud', sev: 'info', at: 0, msg: 'True peak is ' + tpDb.toFixed(1) + ' dBTP, above the ' + tp + ' ceiling. Export will limit it.' };
    if (Math.abs(need) > 3) return { kind: 'loud', sev: 'info', at: 0, msg: 'Mix is ' + lufs.toFixed(1) + ' LUFS. Export will move it ' + (need > 0 ? 'up ' : 'down ') + Math.abs(need).toFixed(1) + ' dB to reach ' + target + '.' };
    return null;
  }

  /* ---------- picture ---------- */
  const luma = (r, gg, b) => 0.2126 * r + 0.7152 * gg + 0.0722 * b;
  /* rgba of a small frame -> { mean, max } in 0..1 */
  function lumaStats(d) { let s = 0, mx = 0, n = d.length >> 2; for (let i = 0; i < d.length; i += 4) { const y = luma(d[i], d[i + 1], d[i + 2]) / 255; s += y; if (y > mx) mx = y; } return { mean: n ? s / n : 0, max: mx }; }
  /* samples: [{ t, mean, max }] in time order, `step` seconds apart. A run of black samples at least `minLen` seconds long is one issue. */
  function blackRuns(samples, step, minLen) {
    minLen = minLen == null ? 0.5 : minLen; const out = []; let from = null, last = null;
    const close = () => { if (from != null && last - from + step >= minLen) out.push({ from, to: last + step }); from = null; };
    samples.forEach((s) => { if (s.mean < 0.03 && s.max < 0.12) { if (from == null) from = s.t; last = s.t; } else close(); }); close(); return out;
  }
  /* Clips that point at media the project no longer has. `has(assetId)` says whether the file is there. */
  function offlineClips(p, has) {
    const out = [], walk = (tracks) => tracks.forEach((t) => t.clips.forEach((c) => { if (c.seq) walk(c.seq.tracks); if (c.assetId && !has(c.assetId)) out.push({ kind: 'offline', sev: 'bad', at: c.start, clipId: c.id, msg: '“' + ((p.assets[c.assetId] && p.assets[c.assetId].name) || 'A clip') + '” has no media. It will export as empty.' }); }));
    walk(p.tracks); return out;
  }
  /* Pictures shown larger than their own pixels. W, H: the frame it will be exported at. scaleOf(c): the largest scale the clip reaches. */
  function upscaledClips(p, W, H, scaleOf, limit) {
    limit = limit || 1.25; const out = [];
    p.tracks.forEach((t) => { if (t.hidden) return; t.clips.forEach((c) => {
      if ((c.type !== 'video' && c.type !== 'image') || !c.assetId) return; const a = p.assets[c.assetId]; if (!a || !a.w || !a.h) return;
      const cr = c.crop || {}, sw = a.w * (1 - (cr.l || 0) - (cr.r || 0)), sh = a.h * (1 - (cr.t || 0) - (cr.b || 0)); if (sw < 2 || sh < 2) return;
      const k = (c.fit === 'fill' ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh)) * (scaleOf ? scaleOf(c) : (c.tf && c.tf.s) || 1);
      if (k > limit) out.push({ kind: 'upscale', sev: k > 2 ? 'bad' : 'warn', at: c.start, clipId: c.id, msg: '“' + (a.name || 'A clip') + '” is shown ' + k.toFixed(1) + 'x its own size and may look soft.' });
    }); });
    return out;
  }
  /* boxes: { clipId: { cx, cy, w, h, r } } as the engine reports them, measured at the middle of each text */
  function textOutside(boxes, W, H, at, margin) {
    margin = margin == null ? 0.02 : margin; const out = [];
    Object.keys(boxes).forEach((id) => { const b = boxes[id]; if (!b || !(b.w > 0)) return;
      const a = (b.r || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), bw = b.w * c + b.h * s, bh = b.w * s + b.h * c;
      const l = b.cx - bw / 2, r = b.cx + bw / 2, tp = b.cy - bh / 2, bt = b.cy + bh / 2, mx = W * margin, my = H * margin;
      const side = [l < mx ? 'left' : '', r > W - mx ? 'right' : '', tp < my ? 'top' : '', bt > H - my ? 'bottom' : ''].filter(Boolean);
      if (side.length) out.push({ kind: 'text', sev: l < 0 || r > W || tp < 0 || bt > H ? 'bad' : 'warn', at: at[id] || 0, clipId: id, msg: 'Text reaches the ' + side.join(' and ') + ' edge' + (side.length > 1 ? 's' : '') + (l < 0 || r > W || tp < 0 || bt > H ? ' and is cut off.' : ', outside the safe area.') });
    });
    return out;
  }
  const order = { bad: 0, warn: 1, info: 2 };
  const sortIssues = (a) => a.slice().sort((x, y) => order[x.sev] - order[y.sev] || x.at - y.at);

  /* ---------- B25: scopes. Rec.709 luma and chroma on the 8-bit full-range frame the canvas holds. ---------- */
  /* Returns counts for the four scopes and the numbers a reference tool also reports. d: RGBA bytes. */
  function analyse(d, w, h, o) {
    o = o || {}; const cols = o.cols || 128, vec = o.vec || 128, n = w * h;
    const hist = { y: new Uint32Array(256), r: new Uint32Array(256), g: new Uint32Array(256), b: new Uint32Array(256) };
    const wave = new Uint32Array(cols * 256), parade = [new Uint32Array(cols * 256), new Uint32Array(cols * 256), new Uint32Array(cols * 256)], vs = new Uint32Array(vec * vec);
    let sy = 0, su = 0, sv = 0, ymin = 255, ymax = 0, umin = 255, umax = 0, vmin = 255, vmax = 0, low = 0, high = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, r = d[i], gg = d[i + 1], b = d[i + 2], Y = 0.2126 * r + 0.7152 * gg + 0.0722 * b, Cb = 128 + (b - Y) / 1.8556, Cr = 128 + (r - Y) / 1.5748;
      const yi = Math.min(255, Math.max(0, Math.round(Y))), ui = Math.min(255, Math.max(0, Math.round(Cb))), vi = Math.min(255, Math.max(0, Math.round(Cr)));
      hist.y[yi]++; hist.r[r]++; hist.g[gg]++; hist.b[b]++; sy += Y; su += Cb; sv += Cr;
      if (yi < ymin) ymin = yi; if (yi > ymax) ymax = yi; if (ui < umin) umin = ui; if (ui > umax) umax = ui; if (vi < vmin) vmin = vi; if (vi > vmax) vmax = vi;
      if (yi < 16) low++; if (yi > 235) high++;
      const c = Math.min(cols - 1, Math.floor(x * cols / w)); wave[c * 256 + yi]++; parade[0][c * 256 + r]++; parade[1][c * 256 + gg]++; parade[2][c * 256 + b]++;
      vs[Math.min(vec - 1, Math.floor(vi * vec / 256)) * vec + Math.min(vec - 1, Math.floor(ui * vec / 256))]++;
    }
    return { w, h, cols, vec, hist, wave, parade, vs, stats: { yAvg: sy / n, uAvg: su / n, vAvg: sv / n, yMin: ymin, yMax: ymax, uMin: umin, uMax: umax, vMin: vmin, vMax: vmax, belowBlack: low / n, aboveWhite: high / n } };
  }
  /* Where a pixel of colour (r,g,b) lands on the vectorscope grid, so the screen can draw its target boxes in the right places. */
  const vecPoint = (r, gg, b, vec) => { const Y = 0.2126 * r + 0.7152 * gg + 0.0722 * b; return [Math.floor((128 + (b - Y) / 1.8556) * vec / 256), Math.floor((128 + (r - Y) / 1.5748) * vec / 256)]; };
  const TARGETS = [['R', 255, 0, 0], ['Y', 255, 255, 0], ['G', 0, 255, 0], ['C', 0, 255, 255], ['B', 0, 0, 255], ['M', 255, 0, 255]];

  const api = { fmt, clippedRuns, loudnessIssue, lumaStats, blackRuns, offlineClips, upscaledClips, textOutside, sortIssues, analyse, vecPoint, TARGETS };
  g.Ed42Q = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
