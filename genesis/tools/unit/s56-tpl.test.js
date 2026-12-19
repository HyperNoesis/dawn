'use strict';
/* 3.21 templates: categories, search, built-ins, locked layers. Run by tools/unit/run-all.js. */
const assert = require('assert');
const M = require('../../js/ed/model.js'), V = require('../../js/ed/versions.js'), L = require('../../js/ed/s56-tpl-logic.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const b = L.builtins(M);
ok(b.length === 12, 'twelve extra built-ins');
ok(new Set(b.map((t) => t.id)).size === 12 && b.every((t) => t.id.startsWith('b-')), 'unique b- ids');
ok(b.every((t) => Array.isArray(t.slots) && Array.isArray(t.layers) && t.layers.every((l) => l.id === undefined)), 'shape matches V.BUILTIN');
const list = b.concat(V.BUILTIN).map(L.normalise);
ok(list.every((t) => L.CATS.includes(t.cat) && t.mine === false), 'every built-in has a category');
const c = L.counts(list); ok(c.All === 15 && c.Mine === 0, 'counts');
ok(L.CATS.every((k) => c[k] > 0), 'each category has a template');
ok(L.search(list, 'photo', 'All').some((t) => t.name === 'Photo slideshow'), 'search by kind');
ok(L.search(list, 'film trailer', 'All').length === 1, 'every word must match');
ok(L.search(list, '', 'Promo').every((t) => t.cat === 'Promo'), 'category filter');
ok(L.search(list, 'zzzz', 'All').length === 0, 'no match');
ok(L.guessCat({ ratio: '16:9', slots: [{ type: 'video' }], layers: [] }) === 'Cinematic', 'guess cinematic');
ok(L.tagsFor('My big Sale!', { ratio: '1:1', slots: [{ type: 'image' }] }).includes('sale'), 'tags from name');

/* locked layers */
const p = M.newProject('T', '9:16'), tc = M.templateClip(0, M.TEXT_TEMPLATES[0]); tc.start = 0; tc.dur = 2; M.addClip(p, tc);
const t = L.makeTemplate(V, p, 'Locked title', { cat: 'Promo', lock: true });
ok(t.layers.length === 1 && t.layers[0].tplLock === true && t.locks.layers === 1 && t.cat === 'Promo', 'saved with lock');
const q = V.fromTemplate(t, 'X'), extra = M.templateClip(0, M.TEXT_TEMPLATES[1 % M.TEXT_TEMPLATES.length]); extra.start = 3; extra.dur = 2; M.addClip(q, extra);
ok(L.applyLocks(q, M) === 1, 'one layer locked');
ok(q.tracks.some((tr) => tr.tplLocked && tr.locked && tr.clips.every((k) => k.tplLock)), 'locked track exists');
ok(q.tracks.every((tr) => tr.clips.every((k) => !!k.tplLock) || tr.clips.every((k) => !k.tplLock)), 'locked and free clips never share a track');
const u = L.makeTemplate(V, p, 'Free', { lock: false }), r = V.fromTemplate(u, 'Y');
ok(u.locks.layers === 0 && L.applyLocks(r, M) === 0 && !r.tracks.some((tr) => tr.tplLocked), 'no lock, no locked tracks');
console.log('s56-tpl: ' + n + ' checks passed');
