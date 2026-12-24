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
  const shouldCompactTools = () => false; // nothing is ever hidden behind a menu
  root.GenesisEditorWorkbench = { PRIMARY, SECONDARY, summarizeProject, shouldCompactTools };

  const U = root.EdUI;
  if (!U || !U.hooks || !U.hooks.afterTools || !U.hooks.afterTimeline) return;
  const $ = U.$, h = U.h, S = U.S;

  let dockEl = null;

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

  // Every tool stays on the row, arranged by job with a titled divider between jobs.
  const JOBS = [['AI', ['Rejuvini AI', 'Genesis AI', 'AI', 'Studio+', 'Talking photo', 'AI video']], ['Create', ['Media', 'Image', 'Overlay', 'Stickers', 'Collage', 'PDF', 'Screen record', 'Scenes', 'Chart']], ['Words', ['Text', 'Captions', '3D words']], ['Sound', ['Audio', 'Beats']], ['Look', ['Effects', 'Filters', 'Adjust', 'Punch-in', 'Velocity', 'Spot fix', 'Repair']], ['Frame', ['Ratio', 'Room', 'Brand', 'Progress bar']], ['Connect', ['Community', 'Link', '2nd screen']]];
  function organizeTools() {
    const bar = $('#tools');
    if (!bar || S.sel || (S.multi && S.multi.length) || bar.querySelector('.tool-group')) return;
    const tools = () => Array.from(bar.querySelectorAll(':scope > .tool'));
    const label = (b) => b.textContent.trim();
    if (!tools().length) return;
    if (roomAvailable() && !tools().some((b) => label(b) === 'Room')) bar.append(h('button', { type: 'button', class: 'tool', 'data-tool': 'room', 'aria-label': 'Change room', onclick: () => U.openTool('room') }, U.I('layers', 22), h('span', null, 'Room')));
    const left = tools();
    JOBS.forEach(([title, names]) => {
      const found = names.map((n) => left.find((b) => label(b) === n)).filter(Boolean);
      if (!found.length) return;
      bar.append(h('span', { class: 'tool-group', 'data-g': title, 'aria-hidden': 'true' }, title));
      found.forEach((b) => { bar.append(b); left.splice(left.indexOf(b), 1); });
    });
    left.forEach((b) => bar.append(b)); // anything not listed stays visible at the end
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

  root.GenesisEditorWorkbenchUI = { refresh, renderDock, organizeTools };
})(window);
