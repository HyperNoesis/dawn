/* F550 AI video from words: Wan 2.1 T2V 1.3B (Apache-2.0) through @huggingface/diffusers (Apache-2.0), run on the person's own
   WebGPU. About 6.7 GB is downloaded once from Hugging Face. Nothing loads until they confirm. The CausVid speed-up is not used:
   it is licensed non-commercial. */
(function (root) {
  'use strict';
  const U = root.EdUI; if (!U || !U.PANELS) return;
  const h = U.h, toast = U.toast, MODEL = 'Wan-AI/Wan2.1-T2V-1.3B-Diffusers', NEED = 7.5e9;
  const note = (t) => h('p', { class: 'mut small' }, t);
  let pipe = null, job = null, status = '', line = null, words = '';
  const say = (t) => { status = t; if (line) line.textContent = t; };

  async function lib() { return import(new URL('vendor/diffusers/diffusers.min.js', location.href).href); }

  /* why this device cannot run it, or '' */
  async function blocker(d) {
    if (!navigator.gpu) return 'This browser has no WebGPU. Use a recent Chrome or Edge on a computer with a strong graphics card.';
    const ok = await d.WanPipeline.checkAvailability(MODEL); if (!ok.ok) return ok.reason || 'This device cannot run the model.';
    if (!pipe && navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate(), cached = (e.usage || 0) > 6e9;
      if (!cached && e.quota && e.quota - (e.usage || 0) < NEED) return 'Not enough free browser storage. About 7.5 GB is needed.';
    }
    return '';
  }

  const server = () => String((root.VS && root.VS.config && root.VS.config.videoEndpoint) || '').replace(/\/$/, '');

  /* the server does the work: send the words with the sign-in token, then ask until the clip is ready */
  async function remote(base, prompt) {
    const cfg = root.VS.config, signal = job.signal;
    if (!root.supabase) throw new Error('Online accounts are not set up.');
    const sb = root.__gsSb || (root.__gsSb = root.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey));
    const { data } = await sb.auth.getSession(); if (!data || !data.session) { say('Sign in first to make AI videos.'); return; }
    say('Sending your words\u2026');
    const r = await fetch(base + '/start', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify({ prompt }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) { say(j.detail || 'The video server is not available.'); return; }
    for (let i = 0; i < 180; i++) {
      say('Making your video. This takes a few minutes\u2026');
      const v = await fetch(base + '/result/' + encodeURIComponent(j.id), { signal });
      if (v.status === 200) { await U.importBlobs([{ blob: await v.blob(), name: 'AI video.mp4' }], { at: U.S.eng ? U.S.eng.t : 0 }); say('Added to your timeline. It is AI-made: say so when you share it.'); return; }
      if (v.status !== 202) throw new Error('The server could not make it.');
      await new Promise((ok) => setTimeout(ok, root.__aivPoll || 5000)); if (signal.aborted) return;
    }
    say('This is taking too long. Try again later.');
  }

  async function generate(prompt) {
    if (server()) return remote(server(), prompt);
    const d = await lib(), why = await blocker(d); if (why) { say(why); return; }
    if (!pipe) {
      if (!await U.confirmBox('Download the AI video model?', 'About 6.7 GB, once. Use Wi-Fi and keep this page open. It needs a powerful graphics card and will likely fail on a phone.', 'Download')) return;
      if (navigator.storage && navigator.storage.persist) await navigator.storage.persist().catch(() => {});
    }
    const signal = job.signal, got = {};
    if (!pipe) {
      say('Starting the download\u2026');
      const p = await d.WanPipeline.from_pretrained(MODEL, { device_map: 'cpu', signal, progress_callback: (e) => {
        if (e.phase !== 'download' || e.fromCache) return; got[e.component] = e.loaded || 0;
        say('Downloading: ' + (Object.values(got).reduce((a, b) => a + b, 0) / 1e9).toFixed(2) + ' GB');
      } });
      p.enable_model_cpu_offload(); pipe = p;
    }
    say('Preparing\u2026');
    const out = await pipe({ prompt, height: 480, width: 832, num_frames: 33, num_inference_steps: 20, signal,
      progress_callback: (stage, step, total) => say(stage === 'denoise' && total ? 'Drawing: step ' + step + ' of ' + total : stage === 'vae' ? 'Finishing the frames\u2026' : 'Reading your words\u2026') });
    say('Saving the video\u2026');
    await U.importBlobs([{ blob: await d.export_to_video(out.frames[0], undefined, 16), name: 'AI video.mp4' }], { at: U.S.eng ? U.S.eng.t : 0 });
    say('Added to your timeline. It is AI-made: say so when you share it.');
  }

  U.PANELS.aivideo = {
    title: 'AI video', keep: true,
    build(body) {
      const text = h('textarea', { class: 'txt', rows: 3, maxlength: 400, 'aria-label': 'Describe the video', oninput: () => { words = text.value; } }); text.value = words;
      line = h('p', { class: 'mut small', 'data-ctl': 'aiv-status', role: 'status' }, status);
      const go = h('button', { class: 'btn key', type: 'button', 'data-act': 'aiv-go', onclick: async () => {
        if (job) { job.abort(); say('Stopping\u2026'); return; }
        if (!words.trim()) { toast('Describe the video first'); return; }
        job = new AbortController(); go.textContent = 'Stop';
        try { await generate(words.trim()); if (job.signal.aborted) say('Stopped.'); }
        catch (e) {
          say(job.signal.aborted ? 'Stopped.' : 'Could not finish it: ' + (e.message || 'unknown error'));
          if (pipe && !job.signal.aborted) { try { await pipe.dispose(); } catch (_) { /* already gone */ } pipe = null; }
        } finally { job = null; go.textContent = 'Make video'; U.renderSheet(); }
      } }, job ? 'Stop' : 'Make video');
      body.append(note(server() ? 'Makes a 2 second clip from words. Nothing to download. It takes a few minutes; 3 a day.' : 'Makes a 2 second clip from words, on your own device. Free, with a 6.7 GB download the first time. Needs a strong computer; it can take many minutes.'), text, h('div', { class: 'mbtns' }, go), line);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
