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

  async function generate(prompt) {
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
          say(job.signal.aborted ? 'Stopped.' : 'This device could not finish it: ' + (e.message || 'unknown error'));
          if (pipe && !job.signal.aborted) { try { await pipe.dispose(); } catch (_) { /* already gone */ } pipe = null; }
        } finally { job = null; go.textContent = 'Make video'; U.renderSheet(); }
      } }, job ? 'Stop' : 'Make video');
      body.append(note('Makes a 2 second clip from words, on your own device. Free, with a 6.7 GB download the first time. Needs a strong computer; it can take many minutes.'), text, h('div', { class: 'mbtns' }, go), line);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
