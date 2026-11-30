/**
 * UltraMatte install experience: consent, live download progress, and patience messaging.
 *
 * Loaded before app.js. app.js calls (all optional, it works without this file):
 *   await VS.UltraMatteInstall.confirm()   // resolves when OK to download; throws {code:'declined'} when the person says "Not now"
 *   VS.UltraMatteInstall.begin()           // start tracking (patches VS.ModelStore.load so real bytes are counted)
 *   VS.UltraMatteInstall.finish()          // engine is initialised
 *   VS.UltraMatteInstall.fail(message)     // something went wrong
 *
 * The consent step is skipped when every file is already in Cache Storage, or for automated browsers
 * (navigator.webdriver, ?ultramatte=auto, or localStorage vs_ultramatte_autoinstall=1) so browser gates never hang.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const CACHE = 'genesis-models-v1';
  const MB = 1000 * 1000;

  // ---------- helpers ----------
  const fmtMB = (b) => (b / MB >= 100 ? Math.round(b / MB) : (b / MB).toFixed(1)) + ' MB';
  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return '';
    if (sec < 10) return 'a few seconds';
    if (sec < 60) return Math.round(sec / 5) * 5 + ' seconds';
    const m = Math.round(sec / 60);
    return m < 60 ? m + (m === 1 ? ' minute' : ' minutes') : (Math.round(sec / 360) / 10) + ' hours';
  }
  const fmtSpeed = (bps) => bps >= MB ? (bps / MB).toFixed(1) + ' MB/s' : Math.max(1, Math.round(bps / 1000)) + ' KB/s';
  function autoAccept() {
    try {
      if (/[?&]ultramatte=ask\b/.test(location.search)) return false;   // force the consent card (used to review the UI in automated browsers)
      return !!(navigator.webdriver || /[?&]ultramatte=auto\b/.test(location.search) || localStorage.getItem('vs_ultramatte_autoinstall') === '1');
    } catch (e) { return !!navigator.webdriver; }
  }

  // ---------- plan: which files, how big, what is already on the device ----------
  const FRIENDLY = { 'ppmatting-v2': 'Matting engine (PP-MattingV2)', 'edgetam': 'Subject tracker (EdgeTAM)', 'edgetam-fp32': 'Subject tracker (EdgeTAM)' };
  function plannedIds() {
    let noTam = false; try { noTam = localStorage.getItem('vs_um_tam') === '0'; } catch (e) {}
    return noTam ? ['ppmatting-v2'] : ['ppmatting-v2', navigator.gpu ? 'edgetam' : 'edgetam-fp32'];
  }

  async function plan() {
    const reg = await V.ModelStore.registry();
    let cache = null;
    try { cache = root.caches ? await root.caches.open(CACHE) : null; } catch (e) { cache = null; }
    const out = { ids: plannedIds(), sizes: {}, total: 0, cached: 0 };
    for (const id of out.ids) {
      const entry = reg.models[id];
      if (!entry) continue;
      let size = 0;
      for (const f of entry.files) {
        size += f.bytes;
        const key = 'models/' + f.local + (f.sha256 ? '?sha=' + f.sha256.slice(0, 16) : '');
        let hit = false;
        try { hit = !!(cache && await cache.match(key)); } catch (e) { hit = false; }
        if (hit) out.cached += f.bytes;
      }
      out.sizes[id] = size;
      out.total += size;
    }
    out.missing = Math.max(0, out.total - out.cached);
    // The on-device AI runtime (ONNX Runtime wasm) downloads on first start too. Its size is fixed per build; cached by the service worker.
    const rt = navigator.gpu ? { url: 'vendor/ort/ort-wasm-simd-threaded.asyncify.wasm', bytes: 23427852 } : { url: 'vendor/ort/ort-wasm-simd-threaded.wasm', bytes: 12810620 };
    let rtHit = false;
    try { rtHit = !!(root.caches && await root.caches.match(new URL(rt.url, location.href).href)); } catch (e) { rtHit = false; }
    out.runtimeMissing = rtHit ? 0 : rt.bytes;
    out.missingAll = out.missing + out.runtimeMissing;
    return out;
  }

  // ---------- UI ----------
  let el = null, state = null, tickTimer = null, wake = null;
  const CSS = `
  .umi-back{position:fixed;inset:0;z-index:99990;background:rgba(5,7,12,.62);display:none;align-items:flex-end;justify-content:center}
  .umi-back.on{display:flex}
  .umi{position:fixed;left:0;right:0;bottom:0;z-index:99991;margin:0 auto;max-width:460px;box-sizing:border-box;
    padding:18px 18px calc(18px + env(safe-area-inset-bottom,0px));border-radius:20px 20px 0 0;
    background:var(--surface-1,#12151d);color:var(--text,#f2f4f8);border:1px solid var(--border,rgba(255,255,255,.14));
    box-shadow:0 -12px 40px rgba(0,0,0,.45);font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:none}
  .umi.on{display:block}
  .umi h3{margin:0 0 6px;font-size:17px;font-weight:650}
  .umi p{margin:0 0 10px;color:var(--text-dim,#b9c0cf)}
  .umi dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:10px 0 14px;font-size:13px}
  .umi dt{color:var(--text-faint,#8b93a5)} .umi dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
  .umi .umi-warn{padding:8px 10px;border-radius:10px;background:rgba(255,184,77,.12);color:#ffcf85;font-size:13px;margin-bottom:10px}
  .umi .umi-row{display:flex;gap:10px}
  .umi button{flex:1;min-height:46px;border-radius:12px;font:inherit;font-weight:600;cursor:pointer;border:1px solid var(--border,rgba(255,255,255,.18));background:transparent;color:inherit}
  .umi button.pri{background:var(--accent,#ffb84d);color:#14100a;border-color:transparent}
  .umi .umi-bar{height:12px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden;margin:10px 0 8px}
  .umi .umi-fill{height:100%;width:0;border-radius:99px;background:var(--accent,#ffb84d);transition:width .35s ease}
  .umi .umi-ind .umi-fill{width:40%;animation:umiSlide 1.4s ease-in-out infinite}
  @keyframes umiSlide{0%{margin-left:-40%}100%{margin-left:100%}}
  .umi .umi-pct{float:right;font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
  .umi .umi-spec{font-size:13px;color:var(--text-dim,#b9c0cf);font-variant-numeric:tabular-nums;min-height:20px}
  .umi .umi-steps{display:flex;gap:6px;margin:10px 0;font-size:12px}
  .umi .umi-steps span{flex:1;padding:5px 6px;border-radius:8px;background:rgba(255,255,255,.07);color:var(--text-faint,#8b93a5);text-align:center}
  .umi .umi-steps span.on{background:rgba(255,184,77,.18);color:var(--text,#f2f4f8)} .umi .umi-steps span.ok{color:#7ee2a8}
  .umi .umi-calm{margin-top:10px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.06);font-size:13px;min-height:40px}
  @media (prefers-reduced-motion:reduce){.umi .umi-fill{transition:none}.umi .umi-ind .umi-fill{animation:none;width:100%;opacity:.5}}`;

  function build() {
    if (el) return el;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const back = document.createElement('div'); back.className = 'umi-back'; back.id = 'umiBack';
    const box = document.createElement('div'); box.className = 'umi'; box.id = 'umiCard';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite'); box.setAttribute('aria-label', 'Genesis UltraMatte setup');
    document.body.appendChild(back); document.body.appendChild(box);
    el = { back, box };
    return el;
  }
  function show(modal) { build(); el.box.classList.add('on'); el.back.classList.toggle('on', !!modal); }
  function hide() { if (!el) return; el.box.classList.remove('on'); el.back.classList.remove('on'); releaseWake(); clearInterval(tickTimer); tickTimer = null; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- screen awake + keep storage ----------
  async function holdWake() { try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { wake = null; } }
  function releaseWake() { try { if (wake) wake.release(); } catch (e) {} wake = null; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && tickTimer && !wake) holdWake(); });

  // ---------- consent ----------
  async function deviceFacts() {
    const c = navigator.connection || {};
    let battery = null, free = null;
    try { if (navigator.getBattery) { const b = await navigator.getBattery(); battery = { level: b.level, charging: b.charging }; } } catch (e) {}
    try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); free = (e.quota || 0) - (e.usage || 0); } } catch (e) {}
    return { net: c.effectiveType || '', type: c.type || '', downlink: c.downlink || 0, saveData: !!c.saveData, battery, free };
  }

  function confirm() {
    if (state && state.confirming) return state.confirming;
    state = state || {};
    state.confirming = (async () => {
      let p;
      try { p = await plan(); } catch (e) { return true; }        // registry unreadable: let the normal loader report the real error
      state.plan = p;
      if (p.missingAll <= 0 || autoAccept()) return true;           // already on this phone, or automated browser
      const f = await deviceFacts();
      const onMobileData = f.type === 'cellular' || f.saveData || /^(slow-2g|2g|3g)$/.test(f.net);
      const goodLink = f.downlink >= 0.5;                         // browsers often report junk (e.g. 0.05) on phones: do not trust tiny numbers
      const est = goodLink ? fmtTime(p.missingAll * 8 / (f.downlink * MB)) : '';
      const rows = [
        ['Download size', '≈ ' + fmtMB(p.missingAll)],
        ['Includes', fmtMB(p.missing) + ' of models' + (p.runtimeMissing ? ' + ' + fmtMB(p.runtimeMissing) + ' AI runtime' : '')],
        ['Time', est ? 'about ' + est + ' on your connection' : 'depends on your signal'],
        ['Camera', 'stays off during setup']
      ];
      if (f.net) rows.push(['Connection', f.net.toUpperCase() + (f.downlink ? ' (' + f.downlink + ' Mbps reported)' : '')]);
      if (f.free) rows.push(['Free space', fmtMB(f.free)]);
      const warns = [];
      if (onMobileData) warns.push('You look to be on mobile data. Wi-Fi is better for this download.');
      if (f.battery && f.battery.level < 0.2 && !f.battery.charging) warns.push('Battery is at ' + Math.round(f.battery.level * 100) + '%. Plug in first if you can.');
      if (f.free && f.free < p.missingAll * 2) warns.push('Your phone is low on free space.');
      return new Promise((resolve, reject) => {
        build();
        el.box.innerHTML =
          '<h3>Genesis UltraMatte is about to be used</h3>' +
          '<p>This is our highest-quality cutout: clean hair, glasses and hand edges. It needs a <b>one-time download</b>. After that it is saved on your phone and opens straight away, with no waiting.</p>' +
          '<dl>' + rows.map((r) => '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>').join('') + '</dl>' +
          warns.map((w) => '<div class="umi-warn">' + esc(w) + '</div>').join('') +
          '<div class="umi-row"><button type="button" id="umiNo">Not now</button><button type="button" class="pri" id="umiYes">Install UltraMatte · ' + esc(fmtMB(p.missingAll)) + '</button></div>';
        show(true);
        el.box.querySelector('#umiYes').onclick = () => { try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {} resolve(true); };
        el.box.querySelector('#umiNo').onclick = () => { hide(); const err = new Error('UltraMatte is not installed yet. Nothing was downloaded and your camera is still off.'); err.code = 'declined'; reject(err); };
      });
    })().finally(() => { state.confirming = null; });
    return state.confirming;
  }

  // ---------- progress tracking ----------
  const TIPS = [
    'One-time setup. Next time UltraMatte opens without any download.',
    'UltraMatte keeps fine hair, glasses and fast hand movement clean.',
    'The cutout runs on your phone, not on a server.',
    'Your camera stays off until you press Start.',
    'Finished files are saved. If your signal drops, trying again continues from the last finished file.',
    'You can leave this card open and keep using Studio. Just keep this tab open.'
  ];
  const MILESTONES = [[0.9, 'Final stretch. Only a little data left.'], [0.75, 'Three quarters done. Almost there.'], [0.5, 'Halfway. The hard part is behind you.'], [0.25, 'A quarter done. It speeds up once your phone settles in.']];

  function begin() {
    const p = (state && state.plan) || null;
    build();
    const t = state = Object.assign(state || {}, {
      startedAt: Date.now(), done: {}, sizes: Object.assign({}, p ? p.sizes : {}), total: p ? p.total : 0, cached: p ? p.cached : 0,
      samples: [], lastBytes: 0, lastMove: Date.now(), current: '', shownFrac: 0, warming: false, needsDownload: !p || p.missingAll > 0
    });
    patchStore();
    if (!t.needsDownload) { renderWarm(); show(false); return; }
    holdWake();
    el.box.innerHTML =
      '<h3>Installing UltraMatte <span class="umi-pct" id="umiPct">0%</span></h3>' +
      '<div class="umi-bar" id="umiBarWrap" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="umi-fill" id="umiFill"></div></div>' +
      '<div class="umi-spec" id="umiSpec">Connecting…</div>' +
      '<div class="umi-steps"><span id="umiS1">1 · Matting</span><span id="umiS2">2 · Tracker</span><span id="umiS3">3 · Start</span></div>' +
      '<div class="umi-calm" id="umiCalm">' + esc(TIPS[0]) + '</div>';
    show(false);
    clearInterval(tickTimer); tickTimer = setInterval(tick, 700);
    tick();
  }

  function renderWarm() {
    build();
    el.box.innerHTML =
      '<h3>Starting UltraMatte</h3>' +
      '<div class="umi-bar umi-ind"><div class="umi-fill"></div></div>' +
      '<div class="umi-spec">Loading it into memory. No download needed.</div>' +
      '<div class="umi-calm">Phones take a little while here, often 10 to 60 seconds. Your camera is still off.</div>';
  }

  function bytesDone() { let n = 0; for (const id in state.done) n += state.done[id]; return n; }
  function bytesTotal() { let n = 0; const ids = new Set(Object.keys(state.sizes)); for (const id of ids) n += state.sizes[id]; return n || state.total || 1; }

  function tick() {
    if (!state || !el || !el.box.querySelector('#umiFill')) return;
    const now = Date.now(), total = bytesTotal();
    const doneAll = Math.min(total, bytesDone());
    const real = Math.max(0, doneAll - state.cached);                 // bytes that actually came over the network
    if (real !== state.lastBytes) { state.lastBytes = real; state.lastMove = now; }
    state.samples.push([now, real]); while (state.samples.length > 2 && now - state.samples[0][0] > 6000) state.samples.shift();
    const first = state.samples[0], last = state.samples[state.samples.length - 1];
    const bps = last[0] > first[0] ? (last[1] - first[1]) * 1000 / (last[0] - first[0]) : 0;
    const frac = Math.max(state.shownFrac, total ? doneAll / total : 0); state.shownFrac = frac;
    const pct = Math.min(100, Math.floor(frac * 100));
    const q = (s) => el.box.querySelector(s);
    q('#umiFill').style.width = pct + '%'; q('#umiPct').textContent = pct + '%';
    q('#umiBarWrap').setAttribute('aria-valuenow', String(pct));
    const left = total - doneAll;
    let spec = fmtMB(doneAll) + ' of ' + fmtMB(total);
    if (bps > 1000) spec += ' · ' + fmtSpeed(bps) + (now - state.startedAt > 3000 ? ' · about ' + fmtTime(left / bps) + ' left' : '');
    if (state.current) spec += '\nNow: ' + state.current;
    q('#umiSpec').innerHTML = esc(spec).replace('\n', '<br>');
    const ids = Object.keys(state.done);
    const m = state.done['ppmatting-v2'] >= (state.sizes['ppmatting-v2'] || Infinity), t2 = Object.keys(state.done).some((i) => /edgetam/.test(i) && state.done[i] >= (state.sizes[i] || Infinity));
    q('#umiS1').className = m ? 'ok' : 'on'; q('#umiS1').textContent = (m ? '✓ ' : '1 · ') + 'Matting';
    q('#umiS2').className = t2 ? 'ok' : (m ? 'on' : ''); q('#umiS2').textContent = (t2 ? '✓ ' : '2 · ') + 'Tracker';
    // Patience messaging: honest, calm, tied to real progress.
    let msg = TIPS[Math.floor((now - state.startedAt) / 9000) % TIPS.length];
    for (const [at, text] of MILESTONES) if (frac >= at) { msg = text; break; }
    if (now - state.lastMove > 12000 && frac < 1) msg = 'Your signal looks slow right now. Still working. You do not need to do anything. Keep this tab open.';
    if (frac >= 1 || state.warming) {
      state.warming = true;
      q('#umiS3').className = 'on'; q('#umiFill').style.width = '100%'; q('#umiPct').textContent = '✓';
      q('#umiBarWrap').classList.add('umi-ind');
      q('#umiSpec').textContent = (state.plan && state.plan.runtimeMissing ? 'Models saved. Fetching the on-device AI runtime and starting the engine…' : 'Download complete. Starting the engine…');
      msg = 'Almost ready. First start loads the model into memory, often 10 to 60 seconds on a phone.';
    }
    q('#umiCalm').textContent = msg;
  }

  // Count real bytes by wrapping the one function every provider uses to fetch weights.
  function patchStore() {
    const S = V.ModelStore;
    if (!S || S.__umiPatched) return;
    const orig = S.load.bind(S);
    S.load = async function (id, opts) {
      const o = Object.assign({}, opts || {});
      const userCb = o.onProgress;
      let size = 0;
      try { const reg = await S.registry(); const e = reg.models[id]; size = e ? e.files.reduce((s, f) => s + f.bytes, 0) : 0; } catch (e) {}
      if (state && size) { state.sizes[id] = size; state.current = FRIENDLY[id] || id; }
      o.onProgress = (frac, label) => {
        if (state && size) { state.done[id] = Math.round(Math.max(0, Math.min(1, frac)) * size); state.current = FRIENDLY[id] || label || id; }
        if (userCb) userCb(frac, label);
      };
      const r = await orig(id, o);
      if (state && size) state.done[id] = size;
      return r;
    };
    S.__umiPatched = true;
  }

  function finish() {
    if (!el || !state) return;
    clearInterval(tickTimer); tickTimer = null; releaseWake();
    el.box.innerHTML = '<h3>✓ UltraMatte is ready</h3><div class="umi-calm">Saved on this phone. Your camera is still off. Press <b>Start your camera</b> when you are ready.</div>';
    show(false);
    setTimeout(() => { if (el && el.box.classList.contains('on') && /ready/.test(el.box.textContent)) hide(); }, 5000);
  }

  function fail(message) {
    if (!el) return;
    clearInterval(tickTimer); tickTimer = null; releaseWake();
    el.box.innerHTML = '<h3>Setup was interrupted</h3><p>' + esc(message || 'The download did not finish.') + '</p><div class="umi-calm">Nothing is broken. Files that finished are saved. Tap <b>Try again</b> on the camera screen to continue.</div><div class="umi-row" style="margin-top:12px"><button type="button" class="pri" id="umiClose">OK</button></div>';
    show(false);
    el.box.querySelector('#umiClose').onclick = hide;
  }

  V.UltraMatteInstall = { confirm, begin, finish, fail, plan, hide, fmtMB };
})(typeof window !== 'undefined' ? window : globalThis);
