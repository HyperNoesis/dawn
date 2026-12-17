/* B05: leave and enter. An open project file (documented in docs/editor/OPEN_FORMAT.md), OpenTimelineIO (.otio) and Final Cut Pro XML (.fcpxml).
   They carry the cut: which media, where, in and out points, speed, lanes, text and its words. They do not carry looks, effects, keyframes, masks or cutouts
   (those stay in the open project file). Media is never inside the file; clips point at media by file name under "media/". Pure logic. */
(function (g) {
  'use strict';
  const M = g.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const FORMAT = 'genesis-open-project';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const safeName = (s) => String(s || 'media').replace(/[\\/:*?"<>|]+/g, '_');
  const base = (n) => String(n || '').replace(/\.[^.]+$/, '');
  const fpsOf = (p) => (p.fps > 0 ? p.fps : 30);
  const kindIsVideo = (k) => k === 'main' || k === 'overlay';
  const mediaOf = (p, c) => (c.assetId && p.assets[c.assetId]) || null;
  const mediaPath = (a) => 'media/' + safeName(a && a.name);
  const srcDur = (c) => c.dur * (c.speed > 0 ? c.speed : 1);

  /* ---------- open project file ---------- */
  function toOpen(p) {
    const q = clone(p), media = Object.keys(q.assets || {}).map((id) => { const a = q.assets[id]; return { id, name: a.name, kind: a.kind, duration: a.dur || null, width: a.w || null, height: a.h || null, path: mediaPath(a) }; });
    Object.keys(q.assets || {}).forEach((id) => { const a = q.assets[id]; Object.keys(a).forEach((k) => { if (!['id', 'kind', 'name', 'dur', 'w', 'h', 'fps', 'hasAudio', 'rot'].includes(k)) delete a[k]; }); });
    return { format: FORMAT, version: 1, generator: 'Genesis editor', exported: new Date().toISOString(), project: q, media };
  }
  function fromOpen(o) {
    if (!o || o.format !== FORMAT) throw new Error('This is not a Genesis open project file.');
    if (!(o.version >= 1 && o.version <= 1)) throw new Error('This file is from a newer version (' + o.version + ').');
    const p = clone(o.project); if (!p || !Array.isArray(p.tracks)) throw new Error('The file has no timeline.');
    p.id = M.uid('p'); p.created = p.updated = Date.now(); p.assets = p.assets || {}; p.offline = Object.keys(p.assets); return p;
  }

  /* ---------- OpenTimelineIO ---------- */
  const rt = (sec, fps) => ({ OTIO_SCHEMA: 'RationalTime.1', rate: fps, value: Math.round(sec * fps) });
  const tr = (s, d, fps) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: rt(s, fps), duration: rt(d, fps) });
  function laneItems(clips, mk, fps) {
    const out = []; let cur = 0; clips.slice().sort((a, b) => a.start - b.start).forEach((c) => {
      if (c.start > cur + 1 / fps / 2) { out.push({ OTIO_SCHEMA: 'Gap.1', name: '', source_range: tr(0, c.start - cur, fps), effects: [], markers: [], enabled: true, metadata: {} }); cur = c.start; }
      if (c.start < cur - 1 / fps / 2) return; /* overlapping clip on one lane: lanes are built not to overlap */
      out.push(mk(c)); cur = c.start + c.dur;
    }); return out;
  }
  function toOTIO(p) {
    const fps = fpsOf(p), kids = [];
    const mkClip = (c) => {
      const a = mediaOf(p, c), generated = !a, name = a ? a.name : c.type === 'text' && c.text ? String(c.text.str) : c.type;
      const ref = a ? { OTIO_SCHEMA: 'ExternalReference.1', name: a.name, target_url: mediaPath(a), available_range: a.dur ? tr(0, a.dur, fps) : null, metadata: {} }
        : { OTIO_SCHEMA: 'GeneratorReference.1', name: '', generator_kind: c.type, parameters: c.type === 'text' && c.text ? { text: String(c.text.str), size: c.text.size } : {}, available_range: null, metadata: {} };
      const eff = c.speed && c.speed !== 1 ? [{ OTIO_SCHEMA: 'LinearTimeWarp.1', name: '', effect_name: 'LinearTimeWarp', time_scalar: c.speed, metadata: {} }] : [];
      return { OTIO_SCHEMA: 'Clip.2', name, source_range: tr(generated ? 0 : c.in || 0, c.dur, fps) /* length on the timeline; the speed is the time warp */, media_references: { DEFAULT_MEDIA: ref }, active_media_reference_key: 'DEFAULT_MEDIA', effects: eff, markers: [], enabled: !c.muted || c.type !== 'audio', metadata: { genesis: { id: c.id, type: c.type, vol: c.vol, text: c.type === 'text' ? c.text : undefined } } };
    };
    const video = p.tracks.filter((t) => t.kind === 'main' || t.kind === 'overlay'), other = p.tracks.filter((t) => !kindIsVideo(t.kind) && t.kind !== 'audio'), audio = p.tracks.filter((t) => t.kind === 'audio');
    let v = 0, a = 0;
    video.forEach((t) => kids.push({ OTIO_SCHEMA: 'Track.1', name: 'V' + (++v), kind: 'Video', children: laneItems(t.clips, mkClip, fps), source_range: null, effects: [], markers: [], enabled: true, metadata: {} }));
    other.forEach((t) => kids.push({ OTIO_SCHEMA: 'Track.1', name: 'V' + (++v) + ' ' + t.kind, kind: 'Video', children: laneItems(t.clips, mkClip, fps), source_range: null, effects: [], markers: [], enabled: true, metadata: {} }));
    audio.forEach((t) => kids.push({ OTIO_SCHEMA: 'Track.1', name: 'A' + (++a), kind: 'Audio', children: laneItems(t.clips, mkClip, fps), source_range: null, effects: [], markers: [], enabled: true, metadata: {} }));
    const markers = (p.markers || []).map((m) => ({ OTIO_SCHEMA: 'Marker.2', name: m.label || m.name || '', color: 'RED', marked_range: tr(m.t != null ? m.t : m.at || 0, 0, fps), metadata: {} }));
    return JSON.stringify({ OTIO_SCHEMA: 'Timeline.1', name: p.name || 'Genesis project', global_start_time: null, tracks: { OTIO_SCHEMA: 'Stack.1', name: 'tracks', children: kids, source_range: null, effects: [], markers, enabled: true, metadata: {} }, metadata: { genesis: { ratio: p.ratio, fps } } }, null, 1);
  }
  const secs = (t) => (t && t.rate ? t.value / t.rate : 0);
  /* Reads an .otio file made by any tool. Media becomes offline assets named after the files. */
  function fromOTIO(text) {
    const o = typeof text === 'string' ? JSON.parse(text) : text; if (!o || !/^Timeline\./.test(o.OTIO_SCHEMA || '')) throw new Error('This is not an OpenTimelineIO timeline.');
    const gm = (o.metadata && o.metadata.genesis) || {}, p = M.newProject(o.name || 'Imported', gm.ratio || '16:9'); const firstRate = (function f(n) { if (n && typeof n === 'object') { if (n.OTIO_SCHEMA === 'RationalTime.1' && n.rate) return n.rate; for (const k in n) { const r = f(n[k]); if (r) return r; } } return 0; })(o.tracks), fps = gm.fps || firstRate || 30; p.fps = fps;
    const byName = {}; let vIdx = 0, report = { clips: 0, skipped: [] };
    const refOf = (c) => c.media_reference || (c.media_references && c.media_references[c.active_media_reference_key || 'DEFAULT_MEDIA']) || {};
    const asset = (c, kind) => { const ref = refOf(c), url = ref.target_url || ref.name || c.name || 'media', nm = decodeURIComponent(String(url).split('/').pop()), key = kind + ':' + nm; if (!byName[key]) { const id = M.uid('a'); byName[key] = id; p.assets[id] = { id, kind: kind === 'Audio' ? 'audio' : 'video', name: nm, dur: ref.available_range ? secs(ref.available_range.duration) : 0, w: 0, h: 0 }; } return byName[key]; };
    (o.tracks.children || []).forEach((t) => {
      if (!/^Track\./.test(t.OTIO_SCHEMA || '')) return; const isA = t.kind === 'Audio'; let cur = 0; let mainSeen = false;
      const lane = [];
      (t.children || []).forEach((it) => {
        const d = it.source_range ? secs(it.source_range.duration) : (refOf(it).available_range ? secs(refOf(it).available_range.duration) : 0);
        if (/^Gap\./.test(it.OTIO_SCHEMA)) { cur += d; return; }
        if (!/^Clip\./.test(it.OTIO_SCHEMA)) { report.skipped.push(it.OTIO_SCHEMA + (it.name ? ' ' + it.name : '')); return; }
        const sp = (it.effects || []).find((e) => e.effect_name === 'LinearTimeWarp' || /TimeWarp/.test(e.OTIO_SCHEMA || '')), speed = sp && sp.time_scalar > 0 ? sp.time_scalar : 1, gen = /^GeneratorReference/.test(refOf(it).OTIO_SCHEMA || '');
        const dur = d; let c; /* OTIO items take their timeline length; the time warp only says how fast the media plays */
        if (gen) { const k = refOf(it).generator_kind, txt = refOf(it).parameters && refOf(it).parameters.text; if (k === 'text' || txt != null) { c = M.textClip(cur, txt != null ? String(txt) : it.name); c.dur = Math.max(0.1, dur); } else { report.skipped.push((k || 'generator') + ' ' + (it.name || '')); cur += dur; return; } }
        else { c = M.baseClip({ type: isA ? 'audio' : 'video', assetId: asset(it, t.kind), dur: Math.max(0.05, dur), in: it.source_range ? secs(it.source_range.start_time) : 0 }); c.start = cur; c.speed = speed; }
        cur += dur; report.clips++; lane.push(c);
      });
      if (!lane.length) return;
      if (!isA && !mainSeen && vIdx === 0) { vIdx++; mainSeen = true; const m = M.mainTrack(p); lane.forEach((c) => m.clips.push(c)); }
      else lane.forEach((c) => { M.addClip(p, c, { overlay: !isA && c.type !== 'text' }); });
    });
    p.offline = Object.keys(p.assets); M.tidy(p); return { project: p, report };
  }

  /* ---------- Final Cut Pro XML (1.9) ---------- */
  const fr = (sec, fps) => { const n = Math.round(sec * fps); return n === 0 ? '0s' : n + '/' + fps + 's'; };
  function toFCPXML(p) {
    const fps = fpsOf(p), r = M.ratioOf(p.ratio), W = Math.round((r.w || 9) / Math.min(r.w, r.h) * 1080), H = Math.round((r.h || 16) / Math.min(r.w, r.h) * 1080), total = Math.max(M.duration(p), 1 / fps);
    const res = ['<format id="r1" name="FFVideoFormatCustom" frameDuration="1/' + fps + 's" width="' + W + '" height="' + H + '" colorSpace="1-1-1 (Rec. 709)"/>'], ids = {}; let n = 1;
    const assetRef = (a, id) => { if (ids[id]) return ids[id]; const rid = 'r' + (++n); ids[id] = rid; const aud = a.kind === 'audio'; res.push('<asset id="' + rid + '" name="' + esc(base(a.name)) + '" start="0s" duration="' + fr(a.dur || 1, fps) + '" hasVideo="' + (aud ? 0 : 1) + '" hasAudio="1"' + (aud ? '' : ' format="r1"') + '><media-rep kind="original-media" src="' + esc('file:///media/' + encodeURI(safeName(a.name))) + '"/></asset>'); return rid; };
    let titleRef = null; const titleRes = () => { if (!titleRef) { titleRef = 'r' + (++n); res.push('<effect id="' + titleRef + '" name="Basic Title" uid=".../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti"/>'); } return titleRef; };
    const main = M.mainTrack(p), spine = []; let cur = 0;
    main.clips.slice().sort((a, b) => a.start - b.start).forEach((c) => {
      if (c.start > cur + 1e-6) { spine.push({ el: 'gap', off: cur, dur: c.start - cur, start: 0, kids: [] }); cur = c.start; }
      spine.push({ el: 'clip', c, off: c.start, dur: c.dur, start: c.in || 0, kids: [] }); cur = c.start + c.dur;
    });
    if (!spine.length) spine.push({ el: 'gap', off: 0, dur: total, start: 0, kids: [] });
    else if (total > cur + 1e-6) spine.push({ el: 'gap', off: cur, dur: total - cur, start: 0, kids: [] });
    const lanes = [];
    p.tracks.filter((t) => t.kind !== 'main').forEach((t) => { const audio = t.kind === 'audio'; const idx = audio ? -(lanes.filter((l) => l.audio).length + 1) : lanes.filter((l) => !l.audio).length + 1; lanes.push({ t, audio, lane: idx }); });
    lanes.forEach(({ t, lane }) => t.clips.forEach((c) => {
      const host = spine.find((s) => c.start >= s.off - 1e-6 && c.start < s.off + s.dur - 1e-6) || spine[spine.length - 1], off = host.start + (c.start - host.off); host.kids.push({ c, lane, off });
    }));
    const body = (c, off, dur, start, lane, inner) => {
      const a = mediaOf(p, c), L = lane ? ' lane="' + lane + '"' : '';
      if (c.type === 'text' && c.text) return '<title ref="' + titleRes() + '"' + L + ' offset="' + fr(off, fps) + '" name="' + esc(String(c.text.str).slice(0, 40)) + '" duration="' + fr(dur, fps) + '"><text><text-style ref="ts' + esc(c.id) + '">' + esc(c.text.str) + '</text-style></text><text-style-def id="ts' + esc(c.id) + '"><text-style font="Helvetica" fontSize="' + Math.round((c.text.size || 48)) + '" fontColor="1 1 1 1"/></text-style-def></title>';
      if (!a) return '';
      const tm = c.speed && c.speed !== 1 ? '<timeMap><timept time="0s" value="' + fr(start, fps) + '" interp="linear"/><timept time="' + fr(dur, fps) + '" value="' + fr(start + srcDur(c), fps) + '" interp="linear"/></timeMap>' : '';
      return '<asset-clip ref="' + assetRef(a, c.assetId) + '"' + L + ' offset="' + fr(off, fps) + '" name="' + esc(base(a.name)) + '" start="' + fr(start, fps) + '" duration="' + fr(dur, fps) + '" tcFormat="NDF"' + ((tm || inner) ? '>' + tm + (inner || '') + '</asset-clip>' : '/>');
    };
    const xs = spine.map((s) => {
      const kids = s.kids.map((k) => body(k.c, k.off, k.c.dur, k.c.in || 0, k.lane)).join('');
      if (s.el === 'gap') return '<gap name="Gap" offset="' + fr(s.off, fps) + '" start="0s" duration="' + fr(s.dur, fps) + '">' + kids + '</gap>';
      return body(s.c, s.off, s.dur, s.start, 0, kids);
    }).join('\n    ');
    return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n<fcpxml version="1.9">\n  <resources>\n    ' + res.join('\n    ') + '\n  </resources>\n  <library>\n    <event name="Genesis">\n      <project name="' + esc(p.name || 'Genesis project') + '">\n        <sequence format="r1" duration="' + fr(total, fps) + '" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">\n          <spine>\n    ' + xs + '\n          </spine>\n        </sequence>\n      </project>\n    </event>\n  </library>\n</fcpxml>\n';
  }
  const api = { FORMAT, toOpen, fromOpen, toOTIO, fromOTIO, toFCPXML };
  g.Ed42X = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
