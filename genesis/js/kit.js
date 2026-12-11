/* Living Kit: every component of Design Vision v3 section 6 in every state. A missing cell is a defect. */
(function (root) {
  'use strict';
  const STATES = ['rest', 'hover', 'pressed', 'focus', 'selected', 'disabled', 'loading', 'empty', 'error'];
  const NA = null;
  const ico = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v14H5zM5 15l5-5 9 9"/></svg>';
  const spin = '<span class="gk-spin" role="status" aria-label="Loading"></span>';
  const why = (t) => '<span class="gk-note">' + t + '</span>';
  const bad = (t) => '<span class="gk-note err">' + t + '</span>';
  const dis = (s) => (s === 'disabled' ? ' aria-disabled="true"' : '');
  const btn = (cls, text, s) => '<button class="gk-btn ' + cls + '" data-s="' + s + '"' + dis(s) + '>' + (s === 'loading' ? spin : text) + '</button>' + (s === 'disabled' ? why('Start the camera first') : '');
  const only = (list, fn) => (s) => (list.indexOf(s) < 0 ? NA : fn(s));
  const basic = ['rest', 'hover', 'pressed', 'focus', 'selected', 'disabled'];
  const ROWS = {
    'Primary button': only(['rest', 'hover', 'pressed', 'focus', 'disabled', 'loading'], (s) => btn('primary', 'Export', s)),
    'Secondary button': only(basic.concat('loading', 'error'), (s) => btn('secondary', 'Share', s) + (s === 'error' ? bad('Could not share') : '')),
    'Quiet button': only(basic.concat('loading'), (s) => btn('quiet', 'Cancel', s)),
    'Destructive': only(['rest', 'hover', 'pressed', 'focus', 'disabled', 'loading'], (s) => btn('destructive', 'Delete', s)),
    'Record': only(['rest', 'pressed', 'focus', 'selected', 'loading', 'error'], (s) => '<button class="gk-rec" data-s="' + s + '" aria-label="Record"><i></i></button>' + (s === 'selected' ? why('REC 0:42') : s === 'loading' ? why('Starting') : s === 'error' ? bad('Cannot record: no camera') : '')),
    'Icon button': only(basic, (s) => '<button class="gk-icon" data-s="' + s + '"' + dis(s) + ' aria-label="Media">' + ico + '</button>'),
    'Tool item': only(basic, (s) => '<button class="gk-tool" data-s="' + s + '"' + dis(s) + '>' + ico + '<span>Media</span></button>'),
    'Tab': only(['rest', 'hover', 'focus', 'selected', 'disabled'], (s) => '<button class="gk-tab" role="tab" data-s="' + s + '"' + dis(s) + '>Videos</button>'),
    'Chip': only(basic, (s) => '<button class="gk-chip" data-s="' + s + '"' + dis(s) + '>Auto</button>'),
    'Slider': only(['rest', 'hover', 'pressed', 'focus', 'disabled', 'error'], (s) => '<span class="gk-slider" data-s="' + s + '"><input type="range" aria-label="Volume" data-s="' + s + '" value="' + (s === 'error' ? 100 : 60) + '"' + (s === 'disabled' ? ' disabled' : '') + '><output>' + (s === 'error' ? '▲ 140' : '60') + '</output></span>'),
    'Toggle': only(['rest', 'focus', 'selected', 'disabled'], (s) => '<button class="gk-toggle" role="switch" aria-label="Snapping" aria-checked="' + (s === 'selected') + '" data-s="' + s + '"' + dis(s) + '></button>'),
    'Text field': only(['rest', 'hover', 'focus', 'disabled', 'empty', 'error'], (s) => '<input class="gk-field" aria-label="Name" data-s="' + s + '" placeholder="Project name" value="' + (s === 'empty' ? '' : 'Episode 12') + '"' + (s === 'disabled' ? ' disabled' : '') + '>' + (s === 'error' ? bad('⚠ Name is taken') : '')),
    'Select': only(['rest', 'hover', 'pressed', 'focus', 'selected', 'loading', 'empty'], (s) => s === 'loading' ? '<span class="gk-skel"></span><span class="gk-skel"></span>' : s === 'empty' ? why('Nothing to choose') : '<button class="gk-select" data-s="' + s + '">' + (s === 'selected' ? '✓ ' : '') + '1080p ▾</button>'),
    'Clip': only(['rest', 'focus', 'selected', 'loading', 'error'], (s) => '<div class="gk-clip" tabindex="0" data-s="' + s + '">' + (s === 'error' ? '▲ Missing media' : s === 'loading' ? '' : '▶ intro.mp4') + '</div>'),
    'Card': (s) => '<div class="gk-card" tabindex="0" data-s="' + s + '">' + (s === 'loading' ? '<span class="gk-skel"></span><span class="gk-skel"></span>' : s === 'empty' ? 'No takes yet' : s === 'error' ? '<span class="gk-note err">Could not open</span>' : 'Episode 12' + (s === 'disabled' ? why('Pro item') : '')) + '</div>',
    'Sheet': only(['rest', 'focus', 'loading', 'empty', 'error'], (s) => '<div class="gk-sheet"' + (s === 'focus' ? ' style="outline:2px solid var(--a-focus)"' : '') + '>' + (s === 'loading' ? '<span class="gk-skel"></span>' : s === 'empty' ? 'No media. Import a file.' : s === 'error' ? '<span class="gk-note err">Failed. Retry</span>' : 'Scene') + '</div>'),
    'Toast': only(['rest', 'focus', 'error'], (s) => '<div class="gk-toast" role="status"><span' + (s === 'error' ? ' class="gk-note err"' : '') + '>' + (s === 'error' ? 'Save failed' : 'Deleted') + '</span><button class="gk-btn quiet" data-s="' + (s === 'focus' ? 'focus' : 'rest') + '">' + (s === 'error' ? 'Retry' : 'Undo') + '</button></div>'),
    'Dialog': only(['rest', 'focus'], (s) => '<div class="gk-dialog"' + (s === 'focus' ? ' style="outline:2px solid var(--a-focus)"' : '') + '><b>Delete “Ep 12”?</b><span class="gk-note">This cannot be undone.</span></div>'),
    'Progress': only(['rest', 'focus', 'loading', 'error'], (s) => s === 'error' ? bad('Stopped at 40%. Nothing was lost. Try a lower setting') : '<div class="gk-progress">Encoding · 40% · 1 min<i><b style="width:40%"></b></i><button class="gk-btn quiet" data-s="' + s + '">Cancel</button></div>'),
    'Badge': only(['rest'], () => '<span class="gk-badge pro">PRO</span> <span class="gk-badge ai">AI</span> <span class="gk-badge">2 uses</span> <span class="gk-badge new" role="img" aria-label="New"></span>'),
    'Meter': only(['rest', 'disabled', 'empty'], (s) => '<span class="gk-meter">' + (s === 'disabled' ? 'No microphone' : s === 'empty' ? '<i style="background:var(--a-border)"></i>-60 dB' : '<i></i>-18 dB') + '</span>'),
  };
  const C = root.GenesisContrast;
  function contrast() {
    const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue('--' + n).trim(), light = document.documentElement.dataset.surface !== 'workbench';
    const pairs = light ? C.LT : C.WB;
    return '<thead><tr><th>Pair</th><th>Ratio</th><th>Needs</th></tr></thead><tbody>' + pairs.map((p) => { const f = /^#/.test(p[0]) ? p[0] : v(p[0]), b = v(p[1]); if (!/^#/.test(f) || !/^#/.test(b)) return '<tr><td>' + p[0] + ' on ' + p[1] + '</td><td>n/a</td><td>▲ token missing</td></tr>'; const r = C.ratio(f, b); return '<tr><td>' + p[0] + ' on ' + p[1] + ' <span class="na">' + p[3] + '</span></td><td>' + r.toFixed(2) + '</td><td>' + (r >= p[2] ? '✓ passes ' : '▲ fails ') + p[2] + '</td></tr>'; }).join('') + '</tbody>';
  }
  function budget() {
    const el = document.getElementById('budget'); if (!el || !root.GenesisBudget) return;
    const cells = [].slice.call(document.querySelectorAll('td[data-state="rest"]')), m = { goldFills: 0, signals: [], coloured: 0, painted: 0 };
    cells.forEach((c) => { const r = root.GenesisBudget.measure(c); m.goldFills += r.goldFills; r.signals.forEach((s) => { if (m.signals.indexOf(s) < 0) m.signals.push(s); }); m.coloured += r.coloured; m.painted += r.painted; });
    const pct = m.painted ? Math.round(1000 * (1 - m.coloured / m.painted)) / 10 : 100, L = root.GenesisBudget.LIMITS;
    const row = (name, val, ok, lim) => '<div>' + (ok ? '✓ ' : '▲ ') + name + ': ' + val + ' <span class="na">(' + lim + ')</span></div>';
    el.innerHTML = row('Gold fills', m.goldFills, m.goldFills <= L.gold, 'at most ' + L.gold + ' per screen; the Kit shows one per button style') + row('Signal colours at rest', m.signals.length + (m.signals.length ? ' (' + m.signals.join(', ') + ')' : ''), m.signals.length <= L.signals, 'at most ' + L.signals) + row('Neutral chrome', pct + '%', pct >= L.neutralPct, 'at least ' + L.neutralPct + '%');
  }

  // C-10: the look-alike table is computed, not typed. Each rule is checked against what the Kit really renders; a failing rule shows a triangle and the word "fails".
  const COLLISIONS = [
    ['Gold and Warning', 'Warning is always a triangle plus a word. Gold is a fill, ring or line.', () => /▲|△|⚠/.test(ROWS['Clip']('error')) && !/▲/.test(ROWS['Primary button']('rest'))],
    ['Record and Error', 'Record is a dot plus REC or LIVE. Error is text and icon.', () => /REC/.test(ROWS['Record']('selected')) && /gk-note err/.test(ROWS['Secondary button']('error'))],
    ['Video and Info', 'Video is a dark clip fill. Info is a 6 px dot or link text.', () => /gk-clip/.test(ROWS['Clip']('rest')) && !/gk-clip/.test(ROWS['Badge']('rest'))],
    ['Audio and AI', 'Audio is a dark fill with a wave. AI is a bright mark with the letters AI.', () => />AI</.test(ROWS['Badge']('rest')) && /gk-meter/.test(ROWS['Meter']('rest'))]
  ];
  const collisionRows = () => COLLISIONS.map((c) => { let ok = false; try { ok = !!c[2](); } catch (e) { ok = false; } return { name: c[0], rule: c[1], ok }; });
  function collisions() { return collisionRows().map((r) => '<tr><th>' + r.name + '</th><td>' + r.rule + '</td><td>' + (r.ok ? '✓ holds' : '▲ fails') + '</td></tr>').join(''); }
  function render() {
    document.getElementById('matrix').innerHTML = '<thead><tr><th>Component</th>' + STATES.map((s) => '<th>' + s + '</th>').join('') + '</tr></thead><tbody>' +
      Object.keys(ROWS).map((name) => '<tr><th scope="row">' + name + '</th>' + STATES.map((s) => { const c = ROWS[name](s); return '<td data-c="' + name + '" data-state="' + s + '">' + (c === NA ? '<span class="na" aria-label="not applicable">—</span>' : c) + '</td>'; }).join('') + '</tr>').join('') + '</tbody>';
    document.getElementById('contrast').innerHTML = contrast(); budget();
    document.getElementById('contrast').innerHTML = contrast();
    const col = document.getElementById('collisions'); if (col) col.innerHTML = collisions();
  }
  root.GenesisKit = { STATES, ROWS, collisionRows };
  if (typeof document !== 'undefined') {
    document.querySelectorAll('[data-kit-theme]').forEach((b) => b.addEventListener('click', () => {
      const t = b.dataset.kitTheme, r = document.documentElement;
      if (t === 'workbench') { r.dataset.surface = 'workbench'; r.dataset.theme = 'dark'; } else { delete r.dataset.surface; r.dataset.theme = 'light'; }
      document.querySelectorAll('[data-kit-theme]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); render();
    }));
    /* C-09: width and orientation switcher. The frame is a real width, so media queries in the Kit's own CSS react to it only through the container; this shows how the matrix reflows. */
    const WIDTHS = [360, 390, 430, 768, 1280], LONG = { 360: 640, 390: 844, 430: 932, 768: 1024, 1280: 1280 }, frame = document.getElementById('frame'), wb = document.getElementById('widths'), ob = document.getElementById('orient'); let cur = 1280, land = false;
    const apply = () => { const w = land ? LONG[cur] : cur; frame.style.maxWidth = w + 'px'; document.getElementById('frameSize').textContent = (land ? 'Landscape ' : 'Portrait ') + w + ' px wide (device ' + cur + ')'; [].forEach.call(wb.children, (b) => b.setAttribute('aria-pressed', String(+b.dataset.w === cur))); };
    if (wb) { WIDTHS.forEach((w) => { const b = document.createElement('button'); b.className = 'gk-chip'; b.dataset.w = w; b.textContent = w; b.onclick = () => { cur = w; apply(); }; wb.appendChild(b); }); ob.onclick = () => { land = !land; ob.setAttribute('aria-pressed', String(land)); apply(); }; apply(); }
    const pb = document.getElementById('proBadge'); if (pb && root.GenesisPro) { pb.appendChild(root.GenesisPro.badge('tag')); document.getElementById('openPaywall').onclick = () => root.GenesisPro.paywall({ items: ['Every effect, transition and sound', 'Cutout in high quality', 'Export without limits'], price: '' }); }
    render();
  }
})(typeof window !== 'undefined' ? window : globalThis);
