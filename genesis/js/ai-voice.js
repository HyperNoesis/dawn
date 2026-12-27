/* Genesis live voice. Talks to Gemini Live (speech in, speech out, you can interrupt). If one live model cannot start or drops, the next is tried;
   there is deliberately no weaker fallback. start(ui) returns { stop(), tap() }.  ui: { state(text, mode), heard(text), said(text), turn(user, ai), end() }, plus token() and reply(text). */
(function (root) {
  'use strict';
  const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';
  const synth = root.speechSynthesis;
  const plain = (t) => String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/[*_#`>]+/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
  function bestVoice(lang) {
    const all = synth ? synth.getVoices() : [], two = String(lang).slice(0, 2);
    const score = (v) => (v.lang === lang ? 4 : 0) + (v.lang.startsWith(two) ? 2 : 0) + (/natural|neural|google|enhanced|premium/i.test(v.name) ? 3 : 0);
    return all.slice().sort((a, b) => score(b) - score(a))[0] || null;
  }
  function speak(text, done) {
    if (!synth) { if (done) done(); return; }
    synth.cancel();
    const lang = root.navigator.language || 'en-NG', parts = (plain(text).match(/[^.!?\n]+[.!?]*/g) || []).map((x) => x.trim()).filter(Boolean);
    if (!parts.length) { if (done) done(); return; }
    parts.forEach((p, i) => { const u = new root.SpeechSynthesisUtterance(p); u.lang = lang; const v = bestVoice(lang); if (v) u.voice = v; if (i === parts.length - 1 && done) { u.onend = done; u.onerror = done; } synth.speak(u); });
  }
  const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return root.btoa(s); };
  function pcm16(f32, from) {
    const step = from / 16000, out = new Int16Array(Math.floor(f32.length / step));
    for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, f32[Math.floor(i * step)])) * 32767;
    return new Uint8Array(out.buffer);
  }

  async function live(ui, session, mic, ctx, dropped) {
    const ws = new root.WebSocket(WS + encodeURIComponent(session.token));
    let at = 0, mine = '', theirs = '', closed = false, proc = null, src = null;
    const playing = new Set();
    /* the answer passes through a meter on its way to the speaker, so the circle moves with the real voice */
    let meter = null, wave = null, metering = false;
    try { if (ui.level && ctx.createAnalyser) { meter = ctx.createAnalyser(); meter.fftSize = 512; meter.connect(ctx.destination); wave = new Uint8Array(meter.fftSize); } } catch (_) { meter = null; }
    const measure = () => {
      if (closed || !playing.size) { metering = false; return; }
      meter.getByteTimeDomainData(wave); let q = 0; for (let i = 0; i < wave.length; i++) { const v = (wave[i] - 128) / 128; q += v * v; }
      ui.level(Math.sqrt(q / wave.length)); root.requestAnimationFrame(measure);
    };
    const hush = () => { playing.forEach((s) => { try { s.stop(); } catch (_) { /* already ended */ } }); playing.clear(); at = 0; };
    const flush = () => { if (mine || theirs) ui.turn(mine.trim(), theirs.trim()); mine = ''; theirs = ''; };
    const close = () => { if (closed) return; closed = true; flush(); hush(); if (proc) { proc.disconnect(); src.disconnect(); } try { ws.close(); } catch (_) { /* closed */ } };
    function play(data) {
      const raw = root.atob(data), n = raw.length >> 1, buf = ctx.createBuffer(1, n, 24000), ch = buf.getChannelData(0);
      for (let i = 0; i < n; i++) { let v = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8); if (v > 32767) v -= 65536; ch[i] = v / 32768; }
      const s = ctx.createBufferSource(); s.buffer = buf; s.connect(meter || ctx.destination); at = Math.max(at, ctx.currentTime + 0.05); s.start(at); at += buf.duration;
      playing.add(s); ui.state('Speaking. Just talk to cut in.', 'speak');
      if (meter && !metering) { metering = true; root.requestAnimationFrame(measure); }
      s.onended = () => { playing.delete(s); if (!playing.size && !closed) ui.state('Listening', 'listen'); };
    }
    await new Promise((ok, no) => {
      const timer = root.setTimeout(() => { close(); no(new Error('timeout')); }, 20000);
      ws.onopen = () => ws.send(JSON.stringify({ setup: session.setup }));
      ws.onerror = () => { root.clearTimeout(timer); no(new Error('socket')); };
      ws.onclose = () => { root.clearTimeout(timer); no(new Error('closed')); if (!closed) { close(); if (src) dropped(); } };
      ws.onmessage = async (e) => {
        const j = JSON.parse(typeof e.data === 'string' ? e.data : await e.data.text());
        if (j.setupComplete) { root.clearTimeout(timer); ok(); return; }
        const c = j.serverContent; if (!c) return;
        if (c.interrupted) hush();
        if (c.inputTranscription) { mine += c.inputTranscription.text || ''; ui.heard(mine); }
        if (c.outputTranscription) { theirs += c.outputTranscription.text || ''; ui.said(theirs); }
        ((c.modelTurn && c.modelTurn.parts) || []).forEach((p) => { if (p.inlineData) play(p.inlineData.data); });
        if (c.turnComplete) flush();
      };
    });
    src = ctx.createMediaStreamSource(mic); proc = ctx.createScriptProcessor(4096, 1, 1);
    proc.onaudioprocess = (e) => { if (ui.level && !playing.size) { const x = e.inputBuffer.getChannelData(0); let q = 0; for (let i = 0; i < x.length; i += 8) q += x[i] * x[i]; ui.level(Math.sqrt(q / (x.length / 8))); } if (!closed && ws.readyState === 1) ws.send(JSON.stringify({ realtimeInput: { audio: { data: b64(pcm16(e.inputBuffer.getChannelData(0), ctx.sampleRate)), mimeType: 'audio/pcm;rate=16000' } } })); };
    src.connect(proc); proc.connect(ctx.destination);
    ui.state('Listening', 'listen');
    if (ui.first) { ws.send(JSON.stringify({ realtimeInput: { text: ui.first } })); ui.heard(ui.first); mine = ui.first; ui.first = ''; }
    return { stop: close, tap: hush, busy: () => playing.size > 0, say: (text) => { if (!closed && ws.readyState === 1) ws.send(JSON.stringify({ realtimeInput: { text } })); }, see: (data) => { if (ws.readyState === 1) ws.send(JSON.stringify({ realtimeInput: { video: { data, mimeType: 'image/jpeg' } } })); } };
  }

  async function start(ui) {
    ui.state('Connecting', 'think');
    let mic = null, ctx = null, call = null, stopped = false, left = [], retries = 0, muted = false, spoke = false;
    const wait = (ms) => new Promise((ok) => root.setTimeout(ok, ms));
    const final = (e) => e && (e.code === 'sign_in' || e.code === 'daily_limit' || e.code === 'live_off');
    /* a weak network is not a reason to give up: say so once, out loud, and keep trying for about a minute */
    const tokens = async () => {
      for (let n = 0; ; n++) {
        try { return (await ui.token()).slice(); } catch (e) {
          if (final(e) || n >= 5 || stopped) throw e;
          ui.state('Weak network. Still trying…', 'think');
          if (!spoke) { spoke = true; speak('I heard you. The network is weak, one moment.'); }
          await wait(Math.min(8000, 1000 * 2 ** n));
        }
      }
    };
    const applyMute = () => { if (mic && mic.getAudioTracks) mic.getAudioTracks().forEach((x) => { x.enabled = !muted; }); };
    const free = () => { if (mic) mic.getTracks().forEach((t) => t.stop()); if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {}); mic = ctx = null; };
    const handle = { stop: () => { stopped = true; if (call) call.stop(); free(); }, tap: () => { if (call) call.tap(); }, busy: () => !!(call && call.busy()), say: (text) => { if (call && call.say) call.say(text); }, see: (data) => { if (call && call.see) call.see(data); }, mute: (on) => { muted = !!on; applyMute(); } };
    const over = () => { free(); call = null; ui.state('Voice is busy or at its limit right now.', 'idle'); };
    /* another live voice model, or nothing: never a weaker stand-in */
    const connect = async () => {
      call = null;
      while (left.length && !stopped) {
        const session = left.shift();
        try { let since = 0; const c = await live(ui, session, mic, ctx, () => { if (!stopped) { if (Date.now() - since > 60000) retries = 0; ui.state('Reconnecting', 'think'); again(); } }); since = Date.now(); if (stopped) c.stop(); else { call = c; if (ui.model && session.setup) ui.model(String(session.setup.model).replace('models/', '')); } return; } catch (_) { /* try the next live model */ }
      }
      if (!stopped) over();
    };
    /* tokens only open a call for two minutes, so a later drop needs fresh ones */
    const again = async () => { call = null; if (retries++ >= 2) { over(); return; } try { left = await tokens(); } catch (_) { left = []; } if (!stopped) connect(); };
    ui.started(handle);
    try {
      const AC = root.AudioContext || root.webkitAudioContext; ctx = new AC(); ctx.resume().catch(() => {});
      mic = await root.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      applyMute();
      if (stopped) { free(); return; }
      left = await tokens();
      if (synth) synth.cancel();
    } catch (e) {
      if (e && e.name === 'NotAllowedError') { free(); ui.state('Allow the microphone for Genesis, then try again.', 'idle'); return; }
      if (e && (e.code === 'sign_in' || e.code === 'daily_limit')) { free(); ui.state(e.message, 'idle'); return; }
    }
    if (stopped) { free(); return; }
    if (!left.length) { free(); ui.state(root.navigator.onLine === false ? 'I heard you. There is no internet right now.' : 'I heard you, but I cannot reach the internet. Say my name again.', 'idle'); return; }
    await connect();
  }
  root.GenesisVoice = { start, speak, plain, hush: () => { if (synth) synth.cancel(); }, canSpeak: !!synth };
})(window);
