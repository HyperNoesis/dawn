/* Genesis scene recipe (spec sections 3, 6 and 14, work package W4).
   A recipe is the small, saveable description of "which room, framed how": it lets a recorded take's room be changed later.
   Pure functions, no DOM, no storage. Nothing here mutates its input except applyTake/changeRoom, which edit the project you pass.
   Layout of a "changeable room" project (layers draw bottom to top, see EdModel.displayLanes):
     main track    : one still image of the room            (clip.room = true, clip.sceneId)
     overlay track : the CLEAN camera take with cutout ON   (clip.person = true, clip.sceneId)
   The finished (already composited) take is never touched; the clean take is a second asset linked by meta.cleanId. */
(function (root) {
  'use strict';
  const SCHEMA = 1;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const str = (v, d) => (typeof v === 'string' && v ? v : d);
  const num = (v, d, lo, hi) => { v = Number(v); if (!isFinite(v)) return d; return Math.min(hi, Math.max(lo, v)); };

  /* make(): always returns a complete, valid recipe. Unknown input is dropped, never trusted. */
  function make(o) {
    o = o || {};
    const f = o.framing || {};
    return {
      schema: SCHEMA,
      environmentId: str(o.environmentId, ''),
      aspect: str(o.aspect, '9:16'),
      quality: ['auto', 'fast', 'best'].indexOf(o.quality) >= 0 ? o.quality : 'auto',
      framing: { x: num(f.x, 0, -1, 1), y: num(f.y, 0, -1, 1), scale: num(f.scale, 1, 0.25, 3), fit: f.fit === 'fill' ? 'fill' : 'fit' },
      realism: { tone: num(o.realism && o.realism.tone, 0.5, 0, 1), shadow: num(o.realism && o.realism.shadow, 0.5, 0, 1), wrap: num(o.realism && o.realism.wrap, 0.3, 0, 1), grain: num(o.realism && o.realism.grain, 0.2, 0, 1) }
    };
  }
  const isRecipe = (r) => !!r && typeof r === 'object' && r.schema === SCHEMA && typeof r.environmentId === 'string';
  const sceneIdOf = (r) => 'scene_' + String((r && r.environmentId) || 'none').replace(/[^A-Za-z0-9_-]/g, '_');
  const withEnvironment = (r, envId) => Object.assign(make(r), { environmentId: str(envId, '') });

  /* Meta stored on a take: the finished picture keeps `cleanId` and `scene`; the clean copy carries `cleanOf` (Library hides it). */
  function takeMeta(finishedMeta, recipe, cleanId) {
    const m = Object.assign({}, finishedMeta || {}, { scene: make(recipe) });
    if (cleanId) m.cleanId = cleanId;
    return m;
  }
  const cleanMeta = (takeId, recipe, extra) => Object.assign({}, extra || {}, { cleanOf: takeId, role: 'clean', scene: make(recipe) });
  const canChangeRoom = (meta) => !!(meta && meta.cleanId && isRecipe(meta.scene));

  /* Build the changeable-room layout in project p (an Editor project). `roomAsset` and `cleanAsset` must already be in p.assets.
     Returns { room, person } clips. Uses EdModel for the clip shape so the Editor draws them exactly like its own clips. */
  function applyTake(p, M, o) {
    const recipe = make(o.recipe), sid = sceneIdOf(recipe), dur = Math.max(0.1, Number(o.dur) || 3);
    p.scenes = p.scenes || {}; p.scenes[sid] = recipe;
    const room = M.baseClip({ type: 'image', assetId: o.roomAssetId, start: 0, dur, sceneId: sid, room: true, fit: 'fill' });
    const person = M.baseClip({ type: 'video', assetId: o.cleanAssetId, start: 0, dur, sceneId: sid, person: true, fit: recipe.framing.fit,
      cutout: { on: true }, tf: { x: recipe.framing.x, y: recipe.framing.y, s: recipe.framing.scale, r: 0, o: 1, fx: false, fy: false } });
    M.addClip(p, room);                         // main track = the room, the bottom layer
    M.addClip(p, person, { overlay: true });    // overlay track = the person, above the room
    return { room, person, sceneId: sid };
  }

  /* Swap the room. Returns the new scene id, or null when the project has no changeable room. The old scene entry is kept so Undo still validates. */
  function changeRoom(p, envId, roomAssetId) {
    let room = null, person = null;
    (p.tracks || []).forEach((t) => (t.clips || []).forEach((c) => { if (c.room) room = c; if (c.person) person = c; }));
    if (!room || !person) return null;
    const cur = (p.scenes && p.scenes[room.sceneId]) || make({});
    const next = withEnvironment(cur, envId), sid = sceneIdOf(next);
    p.scenes = p.scenes || {}; p.scenes[sid] = next;
    room.assetId = roomAssetId; room.sceneId = sid; person.sceneId = sid;
    return sid;
  }
  const currentEnvironment = (p) => { let id = null; (p.tracks || []).forEach((t) => (t.clips || []).forEach((c) => { if (c.room && p.scenes && p.scenes[c.sceneId]) id = p.scenes[c.sceneId].environmentId; })); return id; };

  const api = { SCHEMA, make, isRecipe, sceneIdOf, withEnvironment, takeMeta, cleanMeta, canChangeRoom, applyTake, changeRoom, currentEnvironment, clone };
  root.GenesisSceneRecipe = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
