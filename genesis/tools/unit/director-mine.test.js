/* Your style: what is kept comes back the same, and leaving it takes its look with it. */
const assert = require('assert');
const D = require('../../js/ed/s75-director-logic.js');
const M = require('../../js/ed/model.js');

const set = Object.assign(D.defaults(), { style: 'memory', ratio: '4:5', len: 60, pace: 0.75, warm: 15, mono: true, captions: false, title: 'Today only' });
const kept = JSON.parse(JSON.stringify(D.keepStyle(set, { font: 'Georgia, serif', color: '#ff0000', logo: 'data:image/png;base64,AAAA' })));
const back = D.useStyle(kept, D.defaults());
['style', 'ratio', 'len', 'pace', 'cuts', 'warm', 'light', 'mono', 'order', 'slow', 'tail', 'music', 'captions'].forEach((k) => assert.strictEqual(back[k], set[k], k));
assert.deepStrictEqual(back.brand, { font: 'Georgia, serif', color: '#ff0000' });
assert.ok(back.mine && back.title === '');                                  // words on screen are not part of a style

/* rubbish on the device is not a style */
assert.strictEqual(D.useStyle(null), null);
assert.strictEqual(D.useStyle({ v: 2 }), null);
const odd = D.useStyle({ v: 1, settings: { style: 'x', ratio: '3:1', len: 9000, warm: 'hot' } });
assert.deepStrictEqual([odd.style, odd.ratio, odd.len, odd.warm], ['film', '9:16', 180, 0]);
assert.strictEqual(D.keepStyle(set, { color: 'red', logo: 'http://x/y.png' }).logo, '');

const off = D.dropStyle(back, 'film');
assert.deepStrictEqual([off.style, off.ratio, off.len, off.warm, off.mono, !!off.mine, off.brand], ['film', '4:5', 60, 0, false, false, undefined]);
assert.strictEqual(D.dropStyle(Object.assign(D.defaults(), { warm: 15 }), 'pulse').warm, 15);      // nothing saved in use: only the feel changes

/* on the timeline: font and colour on the title, the logo over the whole video, gone again without the style */
const p = M.newProject('t', '9:16'), media = [{ assetId: 'a', kind: 'video', dur: 10, w: 640, h: 360, samples: [], cuts: [] }];
const made = D.validate(D.plan({ title: 'Hello', len: 6 }, media, []), media);
D.build(M, p, made, media, null, null, 'classic', { font: 'Georgia, serif', color: '#ff0000', logo: 'L' });
const clips = () => p.tracks.flatMap((t) => t.clips), title = () => clips().find((c) => c.type === 'text'), logo = () => clips().filter((c) => c.brandLogo);
assert.deepStrictEqual([title().text.font, title().text.color], ['Georgia, serif', '#ff0000']);
assert.strictEqual(logo().length, 1);
assert.ok(Math.abs(logo()[0].dur - M.mainTrack(p).clips.reduce((n, c) => n + c.dur, 0)) < 1e-6);
D.restyle(M, p, { title: 'Hello' }, [], null, null);
assert.strictEqual(logo().length, 0);
assert.strictEqual(title().text.font, M.FONTS[0][1]);
console.log('PASS director mine');
