// MP4 export through the existing editor's exporter, so there is one proven render path for now.
import { toLegacy } from '../core/index.js';
const SCRIPTS = ['audio/loudness', 'audio/chain', 'audio/duck', 'ed/model', '../vendor/mp4-muxer/mp4-muxer', 'ed/export', 'ed/anim', 'ed/engine'];
let loading = null;
const load = () => loading ||= SCRIPTS.reduce((p, name) => p.then(() => new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = new URL(`../../js/${name}.js`, import.meta.url); s.onload = res; s.onerror = () => { loading = null; rej(new Error('Export tools did not load. Check your connection.')); };
  document.head.append(s);
})), Promise.resolve());

export async function exportProject(project, urls, onProgress) {
  await load();
  const eng = new window.EdEngine(document.createElement('canvas'));
  // Fill in the defaults the old renderer expects on every project and clip.
  const on = structuredClone(project);                                 // disabled clips (F125) are not rendered
  on.sequences.main.tracks.forEach(tr => { tr.items = tr.items.filter(i => !i.disabled); });
  const legacy = toLegacy(on);
  legacy.bg ||= { type: 'color', color: '#000000' };
  legacy.tracks.forEach(tr => { tr.clips = tr.clips.map(c => ({ adj: {}, kf: {}, filter: { id: 'none', k: 100 }, tr: null, fit: 'fit', blend: 'normal', ...c })); });
  for (const [id, a] of Object.entries(legacy.assets)) eng.addAsset(id, { url: urls[id], kind: a.kind, dur: a.dur, w: a.w, h: a.h });
  eng.setProject(legacy);
  const fps = Math.round(project.fps.num / project.fps.den);
  const blob = await window.EdExport.exportMp4(eng, { long: 1280, fps, persist: false, onProgress });
  if (!blob) throw new Error('Export was cancelled.');
  return blob;
}
