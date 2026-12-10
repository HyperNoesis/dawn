/* W3: export-quality matte wiring (engine hook + openCutouts) with a stand-in MatteBake. */
const assert = require('assert'), path = require('path');
global.window = global; global.EdModel = require(path.join(__dirname, '..', 'js', 'ed', 'model.js'));
const E = require(path.join(__dirname, '..', 'js', 'ed', 'export.js'));
const opened = [], disposed = []; let calls = 0;
global.VS = { MatteBake: { qualityPlan: () => ({ export: 'large' }), deviceTier: () => 'mid',
  open: async (o) => { opened.push(o); return { matte: () => { calls++; return { width: 4, height: 4 }; }, dispose: () => disposed.push(o.width) }; } } };
const vid = { videoWidth: 640, videoHeight: 360 };
const mk = (id, type, on) => ({ id, type, assetId: 'a' + id, start: 0, cutout: on ? { on: true } : null });
const eng = { p: { tracks: [{ clips: [mk(1, 'video', true), mk(2, 'video', true), mk(3, 'video', false)] }] }, _src: () => vid };
(async () => {
  const st = []; const h = await E.openCutouts(eng, (t) => st.push(t));
  assert.equal(h.count, 2); assert.equal(opened.length, 2); assert.equal(h.tier, 'large'); assert.ok(st.length);
  assert.equal(opened[0].tier, 'large'); assert.equal(opened[0].width, 640);
  assert.ok(eng.exportMatte(eng.p.tracks[0].clips[0], vid)); assert.equal(calls, 1);
  assert.equal(eng.exportMatte(eng.p.tracks[0].clips[2], vid), null, 'clip without cutout has no matte');
  assert.equal(eng.exportMatte(eng.p.tracks[0].clips[0], null), null);
  h.close(); assert.equal(eng.exportMatte, null); assert.equal(disposed.length, 2);
  // no cutout clips: nothing opens
  const none = await E.openCutouts({ p: { tracks: [{ clips: [mk(3, 'video', false)] }] } }); assert.equal(none.count, 0); none.close();
  // engine failure is thrown, hook removed, opened models released
  disposed.length = 0; let n = 0; VS.MatteBake.open = async (o) => { if (++n === 2) throw new Error('no webgl'); return { matte() {}, dispose: () => disposed.push(1) }; };
  const e2 = { p: eng.p, _src: () => vid };
  await assert.rejects(() => E.openCutouts(e2), /no webgl/); assert.equal(e2.exportMatte, null); assert.equal(disposed.length, 1);
  delete global.VS; await assert.rejects(() => E.openCutouts(e2), /not loaded/);
  console.log('exportmatte OK');
})().catch((e) => { console.error(e); process.exit(1); });
