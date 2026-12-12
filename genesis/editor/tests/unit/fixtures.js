/* Five migration fixtures built with the real editor model (js/ed/model.js), so shapes match what the app saves.
 * Replace/extend with real exported projects when available: drop *.json into tests/fixtures/ and they are picked up too. */
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const M = require('../../../js/ed/model.js');
const clone = (o) => JSON.parse(JSON.stringify(o));
const asset = (id, o) => ({ id, kind: 'video', name: id + '.mp4', dur: 12.5, w: 1080, h: 1920, fps: 30, audio: true, ...o });

export function buildFixtures() {
  const f = [];
  { // 1. minimal: one video clip, 9:16
    const p = M.newProject('Minimal', '9:16'); p.id = 'fx1'; p.assets.a1 = asset('a1');
    p.tracks[0].clips.push(M.baseClip({ id: 'c1', assetId: 'a1', start: 0, dur: 5, in: 1.25 })); f.push(p);
  }
  { // 2. keyframes, speed, fades, mirrored, 16:9
    const p = M.newProject('Motion', '16:9'); p.id = 'fx2'; p.assets.a1 = asset('a1', { w: 1920, h: 1080 });
    p.tracks[0].clips.push(M.baseClip({ id: 'c1', assetId: 'a1', start: 0, dur: 4.2, in: 0, speed: 2, fadeIn: 0.5, fadeOut: 0.25,
      tf: { x: 0.1, y: -0.05, s: 1.2, r: 15, o: 0.9, fx: true, fy: false }, kf: M.KF_PRESETS ? clone(M.KF_PRESETS.zoomIn) : { s: [[0, 1], [1, 1.3]] },
      filter: { id: 'cine', k: 80 }, adj: { br: 10 } }));
    p.tracks[0].clips.push(M.baseClip({ id: 'c2', assetId: 'a1', start: 4.2, dur: 3, in: 2, tr: { id: 'fade', d: 0.4 }, blend: 'screen' })); f.push(p);
  }
  { // 3. text + sticker + fx on lanes, 1:1
    const p = M.newProject('Overlays', '1:1'); p.id = 'fx3'; p.assets.a1 = asset('a1', { w: 1080, h: 1080 });
    p.tracks[0].clips.push(M.baseClip({ id: 'c1', assetId: 'a1', start: 0, dur: 6 }));
    p.tracks.push({ id: 't_text', kind: 'text', clips: [M.textClip(0.5, 'Hello'), M.stickerClip(2, '🔥')] });
    p.tracks[1].clips[0].id = 'c_text'; p.tracks[1].clips[1].id = 'c_stk';
    p.tracks.push({ id: 't_fx', kind: 'fx', clips: [M.fxClip(1, 'glitch')] }); p.tracks[2].clips[0].id = 'c_fx'; f.push(p);
  }
  { // 4. v3 with audio bus, master, scenes, markers, audio track
    const p = M.newProject('Audio v3', '9:16'); p.id = 'fx4'; p.v = 3; p.assets.a1 = asset('a1'); p.assets.m1 = asset('m1', { kind: 'audio', w: 0, h: 0, fps: 0, name: 'music.mp3', dur: 60 });
    p.tracks[0].clips.push(M.baseClip({ id: 'c1', assetId: 'a1', start: 0, dur: 8 }));
    p.tracks[0].bus = { gain: 1, pan: 0, chain: [] };
    p.tracks.push({ id: 't_aud', kind: 'audio', bus: { gain: 0.8, pan: -0.2, chain: [{ id: 'eq' }] }, clips: [M.baseClip({ id: 'c_m', type: 'audio', assetId: 'm1', start: 0, dur: 8, vol: 0.6, fadeOut: 2 })] });
    p.master = { targetLufs: -14, limiter: { enabled: true, ceilingDb: -1 } }; p.scenes = { s1: { name: 'Intro' } }; p.markers = [{ t: 2, label: 'beat' }, 4]; f.push(p);
  }
  { // 5. 29.97 fps, 4:5, many clips (hundreds of ticks of rounding stress)
    const p = M.newProject('NTSC', '4:5'); p.id = 'fx5'; p.fps = 29.97; p.assets.a1 = asset('a1', { fps: 29.97, dur: 90 });
    for (let i = 0; i < 40; i++) p.tracks[0].clips.push(M.baseClip({ id: 'c' + i, assetId: 'a1', start: i * (1001 / 300), dur: 1001 / 300, in: i * 1.5 })); f.push(p);
  }
  const dir = fileURLToPath(new URL('../fixtures/', import.meta.url));
  if (existsSync(dir)) for (const n of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) f.push(JSON.parse(readFileSync(dir + n, 'utf8')));
  return f;
}
