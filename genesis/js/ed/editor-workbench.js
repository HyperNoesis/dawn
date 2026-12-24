/* Genesis Editor Workbench v1.
   Responsive navigation and a project dock layered over EdUI's existing, working editor.
   This file does not create a second project model, timeline, media store or export path. */
(function (root) {
  'use strict';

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
  root.GenesisEditorWorkbench = { summarizeProject };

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

  /* Every tool stays on the bar. Nothing is folded away: tools are grouped by the job they do, main jobs first. */
  const GROUPS = [
    ['Add', ['media', 'ew-image', 'overlay', 'text', 'captions', 'audio', 'sticker', 'canvas', 'room', 'paste']],
    ['AI', ['agent', 'genai', 'studioplus', 'aivideo', 'talk', 'art3d']],
    ['Look', ['effects', 'filters', 'adjust', 'spotfix', 'repair', 'brand']],
    ['Motion', ['punch', 'scenes', 'velocity', 'beats', 'progress', 'chart']],
    ['More ways', []]
  ];

  function organizeTools() {
    const bar = $('#tools');
    if (!bar) return;
    bar.querySelectorAll(':scope > .tool-sep').forEach((n) => n.remove());
    const selected = !!(S.sel || (S.multi && S.multi.length));
    bar.classList.toggle('tray', !selected);
    if (selected) return;

    if (roomAvailable() && !bar.querySelector('[data-tool="room"]')) {
      bar.append(h('button', { type: 'button', class: 'tool', 'data-tool': 'room', 'aria-label': 'Change room', onclick: () => U.openTool('room') }, U.I('layers', 22), h('span', null, 'Room')));
    }
    const buttons = Array.from(bar.querySelectorAll(':scope > .tool'));
    const keyOf = (b) => (b.classList.contains('ew-image-tool') ? 'ew-image' : b.dataset.tool || '');
    const left = new Set(buttons);
    GROUPS.forEach(([name, ids]) => {
      const list = name === 'More ways' ? Array.from(left)
        : ids.map((id) => buttons.find((b) => keyOf(b) === id)).filter((b) => b && left.has(b));
      if (!list.length) return;
      const label = name === 'More ways' ? 'Create' : name;
      bar.append(h('span', { class: 'tool-sep', 'data-g': label, 'aria-hidden': 'true' }, label));
      list.forEach((b) => { left.delete(b); bar.append(b); });
    });
  }

  function refresh() {
    renderDock();
    organizeTools();
  }

  U.hooks.afterTools.push(organizeTools);
  U.hooks.afterTimeline.push(renderDock);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();

  root.GenesisEditorWorkbenchUI = { refresh, renderDock, organizeTools };
})(window);
