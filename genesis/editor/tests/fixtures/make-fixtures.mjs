/* Builds the 5 frozen migration fixtures using the real Editor model (js/ed/model.js).
 * Run once: node genesis/editor/tests/fixtures/make-fixtures.mjs   The JSON output is committed and never regenerated casually. */
import { createRequire } from 'module';
import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const M = require(path.join(here, '../../../js/ed/model.js'));
let n = 0; const det = () => 'x' + (++n);           // deterministic ids so the fixtures are stable
const fix = (p) => { n = 0; return p; };
const out = (name, p) => writeFileSync(path.join(here, name + '.json'), JSON.stringify(p, null, 1) + '\n');
const vid = (aid, dur, o) => M.baseClip(Object.assign({ id: det(), type: 'video', assetId: aid, dur, in: 0 }, o || {}));

/* 1. Simple vertical vlog: 3 clips, one split, a filter, one text */
{ fix(); const p = M.newProject('Vlog', '9:16'); p.id = 'fx1'; p.created = p.updated = 1700000000000;
  p.assets.a1 = { id: 'a1', kind: 'video', dur: 24.5, w: 1080, h: 1920, name: 'IMG_0001.mp4' };
  p.assets.a2 = { id: 'a2', kind: 'video', dur: 9.2, w: 1080, h: 1920, name: 'IMG_0002.mp4' };
  M.addClip(p, vid('a1', 8, { in: 2 })); M.addClip(p, vid('a2', 5)); M.addClip(p, vid('a1', 6.4, { in: 12.1, filter: { id: 'warm', k: 80 }, adj: { co: 10, sa: 20 } }));
  const first = M.mainTrack(p).clips[0]; M.splitAt(p, first.id, 3.5);
  M.addClip(p, Object.assign(M.textClip(1, 'Day one'), { id: det() }));
  out('01-simple-vlog', p); }

/* 2. Keyframes, easings, Ken Burns, flips, speed curve, reverse */
{ fix(); const p = M.newProject('Motion', '16:9'); p.id = 'fx2'; p.created = p.updated = 1700000100000; p.fps = 29.97;
  p.assets.a1 = { id: 'a1', kind: 'video', dur: 60, w: 1920, h: 1080, name: 'drone.mp4' };
  const c = vid('a1', 10, { in: 5, speed: 1.5 }); M.addClip(p, c);
  M.upsertKf(c, 's', 0, 1); M.upsertKf(c, 's', 3.333, 1.4); M.upsertKf(c, 's', 6.01, 1.1); M.upsertKf(c, 'x', 0, 0.05); M.upsertKf(c, 'x', 6, -0.05);
  M.setEase(c, 0, 'back'); M.setEase(c, 3.333, 'bz:0.2,0.9,0.4,1.2');
  c.tf.fx = true; c.tf.r = 12.5;
  const d = vid('a1', 6, { in: 30 }); M.setCurve(d, 'hero'); M.addClip(p, d);
  const r = vid('a1', 4, { in: 20, rev: true }); M.addClip(p, r);
  const k = vid('a1', 3, { in: 1 }); M.addClip(p, k); M.upsertKf(k, 'o', 0, 1); M.toggleKf(k, 0);  // leaves empty keyframe arrays behind
  out('02-keyframes-speed', p); }

/* 3. Multi-track: overlay, text templates, stickers, fx clip, audio with fades and duck, markers, hidden track */
{ fix(); const p = M.newProject('Promo', '1:1'); p.id = 'fx3'; p.created = p.updated = 1700000200000;
  p.assets.a1 = { id: 'a1', kind: 'video', dur: 30, w: 1080, h: 1080, name: 'main.mp4' };
  p.assets.a2 = { id: 'a2', kind: 'image', dur: 5, w: 800, h: 800, name: 'logo.png' };
  p.assets.a3 = { id: 'a3', kind: 'audio', dur: 90, name: 'music.mp3' };
  M.addClip(p, vid('a1', 12, { in: 3 })); M.addClip(p, vid('a1', 8, { in: 18, tr: { type: 'zoom', dur: 0.6 } }));
  M.addClip(p, M.baseClip({ id: det(), type: 'image', assetId: 'a2', dur: 4, start: 2 }), { overlay: true });
  M.addClip(p, Object.assign(M.templateClip(1, M.TEXT_TEMPLATES[1]), { id: det() }));
  M.addClip(p, Object.assign(M.stickerClip(6, '🔥'), { id: det() }));
  M.addClip(p, Object.assign(M.fxClip(8, 'glitch'), { id: det(), fxi: 40 }));
  M.addClip(p, M.baseClip({ id: det(), type: 'audio', assetId: 'a3', dur: 20, start: 0, vol: 0.6, fadeIn: 1, fadeOut: 2, denoise: 'light', eq: { lc: true, lo: 2, mid: 0, hi: -1 }, duck: 0.4 }));
  p.markers = [1.5, 4.25, 9.123];
  p.tracks[p.tracks.length - 1].hidden = false;
  out('03-multitrack-promo', p); }

/* 4. v3 project (buses, scenes, master) */
{ fix(); const P3 = require(path.join(here, '../../../js/model/project-v3.js'));
  const p = M.newProject('Studio take', '9:16'); p.id = 'fx4'; p.created = p.updated = 1700000300000;
  p.assets.s1 = { id: 's1', kind: 'video', dur: 41.7, w: 1080, h: 1920, name: 'studio.webm' };
  M.addClip(p, vid('s1', 41.7, { sceneId: 'sc1', cutout: { on: true }, ck: { on: false, color: '#1fd04a', tol: 0.35, soft: 0.2, spill: 0.5 } }));
  const v3 = P3.migrate(p); v3.scenes = { sc1: { id: 'sc1', name: 'Loft' } }; v3.master.targetLufs = -14; v3.tracks[0].hidden = true; v3.tracks[0].bus.gain = 0.8;
  out('04-v3-studio-take', v3); }

/* 5. Stress: many clips, crops, masks, blends, odd durations that are not tick-exact */
{ fix(); const p = M.newProject('Stress', '4:5'); p.id = 'fx5'; p.created = p.updated = 1700000400000; p.fps = 60;
  p.assets.a1 = { id: 'a1', kind: 'video', dur: 600.123456, w: 3840, h: 2160, name: 'long.mp4' };
  for (let i = 0; i < 40; i++) M.addClip(p, vid('a1', 1.1 + (i % 7) * 0.37, { in: i * 13.31, crop: i % 3 ? { l: 0.1, t: 0, r: 0.05, b: 0 } : undefined, mask: i % 4 ? undefined : { shape: 'circle', feather: 0.1, size: 1, inv: false }, blend: i % 5 ? 'source-over' : 'screen' }));
  for (let i = 0; i < 12; i++) M.addClip(p, Object.assign(M.textClip(i * 3.7 + 0.333, 'Line ' + i), { id: det() }));
  out('05-stress-many-clips', p); }
console.log('fixtures written');
