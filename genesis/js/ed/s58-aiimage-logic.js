/* Step 3.22 (F552): AI Image, pure logic. FLUX.2 [klein] 4B does three jobs with one call, so the tool has one screen, not three:
   words only = create, one reference picture = edit, two to four = combine. No DOM here: tests load this file directly. */
(function (root) {
  'use strict';
  const MAX_REFS = 4, REF_SIDE = 500, MIN_SIDE = 256, MAX_SIDE = 1920;
  const snap = (v) => Math.min(MAX_SIDE, Math.max(MIN_SIDE, Math.round(v / 16) * 16));

  /* Standard keeps every picture to 4 tiles (about 105 neurons), so the free daily allowance stretches to roughly 85 pictures. Large costs more of it. */
  const RATIOS = [
    { id: '16:9', name: 'Wide 16:9', use: 'YouTube, backdrops', std: [1024, 576], big: [1536, 864] },
    { id: '9:16', name: 'Tall 9:16', use: 'Shorts, Reels, TikTok', std: [576, 1024], big: [864, 1536] },
    { id: '1:1', name: 'Square', use: 'Posts, covers', std: [1024, 1024], big: [1536, 1536] },
    { id: '4:5', name: 'Portrait 4:5', use: 'Feed posts', std: [816, 1024], big: [1216, 1520] }
  ];
  const ratioOf = (id) => RATIOS.find((r) => r.id === id) || RATIOS[0];
  const sizeFor = (id, big) => { const r = ratioOf(id), d = big ? r.big : r.std; return { w: d[0], h: d[1] }; };
  /* An edit keeps the shape of the picture it started from. */
  function sizeLike(w, h, big) {
    if (!(w > 0 && h > 0)) return sizeFor('16:9', big);
    const long = big ? 1536 : 1024, k = long / Math.max(w, h);
    return { w: snap(w * k), h: snap(h * k) };
  }
  const tiles = (w, h) => Math.ceil(w / 512) * Math.ceil(h / 512);
  const neuronsFor = (w, h, refs) => Math.ceil(tiles(w, h) * 26.05 + (refs || 0) * 5.4);   /* Cloudflare's published per-tile prices; the server uses the same sum */
  const costWord = (w, h) => { const t = tiles(w, h); return t <= 4 ? 'Standard' : 'Uses more of today\'s allowance'; };

  const STYLES = [
    { id: 'none', name: 'As described', add: '' },
    { id: 'photo', name: 'Photo', add: 'realistic photograph, natural light, sharp detail' },
    { id: 'cine', name: 'Cinematic', add: 'cinematic still, soft film grain, dramatic lighting, shallow depth of field' },
    { id: 'studio', name: 'Studio backdrop', add: 'empty professional studio backdrop, no people, soft light, clean and uncluttered, space in the middle' },
    { id: 'illus', name: 'Illustration', add: 'clean digital illustration, bold shapes, rich colour' },
    { id: 'render', name: '3D render', add: 'polished 3D render, soft studio lighting, smooth materials' },
    { id: 'minimal', name: 'Minimal', add: 'minimal composition, flat colours, lots of empty space' }
  ];
  const styleOf = (id) => STYLES.find((s) => s.id === id) || STYLES[0];

  /* Quick starting points. With no reference pictures they describe a thing to make; with some they describe a change. */
  const IDEAS_CREATE = [
    ['Calm podcast studio, warm wood and soft light', 'studio'], ['Neon city street at night, rain on the ground', 'cine'],
    ['Bright classroom with a clean whiteboard wall', 'studio'], ['Mountain lake at sunrise, mist over the water', 'photo'],
    ['Soft gold and cream gradient with light dust', 'minimal'], ['Cosy living room with a green sofa and plants', 'studio']
  ];
  const IDEAS_EDIT = [
    ['Change the background to a bright modern office', 'Keep the person the same'], ['Make it look like a film still', ''],
    ['Make it golden hour, warm light', ''], ['Remove the clutter in the background', ''],
    ['Turn it into a clean illustration', ''], ['Put the subject of image 1 into the scene of image 0', '']
  ];

  /* The words sent to the model. Style words go after what the person wrote; a person's own words always come first. */
  function buildPrompt(text, styleId, refCount) {
    const t = String(text || '').replace(/\s+/g, ' ').trim(), st = styleOf(styleId).add;
    if (!t) return '';
    const parts = [t]; if (st && !refCount) parts.push(st); else if (st && refCount) parts.push('style: ' + st);
    return parts.join('. ').slice(0, 1000);
  }
  const promptOk = (text) => String(text || '').trim().length >= 3;

  /* Reference pictures are shrunk on the device first (the model takes at most about 512 px a side). Returns the size to draw at. */
  function fitRef(w, h, max) {
    max = max || REF_SIDE; if (!(w > 0 && h > 0)) return { w: max, h: max };
    const k = Math.min(1, max / Math.max(w, h)); return { w: Math.max(16, Math.round(w * k)), h: Math.max(16, Math.round(h * k)) };
  }
  const canAddRef = (n) => n < MAX_REFS;
  const mode = (n) => (n <= 0 ? 'create' : n === 1 ? 'edit' : 'combine');
  const modeName = (n) => ({ create: 'Create', edit: 'Edit a picture', combine: 'Combine pictures' }[mode(n)]);
  function refHint(n) {
    if (n <= 0) return 'Describe what you want. Add a picture below to change or restyle it instead.';
    if (n === 1) return 'Say what to change in image 0. Everything you do not mention tries to stay the same.';
    return 'Point at pictures by number: "the person from image 1 in the room from image 0".';
  }

  const REASONS = { off: 'AI pictures are not switched on for this app yet.', budget: 'Today\'s free AI picture allowance for this app is used up. It comes back tomorrow.', down: 'The AI service is not answering right now.', offline: 'You are offline. AI pictures need a connection.', none: 'AI is not set up in this build.', missing: 'AI is not part of this build.' };
  const reasonText = (r) => REASONS[r] || 'AI pictures are not available right now.';
  const fileName = (text, seed) => { const w = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28); return 'Rejuvini AI ' + (w || 'picture') + (seed != null ? ' ' + seed : '') + '.png'; };
  const when = (n) => (n == null ? '' : n === 1 ? '1 picture left today' : n + ' pictures left today');

  root.EdAIImageLogic = { MAX_REFS, REF_SIDE, RATIOS, STYLES, IDEAS_CREATE, IDEAS_EDIT, ratioOf, sizeFor, sizeLike, tiles, neuronsFor, costWord, styleOf, buildPrompt, promptOk, fitRef, canAddRef, mode, modeName, refHint, reasonText, fileName, when, snap };
  if (typeof module !== 'undefined') module.exports = root.EdAIImageLogic;
})(typeof window !== 'undefined' ? window : globalThis);
