/* Phase 3 device intelligence: import, timelines, track identity, caption interchange and privacy controls.
   This module extends the existing editor; imported media and timeline edits remain ordinary undoable project data. */
(function (root) {
  'use strict';

  const pad = (n, w) => String(n).padStart(w || 2, '0');
  const copy = (v) => JSON.parse(JSON.stringify(v));
  let seqCounter = 0;
  const uid = (prefix) => (prefix || 'id') + '_' + Date.now().toString(36) + '_' + (++seqCounter).toString(36);

  function naturalCompare(a, b) {
    return String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
  }
  function orderSequenceFiles(files) {
    const still = Array.from(files || []).filter((f) => /\.(png|jpe?g|webp|avif|bmp|tiff?)$/i.test(f.name || '') ||
      /^image\/(png|jpeg|webp|avif|bmp|tiff)$/i.test(f.type || ''));
    return still.sort((a, b) => naturalCompare(a.name, b.name));
  }
  function sequenceFrameMap(files, fps, start) {
    const rate = Number(fps);
    if (!isFinite(rate) || rate < 1 || rate > 120) throw new Error('Frame rate must be between 1 and 120 fps.');
    return Array.from(files || []).map((file, index) => ({
      file: file, index: index, start: Math.max(0, Number(start) || 0) + index / rate, duration: 1 / rate
    }));
  }

  function sanitizeSvgText(source) {
    let text = String(source || '').replace(/^\uFEFF/, '').trim();
    if (!text || text.length > 5 * 1024 * 1024) throw new Error('SVG is empty or larger than 5 MB.');
    if (!/<svg(?:\s|>)/i.test(text) || !/<\/svg\s*>/i.test(text)) throw new Error('This file is not a complete SVG document.');

    if (root.DOMParser && root.XMLSerializer) {
      const doc = new root.DOMParser().parseFromString(text, 'image/svg+xml');
      if (doc.getElementsByTagName('parsererror').length || !doc.documentElement || doc.documentElement.localName.toLowerCase() !== 'svg') {
        throw new Error('The SVG markup is not valid XML.');
      }
      const allowed = new Set(['svg', 'g', 'defs', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
        'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'pattern', 'title', 'desc', 'text', 'tspan',
        'use', 'filter', 'feblend', 'fecolormatrix', 'fecomponenttransfer', 'fefunca', 'fefuncb', 'fefuncg', 'fefuncr',
        'fegaussianblur', 'feoffset', 'femerge', 'femergenode']);
      Array.from([doc.documentElement].concat(Array.from(doc.documentElement.querySelectorAll('*')))).forEach((el) => {
        if (el !== doc.documentElement && !allowed.has(el.localName.toLowerCase())) { el.remove(); return; }
        Array.from(el.attributes).forEach((attr) => {
          const name = attr.name.toLowerCase(), value = String(attr.value || '').trim();
          if (name.slice(0, 2) === 'on' || name === 'src') { el.removeAttribute(attr.name); return; }
          if (name === 'xmlns:xlink') { if (value !== 'http://www.w3.org/1999/xlink') el.removeAttribute(attr.name); return; }
          if (name === 'href' || name === 'xlink:href') {
            if (!/^#[a-z0-9_.:-]+$/i.test(value)) el.removeAttribute(attr.name);
            return;
          }
          if (/url\s*\(\s*(['"]?)(?!#)/i.test(value) || /(?:javascript:|https?:|file:|data:|vbscript:)/i.test(value)) {
            el.removeAttribute(attr.name); return;
          }
          if (name === 'style' && /(?:expression\s*\(|@import|behavior\s*:|javascript:)/i.test(value)) el.removeAttribute(attr.name);
        });
      });
      const rootSvg = doc.documentElement;
      rootSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      return new root.XMLSerializer().serializeToString(rootSvg);
    }

    /* Conservative fallback for the Node test runner. Browser imports take the XML-parser path above. */
    text = text.replace(/<\?(?!xml)[\s\S]*?\?>/gi, '').replace(/<!DOCTYPE[\s\S]*?>/gi, '');
    text = text.replace(/<!--[\s\S]*?-->/g, '');
    text = text.replace(/<(script|foreignObject|iframe|object|embed|audio|video|style)\b[\s\S]*?<\/\1\s*>/gi, '');
    text = text.replace(/<\/?(?:script|foreignObject|iframe|object|embed|audio|video|style)\b[^>]*\/?>/gi, '');
    text = text.replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    text = text.replace(/\s+(?:src|poster)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    text = text.replace(/\s+(?:href|xlink:href)\s*=\s*(["'])(.*?)\1/gi, function (all, q, v) {
      return /^#[a-z0-9_.:-]+$/i.test(v.trim()) ? all : '';
    });
    text = text.replace(/\s+style\s*=\s*(["'])(.*?)\1/gi, function (all, q, v) {
      return /(?:url\s*\(\s*(['"]?)(?!#)|expression\s*\(|@import|javascript:|https?:|file:|data:)/i.test(v) ? '' : all;
    });
    if (/<script\b|<foreignObject\b|javascript:/i.test(text)) throw new Error('SVG contains unsafe content.');
    return text;
  }

  function assTime(seconds) {
    const cs = Math.max(0, Math.round((Number(seconds) || 0) * 100));
    const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000);
    const s = Math.floor((cs % 6000) / 100), c = cs % 100;
    return h + ':' + pad(m) + ':' + pad(s) + '.' + pad(c);
  }
  function assColor(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return '&H00FFFFFF';
    const n = m[1];
    return '&H00' + n.slice(4, 6).toUpperCase() + n.slice(2, 4).toUpperCase() + n.slice(0, 2).toUpperCase();
  }
  function assEscape(value) {
    return String(value == null ? '' : value).replace(/\r\n?/g, '\n').replace(/\\/g, '\\\\')
      .replace(/{/g, '\\{').replace(/}/g, '\\}').replace(/\n/g, '\\N');
  }
  function exportASS(project, options) {
    options = options || {};
    const ratio = String(project && project.ratio || '16:9').split(':').map(Number);
    const width = Math.max(16, Math.round(options.width || (ratio[0] / Math.min(ratio[0], ratio[1]) * 1080) || 1920));
    const height = Math.max(16, Math.round(options.height || (ratio[1] / Math.min(ratio[0], ratio[1]) * 1080) || 1080));
    const lines = [];
    (project && project.tracks || []).forEach((track) => (track.clips || []).forEach((clip) => {
      if (clip.type !== 'text' || !clip.text || !String(clip.text.str || '').trim()) return;
      if (options.captionsOnly && !clip.cap) return;
      const t = clip.text, tf = clip.tf || {}, x = Math.round(width * (0.5 + (Number(tf.x) || 0)));
      const y = Math.round(height * (0.5 + (Number(tf.y) || 0)));
      const size = Math.max(6, Math.min(240, Number(t.size) || 42));
      const font = String(t.font || 'Arial').replace(/[,{}\\]/g, '').slice(0, 64) || 'Arial';
      const bold = t.bold === false ? 0 : 1, italic = t.italic ? 1 : 0;
      const outline = Math.max(0, Math.min(12, Number(t.strokeW) || 2));
      const tags = '\\an5\\pos(' + x + ',' + y + ')\\fs' + size + '\\fn' + font +
        '\\c' + assColor(t.color) + '\\3c' + assColor(t.stroke || '#000000') +
        '\\bord' + outline + '\\b' + bold + '\\i' + italic;
      lines.push('Dialogue: 0,' + assTime(clip.start) + ',' + assTime(Number(clip.start) + Math.max(0.02, Number(clip.dur) || 0.02)) +
        ',Default,,0,0,0,,{' + tags + '}' + assEscape(t.str));
    }));
    return [
      '[Script Info]', 'Title: Genesis timed text', 'ScriptType: v4.00+', 'WrapStyle: 2',
      'ScaledBorderAndShadow: yes', 'PlayResX: ' + width, 'PlayResY: ' + height, '',
      '[V4+ Styles]', 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
      'Style: Default,Arial,42,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,2,0,2,24,24,32,1', '',
      '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
    ].concat(lines).join('\n') + '\n';
  }

  const defaultTrackColor = (kind) => ({
    main: '#5D8FE8', overlay: '#9B82E8', audio: '#35B58A', text: '#D8A44D', fx: '#D77CC0', adjust: '#8A9AAE'
  }[kind] || '#8B929D');

  function ensureSequences(project) {
    if (!project || !Array.isArray(project.tracks)) return project;
    if (!Array.isArray(project.sequences) || !project.sequences.length) {
      const id = uid('sequence');
      project.sequences = [{ id: id, name: 'Main timeline', tracks: copy(project.tracks),
        markers: copy(project.markers || []), ratio: project.ratio || '16:9', fps: project.fps || 30 }];
      project.activeSequenceId = id;
    }
    if (!project.sequences.some((s) => s.id === project.activeSequenceId)) project.activeSequenceId = project.sequences[0].id;
    project.sequences.forEach((s) => {
      if (!Array.isArray(s.tracks)) s.tracks = [{ id: uid('track'), kind: 'main', clips: [] }];
      if (!Array.isArray(s.markers)) s.markers = [];
      if (!s.ratio) s.ratio = project.ratio || '16:9';
      if (!s.fps) s.fps = project.fps || 30;
    });
    return project;
  }
  function persistSequence(project) {
    ensureSequences(project);
    const current = project.sequences.find((s) => s.id === project.activeSequenceId);
    if (!current) return null;
    current.tracks = copy(project.tracks);
    current.markers = copy(project.markers || []);
    current.ratio = project.ratio || current.ratio;
    current.fps = project.fps || current.fps || 30;
    return current;
  }
  function activateSequence(project, id) {
    ensureSequences(project);
    persistSequence(project);
    const target = project.sequences.find((s) => s.id === id);
    if (!target) return false;
    project.activeSequenceId = target.id;
    project.tracks = copy(target.tracks);
    project.markers = copy(target.markers || []);
    project.ratio = target.ratio || project.ratio;
    project.fps = target.fps || project.fps || 30;
    return true;
  }
  function createSequence(project, name, duplicate) {
    ensureSequences(project);
    persistSequence(project);
    const seq = {
      id: uid('sequence'), name: String(name || 'New timeline').trim().slice(0, 60) || 'New timeline',
      tracks: duplicate ? copy(project.tracks) : [{ id: uid('track'), kind: 'main', clips: [] }],
      markers: duplicate ? copy(project.markers || []) : [],
      ratio: project.ratio || '16:9', fps: project.fps || 30
    };
    project.sequences.push(seq);
    project.activeSequenceId = seq.id;
    project.tracks = copy(seq.tracks);
    project.markers = copy(seq.markers);
    return seq;
  }
  function deleteSequence(project, id) {
    ensureSequences(project);
    if (project.sequences.length <= 1) return false;
    persistSequence(project);
    project.sequences = project.sequences.filter((s) => s.id !== id);
    if (project.activeSequenceId === id) {
      const next = project.sequences[0];
      project.activeSequenceId = next.id;
      project.tracks = copy(next.tracks);
      project.markers = copy(next.markers || []);
      project.ratio = next.ratio || project.ratio;
      project.fps = next.fps || project.fps || 30;
    }
    return true;
  }

  function promoteBackground(project, clipId, model) {
    model = model || root.EdModel;
    if (!project || !model || !model.mainTrack || !model.findClip || !model.tidy) throw new Error('The editor timeline model is unavailable.');
    const found = model.findClip(project, clipId);
    if (!found) return false;
    const target = found.c, main = model.mainTrack(project), mainIndex = project.tracks.indexOf(main);
    found.tr.clips = found.tr.clips.filter((clip) => clip.id !== clipId);
    const foreground = main.clips.filter((clip) => clip.id !== clipId);
    main.clips = [target];
    /* Preserve the old layer stack: move the former main footage immediately above the new background,
       but below overlays that were already above the main track. */
    if (foreground.length) project.tracks.splice(mainIndex + 1, 0, { id: model.uid('t'), kind: 'overlay', clips: foreground });
    target.start = 0;
    model.tidy(project);
    return { backgroundId: target.id, foregroundCount: foreground.length };
  }

  /* A background shorter than the footage above it repeats (back to back) so the layer never runs out. */
  function loopBackground(project, clipId, model) {
    model = model || root.EdModel;
    const main = model.mainTrack(project), base = main.clips.find((c) => c.id === clipId);
    if (!base || !(base.dur > 0.05)) return 0;
    let end = 0;
    project.tracks.forEach((t) => { if (t !== main) t.clips.forEach((c) => { end = Math.max(end, Number(c.start) + Number(c.dur)); }); });
    let added = 0, at = main.clips.reduce((m, c) => Math.max(m, Number(c.start) + Number(c.dur)), 0);
    while (at < end - 0.001 && added < 200) {
      const copyClip = JSON.parse(JSON.stringify(base)); copyClip.id = model.uid('c'); copyClip.start = at;
      main.clips.push(copyClip); at += copyClip.dur; added++;
    }
    return added;
  }

  const api = {
    naturalCompare, orderSequenceFiles, sequenceFrameMap, sanitizeSvgText,
    assTime, assColor, assEscape, exportASS, defaultTrackColor,
    ensureSequences, persistSequence, activateSequence, createSequence, deleteSequence, promoteBackground, loopBackground
  };
  root.EdDeviceIntelligence = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  const U = root.EdUI;
  if (!U || !U.PANELS || !U.M) return;
  const M = U.M, S = U.S, h = U.h, toast = U.toast;

  async function importImageSequence(files, fps) {
    const ordered = orderSequenceFiles(files);
    if (ordered.length < 2) throw new Error('Choose at least two numbered image frames.');
    if (ordered.length > 600) throw new Error('Import up to 600 frames at a time on this device.');
    if (new Set(ordered.map((file) => file.name)).size !== ordered.length) throw new Error('Image-sequence filenames must be unique.');
    const rate = Number(fps);
    const start = Math.max(0, S.eng.t || 0);
    const items = sequenceFrameMap(ordered, rate, start);
    const byName = new Map(items.map((item) => [item.file.name, item]));
    const before = new Set(M.mainTrack(S.p).clips.map((c) => c.id));
    await U.importBlobs(ordered.map((file) => ({ blob: file, name: file.name })), { at: start });
    const frames = M.mainTrack(S.p).clips.filter((c) => !before.has(c.id) && c.type === 'image');
    frames.sort((a, b) => naturalCompare((S.p.assets[a.assetId] || {}).name, (S.p.assets[b.assetId] || {}).name));
    if (!frames.length) throw new Error('No image frames could be imported.');
    const magnet = S.p.magnet;
    U.edit(() => {
      /* Main-track tidy normally packs clips from zero. Preserve explicit sequence timestamps
         for this edit while still pushing frames right if they collide with existing footage. */
      S.p.magnet = false;
      frames.forEach((clip) => {
        const meta = byName.get((S.p.assets[clip.assetId] || {}).name);
        if (!meta) return;
        clip.start = meta.start;
        clip.dur = meta.duration;
        clip.sequenceFrame = true;
      });
    });
    if (magnet === undefined) delete S.p.magnet; else S.p.magnet = magnet;
    U.queueSave();
    toast('Added ' + frames.length + ' frames at ' + rate + ' fps.');
    return frames.length;
  }

  async function importSvgFiles(files) {
    const svgFiles = Array.from(files || []).filter((f) => /\.svg$/i.test(f.name || '') || f.type === 'image/svg+xml');
    if (!svgFiles.length) throw new Error('Choose one or more SVG files.');
    const items = [];
    for (const file of svgFiles) {
      const safe = sanitizeSvgText(await file.text());
      items.push({ blob: new Blob([safe], { type: 'image/svg+xml' }), name: String(file.name || 'Vector artwork').replace(/[^a-z0-9_. -]/gi, '_') });
    }
    await U.importBlobs(items);
    return items.length;
  }

  async function importBackgroundVideo(file) {
    if (!file || !(file.type || '').startsWith('video/')) throw new Error('Choose a video file.');
    const before = new Set(S.p.tracks.reduce((all, tr) => all.concat(tr.clips.map((c) => c.id)), []));
    await U.importBlobs([{ blob: file, name: file.name || 'Background video' }], { at: 0, overlay: true });
    const found = S.p.tracks.reduce((all, tr) => all.concat(tr.clips.filter((c) => !before.has(c.id) && c.type === 'video')), []);
    const target = found[0];
    if (!target) throw new Error('The video could not be added.');
    U.edit(() => {
      promoteBackground(S.p, target.id, M);
      target.start = 0;
      target.fit = 'fill';
      target.tf = Object.assign({}, target.tf || {}, { x: 0, y: 0, s: 1, r: 0, o: 1 });
      target.backgroundLayer = true;
      loopBackground(S.p, target.id, M);
    });
    toast('Background video added and set to repeat under your footage. Existing main-track footage now sits above it.');
    return target.id;
  }

  function downloadText(name, text, type) {
    const url = root.URL.createObjectURL(new Blob([text], { type: type || 'text/plain;charset=utf-8' }));
    const a = h('a', { href: url, download: name });
    root.document.body.append(a); a.click(); a.remove();
    root.setTimeout(() => root.URL.revokeObjectURL(url), 1200);
  }

  function decorateTrackLanes() {
    if (!root.document || !S.p) return;
    root.document.querySelectorAll('.tl-lane[data-id]').forEach((lane) => {
      const track = S.p.tracks.find((t) => t.id === lane.getAttribute('data-id'));
      if (!track) return;
      const color = track.color || defaultTrackColor(track.kind);
      lane.style.borderLeft = '3px solid ' + color;
      lane.querySelectorAll('.clip').forEach((clip) => { clip.style.borderTop = '2px solid ' + color; });
      const controls = lane.querySelector('.ln-ctl');
      if (!controls || controls.querySelector('[data-device-color]')) return;
      const input = h('input', { type: 'color', value: color, 'aria-label': 'Track colour', style: 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none' });
      const button = h('button', { class: 'lnb', title: 'Track colour', 'aria-label': 'Change track colour', 'data-device-color': 'true' }, h('span', { style: 'display:block;width:10px;height:10px;border-radius:50%;background:' + color }));
      button.addEventListener('click', (event) => { event.stopPropagation(); input.click(); });
      input.addEventListener('change', () => {
        const current = S.p && S.p.tracks.find((t) => t.id === track.id);
        if (current) U.edit(() => { current.color = input.value; });
      });
      controls.append(button, input);
    });
  }

  function openTimelines() {
    if (!S.p) return;
    ensureSequences(S.p); persistSequence(S.p);
    const list = h('div', { class: 'vlist', 'data-ctl': 'timeline-list' });
    let modal;
    const draw = () => {
      list.textContent = '';
      S.p.sequences.forEach((seq, index) => {
        const active = seq.id === S.p.activeSequenceId;
        const row = h('div', { class: 'sfxrow', style: 'display:flex;align-items:center;gap:6px;flex-wrap:wrap' },
          h('button', { class: 'chip' + (active ? ' on' : ''), 'data-sequence': seq.id, onclick: () => {
            if (!active) { U.edit(() => { activateSequence(S.p, seq.id); S.sel = null; }); draw(); }
          } }, (active ? '✓ ' : '') + seq.name + ' · ' + seq.tracks.reduce((n, t) => n + (t.clips || []).length, 0) + ' clips'),
          h('button', { class: 'chip', 'aria-label': 'Rename ' + seq.name, onclick: async () => {
            const name = await U.askText('Rename timeline', seq.name); if (!name) return;
            U.edit(() => { const current = S.p.sequences.find((s) => s.id === seq.id); if (current) current.name = name.slice(0, 60); }); draw();
          } }, 'Rename'),
          index === 0 && S.p.sequences.length === 1 ? '' : h('button', { class: 'chip', 'aria-label': 'Delete ' + seq.name, onclick: async () => {
            if (!await U.confirmBox('Delete timeline?', 'This removes only this timeline from the project.', 'Delete')) return;
            U.edit(() => { deleteSequence(S.p, seq.id); S.sel = null; }); draw();
          } }, 'Delete'));
        list.append(row);
      });
    };
    const add = async (duplicate) => {
      const name = await U.askText(duplicate ? 'Name the copy' : 'Name the new timeline', 'Timeline ' + (S.p.sequences.length + 1));
      if (!name) return;
      U.edit(() => { createSequence(S.p, name, duplicate); S.sel = null; });
      draw();
    };
    draw();
    modal = U.modal([
      h('h3', null, 'Timelines in this project'),
      h('p', { class: 'mut' }, 'Each timeline keeps its own clips, tracks, markers, frame rate and canvas ratio. Media stays shared in the project library.'),
      list,
      h('div', { class: 'mbtns' },
        h('button', { class: 'btn', onclick: () => add(false) }, 'New empty timeline'),
        h('button', { class: 'btn', onclick: () => add(true) }, 'Duplicate current'),
        h('button', { class: 'btn key', onclick: () => modal.close() }, 'Done'))
    ]);
  }

  async function openPrivacyDashboard() {
    let projects = [];
    try { projects = await U.Store.listProjects(); } catch (_) { /* storage may be unavailable */ }
    let estimate = null;
    try { if (root.navigator && root.navigator.storage && root.navigator.storage.estimate) estimate = await root.navigator.storage.estimate(); } catch (_) { /* not supported */ }
    async function permission(name) {
      try {
        if (!root.navigator || !root.navigator.permissions || !root.navigator.permissions.query) return 'Not exposed by this browser';
        return (await root.navigator.permissions.query({ name: name })).state;
      } catch (_) { return 'Not available on this browser'; }
    }
    const cam = await permission('camera'), mic = await permission('microphone');
    const fmt = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : (n / 1e6).toFixed(1) + ' MB';
    const storageText = estimate && estimate.usage != null ? fmt(estimate.usage) + (estimate.quota ? ' of ' + fmt(estimate.quota) : '') : 'Usage estimate unavailable';
    const rtl = () => root.localStorage && root.localStorage.getItem('genesis.editor.rtl') === '1';
    const content = h('div', null,
      h('h3', null, 'Device & privacy'),
      h('p', { class: 'mut' }, projects.length + ' project(s) in this browser library.'),
      h('p', { class: 'mut' }, 'Browser storage: ' + storageText + '.'),
      h('p', { class: 'mut' }, 'Camera permission: ' + cam + '. Microphone permission: ' + mic + '.'),
      h('p', { class: 'mut' }, 'Imported media and project data are stored in the app library on this device. Features that explicitly use online providers still require a network connection.'),
      h('div', { class: 'chips' },
        h('button', { class: 'chip', 'data-act': 'rtl-toggle', onclick: () => {
          const on = !rtl(); try { root.localStorage.setItem('genesis.editor.rtl', on ? '1' : '0'); } catch (_) { /* private browsing */ }
          root.document.documentElement.dir = on ? 'rtl' : 'ltr';
          root.document.body.style.direction = on ? 'rtl' : '';
          toast('Right-to-left layout ' + (on ? 'enabled' : 'disabled') + '.');
        } }, rtl() ? 'Disable RTL layout' : 'Enable RTL layout')));
    let modal; modal = U.modal([content, h('div', { class: 'mbtns' }, h('button', { class: 'btn key', onclick: () => modal.close() }, 'Close'))]);
  }

  function openDeviceHub() {
    const modal = U.modal([
      h('h3', null, 'Device intelligence'),
      h('p', { class: 'mut' }, 'On-device project tools and device controls.'),
      h('div', { class: 'chips' },
        h('button', { class: 'chip', onclick: () => { modal.close(); openTimelines(); } }, 'Manage timelines'),
        h('button', { class: 'chip', onclick: () => { modal.close(); openPrivacyDashboard(); } }, 'Privacy dashboard'),
        h('button', { class: 'chip', onclick: () => {
          modal.close();
          if (root.EdDeviceTransfer) root.EdDeviceTransfer.openHost();
          else toast('Phone import is not available on this page.');
        } }, 'Import from phone'))
    ]);
  }

  /* Keep the active sequence snapshot in sync whenever the editor schedules a project save,
     and decorate lanes/toolbar after each render. Registered through EdUI.hooks because the editor's
     internal callers use local bindings that replacing EdUI.renderTools/renderTimeline/queueSave would not reach. */
  if (U.hooks) {
    U.hooks.beforeSave.push(() => { if (S.p && Array.isArray(S.p.sequences)) persistSequence(S.p); });
    U.hooks.beforeTimeline.push(() => { if (S.p) ensureSequences(S.p); });
    U.hooks.afterTimeline.push(decorateTrackLanes);
    /* Show which timeline is open whenever the project has more than one. */
    U.hooks.afterTimeline.push(() => {
      const label = root.document && root.document.querySelector('#pname');
      if (!label || !S.p) return;
      if (!label.dataset.baseName || label.dataset.baseFor !== String(S.p.id)) { label.dataset.baseName = S.p.name || ''; label.dataset.baseFor = String(S.p.id); }
      label.dataset.baseName = S.p.name || label.dataset.baseName;
      const seqs = S.p.sequences, active = Array.isArray(seqs) && seqs.length > 1 && seqs.find((q) => q.id === S.p.activeSequenceId);
      label.textContent = active ? label.dataset.baseName + ' · ' + active.name : label.dataset.baseName;
    });
    U.hooks.afterTools.push(() => {
      const bar = root.document && root.document.querySelector('#tools');
      if (bar && !bar.querySelector('[data-device-hub]')) {
        bar.append(h('button', { class: 'tool', 'data-device-hub': 'true', title: 'Device intelligence', onclick: openDeviceHub },
          h('span', { class: 'ic' }, '◈'), h('span', null, 'Device')));
      }
    });
  }

  if (U.PANELS.media && !U.PANELS.media._deviceIntelligence) {
    const build = U.PANELS.media.build;
    U.PANELS.media.build = function (body) {
      const result = build.apply(this, arguments);
      if (S.mediaTab === 'dev') {
        const fps = h('input', { class: 'txt', type: 'number', min: 1, max: 120, step: 1, value: '30', 'aria-label': 'Image sequence frame rate', style: 'width:5rem' });
        const sequenceInput = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/avif,image/bmp', multiple: true, hidden: true, onchange: async (e) => {
          const files = Array.from(e.target.files || []); e.target.value = '';
          try { await importImageSequence(files, fps.value); } catch (err) { toast(err.message || 'Could not import this image sequence.'); }
        } });
        const svgInput = h('input', { type: 'file', accept: '.svg,image/svg+xml', multiple: true, hidden: true, onchange: async (e) => {
          const files = Array.from(e.target.files || []); e.target.value = '';
          try { const n = await importSvgFiles(files); toast(n + ' SVG file(s) imported.'); } catch (err) { toast(err.message || 'Could not import SVG.'); }
        } });
        body.append(h('div', { class: 'sect' }, 'Image sequence'),
          h('p', { class: 'mut small' }, 'Sorts numbered frames naturally (1, 2, 10) and places them at a fixed frame rate.'),
          h('div', { class: 'row', style: 'display:flex;align-items:center;gap:8px' }, h('label', null, 'FPS'), fps),
          h('button', { class: 'btn', onclick: () => sequenceInput.click() }, 'Import image sequence'),
          sequenceInput, h('div', { class: 'sect' }, 'Vector artwork'),
          h('p', { class: 'mut small' }, 'SVG imports are stripped of script, external links and embedded active content before they enter the project.'),
          h('button', { class: 'btn', onclick: () => svgInput.click() }, 'Import SVG'), svgInput);
      }
      return result;
    };
    U.PANELS.media._deviceIntelligence = true;
  }

  if (U.PANELS.canvas && !U.PANELS.canvas._deviceIntelligence) {
    const build = U.PANELS.canvas.build;
    U.PANELS.canvas.build = function (body) {
      const result = build.apply(this, arguments);
      const input = h('input', { type: 'file', accept: 'video/*', hidden: true, onchange: async (e) => {
        const file = e.target.files && e.target.files[0]; e.target.value = '';
        try { await importBackgroundVideo(file); } catch (err) { toast(err.message || 'Could not add the background video.'); }
      } });
      body.append(h('div', { class: 'sect' }, 'Video background'),
        h('p', { class: 'mut small' }, 'Adds a full-frame video layer at the start of the timeline. Keep your main footage on the main track above it.'),
        h('button', { class: 'btn', onclick: () => input.click() }, 'Choose background video'), input);
      return result;
    };
    U.PANELS.canvas._deviceIntelligence = true;
  }

  if (U.PANELS.captions && !U.PANELS.captions._deviceIntelligence) {
    const build = U.PANELS.captions.build;
    U.PANELS.captions.build = function (body) {
      const result = build.apply(this, arguments);
      body.append(h('div', { class: 'sect' }, 'Caption interchange'),
        h('p', { class: 'mut small' }, 'Exports timed text as Advanced SubStation Alpha (.ass), including font, position, colour and outline styling.'),
        h('button', { class: 'btn', onclick: () => {
          const text = exportASS(S.p, { captionsOnly: true });
          if (!/Dialogue:/.test(text)) { toast('There is no timed text to export.'); return; }
          const name = String(S.p.name || 'captions').replace(/[^a-z0-9_-]/gi, '_') + '.ass';
          downloadText(name, text, 'text/x-ssa;charset=utf-8');
        } }, 'Export styled captions (.ass)'));
      return result;
    };
    U.PANELS.captions._deviceIntelligence = true;
  }

  try {
    if (root.localStorage && root.localStorage.getItem('genesis.editor.rtl') === '1') {
      root.document.documentElement.dir = 'rtl';
      root.document.body.style.direction = 'rtl';
    }
  } catch (_) { /* storage can be disabled */ }
})(typeof window !== 'undefined' ? window : globalThis);