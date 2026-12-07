/* Genesis Home v1.11 — "Stage door".
   The room is the home screen: a full-bleed room with the sample presenter in it, swipe to change room,
   one champagne button to record there. Everything below is built from real saved data only.
   Honest by design: the presenter is a labelled sample, the camera never starts here, and nothing is
   invented (counts come from your saved takes on this device). */
(function () {
  'use strict';
  var VS = window.VS || {};
  var $ = function (id) { return document.getElementById(id); };
  var reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var LS_ROOM = 'genesis.home.room.v1', LS_HINT = 'genesis.home.hint.v1';
  var urls = [];

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function ic(n, s) { try { return VS.icon ? VS.icon(n, s || 18) : ''; } catch (e) { return ''; } }
  function chev(dir) { return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7') + '"/></svg>'; }

  function fmtDur(s) { if (!s || !isFinite(s)) return ''; var m = Math.floor(s / 60), r = Math.round(s % 60); if (r === 60) { m++; r = 0; } return m + ':' + (r < 10 ? '0' : '') + r; }
  function ago(ms) {
    if (!isFinite(ms)) return '';
    var d = Date.now() - ms, m = Math.floor(d / 60000), h = Math.floor(d / 3600000), days = Math.floor(d / 86400000);
    if (d < 0 || m < 1) return 'just now';
    if (m < 60) return m + ' min ago';
    if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    if (days === 1) return 'yesterday';
    if (days < 7) return days + ' days ago';
    try { return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; }
  }
  function urlOf(provider, id) {
    var s = ''; try { s = provider.getPreviewStyle(id) || ''; } catch (e) {}
    var m = s.match(/url\(\s*(['"]?)(.+?)\1\s*\)/);
    return m ? m[2] : '';
  }
  // Small 640px thumbnails exist for the ten premium rooms: use them in the rail so phones load ~20 KB, not ~150 KB.
  function railThumb(id, full) {
    var m = /^scene-premium-([a-z]+)$/.exec(id);
    return m ? 'assets/landing/room-' + m[1] + '.webp' : full;
  }
  function reveal(root) {
    var els = (root || document).querySelectorAll('.hm-rv:not(.in)');
    if (!('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }
  function countUp(el, to) {
    if (reduced || to < 2) { el.textContent = String(to); return; }
    var t0 = performance.now(), dur = 700;
    (function step(t) { var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = String(Math.round(to * e)); if (p < 1) requestAnimationFrame(step); })(t0);
  }

  async function main() {
    var user = await VS.renderNav('home');
    if (!user) return;
    var stage = $('hmStage');

    // ---- greeting ----
    var first = (user.name || '').split(' ')[0];
    var hr = new Date().getHours();
    var hello = hr < 5 ? 'Late night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    $('greeting').textContent = hello + (first && first !== 'Guest' ? ', ' + first : '');

    // ---- data (all local) ----
    var provider = new VS.StaticEnvironmentProvider();
    var recsP = VS.storage.listRecordings().then(function (r) { return { ok: true, recs: r || [] }; }, function () { return { ok: false, recs: [] }; });
    try { await provider.hydrateFromStorage(); } catch (e) {}
    var rr = await recsP;
    var recs = rr.recs.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });

    var all = provider.list().filter(function (e) { return e.type !== 'gradient'; });
    var byId = {}; all.forEach(function (e) { byId[e.id] = e; });
    var premium = all.filter(function (e) { return /premium/.test(e.id); });
    var rest = all.filter(function (e) { return !/premium/.test(e.id) && e.type !== 'image'; });
    var custom = all.filter(function (e) { return e.type === 'image'; });
    var lastEnvId = recs.length && recs[0].meta ? recs[0].meta.environment : '';
    var saved = lsGet(LS_ROOM);
    var startId = (saved && byId[saved]) ? saved : (lastEnvId && byId[lastEnvId] ? lastEnvId : '');
    var rooms = [];
    function pushRoom(e) { if (e && !rooms.some(function (r) { return r.id === e.id; })) rooms.push(e); }
    pushRoom(byId[startId]); premium.concat(rest, custom).forEach(pushRoom);
    if (!rooms.length) { $('hmLine').textContent = 'Rooms could not be loaded. You can still record from Studio.'; stage.classList.add('ready'); return; }
    rooms.forEach(function (r) { r.url = urlOf(provider, r.id); });

    // ---- stage ----
    var bgs = [$('hmBgA'), $('hmBgB')], front = 0, idx = 0, swapTimer = 0, token = 0;
    var cta = $('ctaStudio'), nameEl = $('hmRoomName'), catEl = $('hmRoomCat'), countEl = $('hmCount'), live = $('hmLive'), chip = $('hmChip');
    var lastRoomId = lastEnvId && byId[lastEnvId] ? lastEnvId : '';

    function paint(room, instant) {
      var my = ++token, url = room.url;
      var next = bgs[1 - front], cur = bgs[front];
      function show() {
        if (my !== token) return;
        next.style.backgroundImage = url ? 'url("' + url.replace(/"/g, '%22') + '")' : '';
        if (instant || reduced) { next.style.transition = 'none'; }
        next.classList.add('on'); cur.classList.remove('on'); front = 1 - front;
        if (instant || reduced) { void next.offsetWidth; next.style.transition = ''; }
        stage.classList.add('ready');
      }
      if (!url) return show();
      var im = new Image(); var done = false;
      function go() { if (!done) { done = true; show(); } }
      im.onload = go; im.onerror = go; im.src = url;
      if (im.decode) im.decode().then(go, go);
      setTimeout(go, 900);
    }
    function preload(i) { var r = rooms[(i + rooms.length) % rooms.length]; if (r && r.url) { var im = new Image(); im.src = r.url; } }
    function select(i, opts) {
      opts = opts || {};
      idx = (i + rooms.length) % rooms.length;
      var r = rooms[idx];
      nameEl.textContent = r.name;
      catEl.textContent = r.type === 'image' ? 'Your image' : (r.category || 'Included');
      countEl.textContent = (idx + 1) + ' / ' + rooms.length;
      cta.querySelector('.hm-ctat').textContent = 'Record in ' + r.name;
      cta.href = 'studio.html?env=' + encodeURIComponent(r.id) + '&action=start';
      cta.setAttribute('aria-label', 'Record in ' + r.name + ' in Studio');
      stage.setAttribute('aria-label', 'Room: ' + r.name);
      chip.classList.toggle('hm-chip--last', r.id === lastRoomId);
      $('hmChipText').textContent = r.id === lastRoomId ? 'Your last room' : 'Preview · sample presenter · camera off';
      live.textContent = r.name + ', room ' + (idx + 1) + ' of ' + rooms.length;
      if (!opts.initial) { stage.classList.remove('swap'); void stage.offsetWidth; stage.classList.add('swap'); clearTimeout(swapTimer); swapTimer = setTimeout(function () { stage.classList.remove('swap'); }, 600); }
      paint(r, !!opts.initial);
      preload(idx + 1); preload(idx - 1);
      document.querySelectorAll('.hm-card').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.id === r.id)); });
      if (opts.save) lsSet(LS_ROOM, r.id);
      if (opts.buzz && navigator.vibrate) { try { navigator.vibrate(6); } catch (e) {} }
    }
    function go(dir) { select(idx + dir, { save: true, buzz: true }); hideHint(); }

    var hint = $('hmHint');
    function hideHint() { if (hint && hint.classList.contains('show')) { hint.classList.remove('show'); lsSet(LS_HINT, '3'); } }

    // swipe (touch / pen / mouse drag), vertical scroll stays native via touch-action: pan-y
    var sx = 0, sy = 0, st = 0, dragging = false, locked = false;
    stage.addEventListener('pointerdown', function (e) {
      if (e.target.closest('a,button')) return;
      sx = e.clientX; sy = e.clientY; st = performance.now(); dragging = true; locked = false;
    });
    stage.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'mouse' && !dragging) { parallax(e); return; }
      if (!dragging) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (!locked && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) { locked = true; try { stage.setPointerCapture(e.pointerId); } catch (er) {} }
      if (locked && !reduced) { var el = bgs[front]; el.style.transform = 'translate3d(' + (dx * 0.08).toFixed(1) + 'px,0,0) scale(1.04)'; }
    });
    function endDrag(e, cancelled) {
      if (!dragging) return; dragging = false;
      bgs.forEach(function (b) { b.style.transform = ''; });
      if (cancelled || !locked) return;
      var dx = e.clientX - sx, v = Math.abs(dx) / Math.max(1, performance.now() - st);
      if (Math.abs(dx) > 48 || v > 0.45) go(dx < 0 ? 1 : -1);
    }
    stage.addEventListener('pointerup', function (e) { endDrag(e, false); });
    stage.addEventListener('pointercancel', function (e) { endDrag(e, true); });
    stage.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } });
    stage.querySelectorAll('.hm-arrow').forEach(function (b) { b.innerHTML = chev(+b.dataset.dir); b.addEventListener('click', function () { go(+b.dataset.dir); }); });

    // desktop pointer parallax (mouse only)
    var raf = 0, pres = stage.querySelector('.hm-pres');
    function parallax(e) {
      if (reduced || raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0; var r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        bgs[front].style.transform = 'translate3d(' + (-x * 14).toFixed(1) + 'px,' + (-y * 8).toFixed(1) + 'px,0) scale(1.04)';
      });
    }
    stage.addEventListener('pointerleave', function () { if (!dragging) bgs[front].style.transform = ''; });

    $('hmBrowse').addEventListener('click', function () { var t = $('hmRooms'); if (t) t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); });

    select(0, { initial: true });
    if (+(lsGet(LS_HINT) || 0) < 3 && rooms.length > 1) { lsSet(LS_HINT, String(+(lsGet(LS_HINT) || 0) + 1)); setTimeout(function () { hint.classList.add('show'); setTimeout(hideHint, 4200); }, 1400); }

    // ---- state-aware line ----
    var line = $('hmLine'), body = $('hmBody');
    var rooms_tried = {}; recs.forEach(function (r) { if (r.meta && r.meta.environment) rooms_tried[r.meta.environment] = 1; });
    var triedN = Object.keys(rooms_tried).length;
    if (!rr.ok) line.textContent = 'Your saved takes could not be read just now. Nothing has been changed.';
    else if (!recs.length) line.textContent = 'Swipe to pick a room, then press record. About a minute, saved on this device.';
    else if (recs.length === 1) line.textContent = '1 take saved on this device. Same room again, or swipe to try another.';
    else line.textContent = recs.length + ' takes saved on this device, across ' + triedN + (triedN === 1 ? ' room.' : ' rooms.');

    // ---- body sections ----
    var html = '';
    if (rr.ok && !recs.length) {
      html += '<section class="hm-sec hm-rv" aria-labelledby="hmH1"><header><h2 id="hmH1">Your first take<small>Three steps, about a minute. Nothing leaves this device.</small></h2></header>' +
        '<ol class="hm-steps"><li class="now"><b>Choose a room</b><small>Swipe the stage above, or browse the rooms below.</small></li>' +
        '<li><b>Find your frame</b><small>Studio starts your camera, then you check light and mic.</small></li>' +
        '<li><b>Press record</b><small>One tap. Your take is saved to Projects.</small></li></ol></section>';
    } else if (!rr.ok) {
      html += '<section class="hm-sec"><div class="hm-err" role="alert"><h3>Genesis could not load your recordings</h3><p>Nothing has been changed. Open Projects to try again.</p><a class="g-btn g-btn--secondary" href="projects.html">Open Projects</a></div></section>';
    } else {
      html += '<section class="hm-sec hm-rv" aria-labelledby="hmH1"><header><h2 id="hmH1">Pick up where you left off</h2><a class="hm-more" href="projects.html">All takes &rarr;</a></header>' +
        '<div class="hm-resume" id="hmResume"></div><div class="hm-strip" id="hmStrip" aria-label="Recent takes"></div></section>';
    }
    html += '<section class="hm-sec hm-rv" aria-labelledby="hmH2"><header><h2 id="hmH2">Make something</h2></header><div class="hm-tiles">' +
      '<a class="hm-tile main" href="studio.html" id="tileStudio"><span class="ic">' + ic('record', 20) + '</span><span><b>Record</b><small>Studio, camera and rooms</small></span></a>' +
      '<a class="hm-tile" href="editor.html"><span class="ic">' + ic('layers', 20) + '</span><span><b>Edit</b><small>Trim and polish a take</small></span></a>' +
      '<a class="hm-tile" href="audio.html"><span class="ic">' + ic('audio', 20) + '</span><span><b>Audio</b><small>Clean up how you sound</small></span></a>' +
      '<a class="hm-tile" href="projects.html"><span class="ic">' + ic('projects', 20) + '</span><span><b>Takes</b><small>' + (recs.length ? recs.length + ' saved on this device' : 'Nothing saved yet') + '</small></span></a></div></section>';
    if (recs.length) {
      var wk = recs.filter(function (r) { return Date.now() - (r.createdAt || 0) < 7 * 864e5; }).length;
      html += '<section class="hm-sec hm-rv" aria-labelledby="hmH3"><header><h2 id="hmH3">Your progress<small>Counted from the takes saved on this device.</small></h2></header><div class="hm-stats">' +
        '<div class="hm-stat"><b data-n="' + recs.length + '">0</b><small>Takes saved</small></div>' +
        '<div class="hm-stat"><b data-n="' + triedN + '">0</b><small>' + (triedN === 1 ? 'Room tried' : 'Rooms tried') + '</small></div>' +
        '<div class="hm-stat"><b data-n="' + wk + '">0</b><small>In the last 7 days</small></div></div></section>';
    }
    var cats = ['All']; all.forEach(function (e) { var c = e.type === 'image' ? 'Your images' : (e.category || 'Included'); if (cats.indexOf(c) < 0) cats.push(c); });
    html += '<section class="hm-sec hm-rv" id="hmRooms" aria-labelledby="hmH4"><header><h2 id="hmH4">Rooms<small>Tap one to put it on the stage.</small></h2><a class="hm-more" href="environments.html">Full library &rarr;</a></header>' +
      '<div class="hm-cats" role="group" aria-label="Filter rooms">' + cats.map(function (c, i) { return '<button type="button" class="hm-cat" data-c="' + c.replace(/"/g, '') + '" aria-pressed="' + (i === 0) + '"></button>'; }).join('') + '</div>' +
      '<div class="hm-rail" id="hmRail"></div></section>';
    body.innerHTML = html;
    body.querySelectorAll('.hm-cat').forEach(function (b) { b.textContent = b.dataset.c; });

    // continue card + strip
    if (rr.ok && recs.length) {
      var seen = 0;
      var poster = function (rec, big) {
        var a = document.createElement('a'); a.className = 'hm-poster'; a.href = 'projects.html#rec-' + rec.id;
        var title = (rec.meta && (rec.meta.title || (byId[rec.meta.environment] || {}).name)) || 'Recording';
        a.setAttribute('aria-label', 'Play ' + title);
        var th = rec.meta && typeof rec.meta.thumb === 'string' && rec.meta.thumb.indexOf('data:image') === 0 ? rec.meta.thumb : '';
        var dur = document.createElement('span'); dur.className = 'hm-dur'; dur.hidden = true;
        if (th) { var im = document.createElement('img'); im.src = th; im.alt = ''; im.decoding = 'async'; a.appendChild(im); }
        else if (rec.blob && seen < 4) {
          seen++; var u = URL.createObjectURL(rec.blob); urls.push(u);
          var v = document.createElement('video'); v.muted = true; v.preload = 'metadata'; v.playsInline = true; v.src = u;
          v.addEventListener('loadeddata', function () { v.play().then(function () { setTimeout(function () { v.pause(); try { v.currentTime = 0; } catch (e) {} }, 140); }).catch(function () {}); }, { once: true });
          v.addEventListener('loadedmetadata', function () { var t = fmtDur(v.duration); if (t) { dur.textContent = t; dur.hidden = false; } });
          v.addEventListener('error', function () { v.remove(); });
          a.appendChild(v);
        } else { var ph = document.createElement('span'); ph.className = 'hm-ph'; ph.innerHTML = ic('video', 28); a.appendChild(ph); }
        var pl = document.createElement('span'); pl.className = 'hm-play'; pl.innerHTML = ic('play', big ? 22 : 16);
        a.append(pl, dur); return a;
      };
      var top = recs[0], topMeta = top.meta || {}, topName = (byId[topMeta.environment] || {}).name || '';
      var res = $('hmResume'), rb = document.createElement('div'); rb.className = 'hm-rbody';
      rb.innerHTML = '<h3></h3><p></p><div class="hm-rbtns"><a class="g-btn g-btn--primary" href="projects.html#rec-' + top.id + '">Watch it back</a><a class="g-btn g-btn--secondary" href="editor.html">Open editor</a></div>';
      rb.querySelector('h3').textContent = topMeta.title || topName || 'Your latest take';
      rb.querySelector('p').textContent = [ago(top.createdAt), topName].filter(Boolean).join(' · ');
      res.append(poster(top, true), rb);
      var strip = $('hmStrip'); var rest2 = recs.slice(1, 7);
      if (!rest2.length) strip.remove();
      rest2.forEach(function (rec) {
        var m = rec.meta || {}, nm = (byId[m.environment] || {}).name || '';
        var w = document.createElement('div'); w.className = 'hm-mini';
        var b = document.createElement('b'); b.textContent = m.title || nm || 'Recording';
        var s = document.createElement('small'); s.textContent = ago(rec.createdAt);
        w.append(poster(rec, false), b, s); strip.appendChild(w);
      });
      window.addEventListener('beforeunload', function () { urls.forEach(function (u) { URL.revokeObjectURL(u); }); });
    }

    // rooms rail
    var rail = $('hmRail');
    function fillRail(cat) {
      rail.innerHTML = '';
      rooms.filter(function (r) { var c = r.type === 'image' ? 'Your images' : (r.category || 'Included'); return cat === 'All' || c === cat; }).forEach(function (r) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'hm-card'; b.dataset.id = r.id;
        b.setAttribute('aria-pressed', String(rooms[idx].id === r.id));
        var im = document.createElement('img'); im.loading = 'lazy'; im.decoding = 'async'; im.alt = ''; im.src = railThumb(r.id, r.url);
        var sp = document.createElement('span'), nb = document.createElement('b'), sm = document.createElement('small');
        nb.textContent = r.name; sm.textContent = r.type === 'image' ? 'Your image' : (r.category || 'Included'); sp.append(nb, sm);
        var tag = document.createElement('i'); tag.className = 'tag'; tag.style.fontStyle = 'normal'; tag.textContent = 'On stage';
        b.append(im, sp, tag);
        b.addEventListener('click', function () {
          var i = rooms.findIndex(function (x) { return x.id === r.id; });
          select(i, { save: true, buzz: true });
          stage.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
        });
        rail.appendChild(b);
      });
    }
    fillRail('All');
    body.querySelectorAll('.hm-cat').forEach(function (b) {
      b.addEventListener('click', function () {
        body.querySelectorAll('.hm-cat').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        fillRail(b.dataset.c); rail.scrollLeft = 0;
      });
    });

    body.querySelectorAll('.hm-stat b[data-n]').forEach(function (el) { var n = +el.dataset.n; var o = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { o.disconnect(); countUp(el, n); } }); el.textContent = '0'; o.observe(el); });
    reveal(body);
  }

  main().catch(function (e) { try { console.error('Genesis home failed', e); var l = $('hmLine'); if (l) l.textContent = 'Home could not finish loading. Studio and Projects still work from the menu.'; var s = $('hmStage'); if (s) s.classList.add('ready'); } catch (x) {} });
})();
