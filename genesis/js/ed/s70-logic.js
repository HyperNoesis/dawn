/* Pure logic for the Studio+ panel (s70-frontier.js): composing music, sounds from words, effect-pack checking, history. No DOM here. */
(function (root) {
  'use strict';
  const SR = 44100;
  function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /* mood -> tempo, root note, chord steps (semitones, minor?), drum pattern over 16 steps */
  const MOODS = {
    calm: { name: 'Calm', bpm: 72, root: 57, prog: [[0, 1], [8, 0], [3, 0], [10, 0]], kick: '', snare: '', hat: '', arp: 2 },
    upbeat: { name: 'Upbeat', bpm: 118, root: 60, prog: [[0, 0], [7, 0], [9, 1], [5, 0]], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', arp: 2 },
    cinematic: { name: 'Cinematic', bpm: 84, root: 50, prog: [[0, 1], [8, 0], [5, 1], [7, 0]], kick: 'x.......x.x.....', snare: '........x.......', hat: '', arp: 4 },
    lofi: { name: 'Lo-fi', bpm: 80, root: 53, prog: [[2, 1], [7, 0], [0, 0], [9, 1]], kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', arp: 4 },
    afro: { name: 'Afro pop', bpm: 104, root: 55, prog: [[0, 1], [5, 1], [8, 0], [7, 0]], kick: 'x..x..x.x..x..x.', snare: '...x..x....x..x.', hat: 'x.xxx.xxx.xxx.xx', arp: 2 }
  };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function compose(mood, seconds, seed) {
    const M = MOODS[mood] || MOODS.calm, R = rng(seed), dur = Math.max(5, Math.min(90, Number(seconds) || 20)), n = Math.floor(dur * SR), out = new Float32Array(n);
    const step = 60 / M.bpm / 4, bar = step * 16;
    const add = (at, len, fn) => { const s = Math.floor(at * SR), e = Math.min(n, s + Math.floor(len * SR)); for (let i = s; i < e; i++) out[i] += fn((i - s) / SR); };
    const tone = (at, len, f, g, att, rel, h) => add(at, len, (t) => g * Math.min(1, t / att) * Math.min(1, (len - t) / rel) * (Math.sin(6.2831853 * f * t) + h * Math.sin(12.566371 * f * t)));
    const motif = Array.from({ length: 8 }, () => Math.floor(R() * 4));
    for (let b = 0, t0 = 0; t0 < dur; b++, t0 = b * bar) {
      const [off, minor] = M.prog[b % M.prog.length], base = M.root + off, chord = [0, minor ? 3 : 4, 7, 12];
      chord.slice(0, 3).forEach((c) => tone(t0, bar, hz(base + c), 0.07, 0.25, 0.4, 0.2));
      for (let k = 0; k < 4; k++) tone(t0 + k * step * 4, step * 3.6, hz(base - 24 + (k === 3 && R() < 0.5 ? 7 : 0)), 0.2, 0.01, 0.08, 0.3);
      for (let k = 0; k < 16; k += M.arp) if (R() < 0.8) tone(t0 + k * step, step * M.arp * 0.95, hz(base + 12 + chord[(motif[(k / M.arp) % 8] + (b % 2)) % 4]), 0.08, 0.005, step * M.arp * 0.7, 0.35);
      for (let k = 0; k < 16; k++) {
        const at = t0 + k * step;
        if (M.kick[k] === 'x') add(at, 0.22, (t) => 0.5 * Math.sin(6.2831853 * (50 * t + 2.2 * (1 - Math.exp(-t * 30)))) * Math.exp(-t / 0.07));
        if (M.snare[k] === 'x') add(at, 0.16, (t) => 0.16 * (R() * 2 - 1) * Math.exp(-t / 0.04));
        if (M.hat[k] === 'x') add(at, 0.05, (t) => 0.06 * (R() * 2 - 1) * Math.exp(-t / 0.01));
      }
    }
    let peak = 1e-4; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
    const g = 0.85 / peak, fade = Math.min(n, SR * 1.5);
    for (let i = 0; i < n; i++) out[i] *= g * Math.min(1, i / 400) * Math.min(1, (n - i) / fade);
    return out;
  }
  /* "big deep boom" -> which built-in effect, how much lower or higher, how much longer, echo */
  const WORDS = { whoosh: 'swoosh swipe wind pass transition fly', pop: 'pop bubble plop', ding: 'ding bell chime correct success', click: 'click tap button type', riser: 'rise riser build tension suspense', impact: 'boom impact hit punch slam explosion thud drum', notification: 'notification message alert phone', laser: 'laser zap beam shoot scifi', applause: 'applause clap cheer crowd', heartbeat: 'heart heartbeat pulse' };
  function plan(text) {
    const w = String(text || '').toLowerCase().match(/[a-z]+/g) || [];
    const name = Object.keys(WORDS).find((k) => w.some((x) => WORDS[k].split(' ').some((y) => x === y || x === y + 's' || x === y + 'ing')));
    if (!name) return null;
    const has = (s) => w.some((x) => s.split(' ').includes(x));
    return { name, rate: has('deep low big huge heavy dark') ? 0.65 : has('high small tiny light bright') ? 1.5 : has('slow long') ? 0.8 : has('fast quick short') ? 1.3 : 1, echo: has('echo cave hall distant') };
  }
  function shape(samples, p) {
    const n = Math.floor(samples.length / p.rate), tail = p.echo ? Math.floor(SR * 0.9) : 0, o = new Float32Array(n + tail);
    for (let i = 0; i < n; i++) { const x = i * p.rate, j = Math.floor(x); o[i] = samples[j] + ((samples[j + 1] || 0) - samples[j]) * (x - j); }
    if (p.echo) { const d = Math.floor(SR * 0.22); for (let i = d; i < o.length; i++) o[i] += o[i - d] * 0.4; }
    return o;
  }
  /* A community effect is one GLSL function. A shader cannot reach the network, files or the page; loops are refused so it cannot freeze the graphics chip. */
  function checkPack(json) {
    let p; try { p = typeof json === 'string' ? JSON.parse(json) : json; } catch (_) { throw new Error('That file is not an effect pack.'); }
    if (!p || !Array.isArray(p.effects) || !p.effects.length) throw new Error('That file has no effects in it.');
    return p.effects.slice(0, 30).map((e) => {
      const id = String(e.id || '').toLowerCase(), code = String(e.code || '');
      if (!/^[a-z0-9]{2,24}$/.test(id)) throw new Error('An effect has a bad id.');
      if (code.length > 4000 || !/vec4\s+fx\s*\(\s*vec2\s+\w+\s*\)/.test(code)) throw new Error('Effect "' + id + '" needs one vec4 fx(vec2 uv) function.');
      if (/\b(for|while|do|goto)\b|#|\\/.test(code)) throw new Error('Effect "' + id + '" uses loops or directives, which packs may not.');
      return ['pack' + id, String(e.name || id).slice(0, 40), 'Community', null, null, code];
    });
  }
  /* F618: one line per burst of edits */
  function summary(p) { let clips = 0, len = 0; (p.tracks || []).forEach((t) => t.clips.forEach((c) => { clips++; len = Math.max(len, c.start + c.dur); })); return { clips, len: Math.round(len * 10) / 10 }; }
  function record(p, now, who, note) {
    const s = summary(p), log = p.log || (p.log = []), last = log[log.length - 1];
    if (!note && last && last.auto && now - last.at < 120000) { last.at = now; last.clips = s.clips; last.len = s.len; return log; }
    log.push({ at: now, who: who || 'You', what: note || 'Edited', auto: !note, clips: s.clips, len: s.len });
    if (log.length > 100) log.splice(0, log.length - 100);
    return log;
  }
  function ics(title, note, when) {
    const d = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''), esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Genesis//Post reminder//EN', 'BEGIN:VEVENT', 'UID:' + when + '@genesis', 'DTSTAMP:' + d(Date.now()), 'DTSTART:' + d(when), 'DTEND:' + d(when + 900000),
      'SUMMARY:' + esc('Post: ' + title), 'DESCRIPTION:' + esc(note), 'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Time to post ' + title), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  }
  const api = { SR, MOODS, compose, plan, shape, checkPack, record, summary, ics };
  root.EdFrontierLogic = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
