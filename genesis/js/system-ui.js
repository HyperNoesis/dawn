/* Genesis system surfaces (Design Vision v3, screens 26 to 33). One small module, no dependencies.
   window.GenesisSystem = { toast, permission, storageSheet, modelDownload, updateReady, shortcuts, checkStorage, COPY }
   Copy is the exact wording from section 11 of the vision. Never names a model: callers pass the job ("Cutout, high quality"). */
(function () {
  'use strict';
  const COPY = {
    offline: 'Offline. Editing keeps working; sharing needs a connection.',
    cameraBlocked: "Camera is blocked. Allow it in your browser's site settings, then tap Start camera. You can also import a video.",
    micBlocked: "Microphone is blocked. Allow it in your browser's site settings. Recording without sound is possible.",
    storageFull: 'Storage is full. Your recording so far is saved. Clean up to continue.',
    storageLow: 'Storage nearly full',
    updateReady: 'Update ready. Reload to apply.',
    recovered: 'Recovered your last recording. Open it.',
    disabledTap: 'Not available: start the camera first.',
  };
  const MIN_SPACE_MIN = 10, MB_PER_MIN = 37.5;           // 5 Mbps recording, as the Export estimate uses
  const fmt = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (label, cls, fn) => { const b = el('button', 'gs-btn ' + (cls || ''), label); b.type = 'button'; b.onclick = fn; return b; };

  let openScrim = null, lastFocus = null;
  function sheet(title, build) {
    return new Promise((resolve) => {
      close();
      lastFocus = document.activeElement;
      const scrim = el('div', 'gs-scrim'), s = el('div', 'gs-sheet'); s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', title);
      s.appendChild(el('h2', '', title));
      const done = (v) => { close(); resolve(v); };
      build(s, done);
      scrim.appendChild(s); document.body.appendChild(scrim); openScrim = scrim;
      scrim.addEventListener('click', (e) => { if (e.target === scrim) done(null); });
      scrim.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(null); });
      const first = s.querySelector('button'); if (first) first.focus();
    });
  }
  function close() { if (openScrim) { openScrim.remove(); openScrim = null; if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* gone */ } } }

  /* S08: a plain confirmation. Resolves true when the person confirms, false otherwise. Buttons are verbs. */
  function confirm(title, body, okLabel) {
    return sheet(title, (s, done) => {
      if (body) s.appendChild(el('p', '', body));
      const a = el('div', 'gs-acts'); a.append(btn('Cancel', '', () => done(false)), btn(okLabel || 'OK', 'key', () => done(true))); s.appendChild(a);
    }).then((v) => v === true);
  }

  /* 32: toast, 6 s, optional Undo */
  let toastEl = null, toastT = 0;
  function toast(text, opts) {
    opts = opts || {}; if (toastEl) toastEl.remove(); clearTimeout(toastT);
    const t = el('div', 'gs-toast'); t.setAttribute('role', 'status'); t.appendChild(el('span', '', text));
    if (opts.action) t.appendChild(btn(opts.action, '', () => { t.remove(); toastEl = null; opts.onAction && opts.onAction(); }));
    document.body.appendChild(t); toastEl = t;
    toastT = setTimeout(() => { t.remove(); if (toastEl === t) toastEl = null; }, opts.ms || 6000);
    return t;
  }

  /* 27: pre-prompt before the browser prompt. kind: 'camera' | 'mic' | 'both'. Resolves 'continue' or 'later'. */
  function permission(kind) {
    const what = kind === 'mic' ? 'microphone' : kind === 'both' ? 'camera and microphone' : 'camera';
    return sheet('Allow the ' + what, (s, done) => {
      s.appendChild(el('p', '', 'Genesis needs the ' + what + ' so you can see yourself and record.'));
      s.appendChild(el('p', '', 'Nothing is sent anywhere. Recordings stay on this device until you share them.'));
      const a = el('div', 'gs-acts'); a.append(btn('Not now', '', () => done('later')), btn('Continue', 'key', () => done('continue'))); s.appendChild(a);
    }).then((v) => v || 'later');
  }
  const blockedCopy = (kind) => (kind === 'mic' ? COPY.micBlocked : COPY.cameraBlocked);

  /* 28: storage. items = [{name, size, onOpen}] biggest first. Resolves 'cleanup' | 'backup' | null. */
  function storageSheet(items, opts) {
    opts = opts || {};
    return sheet(COPY.storageLow, (s, done) => {
      s.appendChild(el('p', '', opts.full ? COPY.storageFull : 'Less than ' + MIN_SPACE_MIN + ' minutes of recording space is left.'));
      const ul = el('ul'); (items || []).slice(0, 6).forEach((it) => { const li = el('li'); li.append(el('span', '', it.name), el('span', '', fmt(it.size))); ul.appendChild(li); });
      if (ul.children.length) s.appendChild(ul);
      const a = el('div', 'gs-acts'); a.append(btn('Back up', '', () => done('backup')), btn('Clean up', 'key', () => done('cleanup'))); s.appendChild(a);
    });
  }
  async function checkStorage(onLow) {
    try {
      if (!navigator.storage || !navigator.storage.estimate) return null;
      const e = await navigator.storage.estimate(), free = Math.max(0, (e.quota || 0) - (e.usage || 0)), minutes = free / 1e6 / MB_PER_MIN;
      const out = { free, minutes, low: minutes < MIN_SPACE_MIN };
      if (out.low && onLow) onLow(out);
      return out;
    } catch (x) { return null; }
  }

  /* 29: model download. job = "Cutout, high quality" (never the model name), bytes, hooks.download(onProgress, signal) */
  function modelDownload(job, bytes, hooks) {
    return sheet('Download', (s, done) => {
      s.appendChild(el('p', '', job + '. ' + fmt(bytes) + '. Best on Wi-Fi.'));
      const prog = el('progress'); prog.max = 100; prog.value = 0; prog.hidden = true; s.appendChild(prog);
      const a = el('div', 'gs-acts'), ctl = new AbortController();
      const later = btn('Not now', '', () => { ctl.abort(); done('later'); });
      const go = btn('Download', 'key', async () => {
        go.disabled = true; prog.hidden = false; later.textContent = 'Cancel';
        try { await hooks.download((p) => { prog.value = Math.round(p * 100); }, ctl.signal); done('done'); }
        catch (e) { if (ctl.signal.aborted) return; s.appendChild(el('p', 'gs-warn', 'Download stopped. It resumes where it left off.')); go.disabled = false; go.textContent = 'Retry'; }
      });
      a.append(later, go); s.appendChild(a);
    });
  }

  /* 30: update. Never reloads mid-edit; the person chooses. */
  function updateReady() { if (updateReady.shown) return; updateReady.shown = true; toast(COPY.updateReady, { action: 'Reload', ms: 60000, onAction: () => location.reload() }); }

  /* 33: shortcut sheet, desktop only */
  /* The Editor's sheet is owned by js/ed/polish.js (EdPolish.SHORTCUTS) so there is exactly one list there. This one is for Studio, and only lists keys Studio really handles (js/app.js). Pages with no keys get no sheet. */
  const KEYS = [['Space', 'Start or stop recording'], ['Left and Right arrow', 'Previous or next slide'], ['1 to 4', 'Apply picture-in-picture preset'], ['Page Up and Page Down', 'Previous or next director cue'], ['Esc', 'Close the side panel']];
  function shortcuts() {
    return sheet('Keyboard shortcuts', (s, done) => {
      const ul = el('ul'); KEYS.forEach(([k, d]) => { const li = el('li'); const kk = el('kbd', '', k); li.append(el('span', '', d), kk); ul.appendChild(li); }); s.appendChild(ul);
      const a = el('div', 'gs-acts'); a.appendChild(btn('Close', 'key', () => done(null))); s.appendChild(a);
    });
  }
  const typing = (t) => t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
  if (matchMedia && matchMedia('(pointer:fine)').matches) {
    addEventListener('keydown', (e) => { if (e.key === '?' && !window.EdPolish && document.getElementById('recordBtn') && !typing(e.target) && !e.ctrlKey && !e.metaKey && !openScrim) { e.preventDefault(); shortcuts(); } });
  }

  /* 30: surface a waiting update. nav.js calls updateReady on controllerchange; this covers a worker found while the page is open. */
  window.GenesisSystem = { toast, confirm, permission, blockedCopy, storageSheet, checkStorage, modelDownload, updateReady, shortcuts, close, COPY, KEYS };
})();

/* C-11: desktop tooltips with the shortcut, on every labelled icon button. */
(function () {
  if (!window.matchMedia || !matchMedia('(pointer:fine)').matches) return;
  const KEY = { btnPlay: 'Space', btnExport: 'Ctrl+E', btnUndo: 'Ctrl+Z', btnRedo: 'Ctrl+Shift+Z', btnMark: 'M', btnFit: 'F', btnZoomIn: '+', btnZoomOut: '-' };
  addEventListener('pointerover', (e) => { const b = e.target.closest && e.target.closest('button[aria-label],a[aria-label]'); if (b && !b.title) b.title = b.getAttribute('aria-label') + (KEY[b.id] ? ' (' + KEY[b.id] + ')' : ''); });
})();
