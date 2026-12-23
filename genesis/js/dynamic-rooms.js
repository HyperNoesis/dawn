/* Environments showcase: light thumbnails, tap to preview, Try in Studio. A video downloads only when previewed or used. */
(function () {
  'use strict';
  const mount = document.querySelector('[data-dynamic-rooms]'); if (!mount) return;
  const onlyMoving = mount.dataset.dynamicRooms === 'moving';
  const moving = [['abyss-throne', 'Abyss Throne'], ['world-atrium', 'World Atrium'], ['living-wave', 'Living Wave'], ['golden-shore', 'Golden Shore'], ['sunset-beach', 'Sunset Beach'], ['starlit-meadow', 'Starlit Meadow'], ['forest-suite', 'Forest Suite'], ['glowing-tide', 'Glowing Tide'], ['neon-grove', 'Neon Grove'], ['dream-arch', 'Dream Arch']]
    .map(([slug, name]) => ({ slug, name, id: 'video:' + slug, file: 'video-' + slug, live: true }));
  const stills = ((window.VS && window.VS.BUILT_IN_ENVIRONMENTS) || []).map((e) => ({ name: e.name, id: e.id, file: e.id }));
  // Alternate moving and still so the first screen shows both.
  const mixed = []; for (let i = 0; i < Math.max(moving.length, stills.length); i++) { if (moving[i]) mixed.push(moving[i]); if (stills[i]) mixed.push(stills[i]); }
  const thumb = (r) => 'assets/environments/thumbs/' + r.file + '.jpg', full = (r) => 'assets/environments/' + r.file + '.jpg';
  const saver = () => !!(navigator.connection && navigator.connection.saveData);

  const css = document.createElement('style');
  css.textContent = `.dy{margin:20px 0}.dy h2{margin:0 0 4px}.dy p{margin:0 0 12px;opacity:.7}.dy-tabs{display:flex;gap:8px;margin-bottom:12px;overflow-x:auto}.dy-tabs button{border:1px solid rgba(214,173,112,.4);background:none;color:inherit;border-radius:99px;padding:8px 14px;font:inherit;white-space:nowrap}.dy-tabs button[aria-pressed=true]{background:#d6ad70!important;color:#17120a!important}.dy-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.dy-card{position:relative;aspect-ratio:3/4;border:0;padding:0!important;margin:0;border-radius:18px;overflow:hidden;background:#171a24;color:#fff;cursor:pointer}.dy-card:first-child{grid-column:1/-1;aspect-ratio:4/3}.dy-card img{width:100%;height:100%;object-fit:cover;display:block}.dy-card span{position:absolute;inset:auto 0 0;padding:30px 12px 10px;text-align:left;font-weight:700;background:linear-gradient(transparent,rgba(0,0,0,.82))}.dy-card i{position:absolute;top:10px;left:10px;font:600 11px system-ui;background:#d6ad70;color:#17120a;border-radius:99px;padding:4px 9px}.dy-more{display:block;text-align:center;padding:12px;color:#d6ad70}.dy-view{border:0;padding:16px;width:100%;max-width:720px;height:100%;max-height:100%;box-sizing:border-box;background:#090b12;color:#fff}.dy-view[open]{display:flex;flex-direction:column;gap:10px}.dy-stage{flex:1;min-height:0;position:relative}.dy-stage img,.dy-stage video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.dy-bar{display:flex;gap:8px;align-items:center}.dy-bar b{flex:1}.dy-bar button,.dy-try{border:1px solid #444;background:none;color:#fff;border-radius:14px;padding:12px 16px;font:inherit}.dy-try{background:#d6ad70;color:#17120a;border:0;text-align:center;text-decoration:none;font-weight:700}`;
  document.head.append(css);

  mount.className = 'dy';
  mount.innerHTML = `<h2>${onlyMoving ? 'Dynamic images' : 'Environments'}</h2><p>${onlyMoving ? 'Rooms that move behind you' : 'Step into any room. Tap to preview.'}</p>` +
    (onlyMoving ? '' : '<div class="dy-tabs"></div>') + '<div class="dy-grid"></div>' + (onlyMoving ? '' : '<a class="dy-more" href="environments.html">See all environments</a>');
  const grid = mount.querySelector('.dy-grid'), view = document.createElement('dialog');
  view.className = 'dy-view';
  view.innerHTML = '<div class="dy-bar"><b></b><button type="button" data-a="close">Close</button></div><div class="dy-stage"></div><p role="status"></p><div class="dy-bar"><button type="button" data-a="prev">Previous</button><button type="button" data-a="play" hidden>Play motion</button><button type="button" data-a="next">Next</button></div><a class="dy-try">Try in Studio</a>';
  document.body.append(view);
  const $ = (s) => view.querySelector(s);
  let list = [], at = 0;

  async function play(r) {
    $('[data-a=play]').hidden = true; $('p').textContent = 'Loading motion…';
    try {
      const url = await window.VS.roomMedia(r.slug);
      if (!view.open || list[at] !== r) return;
      const v = document.createElement('video'); v.muted = v.loop = v.playsInline = v.autoplay = true; v.style.opacity = 0; v.onplaying = () => { v.style.opacity = 1; }; v.src = url;
      $('.dy-stage').append(v); $('p').textContent = ''; v.play().catch(() => {});
    } catch (e) { if (list[at] === r) { $('p').textContent = e.message; $('[data-a=play]').hidden = false; } }
  }
  function show(i) {
    at = (i + list.length) % list.length; const r = list[at], img = new Image();
    img.src = full(r); img.alt = r.name; $('.dy-stage').replaceChildren(img);
    $('b').textContent = r.name; $('p').textContent = ''; $('.dy-try').href = 'studio.html?env=' + r.id;
    $('[data-a=play]').hidden = !(r.live && saver());
    if (r.live && !saver()) play(r);
  }
  view.addEventListener('click', (e) => {
    const a = e.target.dataset.a;
    if (a === 'close') view.close(); else if (a === 'prev') show(at - 1); else if (a === 'next') show(at + 1); else if (a === 'play') play(list[at]);
  });
  view.addEventListener('close', () => $('.dy-stage').replaceChildren());

  function render(tab) {
    list = onlyMoving || tab === 'moving' ? moving : tab === 'still' ? stills : mixed;
    grid.replaceChildren(...list.slice(0, onlyMoving || tab === 'moving' ? list.length : 5).map((r, i) => {
      const b = document.createElement('button'), img = new Image(), s = document.createElement('span');
      b.type = 'button'; b.className = 'dy-card'; img.loading = 'lazy'; img.alt = ''; img.src = thumb(r); s.textContent = r.name; b.append(img, s);
      if (r.live) { const t = document.createElement('i'); t.textContent = 'Moving'; b.append(t); }
      b.onclick = () => { view.showModal(); show(i); };
      return b;
    }));
    mount.querySelectorAll('.dy-tabs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === tab));
  }
  const tabs = mount.querySelector('.dy-tabs');
  if (tabs) [['all', 'All'], ['moving', 'Dynamic images'], ['still', 'Still']].forEach(([t, label]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.t = t; b.textContent = label; b.onclick = () => render(t); tabs.append(b);
  });
  render('all');
})();
