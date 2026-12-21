/* Step 2.21 screens: quality check (B23), scopes (B25), macros (B18), ratio variants (B15), file transfer (B05), loudness result note (B24).
   The logic is in s42-quality.js, s42-macros.js, s42-variants.js, s42-interchange.js, js/audio/truepeak.js. Version compare and branches (B13) are in extras.js. */
(function (g) {
  'use strict';
  const U = g.EdUI; if (!U) return;
  const S = U.S, M = U.M, h = U.h, toast = U.toast, Store = U.Store, doc = g.document;
  const Q = g.Ed42Q, MC = g.Ed42M, V = g.Ed42V, X = g.Ed42X, api = {};
  const closeOf = (el) => { const m = el && el.closest ? el.closest('.modal') : null; if (m) m.remove(); };
  const frame = () => { const r = M.ratioOf(S.p.ratio), k = 1080 / Math.min(r.w, r.h); return [Math.round(r.w * k), Math.round(r.h * k)]; };
  const stamp = () => { S.p.updated = Date.now(); if (U.queueSave) U.queueSave(); };
  const download = (name, text, type) => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: type || 'application/octet-stream' })), download: name }); doc.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); };
  const fileName = (ext) => String(S.p.name || 'genesis-project').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().replace(/\s+/g, ' ') + ext;
  const jumpTo = (it) => { if (U.seekTo) U.seekTo(it.at || 0); if (it.clipId && U.selectClip) { try { U.selectClip(it.clipId); } catch (_) { /* clip may be inside a group */ } } };
  const chip = (label, act, fn, on) => h('button', { class: 'chip' + (on ? ' on' : ''), 'data-act': act, onclick: fn }, label);

  /* ---------- B23 quality report ---------- */
  api.runQuality = async function (onStep) {
    const p = S.p, eng = S.eng, dur = M.duration(p), issues = [], [W, H] = frame(), keepT = eng.t; onStep = onStep || (() => {});
    onStep('Offline media');
    issues.push(...Q.offlineClips(p, (id) => !!(eng.assets && eng.assets[id] && eng.assets[id].url)));
    onStep('Picture size');
    issues.push(...Q.upscaledClips(p, W, H, (c) => { let m = 0; for (let i = 0; i <= 4; i++) m = Math.max(m, M.propAt(c, 's', c.dur * i / 4)); return m || 1; }));
    onStep('Sound');
    let mix = null; try { mix = g.EdExport ? await g.EdExport.mixAudio(eng, Math.min(dur, 600), null, null, true) : null; } catch (_) { /* no audio to check */ }
    if (mix) {
      const master = M.masterOf(p), ch = []; for (let i = 0; i < mix.numberOfChannels; i++) { const src = mix.getChannelData(i), c = new Float32Array(src.length); for (let k = 0; k < src.length; k++) c[k] = src[k] * master; ch.push(c); }
      Q.clippedRuns(ch, mix.sampleRate).slice(0, 12).forEach((r) => issues.push({ kind: 'clip', sev: 'bad', at: r.t, msg: 'Sound is clipping here (' + Q.fmt(r.t) + '). Lower the volume of what is playing.' }));
      const lu = g.GenesisLoudness ? g.GenesisLoudness.measure(ch, mix.sampleRate) : NaN, tpDb = g.GenesisTruePeak ? g.GenesisTruePeak.truePeakDb(ch) : NaN;
      const li = Q.loudnessIssue(lu, M.lufsOf(p) == null ? null : +M.lufsOf(p), tpDb, p.tp == null ? null : p.tp, 9); if (li) issues.push(li);
    }
    onStep('Black frames');
    const step = Math.max(0.5, dur / 40), cv = doc.createElement('canvas'); cv.width = cv.height = 32; const cx = cv.getContext('2d', { willReadFrequently: true }), samples = [];
    for (let t = 0; t < dur; t += step) { try { await eng.renderAt(Math.min(t, dur - 0.02)); cx.drawImage(eng.cv, 0, 0, 32, 32); const s = Q.lumaStats(cx.getImageData(0, 0, 32, 32).data); samples.push({ t, mean: s.mean, max: s.max }); } catch (_) { /* a frame that cannot be drawn is not black */ } }
    Q.blackRuns(samples, step, 0.5).forEach((r) => issues.push({ kind: 'black', sev: 'warn', at: r.from, msg: 'Black picture from ' + Q.fmt(r.from) + ' to ' + Q.fmt(Math.min(r.to, dur)) + '.' }));
    onStep('Text');
    const boxes = {}, at = {}; const texts = []; p.tracks.forEach((t) => { if (!t.hidden) t.clips.forEach((c) => { if (c.type === 'text' || c.type === 'sticker') texts.push(c); }); });
    for (const c of texts.slice(0, 40)) { try { await eng.renderAt(c.start + c.dur / 2); if (eng.boxes[c.id]) { boxes[c.id] = eng.boxes[c.id]; at[c.id] = c.start; } } catch (_) { /* skip */ } }
    const ew = eng.w || W, eh = eng.h || H; issues.push(...Q.textOutside(boxes, ew, eh, at));
    try { await eng.renderAt(keepT); } catch (_) { /* back to where you were */ }
    return Q.sortIssues(issues);
  };
  api.openQuality = async function (opts) {
    const back = opts && opts.back;
    if (!S.p || !M.duration(S.p)) { toast('Add something to the timeline first'); return null; }
    S.eng.pause(); U.updPlay(); const list = h('div', { class: 'vlist', 'data-ctl': 'quality-list' }), note = h('p', { class: 'mut' }, 'Checking…');
    const m = U.modal([h('h3', null, 'Quality check'), note, list, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'), back ? h('button', { class: 'btn key', 'data-act': 'quality-back', onclick: () => { m.close(); back(); } }, 'Back to export') : '')]);
    let issues = []; try { issues = await api.runQuality((w) => { note.textContent = 'Checking: ' + w + '…'; }); } catch (e) { note.textContent = 'The check stopped: ' + (e && e.message ? e.message : e); return { issues: [], error: true }; }
    const bad = issues.filter((i) => i.sev === 'bad').length, warn = issues.filter((i) => i.sev === 'warn').length;
    note.textContent = !issues.length ? 'No problems found. Checked: offline media, picture size, clipping, loudness, black frames, text on screen.' : bad + ' to fix, ' + warn + ' to look at. Tap one to jump to it.';
    issues.forEach((it) => list.append(h('button', { class: 'vrow q-' + it.sev, 'data-sev': it.sev, 'data-kind': it.kind, onclick: () => { m.close(); jumpTo(it); } }, h('div', { class: 'vmeta' }, h('b', null, it.sev === 'bad' ? 'Fix' : it.sev === 'warn' ? 'Check' : 'Note'), h('small', null, it.msg)))));
    return { issues };
  };

  /* ---------- B25 scopes ---------- */
  let sc = null;
  api.openScopes = function () {
    if (sc) { api.closeScopes(); return; }
    const modes = [['wave', 'Waveform'], ['parade', 'RGB parade'], ['vec', 'Vector'], ['hist', 'Histogram']]; let mode = 'wave';
    const cv = h('canvas', { width: 256, height: 160, class: 'sp42cv', 'data-ctl': 'scope-canvas', style: 'width:100%;height:160px;background:#000;border-radius:8px;image-rendering:pixelated' }), stats = h('small', { class: 'mut', 'data-ctl': 'scope-stats' }), tabs = h('div', { class: 'chips' });
    const root = h('div', { class: 'sp42', 'data-ctl': 'scopes', style: 'position:fixed;left:8px;right:8px;bottom:84px;z-index:60;background:var(--panel,#16161a);border:1px solid var(--line,#333);border-radius:12px;padding:8px;max-width:380px;margin:auto' }, tabs, cv, stats, h('small', { class: 'mut' }, 'Rec.709 maths on the picture as the editor draws it (8-bit, sRGB). It does not read HDR or wide-gamut sources.'));
    const scratch = doc.createElement('canvas'), sx = scratch.getContext('2d', { willReadFrequently: true });
    const draw = () => {
      const e = S.eng; if (!e || !e.cv || !e.cv.width) return; const w = 192, hh = Math.max(24, Math.round(192 * e.cv.height / e.cv.width)); scratch.width = w; scratch.height = hh; sx.drawImage(e.cv, 0, 0, w, hh);
      const a = Q.analyse(sx.getImageData(0, 0, w, hh).data, w, hh, { cols: 128, vec: 128 }), c = cv.getContext('2d'); c.clearRect(0, 0, 256, 160); c.fillStyle = '#000'; c.fillRect(0, 0, 256, 160);
      const plot = (counts, cols, rows, ox, ow, col, flip) => { const img = c.createImageData(cols, rows); let mx = 1; for (let i = 0; i < counts.length; i++) if (counts[i] > mx) mx = counts[i];
        for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) { const v = counts[flip ? y * cols + x : x * rows + y]; if (!v) continue; const row = flip ? y : rows - 1 - y, o = (row * cols + x) * 4, k = Math.min(1, Math.sqrt(v / mx) * 1.6); img.data[o] = col[0] * k; img.data[o + 1] = col[1] * k; img.data[o + 2] = col[2] * k; img.data[o + 3] = 255; }
        const t = doc.createElement('canvas'); t.width = cols; t.height = rows; t.getContext('2d').putImageData(img, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(t, ox, 0, ow, 160); };
      if (mode === 'wave') plot(a.wave, 128, 256, 0, 256, [190, 255, 190]);
      else if (mode === 'parade') { plot(a.parade[0], 128, 256, 0, 85, [255, 70, 70]); plot(a.parade[1], 128, 256, 86, 85, [70, 255, 70]); plot(a.parade[2], 128, 256, 172, 84, [90, 130, 255]); }
      else if (mode === 'vec') { const t = doc.createElement('canvas'); t.width = t.height = 128; const x2 = t.getContext('2d'), img = x2.createImageData(128, 128); let mx = 1; for (let i = 0; i < a.vs.length; i++) if (a.vs[i] > mx) mx = a.vs[i];
        for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const v = a.vs[(127 - y) * 128 + x]; if (!v) continue; const o = (y * 128 + x) * 4, k = Math.min(1, Math.sqrt(v / mx) * 1.6); img.data[o] = 120 * k + 40; img.data[o + 1] = 255 * k; img.data[o + 2] = 160 * k + 40; img.data[o + 3] = 255; } x2.putImageData(img, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(t, 48, 0, 160, 160);
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.font = '9px sans-serif'; c.fillStyle = '#fff'; Q.TARGETS.forEach(([n, r, gg, b]) => { const pt = Q.vecPoint(r, gg, b, 128), px = 48 + pt[0] * 160 / 128, py = (127 - pt[1]) * 160 / 128; c.strokeRect(px - 4, py - 4, 8, 8); c.fillText(n, px + 5, py - 5); }); c.beginPath(); c.arc(128, 80, 79, 0, 6.2832); c.stroke(); }
      else { let mx = 1; ['r', 'g', 'b'].forEach((k) => a.hist[k].forEach((v) => { if (v > mx) mx = v; })); c.globalCompositeOperation = 'lighter'; [['r', '#f44'], ['g', '#4f4'], ['b', '#58f']].forEach(([k, col]) => { c.fillStyle = col; a.hist[k].forEach((v, i) => { const hh2 = Math.min(160, Math.sqrt(v / mx) * 160); c.fillRect(i, 160 - hh2, 1, hh2); }); }); c.globalCompositeOperation = 'source-over'; }
      const s = a.stats; stats.textContent = 'Luma ' + s.yMin + ' to ' + s.yMax + ' (average ' + s.yAvg.toFixed(0) + '). Below black ' + (s.belowBlack * 100).toFixed(1) + '%, above white ' + (s.aboveWhite * 100).toFixed(1) + '%.';
    };
    const drawTabs = () => { tabs.textContent = ''; modes.forEach(([id, n]) => tabs.append(chip(n, 'scope-' + id, () => { mode = id; drawTabs(); draw(); }, id === mode))); tabs.append(chip('Close', 'scope-close', () => api.closeScopes())); };
    drawTabs(); doc.body.append(root);
    const prev = S.eng.onDrew; let last = 0; S.eng.onDrew = function () { if (prev) prev.apply(this, arguments); const n = Date.now(); if (n - last > 120) { last = n; try { draw(); } catch (_) { /* a frame that is not ready */ } } };
    sc = { root, prev, draw }; draw();
  };
  api.closeScopes = function () { if (!sc) return; S.eng.onDrew = sc.prev; sc.root.remove(); sc = null; };

  /* ---------- B18 macros ---------- */
  const KEY = 'genesis.macros'; const rec = { on: false, steps: [], pill: null };
  const loadMacros = () => { try { return JSON.parse(g.localStorage.getItem(KEY) || '[]'); } catch (_) { return []; } };
  const saveMacros = (l) => { try { g.localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch (_) { toast('Could not save: storage is full'); return false; } };
  if (M.History && !M.History.prototype.__s42) {
    const orig = M.History.prototype.push; M.History.prototype.push = function (s) {
      if (rec.on && S.p) { try { rec.steps.push(...MC.diffToSteps(s, S.p, { sel: S.sel, multi: Array.from(S.multi || []), t: S.eng.t })); showPill(); } catch (_) { /* a step that cannot be read is not recorded */ } }
      return orig.apply(this, arguments);
    }; M.History.prototype.__s42 = true;
  }
  function showPill() { if (!rec.pill) { rec.pill = h('button', { class: 'chip on', 'data-ctl': 'macro-pill', style: 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:70', onclick: () => api.stopRecording() }); doc.body.append(rec.pill); } rec.pill.textContent = 'Recording macro: ' + MC.compact(rec.steps).length + ' step(s). Tap to stop'; }
  api.startRecording = function () { rec.on = true; rec.steps = []; showPill(); toast('Recording. Do the edits you want to repeat.'); };
  api.stopRecording = async function () {
    rec.on = false; if (rec.pill) { rec.pill.remove(); rec.pill = null; } const steps = MC.compact(rec.steps); rec.steps = [];
    if (!steps.length) { toast('Nothing was recorded'); return null; }
    const n = await U.askText('Name this macro', 'Macro ' + (loadMacros().length + 1)); if (!n) return null;
    const l = loadMacros(); const mac = { id: M.uid('mc'), name: n, steps, created: Date.now() }; l.push(mac); saveMacros(l); toast('Macro saved'); return mac;
  };
  api.applyMacro = function (mac) {
    let rep = null; U.edit(() => { rep = MC.apply(S.p, JSON.parse(JSON.stringify(mac.steps)), { sel: S.sel, multi: Array.from(S.multi || []), t: S.eng.t }); });
    toast(rep.skipped.length ? 'Done ' + rep.done + ' step(s). Skipped: ' + rep.skipped[0] : 'Macro applied (' + rep.done + ' step(s)). Undo brings back what you had.'); return rep;
  };
  api.openMacros = function () {
    const box = h('div', { class: 'vlist', 'data-ctl': 'macro-list' }); let m;
    const draw = () => { box.textContent = ''; const l = loadMacros();
      if (!l.length) box.append(h('p', { class: 'mut' }, 'No macros yet. Record one, make the edits you repeat (a filter, a speed, a text style, a split), then stop. Apply it to the selected clip, or to the clip at the playhead.'));
      l.forEach((mac) => box.append(h('div', { class: 'vrow', 'data-mid': mac.id }, h('div', { class: 'vmeta' }, h('b', null, mac.name), h('small', null, mac.steps.map(MC.describe).join('. '))),
        chip('Apply', 'macro-apply', () => { m.close(); api.applyMacro(mac); }), chip('Copy', 'macro-copy', async () => { try { await navigator.clipboard.writeText(JSON.stringify({ genesisMacro: 1, name: mac.name, steps: mac.steps })); toast('Macro copied. Paste it into another device to use it there.'); } catch (_) { toast('Could not copy'); } }),
        chip('Delete', 'macro-del', () => { saveMacros(loadMacros().filter((x) => x.id !== mac.id)); draw(); })))); };
    m = U.modal([h('h3', null, 'Macros'), h('div', { class: 'chips' }, rec.on ? chip('Stop recording', 'macro-stop', () => { m.close(); api.stopRecording(); }, true) : chip('Record', 'macro-record', () => { m.close(); api.startRecording(); }),
      chip('Paste a macro', 'macro-paste', async () => { const t = await U.askText('Paste the copied macro', ''); if (!t) return; try { const o = JSON.parse(t); if (!o.genesisMacro || !Array.isArray(o.steps)) throw new Error('x'); const l = loadMacros(); l.push({ id: M.uid('mc'), name: o.name || 'Pasted macro', steps: o.steps, created: Date.now() }); saveMacros(l); draw(); } catch (_) { toast('That is not a macro'); } })), box, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Done'))]);
    draw(); return m;
  };

  /* ---------- B15 variants ---------- */
  async function onP(p, fn) { const eng = S.eng, keep = eng.p, long = eng.long; eng.pause(); eng.setProxy(false); eng.p = p; eng.setSize(long); try { return await fn(eng); } finally { eng.p = keep; eng.setSize(long); eng.setProxy(true); await eng.renderAt(eng.t); U.updPlay(); } }
  const label = (c) => (c.type === 'text' && c.text ? '“' + String(c.text.str).slice(0, 18) + '”' : (c.assetId && S.p.assets[c.assetId] && S.p.assets[c.assetId].name) || c.type) + ' at ' + c.start.toFixed(1) + ' s';
  api.openLayout = function (ratio) {
    V.ensureKeys(S.p); const clips = []; S.p.tracks.forEach((t) => t.clips.forEach((c) => { if (['video', 'image', 'text', 'sticker'].includes(c.type)) clips.push(c); })); if (!clips.length) { toast('No clips to lay out'); return null; }
    let cur = clips.find((c) => c.id === S.sel) || clips[0]; const pv = h('canvas', { 'data-ctl': 'variant-preview', style: 'width:100%;max-height:34vh;object-fit:contain;background:#000;border-radius:8px' }), ctl = h('div', { 'data-ctl': 'variant-controls' }), sel = h('select', { class: 'txt', 'data-ctl': 'variant-clip', onchange: () => { cur = clips.find((c) => c.id === sel.value); drawCtl(); preview(); } }, clips.map((c) => h('option', { value: c.id, selected: c === cur }, label(c))));
    let busy = false, again = false; const preview = async () => { if (busy) { again = true; return; } busy = true; try { do { again = false; await onP(V.variantProject(S.p, ratio), async (e) => { await e.renderAt(Math.min(S.eng.t, Math.max(0, M.duration(S.p) - 0.02))); pv.width = e.cv.width; pv.height = e.cv.height; pv.getContext('2d').drawImage(e.cv, 0, 0); }); } while (again); } catch (_) { /* preview is best effort */ } busy = false; };
    const set = (patch) => { V.setLayout(S.p, ratio, V.key(cur), patch); stamp(); preview(); };
    const sl = (name, f, min, max, step, fmt) => { const e = V.effective(S.p, ratio, cur).tf, def = { x: 0, y: 0, s: 1, r: 0 }[f], v = e[f] == null ? def : e[f], out = h('small', null, fmt(v)), i = h('input', { type: 'range', min, max, step, value: v, 'data-f': f, oninput: () => { out.textContent = fmt(+i.value); set({ tf: { [f]: +i.value } }); } }); return h('label', { class: 'slrow' }, h('span', null, name), i, out); };
    function drawCtl() { ctl.textContent = ''; const ef = V.effective(S.p, ratio, cur);
      ctl.append(sl('Position X', 'x', -1, 1, 0.005, (v) => Math.round(v * 100) + '%'), sl('Position Y', 'y', -1, 1, 0.005, (v) => Math.round(v * 100) + '%'), sl('Size', 's', 0.1, 4, 0.01, (v) => v.toFixed(2) + 'x'), sl('Rotation', 'r', -180, 180, 1, (v) => Math.round(v) + '°'));
      if (cur.type === 'video' || cur.type === 'image') ctl.append(h('div', { class: 'chips' }, ['fit', 'fill'].map((f) => chip(f === 'fit' ? 'Fit' : 'Fill', 'variant-fit-' + f, () => { set({ fit: f }); drawCtl(); }, ef.fit === f))));
      if (cur.type === 'text') { const out = h('small', null, String(ef.tsize)), i = h('input', { type: 'range', min: 8, max: 200, step: 1, value: ef.tsize, 'data-f': 'tsize', oninput: () => { out.textContent = i.value; set({ tsize: +i.value }); } }); ctl.append(h('label', { class: 'slrow' }, h('span', null, 'Text size'), i, out)); }
      ctl.append(h('div', { class: 'chips' }, chip('Same as the master', 'variant-reset', () => { V.setLayout(S.p, ratio, V.key(cur), { tf: { x: null, y: null, s: null, r: null }, fit: null, tsize: null }); stamp(); drawCtl(); preview(); }))); }
    const m = U.modal([h('h3', null, 'Layout for ' + ratio), h('p', { class: 'mut' }, 'Only the layout is kept for this shape. Cuts, trims and order come from your main edit.'), pv, sel, ctl, h('div', { class: 'mbtns' }, h('button', { class: 'btn key', onclick: () => m.close() }, 'Done'))]);
    drawCtl(); preview(); return m;
  };
  api.openVariants = function () {
    const box = h('div', { 'data-ctl': 'variants' }); let m; const draw = () => { box.textContent = ''; const have = V.list(S.p);
      box.append(h('p', { class: 'mut' }, 'Your main edit is ' + S.p.ratio + '. Add the other shapes you publish in. Change a cut once and every shape follows; only the layout can differ.'));
      have.forEach((v) => box.append(h('div', { class: 'vrow', 'data-ratio': v.ratio }, h('div', { class: 'vmeta' }, h('b', null, v.ratio), h('small', null, v.overrides ? v.overrides + ' clip(s) laid out differently' : 'same layout as the main edit')), chip('Layout', 'variant-layout', () => { m.close(); api.openLayout(v.ratio); }), chip('Remove', 'variant-remove', () => { V.remove(S.p, v.ratio); stamp(); draw(); }))));
      box.append(h('div', { class: 'chips' }, V.RATIOS.filter((r) => r !== S.p.ratio && !have.some((v) => v.ratio === r)).map((r) => chip('+ ' + r, 'variant-add', () => { V.add(S.p, r); stamp(); draw(); }))));
      box.append(h('p', { class: 'mut' }, 'Export them from Export, under several ratios.')); };
    m = U.modal([h('h3', null, 'Shapes'), box, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Done'))]); draw(); return m;
  };

  /* ---------- B05 file transfer ---------- */
  api.openTransfer = function () {
    const pick = h('input', { type: 'file', accept: '.json,.otio,.genesis,application/json', style: 'display:none', 'data-ctl': 'import-file' });
    const importText = async (name, text) => {
      try { let p, note = '';
        if (/\.otio$/i.test(name) || /OTIO_SCHEMA/.test(text.slice(0, 400))) { const r = X.fromOTIO(text); p = r.project; note = r.report.clips + ' clip(s)' + (r.report.skipped.length ? ', ' + r.report.skipped.length + ' item(s) skipped (' + r.report.skipped.slice(0, 3).join(', ') + ')' : ''); }
        else p = X.fromOpen(JSON.parse(text));
        await Store.putProject(p); toast('Opened “' + p.name + '”. ' + (note ? note + '. ' : '') + 'The media files are not inside the file: those clips show as offline until you add the media again.'); if (U.openProject) await U.openProject(p, false);
      } catch (e) { toast(e && e.message ? e.message : 'Could not open that file'); }
    };
    pick.onchange = async () => { const f = pick.files[0]; if (!f) return; closeOf(pick); await importText(f.name, await f.text()); };
    const m = U.modal([h('h3', null, 'Take it elsewhere'), h('p', { class: 'mut' }, 'These carry the cut: which media, where, in and out points, speed, layers and text. Media files stay where they are; clips name them under “media/”. Looks, effects, keyframes and cutouts are only in the open project file.'),
      h('div', { class: 'chips', 'data-ctl': 'transfer' },
        chip('Open project file', 'xfer-open', () => { download(fileName('.genesis.json'), JSON.stringify(X.toOpen(S.p)), 'application/json'); }), chip('OpenTimelineIO', 'xfer-otio', () => { download(fileName('.otio'), X.toOTIO(S.p), 'application/json'); }), chip('Final Cut XML', 'xfer-fcpxml', () => { download(fileName('.fcpxml'), X.toFCPXML(S.p), 'application/xml'); })),
      h('div', { class: 'chips' }, chip('Open a file…', 'xfer-import', () => pick.click())), pick, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Done'))]); return m;
  };


  /* ---------- B13 compare two versions ---------- */
  api.thumb = function () { try { const e = S.eng, w = 96, hh = Math.max(16, Math.round(96 * e.cv.height / e.cv.width)), c = doc.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d').drawImage(e.cv, 0, 0, w, hh); return c.toDataURL('image/jpeg', 0.5); } catch (_) { return null; } };
  const asProject = (v) => { const q = JSON.parse(JSON.stringify(S.p)); M.restore(q, v.snap); return q; };
  async function strip(v) {
    const q = asProject(v), d = Math.max(M.duration(q), 0.1), out = []; if (!M.duration(q)) return out;
    await onP(q, async (e) => { for (const f of [0, 0.25, 0.5, 0.75, 0.98]) { await e.renderAt(d * f); const c = doc.createElement('canvas'), hh = Math.max(16, Math.round(72 * e.cv.height / e.cv.width)); c.width = 72; c.height = hh; c.getContext('2d').drawImage(e.cv, 0, 0, 72, hh); c.style.cssText = 'width:100%;border-radius:4px;background:#000'; out.push(c); } });
    return out;
  }
  /* F020: one big frame, version A on the left of the divider and B on the right, at any moment you pick. */
  async function frameAt(v, t) {
    const q = asProject(v); let out = null;
    await onP(q, async (e) => { await e.renderAt(Math.min(t, Math.max(0, M.duration(q) - 0.02))); const c = doc.createElement('canvas'); c.width = Math.min(e.cv.width, 640); c.height = Math.round(c.width * e.cv.height / e.cv.width) || 360; c.getContext('2d').drawImage(e.cv, 0, 0, c.width, c.height); out = c; });
    return out;
  }
  function swipeView(a, b) {
    const dur = Math.max(M.duration(asProject(a)), M.duration(asProject(b)), 0.1), box = h('div', { class: 'cmpswipe', 'data-ctl': 'compare-swipe', style: 'position:relative;width:100%;background:#000;border-radius:8px;overflow:hidden;min-height:120px' });
    const left = h('div', { style: 'position:absolute;inset:0' }), right = h('div', { style: 'position:relative' }), line = h('div', { style: 'position:absolute;top:0;bottom:0;width:2px;background:#fff;box-shadow:0 0 4px #000;pointer-events:none' });
    const tag = (txt, side) => h('span', { style: 'position:absolute;top:6px;' + side + ':6px;background:#000a;color:#fff;font-size:11px;padding:2px 6px;border-radius:4px;pointer-events:none' }, txt);
    const mkSlider = (label, max, val, step, on) => h('input', { type: 'range', min: 0, max, step, value: val, 'aria-label': label, style: 'width:100%', oninput: (e) => on(+e.target.value) });
    let pos = 50, t = 0, busy = false, again = false;
    const clip = () => { right.style.clipPath = 'inset(0 0 0 ' + pos + '%)'; line.style.left = 'calc(' + pos + '% - 1px)'; };
    right.style.cssText = 'position:absolute;inset:0'; const base = h('div', { style: 'position:relative;width:100%' });
    async function show(at) {
      t = at; if (busy) { again = true; return; } busy = true;
      try { do { again = false; const [fa, fb] = [await frameAt(a, t), await frameAt(b, t)]; [fa, fb].forEach((c) => { c.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain'; }); base.innerHTML = ''; left.innerHTML = ''; right.innerHTML = ''; base.append(h('div', { style: 'visibility:hidden' }, (() => { const c = doc.createElement('canvas'); c.width = fa.width; c.height = fa.height; c.style.cssText = 'display:block;width:100%'; return c; })())); left.append(fa, tag('A', 'left')); right.append(fb, tag('B', 'right')); clip(); } while (again); } catch (_) { /* the list below still tells what changed */ }
      busy = false;
    }
    box.append(base, left, right, line); clip();
    const el = h('div', null, box, h('p', { class: 'mut', style: 'margin:6px 0 2px' }, 'Drag to swipe between A and B'), mkSlider('Swipe position', 100, 50, 1, (v) => { pos = v; clip(); }), h('p', { class: 'mut', style: 'margin:6px 0 2px' }, 'Moment in the video'), mkSlider('Compare time', dur, 0, 0.05, (v) => show(v)));
    return { el, show, get pos() { return pos; } };
  }
  api.openCompare = async function (a, b) {
    const V0 = g.EdVersions; if (!V0) return null; const diffs = V0.diff(a.snap, b.snap, S.p.assets), col = (v, tag) => h('div', { class: 'cmpcol', 'data-side': tag, style: 'flex:1;min-width:0' }, h('b', null, tag + ': ' + (v.label || (v.auto ? 'Auto-save' : 'Saved version'))), h('small', { class: 'mut' }, ' ' + V0.ago(v.t) + ' · ' + (v.branch || 'main')), h('div', { class: 'cmpstrip', style: 'display:grid;grid-template-columns:repeat(5,1fr);gap:3px;margin-top:6px' }));
    const ca = col(a, 'A'), cb = col(b, 'B'), list = h('div', { class: 'vlist', 'data-ctl': 'compare-diff' }), sw = swipeView(a, b);
    if (!diffs.length) list.append(h('p', { class: 'mut' }, 'No differences in the timeline.'));
    diffs.slice(0, 60).forEach((d) => list.append(h('div', { class: 'vrow', 'data-kind': d.kind }, h('div', { class: 'vmeta' }, h('b', null, ({ added: 'Added', removed: 'Removed', trimmed: 'Trimmed', moved: 'Moved', changed: 'Changed', project: 'Project' })[d.kind] + ': ' + d.label), h('small', null, d.detail)))));
    const m = U.modal([h('h3', null, 'Compare versions'), sw.el, h('div', { style: 'display:flex;gap:10px' }, ca, cb), h('p', { class: 'mut' }, 'A is the older one in the list you picked first. Frames are drawn at the start, quarter points and end of each cut.'), list, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Done'))]);
    sw.show(0);
    try { const [fa, fb] = [await strip(a), await strip(b)]; fa.forEach((c) => ca.lastChild.append(c)); fb.forEach((c) => cb.lastChild.append(c)); } catch (_) { /* the list above still tells what changed */ }
    return { diffs };
  };

  /* ---------- the box in Help ---------- */
  api.box = function () {
    const go = (fn) => (e) => { closeOf(e.currentTarget); fn(); };
    return h('div', { 'data-ctl': 's42' }, h('p', { class: 'mut' }, 'Pro tools'), h('div', { class: 'chips' },
      chip('Quality check', 'quality', go(api.openQuality)), chip('Scopes', 'scopes', go(api.openScopes)), chip('Macros', 'macros', go(api.openMacros)), chip('Shapes', 'variants', go(api.openVariants)), chip('Take it elsewhere', 'transfer', go(api.openTransfer))));
  };
  g.Ed42UI = api;
})(typeof window !== 'undefined' ? window : globalThis);
