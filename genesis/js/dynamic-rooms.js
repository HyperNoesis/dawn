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
  css.textContent = `.dy{margin:20px 0}.dy h2{margin:0 0 4px}.dy p{margin:0 0 12px;opacity:.7}.dy h3{margin:16px 0 8px}.dy-strip{display:flex;align-items:center;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:8px;max-width:100%;min-width:0}.dy-card{position:relative;flex:0 0 min(58vw,230px);aspect-ratio:480/832;scroll-snap-align:start;border:0;padding:0!important;margin:0;border-radius:16px;overflow:hidden;background:#171a24;color:#fff;cursor:pointer}.dy-card img,.dy-card video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}.dy-card video{opacity:0;transition:opacity .3s}.dy-card span{position:absolute;inset:auto 0 0;z-index:1;padding:30px 12px 10px;text-align:left;font-weight:700;background:linear-gradient(transparent,rgba(0,0,0,.82))}.dy-card i{position:absolute;top:10px;left:10px;z-index:1;font:600 12px system-ui;background:#d6ad70;color:#17120a;border-radius:999px;padding:4px 9px}.dy-more{display:block;text-align:center;padding:12px;color:#d6ad70}.dy-compact .dy-card{height:190px;flex-basis:110px;aspect-ratio:480/832}.dy-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.dy-head h2{margin:0}.dy-head a{color:var(--sec-rooms);font-weight:650;font-size:13px}.dy-view{border:0;padding:16px;width:100%;max-width:720px;height:100%;max-height:100%;box-sizing:border-box;background:#090b12;color:#fff}.dy-view[open]{display:flex;flex-direction:column;gap:10px}.dy-stage{flex:1;min-height:0;position:relative}.dy-stage img,.dy-stage video{position:absolute;inset:0;margin:auto;width:100%;height:100%;object-fit:contain}.dy-bar{display:flex;gap:8px;align-items:center}.dy-bar b{flex:1}.dy-bar button,.dy-try{border:1px solid #444;background:none;color:#fff;border-radius:14px;padding:12px 16px;font:inherit}.dy-try{background:#d6ad70;color:#17120a;border:0;text-align:center;text-decoration:none;font-weight:700}`;
  document.head.append(css);

  const compact = 'compact' in mount.dataset;   // Home: one short strip, the full list lives on environments.html
  mount.className = compact ? 'dy dy-compact' : 'dy';
  mount.innerHTML = compact ? '<div class="dy-head"><h2>Environments</h2><a href="environments.html">Browse all</a></div><div class="dy-strip" data-k="mixed" aria-label="Rooms"></div>' : `<h2>${onlyMoving ? 'Dynamic images' : 'Environments'}</h2><p>${onlyMoving ? 'Rooms that move behind you' : 'Step into any room. Tap to preview.'}</p><div class="dy-strip" data-k="moving" aria-label="Moving rooms"></div>` +
    (onlyMoving ? '' : '<h3>Still rooms</h3><div class="dy-strip" data-k="still" aria-label="Still rooms"></div><a class="dy-more" href="environments.html">See all environments</a>');
  const view = document.createElement('dialog');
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
      const v = document.createElement('video'); v.muted = v.loop = v.playsInline = v.autoplay = true; v.style.opacity = 0; v.onplaying = () => { v.style.opacity = 1; const still = $('.dy-stage img'); if (still) still.remove(); }; v.src = url;
      $('.dy-stage').append(v); $('p').textContent = ''; v.play().catch(() => {});
    } catch (e) { if (list[at] === r) { $('p').textContent = e.message; $('[data-a=play]').hidden = false; } }
  }
  function show(i) {
    at = (i + list.length) % list.length; const r = list[at], img = new Image();
    img.src = full(r); img.alt = r.name; $('.dy-stage').replaceChildren(img);
    $('b').textContent = r.name; $('p').textContent = ''; $('.dy-try').href = 'studio.html?env=' + r.id;
    $('[data-a=play]').hidden = true;
    if (r.live) play(r);   // the tap that opened this is the request to play, data saver or not
  }
  view.addEventListener('click', (e) => {
    const a = e.target.dataset.a;
    if (e.target.tagName === 'VIDEO') { if (e.target.paused) e.target.play().catch(() => {}); else e.target.pause(); return; }
    if (a === 'close') view.close(); else if (a === 'prev') show(at - 1); else if (a === 'next') show(at + 1); else if (a === 'play') play(list[at]);
  });
  view.addEventListener('close', () => $('.dy-stage').replaceChildren());

  /* Moving cards play by themselves while on screen, at their own shape so they are never cropped or blown up. */
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen = new IntersectionObserver((entries) => entries.forEach(async (en) => {
    const b = en.target, r = b.room; b.on = en.isIntersecting;
    let v = b.querySelector('video');
    if (!b.on) { if (v) { v.removeAttribute('src'); v.load(); v.remove(); } return; }
    if (v || b.busy || still) return;
    b.busy = true;
    try {
      const url = await window.VS.roomMedia(r.slug);
      if (b.on) { v = document.createElement('video'); v.muted = v.loop = v.playsInline = v.autoplay = true; v.onplaying = () => { v.style.opacity = 1; }; v.src = url; b.querySelector('img').after(v); v.play().catch(() => {}); }
    } catch (e) { /* the still picture stays */ }
    b.busy = false;
  }), { threshold: 0.35 });

  mount.querySelectorAll('.dy-strip').forEach((strip) => {
    const rooms = strip.dataset.k === 'mixed' ? mixed : strip.dataset.k === 'moving' ? moving : stills;
    rooms.forEach((r, i) => {
      const b = document.createElement('button'), img = new Image(), s = document.createElement('span');
      b.type = 'button'; b.className = 'dy-card'; b.room = r; img.loading = 'lazy'; img.alt = ''; img.src = r.live ? full(r) : thumb(r); s.textContent = r.name; b.append(img, s);
      if (r.live) { img.onload = () => { const k = img.naturalWidth / img.naturalHeight; b.style.aspectRatio = k; b.style.flexBasis = 'min(' + Math.round((compact ? 190 : 360) * k) + 'px, 86vw)'; }; const t = document.createElement('i'); t.textContent = 'Moving'; b.append(t); seen.observe(b); }
      b.onclick = () => { list = rooms; view.showModal(); show(i); };
      strip.append(b);
    });
    // Slides along by itself; stops for good once the person touches it.
    let touched = still;
    ['pointerdown', 'wheel', 'focusin'].forEach((n) => strip.addEventListener(n, () => { touched = true; }, { passive: true }));
    setInterval(() => {
      const card = strip.firstElementChild, box = strip.getBoundingClientRect();
      if (touched || !card || view.open || document.hidden || box.bottom < 0 || box.top > innerHeight) return;
      const end = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 4;
      strip.scrollTo({ left: end ? 0 : strip.scrollLeft + card.offsetWidth + 10, behavior: 'smooth' });
    }, 3500);
  });
})();
