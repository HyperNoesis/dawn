/* F392: copy your own voice on this device with Kyutai Pocket TTS (model CC BY 4.0; code MIT, vendor/pocket-tts). English only.
   The sample can only be recorded here, reading a consent sentence aloud. The recording and the voice are not saved or uploaded. */
(function (root) {
  'use strict';
  const U = root.EdUI; if (!U || !U.PANELS || !U.PANELS.speech) return;
  const h = U.h, S = U.S, toast = U.toast;
  const SCRIPT = 'I agree that Genesis may copy my voice on this device. This is my own voice, and I am the one speaking. Today I am making a video, and I want it to sound like me.';
  let tts = null, voice = null, rec = null, text = '';
  async function engine(say) {
    if (tts) return tts;
    const m = await import(new URL('vendor/pocket-tts/index.js', document.baseURI).href);
    const t = new m.PocketTTS({ language: 'english', voiceBaseUrl: new URL('vendor/pocket-tts/', document.baseURI).href });
    await t.load((e) => { if (e.type === 'progress') say('Downloading the voice model' + (e.total ? ' ' + Math.round(100 * e.loaded / e.total) + '%' : '\u2026')); });
    return (tts = t);
  }
  async function learn(blob, say) {
    const ac = new (root.AudioContext || root.webkitAudioContext)(), buf = await ac.decodeAudioData(await blob.arrayBuffer()); ac.close();
    if (buf.duration < 6) throw new Error('That was too short. Read the whole sentence.');
    const t = await engine(say); say('Learning your voice\u2026');
    voice = await t.loadVoiceEmbedding(await t.encodeVoice(buf.getChannelData(0).slice(), { inputSampleRate: buf.sampleRate }));
  }
  async function speak(say) {
    if (!text.trim()) throw new Error('Type something first.');
    const t = await engine(say), parts = []; say('Speaking\u2026');
    await t.generate(text.trim(), { voice, onChunk: (p) => parts.push(p.slice()) });
    const L = root.EdTtsLogic, n = parts.reduce((s, p) => s + p.length, 0), all = new Float32Array(n); let o = 0; parts.forEach((p) => { all.set(p, o); o += p.length; });
    await U.importBlobs([{ blob: new Blob([L.wavBytes(all, 24000)], { type: 'audio/wav' }), name: 'My voice.wav' }], { at: S.eng.t });
  }
  root.EdMyVoice = { ready: () => !!voice, async say(words, say) { const t = await engine(say), parts = []; await t.generate(words, { voice, onChunk: (p) => parts.push(p.slice()) });
    const a = new Float32Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; parts.forEach((p) => { a.set(p, o); o += p.length; }); return a; } };
  const build = U.PANELS.speech.build;
  U.PANELS.speech.build = function (body) {
    build.apply(this, arguments);
    const msg = h('p', { class: 'mut small', role: 'status' }), say = (s) => { msg.textContent = s; };
    const run = async (fn) => { try { await fn(); } catch (e) { say(e.message || 'That did not work.'); } };
    const ta = h('textarea', { class: 'txt', rows: 3, 'aria-label': 'Words to say in your voice', oninput: () => { text = ta.value; } }); ta.value = text;
    const recBtn = h('button', { class: 'btn', 'data-act': 'vc-record', onclick: () => run(async () => {
      if (rec && rec.state === 'recording') { rec.stop(); return; }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), chunks = [];
      rec = new MediaRecorder(stream); rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); recBtn.textContent = 'Record again'; run(async () => { await learn(new Blob(chunks, { type: rec.mimeType }), say); say('Your voice is ready.'); toast('Your voice is ready'); }); };
      rec.start(); recBtn.textContent = 'Stop'; say('Recording. Read the sentence aloud.');
    }) }, voice ? 'Record again' : 'Record my voice');
    body.append(h('p', { class: 'mut small' }, 'Voice model: Pocket TTS by Kyutai, CC BY 4.0.'));
      body.append(h('h4', null, 'My voice (English, beta)'), h('p', { class: 'mut small' }, 'Read this aloud, only in your own voice: \u201c' + SCRIPT + '\u201d The first use downloads about 170 MB. Voice model: Kyutai Pocket TTS (CC BY 4.0).'), recBtn, ta,
      h('button', { class: 'btn key', 'data-act': 'vc-speak', onclick: () => run(async () => { if (!voice) throw new Error('Record your voice first.'); await speak(say); say('Added at the playhead.'); }) }, 'Say it in my voice'), msg);
  };
})(window);
