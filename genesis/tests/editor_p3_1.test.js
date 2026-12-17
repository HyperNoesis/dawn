/* Step 3.1: project tags (F011) and caption-only project from SRT/VTT (F030). */
const assert = require('assert');
global.window = undefined;
const M = require('../js/ed/model.js'); globalThis.EdModel = M;
const H = require('../js/ed/s21-home.js');
// tags: cleaned, lowercase, de-duplicated, capped
assert.deepStrictEqual(H.parseTags(' #Vlog, vlog ;  Travel Day\nBTS,, '), ['vlog', 'travel day', 'bts']);
assert.strictEqual(H.parseTags('x'.repeat(40))[0].length, 24);
assert.strictEqual(H.parseTags(Array.from({ length: 30 }, (_, i) => 't' + i).join(',')).length, 12);
const a = { id: 'a', name: 'Alpha', updated: 1 }, b = { id: 'b', name: 'Beta', folder: 'Trips', tags: ['vlog'] };
H.addTags(a, 'Vlog, intro'); assert.deepStrictEqual(a.tags, ['vlog', 'intro']);
H.addTags(a, 'vlog, new'); assert.deepStrictEqual(a.tags, ['vlog', 'intro', 'new']);
H.setTags(a, ''); assert.ok(!('tags' in a), 'empty tags remove the field');
H.setTags(a, ['intro']);
const list = [a, b];
assert.deepStrictEqual(H.allTags(list), ['intro', 'vlog']);
assert.deepStrictEqual(H.filter(list, '', null, 'vlog').map((p) => p.id), ['b']);
assert.deepStrictEqual(H.filter(list, '', 'Trips', 'intro').map((p) => p.id), [], 'folder and tag apply together');
assert.deepStrictEqual(H.filter(list, 'vlog', 'Nope', '').map((p) => p.id), ['b'], 'search looks into tags and ignores filters');
assert.deepStrictEqual(H.filter(list, '', null).map((p) => p.id), ['a', 'b'], 'old 3-argument call still works');
// SRT-only project
const srt = '1\n00:00:01,000 --> 00:00:03,500\nHello there\n\n2\n00:00:04,000 --> 00:00:06,000\n<i>Second</i> line\n';
const p = H.fromSRT(srt, 'My subs', '9:16');
assert.ok(p && p.name === 'My subs' && p.ratio === '9:16' && p.captionsOnly && p.tags.includes('subtitles'));
const texts = []; p.tracks.forEach((t) => t.clips.forEach((c) => texts.push(c)));
assert.strictEqual(texts.length, 2);
assert.ok(texts.every((c) => c.type === 'text' && c.cap === 'srt'));
assert.ok(Math.abs(M.duration(p) - 6) < 0.05, 'duration ends with the last caption: ' + M.duration(p));
assert.strictEqual(M.toSRT(p).split('\n\n').length, 2, 'round trips back to SRT');
// VTT dots and BOM
const vtt = '\ufeff00:00:00.500 --> 00:00:02.000\nVTT cue\n';
const q = H.fromSRT(vtt, '', null); assert.ok(q && q.name === 'Subtitles' && q.ratio === '16:9');
assert.strictEqual(H.fromSRT('not a subtitle file', 'x'), null);
console.log('editor_p3_1 ok');
