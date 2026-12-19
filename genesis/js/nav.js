(function () {
  // Register the service worker once per page load, on every screen that
  // loads nav.js. Feature-detected, so browsers/contexts without SW
  // support (or plain http:// during local dev) just skip it silently.
  //
  // updateViaCache: 'none' is load-bearing, not decorative — without it,
  // the browser's own HTTP cache can decide whether to even check for a
  // new sw.js, so bumping SHELL_CACHE in sw.js is not guaranteed to reach
  // an existing visitor on its own. This forces every registration check
  // to fetch sw.js fresh over the network.
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch((err) => {
        console.warn('Genesis: service worker registration failed', err);
      });
    });

    // Once a new service worker takes over (after skipWaiting +
    // clients.claim in sw.js), reload once so every open tab actually
    // gets the new shell instead of continuing to run old cached JS
    // against a page that already updated underneath it.
    // D10 (screen 30): never reload by itself, the person may be mid-edit. Show "Update ready. Reload to apply." and let them choose.
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return;           // first install is not an update
      if (window.GenesisSystem) window.GenesisSystem.updateReady();
    });
  }


  /* Six destinations. Create is the first-class image workspace; Genesis AI remains the assistant. */
  const SCISSORS = '<circle cx="6" cy="6.5" r="2.6"/><circle cx="6" cy="17.5" r="2.6"/><path d="M8.2 8 20 18.5M8.2 16 20 5.5"/>';
  const IMAGE_MARK = '<path d="M20 12v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h5"/><path d="m4 17 4.5-5 3.5 4 2.5-2.5L20 17"/><circle cx="8.5" cy="8.5" r="1.4"/><path d="M18 2.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"/>';
  const TABS = [
    { id: 'home', href: 'home.html', label: 'Home', icon: 'home' },
    { id: 'studio', href: 'studio.html', label: 'Studio', icon: 'video' },
    { id: 'editor', href: 'editor-pro.html', label: 'Editor', raw: SCISSORS },
    { id: 'create', href: 'image.html', label: 'Create', raw: IMAGE_MARK, beta: true },
    { id: 'library', href: 'library.html', label: 'Library', icon: 'projects' },
    { id: 'me', label: 'Me', icon: 'user' },
  ];
  const TAB_OF = { home: 'home', studio: 'studio', editor: 'editor', image: 'create', create: 'create', projects: 'library', library: 'library', take: 'library', environments: 'library', call: 'me', audio: 'me', profile: 'me', subscription: 'me', settings: 'me' };
  const ME_ITEMS = [
    { group: 'Tools', items: [
      { href: 'audio.html', label: 'Audio studio', icon: 'audio', id: 'audio' },
      { href: 'call.html', label: 'Live call', icon: 'users', id: 'call' },
      { href: 'environments.html', label: 'Rooms and backgrounds', icon: 'environments', id: 'environments' } ] },
    { group: 'Account', items: [
      { href: 'profile.html', label: 'Profile', icon: 'user', id: 'profile', account: true },
      { href: 'subscription.html', label: 'Plans', icon: 'sparkles', id: 'subscription' },
      { href: 'settings.html', label: 'Settings', icon: 'settings', id: 'settings' } ] },
  ];

  const CMDK_ACTIONS = [
    { label: 'Open Studio', icon: 'video', href: 'studio.html' },
    { label: 'Start camera in Studio', icon: 'video', href: 'studio.html?action=start' },
    { label: 'Open Editor', raw: SCISSORS, href: 'editor-pro.html' },
    { label: 'Create an image', raw: IMAGE_MARK, href: 'image.html' },
    { label: 'Open Library', icon: 'projects', href: 'library.html' },
    { label: 'Start a live call', icon: 'users', href: 'call.html' },
    { label: 'Choose a room', icon: 'environments', href: 'environments.html' },
    { label: 'Open Audio studio', icon: 'audio', href: 'audio.html' },
    { label: 'Open Plans', icon: 'sparkles', href: 'subscription.html' },
    { label: 'Open Settings', icon: 'settings', href: 'settings.html' },
    { label: 'Enter Focus mode', icon: 'maximize', href: 'studio.html?action=focus' },
    { label: 'Go home', icon: 'home', href: 'home.html' },
  ];

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const glyph = (item, size) => item.raw ? `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${item.raw}</svg>` : window.VS.icon(item.icon, size);

  /* Genesis AI: a small white badge with the dark-blue Genesis mark, sitting beside Library. Opens a short ask sheet. */
  const AI_MARK = 'assets/genesis-logo-atelier.png';
  const aiBadge = (where) => `<button type="button" class="u-ai u-ai--${where}" data-open-ai aria-haspopup="dialog" aria-label="Genesis AI"><img src="${AI_MARK}" alt="" width="15" height="15" draggable="false"></button>`;
  const AI_CHIPS = ['Remove ums and dead air', 'Make shorts from this video', 'Make it vertical with bold captions', 'Make a thumbnail', 'Write my post'];
  function buildAiSheet() {
    return `
      <div class="u-sheet" id="aiSheet" role="dialog" aria-modal="true" aria-labelledby="aiTitle">
        <div class="u-sheet__box">
          <div class="u-sheet__grip"></div>
          <div class="u-ai-head"><span class="u-ai u-ai--lg" aria-hidden="true"><img src="${AI_MARK}" alt="" width="26" height="26" draggable="false"></span><div><h2 class="u-sheet__title" id="aiTitle">Genesis AI</h2><p class="u-sheet__sub">Say what to do with your video. It shows a plan first.</p></div></div>
          <form id="aiForm" class="u-ai-form" autocomplete="off"><input id="aiInput" type="text" maxlength="400" placeholder="Tell Genesis what to do" aria-label="Ask Genesis AI" enterkeyhint="go"><button type="submit" class="u-ai-send" aria-label="Send">&#8593;</button></form>
          <div class="u-ai-chips">${AI_CHIPS.map((c) => `<button type="button" class="u-chip" data-ask="${esc(c)}">${esc(c)}</button>`).join('')}</div>
          <p class="u-ai-note">Opens the Editor on your video. Most things run on your device.</p>
        </div>
      </div>`;
  }
  function wireAi(sheet) {
    if (!sheet) return;
    const form = sheet.querySelector('#aiForm'), input = sheet.querySelector('#aiInput');
    const openers = Array.from(document.querySelectorAll('[data-open-ai]'));
    let last = null;
    const close = () => { sheet.classList.remove('open'); if (last) last.focus(); };
    const go = (t) => {
      t = String(t || '').trim(); if (!t) { input.focus(); return; }
      try { localStorage.setItem('genesis.agent.pending.v1', JSON.stringify({ t: t.slice(0, 400), at: Date.now() })); } catch (e) { /* private mode: the editor opens without the request */ }
      window.location.href = 'editor-pro.html';
    };
    openers.forEach((b) => b.addEventListener('click', () => { last = b; sheet.classList.add('open'); setTimeout(() => input.focus(), 60); }));
    sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet.classList.contains('open')) close(); });
    form.addEventListener('submit', (e) => { e.preventDefault(); go(input.value); });
    sheet.querySelectorAll('[data-ask]').forEach((b) => b.addEventListener('click', () => go(b.getAttribute('data-ask'))));
  }

  function buildRail(activeTab) {
    const ic = window.VS.icon;
    return `
      <nav class="u-rail" aria-label="Primary">
        <a class="u-rail__logo" href="home.html" aria-label="Genesis home"><img src="assets/genesis-logo-atelier.png" alt=""></a>
        ${TABS.map((t) => { const item = t.href
          ? `<a class="u-rail__item" href="${t.href}" ${t.id === activeTab ? 'aria-current="page"' : ''}${t.beta ? ' data-beta' : ''}>${glyph(t, 24)}<span>${t.label}</span>${t.beta ? '<i class="u-beta">Beta</i>' : ''}</a>`
          : `<button type="button" class="u-rail__item ${t.id === activeTab ? 'is-on' : ''}" data-open-me aria-haspopup="dialog">${glyph(t, 24)}<span>${t.label}</span></button>`;
          return t.id === 'library' ? `<div class="u-cell">${item}${aiBadge('rail')}</div>` : item; }).join('')}
        <div class="u-rail__spacer"></div>
        <button type="button" class="u-rail__item" id="openCmdkRail" aria-label="Open quick actions (Command K)">${ic('search', 24)}<span>Search</span></button>
      </nav>`;
  }

  function buildTop() {
    const ic = window.VS.icon;
    return `
      <header class="u-top">
        <a class="u-brand brand-mini" href="home.html" aria-label="Genesis home"><img src="assets/genesis-logo-atelier.png" alt=""><span>Genesis</span></a>
        <button type="button" class="u-iconbtn" id="openCmdkMobile" aria-label="Open quick actions">${ic('search', 22)}</button>
      </header>`;
  }

  function buildTabbar(activeTab) {
    return `
      <nav class="u-tabbar" aria-label="Primary">
        ${TABS.map((t) => { const item = t.href
          ? `<a class="u-tab" href="${t.href}" ${t.id === activeTab ? 'aria-current="page"' : ''}${t.beta ? ' data-beta' : ''}>${glyph(t, 24)}<span>${t.label}</span>${t.beta ? '<i class="u-beta">Beta</i>' : ''}</a>`
          : `<button type="button" class="u-tab ${t.id === activeTab ? 'is-on' : ''}" data-open-me aria-haspopup="dialog">${glyph(t, 24)}<span>${t.label}</span></button>`;
          return t.id === 'library' ? `<div class="u-cell">${item}${aiBadge('tab')}</div>` : item; }).join('')}
      </nav>`;
  }

  function buildMeSheet(user, activePage) {
    const guest = !!user.guest, ic = window.VS.icon;
    const next = encodeURIComponent((location.pathname.split('/').pop() || 'home.html'));
    const row = (i) => `<a class="u-row" href="${i.href}" ${i.id === activePage ? 'aria-current="page"' : ''}>${ic(i.icon, 20)}<span>${i.label}</span></a>`;
    return `
      <div class="u-sheet" id="meSheet" role="dialog" aria-modal="true" aria-labelledby="meTitle">
        <div class="u-sheet__box">
          <div class="u-sheet__grip"></div>
          <h2 class="u-sheet__title" id="meTitle">${esc(user.name)}</h2>
          <p class="u-sheet__sub">${guest ? 'Guest. Saved on this device only.' : esc(user.email || '')}</p>
          ${ME_ITEMS.map((g) => `<div class="u-sheet__group">${g.group}</div>${g.items.map(row).join('')}`).join('')}
          ${guest ? `<a class="u-row" href="auth.html?next=${next}">${ic('user', 20)}<span>Create an account</span></a>` : ''}
          <button type="button" class="u-row" data-appearance>${ic('palette', 20)}<span>Appearance</span></button>
          <button type="button" class="u-row u-row--danger" data-signout>${ic('logout', 20)}<span>${guest ? 'Leave guest mode' : 'Sign out'}</span></button>
        </div>
      </div>`;
  }

  function buildCmdk() {
    const ic = window.VS.icon;
    return `
      <div class="u-cmdk" id="cmdkOverlay" role="dialog" aria-modal="true" aria-label="Quick actions">
        <div class="u-cmdk__box">
          <div class="u-cmdk__input">
            ${ic('search', 18)}
            <input type="text" id="cmdkInput" placeholder="Jump to a screen or action..." aria-label="Jump to a screen or action" role="combobox" aria-expanded="true" aria-controls="cmdkList">
          </div>
          <div class="u-cmdk__list" id="cmdkList" role="listbox"></div>
        </div>
      </div>`;
  }

  function wireCmdk(user) {
    const overlay = document.getElementById('cmdkOverlay');
    const input = document.getElementById('cmdkInput');
    const list = document.getElementById('cmdkList');
    if (!overlay) return;

    function renderList(query) {
      const q = (query || '').toLowerCase();
      const items = CMDK_ACTIONS.filter(a => a.label.toLowerCase().includes(q));
      if (items.length === 0) {
        list.innerHTML = `<div class="u-cmdk__empty">No matches. Try "studio" or "settings".</div>`;
        return;
      }
      list.innerHTML = items.map((a, i) => `
        <div class="u-cmdk__item ${i === 0 ? 'active' : ''}" data-href="${a.href}">
          ${glyph(a, 18)}<span>${a.label}</span>
        </div>
      `).join('');
      list.querySelectorAll('.u-cmdk__item').forEach(el => {
        el.addEventListener('click', () => { window.location.href = el.dataset.href; });
        el.addEventListener('mouseenter', () => {
          list.querySelectorAll('.u-cmdk__item').forEach(x => x.classList.remove('active'));
          el.classList.add('active');
        });
      });
    }

    function open() {
      overlay.classList.add('open');
      input.value = '';
      renderList('');
      setTimeout(() => input.focus(), 30);
    }
    function close() { overlay.classList.remove('open'); }

    ['openCmdkRail', 'openCmdkMobile'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener('click', open);
        btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      }
    });

    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    input.addEventListener('input', () => renderList(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Enter') {
        const active = list.querySelector('.u-cmdk__item.active') || list.querySelector('.u-cmdk__item');
        if (active) window.location.href = active.dataset.href;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = Array.from(list.querySelectorAll('.u-cmdk__item'));
        if (!items.length) return;
        let idx = items.findIndex(i => i.classList.contains('active'));
        items[idx]?.classList.remove('active');
        idx = e.key === 'ArrowDown' ? (idx + 1) % items.length : (idx - 1 + items.length) % items.length;
        items[idx].classList.add('active');
      }
    });

    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        overlay.classList.contains('open') ? close() : open();
      }
    });

  }


  function wireMe(sheet) {
    if (!sheet) return;
    const openers = Array.from(document.querySelectorAll('[data-open-me]'));
    let last = null;
    const close = () => { sheet.classList.remove('open'); if (last) last.focus(); };
    openers.forEach((b) => b.addEventListener('click', () => { last = b; sheet.classList.add('open'); const f = sheet.querySelector('a, button'); if (f) f.focus(); }));
    sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet.classList.contains('open')) close(); });
    const ap = sheet.querySelector('[data-appearance]');
    if (ap) ap.addEventListener('click', () => { sheet.classList.remove('open'); if (window.VS.openAppearance) window.VS.openAppearance(); });
    const so = sheet.querySelector('[data-signout]');
    if (so) so.addEventListener('click', async () => { await window.VS.auth.signOut(); window.location.href = 'auth.html'; });
  }

  /**
   * Renders the app shell (side rail on desktop, tab bar on phone) AND gates the page: awaits the current
   * user, redirects to auth.html (remembering where you were going) if there isn't one, and returns the user.
   */
  function injectBetaStyle() {
    if (document.getElementById('u-beta-style')) return;
    const st = document.createElement('style'); st.id = 'u-beta-style';
    st.textContent = '[data-beta]{position:relative}.u-beta{position:absolute;top:3px;right:50%;transform:translateX(24px);padding:1px 5px;border-radius:999px;background:linear-gradient(135deg,#2f6bff,#6a4dff);color:#fff;font:800 8px/1.4 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;font-style:normal;pointer-events:none}';
    document.head.appendChild(st);
  }
  async function renderNav(activePage) {
    injectBetaStyle();
    const user = await window.VS.auth.requireAuth();
    if (!user) return null;
    const activeTab = TAB_OF[activePage] || '';
    const root = document.getElementById('nav-root');
    root.innerHTML = buildTop() + buildRail(activeTab) + buildTabbar(activeTab) + buildMeSheet(user, activePage) + buildAiSheet() + buildCmdk();
    const shell = root.closest('.app-shell');
    if (activePage === 'studio') document.body.classList.add('u-bare'); else if (shell) shell.classList.add('u-shell');
    wireMe(document.getElementById('meSheet'));
    wireAi(document.getElementById('aiSheet'));
    wireCmdk(user);
    return user;
  }

  window.VS = window.VS || {};
  window.VS.renderNav = renderNav;
})();
