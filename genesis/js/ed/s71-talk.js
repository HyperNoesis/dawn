/* F556 talking photo and F555 presenter (basic): the jaw of a photo moves with the loudness of a voice clip. Mouth shapes come from the lipsync-2d model (Apache-2.0, 6.5 MB, fetched on first
   use); if it cannot load, loudness alone is used. F567: submit a template for review and browse approved ones. A submission is untrusted: it is decoded by EdS61 before use. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdTalkLogic; if (!U || !L || !U.PANELS) return;
  const S = U.S, h = U.h, toast = U.toast, M = U.M, FPS = 25, MAX = 60;
  const note = (t) => h('p', { class: 'mut small' }, t);
  const btn = (t, fn, act, cls) => h('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', 'data-act': act, onclick: fn }, t);
  let busy = false;

  /* draw the photo with the mouth open by o (0..1). m = mouth {x0,x1,y,chin} in canvas pixels. */
  function frame(x, src, m, o, r) {
    x.drawImage(src, 0, 0); if (!o) return;
    const mw = m.x1 - m.x0, cx = (m.x0 + m.x1) / 2, half = mw * 0.85, open = o * mw * 0.28, end = m.chin + (m.chin - m.y) * 0.45;
    for (let px = Math.floor(cx - half); px < cx + half; px += 2) {
      const d = open * Math.pow(Math.cos(((px + 1 - cx) / half) * Math.PI / 2), 2); if (d < 0.5) continue;
      x.drawImage(src, px, m.y, 2, end - m.y, px, m.y + d, 2, end - m.y - d);
      x.drawImage(src, px, m.y - 1, 2, 1, px, m.y, 2, d + 0.5);
    }
    /* a soft, rounded opening instead of a hard-edged gap */
    x.save(); x.translate(cx, m.y + open * 0.5); x.scale(mw * 0.4 * (1 - 0.4 * (r || 0)), Math.max(0.5, open * 0.55));
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(45,12,14,.95)'); g.addColorStop(0.7, 'rgba(55,18,20,.85)'); g.addColorStop(1, 'rgba(70,28,28,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore();
  }

  async function findMouth(clip, w, ht) {
    const tr = await root.EdRetouch.findFaces(clip), f = tr.faces[0] && tr.faces[0][0];
    if (!f) throw new Error('No face found. Use a clear, front-facing photo.');
    const g = root.EdRetouchLogic.regions(f, w, ht), xs = g.mouth.map((p) => p[0]), ys = g.mouth.map((p) => p[1]);
    return { x0: Math.min(...xs) * w, x1: Math.max(...xs) * w, y: Math.round((Math.min(...ys) + Math.max(...ys)) / 2 * ht), chin: g.bbox.y1 * ht };
  }

  async function voice(clip) {
    const a = S.eng.assets[clip.assetId], ac = new (root.AudioContext || root.webkitAudioContext)();
    try { return await ac.decodeAudioData(await (await fetch(a.url)).arrayBuffer()); }
    catch (_) { throw new Error('Could not read the sound in that clip.'); } finally { ac.close(); }
  }

  const MODEL = 'https://huggingface.co/Lumonopolis/lipsync-2d/resolve/main/onnx/lipsync_student_offline_fp16.onnx';
  let engine = null;
  async function lipEngine() {
    if (engine) return engine;
    if (!root.ort) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/ort/ort.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const base = new URL('vendor/ort/', location.href).href, lib = await import(new URL('vendor/lipsync-2d/runtime.js', location.href).href);
    const e = new lib.LipSyncEngine({ wasmPaths: { mjs: base + 'ort-wasm-simd-threaded.js', wasm: base + 'ort-wasm-simd-threaded.wasm' }, numThreads: 1, preferWebGpu: false });
    await e.loadModel(MODEL); return (engine = e);
  }

  async function encode(src, m, track) {
    if (!root.VideoEncoder || !root.Mp4Muxer) throw new Error('This browser cannot make video. Try the latest Chrome.');
    const w = src.width, ht = src.height; let pick = null;
    for (const [codec, kind] of [['avc1.42001f', 'avc'], ['avc1.640028', 'avc'], ['vp09.00.31.08', 'vp9']]) {
      const cfg = { codec, width: w, height: ht, bitrate: 4e6, framerate: FPS };
      if ((await root.VideoEncoder.isConfigSupported(cfg).catch(() => ({}))).supported) { pick = { cfg, kind }; break; }
    }
    if (!pick) throw new Error('This phone cannot encode the video.');
    const mux = new root.Mp4Muxer.Muxer({ target: new root.Mp4Muxer.ArrayBufferTarget(), video: { codec: pick.kind, width: w, height: ht }, fastStart: 'in-memory' });
    let fail = null; const enc = new root.VideoEncoder({ output: (c, meta) => mux.addVideoChunk(c, meta), error: (e) => { fail = e; } }); enc.configure(pick.cfg);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = ht; const x = cv.getContext('2d');
    for (let i = 0; i < track.length && !fail; i++) {
      frame(x, src, m, track[i].o, track[i].r); const vf = new root.VideoFrame(cv, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      enc.encode(vf, { keyFrame: i % (FPS * 2) === 0 }); vf.close();
      while (enc.encodeQueueSize > 8 && !fail) await new Promise((r) => setTimeout(r, 4));
    }
    if (!fail) await enc.flush(); if (enc.state !== 'closed') enc.close(); if (fail) throw fail; mux.finalize();
    return new Blob([mux.target.buffer], { type: 'video/mp4' });
  }

  async function make(photo, sound) {
    const img = S.eng.assets[photo.assetId] && S.eng.assets[photo.assetId].img; if (!img || !img.naturalWidth) throw new Error('The photo is not ready yet.');
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight)), src = document.createElement('canvas');
    src.width = Math.round(img.naturalWidth * k / 2) * 2; src.height = Math.round(img.naturalHeight * k / 2) * 2; src.getContext('2d').drawImage(img, 0, 0, src.width, src.height);
    const m = await findMouth(photo, src.width, src.height), buf = await voice(sound), dur = Math.min(MAX, sound.dur);
    const sp = sound.speed || 1, from = sound.in || 0, track = L.mouthTrack(buf.getChannelData(0), buf.sampleRate, FPS, from, dur * sp);
    const loud = sp === 1 ? track : Array.from({ length: Math.round(dur * FPS) }, (_, i) => track[Math.min(track.length - 1, Math.floor(i * sp))]);
    let mouths = null;
    try { const out = await (await lipEngine()).analyzeAudio(buf); if (out.frames.length) mouths = L.visemeTrack(out.frames, loud, FPS, from, sp); }
    catch (e) { console.warn('lip-sync model unavailable', e); }
    const shaped = !!mouths; if (!mouths) mouths = loud.map((o) => ({ o, r: 0 }));
    await U.importBlobs([{ blob: await encode(src, m, mouths), name: 'Talking photo.mp4' }], { at: sound.start });
    return shaped;
  }

  U.PANELS.talk = {
    title: 'Talking photo', keep: true,
    build(body) {
      const sel = U.selClip(), photo = sel && sel.c.type === 'image' ? sel.c : null;
      const sounds = S.p.tracks.reduce((a, t) => a.concat(t.clips.filter((c) => c.type === 'audio')), []);
      body.append(note('Makes a photo of a face move its mouth with a voice. Mouth shapes are estimated from the sound (first use downloads 6.5 MB). Only use faces you have permission to use.'));
      if (!photo) { body.append(note('1. Tap a front-facing photo clip on the timeline.')); return; }
      if (!sounds.length) { body.append(note('2. Add a voice first: record one, or use Text to speech. Then come back.')); return; }
      body.append(note('Choose the voice (up to ' + MAX + ' seconds):'), h('div', { class: 'chips' }, sounds.map((s, i) => h('button', { class: 'chip', type: 'button', 'data-voice': String(i), onclick: async (e) => {
        if (busy) return; busy = true; const b = e.currentTarget, was = b.textContent; b.textContent = 'Working\u2026';
        try { const shaped = await make(photo, s); toast(shaped ? 'Talking photo added.' : 'Added, using loudness only. The lip-sync model did not load: check your connection and try again.'); } catch (err) { toast(err.message || 'Could not make it'); } finally { busy = false; b.textContent = was; }
      } }, (S.p.assets[s.assetId] || {}).name || 'Voice ' + (i + 1)))));
    }
  };

  /* ---------- F567 ---------- */
  function client() {
    const cfg = (root.VS && root.VS.config) || {}; if (!root.supabase || !cfg.supabaseUrl) throw new Error('Online accounts are not set up.');
    return root.__gsSb || (root.__gsSb = root.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey));
  }
  async function submit(t) {
    const sb = client(), { data } = await sb.auth.getSession(); if (!data || !data.session) throw new Error('Sign in first.');
    const code = await root.EdS61.encodeTemplate(t); if (!code) throw new Error('This template is too big to submit.');
    const r = await sb.from('template_submissions').insert({ name: String(t.name || 'My template').slice(0, 60), code }); if (r.error) throw new Error(r.error.message);
  }
  async function use(row) {
    const t = await root.EdS61.decodeTemplate(row.code); if (!t) throw new Error('That template is damaged.');
    await U.Store.putTemplate(Object.assign(t, { id: M.uid('tpl'), created: Date.now(), cat: 'Mine', tags: ['community'] }));
  }
  U.PANELS.community = {
    title: 'Community templates', keep: true,
    build(body) {
      const mine = h('div', { class: 'chips' }), shared = h('div', { class: 'chips' }, note('Loading\u2026'));
      body.append(note('Submit one of your templates. It appears for everyone after review. Text and layout are sent, never your media.'), mine, h('div', { class: 'sect' }, 'Approved'), shared);
      const act = (label, fn, done, attr) => h('button', Object.assign({ class: 'chip', type: 'button', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await fn(); toast(done); } catch (err) { toast(err.message || 'That did not work'); b.disabled = false; } } }, attr), label);
      U.Store.listTemplates().then((list) => { if (!list.length) mine.append(note('Save a template first (Templates > save this project).')); list.slice(0, 20).forEach((t) => mine.append(act('Submit: ' + t.name, () => submit(t), 'Sent for review.', { 'data-submit': '1' }))); });
      (async () => {
        const r = await client().from('template_submissions').select('name, code').eq('status', 'approved').order('created_at', { ascending: false }).limit(30); if (r.error) throw r.error;
        shared.textContent = ''; if (!r.data.length) shared.append(note('Nothing approved yet.'));
        r.data.forEach((row) => shared.append(act('Add: ' + row.name, () => use(row), 'Added to your templates.', { 'data-use': '1' })));
      })().catch(() => { shared.textContent = ''; shared.append(note('Could not load community templates. Check your connection.')); });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
