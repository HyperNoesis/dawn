// Pure rules for importing, recording, replacing and inspecting media (Node-tested).
export const TICKS = 240000;
const EXT = {
  video: ['mp4', 'm4v', 'mov', 'webm', 'mkv', '3gp', 'hevc', 'avi'],
  audio: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'flac'],
  image: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'gif', 'avif'],
};
// Phones often hand over .mov files with no MIME type, so fall back to the extension.
export function kindOf(file) {
  const m = /^(video|audio|image)\//.exec(file.type || ''); if (m) return m[1];
  const ext = ((/\.([a-z0-9]+)$/i.exec(file.name || '') || [])[1] || '').toLowerCase();
  return Object.keys(EXT).find(k => EXT[k].includes(ext)) || null;
}
export function sortFiles(files) {
  const videos = [], skipped = [];
  for (const f of files) (kindOf(f) === 'video' ? videos : skipped).push(kindOf(f) === 'video' ? f : { name: f.name, kind: kindOf(f) });
  return { videos, skipped };
}
export function skipNote(skipped) {
  if (!skipped.length) return '';
  const names = skipped.slice(0, 2).map(s => s.name).join(', ') + (skipped.length > 2 ? ` and ${skipped.length - 2} more` : '');
  return `${names} ${skipped.length === 1 ? 'was' : 'were'} not added. Only video can be imported for now.`;
}

// ---- media bin
export const kindsPresent = assets => ['video', 'audio', 'image'].filter(k => Object.values(assets || {}).some(a => a.kind === k));
export function binRows(project, kind = 'all') {
  const uses = {};
  for (const t of project.sequences.main.tracks) for (const i of t.items) { const id = i.source && i.source.assetId; if (id) uses[id] = (uses[id] || 0) + 1; }
  return Object.entries(project.assets || {}).map(([id, a]) => ({ ...a, id, uses: uses[id] || 0 })).filter(a => kind === 'all' || a.kind === kind);
}
export const formatClock = ticks => { const s = Math.ceil(ticks / TICKS); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ---- camera recording
const MIMES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const pickMime = supported => MIMES.find(m => { try { return supported(m); } catch { return false; } }) || '';
export function recordingName(type, d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `Recording ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.${/mp4/.test(type) ? 'mp4' : 'webm'}`;
}
const BLOCKED = 'Camera access is blocked. Allow the camera and microphone for this site in your browser settings, then try again.';
export const cameraMessage = e => ({
  NotAllowedError: BLOCKED, SecurityError: BLOCKED,
  NotFoundError: 'No camera was found on this device.',
  NotReadableError: 'The camera is being used by another app. Close it and try again.',
  OverconstrainedError: 'This camera cannot record at the requested size.',
})[e && e.name] || 'The camera could not be started.';

// ---- phone footage: read the codec and HDR flags straight from the MP4/MOV header
const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const u16 = (b, o) => (b[o] << 8) | b[o + 1];
const cc = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
function boxes(b, start, end) {
  const out = []; let p = start;
  while (p + 8 <= end) {
    let size = u32(b, p), hdr = 8; const type = cc(b, p + 4);
    if (size === 1) { if (p + 16 > end) break; size = u32(b, p + 8) * 2 ** 32 + u32(b, p + 12); hdr = 16; } else if (size === 0) size = end - p;
    if (size < hdr) break;
    out.push({ type, start: p + hdr, end: Math.min(end, p + size) }); p += size;
  }
  return out;
}
const dig = (b, box, ...types) => types.reduce((cur, t) => cur && boxes(b, cur.start, cur.end).find(x => x.type === t), box);
async function topBox(read, size, type) {
  let p = 0;
  while (p + 8 <= size) {
    const h = await read(p, 16); let len = u32(h, 0), hdr = 8;
    if (len === 1) { len = u32(h, 8) * 2 ** 32 + u32(h, 12); hdr = 16; } else if (len === 0) len = size - p;
    if (len < hdr) return null;
    if (cc(h, 4) === type) return { start: p + hdr, end: Math.min(size, p + len) };
    p += len;
  }
  return null;
}
// read(offset, length) -> Uint8Array. Returns { codec, hdr, primaries, transfer } or null when unknown.
export async function sniffVideo(read, size, maxMoov = 32e6) {
  try {
    const moov = await topBox(read, size, 'moov');
    if (!moov || moov.end - moov.start > maxMoov) return null;
    const b = await read(moov.start, moov.end - moov.start);
    for (const trak of boxes(b, 0, b.length).filter(x => x.type === 'trak')) {
      const hdlr = dig(b, trak, 'mdia', 'hdlr');
      if (!hdlr || cc(b, hdlr.start + 8) !== 'vide') continue;
      const stsd = dig(b, trak, 'mdia', 'minf', 'stbl', 'stsd'); if (!stsd) continue;
      const at = stsd.start + 8, codec = cc(b, at + 4), kids = boxes(b, at + 78, Math.min(stsd.end, at + u32(b, at)));
      let primaries = null, transfer = null;
      for (const k of kids) if (k.type === 'colr' && /^nc(lx|lc)$/.test(cc(b, k.start))) { primaries = u16(b, k.start + 4); transfer = u16(b, k.start + 6); }
      let hdr = transfer === 16 ? 'pq' : transfer === 18 ? 'hlg' : null;
      if (!hdr && (/^dvh[1e]$/.test(codec) || kids.some(k => k.type === 'dvcC' || k.type === 'dvvC'))) hdr = 'dolby';
      return { codec, hdr, primaries, transfer };
    }
    return null;
  } catch { return null; }
}
export const isHevc = codec => ['hvc1', 'hev1', 'dvh1', 'dvhe'].includes(codec);
export function unplayableMessage(name, info) {
  if (info && isHevc(info.codec)) return `${name} uses HEVC (H.265), which this browser cannot play. Try Safari or Chrome on a device with HEVC support, or convert the video to H.264 first.`;
  if (info && info.codec === 'av01') return `${name} uses AV1, which this browser cannot play. Convert it to H.264 first.`;
  return `Cannot read ${name}. Try an MP4 (H.264) file.`;
}
export const hdrNote = (name, info) => info && info.hdr ? `${name} is HDR. This editor works in standard dynamic range, so its colours may look flatter than on your phone.` : '';

// ---- replace media, keeping the edit
// The new file gets a new asset id, so undo can bring the old one back.
const frameTicks = fps => Math.max(1, Math.round(TICKS * fps.den / fps.num));
function fitTo(item, newDur, ft) {
  const speed = (item.source.timeMap && item.source.timeMap.speed) || 1;
  const from = Math.min(item.source.in, Math.max(0, newDur - ft));
  return { in: from, duration: Math.min(item.duration, Math.max(ft, Math.floor((newDur - from) / speed))) };
}
const usersOf = (p, id) => p.sequences.main.tracks.flatMap(t => t.items.filter(i => i.source && i.source.assetId === id).map(item => ({ t, item })));
// How many clips would be shortened or moved to fit a source of newDur ticks.
export function replaceImpact(p, id, newDur) {
  const ft = frameTicks(p.fps);
  return usersOf(p, id).filter(({ item }) => { const f = fitTo(item, newDur, ft); return f.in !== item.source.in || f.duration !== item.duration; }).length;
}
export function replaceAsset(p, id, newId, next) {
  const old = p.assets[id];
  if (!old) throw new Error('That video is not in this project.');
  if (p.assets[newId]) throw new Error('That media id is already taken.');
  if (old.kind && next.kind && old.kind !== next.kind) throw new Error(`Choose a ${old.kind} file to replace ${old.name}.`);
  const ft = frameTicks(p.fps), touched = new Set();
  p.assets[newId] = { ...old, id: newId, name: next.name, duration: next.duration, w: next.w, h: next.h };
  delete p.assets[id];
  for (const { t, item } of usersOf(p, id)) {
    const f = fitTo(item, next.duration, ft);
    item.source.assetId = newId; item.source.in = f.in; item.duration = f.duration; touched.add(t);
  }
  for (const t of touched) if (t.kind === 'main') t.items.reduce((at, i) => { i.start = at; return at + i.duration; }, 0);
  return 'Replace media';
}
