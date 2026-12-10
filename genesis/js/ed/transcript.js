/* Text-based cutting (W8). Words live with the asset in SOURCE seconds: project.assets[id].words = [{text,start,end}].
   Deleting words cuts the main-track clip (the timeline closes up) and rebuilds that clip's captions. Pure; unit-tested in Node. */
(function (root) {
  'use strict';
  const M = root.EdModel || require('./model.js'), C = root.EdCaptions || require('./captions.js');
  const range = (c) => { const a = M.srcAt(c, 0), b = M.srcAt(c, c.dur); return [Math.min(a, b), Math.max(a, b)]; };

  function save(p, clip, words) {
    const a = p.assets[clip.assetId]; if (!a) return;
    const [lo, hi] = range(clip), mid = (w) => (w.start + w.end) / 2;
    a.words = (a.words || []).filter((w) => mid(w) < lo || mid(w) > hi).concat(words).sort((x, y) => x.start - y.start);
  }
  /* The words heard on this clip, with their index in the asset's list. */
  function forClip(p, clip) {
    const a = p.assets[clip.assetId], [lo, hi] = range(clip);
    return ((a && a.words) || []).map((w, i) => ({ i, text: w.text, start: w.start, end: w.end })).filter((w) => { const m = (w.start + w.end) / 2; return m >= lo && m <= hi; });
  }
  /* Source ranges covering the picked words. Each takes half of the pause beside it (0.15 s at most); neighbours merge. */
  function ranges(words, picked) {
    const out = []; let open = false;
    words.forEach((w, k) => {
      if (!picked.has(w.i)) { open = false; return; }
      const pr = words[k - 1], nx = words[k + 1];
      const a = w.start - (pr ? Math.min(0.15, Math.max(0, w.start - pr.end) / 2) : 0.15);
      const b = w.end + (nx ? Math.min(0.15, Math.max(0, nx.start - w.end) / 2) : 0.15);
      if (open) out[out.length - 1].b = b; else out.push({ a, b });
      open = true;
    });
    return out;
  }
  const mainClip = (p, id) => { const f = M.findClip(p, id); return f && f.tr.kind === 'main' ? f : null; };
  const canCut = (p, id) => { const f = mainClip(p, id); return !!(f && !f.tr.locked && !f.c.rev && !(f.c.sc && f.c.sc.length > 1)); };

  /* Re-place the captions of the given clips from the stored words, keeping the look they had. */
  function recaption(p, ids, styleId) {
    p.tracks.forEach((t) => { t.clips = t.clips.filter((c) => !(c.cap && ids.includes(c.cap))); });
    ids.forEach((id) => { const f = M.findClip(p, id); if (f) C.place(f.c, C.group(forClip(p, f.c)), styleId).forEach((c) => M.addClip(p, c)); });
  }
  /* Returns the number of cuts made. The caller records undo around this. */
  function cut(p, clipId, picked, styleId) {
    if (!canCut(p, clipId)) return 0;
    const c = mainClip(p, clipId).c, words = forClip(p, c), had = p.tracks.some((t) => t.clips.some((x) => x.cap === clipId));
    const before = new Set(); p.tracks.forEach((t) => t.clips.forEach((x) => before.add(x.id)));
    const n = M.cutRanges(p, clipId, ranges(words, picked));
    if (!n || !had) return n;
    const pieces = []; p.tracks.forEach((t) => { if (t.kind === 'main') t.clips.forEach((x) => { if (x.id === clipId || !before.has(x.id)) pieces.push(x.id); }); });
    /* captions of the original id must go even if every piece of it was removed */
    p.tracks.forEach((t) => { t.clips = t.clips.filter((x) => x.cap !== clipId); });
    recaption(p, pieces, styleId);
    return n;
  }
  root.EdTranscript = { save, forClip, ranges, canCut, cut, recaption };
  if (typeof module !== 'undefined') module.exports = root.EdTranscript;
})(typeof window !== 'undefined' ? window : globalThis);
