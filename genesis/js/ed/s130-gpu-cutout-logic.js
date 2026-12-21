/* B26: Studio-grade cutout as a GPU job. Pure client for the Genesis export service (gpu/export_api.py, deployed on Modal by gpu/modal_app.py).
   No DOM. `fetch` is passed in so tests can run it against a stand-in. The service runs BiRefNet matting on every frame with temporal fusion and returns a grey alpha video.
   Nothing is sent until the person agrees (the panel asks first). The service deletes the original clip when the job ends. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const sleep = (ms, signal) => new Promise((res, rej) => {
    if (signal && signal.aborted) return rej(Object.assign(new Error('Cancelled'), { cancelled: true }));
    const t = setTimeout(res, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); rej(Object.assign(new Error('Cancelled'), { cancelled: true })); }, { once: true });
  });

  /* Settings come from js/config.js (renderRelayUrl, renderRelayToken). Not set = the option is not offered. */
  function settings(cfg) {
    const url = String((cfg && cfg.renderRelayUrl) || '').trim().replace(/\/+$/, ''); if (!/^https?:\/\//i.test(url)) return null;
    return { url, token: String((cfg && cfg.renderRelayToken) || '').trim() };
  }

  /* Can this clip be sent? limits: { maxMb, maxSeconds } from /health, with the service's own defaults when it does not say. */
  function precheck(o, limits) {
    const maxMb = (limits && limits.maxMb) || 60, maxS = (limits && limits.maxSeconds) || 30;
    if (!o || !o.bytes) return { ok: false, reason: 'This clip has no file to send yet.' };
    if (o.duration && o.duration > maxS) return { ok: false, reason: 'The GPU service takes clips up to ' + maxS + ' seconds. This one is ' + Math.round(o.duration) + ' s. Split it first.' };
    if (o.bytes > maxMb * 1048576) return { ok: false, reason: 'The GPU service takes files up to ' + maxMb + ' MB. This one is ' + Math.round(o.bytes / 1048576) + ' MB.' };
    return { ok: true, mb: Math.max(0.1, Math.round(o.bytes / 104857.6) / 10) };
  }

  /* Plain words for what went wrong. */
  function explain(status, body) {
    const m = body && body.error && (body.error.message || body.error) || '';
    if (status === 401 || status === 403) return 'The GPU service did not accept this device. Check the token in the settings.';
    if (status === 413) return String(m) || 'The clip is too large for the GPU service.';
    if (status === 429) return 'The GPU service has reached today\'s limit. Try again tomorrow or use the on-device cutout.';
    if (status === 503 || status === 502 || status === 504) return 'The GPU service is starting or busy. Try again in a minute.';
    if (status === 410) return 'The result expired on the service. Run it again.';
    return String(m) || ('The GPU service answered with an error (' + status + ').');
  }

  function client(fetchImpl, set) {
    const f = fetchImpl, base = set.url, hd = () => (set.token ? { Authorization: 'Bearer ' + set.token } : {});
    async function call(path, init, signal) {
      let r; try { r = await f(base + path, Object.assign({ headers: hd(), signal }, init)); } catch (e) { if (e && (e.name === 'AbortError' || e.cancelled)) throw Object.assign(new Error('Cancelled'), { cancelled: true }); throw new Error('Could not reach the GPU service. Check the connection.'); }
      if (!r.ok) { let b = null; try { b = await r.json(); } catch (_) { /* no body */ } throw Object.assign(new Error(explain(r.status, b)), { status: r.status }); }
      return r;
    }
    const api = {
      async health(signal) { const j = await (await call('/health', { headers: {} }, signal)).json(); return { maxMb: j.max_mb, maxSeconds: j.max_seconds, dailyCap: j.daily_cap }; },
      async submit(blob, o, signal) {
        const q = new URLSearchParams({ engine: 'clean', out_mode: 'alpha', look: 'plain', max_size: String(clamp(Math.round((o && o.maxSize) || 1080), 240, 2160)) });
        const j = await (await call('/render/jobs?' + q, { method: 'POST', body: blob }, signal)).json(); if (!j || !j.jobId) throw new Error('The GPU service did not start the job.'); return j.jobId;
      },
      async status(id, signal) { return (await call('/render/jobs/' + encodeURIComponent(id), {}, signal)).json(); },
      async result(id, signal) { return (await call('/render/jobs/' + encodeURIComponent(id) + '/result', {}, signal)).blob(); },
      async cancel(id) { try { await call('/render/jobs/' + encodeURIComponent(id), { method: 'DELETE' }); } catch (_) { /* best effort */ } },
      /* Upload, wait, download. onStatus('uploading'|'queued'|'running'|'downloading'). Cancelling asks the service to stop and throws {cancelled:true}. */
      async run(blob, o) {
        o = o || {}; const signal = o.signal, poll = o.pollMs || 2000, maxWait = o.maxWaitMs || 15 * 60 * 1000, say = o.onStatus || (() => {});
        say('uploading'); const id = await api.submit(blob, o, signal);
        try {
          const t0 = Date.now();
          for (;;) {
            await sleep(poll, signal); const s = await api.status(id, signal);
            if (s.status === 'done') break; if (s.status === 'error') throw new Error(s.error || 'The GPU cutout failed.');
            say(s.status === 'running' ? 'running' : 'queued'); if (Date.now() - t0 > maxWait) throw new Error('The GPU service took too long. Try again later.');
          }
          say('downloading'); return await api.result(id, signal);
        } catch (e) { if (e && e.cancelled) await api.cancel(id); throw e; }
      }
    };
    return api;
  }

  const STATUS_TEXT = { uploading: 'Sending the clip…', queued: 'Waiting for a GPU…', running: 'Cutting out on the GPU…', downloading: 'Getting the result…', reading: 'Preparing the cutout…' };
  root.EdGpuCutoutLogic = { settings, precheck, explain, client, STATUS_TEXT, sleep };
  if (typeof module !== 'undefined') module.exports = root.EdGpuCutoutLogic;
})(typeof window !== 'undefined' ? window : globalThis);
