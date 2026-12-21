/* Genesis Editor Workbench v1.
   Responsive navigation and a project dock layered over EdUI's existing, working editor.
   This file does not create a second project model, timeline, media store or export path. */
(function (root) {
  'use strict';

  const PRIMARY = ['Media', 'Image', 'Text', 'Audio', 'Effects', 'Captions', 'Ratio'];
  const SECONDARY = ['Stickers', 'Overlay', 'Filters', 'Adjust', 'Brand'];
  const summarizeProject = (project) => {
    const tracks = project && Array.isArray(project.tracks) ? project.tracks : [];
    const assets = project && project.assets && typeof project.assets === 'object' ? Object.values(project.assets) : [];
    const clips = tracks.reduce((n, track) => n + (Array.isArray(track.clips) ? track.clips.length : 0), 0);
    const visibleAssets = assets.filter((asset) => asset && asset.kind !== 'font');
    const kinds = { video: 0, image: 0, audio: 0, other: 0 };
    visibleAssets.forEach((asset) => {
      if (asset.kind === 'video' || asset.kind === 'image' || asset.kind === 'audio') kinds[asset.kind]++;
      else kinds.other++;
    });
    return { clips, assets: visibleAssets.length, kinds };
  };
  const shouldCompactTools = (_width, hasSelection) => !hasSelection;
  root.GenesisEditorWorkbench = { PRIMARY, SECONDARY, summarizeProject, shouldCompactTools };

  const U = root.EdUI;
  if (!U || !U.hooks || !U.hooks.afterTools || !U.hooks.afterTimeline) return;
  const $ = U.$, h = U.h, S = U.S;

  let dockEl = null;
  let menuEl = null;
  let menuTrigger = null;
  let outsideListenerReady = false;

  function roomAvailable() {
    try { return !!(root.EdRoom && typeof root.EdRoom.hasRoom === 'function' && root.EdRoom.hasRoom()); }
    catch (_) { return false; }
  }

  function openMedia(tab) {
    S.mediaTab = tab || 'lib';
    S.mediaOverlay = false;
    U.openTool('media');
  }

  function quickButton(label, icon, action, primary) {
    return h('button', {
      type: 'button',
      class: 'ew-action' + (primary ? ' primary' : ''),
      'aria-label': label,
      onclick: action
    }, U.I(icon, 19), h('span', null, label));
  }

  function ensureDock() {
    if (dockEl && dockEl.isConnected) return dockEl;
    const stage = $('#stage');
    if (!stage || !stage.parentNode) return null;
    dockEl = h('aside', { id: 'editorMediaDock', class: 'ew-dock', 'aria-label': 'Project and media shortcuts' });
    stage.parentNode.insertBefore(dockEl, stage);
    return dockEl;
  }

  function renderDock() {
    const dock = ensureDock();
    if (!dock) return;
    const p = S.p;
    dock.hidden = !p;
    dock.textContent = '';
    if (!p) return;

    const summary = summarizeProject(p);
    const header = h('div', { class: 'ew-dock-heading' },
      h('span', { class: 'ew-eyebrow' }, 'PROJECT'),
      h('strong', { class: 'ew-project-name', title: p.name || 'Untitled project' }, p.name || 'Untitled project'),
      h('span', { class: 'ew-project-meta' }, summary.clips + ' clips · ' + summary.assets + ' assets')
    );
    const actions = h('div', { class: 'ew-dock-actions' },
      quickButton('Add media', 'plus', () => openMedia('dev'), true),
      quickButton('Browse project bin', 'film', () => openMedia('bin')),
      quickButton('Browse library', 'image', () => openMedia('lib'))
    );
    const assetHead = h('div', { class: 'ew-assets-head' },
      h('span', { class: 'ew-dock-label' }, 'IN THIS PROJECT'),
      h('button', { type: 'button', class: 'ew-text-action', onclick: () => openMedia('bin') }, 'View all')
    );
    const assets = h('div', { class: 'ew-assets-list' });
    const rows = Object.values(p.assets || {}).filter((a) => a && a.kind !== 'font').slice(0, 8);
    if (!rows.length) {
      assets.append(h('p', { class: 'ew-empty' }, 'Your imported video, images and audio will appear here.'));
    } else {
      rows.forEach((asset) => {
        const kind = asset.kind || 'media';
        const icon = kind === 'audio' ? 'music' : kind === 'image' ? 'image' : kind === 'video' ? 'film' : 'layers';
        assets.append(h('button', {
          type: 'button',
          class: 'ew-asset-row',
          title: asset.name || 'Media asset',
          onclick: () => openMedia('bin')
        }, U.I(icon, 16),
        h('span', { class: 'ew-asset-copy' },
          h('b', null, asset.name || 'Untitled media'),
          h('small', null, kind.charAt(0).toUpperCase() + kind.slice(1))
        )));
      });
    }

    const search = h('input', {
      class: 'ew-asset-search',
      type: 'search',
      placeholder: 'Filter project media…',
      'aria-label': 'Filter project media'
    });
    search.addEventListener('input', () => {
      const query = search.value.trim().toLocaleLowerCase();
      assets.querySelectorAll('.ew-asset-row').forEach((row) => {
        row.hidden = query !== '' && !row.textContent.toLocaleLowerCase().includes(query);
      });
    });

    dock.append(header, actions, assetHead, search, assets);
  }

  function closeMenu() {
    if (menuEl) menuEl.hidden = true;
    if (menuTrigger) menuTrigger.setAttribute('aria-expanded', 'false');
  }

  function removeMenu() {
    closeMenu();
    if (menuEl && menuEl.parentNode) menuEl.parentNode.removeChild(menuEl);
    menuEl = null;
    menuTrigger = null;
  }

  function positionMenu() {
    if (!menuEl || !menuTrigger || menuEl.hidden) return;
    const r = menuTrigger.getBoundingClientRect();
    const width = Math.min(260, window.innerWidth - 24);
    menuEl.style.width = width + 'px';
    menuEl.style.left = Math.max(12, Math.min(window.innerWidth - width - 12, r.left)) + 'px';
    menuEl.style.bottom = Math.max(12, window.innerHeight - r.top + 8) + 'px';
  }

  function installOutsideClose() {
    if (outsideListenerReady) return;
    outsideListenerReady = true;
    document.addEventListener('pointerdown', (event) => {
      if (!menuEl || menuEl.hidden) return;
      if (menuEl.contains(event.target) || (menuTrigger && menuTrigger.contains(event.target))) return;
      closeMenu();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menuEl && !menuEl.hidden) {
        closeMenu();
        if (menuTrigger) menuTrigger.focus();
      }
    });
    window.addEventListener('resize', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
  }

  function addMoreMenu(bar, secondaryButtons) {
    removeMenu();
    if (!secondaryButtons.length) return;
    const title = h('div', { class: 'ew-more-title' }, 'MORE TOOLS');
    const search = h('input', {
      type: 'search',
      class: 'ew-more-search',
      placeholder: 'Find an editing tool…',
      'aria-label': 'Find an editing tool'
    });
    const list = h('div', { class: 'ew-more-items' });
    const empty = h('p', { class: 'ew-more-empty', hidden: true }, 'No matching tool');
    secondaryButtons.forEach((button) => {
      list.append(button);
    });
    list.append(empty);
    search.addEventListener('input', () => {
      const query = search.value.trim().toLocaleLowerCase();
      let visible = 0;
      list.querySelectorAll('.tool').forEach((button) => {
        const match = !query || button.textContent.toLocaleLowerCase().includes(query);
        button.hidden = !match;
        if (match) visible++;
      });
      empty.hidden = visible > 0;
    });
    menuEl = h('div', {
      class: 'ew-more-menu',
      role: 'dialog',
      hidden: true,
      'aria-label': 'More editing tools'
    }, title, search, list);
    document.body.append(menuEl);
    menuEl.addEventListener('click', (event) => {
      if (event.target.closest('.tool')) closeMenu();
    });
    menuTrigger = h('button', {
      type: 'button',
      class: 'tool ew-more-trigger',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      onclick: () => {
        const open = menuEl.hidden;
        menuEl.hidden = !open;
        menuTrigger.setAttribute('aria-expanded', String(open));
        if (open) { positionMenu(); search.focus({ preventScroll: true }); }
      }
    }, U.I('dots', 22), h('span', null, 'More'));
    bar.append(menuTrigger);
    installOutsideClose();
  }

  function organizeTools() {
    const bar = $('#tools');
    if (!bar) return;
    removeMenu();

    const hasSelection = !!(S.sel || (S.multi && S.multi.length));
    const width = root.innerWidth || 0;
    if (!shouldCompactTools(width, hasSelection)) return;

    const buttons = Array.from(bar.querySelectorAll(':scope > .tool'));
    if (!buttons.length) return;
    const byLabel = new Map(buttons.map((button) => [button.textContent.trim(), button]));
    const keep = new Set(PRIMARY);
    if (roomAvailable()) keep.add('Room');
    keep.add('Paste');

    const secondary = [];
    buttons.forEach((button) => {
      const label = button.textContent.trim();
      if (keep.has(label)) return;
      secondary.push(button);
    });

    if (roomAvailable() && !byLabel.has('Room')) {
      const room = h('button', {
        type: 'button',
        class: 'tool',
        'aria-label': 'Change room',
        onclick: () => U.openTool('room')
      }, U.I('layers', 22), h('span', null, 'Room'));
      const ratio = byLabel.get('Ratio');
      if (ratio && ratio.nextSibling) bar.insertBefore(room, ratio.nextSibling);
      else bar.append(room);
    }
    addMoreMenu(bar, secondary);
  }

  function refresh() {
    renderDock();
    organizeTools();
  }

  // Rebuild the tool bar when a device crosses the phone breakpoint (for example on rotation).
  // The existing EdUI renderer restores the original buttons before this layer reorganizes them.
  let phoneWidth = (root.innerWidth || 0) <= 640;
  root.addEventListener('resize', () => {
    const nextPhoneWidth = (root.innerWidth || 0) <= 640;
    if (nextPhoneWidth === phoneWidth) return;
    phoneWidth = nextPhoneWidth;
    U.renderTools();
  });

  U.hooks.afterTools.push(organizeTools);
  U.hooks.afterTimeline.push(renderDock);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();

  root.GenesisEditorWorkbenchUI = { refresh, renderDock, organizeTools, closeMenu };
})(window);
