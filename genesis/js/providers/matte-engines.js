/**
 * Matte engine router for Genesis Studio.
 *
 * Each engine owns its dependency list. An unavailable optional model must never
 * prevent an unrelated model from loading. Explicit user selection is honoured:
 * the router either constructs that engine or returns an unavailable-provider
 * that fails visibly during initialise; it never silently substitutes MODNet.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const KEY = 'vs_matte_engine';
  const ENGINES = [
    ['longpipe', 'Longpipe neural matting (MIT · WebGPU / WebGL2)'],
    ['modnet', 'MODNet'],
    ['edgetam', 'MODNet + EdgeTAM cleanup (Apache-2.0, +30 MB)'],
    ['birefnet', 'BiRefNet lite (WebGPU, +115 MB, MIT)'],
    ['ppmatting-v2', 'PP-MattingV2 (BETA, +34 MB, Apache-2.0)'],
    ['genesis-hybrid', 'Genesis Hybrid (BETA: boundary refinement, +34 MB, Apache-2.0)'],
    ['genesis-hybrid-tam', 'Genesis UltraMatte (BETA: EdgeTAM + boundary refinement, +64 MB, Apache-2.0)'],
    ['ppmatting-hrnet', 'PP-Matting HRNet (lab / export benchmark, +94 MB, Apache-2.0)']
  ];

  let installed = false;
  let bootPromise = null;
  let lastError = null;
  let activeLabel = null;
  let fallbackReason = null;
  const scriptLoads = new Map();

  function betaOn() {
    try {
      const v = localStorage.getItem('vs_pp_beta');
      if (v === '0') return false;
      if (v === '1') return true;
    } catch (e) {}
    return !V.Flags || V.Flags.get('ppmattingBeta') !== 0;
  }

  function labOn() { try { return localStorage.getItem('vs_ppm_lab') === '1'; } catch (e) { return false; } }

  // Single-engine build: Longpipe is the only matting engine. The other entries stay in ENGINES (so old code that
  // names them still loads) but are never offered, selected or used as a fallback.
  function visibleEngines() {
    return ENGINES.filter((e) => e[0] === 'longpipe');
  }

  // First-run mode is Advanced Adaptive. MODNet is only the immediate safe
  // bootstrap matte: app.js probes UltraMatte -> Hybrid -> PP-MattingV2 and
  // promotes the strongest route that initializes and meets this device's
  // measured frame-time budget. Weak devices keep the safe matte; no device is
  // forced to run the heaviest model just to satisfy a default setting.
  function ultraDefaultOn() { return !!V.Flags && V.Flags.get('ultraDefault') === 1; }
  // v1.01: owner decision. With flag ultraDefault=1 the default is Genesis UltraMatte (an explicit, always-honoured route: no benchmark gate, no silent engine swap).
  // The qualification registry still lists it as experimental; this is a product default, not a quality approval.
  function defaultEngine() { return 'longpipe'; }

  function isAutomaticDefault() {
    return false;   // single-engine build: there is no automatic engine chain
    // eslint-disable-next-line no-unreachable
    try {
      const saved = localStorage.getItem(KEY);
      const legacy = localStorage.getItem('vs_live_engine');
      // Before the new picker existed, users could explicitly choose RVM,
      // MODNet or the light mode. Preserve those choices unless they select
      // Automatic in the new picker; a missing legacy key means first-run Auto.
      if (ultraDefaultOn()) return saved === 'auto' && (!legacy || legacy === 'auto');   // only when the person picked Automatic themselves
      return (!saved || saved === 'auto') && (!legacy || legacy === 'auto');
    } catch (e) { return true; }
  }

  function pref() { return 'longpipe'; }

  function setPref(value) {
    if (value !== 'longpipe') return;   // single-engine build: anything else is ignored
    if (value === 'auto') {
      try {
        localStorage.setItem(KEY, 'auto');
        // Migrate the old, separate live-engine override so it cannot silently
        // disable the new adaptive candidate chain on an upgraded installation.
        localStorage.setItem('vs_live_engine', 'auto');
      } catch (e) {}
      return;
    }
    if (!visibleEngines().some((e) => e[0] === value)) throw new Error('That matting engine is not currently available in the engine picker.');
    try {
      localStorage.setItem(KEY, value);
      // A choice in the new engine picker supersedes the old separate live
      // model preference, so legacy settings cannot override a newer choice.
      localStorage.setItem('vs_live_engine', 'auto');
    } catch (e) {}
  }

  function getPolicy() { return V.MatteEnginePolicy || null; }

  async function ensurePolicy() {
    if (getPolicy()) return getPolicy();
    if (!V.loadScript) throw new Error('Genesis script loader is unavailable.');
    await V.loadScript('js/providers/matte-engine-policy.js');
    if (!getPolicy()) throw new Error('Matting engine policy did not initialise.');
    return getPolicy();
  }

  async function loadEngine(engine) {
    const policy = await ensurePolicy();
    if (engine === 'modnet') return { ok: true, engine, missing: [] };
    const files = policy.scriptsFor(engine);
    if (!files.length) return policy.resolve(engine, V);

    for (const file of files) {
      if (scriptLoads.has(file)) {
        await scriptLoads.get(file);
        continue;
      }
      const loading = V.loadScript(file);
      scriptLoads.set(file, loading);
      try { await loading; }
      catch (error) { scriptLoads.delete(file); throw new Error('Could not load ' + file + ': ' + (error.message || error)); }
    }
    return policy.resolve(engine, V);
  }

  function describeMissing(result) {
    if (!result || !result.missing || !result.missing.length) return 'The selected engine is not ready.';
    return result.label + ' is not ready. Missing: ' + result.missing.join(', ') + '.';
  }

  function unavailableProvider(Original, engine, message) {
    class UnavailableMatteProvider extends Original {
      constructor() {
        super();
        this.routeError = message;
        this.requestedEngine = engine;
        this.label = engine + ' (unavailable)';
      }
      async initialize() { throw new Error(this.routeError); }
      async segment() { throw new Error(this.routeError); }
    }
    return new UnavailableMatteProvider();
  }

  function originalProvider(Original) {
    if (Original && Original.isSupported && Original.isSupported()) return new Original();
    return new V.MODNetSegmentationProvider();
  }

  /** Create a prepared engine directly without changing the user's saved preference. */
  function createProvider(engine) {
    const Original = V.MatteEnginesOriginal || V.MODNetWorkerProvider;
    if (!Original) throw new Error('The base matting provider is not loaded.');
    if (engine !== 'modnet') {
      const policy = getPolicy();
      const readiness = policy && policy.resolve ? policy.resolve(engine, V) : null;
      if (!readiness || !readiness.ok) throw new Error(describeMissing(readiness));
    }
    if (engine === 'longpipe') return new V.LongpipeSegmentationProvider();
    if (engine === 'modnet') return originalProvider(Original);
    if (engine === 'edgetam') return V.EdgeTAMGate.create(originalProvider(Original));
    if (engine === 'birefnet') return new V.BiRefNetSegmentationProvider();
    if (engine === 'ppmatting-v2') return new V.PPMattingV2Provider();
    if (engine === 'ppmatting-hrnet') return new V.PPMattingHRNetProvider();
    if (engine === 'genesis-hybrid') return new V.GenesisHybridProvider();
    if (engine === 'genesis-hybrid-tam') return V.EdgeTAMGate.create(new V.GenesisHybridProvider());
    throw new Error('Unsupported matting engine: ' + engine);
  }

  function installRouter() {
    if (installed) return;
    const Original = V.MODNetWorkerProvider;
    if (!Original) return;
    installed = true;
    V.MatteEnginesOriginal = Original;

    function MatteEngineRouter() {
      const engine = pref();
      if (engine === 'modnet') return originalProvider(Original);

      const readiness = (getPolicy() || {}).resolve
        ? getPolicy().resolve(engine, V)
        : { ok: false, missing: ['Engine policy is not loaded'] };

      // A selected model is never silently changed to MODNet. The app's normal
      // startup error path will report this exact failure and show its fallback.
      if (!readiness.ok) return unavailableProvider(Original, engine, describeMissing(readiness));

      try { return createProvider(engine); }
      catch (error) { return unavailableProvider(Original, engine, String(error && error.message || error)); }
    }

    Object.setPrototypeOf(MatteEngineRouter, Original);
    MatteEngineRouter.prototype = Original.prototype;
    V.MODNetWorkerProvider = MatteEngineRouter;
  }

  /**
   * An EdgeTAM wrapper becomes a usable base-matte fallback only after its
   * underlying provider initialises and the optional tracker then fails.
   */
  function hasUsableMatteFallback(engine, provider) {
    const edge = provider && provider.edgetam;
    return (engine === 'genesis-hybrid-tam' || engine === 'edgetam') &&
      !!edge && edge.status === 'failed';
  }

  /**
   * Validate model components that are mandatory for the requested route.
   * EdgeTAM is optional for plain Hybrid, but mandatory when the UI names the
   * route UltraMatte or MODNet + EdgeTAM. The wrapper remains fail-soft so the
   * underlying matting provider can still be used as a visible fallback.
   */
  function validateProvider(engine, provider) {
    if (engine === 'genesis-hybrid-tam' || engine === 'edgetam') {
      const edge = provider && provider.edgetam;
      if (!edge || edge.status !== 'ready') {
        const detail = edge && edge.error ? ': ' + edge.error : '';
        throw new Error(engine + ' requires EdgeTAM, but its runtime is not ready' + detail);
      }
    }
    return true;
  }

  function reportActive(provider, reason) {
    activeLabel = provider ? String(provider.current || provider.label || 'Unknown engine') : null;
    fallbackReason = reason || null;
    lastError = reason || null;
  }

  function getStatus(provider) {
    const automatic = isAutomaticDefault();
    return {
      selected: automatic ? 'auto' : pref(),
      selectedLabel: automatic ? 'Advanced Adaptive (default)' : (visibleEngines().find((e) => e[0] === pref()) || [null, 'Unknown engine'])[1],
      automatic,
      active: provider ? String(provider.current || provider.label || 'Unknown engine') : activeLabel,
      fallback: !!fallbackReason,
      fallbackReason,
      lastError,
      ready: !lastError
    };
  }

  async function ensureEngine(engine) {
    try {
      const result = await loadEngine(engine || pref());
      if (!result.ok) {
        lastError = describeMissing(result);
        return { ok: false, error: lastError, readiness: result };
      }
      lastError = null;
      return { ok: true, engine: engine || pref(), readiness: result };
    } catch (error) {
      lastError = String(error && error.message || error);
      return { ok: false, error: lastError };
    }
  }

  function addPicker() {
    const sel = document.getElementById('modelSelect');
    if (!sel || document.getElementById('matteEngineSelect')) return;
    const field = sel.closest('.field');
    if (!field) return;

    const wrap = field.cloneNode(false);
    const lab = document.createElement('label');
    lab.htmlFor = 'matteEngineSelect';
    lab.textContent = 'Matting engine';

    const select = document.createElement('select');
    select.id = 'matteEngineSelect';
    select.setAttribute('aria-label', 'High-quality matting engine');
    for (const [value, label] of visibleEngines()) {
      const option = document.createElement('option');
      option.value = value; option.textContent = label; select.appendChild(option);
    }
    select.value = 'longpipe';
    lab.style.display = 'none'; select.style.display = 'none';   // one engine: nothing to choose

    const tierWrap = document.createElement('div');
    tierWrap.className = 'field';
    tierWrap.style.marginTop = '8px';
    const tierLabel = document.createElement('label');
    tierLabel.htmlFor = 'longpipeTierSelect';
    tierLabel.textContent = 'Model size';
    const tierSelect = document.createElement('select');
    tierSelect.id = 'longpipeTierSelect';
    tierSelect.setAttribute('aria-label', 'Longpipe model tier');
    [['auto','Auto (best for this phone)'],['xs','XS · lightest'],['small','Small'],['medium','Medium'],['large','Large'],['xl','XL · highest capacity']].forEach(([value,label]) => {
      const option = document.createElement('option'); option.value = value; option.textContent = label; tierSelect.appendChild(option);
    });
    try { tierSelect.value = localStorage.getItem('vs_longpipe_tier') || 'auto'; } catch (_) { tierSelect.value = 'auto'; }
    const updateTierVisibility = () => { tierWrap.style.display = select.value === 'longpipe' ? '' : 'none'; };
    tierSelect.addEventListener('change', () => {
      try { localStorage.setItem('vs_longpipe_tier', tierSelect.value); } catch (_) {}
      note.textContent = 'Model size saved. It applies the next time the camera starts.';
    });
    tierWrap.appendChild(tierLabel); tierWrap.appendChild(tierSelect);

    const note = document.createElement('div');
    note.className = 'honesty-note';
    note.style.marginTop = '6px';
    note.setAttribute('role', 'status');
    note.setAttribute('aria-live', 'polite');

    const explain = () => {
      if (select.value === 'auto') return 'Advanced Adaptive starts immediately with a safe local matte, then tests Genesis UltraMatte (PP-MattingV2 + EdgeTAM + boundary tiles), Hybrid and PP-MattingV2. It promotes the strongest route this device can sustain and keeps a safe fallback if performance or startup conditions change.';
      if (select.value === 'longpipe') return 'Longpipe runs on your GPU (WebGPU, or WebGL2 on phones without it). Auto picks the model size that suits this device. If it cannot start, Genesis shows the error. It never switches to another model.';
      if (select.value === 'birefnet' && !(navigator.gpu)) return 'BiRefNet requires WebGPU. This browser may not be able to run it.';
      if (select.value === 'genesis-hybrid-tam') return 'Experimental. Runs PP-MattingV2, EdgeTAM subject gating and local boundary refinement. Quality and speed still require real-device validation.';
      if (select.value === 'genesis-hybrid') return 'Experimental. Uses PP-MattingV2 with local boundary refinement. Quality and speed still require real-device validation.';
      if (select.value === 'ppmatting-v2' || select.value === 'ppmatting-hrnet') return 'Experimental model. The live performance governor may resize it, but the selected engine will not be silently replaced.';
      if (select.value === 'edgetam') return 'Adds subject-level stray-object cleanup to the soft matte. It does not create hair alpha detail.';
      return 'Uses the standard MODNet matting path.';
    };

    note.textContent = explain();
    updateTierVisibility();
    // Longpipe Pro camera stage (touch-up, auto-reframe, output size). Opt-in; applies the next time the camera starts.
    const proWrap = document.createElement('div');
    proWrap.className = 'field'; proWrap.style.marginTop = '10px';
    const PRO = V.LongpipePro;
    if (PRO) {
      const cur = PRO.load();
      const mk = (id, text, checked) => { const l = document.createElement('label'); l.className = 'toggle-row'; const i = document.createElement('input'); i.type = 'checkbox'; i.id = id; i.checked = checked; const sp = document.createElement('span'); sp.textContent = text; l.appendChild(i); l.appendChild(sp); proWrap.appendChild(l); return i; };
      const h = document.createElement('div'); h.textContent = 'Longpipe Pro camera (optional)'; h.style.fontWeight = '600'; proWrap.appendChild(h);
      const tu = mk('lpProTouchup', 'Face touch-up (skin smoothing)', cur.touchup);
      const rf = mk('lpProReframe', 'Auto-reframe (keeps you centred)', cur.reframe);
      const rl = document.createElement('label'); rl.htmlFor = 'lpProRes'; rl.textContent = 'Camera output size'; proWrap.appendChild(rl);
      const rs = document.createElement('select'); rs.id = 'lpProRes';
      [['', 'As the camera sends it'], ['720', '1280 x 720'], ['1080', '1920 x 1080']].forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; rs.appendChild(o); });
      rs.value = cur.res; proWrap.appendChild(rs);
      const pn = document.createElement('div'); pn.className = 'honesty-note'; pn.setAttribute('role', 'status'); pn.setAttribute('aria-live', 'polite'); pn.style.marginTop = '6px';
      pn.textContent = 'Off by default. Adds a second GPU pass, so use it on a desktop or a strong phone. Applies the next time you start the camera. Not yet measured on a phone.';
      proWrap.appendChild(pn);
      const saveAll = () => { PRO.save({ touchup: tu.checked, reframe: rf.checked, res: rs.value, strength: cur.strength, zoom: cur.zoom }); pn.textContent = 'Saved. Stop and start the camera to apply it.'; };
      [tu, rf, rs].forEach((el) => el.addEventListener('change', saveAll));
    }
    wrap.appendChild(lab); wrap.appendChild(select); wrap.appendChild(tierWrap); wrap.appendChild(note); if (PRO) wrap.appendChild(proWrap);
    field.parentNode.insertBefore(wrap, field.nextSibling);

    select.addEventListener('change', async () => {
      const chosen = select.value;
      updateTierVisibility();
      if (chosen === 'auto') {
        setPref('auto');
        fallbackReason = null;
        note.textContent = explain();
        installRouter();
        sel.value = 'modnet';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      note.textContent = 'Preparing ' + select.options[select.selectedIndex].text + '…';
      const result = await ensureEngine(chosen);
      if (!result.ok) note.textContent = 'Engine preparation failed: ' + result.error;
      else note.textContent = explain();
      setPref(chosen);
      installRouter();
      // The router is instantiated through the MODNet worker slot. A selected
      // advanced engine is constructed there, while the settings remain clear.
      sel.value = 'modnet';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      if (!result.ok) fallbackReason = result.error;
    });
  }

  async function boot() {
    installRouter();
    const selected = pref();
    if (selected !== 'modnet') {
      const result = await ensureEngine(selected);
      if (!result.ok) fallbackReason = result.error;
    }
    addPicker();
    return getStatus();
  }

  V.MatteEngines = {
    ENGINES,
    visibleEngines,
    betaOn,
    defaultEngine,
    isAutomaticDefault,
    pref,
    setPref,
    createProvider,
    validateProvider,
    hasUsableMatteFallback,
    loadEngine,
    ensureEngine,
    installRouter,
    reportActive,
    getStatus,
    boot,
    get ready() { return bootPromise || Promise.resolve(getStatus()); }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = V.MatteEngines;
  const start = () => {
    if (!bootPromise) bootPromise = boot().catch((error) => {
      lastError = String(error && error.message || error);
      addPicker();
      return getStatus();
    });
    return bootPromise;
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
