/* Studio+ panel: original music (F553), sounds from words (F554), product photo to ad (F559), extend the frame (F560),
   community effect packs (F470), second screen (F153), approval and history (F615, F618), post reminder (F606). All on this device. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdFrontierLogic; if (!U || !L || !U.PANELS) return;
  const S = U.S, h = U.h, toast = U.toast, PACKS = 'genesis.fxpacks';
  const sect = (t) => h('div', { class: 'sh' }, t);
  const btn = (label, fn, cls, act) => h('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', 'data-act': act || null, onclick: fn }, label);
  const field = (label, el) => h('label', { class: 'row' }, h('span', { class: 'mut small' }, label), el);
  const input = (attrs) => h('input', Object.assign({ class: 'inp', type: 'text' }, attrs));
  const canvas = (w, ht) => { const c = document.createElement('canvas'); c.width = w; c.height = ht; return c; };
  const blobOf = (c) => new Promise((r) => c.toBlob(r, 'image/png'));
  const add = async (blob, name, opt) => { await U.importBlobs([{ blob, name }], opt || { at: S.eng ? S.eng.t : 0 }); };
  const audio = (samples) => new Blob([root.EdSfx.wav(samples)], { type: 'audio/wav' });
  const save = (blob, name) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  let busy = false;
  const guard = async (b, fn) => { if (busy) return; busy = true; const t = b.textContent; b.textContent = 'Working\u2026'; try { await new Promise((r) => setTimeout(r, 30)); await fn(); } catch (e) { toast(e.message || 'That did not work'); } finally { busy = false; b.textContent = t; } };

  /* ---------- pictures ---------- */
  const cover = (x, img, w, ht, dx, dy) => { const k = Math.max(w / img.width, ht / img.height); x.drawImage(img, dx + (w - img.width * k) / 2, dy + (ht - img.height * k) / 2, img.width * k, img.height * k); };
  const contain = (x, img, dx, dy, w, ht) => { const k = Math.min(w / img.width, ht / img.height); x.drawImage(img, dx + (w - img.width * k) / 2, dy + (ht - img.height * k) / 2, img.width * k, img.height * k); };
  const photo = () => { const f = U.selClip(); const a = f && f.c.type === 'image' && S.eng.assets[f.c.assetId]; return a && a.img && a.img.naturalWidth ? a.img : null; };
  function softFill(x, img, w, ht) { const s = canvas(Math.round(w / 24), Math.round(ht / 24)); cover(s.getContext('2d'), img, s.width, s.height, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, w, ht); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 0, w, ht); }
  async function extend(ratio) {
    const img = photo(); if (!img) { toast('Select a photo clip first'); return; }
    const [rw, rh] = ratio.split(':').map(Number), big = Math.min(1920, Math.max(1080, img.width, img.height));
    const w = rw >= rh ? big : Math.round(big * rw / rh), ht = rw >= rh ? Math.round(big * rh / rw) : big, c = canvas(w, ht), x = c.getContext('2d');
    softFill(x, img, w, ht); contain(x, img, 0, 0, w, ht);
    await add(await blobOf(c), 'extended-' + rw + 'x' + rh + '.png'); toast('A ' + ratio + ' copy was added. The edges are a soft fill, not new scenery.');
  }
  function wrap(x, text, cx, y, max, lh, lines) {
    const words = String(text).split(/\s+/); let line = '', n = 0;
    for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > max && line) { x.fillText(line, cx, y + n * lh, max); line = w; if (++n >= lines) return n; } else line = t; }
    if (line) x.fillText(line, cx, y + n++ * lh, max); return n;
  }
  async function makeAd(o) {
    const img = photo(); if (!img) { toast('Select your product photo first'); return; }
    if (!o.title.trim()) { toast('Write the product name'); return; }
    const w = 1080, ht = o.tall ? 1920 : 1350, c = canvas(w, ht), x = c.getContext('2d');
    softFill(x, img, w, ht); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 0, w, ht);
    x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 60; x.shadowOffsetY = 30; contain(x, img, 80, ht * 0.2, w - 160, ht * 0.52); x.restore();
    x.textAlign = 'center'; x.textBaseline = 'top'; x.fillStyle = '#fff'; x.font = '800 86px system-ui, sans-serif'; wrap(x, o.title, w / 2, ht * 0.05, w - 120, 96, 2);
    if (o.price.trim()) { x.font = '900 110px system-ui, sans-serif'; x.fillStyle = '#ffd56a'; x.fillText(o.price.trim(), w / 2, ht * 0.75, w - 120); }
    const call = o.call.trim() || 'Order now'; x.font = '700 52px system-ui, sans-serif'; const bw = Math.min(w - 160, x.measureText(call).width + 130), by = ht * 0.86;
    x.fillStyle = '#fff'; x.beginPath(); if (x.roundRect) x.roundRect((w - bw) / 2, by, bw, 110, 55); else x.rect((w - bw) / 2, by, bw, 110); x.fill();
    x.fillStyle = '#111'; x.textBaseline = 'middle'; x.fillText(call, w / 2, by + 57, bw - 60);
    await add(await blobOf(c), 'advert.png'); toast('Your advert was added as a photo clip.');
  }

  /* ---------- effect packs ---------- */
  const stored = () => { try { return JSON.parse(localStorage.getItem(PACKS) || '[]'); } catch (_) { return []; } };
  async function importPack(file) {
    if (file.size > 200000) throw new Error('That pack is too large.');
    const list = L.checkPack(await file.text()), bad = list.filter((e) => !root.EdGLFx.add(e)).length;
    if (bad < list.length) { try { localStorage.setItem(PACKS, JSON.stringify(stored().filter((e) => !list.some((n) => n[0] === e[0])).concat(list).slice(-60))); } catch (_) { toast('The effects work now but could not be saved for next time'); } }
    toast(list.length - bad + ' effects added under Community' + (bad ? ', ' + bad + ' did not compile' : ''));
  }
  if (root.EdGLFx) stored().forEach((e) => { try { root.EdGLFx.add(L.checkPack({ effects: [{ id: e[0].slice(4), name: e[1], code: e[5] }] })[0]); } catch (_) { /* skip a damaged entry */ } });

  /* ---------- second screen ---------- */
  function secondScreen() {
    const w = root.open('', 'genesis-monitor', 'width=960,height=600'); if (!w) { toast('Allow pop-ups to open the second screen'); return; }
    w.document.title = 'Genesis preview'; w.document.body.style.cssText = 'margin:0;background:#000;height:100vh;display:flex;align-items:center;justify-content:center';
    w.document.body.innerHTML = ''; const c = w.document.createElement('canvas'); c.style.cssText = 'max-width:100%;max-height:100%'; c.title = 'Click for full screen'; c.onclick = () => c.requestFullscreen && c.requestFullscreen(); w.document.body.append(c);
    const x = c.getContext('2d'), tick = () => { if (w.closed) return; const s = document.getElementById('cv'); if (s && s.width) { if (c.width !== s.width || c.height !== s.height) { c.width = s.width; c.height = s.height; } x.drawImage(s, 0, 0); } w.requestAnimationFrame(tick); };
    tick();
  }

  /* ---------- history and approval ---------- */
  const me = () => { try { const u = root.VS && root.VS.auth && root.VS.auth.current && root.VS.auth.current(); return (u && (u.name || u.email)) || 'You'; } catch (_) { return 'You'; } };
  let lastShape = '';
  U.hooks.beforeSave.push(() => { if (!S.p) return; const s = JSON.stringify([S.p.id, S.p.tracks]); if (lastShape && s !== lastShape && JSON.parse(lastShape)[0] === S.p.id) L.record(S.p, Date.now(), me()); lastShape = s; });
  const STATUS = [['draft', 'Draft'], ['review', 'Needs review'], ['approved', 'Approved'], ['changes', 'Changes asked']];
  function setStatus(id, name) { U.edit(() => { S.p.approval = { status: id, by: me(), at: Date.now() }; L.record(S.p, Date.now(), me(), 'Marked ' + name); }); U.renderSheet(); }

  /* ---------- panel ---------- */
  const ui = { mood: 'upbeat', secs: 20, words: '', title: '', price: '', call: '', tall: false, when: '', note: '' };
  const keep = (k, attrs) => input(Object.assign({ value: ui[k], oninput: (e) => { ui[k] = e.target.value; } }, attrs));
  U.PANELS.studioplus = {
    title: 'Studio+',
    build(body) {
      body.append(sect('Make music'), h('p', { class: 'mut small' }, 'A new tune is composed on this device. It is yours to use, with no music licence to pay.'),
        h('div', { class: 'chips' }, Object.entries(L.MOODS).map(([id, m]) => h('button', { class: 'chip' + (ui.mood === id ? ' on' : ''), 'data-mood': id, onclick: () => { ui.mood = id; U.renderSheet(); } }, m.name))),
        field('Seconds', keep('secs', { type: 'number', min: 5, max: 90 })),
        btn('Compose', (e) => guard(e.currentTarget, () => add(audio(L.compose(ui.mood, ui.secs, Date.now())), L.MOODS[ui.mood].name + ' music.wav', { at: 0, audio: true })), 'key big', 'compose'));
      body.append(sect('Sound from words'), keep('words', { placeholder: 'deep boom with echo', 'aria-label': 'Describe a sound' }),
        btn('Make sound', (e) => guard(e.currentTarget, async () => {
          const p = L.plan(ui.words); if (!p) throw new Error('Try words like whoosh, pop, bell, boom, rise, laser, applause or heartbeat.');
          const i = root.EdSfx.EFFECTS.findIndex((x) => x.name.toLowerCase() === p.name), made = root.EdSfx.make(i);
          await add(audio(L.shape(made.samples, p)), ui.words.slice(0, 30) + '.wav', { at: S.eng ? S.eng.t : 0, audio: true });
        }), '', 'make-sound'));
      body.append(sect('Advert from a product photo'), h('p', { class: 'mut small' }, photo() ? 'Uses the selected photo.' : 'Select a photo clip on the timeline first.'),
        keep('title', { placeholder: 'Product name', 'aria-label': 'Product name' }), keep('price', { placeholder: 'Price', 'aria-label': 'Price' }), keep('call', { placeholder: 'Order now', 'aria-label': 'Button words' }),
        h('div', { class: 'chips' }, [['Feed 4:5', false], ['Story 9:16', true]].map(([n, t]) => h('button', { class: 'chip' + (ui.tall === t ? ' on' : ''), onclick: () => { ui.tall = t; U.renderSheet(); } }, n))),
        btn('Make advert', (e) => guard(e.currentTarget, () => makeAd(ui)), 'key', 'make-ad'));
      body.append(sect('Extend a photo to a new shape'), h('div', { class: 'chips' }, ['9:16', '16:9', '1:1', '4:5'].map((r) => h('button', { class: 'chip', 'data-extend': r, onclick: (e) => guard(e.currentTarget, () => extend(r)) }, r))));
      const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-pack': '1', onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { try { await importPack(f); } catch (err) { toast(err.message); } } } });
      body.append(sect('Effects and screen'), h('div', { class: 'chips' }, btn('Import effect pack', () => file.click()), btn('Open second screen', secondScreen, '', 'monitor')), file);
      const a = S.p.approval;
      body.append(sect('Approval'), h('div', { class: 'chips' }, STATUS.map(([id, n]) => h('button', { class: 'chip' + ((a ? a.status : 'draft') === id ? ' on' : ''), 'data-status': id, onclick: () => setStatus(id, n) }, n))),
        a ? h('p', { class: 'mut small' }, 'Set by ' + a.by + ', ' + new Date(a.at).toLocaleString()) : '');
      body.append(sect('Activity'), h('div', { 'data-history': '1' }, (S.p.log || []).slice(-15).reverse().map((r) => h('p', { class: 'mut small' }, new Date(r.at).toLocaleString() + ' \u00b7 ' + r.who + ' \u00b7 ' + r.what + ' \u00b7 ' + r.clips + ' clips, ' + r.len + 's')), (S.p.log || []).length ? '' : h('p', { class: 'mut small' }, 'Nothing yet.')));
      body.append(sect('Post reminder'), h('p', { class: 'mut small' }, 'Adds a reminder to your calendar. Genesis does not post for you.'),
        keep('when', { type: 'datetime-local', 'aria-label': 'When to post' }), keep('note', { placeholder: 'Caption to use', 'aria-label': 'Caption' }),
        btn('Add to calendar', () => { const t = Date.parse(ui.when); if (!t || t < Date.now()) { toast('Choose a time in the future'); return; } save(new Blob([L.ics(S.p.name, ui.note, t)], { type: 'text/calendar' }), 'post-reminder.ics'); }, '', 'remind'));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
