/**
 * Longpipe "Pro" camera stage: upstream's stock EffectsPipeline run on the raw camera BEFORE Genesis matting, with
 * face touch-up, auto-reframe and/or a fixed output size. Background is 'none' (touch-up rides the same pass, upstream
 * fg-passthrough). The processed video track replaces the camera video; the mic track is untouched.
 * Costs a second GPU pass next to the matte pipeline: opt-in, off by default, desktop recommended.
 * No hidden fallback: wrap() throws with the reason and the caller shows it.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const KEY = 'vs_lp_pro';
  const SELF = (function () { try { return document.currentScript && document.currentScript.src; } catch (_) { return null; } })();
  const BUNDLE_URL = new URL('../../vendor/longpipe/dist/longpipe-pipeline.js?v=284d3c6-m1', SELF || (root.location && root.location.href) || 'http://localhost/js/providers/x.js').href;
  const RES = { '720': { w: 1280, h: 720 }, '1080': { w: 1920, h: 1080 } };

  /** Pure. Clean a stored/untrusted settings object. */
  function normalize(s) {
    s = s || {};
    const num = (v, d, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
    return {
      touchup: !!s.touchup, strength: num(s.strength, 0.6, 0, 1),
      reframe: !!s.reframe, zoom: num(s.zoom, 1.35, 1, 2.5),
      res: Object.prototype.hasOwnProperty.call(RES, String(s.res)) ? String(s.res) : ''
    };
  }
  function enabled(s) { return !!(s.touchup || s.reframe || s.res); }
  /** Pure. Pipeline options for the settings. ctx = { weightsBaseUrl, tier, onError }. */
  function pipelineOptions(s, ctx) {
    s = normalize(s);
    const o = { background: 'none', preset: ctx.tier || 'xs', adaptive: false, backend: 'auto', audio: 'passthrough', weightsBaseUrl: ctx.weightsBaseUrl, onError: ctx.onError };
    if (s.touchup) o.touchup = { strength: s.strength };
    if (s.reframe) o.reframe = { zoom: s.zoom };
    if (s.res) o.outputResolution = RES[s.res];
    return o;
  }
  function load() { try { return normalize(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { return normalize({}); } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(normalize(s))); } catch (_) {} }

  /** Returns the stream to use. Unchanged when nothing is enabled. Throws (with the reason) when a requested feature cannot start. */
  async function wrap(stream, settings) {
    const s = normalize(settings || load());
    if (!enabled(s)) return stream;
    const vt = stream.getVideoTracks()[0];
    if (!vt) throw new Error('Pro camera stage: the camera has no video track.');
    const errors = [];
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    const tier = mobile ? 'xs' : 'small';   // touch-up/reframe only need the face heatmaps, so the small tiers are enough
    const mod = await import(BUNDLE_URL);
    const opts = pipelineOptions(s, { tier: tier, weightsBaseUrl: new URL('models/longpipe/', root.location.href).href, onError: (e) => errors.push(String((e && e.message) || e)) });
    const raw = new MediaStream([vt]);
    const pipeline = new mod.EffectsPipeline(raw, opts);
    const info = await Promise.race([pipeline.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('Pro camera stage did not become ready within 60 seconds.')), 60000))]).catch((e) => { try { pipeline.destroy(); } catch (_) {} throw e; });
    if (!info || info.backend === 'none' || errors.length) { try { pipeline.destroy(); } catch (_) {} throw new Error('Pro camera stage failed' + (errors.length ? ': ' + errors[0] : ': no usable GPU backend.') + (s.touchup ? ' (Touch-up needs the face files in models/longpipe/.)' : '')); }
    // Touch-up assets load after ready; surface their failure instead of hiding it.
    if (s.touchup) await new Promise((r) => setTimeout(r, 1500));
    if (errors.length) { try { pipeline.destroy(); } catch (_) {} throw new Error('Pro camera stage: ' + errors[0]); }
    const out = pipeline.stream;
    const pv = out.getVideoTracks()[0];
    const origStop = pv.stop.bind(pv);
    // Stopping the processed track (what the app does on Stop Camera) also stops the camera and frees the pipeline.
    pv.stop = function () { origStop(); try { pipeline.destroy(); } catch (_) {} try { vt.stop(); } catch (_) {} };
    root.VS.proStageInfo = { backend: info.backend, preset: info.preset, touchup: s.touchup, reframe: s.reframe, res: s.res || 'camera' };
    return new MediaStream([pv].concat(stream.getAudioTracks()));
  }

  V.LongpipePro = { normalize: normalize, enabled: enabled, pipelineOptions: pipelineOptions, load: load, save: save, wrap: wrap, RES: RES };
  if (typeof module !== 'undefined' && module.exports) module.exports = V.LongpipePro;
})(typeof window !== 'undefined' ? window : globalThis);
