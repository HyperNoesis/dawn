/* 2.18: F563 template slots, F569 logo and colour, F570 brand font, F571 intro and outro, F572 caption style. Kit is stored on this device. */
(function (g) {
  'use strict';
  const CAP = ['font', 'size', 'color', 'stroke', 'strokeW', 'bg', 'bgOp', 'glow', 'bold', 'italic', 'align', 'spacing'];
  const each = (p, fn) => p.tracks.forEach((t) => t.clips.forEach(fn));
  const pickStyle = (t) => CAP.reduce((o, k) => { if (t[k] !== undefined) o[k] = t[k]; return o; }, {});
  function applyText(p, patch, captionsOnly) { let n = 0; each(p, (c) => { if (c.type === 'text' && (!captionsOnly || c.cap)) { Object.assign(c.text, patch); n++; } }); return n; }
  /* put the new media into the old clip, keeping its edits, and drop the temporary clip */
  function replaceSource(p, oldId, newId) {
    let a = null, b = null; each(p, (c) => { if (c.id === oldId) a = c; if (c.id === newId) b = c; }); if (!a || !b) return false;
    a.assetId = b.assetId; a.in = 0; if (a.type !== b.type) a.type = b.type; if (b.type === 'video') a.dur = Math.min(a.dur, b.dur);
    p.tracks.forEach((t) => { t.clips = t.clips.filter((c) => c !== b); }); return true;
  }
  const api = { pickStyle, applyText, replaceSource }; g.EdBrand = api; if (typeof module !== 'undefined') module.exports = api;

  const U = g.EdUI; if (!U || !U.PANELS) return;
  const { h, S, M, edit, toast } = U;
  const B = () => g.EdBrands.brands(localStorage), kitKey = () => { const b = B(); return b.kitKey(b.active()); }, sk = (slot) => { const b = B(); return b.slotKey(b.active(), slot); };
  const kit = () => { try { return JSON.parse(localStorage.getItem(kitKey()) || '{}'); } catch (_) { return {}; } };
  const save = (o) => { try { localStorage.setItem(kitKey(), JSON.stringify(Object.assign(kit(), o))); return true; } catch (_) { toast('Could not save the brand kit'); return false; } };
  function db(mode, fn) {
    return new Promise((ok, no) => { const r = indexedDB.open('genesis-brand', 1); r.onupgradeneeded = () => r.result.createObjectStore('media'); r.onerror = () => no(r.error);
      r.onsuccess = () => { const tx = r.result.transaction('media', mode), q = fn(tx.objectStore('media')); tx.oncomplete = () => { r.result.close(); ok(q.result); }; tx.onerror = () => no(tx.error); }; });
  }
  const main = () => M.mainTrack(S.p).clips;
  async function add(item, overlay) {
    const ids = () => { const l = []; each(S.p, (c) => l.push(c.id)); return l; }, had = new Set(ids());
    await U.importBlobs([item], overlay ? { overlay: true } : undefined); return ids().find((i) => !had.has(i));
  }
  function choose(accept, fn) { const i = h('input', { type: 'file', accept, onchange: () => { if (i.files[0]) fn(i.files[0]); } }); i.click(); }
  async function place(slot) {
    try {
      const m = await db('readonly', (s) => s.get(sk(slot))); if (!m) { toast('Choose the ' + slot + ' first'); return; }
      const id = await add({ blob: m.blob, name: m.name }); if (!id) return;
      if (slot === 'intro') edit(() => { const t = M.mainTrack(S.p), c = t.clips.find((k) => k.id === id); if (!c) return; t.clips = [c].concat(t.clips.filter((k) => k !== c)); let at = 0; t.clips.forEach((k) => { k.start = at; at += k.dur; }); });
      toast(slot === 'intro' ? 'Intro added at the start' : 'Outro added at the end');
    } catch (_) { toast('Could not add the ' + slot); }
  }
  async function logo() {
    try {
      const m = await db('readonly', (s) => s.get(sk('logo'))); if (!m) { toast('Choose a logo first'); return; }
      const end = M.contentEnd(S.p), id = await add({ blob: m.blob, name: m.name }, true);
      edit(() => each(S.p, (c) => { if (c.id === id) { c.start = 0; c.dur = end || c.dur; c.tf.s = 0.2; c.tf.x = 0.36; c.tf.y = -0.4; } }));
    } catch (_) { toast('Could not add the logo'); }
  }
  const keep = (slot, accept) => choose(accept, async (f) => { try { await db('readwrite', (s) => s.put({ blob: f, name: f.name }, sk(slot))); toast('Saved your ' + slot); } catch (_) { toast('Could not save that file'); } });
  const selectedText = () => { const f = S.sel && M.findClip(S.p, S.sel); if (f && f.c.type === 'text') return f.c.text; toast('Select a text clip first'); return null; };
  const chip = (label, onclick) => h('button', { class: 'chip', onclick }, label);
  const row = (title, ...kids) => h('div', null, h('div', { class: 'sect' }, title), h('div', { class: 'chips' }, kids));
  /* F573: the brands on this device. Choosing one changes which logo, colour, font, caption style, intro and outro the rows below use. */
  function brandRow() {
    const b = B(), act = b.active();
    const chips = b.list().map((x) => h('button', { class: 'chip' + (x.id === act ? ' on' : ''), 'aria-pressed': x.id === act, 'data-brand': x.id, onclick: () => { b.setActive(x.id); U.renderSheet(); } }, x.name));
    const say = (r) => { if (r.error) { toast(r.error); return false; } return true; };
    chips.push(h('button', { class: 'chip', 'data-act': 'brand-new', onclick: async () => { const n = await U.askText('Name of the new brand', ''); if (n && say(b.add(n))) U.renderSheet(); } }, '+ New brand'));
    const more = [h('button', { class: 'chip', 'data-act': 'brand-rename', onclick: async () => { const n = await U.askText('Rename this brand', b.activeName()); if (n && say(b.rename(act, n))) U.renderSheet(); } }, 'Rename')];
    if (act !== g.EdBrands.MAIN) more.push(h('button', { class: 'chip', 'data-act': 'brand-delete', onclick: async () => {
      if (!(await U.confirmBox('Delete the brand “' + b.activeName() + '”?', 'Its logo, colour, font, caption style, intro and outro are removed from this device. Projects you already made are not changed.'))) return;
      const r = b.remove(act); if (!say(r)) return;
      try { localStorage.removeItem(r.kit); for (const k of r.slots) await db('readwrite', (s) => s.delete(k)); } catch (_) { /* best effort */ }
      U.renderSheet(); } }, 'Delete brand'));
    return h('div', null, h('div', { class: 'sect' }, 'Brand'), h('div', { class: 'chips', 'data-ctl': 'brands' }, chips), h('div', { class: 'chips' }, more));
  }
  U.PANELS.brand = {
    title: () => 'Brand and template', keep: true,
    build(body) {
      const k = kit(), studio = g.GenesisBrandKit ? g.GenesisBrandKit.colors()[0] : null;
      const col = h('input', { type: 'color', value: k.color || studio || '#d6ad70', 'aria-label': 'Brand colour', onchange: () => save({ color: col.value }) });
      body.append(brandRow(),
        row('Logo', chip('Choose logo', () => keep('logo', 'image/png,image/jpeg,image/webp')), chip('Add logo', logo)),
        row('Colour', col, chip('Apply to all text', () => { save({ color: col.value }); edit(() => applyText(S.p, { color: col.value })); })),
        row('Font', chip('Save from selected text', () => { const t = selectedText(); if (t && save({ font: t.font })) toast('Brand font saved'); }), chip('Apply to all text', () => { const f = kit().font; if (!f) { toast('Save a brand font first'); return; } if (g.EdText) g.EdText.load(g.EdText.bundledName(f)); edit(() => applyText(S.p, { font: f })); })),
        row('Caption style', chip('Save from selected text', () => { const t = selectedText(); if (t && save({ caption: pickStyle(t) })) toast('Caption style saved'); }), chip('Apply to captions', () => { const s = kit().caption; if (!s) { toast('Save a caption style first'); return; } let n = 0; edit(() => { n = applyText(S.p, s, true); }); toast(n ? n + ' captions styled' : 'No captions in this project yet'); })),
        row('Intro and outro', chip('Choose intro', () => keep('intro', 'video/*,image/*')), chip('Add intro', () => place('intro')), chip('Choose outro', () => keep('outro', 'video/*,image/*')), chip('Add outro', () => place('outro'))));
      const waiting = (S.p.tplSlots || []).length;
      body.append(row('Template slots' + (waiting ? ' · ' + waiting + ' to fill' : ''),
        ...main().map((c, i) => chip('Replace clip ' + (i + 1), () => choose('video/*,image/*', async (f) => { const id = await add({ blob: f, name: f.name }); if (id) edit(() => replaceSource(S.p, c.id, id)); U.renderSheet(); }))),
        waiting ? chip('Fill next slot', () => choose('video/*,image/*', async (f) => { await add({ blob: f, name: f.name }); U.renderSheet(); })) : ''));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
