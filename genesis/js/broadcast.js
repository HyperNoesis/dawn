/* Broadcast layout on Studio (spec section 4 and 7, W10). A dock over the same Studio engines: program output is the live picture,
   scenes come from the Show rundown, graphics from VS.Graphics, go-live and recording are the existing buttons. No second copy of any engine. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const shell = $('studioShell'); if (!shell) return;
  const VS = window.VS || (window.VS = {});
  const HOLD_MS = 1500;

  /* ---- pure helpers (unit-testable) ---- */
  const fmt = (s) => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60); return (m < 100 ? ('0' + m).slice(-2) : m) + ':' + ('0' + (s % 60)).slice(-2); };
  const db = (rms) => Math.max(-60, Math.round(20 * Math.log10(rms || 1e-6)));
  const levelOf = (txt) => { txt = (txt || '').toLowerCase(); return /(drop|poor|lost|fail|error|cannot|stalled)/.test(txt) ? 'bad' : /(low|slow|weak|lower|warn|reconnect|unstable)/.test(txt) ? 'warn' : txt ? 'ok' : ''; };
  const statusWord = (live, text) => (live ? (/reconnect/i.test(text) ? 'RECONNECTING' : /connecting/i.test(text) ? 'CONNECTING' : 'LIVE') : 'OFF AIR');
  if (typeof module !== 'undefined') module.exports = { fmt, db, levelOf, statusWord, HOLD_MS };
  if (typeof document === 'undefined' || !document.body) return;

  const dock = document.createElement('section'); dock.id = 'bcDock'; dock.setAttribute('aria-label', 'Broadcast controls');
  dock.innerHTML =
    '<div class="bc-row" id="bcStatus" role="status" aria-live="polite"><span class="bc-pill" id="bcPill">OFF AIR</span><span id="bcTime">00:00</span><span id="bcHealth"></span></div>' +
    '<div class="bc-row"><span class="bc-label">Scenes</span><span id="bcScenes" class="bc-row" style="margin:0"></span></div>' +
    '<div class="bc-row"><span class="bc-label">Graphics</span><button type="button" id="bcLT" aria-pressed="false">Title</button><button type="button" id="bcTick" aria-pressed="false">Ticker</button><button type="button" id="bcClock" aria-pressed="false">Time</button></div>' +
    '<div class="bc-row"><span class="bc-label">Level</span><div id="bcMeter" aria-hidden="true"><i></i></div><span id="bcMicNum">-60 dB</span></div>' +
    '<div class="bc-row"><button type="button" id="bcRec" aria-pressed="false">Local copy: off</button><button type="button" class="bc-go" id="bcGo">Go live</button><button type="button" class="bc-hold" id="bcEnd" hidden aria-label="Hold to end the broadcast"><i></i><span>Hold to end</span></button></div>' +
    '<p id="bcNote" class="honesty-note" role="status" style="margin:0;color:var(--a-text-2);font:12px/16px var(--a-font-ui)"></p>';
  document.body.appendChild(dock);

  const G = () => VS.Graphics, goBtn = () => $('goLiveBtn'), recBtn = () => $('recordBtn');
  const isLive = () => !!goBtn() && /end live/i.test(goBtn().textContent || '');
  const note = (t) => { $('bcNote').textContent = t || ''; };

  /* scenes = the Show rundown steps */
  function renderScenes() {
    const box = $('bcScenes'); box.textContent = '';
    const cues = (VS.Show && VS.Show.cues) || [];
    if (!cues.length) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'bcEmpty'; b.textContent = 'Add scenes in Show';
      b.onclick = () => { const t = document.querySelector('.tool-tab[data-target="panel-show"]'); if (t) t.click(); };
      box.appendChild(b); return;
    }
    cues.slice(0, 8).forEach((c, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = (i + 1) + ' ' + String(c.name || c.title || 'Scene').slice(0, 14);
      b.setAttribute('aria-pressed', String(VS.Show.cur === i)); b.onclick = () => { VS.Show.go(i); renderScenes(); };
      box.appendChild(b);
    });
  }
  const syncGfx = () => {
    const g = G(); if (!g) return;
    $('bcLT').setAttribute('aria-pressed', String(!!g.isOn('lt')));
    $('bcTick').setAttribute('aria-pressed', String(!!g.state.ticker.on));
    $('bcClock').setAttribute('aria-pressed', String(!!g.state.clock));
  };
  $('bcLT').onclick = () => { G() && G().toggleLT(); syncGfx(); };
  $('bcTick').onclick = () => { G() && G().setTicker(!G().state.ticker.on); syncGfx(); };
  $('bcClock').onclick = () => { G() && G().setClock(!G().state.clock); syncGfx(); };
  if (G() && G().listeners) G().listeners.push(syncGfx);

  /* go live: the existing button owns the pre-flight gate and the stream; we only press it */
  $('bcGo').onclick = () => { const b = goBtn(); if (!b || b.disabled) { note('Start the camera first, and set your stream address in Go Live.'); return; } note(''); b.click(); };
  let holdT = 0, holdRaf = 0;
  const endBtn = $('bcEnd'), fill = endBtn.querySelector('i');
  const holdStop = () => { clearTimeout(holdT); cancelAnimationFrame(holdRaf); fill.style.width = '0'; };
  endBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const t0 = performance.now();
    (function f() { fill.style.width = Math.min(100, ((performance.now() - t0) / HOLD_MS) * 100) + '%'; holdRaf = requestAnimationFrame(f); })();
    holdT = setTimeout(() => { holdStop(); const b = goBtn(); if (b) b.click(); }, HOLD_MS);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => endBtn.addEventListener(ev, holdStop));
  endBtn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!holdT) { holdT = setTimeout(() => { holdT = 0; const b = goBtn(); if (b) b.click(); }, HOLD_MS); note('Keep holding Enter or Space for 1.5 seconds to end.'); } } });
  endBtn.addEventListener('keyup', () => { clearTimeout(holdT); holdT = 0; });

  /* local copy while live */
  $('bcRec').onclick = () => { const b = recBtn(); if (!b || b.disabled || b.classList.contains('disabled')) { note('Start the camera before recording a local copy.'); return; } b.click(); setTimeout(syncRec, 250); };
  function syncRec() { const on = !!recBtn() && recBtn().classList.contains('recording'); $('bcRec').setAttribute('aria-pressed', String(on)); $('bcRec').textContent = 'Local copy: ' + (on ? 'recording' : 'off'); }

  /* status, time, health, level */
  let t0 = 0, an = null, ac = null, buf = null, trackId = '';
  function tick() {
    const live = isLive(), txt = ($('liveStatusText') && $('liveStatusText').textContent) || '', h = $('liveHealth');
    const hv = h && h.style.display !== 'none' ? h.textContent : '';
    if (live && !t0) t0 = performance.now(); if (!live) t0 = 0;
    const st = $('bcStatus'); st.dataset.live = live ? '1' : '0'; st.dataset.level = live ? levelOf(hv || txt) : '';
    $('bcPill').textContent = statusWord(live, txt); $('bcTime').textContent = fmt(t0 ? (performance.now() - t0) / 1000 : 0);
    $('bcHealth').textContent = live ? (hv || (/reconnect/i.test(txt) ? 'Reconnecting. Your local copy keeps recording.' : 'Stream steady')) : '';
    $('bcGo').hidden = live; $('bcEnd').hidden = !live; syncRec(); levels();
  }
  function levels() {
    try {
      const f = VS.liveApi && VS.liveApi.facts && VS.liveApi.facts(), tr = f && f.audioTrack;
      if (!tr || tr.readyState !== 'live') { $('bcMicNum').textContent = 'no mic'; $('bcMeter').firstChild.style.width = '0'; return; }
      if (trackId !== tr.id) { trackId = tr.id; try { ac && ac.close(); } catch (_) {} ac = new (window.AudioContext || window.webkitAudioContext)(); an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(new MediaStream([tr])).connect(an); buf = new Uint8Array(an.fftSize); }
      an.getByteTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; }
      const d = db(Math.sqrt(s / buf.length)); $('bcMicNum').textContent = d + ' dB'; $('bcMeter').firstChild.style.width = Math.round(((d + 60) / 60) * 100) + '%';
    } catch (_) { /* meter is optional */ }
  }

  /* entry: a Broadcast button in the Studio mode switch (and ?mode=broadcast) */
  function setOn(on) {
    document.body.classList.toggle('bc-on', on); btn.setAttribute('aria-pressed', String(on));
    if (on) { const live = document.querySelector('[data-studio-mode="live"]'); if (live) live.click(); renderScenes(); syncGfx(); }
    try { sessionStorage.setItem('g_bc', on ? '1' : '0'); } catch (_) {}
  }
  const bar = document.querySelector('.studio-mode-switch');
  const btn = document.createElement('button'); btn.type = 'button'; btn.dataset.bc = '1'; btn.textContent = 'Broadcast'; btn.setAttribute('aria-pressed', 'false');
  if (bar) bar.appendChild(btn); btn.onclick = () => setOn(!document.body.classList.contains('bc-on'));
  setInterval(tick, 500); tick();
  let want = /[?&]mode=broadcast\b/.test(location.search); try { want = want || sessionStorage.getItem('g_bc') === '1'; } catch (_) {}
  if (want) setTimeout(() => setOn(true), 400);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('bc-on') && !isLive()) setOn(false); });
})();
