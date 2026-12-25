/* Genesis live voice. Talks to Gemini Live (speech in, speech out, you can interrupt). If that cannot start, it falls back to the phone's own
   listen-think-speak loop. start(ui) returns { stop(), tap() }.  ui: { state(text, mode), heard(text), said(text), turn(user, ai), end() }, plus token() and reply(text). */
(function (root) {
  'use strict';
  const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';
  const Speech = root.SpeechRecognition || root.webkitSpeechRecognition, synth = root.speechSynthesis;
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

  async function live(ui, session, mic, ctx) {
    const ws = new root.WebSocket(WS + encodeURIComponent(session.token));
    let at = 0, mine = '', theirs = '', closed = false, proc = null, src = null;
    const playing = new Set();
    const hush = () => { playing.forEach((s) => { try { s.stop(); } catch (_) { /* already ended */ } }); playing.clear(); at = 0; };
    const flush = () => { if (mine || theirs) ui.turn(mine.trim(), theirs.trim()); mine = ''; theirs = ''; };
    const close = () => { if (closed) return; closed = true; flush(); hush(); if (proc) { proc.disconnect(); src.disconnect(); } try { ws.close(); } catch (_) { /* closed */ } };
    function play(data) {
      const raw = root.atob(data), n = raw.length >> 1, buf = ctx.createBuffer(1, n, 24000), ch = buf.getChannelData(0);
      for (let i = 0; i < n; i++) { let v = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8); if (v > 32767) v -= 65536; ch[i] = v / 32768; }
      const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); at = Math.max(at, ctx.currentTime + 0.05); s.start(at); at += buf.duration;
      playing.add(s); ui.state('Speaking. Just talk to cut in.', 'speak');
      s.onended = () => { playing.delete(s); if (!playing.size && !closed) ui.state('Listening', 'listen'); };
    }
    await new Promise((ok, no) => {
      const timer = root.setTimeout(() => { close(); no(new Error('timeout')); }, 9000);
      ws.onopen = () => ws.send(JSON.stringify({ setup: session.setup }));
      ws.onerror = () => { root.clearTimeout(timer); no(new Error('socket')); };
      ws.onclose = () => { root.clearTimeout(timer); no(new Error('closed')); if (!closed) { close(); ui.end(); } };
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
    return { stop: close, tap: hush, see: (data) => { if (ws.readyState === 1) ws.send(JSON.stringify({ realtimeInput: { video: { data, mimeType: 'image/jpeg' } } })); } };
  }

  function loop(ui) {
    let ear = null, off = false, quiet = 0, seen = '';
    const listen = () => {
      if (off) return;
      let heard = '', failed = '';
      ear = new Speech(); ear.lang = root.navigator.language || 'en-NG'; ear.interimResults = true;
      ear.onresult = (e) => { heard = Array.from(e.results, (r) => r[0].transcript).join(''); ui.heard(heard); };
      ear.onerror = (e) => { failed = e.error; };
      ear.onend = async () => {
        if (off) return;
        if (failed === 'not-allowed') { ui.state('Allow the microphone for Genesis, then try again.', 'idle'); return; }
        if (!heard.trim()) { if (++quiet > 3) { ui.state('Tap the orb when you want to talk.', 'idle'); return; } listen(); return; }
        quiet = 0; ui.state('Thinking', 'think');
        let answer;
        try { answer = await ui.reply(heard.trim(), seen); seen = ''; } catch (e) { ui.state((e && e.message) || 'That did not work. Tap the orb to try again.', 'idle'); return; }
        if (off) return;
        ui.said(plain(answer)); ui.state('Speaking. Tap the orb to cut in.', 'speak'); speak(answer, () => { if (!off) listen(); });
      };
      ui.state('Listening', 'listen');
      try { ear.start(); } catch (_) { ui.state('Tap the orb to talk.', 'idle'); }
    };
    listen();
    return { see: (data) => { seen = data; }, stop: () => { off = true; if (ear) ear.abort(); if (synth) synth.cancel(); }, tap: () => { quiet = 0; if (synth && synth.speaking) synth.cancel(); else { if (ear) ear.abort(); root.setTimeout(listen, 150); } } };
  }

  async function start(ui) {
    ui.state('Connecting', 'think');
    let mic = null, ctx = null, call = null, stopped = false;
    const free = () => { if (mic) mic.getTracks().forEach((t) => t.stop()); if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {}); mic = ctx = null; };
    const handle = { stop: () => { stopped = true; if (call) call.stop(); free(); }, tap: () => { if (call) call.tap(); }, see: (data) => { if (call && call.see) call.see(data); } };
    ui.started(handle);
    try {
      const AC = root.AudioContext || root.webkitAudioContext; ctx = new AC(); ctx.resume().catch(() => {});
      mic = await root.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const sessions = await ui.token();
      for (const s of sessions) { if (stopped) break; try { call = await live(ui, s, mic, ctx); break; } catch (_) { /* try the next model */ } }
    } catch (e) { if (e && (e.name === 'NotAllowedError' || e.code === 'sign_in' || e.code === 'daily_limit')) { free(); ui.state(e.code ? e.message : 'Allow the microphone for Genesis, then try again.', 'idle'); return; } }
    if (stopped) { if (call) call.stop(); free(); return; }
    if (!call) { free(); if (Speech) call = loop(ui); else ui.state('Voice chat is not supported in this browser. Try Chrome.', 'idle'); }
  }
  root.GenesisVoice = { start, speak, plain, hush: () => { if (synth) synth.cancel(); }, canSpeak: !!synth };
})(window);
