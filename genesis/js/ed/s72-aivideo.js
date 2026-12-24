/* F550 AI video from words: hosted Wan 2.1 T2V 1.3B.
   Genesis users send prompts to the hosted server; model weights never download to their devices. */
(function (root) {
  'use strict';
  const U = root.EdUI; if (!U || !U.PANELS) return;
  const h = U.h, toast = U.toast;
  const note = (t) => h('p', { class: 'mut small' }, t);
  let job = null, status = '', line = null, words = '';
  const say = (t) => { status = t; if (line) line.textContent = t; };

  const server = () => String((root.VS && root.VS.config && root.VS.config.videoEndpoint) || '').replace(/\/$/, '');

  async function generate(prompt) {
    const base = server();
    if (!base) {
      say('Hosted AI video is not connected yet. Please try again later.');
      return;
    }
    const cfg = root.VS.config, signal = job.signal;
    if (!root.supabase) throw new Error('Genesis online accounts are not available.');
    const sb = root.__gsSb || (root.__gsSb = root.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey));
    const { data } = await sb.auth.getSession();
    if (!data || !data.session) {
      say('Sign in first to make AI videos.');
      return;
    }
    const authorization = 'Bearer ' + data.session.access_token;

    say('Sending your prompt…');
    const r = await fetch(base + '/start', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: JSON.stringify({ prompt })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      say(j.detail || 'The video server is not available.');
      return;
    }
    if (!j.id) throw new Error('The server did not return a video job ID.');

    for (let i = 0; i < 180; i++) {
      say('Creating your video… this may take a few minutes.');
      const v = await fetch(base + '/result/' + encodeURIComponent(j.id), {
        signal,
        headers: { Authorization: authorization }
      });
      if (v.status === 200) {
        await U.importBlobs([{ blob: await v.blob(), name: 'AI video.mp4' }], { at: U.S.eng ? U.S.eng.t : 0 });
        say('Your video has been added to the timeline. It is AI-generated; disclose that when sharing.');
        return;
      }
      if (v.status !== 202) {
        const detail = await v.json().catch(() => ({}));
        throw new Error(detail.detail || 'The server could not finish your video.');
      }
      await new Promise((ok) => setTimeout(ok, root.__aivPoll || 5000));
      if (signal.aborted) return;
    }
    say('This is taking longer than expected. Check again later.');
  }

  U.PANELS.aivideo = {
    title: 'AI video', keep: true,
    build(body) {
      const text = h('textarea', { class: 'txt', rows: 3, maxlength: 400, 'aria-label': 'Describe the video', oninput: () => { words = text.value; } });
      text.value = words;
      line = h('p', { class: 'mut small', 'data-ctl': 'aiv-status', role: 'status' }, status);
      const go = h('button', { class: 'btn key', type: 'button', 'data-act': 'aiv-go', onclick: async () => {
        if (job) { job.abort(); say('Stopping…'); return; }
        if (!words.trim()) { toast('Describe the video first'); return; }
        job = new AbortController();
        go.textContent = 'Stop';
        try {
          await generate(words.trim());
          if (job.signal.aborted) say('Stopped.');
        } catch (e) {
          say(job.signal.aborted ? 'Stopped.' : 'Could not finish it: ' + (e.message || 'unknown error'));
        } finally {
          job = null;
          go.textContent = 'Make video';
          U.renderSheet();
        }
      } }, 'Make video');
      body.append(
        note('Create a short AI video on Genesis servers. Nothing to download on your device. Up to 3 generations per day.'),
        text,
        h('div', { class: 'mbtns' }, go),
        line
      );
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
