/* F393 dub, F395 re-voice (into your own copied voice) and F545 script to video with openly licensed pictures from Openverse (no key). */
(function (root) {
  'use strict';
  const U = root.EdUI; if (!U || !U.PANELS || !U.PANELS.speech) return;
  const h = U.h, S = U.S, toast = U.toast, M = U.M;

  /* F395: hear the selected clip's words, then say them again in the voice you recorded. English. */
  async function revoice(say) {
    const V = root.EdMyVoice, C = root.EdCaptions, f = U.selClip();
    if (!V || !V.ready()) throw new Error('Record your voice first.');
    if (!f || (f.c.type !== 'video' && f.c.type !== 'audio')) throw new Error('Select the clip to re-voice first.');
    const c = f.c, audio = await C.decode16k(S.blobs[c.assetId], c.in, c.dur * c.speed);
    const r = await C.transcribe(audio, { model: 'tiny', lang: 'english', onProgress: (p) => say(p.text) });
    const lines = C.group(r.words); if (!lines.length) throw new Error('No speech was found in that clip.');
    const made = []; let end = 0;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], words = l.text || l.words.map((w) => w.text).join(' ');
      say('Speaking line ' + (i + 1) + ' of ' + lines.length);
      const pcm = await V.say(words, say), at = Math.max(end, Math.round(((l.start || 0) / c.speed) * 24000));
      made.push({ pcm, at }); end = at + pcm.length;
    }
    const all = new Float32Array(end); made.forEach((m) => all.set(m.pcm, m.at));
    await U.importBlobs([{ blob: new Blob([root.EdTTSLogic.wavBytes(all, 24000)], { type: 'audio/wav' }), name: 'Re-voiced.wav' }], { at: c.start });
    U.edit(() => { c.muted = true; });
  }

  /* F545: one openly licensed picture per sentence. Credits are returned so they can go in the description. */
  async function scriptToVideo(script, say) {
    const lines = script.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean).slice(0, 8);
    if (!lines.length) throw new Error('Write a few sentences first.');
    const items = [], credits = [];
    for (let i = 0; i < lines.length; i++) {
      say('Finding picture ' + (i + 1) + ' of ' + lines.length);
      const words = lines[i].toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !/^(this|that|with|from|have|your|they|when|what|will|into|about|there|their)$/.test(w));
      const res = await fetch('https://api.openverse.org/v1/images/?page_size=1&license=cc0,pdm,by&q=' + encodeURIComponent(words.slice(0, 2).join(' ') || lines[i]));
      if (!res.ok) throw new Error(res.status === 429 ? 'The free picture service is at its limit. Try later.' : 'The picture search failed.');
      const hit = ((await res.json()).results || [])[0]; if (!hit) continue;
      const pic = await fetch(hit.thumbnail || hit.url); if (!pic.ok) continue;
      items.push({ blob: await pic.blob(), name: 'Scene ' + (i + 1) + '.jpg' });
      credits.push((hit.title || 'Picture') + ' by ' + (hit.creator || 'unknown') + ', ' + String(hit.license).toUpperCase() + ', ' + (hit.foreign_landing_url || hit.url));
    }
    if (!items.length) throw new Error('No pictures were found. Try simpler words.');
    await U.importBlobs(items);
    return credits.join('\n');
  }
  root.EdDub = { scriptToVideo, revoice };

  const build = U.PANELS.speech.build;
  U.PANELS.speech.build = function (body) {
    build.apply(this, arguments);
    const msg = h('p', { class: 'mut small', role: 'status' }), say = (s) => { msg.textContent = s; };
    const run = async (fn) => { try { await fn(); } catch (e) { say(e.message || 'That did not work.'); } };
    const script = h('textarea', { class: 'txt', rows: 4, 'aria-label': 'Script for a picture video' }), credit = h('textarea', { class: 'txt', rows: 3, readonly: true, hidden: true, 'aria-label': 'Picture credits' });
    body.append(h('h4', null, 'Re-voice a clip'), h('button', { class: 'btn', 'data-act': 'revoice', onclick: () => run(async () => { await revoice(say); say('Done. The original clip is muted.'); }) }, 'Re-voice selected clip in my voice'),
      h('h4', null, 'Script to video'), h('p', { class: 'mut small' }, 'Up to 8 sentences. Search words are sent to Openverse. Check each picture and keep the credits.'), script,
      h('button', { class: 'btn', 'data-act': 'script-video', onclick: () => run(async () => { credit.value = await scriptToVideo(script.value, say); credit.hidden = false; say('Pictures added. Copy the credits into your post.'); }) }, 'Make picture video'), credit, msg);
  };
})(window);
