/* Genesis Editor Pro: tool panels + export. */
(function (root) {
  'use strict';
  const U = root.EdUI, S = U.S, M = U.M, Store = U.Store, h = U.h, I = U.I, PANELS = U.PANELS, edit = U.edit, live = U.live, liveStruct = U.liveStruct, toast = U.toast, clamp = M.clamp;
  const COLORS = ['#ffffff', '#000000', '#D6AD70', '#FF5C8A', '#FFE14D', '#7DF9FF', '#9CFFB0', '#8A7DFF', '#FF7A45'];

  /* ---------- builders ---------- */
  function slider(label, min, max, step, get, set, fmt, struct) {
    const out = h('output'), inp = h('input', { type: 'range', min, max, step }), row = h('div', { class: 'row sl' }, h('label', null, label), inp, out);
    const show = (v) => { out.textContent = fmt ? fmt(v) : String(Math.round(v * 100) / 100); };
    const sync = () => { const v = get(); inp.value = v; show(v); };
    inp.addEventListener('pointerdown', U.beginLive);
    inp.addEventListener('input', () => { U.beginLive(); const v = parseFloat(inp.value); (struct ? liveStruct : live)(() => set(v)); show(v); });
    inp.addEventListener('change', U.endLive); sync(); row.sync = sync; return row;
  }
  const chips = (items, cur, on) => h('div', { class: 'chips' }, items.map((it) => h('button', { class: 'chip' + (cur === it[0] ? ' on' : ''), onclick: () => on(it[0]) }, it[1])));
  const swatchRow = (cur, on, none) => h('div', { class: 'sw' }, (none ? [''] : []).concat(((window.GenesisBrandKit && window.GenesisBrandKit.colors()) || []).filter((c) => COLORS.indexOf(c) < 0), COLORS).map((c) => h('button', { class: 'swc' + (cur === c ? ' on' : '') + (c ? '' : ' none'), style: c ? 'background:' + c : '', onclick: () => on(c), 'aria-label': c || 'none' })));
  /* F275: the preset swatches plus a full colour picker and a hex field */
  const swatches = (cur, on, none) => {
    const T = root.EdText, wheel = h('input', { type: 'color', value: T.parseHex(cur) || COLORS[1], 'aria-label': 'Pick any colour' }), hex = h('input', { class: 'txt hex', type: 'text', value: cur || '', placeholder: '#RRGGBB', maxlength: 7, 'aria-label': 'Colour as hex' });
    wheel.addEventListener('change', () => on(wheel.value));
    hex.addEventListener('change', () => { const v = T.parseHex(hex.value); if (v) on(v); else { toast('Type a six-digit colour code'); hex.value = cur || ''; } });
    const drop = h('button', { class: 'chip', 'data-act': 'eyedrop', 'aria-label': 'Pick a colour from the video', onclick: () => {
      const cv = U.$('#cv'), area = U.$('#cvWrap'), stop = () => { area.removeEventListener('pointerdown', take, true); };
      const take = (e) => {
        e.preventDefault(); e.stopImmediatePropagation(); stop();
        const r = cv.getBoundingClientRect(), x = Math.max(0, Math.min(cv.width - 1, Math.floor((e.clientX - r.left) / r.width * cv.width))), y = Math.max(0, Math.min(cv.height - 1, Math.floor((e.clientY - r.top) / r.height * cv.height)));
        const d = cv.getContext('2d').getImageData(x, y, 1, 1).data; on('#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
      };
      area.addEventListener('pointerdown', take, true); toast('Tap the video to pick a colour');
    } }, 'Eyedropper');
    return h('div', null, swatchRow(cur, on, none), h('div', { class: 'row clr' }, wheel, hex, drop));
  };
  const tabs = (list, cur, on) => h('div', { class: 'seg' }, list.map((t) => h('button', { class: cur === t[0] ? 'on' : '', onclick: () => on(t[0]) }, t[1])));
  const sect = (t) => h('div', { class: 'sect' }, t);
  const pick = (accept, multiple, cb) => { const inp = h('input', { type: 'file', accept, multiple: !!multiple, hidden: true, onchange: () => { const f = Array.from(inp.files); inp.remove(); if (f.length) cb(f); } }); document.body.append(inp); inp.click(); };
  const sc = () => U.selClip();
  function previewAt(t0, ms) { S.eng.t = Math.max(0, t0); S.eng.play(); U.updPlay(); setTimeout(() => { if (S.eng.playing) { S.eng.pause(); U.updPlay(); } }, ms); }

  /* ---------- media ---------- */
  PANELS.media = {
    title: () => (S.mediaOverlay ? 'Add overlay (picture-in-picture)' : 'Add media'),
    build(body) {
      body.append(tabs([['bin', 'Project'], ['lib', 'Library'], ['env', 'Backgrounds'], ['dev', 'This device']], S.mediaTab, (k) => { S.mediaTab = k; S.mediaSel.clear(); U.renderSheet(); }));
      if (S.mediaTab === 'bin') { root.EdBin.build(body); return; }
      if (S.mediaTab === 'dev') {
        body.append(h('button', { class: 'btn key big', onclick: () => pick('video/*,image/*,audio/*', true, (f) => U.importBlobs(f.map((x) => ({ blob: x, name: x.name })), { overlay: S.mediaOverlay })) }, I('plus', 20), 'Choose photos, videos or audio'),
          h('div', { class: 'chips ph-kinds' }, [['Videos', 'video/*'], ['Photos', 'image/*'], ['Audio', 'audio/*']].map((k) => h('button', { class: 'chip', onclick: () => pick(k[1], true, (f) => U.importBlobs(f.map((x) => ({ blob: x, name: x.name })), { overlay: S.mediaOverlay })) }, k[0]))),
          h('p', { class: 'mut' }, 'Files are copied into this project so it keeps working offline.')); return;
      }
      const wrap = h('div', { class: 'grid media' }), bar = h('div', { class: 'addbar' }), q = h('input', { class: 'txt', type: 'search', placeholder: S.mediaTab === 'env' ? 'Search backgrounds' : 'Search by name or tag', 'aria-label': 'Search' });
      let favOnly = false; const favBtn = h('button', { class: 'chip', 'aria-pressed': 'false', onclick: () => { favOnly = !favOnly; favBtn.classList.toggle('on', favOnly); favBtn.setAttribute('aria-pressed', String(favOnly)); draw(); } }, I('star', 14), 'Favourites');
      body.append(h('div', { class: 'row lsearch' }, q, S.mediaTab === 'lib' ? favBtn : ''), wrap, bar);
      let items = [];
      /* picked items keep the order they were tapped; the tray shows it and lets it be changed */
      const clock = (t) => Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0'), durs = S.mediaDurs || (S.mediaDurs = {});
      let kind = 'all';
      const kindOf = (r) => { const t = (r.blob && r.blob.type) || (r.meta && r.meta.mimeType) || ''; return /^image\//.test(t) || r.dataUrl ? 'photo' : /^audio\//.test(t) ? 'audio' : 'video'; };
      const move = (id, to) => { const a = Array.from(S.mediaSel).filter((x) => x !== id); a.splice(to, 0, id); S.mediaSel.clear(); a.forEach((x) => S.mediaSel.add(x)); upd(); };
      const upd = () => {
        const order = Array.from(S.mediaSel);
        wrap.querySelectorAll('.tile.m').forEach((el) => { const n = order.indexOf(el.dataset.mid); el.classList.toggle('on', n >= 0); el.setAttribute('aria-pressed', String(n >= 0)); el.querySelector('.tick').textContent = n >= 0 ? n + 1 : ''; });
        bar.innerHTML = ''; if (!order.length) return;
        const tray = h('div', { class: 'tray', role: 'list', 'aria-label': 'Picked, in order. Drag to reorder, or use the arrow keys.' });
        order.forEach((id, n) => {
          const r = items.find((x) => x.id === id); if (!r) return; const tile = wrap.querySelector('.tile.m[data-mid="' + CSS.escape(id) + '"] .mthumb');
          const b = h('button', { class: 'trayit', role: 'listitem', 'aria-label': (n + 1) + ': ' + nameOf(r), style: tile ? 'background-image:' + tile.style.backgroundImage : '' }, h('b', null, String(n + 1)));
          b.addEventListener('keydown', (e) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); move(id, Math.max(0, Math.min(order.length - 1, n + d))); } });
          b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); const x0 = e.clientX; b.onpointermove = (ev) => { b.style.transform = 'translateX(' + (ev.clientX - x0) + 'px)'; };
            b.onpointerup = (ev) => { b.onpointermove = b.onpointerup = null; const step = b.offsetWidth + 8, d = Math.round((ev.clientX - x0) / step); b.style.transform = ''; if (d) move(id, Math.max(0, Math.min(order.length - 1, n + d))); }; });
          tray.append(b);
        });
        const total = order.reduce((a, id) => a + (durs[id] || 0), 0);
        bar.append(tray, h('div', { class: 'trayfoot' }, h('span', null, total ? 'Total ' + clock(total) : ''), h('button', { class: 'btn key', onclick: addSel }, 'Add ' + order.length + (order.length > 1 ? ' clips' : ' clip'))));
      };
      const nameOf = (r) => (r.meta && (r.meta.title || r.meta.name)) || r.name || 'Recording';
      const addSel = async () => {
        const out = [];
        for (const r of Array.from(S.mediaSel).map((id) => items.find((x) => x.id === id)).filter(Boolean)) {
          let b = r.blob; if (!b && r.url) { try { b = await (await fetch(r.url)).blob(); } catch (e) { b = null; } }
          if (!b && r.dataUrl) { try { b = await (await fetch(r.dataUrl)).blob(); } catch (e) { b = null; } }
          if (b) out.push({ blob: b, name: nameOf(r) });
        }
        U.importBlobs(out, { overlay: S.mediaOverlay });
      };
      const draw = () => {
        wrap.innerHTML = ''; const t = q.value.trim().toLowerCase();
        let list = items.filter((r) => !t || nameOf(r).toLowerCase().includes(t) || ((r.meta && r.meta.tags) || []).some((x) => String(x).toLowerCase().includes(t)));
        if (favOnly) list = list.filter((r) => r.meta && r.meta.fav);
        if (kind !== 'all') list = list.filter((r) => kindOf(r) === kind);
        list.sort((a, b) => ((b.meta && b.meta.fav) ? 1 : 0) - ((a.meta && a.meta.fav) ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
        if (!list.length) { wrap.append(h('p', { class: 'empty' }, items.length ? 'Nothing matches. Try another search.' : (S.mediaTab === 'env' ? 'No backgrounds yet. Upload one in Studio and it appears here.' : 'No Genesis recordings yet. Record in Studio and they appear here, or use “This device”.'))); return; }
        list.forEach((r) => {
          const img = h('div', { class: 'mthumb' }), name = nameOf(r);
          const len = h('em', { class: 'dur' }), tile = h('button', { class: 'tile m', 'data-mid': r.id, 'aria-label': name, onclick: () => { S.mediaSel.has(r.id) ? S.mediaSel.delete(r.id) : S.mediaSel.add(r.id); upd(); } }, img, h('span', { class: 'nm' }, r.meta && r.meta.fav ? I('star', 12) : '', ' ' + name), len, h('i', { class: 'tick' }));
          const show = (d) => { durs[r.id] = d; len.textContent = clock(d); upd(); };
          if (durs[r.id]) len.textContent = clock(durs[r.id]); else if (r.blob && kindOf(r) !== 'photo') { const v = document.createElement('video'), u = URL.createObjectURL(r.blob); v.preload = 'metadata'; v.onloadedmetadata = () => { if (isFinite(v.duration)) { URL.revokeObjectURL(u); show(v.duration); } else { v.ontimeupdate = () => { v.ontimeupdate = null; URL.revokeObjectURL(u); if (isFinite(v.duration)) show(v.duration); }; v.currentTime = 1e101; } }; v.src = u; }
          wrap.append(tile);
          if (r.dataUrl) img.style.backgroundImage = 'url(' + r.dataUrl + ')'; else if (r.blob && /^audio\//.test(r.blob.type || '')) { img.textContent = '\u266A'; img.style.cssText = 'display:grid;place-items:center;font-size:34px;color:var(--a-fn-audio,#6bd0a8)'; } else if (r.blob) Store.posterOf(r.blob).then((u) => { if (u) { img.style.backgroundImage = 'url(' + u + ')'; upd(); } }).catch(() => {});
        });
        upd();
      };
      q.addEventListener('input', draw);
      if (S.mediaTab === 'lib') { const row = h('div', { class: 'ktabs', role: 'tablist' }, [['video', 'Videos'], ['photo', 'Photos'], ['all', 'All']].map((k) => h('button', { role: 'tab', 'data-k': k[0], 'aria-selected': String(kind === k[0]), onclick: () => { kind = k[0]; row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === kind))); draw(); } }, k[1]))); wrap.before(row); }
      (async () => {
        if (S.mediaTab === 'env') {
          try { items = (JSON.parse(localStorage.getItem('vs_custom_environments') || '[]') || []).map((e) => ({ id: e.id, name: e.name, dataUrl: e.dataUrl, createdAt: 0, meta: {} })); } catch (e) { items = []; }
        } else { try { items = root.VS && root.VS.storage ? await root.VS.storage.listRecordings() : []; } catch (e) { items = []; } }
        draw();
      })(); upd();
    }
  };

  /* ---------- audio ---------- */
  const flag = (k) => { try { return localStorage.getItem(k) === '1'; } catch (_) { return false; } };
  const recChips = () => h('div', { class: 'chips' }, [['genesis.rec.countin', 'Count-in 3-2-1'], ['genesis.rec.monitor', 'Hear myself (use headphones)']].map(([k, l]) => h('button', { class: 'chip' + (flag(k) ? ' on' : ''), 'aria-pressed': String(flag(k)), onclick: () => { try { localStorage.setItem(k, flag(k) ? '0' : '1'); } catch (_) { /* this visit only */ } U.renderSheet(); } }, l)));
  async function toggleRec() {
    if (S.rec) { S.rec.stop(); return; }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true }), mr = new MediaRecorder(st), ch = [], at = S.eng.t;
      mr.ondataavailable = (e) => { if (e.data.size) ch.push(e.data); };
      /* F349: 3-2-1 before recording, and hearing yourself through headphones */
      let hear = null;
      if (flag('genesis.rec.monitor') && S.eng.ac) { try { hear = S.eng.ac.createMediaStreamSource(st); hear.connect(S.eng.ac.destination); } catch (_) { hear = null; } }
      if (flag('genesis.rec.countin')) for (let n = 3; n > 0; n--) { toast('Recording in ' + n); await new Promise((r) => setTimeout(r, 1000)); }
      mr.onstop = async () => { if (hear) hear.disconnect(); st.getTracks().forEach((t) => t.stop()); S.eng.pause(); U.updPlay(); S.rec = null; const blob = new Blob(ch, { type: mr.mimeType || 'audio/webm' }); S.tool = null; await U.importBlobs([{ blob, name: 'Voiceover' }], { at, audio: true }); };
      S.rec = mr; mr.start(); S.eng.play(); U.updPlay(); U.renderSheet();
    } catch (e) { toast('Allow microphone access to record a voiceover'); }
  }
  PANELS.audio = {
    title: 'Audio',
    build(body) {
      body.append(
        sect('Add audio to your edit'),
        h('button', { class: 'btn key big', type: 'button', onclick: () =>
          pick('audio/*', true, (files) => U.importBlobs(files.map((file) => ({ blob: file, name: file.name })), { audio: true }))
        }, I('music', 20), 'Import audio file'),
        h('button', { class: 'btn big' + (S.rec ? ' rec' : ''), type: 'button', onclick: toggleRec },
          I('mic', 20), S.rec ? 'Stop voiceover' : 'Record voiceover'),
        h('p', { class: 'mut small' }, 'Imported files and recorded voiceovers are added to the timeline. Use audio you own or have permission to synchronize with your video.')
      );
    }
  };

  /* ---------- text ---------- */
  function useFont(T, id, name) { edit(() => { S.p.assets[id] = { id, kind: 'font', name, dur: 0 }; T.font = root.EdText.userCss(id); }); U.renderSheet(); }
  async function importFont(T, file) {
    if (!file) return; const X = root.EdText;
    if (!/\.(ttf|otf|woff2?)$/i.test(file.name) || file.size > 8e6) { toast('Choose a TTF, OTF or WOFF font file under 8 MB'); return; }
    const id = M.uid('font_'), name = file.name.replace(/\.[^.]+$/, '').slice(0, 32);
    try { await X.addFontData(id, await file.arrayBuffer()); await Store.putMedia(id, file, { name: file.name }); } catch (_) { toast('That font file could not be read'); return; }
    S.blobs[id] = file; X.rememberFont(id, name); useFont(T, id, name); toast(name + ' added. Use only fonts you have the right to use');
  }
  /* F270: search the bundled fonts; each name is drawn in its own font once it scrolls into view */
  function fontPicker(T) {
    const X = root.EdText, grid = h('div', { class: 'fontgrid' }), q = h('input', { class: 'txt', type: 'search', placeholder: 'Search ' + X.list().length + ' fonts', 'aria-label': 'Search fonts', value: S.fontQ || '' });
    const cats = h('div', { class: 'chips' }), CATS = [['', 'All'], ['sans', 'Sans'], ['serif', 'Serif'], ['display', 'Display'], ['script', 'Script'], ['mono', 'Mono'], ['world', 'Arabic, Hebrew, Indic, Thai'], ['fav', 'Favourites'], ['mine', 'My fonts']];
    const favs = () => { try { return JSON.parse(localStorage.getItem('genesis.fav.font') || '[]'); } catch (_) { return []; } };
    const see = root.IntersectionObserver ? new IntersectionObserver((es) => es.forEach((en) => { if (!en.isIntersecting) return; see.unobserve(en.target); const n = en.target.dataset.font; X.load(n).then(() => { en.target.style.fontFamily = X.cssFor(n); }); }), { root: grid }) : null;
    const draw = () => {
      grid.innerHTML = ''; const s = q.value.trim().toLowerCase();
      cats.querySelectorAll('.chip').forEach((el) => el.classList.toggle('on', el.dataset.cat === (S.fontCat || '')));
      const fv = favs();
      if (S.fontCat === 'mine') { /* F271 */
        grid.append(h('button', { class: 'chip', 'data-act': 'import-font', onclick: () => pick('.ttf,.otf,.woff,.woff2,font/*', false, (fl) => importFont(T, fl[0])) }, '+ Add font file'));
        X.userFonts().filter((f) => f.name.toLowerCase().includes(s)).forEach((f) => { grid.append(h('button', { class: 'chip' + (T.font === X.userCss(f.id) ? ' on' : ''), 'data-userfont': f.id, style: 'font-family:' + X.userCss(f.id), onclick: () => useFont(T, f.id, f.name) }, f.name)); X.load('user:' + f.id); });
        return;
      }
      X.list().filter((f) => (!S.fontCat || (S.fontCat === 'fav' ? fv.includes(f[0]) : f[1] === S.fontCat)) && f[0].toLowerCase().includes(s)).forEach((f) => {
        const on = fv.includes(f[0]), b = h('button', { class: 'chip' + (T.font === X.cssFor(f[0]) ? ' on' : ''), 'data-font': f[0], onclick: () => { S.fontScroll = grid.scrollTop; edit(() => { T.font = X.cssFor(f[0]); }); } }, f[0]);
        /* F272 */
        const star = h('button', { class: 'chip', 'data-favfont': f[0], 'aria-pressed': String(on), 'aria-label': 'Favourite ' + f[0], onclick: () => { try { localStorage.setItem('genesis.fav.font', JSON.stringify(on ? fv.filter((n) => n !== f[0]) : fv.concat(f[0]))); } catch (_) { toast('Could not save favourites here'); } draw(); } }, on ? '★' : '☆');
        grid.append(b, star); if (see) see.observe(b);
      });
      if (S.fontCat === 'fav' && !fv.length) grid.append(h('p', { class: 'mut' }, 'Tap the star beside a font to keep it here.'));
    };
    CATS.forEach((c2) => cats.append(h('button', { class: 'chip', 'data-cat': c2[0], onclick: () => { S.fontCat = c2[0]; S.fontScroll = 0; draw(); } }, c2[1])));
    q.addEventListener('input', () => { S.fontQ = q.value; draw(); }); draw(); requestAnimationFrame(() => { grid.scrollTop = S.fontScroll || 0; });
    return h('div', null, q, cats, grid);
  }
  PANELS.text = {
    title: () => { const f = sc(); return f && f.c.type === 'text' ? 'Edit text' : 'Add text'; }, keep: true,
    build(body) {
      const f = sc();
      if (!(f && f.c.type === 'text')) {
        body.append(h('button', { class: 'btn key big', onclick: () => addText(null) }, I('plus', 20), 'Add text'),
        h('div', { class: 'chips' }, h('button', { class: 'chip', onclick: () => pick('.srt,text/plain', false, async (fl) => { const items = M.parseSRT(await fl[0].text()); if (!items.length) { toast('No captions found in that file'); return; }
          edit(() => { items.forEach((it) => { const c = M.textClip(it.start, it.text, { size: 22, bg: '#000000', bgOp: 0.6 }); c.dur = Math.max(0.2, it.end - it.start); c.aIn = 'none'; c.cap = 'srt'; M.addClip(S.p, c, { at: it.start }); }); }); toast(items.length + ' captions added'); }) }, 'Import captions (.srt)'),
          h('button', { class: 'chip', onclick: () => { const t = M.toSRT(S.p); if (!t) { toast('Add some text clips first'); return; } const a = h('a', { href: URL.createObjectURL(new Blob([t], { type: 'text/plain' })), download: (S.p.name || 'captions') + '.srt' }); document.body.append(a); a.click(); a.remove(); } }, 'Export captions (.srt)')),
          sect('Templates'), h('button', { class: 'btn key', 'data-act': 'tpl500', onclick: () => U.openTool('tpl500') }, 'Browse 540 templates'),
          h('div', { class: 'grid tx' }, M.TEXT_TEMPLATES.map((tp) => h('button', { class: 'tile tp', 'data-tpl': tp.n, onclick: () => { edit(() => { const c = M.templateClip(S.eng.t, tp); M.addClip(S.p, c); S.sel = c.id; S.sub = 'text'; }); } }, h('b', { style: 'color:' + (tp.t.color || '#fff') + ';' + (tp.t.bg ? 'background:' + tp.t.bg + ';padding:2px 8px;border-radius:6px;' : '') }, tp.n)))),
          sect('Styles'),
          h('div', { class: 'grid tx' }, M.TEXT_PRESETS.map((p) => h('button', { class: 'tile tp', onclick: () => addText(p.t) }, h('b', { style: 'color:' + (p.t.color || '#fff') + ';' + (p.t.bg ? 'background:' + p.t.bg + ';padding:2px 8px;border-radius:6px;' : '') + (p.t.stroke ? '-webkit-text-stroke:1px ' + p.t.stroke : '') + (p.t.font ? ';font-family:' + p.t.font : '') }, 'Aa'), h('span', null, p.n))))); return;
      }
      const c = f.c, T = c.text, sub = S.sub || 'text';
      body.append(tabs([['text', 'Text'], ['style', 'Style'], ['motion', 'Motion']], sub, (k) => { S.sub = k; U.renderSheet(); }));
      if (sub === 'text') {
        const ta = h('textarea', { class: 'txt area', rows: 3 }); ta.value = T.str; let snap = null;
        ta.addEventListener('focus', () => { snap = M.snap(S.p); }); ta.addEventListener('input', () => live(() => { T.str = ta.value || ' '; }));
        ta.addEventListener('change', () => { if (snap) { S.hist.push(snap); snap = null; } U.renderTimeline(); U.updUndo(); }); body.append(ta);
        body.append(h('div', { class: 'row' }, h('label', null, 'Align'), chips([['left', 'Left'], ['center', 'Center'], ['right', 'Right'], ['justify', 'Justify']], T.align, (v) => edit(() => { T.align = v; }))));
      } else if (sub === 'style') {
        const X = root.EdText, sh = T.shadow ? Object.assign({}, X.SHADOW, T.shadow) : null, pct = (v) => Math.round(v * 100) + '%';
        const toggle = (label, on, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(!!on), onclick: () => edit(fn) }, label);
        const shv = (k, label, min, max, step, fmt) => slider(label, min, max, step, () => Object.assign({}, X.SHADOW, T.shadow)[k], (v) => { T.shadow = Object.assign({}, X.SHADOW, T.shadow, { [k]: v }); }, fmt);
        const mine = X.saved();
        body.append(sect('My styles'), h('div', { class: 'chips' }, mine.map((st) => h('button', { class: 'chip', onclick: () => edit(() => X.applyStyle(c, st)) }, st.name)).concat(
          h('button', { class: 'chip', onclick: () => { const name = 'Style ' + (mine.reduce((m, s) => Math.max(m, +(/^Style (\d+)$/.exec(s.name) || [0, 0])[1]), 0) + 1); if (X.saveStyle(c, name)) { toast(name + ' saved on this device'); U.renderSheet(); } else toast('Could not save the style'); } }, 'Save this style'),
          h('button', { class: 'chip', onclick: () => { let n = 0; edit(() => { n = X.applyToAll(S.p, c); }); toast(n ? 'Style applied to ' + n + ' more' : 'No other text to change'); } }, 'Apply to all text'),
          mine.length ? h('button', { class: 'chip warn', onclick: () => { X.removeStyle(mine[mine.length - 1].name); U.renderSheet(); } }, 'Remove ' + mine[mine.length - 1].name) : '')),
          sect('Font'), chips(M.FONTS.map((f2) => [f2[1], f2[0]]), T.font, (v) => edit(() => { T.font = v; })), fontPicker(T),
          slider('Size', 10, 90, 1, () => T.size, (v) => { T.size = v; }, (v) => Math.round(v)),
          slider('Box width', 0.2, 1, 0.01, () => T.boxW || 0.86, (v) => { T.boxW = v; }, pct),
          slider('Letter spacing', -2, 20, 0.5, () => T.spacing || 0, (v) => { T.spacing = v; }, (v) => v.toFixed(1)),
          slider('Line spacing', 0.8, 2.5, 0.05, () => T.lineH || 1.25, (v) => { T.lineH = v; }, (v) => v.toFixed(2)),
          sect('Letter case'), chips(X.CASES, T.case || 'none', (v) => edit(() => { T.case = v; })),
          h('div', { class: 'chips' }, toggle('Bold', T.bold, () => { T.bold = !T.bold; }), toggle('Italic', T.italic, () => { T.italic = !T.italic; }), toggle('Underline', T.underline, () => { T.underline = !T.underline; }), toggle('Glow', T.glow, () => { T.glow = T.glow ? '' : T.color; }), toggle('Shadow', sh, () => { T.shadow = sh ? null : Object.assign({}, X.SHADOW); })),
          sect('Color'), swatches(T.color, (v) => edit(() => { T.color = v; })));
        if (sh) body.append(sect('Shadow color'), swatches(sh.color, (v) => edit(() => { T.shadow = Object.assign(sh, { color: v }); })), shv('op', 'Shadow opacity', 0, 1, 0.05, pct), shv('blur', 'Shadow blur', 0, 30, 1, (v) => Math.round(v)), shv('dx', 'Shadow across', -20, 20, 1, (v) => Math.round(v)), shv('dy', 'Shadow down', -20, 20, 1, (v) => Math.round(v)));
        body.append(sect('Outline'), swatches(T.stroke, (v) => edit(() => { T.stroke = v; }), true), slider('Outline width', 0, 12, 0.5, () => T.strokeW || 3, (v) => { T.strokeW = v; }),
          sect('Background'), swatches(T.bg, (v) => edit(() => { T.bg = v; }), true), slider('Background opacity', 0, 1, 0.05, () => (T.bgOp == null ? 1 : T.bgOp), (v) => { T.bgOp = v; }, pct),
          slider('Corner radius', 0, 1, 0.02, () => (T.bgR == null ? 0.25 : T.bgR), (v) => { T.bgR = v; }, pct), slider('Padding', 0, 1.5, 0.05, () => (T.bgPad == null ? 0.4 : T.bgPad), (v) => { T.bgPad = v; }, (v) => v.toFixed(2)));
      } else {
        body.append(sect('Enter'), chips(M.ANIM_IN, c.aIn, (v) => { edit(() => { c.aIn = v; }); previewAt(c.start - 0.1, 1200); }),
          sect('Exit'), chips(M.ANIM_OUT, c.aOut, (v) => { edit(() => { c.aOut = v; }); previewAt(c.start + c.dur - 0.9, 1100); }),
          sect('Loop'), chips(M.ANIM_LOOP, c.aLoop, (v) => { edit(() => { c.aLoop = v; }); previewAt(c.start, 1400); }),
          slider('Enter / exit speed', 0.15, 1.5, 0.05, () => c.aDur, (v) => { c.aDur = v; }, (v) => v.toFixed(2) + 's'));
      }
    }
  };
  function addText(preset) { edit(() => { const c = M.textClip(S.eng.t, 'Your text', preset ? Object.assign({}, preset) : null); M.addClip(S.p, c); S.sel = c.id; S.sub = 'text'; }); }

  /* ---------- stickers ---------- */
  /* F500: draw with a finger or mouse; each stroke is one undo step */
  function doodlePad(sh, again) {
    const cv = h('canvas', { width: 300, height: 300, 'aria-label': 'Drawing pad', style: 'width:100%;max-width:300px;touch-action:none;background:#222;border-radius:8px' }), x = cv.getContext('2d');
    const paint = (live) => { x.clearRect(0, 0, 300, 300); x.save(); x.translate(150, 150); root.EdGraphics.drawShape(x, 'doodle', 300, 300, { fill: sh().fill, strokeWidth: sh().strokeW, pts: (sh().pts || []).concat(live ? [live] : []) }); x.restore(); };
    let cur = null;
    const at = (e) => { const r = cv.getBoundingClientRect(), n = (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000; return [n((e.clientX - r.left) / r.width), n((e.clientY - r.top) / r.height)]; };
    cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); cur = [at(e)]; paint(cur); };
    cv.onpointermove = (e) => { if (cur) { cur.push(at(e)); paint(cur); } };
    cv.onpointerup = cv.onpointercancel = () => { if (!cur) return; const s = cur; cur = null; edit(() => { sh().pts = (sh().pts || []).concat([s]); }); paint(); };
    paint();
    return h('div', null, cv, h('button', { class: 'chip', onclick: () => { edit(() => { sh().pts = []; }); again(); } }, 'Clear drawing'));
  }
  PANELS.sticker = {
    title: () => { const f = sc(); return f && f.c.shape ? 'Edit shape' : 'Stickers'; }, keep: true,
    build(body) {
      const f = sc(), again = () => U.renderSheet();
      if (f && f.c.shape && f.c.shape.kind === 'lottie') {
        const sh = f.c.shape; body.append(slider('Width', 0.05, 1, 0.01, () => sh.w, (v) => { f.c.shape.w = v; }, (v) => Math.round(v * 100) + '%')); return;
      }
      if (f && f.c.shape) { /* editing the selected shape */
        const c = f.c, sh = () => c.shape;
        body.append(sect('Shape'), chips(['rectangle', 'circle', 'line', 'arrow', 'star', 'progress', 'timer', 'card', 'qr', 'doodle'].map((k) => [k, k[0].toUpperCase() + k.slice(1)]), sh().kind, (v) => { edit(() => { sh().kind = v; c.sticker = M.SHAPE_GLYPH[v] || c.sticker; }); again(); }),
          sh().kind === 'card' || sh().kind === 'qr' ? h('input', { type: 'text', 'aria-label': sh().kind === 'qr' ? 'QR link or text' : 'Card text', maxlength: sh().kind === 'qr' ? 200 : 40, value: sh().text || '@yourname', onchange: (e) => { edit(() => { sh().text = e.target.value; }); } }) : '',
          sh().kind === 'doodle' ? doodlePad(sh, again) : '',
          sect('Fill'), swatches(sh().fill, (v) => { edit(() => { sh().fill = v; }); again(); }),
          sect('Outline'), swatches(sh().stroke, (v) => { edit(() => { sh().stroke = v; if (v && !sh().strokeW) sh().strokeW = 4; }); again(); }, true),
          slider('Outline width', 0, 20, 1, () => sh().strokeW || 0, (v) => { sh().strokeW = v; }, (v) => Math.round(v) + ''),
          slider('Width', 0.05, 1, 0.01, () => sh().w, (v) => { sh().w = v; }, (v) => Math.round(v * 100) + '%'),
          slider('Height', 0.01, 1, 0.01, () => sh().h, (v) => { sh().h = v; }, (v) => Math.round(v * 100) + '%'));
        return;
      }
      body.append(sect('Shapes'), h('div', { class: 'chips', role: 'group', 'aria-label': 'Shapes' }, ['rectangle', 'circle', 'line', 'arrow', 'star', 'progress', 'timer', 'card', 'qr', 'doodle'].map((k) => h('button', { class: 'chip', 'data-shape': k, onclick: () => { edit(() => { const c = M.shapeClip(S.eng.t, k); M.addClip(S.p, c); S.sel = c.id; }); again(); } }, M.SHAPE_GLYPH[k] + ' ' + k[0].toUpperCase() + k.slice(1)))),
        h('div', { class: 'chips' },
          h('button', { class: 'chip', 'data-act': 'subscribe', onclick: () => { edit(() => { const c = M.shapeClip(S.eng.t, 'card'); Object.assign(c.shape, { fill: 'rgb(255,59,48)', text: '▶ SUBSCRIBE' }); M.addClip(S.p, c); S.sel = c.id; }); again(); } }, 'Subscribe card'),
          h('button', { class: 'chip', 'data-act': 'lottie', onclick: () => pick('.json,application/json', false, async (fl) => {
            const r = root.EdLottie.check(await fl[0].text()); if (r.error) { toast(r.error); return; }
            edit(() => { const c = M.shapeClip(S.eng.t, 'lottie'); c.sticker = '✦'; c.shape = { kind: 'lottie', w: 0.5, data: r.data }; M.addClip(S.p, c); S.sel = c.id; }); again();
          }) }, 'Import Lottie')),
        sect('Your own'), h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'own-sticker', onclick: () => pick('image/png,image/gif', false, (fl) => {
          const file = fl[0]; if (!/^image\/(png|gif)$/.test(file.type)) { toast('Choose a PNG or GIF file.'); return; }
          U.importBlobs([{ blob: file, name: file.name }], { overlay: true });
        }) }, 'Add PNG or GIF sticker')),
        sect('Emoji'), h('div', { class: 'grid em' }, M.STICKERS.map((ch) => h('button', { class: 'tile e', onclick: () => edit(() => { const c = M.stickerClip(S.eng.t, ch); M.addClip(S.p, c); S.sel = c.id; }) }, ch))),
        sect('Watermark'), watermarkBox(), sect('Ending'), outroBox());
    }
  };
  /* Animated Genesis end card after the video. On by default; the chip switches it off. */
  function outroBox() {
    const box = h('div', { class: 'wmbox' }), set = (patch) => { edit(() => { S.p.outro = Object.assign({ on: true, style: 'gold', name: '' }, S.p.outro || {}, patch); }); draw(); preview(); };
    /* jump to the finished card so the person sees what they changed */
    const preview = () => { if (S.p.outro && S.p.outro.on && M.contentEnd(S.p) > 0) S.eng.seek(M.contentEnd(S.p) + 1.9); };
    const draw = () => {
      box.innerHTML = ''; const o = S.p.outro || {}, on = !!o.on;
      box.append(h('div', { class: 'chips' }, h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-act': 'outro-toggle', onclick: () => set({ on: !(on && o.kind !== 'text'), kind: 'genesis' }) }, on && o.kind !== 'text' ? 'Genesis end card: On' : 'Genesis end card: Off')));
      const always = localStorage.getItem('genesis.editor.ending') !== '0';
      box.append(h('div', { class: 'chips' }, h('button', { class: 'chip' + (always ? ' on' : ''), 'aria-pressed': String(always), 'data-act': 'outro-default', onclick: () => { localStorage.setItem('genesis.editor.ending', always ? '0' : '1'); draw(); } }, always ? 'Add default ending to new videos: On' : 'Add default ending to new videos: Off')));
      if (!on) { box.append(h('p', { class: 'mut' }, 'Your video ends where you end it. Turn this on for the Genesis ending.')); return; }
      if (o.kind === 'text') { box.append(h('p', { class: 'mut' }, 'Your own ending is on. Tap it on the timeline to change the words.')); return; }
      box.append(h('input', { class: 'txt', value: o.name || '', maxlength: 32, placeholder: 'Your name or @handle', 'aria-label': 'Name on the end card', onchange: (e) => set({ name: e.target.value.trim() }) }),
        chips([['gold', 'Gold'], ['night', 'Night'], ['light', 'Light']], o.style || 'gold', (v) => set({ style: v })));
    };
    draw(); return box;
  }
  /* F508: a watermark you choose. Off until you add one; a project setting, drawn last in preview and export. */
  function watermarkBox() {
    const box = h('div', { class: 'wmbox' }), wm = () => S.p.watermark;
    const set = (patch) => { edit(() => { S.p.watermark = Object.assign({ enabled: true, position: 'br', scale: 0.18, opacity: 0.8, assetId: null }, S.p.watermark || {}, patch); }); draw(); };
    const draw = () => {
      box.innerHTML = ''; const w = wm(), a = w && w.assetId && S.p.assets[w.assetId];
      box.append(h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'wm-choose', onclick: () => pick('image/png,image/jpeg,image/webp', false, async (fl) => {
        const file = fl[0], done = U.busy('Adding watermark…');
        try { const info = await Store.probe(file, file.name), id = M.uid('a'); await Store.putMedia(id, file, { name: file.name }); S.blobs[id] = file;
          S.eng.addAsset(id, { url: info.url, kind: 'image', img: info.img, dur: 0, w: info.w, h: info.h }); S.p.assets[id] = { id, kind: 'image', name: file.name, dur: 0, w: info.w, h: info.h, wm: true };
          set({ assetId: id, enabled: true }); } catch (e) { toast(e.message || 'Could not add that picture'); } finally { done(); }
      }) }, a ? 'Change picture' : 'Choose picture'), a ? h('button', { class: 'chip' + (w.enabled ? ' on' : ''), 'aria-pressed': String(!!w.enabled), 'data-act': 'wm-toggle', onclick: () => set({ enabled: !w.enabled }) }, w.enabled ? 'On' : 'Off') : '',
        a ? h('button', { class: 'chip', 'data-act': 'wm-remove', onclick: () => { edit(() => { delete S.p.watermark; }); draw(); } }, 'Remove') : ''));
      if (!a) { box.append(h('p', { class: 'mut' }, 'Nothing is added to your video unless you choose a picture here.')); return; }
      box.append(chips([['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right']], w.position, (v) => set({ position: v })),
        slider('Size', 0.05, 0.5, 0.01, () => wm().scale, (v) => { wm().scale = v; }, (v) => Math.round(v * 100) + '%'), slider('Opacity', 0.1, 1, 0.05, () => wm().opacity, (v) => { wm().opacity = v; }, (v) => Math.round(v * 100) + '%'));
    };
    draw(); return box;
  }

  /* Step 1.16: per-effect controls (F454), apply-to-one-clip (F457) and the stack at the playhead (F455) */
  function fxControls(body, cur) {
    const ps = M.fxParams(cur.fx);
    ps.forEach((q) => {
      if (q.kind === 'enum') {
        body.append(h('div', { class: 'chips' }, [h('span', { class: 'mut' }, q.n + ': ')].concat(q.options.map((o) => h('button', { class: 'chip' + (M.fxVal(cur, q.id) === o[0] ? ' on' : ''), onclick: () => { edit(() => { M.setFxParam(cur, q.id, o[0]); }); previewAt(cur.start, 1200); } }, o[1])))));
      } else {
        body.append(slider(q.n, q.min, q.max, q.step, () => M.fxVal(cur, q.id), (v) => { M.setFxParam(cur, q.id, v); }, (v) => (q.unit === 'x' ? (Math.round(v * 100) / 100) + '×' : String(Math.round(v * 100) / 100))));
      }
    });
    if (cur.fxp) body.append(h('button', { class: 'btn', onclick: () => { edit(() => { M.resetFxParams(cur); }); } }, 'Reset effect settings'));
    const tg = M.fxTargetsAt(S.p, cur.start), orphan = M.fxOrphan(S.p, cur);
    body.append(h('div', { class: 'chips' }, [h('span', { class: 'mut' }, 'Apply to: '), h('button', { class: 'chip' + (!cur.target ? ' on' : ''), onclick: () => { edit(() => { M.setFxTarget(S.p, cur, null); }); } }, 'Everything')]
      .concat(tg.map((c, k) => h('button', { class: 'chip' + (cur.target === c.id ? ' on' : ''), onclick: () => { edit(() => { M.setFxTarget(S.p, cur, c.id); }); } }, (c.name || (c.type === 'image' ? 'Photo ' : 'Clip ')) + (c.name ? '' : (k + 1)))))));
    if (orphan) body.append(h('p', { class: 'mut' }, 'The clip this effect was pinned to is gone, so it shows nothing. Choose Everything or another clip.'));
    const st = M.fxStackAt(S.p, S.eng.t);
    if (st.length > 1) body.append(h('p', { class: 'mut' }, st.length + ' effects are stacked here, drawn bottom to top in the order of the timeline lanes.'));
    if (st.length > 1) body.append(h('div', { class: 'stackl', role: 'list', 'aria-label': 'Effects stacked here, first is drawn first' }, st.map((c, i) => h('div', { class: 'row', role: 'listitem', 'data-stack': c.id },
      h('span', { class: c === cur ? '' : 'mut' }, (i + 1) + '. ' + ((M.FX.find((f) => f.id === c.fx) || {}).n || c.fx)),
      h('button', { class: 'chip', 'data-act': 'fx-up', 'aria-label': 'Draw earlier', disabled: i === 0, onclick: () => { edit(() => { M.moveFxInStack(S.p, c, -1); }); } }, '↑'),
      h('button', { class: 'chip', 'data-act': 'fx-down', 'aria-label': 'Draw later', disabled: i === st.length - 1, onclick: () => { edit(() => { M.moveFxInStack(S.p, c, 1); }); } }, '↓')))));
    body.append(h('button', { class: 'btn', onclick: () => { edit(() => { const c = M.stackFx(S.p, cur, cur.fx); S.sel = c.id; }); } }, 'Add another effect on top'));
  }
  /* ---------- effects ---------- */
  PANELS.effects = {
    title: 'Effects', keep: true,
    build(body) {
      const f = sc(), cur = f && f.c.type === 'fx' ? f.c : null;
      body.append(h('div', { class: 'grid fx' }, M.FX.map((fx) => h('button', { class: 'tile fxt' + (cur && cur.fx === fx.id ? ' on' : ''), onclick: () => {
        if (cur) edit(() => { cur.fx = fx.id; }); else edit(() => { const c = M.fxClip(S.eng.t, fx.id); M.addClip(S.p, c); S.sel = c.id; });
        const g = sc(); if (g) previewAt(g.c.start, 1500);
      } }, (root.EdPreviews ? root.EdPreviews.tile('fx', fx.id) : h('i', { class: 'fxd' })), h('span', null, fx.n)))));
      if (cur) fxControls(body, cur);
      if (root.EdBody) { const vc = sc(); const v = vc && vc.c.type === 'video' ? vc.c : null; body.append(v ? root.EdBody.panel(v) : h('p', { class: 'mut' }, 'Body effects: select a video clip first.')); }
      if (cur) body.append(slider('Intensity', 0, 100, 1, () => (cur.fxi == null ? 65 : cur.fxi), (v) => { cur.fxi = v; }, (v) => Math.round(v) + '%'));
      body.append(h('p', { class: 'mut' }, cur ? 'Drag the effect’s edges on the timeline to choose where it starts and ends.' : 'An effect is added at the playhead and applies to everything beneath it.'));
    }
  };

  /* ---------- filters + adjust ---------- */
  function mediaTargets() {
    const f = sc(); if (f && ['video', 'image', 'compound', 'adjust'].includes(f.c.type)) return [f.c];
    const out = []; S.p.tracks.forEach((t) => { if (t.kind === 'main' || t.kind === 'overlay') t.clips.forEach((c) => out.push(c)); }); return out;
  }
  PANELS.filters = {
    title: 'Filters', keep: true,
    build(body) {
      const tg = mediaTargets(); if (!tg.length) { body.append(h('p', { class: 'empty' }, 'Add a clip first.')); return; }
      const cv = document.createElement('canvas'); cv.width = 90; cv.height = Math.round(90 * S.eng.h / S.eng.w); cv.getContext('2d').drawImage(S.eng.cv, 0, 0, cv.width, cv.height); const url = cv.toDataURL('image/jpeg', 0.6), cur = tg[0].filter.id;
      body.append(h('p', { class: 'mut' }, sc() ? 'Applies to this clip' : 'Nothing selected: applies to all clips'),
        h('div', { class: 'grid fl' }, M.FILTERS.map((f) => { const full = {}; M.ADJ_KEYS.forEach((k) => { full[k] = f.a[k] || 0; }); return h('button', { class: 'tile ft' + (cur === f.id ? ' on' : ''), onclick: () => edit(() => tg.forEach((c) => { c.filter = { id: f.id, k: 100 }; })) }, h('div', { class: 'fthumb', style: 'background-image:url(' + url + ');filter:' + M.cssFilter(full) }), h('span', null, f.n)); })),
        slider('Strength', 0, 100, 1, () => tg[0].filter.k, (v) => tg.forEach((c) => { c.filter.k = v; }), (v) => Math.round(v) + '%'));
    }
  };
  PANELS.adjust = {
    title: 'Adjust', keep: true, needsSel: true,
    build(body) {
      const f = sc(); if (!f || !['video', 'image', 'compound', 'adjust'].includes(f.c.type)) { body.append(h('p', { class: 'empty' }, 'Select a video, photo or adjustment layer to adjust it.')); return; }
      const c = f.c; const rows = M.ADJ.map((a) => slider(a.n, ['bl', 'vi', 'gr', 'fa', 'shp', 'cl'].includes(a.k) ? 0 : -100, 100, 1, () => c.adj[a.k] || 0, (v) => { c.adj[a.k] = v; }, (v) => Math.round(v)));
      rows.forEach((r) => body.append(r)); body.append(h('button', { class: 'btn', 'data-act': 'copy-grade', onclick: () => { let k = 0; edit(() => { k = M.copyGrade(S.p, c); }); toast(k ? 'Colour copied to ' + k + ' clips' : 'No other clips'); } }, 'Copy colour to all clips'), h('button', { class: 'btn', onclick: () => edit(() => { c.adj = {}; }) }, 'Reset'));
      if (root.EdColour && root.EdColour.buildUI) root.EdColour.buildUI(body, c, { h, slider, edit, live, beginLive: U.beginLive, endLive: U.endLive });
      if (root.EdEnhance && c.type === 'video') body.append(root.EdEnhance.panel(c)); /* step 3.17 */
    }
  };

  /* F151: move the clip's box so its edge or centre meets the canvas (works on rotated clips, keyframes the move if the clip is animated) */
  function alignRow(c, lt) {
    const go = (mode) => {
      const eng = S.eng, b = eng && eng.boxes[c.id]; if (!b) { toast('Move the playhead onto this clip first'); return; }
      const rad = b.r * Math.PI / 180, cs = Math.abs(Math.cos(rad)), sn = Math.abs(Math.sin(rad)), hw = (b.w * cs + b.h * sn) / 2, hh = (b.w * sn + b.h * cs) / 2;
      const dx = mode === 'l' ? hw - b.cx : mode === 'r' ? eng.w - hw - b.cx : mode === 'ch' ? eng.w / 2 - b.cx : 0, dy = mode === 't' ? hh - b.cy : mode === 'b' ? eng.h - hh - b.cy : mode === 'cv' ? eng.h / 2 - b.cy : 0;
      edit(() => { if (dx) M.setProp(c, 'x', M.propAt(c, 'x', lt()) + dx / eng.w, lt()); if (dy) M.setProp(c, 'y', M.propAt(c, 'y', lt()) + dy / eng.h, lt()); });
    };
    return h('div', { class: 'chips', role: 'group', 'aria-label': 'Align to canvas' }, [['l', 'Left'], ['ch', 'Centre'], ['r', 'Right'], ['t', 'Top'], ['cv', 'Middle'], ['b', 'Bottom']].map((a) => h('button', { class: 'chip', 'data-align': a[0], onclick: () => go(a[0]) }, a[1])));
  }

  /* ---------- canvas ---------- */
  PANELS.canvas = {
    title: 'Canvas',
    build(body) {
      const bg = S.p.bg, cur = M.ratioOf(S.p.ratio);
      const wI = h('input', { class: 'txt', type: 'number', inputmode: 'numeric', min: 16, max: 8192, value: cur.custom ? cur.w : 1080, 'aria-label': 'Custom width', style: 'width:5.5rem' }), hI = h('input', { class: 'txt', type: 'number', inputmode: 'numeric', min: 16, max: 8192, value: cur.custom ? cur.h : 1080, 'aria-label': 'Custom height', style: 'width:5.5rem' });
      const apply = h('button', { class: 'btn', 'data-act': 'custom-size', onclick: () => { const id = M.customId(wI.value, hI.value); if (!id) { toast('Use whole numbers from 16 to 8192'); return; } edit(() => { S.p.ratio = id; }); } }, 'Set');
      body.append(sect('Aspect ratio'), h('div', { class: 'chips' }, M.RATIOS.map((r) => h('button', { class: 'chip' + (S.p.ratio === r.id ? ' on' : ''), onclick: () => edit(() => { S.p.ratio = r.id; }) }, r.id, h('small', null, r.n)))),
        sect('Custom size'), h('div', { class: 'row', style: 'display:flex;gap:8px;align-items:center' }, wI, h('span', null, '×'), hI, apply), h('p', { class: 'mut small' }, 'Sets the shape of the canvas. Pick the quality when you export.'),
        sect('Background'), chips([['blur', 'Blur'], ['color', 'Solid'], ['gradient', 'Gradient'], ['image', 'Photo']], bg.type, (v) => edit(() => { S.p.bg.type = v; if (v === 'gradient' && !S.p.bg.color2) { S.p.bg.color2 = COLORS[2]; S.p.bg.angle = 180; } })),
        h('p', { class: 'mut small' }, bg.type === 'gradient' ? 'Start colour' : 'Colour'), swatches(bg.color, (v) => edit(() => { S.p.bg.color = v || '#000000'; if (S.p.bg.type !== 'gradient') S.p.bg.type = 'color'; })));
      if (bg.type === 'image') { const pickBg = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; if (!f) return; const id = M.uid('bg'); await U.Store.putMedia(id, f, { name: f.name, source: 'bg' }); const url = URL.createObjectURL(f), img = new Image(); img.src = url; try { await img.decode(); } catch (_) { /* ignore */ } S.p.assets[id] = { kind: 'image', name: f.name, w: img.naturalWidth, h: img.naturalHeight, dur: 0, bg: true }; S.blobs[id] = f; S.p.bg.assetId = id; S.eng.bgImg = img; edit(() => {}); }); inp.click(); }; body.append(h('button', { class: 'btn', 'data-act': 'bg-photo', onclick: pickBg }, S.p.bg.assetId ? 'Change photo' : 'Choose photo')); }
      if (bg.type === 'blur') body.append(slider('Blur amount', 0, 60, 1, () => (S.p.bg.blur == null ? 22 : S.p.bg.blur), (v) => { S.p.bg.blur = v; }, (v) => Math.round(v)));
      if (bg.type === 'gradient') body.append(h('p', { class: 'mut small' }, 'End colour'), swatches(bg.color2 || COLORS[2], (v) => edit(() => { S.p.bg.color2 = v || COLORS[0]; })), slider('Angle', 0, 360, 5, () => (S.p.bg.angle === undefined ? 180 : S.p.bg.angle), (v) => { S.p.bg.angle = v; }, (v) => Math.round(v) + '°'));
    }
  };

  /* ---------- speed + volume ---------- */
  PANELS.speed = {
    title: () => { const f = sc(); return f && f.c.type === 'image' ? 'Length' : 'Speed'; }, keep: true, needsSel: true,
    build(body) {
      const f = sc(); if (!f || !/^(video|audio|image)$/.test(f.c.type)) { body.append(h('p', { class: 'empty' }, 'Select a clip.')); return; } const c = f.c;
      const length = h('input', { class: 'txt', type: 'number', min: 0.1, step: 0.1, inputmode: 'decimal', 'aria-label': 'Length in seconds' }); length.value = c.dur.toFixed(2);
      length.addEventListener('change', () => edit(() => M.setLength(S.p, c, parseFloat(length.value))));
      const lengthRow = h('div', { class: 'row' }, h('label', null, 'Length (seconds)'), length);
      if (c.type === 'image') {
        body.append(lengthRow, chips([[0.5, '0.5s'], [1, '1s'], [2, '2s'], [3, '3s'], [5, '5s'], [10, '10s']], c.dur, (v) => edit(() => M.setLength(S.p, c, v)))); return;
      }
      /* the slider moves on a log scale so 0.1x to 100x are all reachable */
      const fmtX = (v) => (v < 10 ? v.toFixed(2) : v.toFixed(0)) + 'x';
      const row = slider('Speed', -1, 2, 0.01, () => Math.log10(c.speed), (v) => { M.setSpeed(S.p, c, Math.pow(10, v)); length.value = c.dur.toFixed(2); }, (v) => fmtX(Math.pow(10, v)), true);
      body.append(row, chips([[0.5, '0.5x'], [1, '1x'], [2, '2x'], [4, '4x'], [10, '10x'], [50, '50x'], [100, '100x']], Math.round(c.speed * 100) / 100, (v) => edit(() => M.setSpeed(S.p, c, v))), lengthRow,
        sect('Pitch'), chips([[true, 'Keep pitch'], [false, 'Change with speed']], c.keepPitch !== false, (v) => edit(() => { c.keepPitch = v; })));
      if (root.EdSpeed) body.append(...root.EdSpeed.panel(c));
      if (c.speed > M.MAX_PLAY_RATE) body.append(h('p', { class: 'mut' }, 'Above 16x the clip has no sound.'));
      if (c.type === 'video') {
        const cur = M.hasCurve(c) ? 'custom' : 'none', names = { montage: 'Montage', hero: 'Hero', bullet: 'Bullet', flashIn: 'Flash in', flashOut: 'Flash out', jump: 'Jump' };
        body.append(sect('Speed curve'), h('div', { class: 'chips' }, [h('button', { class: 'chip' + (cur === 'none' ? ' on' : ''), onclick: () => edit(() => M.setCurve(c, null)) }, 'Off')].concat(Object.keys(names).map((k) => h('button', { class: 'chip', onclick: () => { edit(() => M.setCurve(c, k)); previewAt(c.start, Math.min(4000, c.dur * 1000)); } }, names[k])))));
        if (M.hasCurve(c)) body.append(curveEditor(c), h('p', { class: 'mut' }, 'Drag a point up to speed up, down to slow down. Tap the graph to add a point. The clip keeps its length.'));
      }
    }
  };
  /* draggable speed-curve graph: x = position in the clip, y = relative speed (log scale, 0.1x to 4x) */
  function curveEditor(c) {
    const NS = 'http://www.w3.org/2000/svg', wrap = h('div', { class: 'crv' }), svg = document.createElementNS(NS, 'svg'); wrap.append(svg, h('span', { class: 'hint' }, 'Faster'));
    let sel = -1, W = 300; const H = 110, PAD = 10, LG = Math.log(40);
    const yOf = (m) => H - PAD - (Math.log(clamp(m, 0.1, 4) / 0.1) / LG) * (H - 2 * PAD), mOf = (y) => clamp(0.1 * Math.exp(((H - PAD - y) / (H - 2 * PAD)) * LG), 0.1, 4);
    const xOf = (u) => PAD + u * (W - 2 * PAD), uOf = (x) => clamp((x - PAD) / (W - 2 * PAD), 0, 1);
    const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.keys(attrs).forEach((k) => e.setAttribute(k, attrs[k])); return e; };
    function draw() {
      W = wrap.clientWidth || 300; svg.innerHTML = ''; const pts = c.sc.map((q) => xOf(q[0]).toFixed(1) + ',' + yOf(q[1]).toFixed(1));
      svg.append(el('line', { class: 'mid', x1: 0, x2: W, y1: yOf(1), y2: yOf(1) }), el('polygon', { class: 'ar', points: xOf(0) + ',' + (H - PAD) + ' ' + pts.join(' ') + ' ' + xOf(1) + ',' + (H - PAD) }), el('polyline', { class: 'ln', points: pts.join(' ') }));
      c.sc.forEach((q, i) => svg.append(el('circle', { class: 'pt', cx: xOf(q[0]), cy: yOf(q[1]), r: i === sel ? 9 : 7, 'data-i': i })));
    }
    let drag = -1, moved = false;
    svg.addEventListener('pointerdown', (e) => {
      const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, t = e.target.closest && e.target.closest('circle');
      if (t) { drag = +t.getAttribute('data-i'); sel = drag; moved = false; U.beginLive(); svg.setPointerCapture(e.pointerId); draw(); return; }
      const u = uOf(x); if (u <= 0.02 || u >= 0.98) return; edit(() => { c.sc.push([u, mOf(y)]); c.sc.sort((a, b) => a[0] - b[0]); });
    });
    svg.addEventListener('pointermove', (e) => {
      if (drag < 0) return; const r = wrap.getBoundingClientRect(), q = c.sc[drag]; moved = true;
      live(() => { if (drag > 0 && drag < c.sc.length - 1) q[0] = clamp(uOf(e.clientX - r.left), c.sc[drag - 1][0] + 0.02, c.sc[drag + 1][0] - 0.02); q[1] = mOf(e.clientY - r.top); }); draw();
    });
    const up = () => { if (drag < 0) return; drag = -1; if (moved) U.endLive(); else S.sliderSnap = null; };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    wrap.append(h('div', { class: 'chips', style: 'position:absolute;right:6px;bottom:4px;margin:0' }, h('button', { class: 'chip', onclick: () => { if (sel > 0 && sel < c.sc.length - 1 && c.sc.length > 2) edit(() => { c.sc.splice(sel, 1); }); else toast('Tap a middle point, then Delete point'); } }, 'Delete point')));
    requestAnimationFrame(draw); return wrap;
  }

  /* ---------- cutout + chroma key ---------- */
  PANELS.key = {
    title: 'Cutout & key', keep: true, needsSel: true,
    build(body) {
      const f = sc(); if (!f || (f.c.type !== 'video' && f.c.type !== 'image')) { body.append(h('p', { class: 'empty' }, 'Select a video or photo clip.')); return; } const c = f.c, C = root.EdCutout;
      if (c.type === 'video' && C) {
        const rec = C.get(c.assetId), on = !!(c.cutout && c.cutout.on), bar = h('i'), prog = h('div', { class: 'prog', hidden: true }, bar), status = h('p', { class: 'mut' });
        status.textContent = rec ? 'Cutout ready (' + rec.frames.length + ' frames' + (rec.gpu ? ', Studio quality (GPU)' : rec.q >= 2 ? ', HD' : ', older low-detail cut: redo for sharper edges') + ').' : 'Removes the background frame by frame with the Longpipe engine, the same one Export uses. Fast is quickest, Best has the cleanest edges.';
        let qual = 'auto'; const qchips = h('div', { class: 'chips' }, [['fast', 'Fast'], ['auto', 'Balanced'], ['best', 'Best']].map((k) => h('button', { class: 'chip' + (k[0] === qual ? ' on' : ''), onclick: (e) => { qual = k[0]; qchips.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, k[1])));
        let ctl = null; const go = h('button', { class: 'btn key', onclick: async () => {
          if (ctl) { ctl.abort(); return; } const a = S.eng.assets[c.assetId]; if (!a || !a.url) { toast('Media is not ready yet'); return; }
          ctl = new AbortController(); go.textContent = 'Cancel'; prog.hidden = false; status.textContent = 'Starting the matting engine…';
          try {
            await C.run({ assetId: c.assetId, url: a.url, quality: qual, from: Math.max(0, c.in - 0.1), to: c.in + c.dur * c.speed + 0.1, signal: ctl.signal, onProgress: (p) => { bar.style.width = Math.round(p * 100) + '%'; status.textContent = 'Cutting out… ' + Math.round(p * 100) + '%'; } });
            edit(() => { c.cutout = { on: true }; }); toast('Cutout ready');
          } catch (e) { ctl = null; prog.hidden = true; go.textContent = rec ? 'Redo cutout' : 'Remove background'; status.textContent = e && e.cancelled ? 'Cancelled.' : 'Cutout failed: ' + (e && e.message || e); }
        } }, rec ? 'Redo cutout' : 'Remove background');
        body.append(sect('Cutout'), qchips, go, prog, status);
        /* B26: Studio quality on the GPU service. Only offered when the service is set up; asks before anything leaves the phone. */
        const GC = root.EdGpuCutout; if (GC && GC.connect) {
          const set = GC.settings(), link = h('button', { class: 'chip', 'data-a': 'gpu-connect', onclick: () => {
            const url = h('input', { type: 'url', class: 'numfld', 'aria-label': 'Service address', placeholder: 'https://…modal.run', value: set ? set.url : '', style: 'width:100%' });
            const key = h('input', { type: 'password', class: 'numfld', 'aria-label': 'Service password', placeholder: 'Password', value: set ? set.token : '', style: 'width:100%' });
            const msg = h('p', { class: 'mut' }, 'Kept on this device only. Leave the address empty to disconnect.');
            const m = U.modal([h('h3', null, 'Your GPU service'), url, key, msg, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'),
              h('button', { class: 'btn key', 'data-a': 'gpu-save', onclick: () => { if (!GC.connect(url.value, key.value)) { msg.textContent = 'Use an address that starts with https://'; return; } m.close(); edit(() => {}); U.openTool('key'); } }, 'Save'))]);
          } }, set ? 'GPU service settings' : 'Connect your GPU service');
          body.append(h('div', { class: 'chips' }, link));
        }
        if (GC && GC.available()) {
          let gctl = null; const gbtn = h('button', { class: 'btn', 'data-a': 'gpu-cutout', onclick: async () => {
            if (gctl) { gctl.abort(); return; } const a = S.eng.assets[c.assetId]; if (!a || !a.url) { toast('Media is not ready yet'); return; }
            const GL = root.EdGpuCutoutLogic, mb = (a.blob && a.blob.size) ? Math.round(a.blob.size / 104857.6) / 10 : null, early = GL.precheck({ bytes: (a.blob && a.blob.size) || 1, duration: a.dur }, null);
            if (!early.ok) { status.textContent = early.reason; return; }
            if (!(await root.EdUI.confirmBox('Send this clip to the GPU?', 'The whole clip' + (mb ? ' (' + mb + ' MB)' : '') + ' is sent to your Genesis GPU service to cut out the person with the best quality. The service deletes your original as soon as it finishes. The cutout comes back to this project.', 'Send'))) return;
            gctl = new AbortController(); gbtn.textContent = 'Cancel'; prog.hidden = false; bar.style.width = '0%'; go.disabled = true;
            try {
              await GC.bake({ assetId: c.assetId, url: a.url, duration: a.dur, signal: gctl.signal, onStatus: (t) => { status.textContent = t; }, onProgress: (p) => { bar.style.width = Math.round(p * 100) + '%'; status.textContent = 'Preparing the cutout… ' + Math.round(p * 100) + '%'; } });
              edit(() => { c.cutout = { on: true }; }); toast('Studio-quality cutout ready');
            } catch (e) { status.textContent = e && e.cancelled ? 'Cancelled. Nothing changed.' : 'GPU cutout failed: ' + (e && e.message || e) + ' Nothing changed.'; }
            gctl = null; prog.hidden = true; go.disabled = false; gbtn.textContent = 'Studio quality (GPU)';
          } }, 'Studio quality (GPU)');
          body.append(gbtn, h('p', { class: 'mut small' }, 'Best hair and edges. Needs the internet and uses your GPU service. Export uses the full-size result.'));
        }
        if (rec) body.append(h('div', { class: 'chips' }, h('button', { class: 'chip' + (on ? ' on' : ''), onclick: () => edit(() => { c.cutout = { on: !on }; }) }, on ? 'Cutout on' : 'Cutout off'), h('button', { class: 'chip', onclick: () => edit(() => { C.drop(c.assetId); if (root.EdGpuCutout) root.EdGpuCutout.drop(c.assetId); c.cutout = null; }) }, 'Delete cutout')));
      }
      const ck = M.ckOf(c), setCk = (o) => { c.ck = Object.assign(M.ckOf(c), o); };
      body.append(sect('Chroma key'), h('div', { class: 'chips' }, [h('button', { class: 'chip' + (ck.on ? ' on' : ''), onclick: () => edit(() => setCk({ on: !ck.on })) }, ck.on ? 'Key on' : 'Key off')].concat(M.CK_COLORS.map((k) => h('button', { class: 'chip' + (ck.color.toLowerCase() === k[0] ? ' on' : ''), onclick: () => edit(() => setCk({ color: k[0], on: true })) }, k[1])),
        h('input', { type: 'color', class: 'ckpick', value: ck.color, 'aria-label': 'Key colour', onchange: (e) => edit(() => setCk({ color: e.target.value, on: true })) }))));
      if (ck.on) body.append(slider('Tolerance', 0, 1, 0.01, () => M.ckOf(c).tol, (v) => setCk({ tol: v }), (v) => Math.round(v * 100) + '%'), slider('Softness', 0, 1, 0.01, () => M.ckOf(c).soft, (v) => setCk({ soft: v }), (v) => Math.round(v * 100) + '%'), slider('Spill removal', 0, 1, 0.01, () => M.ckOf(c).spill, (v) => setCk({ spill: v }), (v) => Math.round(v * 100) + '%'));
    }
  };

  /* ---------- crop + mask ---------- */
  PANELS.crop = {
    title: 'Crop & mask', keep: true, needsSel: true,
    build(body) {
      const f = sc(); if (!f || !['video', 'image', 'compound'].includes(f.c.type)) { body.append(h('p', { class: 'empty' }, 'Select a video or photo clip.')); return; } const c = f.c, a = S.p.assets[c.assetId] || {}, rows = [];
      const setCrop = (k, v) => { const cr = M.cropOf(c), other = k === 'l' ? cr.r : k === 'r' ? cr.l : k === 't' ? cr.b : cr.t; cr[k] = clamp(v, 0, Math.max(0, 0.9 - other)); c.crop = cr; };
      const fr = () => (c.frame = Object.assign({ r: 0, w: 0, color: COLORS[0] }, c.frame || {}));
      const csl = (label, k) => { const r = slider(label, 0, 0.8, 0.005, () => M.cropOf(c)[k], (v) => setCrop(k, v), (v) => Math.round(v * 100) + '%'); rows.push(r); return r; };
      const ratios = M.CROP_RATIOS.map((r) => h('button', { class: 'chip', onclick: () => edit(() => { if (r[0] === 'free') { c.crop = null; return; } const q = r[0].split(':').map(Number); c.crop = M.cropToRatio(a.w || 16, a.h || 9, q[0], q[1]); }) }, r[1]));
      body.append(sect('Crop'), h('div', { class: 'chips' }, ratios), csl('Left', 'l'), csl('Right', 'r'), csl('Top', 't'), csl('Bottom', 'b'));
      body.append(sect('Corners and border'), slider('Corner radius', 0, 0.5, 0.01, () => (c.frame && c.frame.r) || 0, (v) => { fr().r = v; }, (v) => Math.round(v * 100) + '%'), slider('Border width', 0, 0.1, 0.002, () => (c.frame && c.frame.w) || 0, (v) => { fr().w = v; }, (v) => Math.round(v * 1000) / 10 + '%'), h('p', { class: 'mut small' }, 'Border colour'), swatches((c.frame && c.frame.color) || COLORS[0], (v) => { fr().color = v || COLORS[0]; }));
      const ms = M.maskOf(c), setMask = (o) => { c.mask = Object.assign(M.maskOf(c), o); if (c.mask.shape === 'none') c.mask = null; };
      body.append(sect('Mask shape'), chips(M.MASKS, ms.shape, (v) => edit(() => setMask({ shape: v }))));
      if (ms.shape !== 'none') body.append(slider('Size', 0.2, 1.5, 0.01, () => M.maskOf(c).size, (v) => setMask({ size: v }), (v) => Math.round(v * 100) + '%'),
        slider('Feather', 0, 100, 1, () => M.maskOf(c).feather, (v) => setMask({ feather: v }), (v) => Math.round(v) + '%'),
        h('div', { class: 'chips' }, h('button', { class: 'chip' + (ms.inv ? ' on' : ''), onclick: () => edit(() => setMask({ inv: !ms.inv })) }, 'Invert mask')));
    }
  };
  /* F252: jump to the previous or next keyframe of this clip */
  const kfNav = (c) => h('div', { class: 'chips' }, [[-1, '‹ Previous keyframe'], [1, 'Next keyframe ›']].map((d) => h('button', { class: 'chip', onclick: () => { const t = M.kfNear(c, S.eng.t - c.start, d[0]); if (t == null) toast(d[0] < 0 ? 'No earlier keyframe' : 'No later keyframe'); else U.seekTo(c.start + t); } }, d[1])));
  PANELS.volume = {
    title: 'Volume', keep: true, needsSel: true,
    build(body) {
      const f = sc(); if (!f || f.c.type === 'image') { body.append(h('p', { class: 'empty' }, 'Select a video or audio clip.')); return; } const c = f.c;
      const lt = () => clamp(S.eng.t - c.start, 0, c.dur), vol = slider('Volume', 0, 2, 0.01, () => M.propAt(c, 'v', lt()), (v) => { M.setProp(c, 'v', v, lt()); }, (v) => Math.round(v * 100) + '%');
      const kf = h('button', { class: 'btn kfbtn', onclick: () => edit(() => { M.toggleVolKf(c, lt()); }) }, I('diamond', 16), 'Volume keyframe at playhead');
      S.refresh = () => { kf.classList.toggle('on', (c.kf.v || []).some((k) => Math.abs(k.t - lt()) < 0.04)); vol.sync(); }; S.refresh();
      body.append(vol, kf, kfNav(c),
        slider('Fade in', 0, Math.max(0.5, Math.min(6, c.dur / 2)), 0.1, () => c.fadeIn, (v) => { c.fadeIn = v; }, (v) => v.toFixed(1) + 's'),
        slider('Fade out', 0, Math.max(0.5, Math.min(6, c.dur / 2)), 0.1, () => c.fadeOut, (v) => { c.fadeOut = v; }, (v) => v.toFixed(1) + 's'),
        slider('Auto-lower for other sound', 0, 0.9, 0.05, () => c.duck || 0, (v) => { c.duck = v; }, (v) => v ? Math.round(v * 100) + '% quieter' : 'Off'),
        sect('Compressor'), h('div', { class: 'chips' }, Object.keys(M.COMPS).map((k) => h('button', { class: 'chip' + ((c.comp || 'off') === k ? ' on' : ''), onclick: () => edit(() => { if (k === 'off') delete c.comp; else c.comp = k; }) }, k[0].toUpperCase() + k.slice(1)))),
        slider('Master volume (whole video)', 0, 2, 0.05, () => M.masterOf(S.p), (v) => { S.p.master = v; }, (v) => Math.round(v * 100) + '%'),
        sect('Loudness for a platform (true-peak limited)'), h('div', { class: 'chips', 'data-ctl': 'platform-loud' }, [['off', 'Plain']].concat((root.GenesisTruePeak ? root.GenesisTruePeak.PLATFORMS : []).map((q) => [q.id, q.name + ' ' + q.lufs])).map(([id, l]) => { const q = id === 'off' ? null : root.GenesisTruePeak.PLATFORMS.find((z) => z.id === id), on = q ? (S.p.tp === q.tp && +S.p.lufs === q.lufs && S.p.lp === q.id) : S.p.tp == null; return h('button', { class: 'chip' + (on ? ' on' : ''), 'data-pf': id, onclick: () => edit(() => { if (!q) { delete S.p.tp; delete S.p.lp; } else { S.p.lufs = String(q.lufs); S.p.tp = q.tp; S.p.lp = q.id; } }) }, l); })), h('p', { class: 'mut' }, 'Targets are the levels these services publish or are widely measured at; they can change. Export reaches the loudness and keeps peaks under the ceiling.'),
        sect('Export loudness'), h('div', { class: 'chips' }, [['-14', 'Social -14'], ['-16', 'Standard -16'], ['-23', 'Broadcast -23'], ['off', 'Off']].map(([v, l]) => h('button', { class: 'chip' + (String(S.p.lufs || -16) === v ? ' on' : ''), onclick: () => edit(() => { S.p.lufs = v; }) }, l))),
        sect('Tone'), h('div', { class: 'chips' }, h('button', { class: 'chip' + (M.eqOf(c).lc ? ' on' : ''), onclick: () => edit(() => { c.eq = Object.assign(M.eqOf(c), { lc: !M.eqOf(c).lc }); }) }, 'Voice clean (cuts rumble)')),
        slider('Bass', -12, 12, 0.5, () => M.eqOf(c).lo, (v) => { c.eq = Object.assign(M.eqOf(c), { lo: v }); }, (v) => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB'),
        slider('Mid', -12, 12, 0.5, () => M.eqOf(c).mid, (v) => { c.eq = Object.assign(M.eqOf(c), { mid: v }); }, (v) => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB'),
        slider('Treble', -12, 12, 0.5, () => M.eqOf(c).hi, (v) => { c.eq = Object.assign(M.eqOf(c), { hi: v }); }, (v) => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB'),
        h('p', { class: 'mut' }, 'Ducking: this clip gets quieter while any other clip with sound plays (music under a voice). Works in preview and in the exported file.'),
        h('div', { class: 'chips' }, h('button', { class: 'chip' + (c.muted ? ' on' : ''), onclick: () => edit(() => { c.muted = !c.muted; }) }, c.muted ? 'Muted' : 'Mute')));
    }
  };

  /* Curve editor: drag the two handles; stores the segment's easing as 'bz:x1,y1,x2,y2'. */
  function easeEditor(cur) {
    const f = sc(); if (!f) return h('div'); const c = f.c, lt = () => S.eng.t - c.start;
    const presetOf = { linear: [0, 0, 1, 1], smooth: [0.42, 0, 0.58, 1], in: [0.55, 0, 1, 0.45], out: [0, 0.55, 0.45, 1], inout: [0.65, 0, 0.35, 1], back: [0.34, 1.56, 0.64, 1] };
    let pts = M.parseBz(cur) || presetOf[cur] || [0.42, 0, 0.58, 1]; const W = 200, Hh = 200, pad = 20, sx = (x) => pad + x * (W - 2 * pad), sy = (y) => Hh - pad - y * (Hh - 2 * pad);
    const NS = 'http://www.w3.org/2000/svg', mk = (n, a) => { const e = document.createElementNS(NS, n); Object.keys(a).forEach((k) => e.setAttribute(k, a[k])); return e; };
    const svg = mk('svg', { viewBox: '0 0 ' + W + ' ' + Hh, width: '100%', style: 'max-width:240px;touch-action:none;background:var(--raised,#1C1F27);border-radius:12px', role: 'img', 'aria-label': 'Easing curve editor' });
    const path = mk('path', { fill: 'none', stroke: '#D6AD70', 'stroke-width': 3 }), l1 = mk('line', { stroke: '#9AA0AD', 'stroke-width': 1 }), l2 = mk('line', { stroke: '#9AA0AD', 'stroke-width': 1 });
    const h1 = mk('circle', { r: 11, fill: '#F4F0E8', stroke: '#D6AD70', 'stroke-width': 3 }), h2 = mk('circle', { r: 11, fill: '#F4F0E8', stroke: '#D6AD70', 'stroke-width': 3 });
    svg.append(mk('rect', { x: pad, y: pad, width: W - 2 * pad, height: Hh - 2 * pad, fill: 'none', stroke: '#2A2E38' }), path, l1, l2, h1, h2);
    const draw = () => { let d = ''; for (let i = 0; i <= 40; i++) { const t = i / 40; d += (i ? 'L' : 'M') + sx(t).toFixed(1) + ' ' + sy(M.bezier(pts[0], pts[1], pts[2], pts[3], t)).toFixed(1); } path.setAttribute('d', d);
      l1.setAttribute('x1', sx(0)); l1.setAttribute('y1', sy(0)); l1.setAttribute('x2', sx(pts[0])); l1.setAttribute('y2', sy(pts[1])); l2.setAttribute('x1', sx(1)); l2.setAttribute('y1', sy(1)); l2.setAttribute('x2', sx(pts[2])); l2.setAttribute('y2', sy(pts[3]));
      h1.setAttribute('cx', sx(pts[0])); h1.setAttribute('cy', sy(pts[1])); h2.setAttribute('cx', sx(pts[2])); h2.setAttribute('cy', sy(pts[3])); };
    const drag = (hd, ix) => { hd.addEventListener('pointerdown', (e) => { e.preventDefault(); hd.setPointerCapture(e.pointerId);
      const mv = (ev) => { const r = svg.getBoundingClientRect(), k = W / r.width, x = ((ev.clientX - r.left) * k - pad) / (W - 2 * pad), y = (Hh - pad - (ev.clientY - r.top) * k) / (Hh - 2 * pad); pts[ix * 2] = Math.max(0, Math.min(1, x)); pts[ix * 2 + 1] = Math.max(-0.5, Math.min(1.5, y)); draw(); };
      const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); const name = 'bz:' + pts.map((v) => v.toFixed(2)).join(','); edit(() => M.setEase(c, lt(), name, false)); };
      hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up); }); };
    drag(h1, 0); drag(h2, 1); draw();
    return h('div', null, sect('Curve (drag the handles)'), svg);
  }

  /* ---------- transform + keyframes ---------- */
  PANELS.transform = {
    title: 'Animate', keep: true, needsSel: true,
    build(body) {
      const f = sc(); if (!f) { body.append(h('p', { class: 'empty' }, 'Select a clip to animate.')); return; } const c = f.c, media = c.type === 'video' || c.type === 'image' || c.type === 'compound', lt = () => clamp(S.eng.t - c.start, 0, c.dur), rows = [];
      const kf = h('button', { class: 'btn kfbtn', onclick: () => edit(() => { M.toggleKf(c, lt()); }) }, I('diamond', 16), 'Keyframe at playhead');
      const sl = (label, prop, min, max, step, fmt) => { const r = slider(label, min, max, step, () => M.propAt(c, prop, lt()), (v) => { M.setProp(c, prop, v, lt()); }, fmt); rows.push(r); return r; };
      const ez = h('div'); const drawEase = () => { ez.innerHTML = ''; const cur = M.easeAt(c, lt()); if (!cur) return; ez.append(sect('Easing into next keyframe'), h('div', { class: 'chips' }, M.EASINGS.map((e) => h('button', { class: 'chip' + (cur === e[0] ? ' on' : ''), onclick: () => edit(() => M.setEase(c, lt(), e[0], false)) }, e[1])).concat(h('button', { class: 'chip', onclick: () => edit(() => M.setEase(c, 0, cur, true)) }, 'Use for all'))), easeEditor(cur)); };
      body.append(kf, kfNav(c), ez);
      if (root.EdMotion && /^(video|image|sticker|text|compound)$/.test(c.type)) body.append(...root.EdMotion.panel(c));
      if (media || c.type === 'sticker') {
        const pickAnim = (key, v) => { edit(() => { c[key] = v; if (key === 'aCombo') { c.aIn = c.aOut = 'none'; } else c.aCombo = 'none'; }); previewAt(key === 'aOut' ? c.start + c.dur - 0.9 : c.start, key === 'aCombo' ? 2500 : 1200); };
        body.append(sect('In'), chips(M.CLIP_IN, c.aIn || 'none', (v) => pickAnim('aIn', v)), sect('Out'), chips(M.CLIP_OUT, c.aOut || 'none', (v) => pickAnim('aOut', v)),
          sect('Combo'), chips(M.COMBOS, c.aCombo || 'none', (v) => pickAnim('aCombo', v)), slider('In / out time', 0.15, 1.5, 0.05, () => c.aDur || 0.45, (v) => { c.aDur = v; }, (v) => v.toFixed(2) + 's'));
      }
      if (c.type === 'image') body.append(sect('Photo auto motion'), h('div', { class: 'chips' }, h('button', { class: 'chip' + (c.motion ? ' on' : ''), onclick: () => { edit(() => M.autoMotion(S.p, c)); previewAt(c.start, Math.min(3000, c.dur * 1000)); } }, 'This photo'),
        h('button', { class: 'chip', onclick: () => { let n = 0; edit(() => { n = M.autoMotionAll(S.p); }); toast(n + (n === 1 ? ' photo' : ' photos') + ' now moving'); } }, 'All photos')));
      body.append(sect('Motion presets'), h('div', { class: 'chips' }, [['zoomIn', 'Zoom in'], ['zoomOut', 'Zoom out'], ['panL', 'Pan left'], ['panR', 'Pan right'], ['drift', 'Drift'], ['spin', 'Spin'], ['pop', 'Pop'], ['fadeIn', 'Fade in']].map((p) => h('button', { class: 'chip', onclick: () => { edit(() => M.applyKfPreset(c, p[0])); previewAt(c.start, Math.min(3000, c.dur * 1000)); } }, p[1])).concat(M.hasKf(c) ? [h('button', { class: 'chip warn', onclick: () => edit(() => { M.clearMotion(c); }) }, 'Clear')] : [])),
        sect('Align to canvas'), alignRow(c, lt),
        sect('Transform'), sl('Scale', 's', 0.1, 4, 0.01, (v) => Math.round(v * 100) + '%'), ...(media ? [sl('Width', 'sx', 0.1, 3, 0.01, (v) => Math.round(v * 100) + '%'), sl('Height', 'sy', 0.1, 3, 0.01, (v) => Math.round(v * 100) + '%'), sl('Anchor X', 'ax', -0.5, 0.5, 0.01, (v) => Math.round(v * 100) + '%'), sl('Anchor Y', 'ay', -0.5, 0.5, 0.01, (v) => Math.round(v * 100) + '%')] : []), sl('Rotation', 'r', -360, 360, 1, (v) => Math.round(v) + '°'),
        sl('Position X', 'x', -1, 1, 0.005, (v) => Math.round(v * 100) + '%'), sl('Position Y', 'y', -1, 1, 0.005, (v) => Math.round(v * 100) + '%'), sl('Opacity', 'o', 0, 1, 0.01, (v) => Math.round(v * 100) + '%'));
      if (media) body.append(h('div', { class: 'chips' }, h('button', { class: 'chip' + (c.fit === 'fill' ? ' on' : ''), onclick: () => edit(() => { c.fit = c.fit === 'fill' ? 'fit' : 'fill'; }) }, c.fit === 'fill' ? 'Fill frame' : 'Fit in frame'),
        h('button', { class: 'chip' + (c.tf.fx ? ' on' : ''), onclick: () => edit(() => { c.tf.fx = !c.tf.fx; }) }, 'Flip H'), h('button', { class: 'chip' + (c.tf.fy ? ' on' : ''), onclick: () => edit(() => { c.tf.fy = !c.tf.fy; }) }, 'Flip V'),
        h('button', { class: 'chip', onclick: () => edit(() => { M.setProp(c, 'r', M.propAt(c, 'r', lt()) + 90, lt()); }) }, 'Rotate 90°')), sect('Blend'), chips(M.BLENDS, c.blend, (v) => edit(() => { c.blend = v; })),
        sect('Shadow and outline'), ...[['Drop shadow', 'shadow', 40], ['Outline', 'outline', 12], ['Glow', 'glow', 40]].map(([label, key, max]) => slider(label, 0, max, 1, () => (c.deco && c.deco[key]) || 0, (v) => { c.deco = Object.assign({}, c.deco, { [key]: v }); }, (v) => String(Math.round(v)))),
        chips([['solid', 'Solid'], ['double', 'Double'], ['echo', 'Echo']], (c.deco && c.deco.ostyle) || 'solid', (v) => edit(() => { c.deco = Object.assign({}, c.deco, { ostyle: v }); })),
        chips(M.DECO_COLORS, (c.deco && c.deco.color) || M.DECO_COLORS[0][0], (v) => edit(() => { c.deco = Object.assign({}, c.deco, { color: v }); })));
      S.refresh = () => { kf.classList.toggle('on', M.KF_PROPS.some((q) => (c.kf[q] || []).some((k) => Math.abs(k.t - lt()) < 0.04))); rows.forEach((r) => r.sync()); drawEase(); }; S.refresh();
    }
  };

  /* ---------- transitions ---------- */
  PANELS.transition = {
    title: 'Transition', keep: true, needsSel: true,
    build(body) {
      const f = sc(), T = root.EdTrans, prev = f && M.trPrev(S.p, f.c);
      if (!prev) { body.append(h('p', { class: 'empty' }, 'Select a clip that follows another clip on the main track (or touches the one before it on an overlay track), or tap the small icon between two clips.')); return; } const c = f.c;
      const demo = () => previewAt(c.start - Math.max(0.5, (c.tr ? c.tr.dur : 0.6)), 1800);
      const set = (id) => { edit(() => { if (!id) { T.dropSound(S.p, c); c.tr = null; } else T.retype(c, id); }); if (id) demo(); };
      /* F494: favourites (built-in and library) in one strip, starred from either list */
      const favIds = T.favs(), nameOf = (id) => { const b = M.TRANSITIONS.find((t) => t.id === id); if (b) return b.n; const g = root.EdGL && root.EdGL.all && root.EdGL.all().find((t) => t.id === id); return g ? g.n : String(id).replace(/^gl\./, ''); };
      body.append(sect('Favourites'));
      if (!favIds.length) body.append(h('p', { class: 'mut', 'data-fav-empty': '1' }, 'Tap the star on a transition to keep it here.'));
      else body.append(h('div', { class: 'grid trf', 'data-lib': 'tr-favs' }, favIds.map((id) => h('div', { class: 'tilewrap' },
        h('button', { class: 'tile trt' + (c.tr && c.tr.type === id ? ' on' : ''), 'data-tr': id, onclick: () => { edit(() => { T.retype(c, id); }); demo(); } }, root.EdPreviews && M.TRANSITIONS.some((t) => t.id === id) ? root.EdPreviews.tile('tr', id) : h('i', { class: 'trd none' }), h('span', null, nameOf(id))),
        h('button', { class: 'fav on', 'aria-label': 'Remove ' + nameOf(id) + ' from favourites', 'aria-pressed': 'true', onclick: () => { T.toggleFav(id); U.renderSheet(); } }, '★')))));
      body.append(sect('Built in'));
      body.append(h('div', { class: 'grid tr' }, [{ id: '', n: 'None' }].concat(M.TRANSITIONS).map((t) => {
        const tile = h('button', { class: 'tile trt' + ((c.tr ? c.tr.type : '') === t.id ? ' on' : ''), 'data-tr': t.id, onclick: () => set(t.id) }, (t.id && root.EdPreviews ? root.EdPreviews.tile('tr', t.id) : h('i', { class: 'trd none' })), h('span', null, t.n));
        if (!t.id) return tile; const on = favIds.includes(t.id);
        return h('div', { class: 'tilewrap' }, tile, h('button', { class: 'fav' + (on ? ' on' : ''), 'aria-label': 'Favourite ' + t.n, 'aria-pressed': String(on), onclick: () => { T.toggleFav(t.id); U.renderSheet(); } }, '★'));
      })));
      if (!c.tr) return;
      body.append(slider('Duration', 0.2, 2, 0.05, () => c.tr.dur, (v) => { c.tr.dur = v; }, (v) => v.toFixed(2) + 's'));
      /* F489 direction: only the transitions that have one */
      if (T.hasDir(c.tr.type)) { const sp = T.DIRS[c.tr.type]; body.append(sect('Direction'), h('div', { 'data-ctl': 'dir' }, chips(sp.opts, T.dirOf(c.tr.type, c.tr), (v) => { edit(() => { c.tr.dir = v; }); demo(); }))); }
      /* F488 easing */
      body.append(sect('Easing'), h('div', { 'data-ctl': 'ease' }, chips([['', 'Default']].concat(M.EASINGS), c.tr.ease || '', (v) => { edit(() => { if (v) c.tr.ease = v; else delete c.tr.ease; }); demo(); })));
      /* F490 sound */
      const snd = h('div', { 'data-ctl': 'sound' }); body.append(sect('Sound'), snd);
      const hasClip = () => T.linked(S.p, c).length > 0;
      if (c.tr.snd) snd.append(h('p', { class: 'mut' }, 'Sound: ' + c.tr.snd.n + (hasClip() ? '' : ' (its clip was deleted)')), h('button', { class: 'btn', 'data-act': 'snd-remove', onclick: () => { edit(() => { T.dropSound(S.p, c); }); } }, 'Remove sound'));
      const list = h('div', { 'data-lib': 'tr-sounds' }), cats = h('div', { class: 'libbar' }), cnt = h('p', { class: 'mut' }, 'Loading sounds…'); let all = [], cat = T.CATS[0], pv = null;
      const stop = () => { if (pv) { try { pv.pause(); } catch (_) { /* already stopped */ } pv = null; } };
      const fill = () => {
        const rows = all.filter((s) => s.cat === cat); cnt.textContent = rows.length ? '' : 'No sounds here. Connect once, then they work offline.'; list.textContent = '';
        rows.forEach((s) => list.append(h('div', { class: 'sfxrow', 'data-snd': s.id },
          h('button', { class: 'btn', 'aria-label': 'Play ' + s.n, onclick: async () => { try { stop(); const m = await T.blobOf(s), u = URL.createObjectURL(m.blob); pv = new Audio(u); pv.onended = () => URL.revokeObjectURL(u); pv.play().catch(() => {}); } catch (_) { U.toast('Could not load that sound. Check your connection.'); } } }, '▶'),
          h('div', { class: 'nm' }, h('b', null, s.n), h('span', { class: 'mut small' }, s.dur.toFixed(1) + 's')),
          h('button', { class: 'btn', 'data-act': 'snd-use', onclick: async () => {
            try {
              const m = await T.blobOf(s); stop();
              await U.importBlobs([{ blob: m.blob, name: m.name }], { at: T.soundAt(c, s), audio: true, mark: (n) => { T.linked(S.p, c).forEach((x) => M.removeClip(S.p, x.id)); n.trFor = c.id; c.tr.snd = { id: s.id, n: s.n, src: s.src }; } });
              S.sel = c.id; S.tool = 'transition'; U.renderTimeline(); U.renderTools(); U.renderSheet(); /* importing closes the tool and selects the sound; go back to the transition */
            } catch (_) { U.toast('Could not load that sound. Check your connection.'); }
          } }, c.tr.snd && c.tr.snd.id === s.id ? 'Swap' : 'Use'))));
      };
      const chipsFill = () => { cats.textContent = ''; T.CATS.concat('Generated').forEach((k) => { if (all.some((s) => s.cat === k)) cats.append(h('button', { class: 'chip' + (cat === k ? ' on' : ''), onclick: () => { cat = k; chipsFill(); fill(); } }, k)); }); };
      snd.append(cats, cnt, list);
      T.sounds().then((l) => { all = l; if (!all.some((s) => s.cat === cat) && all.length) cat = all[0].cat; chipsFill(); fill(); }, () => { cnt.textContent = 'Sounds could not load.'; });
      body.append(h('button', { class: 'btn', onclick: () => edit(() => { const m = M.mainTrack(S.p); m.clips.forEach((x, i) => { if (i > 0) x.tr = T.copyOf(c.tr); }); }) }, 'Apply to all cuts'));
    }
  };

  /* ---------- export ---------- */
  U.openExport = async function () {
    if (!M.duration(S.p)) { toast('Add something to the timeline first'); return; }
    const E = root.EdExport, caps = E ? await E.capabilities(S.p.ratio).catch(() => ({ mp4: false })) : { mp4: false }, rec = !!(root.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
    if (!caps.mp4 && !rec) { U.modal([h('h3', null, 'Export not supported here'), h('p', { class: 'mut' }, 'This browser cannot record or encode video from the editor. Open Genesis in Chrome on Android or desktop to export.'), h('button', { class: 'btn key', onclick: (e) => e.target.closest('.modal').remove() }, 'OK')]); return; }
    const pj = E && E.pendingJob ? await E.pendingJob(S.p).catch(() => null) : null, banner = h('div');
    const low = (navigator.deviceMemory || 8) <= 4, top = caps.mp4 ? caps.maxRes : 1080;
    const o = { res: low ? 720 : Math.min(1080, top || 1080), fps: 30, q: 0.16, fmt: caps.mp4 ? 'mp4' : 'webm', preset: 'custom', inT: S.p.range ? S.p.range.in : null, outT: S.p.range ? S.p.range.out : null }, box = h('div'), pre = h('div', { class: 'preflight' }); let m, free = null, loud = null;
    if (pj && caps.mp4) {
      const pct = Math.round(pj.pct * 100), gone = () => banner.remove();
      banner.className = 'resume'; banner.append(h('b', null, 'Unfinished export · ' + pct + '%'),
        h('p', { class: 'mut' }, pj.valid ? 'It was paused or interrupted. Resuming keeps everything already encoded.' : 'You changed the edit since then, so it cannot be resumed.'),
        h('div', { class: 'chips' }, pj.valid ? h('button', { class: 'chip on', 'data-act': 'resume', onclick: () => { m.close(); run(o, pj.job); } }, 'Resume') : '', h('button', { class: 'chip', 'data-act': 'discard', onclick: async () => { await E.discardJob(S.p); gone(); } }, 'Discard')));
    }
    /* named stops: a slider plus the same values as buttons, so both thumbs and keyboards work */
    const stops = (label, opts, cur, set) => {
      const i = Math.max(0, opts.findIndex((x) => x[0] === cur));
      const rng = h('input', { type: 'range', min: 0, max: opts.length - 1, step: 1, value: i, 'aria-label': label, 'aria-valuetext': opts[i][1] });
      rng.addEventListener('change', () => { set(opts[+rng.value][0]); });
      const num = h('input', { type: 'number', class: 'numfld', value: cur, min: opts[0][0], max: opts[opts.length - 1][0], 'aria-label': label + ' as a number', inputmode: 'numeric' });
      num.addEventListener('change', () => { const v = +num.value; if (!isFinite(v)) { num.value = cur; return; } set(opts.reduce((b, x) => Math.abs(x[0] - v) < Math.abs(b[0] - v) ? x : b)[0]); });
      return h('div', { class: 'stops' }, h('div', { class: 'sh' }, h('span', null, label), h('output', null, opts[i][1]), num), rng,
        h('div', { class: 'chips' }, opts.map((x) => h('button', { class: 'chip' + (x[0] === cur ? ' on' : ''), 'aria-pressed': String(x[0] === cur), onclick: () => set(x[0]) }, x[1]))));
    };
    const size = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
    const draw = () => {
      box.innerHTML = ''; const r = M.ratioOf(S.p.ratio), full = M.duration(S.p), mp4 = o.fmt === 'mp4', OPT = root.EdExportOpts, rg = mp4 && OPT && (o.inT != null || o.outT != null) ? OPT.clampRange(o.inT, o.outT, full) : null, dur = rg ? rg.duration : full, maxRes = mp4 ? caps.maxRes : 1080;
      if (o.res > maxRes) o.res = maxRes;
      const can60 = !mp4 || !caps.fps60 || caps.fps60[o.res] !== false; const can120 = mp4 && !!caps.fps120 && caps.fps120[o.res] === true; if (o.fps > 60 && !can120) o.fps = can60 ? 60 : 30; if (o.fps > 30 && !can60) o.fps = 30;
      const resOpts = [[480, '480p'], [540, '540p'], [720, '720p'], [1080, '1080p'], [1440, '2K'], [2160, '4K']].filter((x) => x[0] <= maxRes);
      const fpsOpts = [[24, '24'], [25, '25'], [30, '30'], [50, '50'], [60, '60'], [120, '120']].filter((x) => x[0] <= 30 || (x[0] <= 60 ? can60 : can120));
      box.append(stops('Resolution', resOpts, o.res, (v) => { o.res = v; o.preset = 'custom'; draw(); }), stops('Frame rate', fpsOpts, o.fps, (v) => { o.fps = v; o.preset = 'custom'; draw(); }),
        o.fps > 60 ? h('p', { class: 'mut small' }, '120 fps takes about four times as long as 30 fps and makes a larger file. Clips filmed at 30 fps will just repeat frames; it pays off for 120 fps footage and fast animation.') : '',
        sect('Quality'), chips([[0.1, 'Smaller'], [0.16, 'Recommended'], [0.26, 'Higher']], o.q, (v) => { o.q = v; draw(); }));
      if (mp4 && OPT) {
        const fld = (label, key, fallback) => { const i = h('input', { type: 'number', class: 'numfld', min: 0, max: full, step: 0.1, 'aria-label': label + ' in seconds', value: (o[key] == null ? fallback : o[key]).toFixed(1) });
          i.addEventListener('change', () => { const v = parseFloat(i.value); o[key] = isFinite(v) ? Math.max(0, Math.min(full, v)) : null; draw(); }); return h('label', { class: 'rng' }, h('span', null, label), i); };
        box.append(sect('Range'), h('div', { class: 'chips' }, fld('In', 'inT', 0), fld('Out', 'outT', full),
          h('button', { class: 'chip', onclick: () => { o.inT = S.eng.t; if (o.outT != null && o.outT <= o.inT) o.outT = null; draw(); } }, 'In = playhead'), h('button', { class: 'chip', onclick: () => { o.outT = S.eng.t; if (o.inT != null && o.inT >= o.outT) o.inT = null; draw(); } }, 'Out = playhead'),
          rg ? h('button', { class: 'chip', onclick: () => { o.inT = null; o.outT = null; draw(); } }, 'Whole video') : ''));
        if (rg) box.append(h('p', { class: 'mut' }, 'Exporting ' + rg.start.toFixed(1) + ' s to ' + rg.end.toFixed(1) + ' s (' + rg.duration.toFixed(1) + ' s).'));
      }
      if (root.Ed40 && root.Ed40.panel) box.append(root.Ed40.panel(o, { draw: () => draw(), mp4, close: () => m.close() }));
      box.append(sect('Single frame'), h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'saveframe', onclick: async () => { try { const snap = async () => { await S.eng.renderAt(S.eng.t); await root.EdExportOpts.saveFrame(S.eng.cv, (S.p.name || 'frame').replace(/[^\w\- ]+/g, '') + '-' + S.eng.t.toFixed(2) + 's.png'); }; if (root.Ed121UI) await root.Ed121UI.atFullSize(snap); else await snap(); toast('Frame saved'); } catch (e) { toast(e.message || 'Could not save the frame'); } } }, 'Save frame at playhead')));
      if (low && o.res > 720) box.append(h('p', { class: 'warnline' }, I('warn', 16), ' This phone is on the low tier. ' + o.res + 'p may be slow or run out of memory.'));
      if (E) box.append(sect('For'), h('div', { class: 'chips' }, E.PRESETS.map((p) => h('button', { class: 'chip' + (o.preset === p.id ? ' on' : ''), onclick: () => { o.preset = p.id; o.res = Math.min(p.res, caps.mp4 ? caps.maxRes : 1080); o.fps = p.fps; o.q = 0.16; if (caps.mp4) o.fmt = 'mp4'; draw(); } }, p.label))));
      const pr = E && E.PRESETS.find((p) => p.id === o.preset); if (pr && pr.ratio !== S.p.ratio) box.append(h('p', { class: 'mut' }, 'This project is ' + S.p.ratio + ' and ' + pr.label + ' is usually ' + pr.ratio + '. Change the canvas in Ratio if you want it to fill the screen.'));
      if (caps.mp4 && rec) box.append(sect('Format'), chips([['mp4', 'MP4 (fast)'], ['webm', 'WebM (real time)']], o.fmt, (v) => { o.fmt = v; draw(); }));
      const long = E ? E.longSide(o.res, r) : o.res, bytes = (mp4 && o.mbps ? o.mbps * 1e6 : E ? E.bitrateFor(long, o.res, o.fps, o.q) : long * o.res * o.fps * o.q) * dur / 8;
      const last = S.lastExport, secs = !mp4 ? dur : (last && last.rate ? dur * last.rate * (long * o.res * o.fps) / last.px : null);
      const time = secs == null ? 'Known after first export' : secs < 60 ? 'About ' + Math.max(1, Math.ceil(secs)) + ' s' : 'About ' + Math.ceil(secs / 60) + ' min';
      box.append(h('dl', { class: 'est' }, [['Size', size(bytes)], ['Time', time], ['Free space', free == null ? 'Unknown' : size(free)]].map((x) => h('div', null, h('dt', null, x[0]), h('dd', null, x[1])))));
      if (free != null && free < bytes * 2) box.append(h('p', { class: 'warnline' }, I('warn', 16), ' Storage is nearly full. Clean up before exporting.'));
    };
    /* pre-flight: everything that could surprise the person, named before they commit */
    const line = (kind, text, action) => h('div', { class: 'pf ' + kind }, (kind === 'pro' && window.GenesisPro ? window.GenesisPro.badge('tag') : h('b', { 'aria-hidden': 'true' }, kind === 'ok' ? I('check', 16) : kind === 'warn' ? I('warn', 16) : kind === 'ai' ? [I('sparkles', 14), ' AI'] : 'PRO')), h('span', null, text), action || '');
    const preflight = () => {
      pre.innerHTML = '';
      const clips = []; S.p.tracks.forEach((t) => { if (!t.hidden) t.clips.forEach((c) => clips.push(c)); });
      const safe = root.Ed121 && root.Ed121UI ? root.Ed121UI.scan(root.Ed121.PLATFORMS.find((p) => p.id === (() => { try { return JSON.parse(localStorage.getItem('genesis.safe') || '""'); } catch (_) { return ''; } })())) : [];
      if (safe.length) pre.append(line('warn', safe.length + ' text item' + (safe.length === 1 ? ' is' : 's are') + ' under the buttons of the app you chose in Safe areas.'));
      const pro = clips.filter((c) => c.pro);
      if (pro.length) pre.append(line('pro', (window.GenesisPro ? window.GenesisPro.COPY.proAtExport(pro.map((c) => c.proName || c.type)) : pro.length + ' Pro item' + (pro.length > 1 ? 's' : '') + ': ' + pro.map((c) => c.proName || c.type).join(', ') + '. Replace with free or upgrade.'), h('span', { class: 'pf-actions' }, h('button', { class: 'chip', onclick: () => { edit(() => pro.forEach((c) => { delete c.pro; delete c.proName; if (c.type === 'fx') M.removeClip(S.p, c.id); })); preflight(); } }, 'Replace with free'), h('a', { class: 'chip', href: 'subscription.html' }, 'Upgrade'))));
      const missing = Array.from(new Set(clips.filter((c) => c.assetId && !S.blobs[c.assetId]).map((c) => (S.p.assets[c.assetId] || {}).name || 'a file')));
      if (missing.length) pre.append(line('warn', 'Missing media: ' + missing.join(', ') + '. It will be left out.'));
      if (clips.some((c) => M.cutoutOn ? M.cutoutOn(c) : c.cutout && c.cutout.on)) pre.append(line('ai', 'Cutout is rendered again at export quality, so it takes longer.'));
      if (loud) pre.append(line(loud[0], loud[1]));
      if (root.Ed42UI) pre.append(line('warn', 'Look for clipping, black frames, missing media, soft pictures and cut-off text.', h('button', { class: 'chip', 'data-act': 'export-quality', onclick: () => { m.close(); root.Ed42UI.openQuality({ back: U.openExport }); } }, 'Quality check')));
      pre.append(line('ok', S.p.outro && S.p.outro.on ? 'Genesis ending plays after your video. Switch it off above if you do not want it.' : S.p.watermark && S.p.watermark.enabled ? 'Only your own watermark. No Genesis watermark or end card.' : 'No watermark and no end card are added.'));
    };
    draw(); preflight();
    const sheet = U.modal([h('div', { class: 'exhead' }, h('h3', null, 'Export video'), h('button', { class: 'ibtn', 'aria-label': 'Close', onclick: () => m.close() }, I('close', 22))), h('div', { class: 'exbody' }, banner, box, pre),
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn key', onclick: () => { m.close(); run(o); } }, 'Export'))]);
    m = sheet; sheet.card.classList.add('exsheet');
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then((q) => { free = Math.max(0, (q.quota || 0) - (q.usage || 0)); if (box.isConnected) draw(); }).catch(() => {});
    const L = root.GenesisLoudness, dur = M.duration(S.p);
    if (E && E.mixAudio && L && root.OfflineAudioContext && dur <= 300) {
      loud = ['ok', 'Checking loudness…']; preflight();
      E.mixAudio(S.eng, dur).then((buf) => {
        if (!buf) loud = ['warn', 'This video has no sound.'];
        else { const v = L.measure([buf.getChannelData(0), buf.getChannelData(1)], buf.sampleRate); loud = !isFinite(v) ? ['warn', 'This video is silent.'] : Math.abs(v + 16) <= 1 ? ['ok', 'Loudness on target, ' + v.toFixed(1) + ' LUFS'] : ['warn', 'Loudness ' + v.toFixed(1) + ' LUFS. The target is -16; Mix can match it.']; }
        if (pre.isConnected) preflight();
      }).catch(() => { loud = null; if (pre.isConnected) preflight(); });
    }
  };
  async function run(o, resumeJob) {
    const r = M.ratioOf(S.p.ratio), E = root.EdExport, long = E ? E.longSide(o.res, r) : Math.round(o.res * Math.max(r.w, r.h) / Math.min(r.w, r.h)), opt = { long, fps: o.fps, codecName: o.codec || undefined, bitrate: o.fmt === 'mp4' && o.mbps ? o.mbps * 1e6 : E ? E.bitrateFor(long, o.res, o.fps, o.q) : Math.round(long * o.res * o.fps * o.q) };
    if (resumeJob) opt.resume = resumeJob; else if (o.fmt === 'mp4' && (o.inT != null || o.outT != null)) opt.range = { start: o.inT == null ? 0 : o.inT, end: o.outT == null ? M.duration(S.p) : o.outT }; let paused = false; if (U.beforeExport) { try { U.beforeExport(); } catch (_) { /* optional */ } }
    const bar = h('div', { class: 'bar' }, h('i')), pct = h('b', null, '0%'), note = h('p', { class: 'mut' }, 'Keep this screen open until it finishes.'); U.selectClip(null); const t0 = performance.now(), canResume = o.fmt === 'mp4' && !!(E && E.pendingJob);
    const m = U.modal([h('h3', null, resumeJob ? 'Resuming export…' : 'Exporting…'), bar, pct, note,
      h('div', { class: 'mbtns' }, canResume ? h('button', { class: 'btn', 'data-act': 'pause', onclick: () => { paused = true; if (opt.cancel) opt.cancel(true); } }, 'Pause & save') : '', h('button', { class: 'btn', 'data-act': 'cancel', onclick: () => { if (opt.cancel) opt.cancel(false); } }, 'Cancel'))], { lock: true });
    m.card.classList.add('exporting'); m.card.style.setProperty('--ar', r.w + ' / ' + r.h); m.card.style.setProperty('--p', '0');
    let wl = null; try { wl = await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
    opt.onProgress = (p) => { bar.firstChild.style.width = (p * 100) + '%'; pct.textContent = Math.round(p * 100) + '%'; m.card.style.setProperty('--p', String(Math.round(p * 1000) / 10)); };
    opt.onStatus = (t) => { note.textContent = t; };
    S.eng.setProxy(false);
    try { const blob = o.fmt === 'mp4' ? await E.exportMp4(S.eng, opt) : await S.eng.exportVideo(opt); m.close(); if (!blob) { toast(paused ? 'Export paused. Open Export to resume it.' : 'Export cancelled'); return; } const ms = Math.round(performance.now() - t0), d = M.duration(S.p); S.lastExport = { fmt: o.fmt, ms, bytes: blob.size, res: o.res, rate: o.fmt === 'mp4' && d ? ms / 1000 / d : null, px: long * o.res * o.fps }; result(blob); }
    catch (e) {
      m.close(); const lower = [2160, 1440, 1080, 720, 540, 480].find((x) => x < o.res); let f;
      f = U.modal([h('h3', null, 'Export stopped at ' + pct.textContent), h('p', null, 'Your project is safe.' + (lower ? ' Try ' + lower + 'p.' : '')), h('p', { class: 'mut' }, String(e && e.message ? e.message : e) + (o.fmt === 'mp4' ? ' What was already encoded is kept; open Export to resume.' : '')),
        h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => f.close() }, 'Close'), lower ? h('button', { class: 'btn key', onclick: () => { f.close(); run(Object.assign({}, o, { res: lower })); } }, 'Try ' + lower + 'p') : '')]);
    }
    finally { S.eng.setProxy(true); if (wl && wl.release) wl.release(); U.updPlay(); }
  }

  /* Send to Studio: Studio takes images as backgrounds, so the current frame becomes a custom environment (same store Studio's own upload uses). */
  async function sendFrameToStudio() {
    try {
      S.eng.pause(); U.updPlay(); const src = S.eng.cv, k = Math.min(1, 1280 / Math.max(src.width, src.height)), c = document.createElement('canvas');
      c.width = Math.round(src.width * k); c.height = Math.round(src.height * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL('image/jpeg', 0.85), id = 'custom-' + Date.now(); let list = []; try { list = JSON.parse(localStorage.getItem('vs_custom_environments') || '[]') || []; } catch (e) { list = []; }
      list.push({ id, name: S.p.name + ' frame', dataUrl }); localStorage.setItem('vs_custom_environments', JSON.stringify(list));
      toast('Frame saved as a Studio background'); setTimeout(() => { location.href = 'studio.html?env=' + encodeURIComponent(id); }, 700);
    } catch (e) { toast('Could not save the frame. Free up browser storage and try again.'); }
  }
  function result(blob) {
    const url = URL.createObjectURL(blob), name = (S.p.name.replace(/[^\w-]+/g, '_') || 'video') + (blob.type.indexOf('mp4') >= 0 ? '.mp4' : '.webm'); let m;
    const btns = [h('a', { class: 'btn key', href: url, download: name }, I('download', 18), 'Save to device')];
    if (root.VS && root.VS.storage) {
      let savedId = null; const libBtn = h('button', { class: 'btn', onclick: async () => {
        if (savedId) { location.href = 'take.html?id=' + encodeURIComponent(savedId); return; }
        try { savedId = await root.VS.storage.saveRecording(blob, { title: S.p.name + ' (edit)', createdAt: new Date().toLocaleString(), source: 'editor', aspect: S.p.ratio }); toast('Saved to your Genesis library'); libBtn.textContent = 'Open in library'; } catch (er) { toast('Could not save to library'); }
      } }, 'Save to Genesis library'); btns.push(libBtn);
    }
    btns.push(h('button', { class: 'btn', onclick: () => sendFrameToStudio() }, 'Use a frame in Studio'));
    if (navigator.canShare && navigator.canShare({ files: [new File([blob], name, { type: blob.type })] })) btns.push(h('button', { class: 'btn', onclick: () => navigator.share({ files: [new File([blob], name, { type: blob.type })], title: S.p.name }).catch(() => {}) }, I('share', 18), 'Share'));
    if (root.EdTeamShare) btns.push(root.EdTeamShare.reviewButton(blob), root.EdTeamShare.teamButton());
    const credits = root.EdMusicLogic && root.EdMusicLogic.creditsForProject ? root.EdMusicLogic.creditsForProject(S.p) : '';
    const parts = [h('h3', null, 'Your video is ready'),
      h('p', { class: 'mut' }, (S.lastExport && S.lastExport.res ? S.lastExport.res + 'p · ' : '') + (blob.size / 1e6).toFixed(1) + ' MB'),
      h('video', { src: url, controls: true, playsinline: true, class: 'rvid' })];
    if (credits) {
      const field = h('textarea', { class: 'audius-credit-text', rows: 5, readonly: true, 'aria-label': 'Audius music credits' });
      field.value = credits;
      const copy = h('button', { class: 'btn', type: 'button', onclick: async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(credits);
          else { field.focus(); field.select(); if (!document.execCommand('copy')) throw new Error('copy unavailable'); }
          toast('Music credits copied. Add them to your video description.');
        } catch (_) { field.focus(); field.select(); toast('Select and copy the music credits above.'); }
      } }, 'Copy music credits');
      parts.push(h('div', { class: 'audius-export-credits' },
        h('b', null, 'Music credits for your video description'),
        h('p', { class: 'mut small' }, 'Keep these credits with your exported video.'),
        field, copy));
    }
    parts.push(h('div', { class: 'rbtns' }, btns), h('button', { class: 'btn', onclick: () => m.close() }, 'Done'));
    m = U.modal(parts);
  }

  U.ui = { slider, chips, swatches, tabs, sect, pick, sc, previewAt, mediaTargets, run };
  U.boot();
})(window);
