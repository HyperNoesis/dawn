// Talks to the official ACE-Step 1.5 Space (MIT) through Gradio's HTTP API. No imports, so it runs in Deno and Node.
// The Space has 50-odd inputs, so they are read from its own /info at run time: every input keeps the Space's
// default and only the few we care about are changed. If those few cannot be found, it stops instead of guessing.
export class SongError extends Error { constructor(code, message) { super(message); this.code = code; } }
const API = 'generation_wrapper';

export function buildInputs(params, o) {
  const set = [
    [/^(prompt|caption|music caption)\b/i, o.prompt, true],
    [/^lyrics\b/i, o.singing ? o.lyrics : '[Instrumental]', true],
    [/duration/i, o.seconds, true],
    [/batch[ _]?size/i, 1, false],
    [/audio format/i, 'mp3', false],
  ];
  const found = new Set();
  const data = params.map((p) => {
    const label = String(p.label || p.parameter_name || '').trim();
    const i = set.findIndex((s, n) => !found.has(n) && s[0].test(label));
    if (i >= 0) { found.add(i); return set[i][1]; }
    if ([p.label, p.parameter_name].includes('selected_model') && JSON.stringify(p.type || '').includes('acestep-v15-turbo')) return 'acestep-v15-turbo'; // lighter: more songs per day
    return p.parameter_has_default ? p.parameter_default : null;
  });
  if (set.some((s, n) => s[2] && !found.has(n))) throw new SongError('changed', 'The song maker has changed and needs an update.');
  return data;
}

/* The first audio file anywhere in the outputs. */
export function findAudio(v) {
  if (!v || typeof v !== 'object') return null;
  if (!Array.isArray(v) && (v.url || v.path) && /\.(mp3|flac|wav|ogg)(\?|$)/i.test(String(v.url || v.path))) return v;
  for (const x of Object.values(v)) { const hit = findAudio(x); if (hit) return hit; }
  return null;
}

async function events(res, onEvent) {
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = '', name = '';
  for (;;) {
    const { value, done } = await reader.read();
    buf += dec.decode(value || new Uint8Array(), { stream: !done });
    const lines = buf.split('\n'); buf = lines.pop();
    for (const line of lines) {
      if (line.startsWith('event:')) name = line.slice(6).trim();
      else if (line.startsWith('data:') && onEvent(name, line.slice(5).trim())) { reader.cancel().catch(() => {}); return; }
    }
    if (done) return;
  }
}

/* Gradio keeps hidden "state" inputs out of /info, but the request still needs a slot for each one, in order. */
export function padState(config, data) {
  const dep = (config.dependencies || []).find((d) => d.api_name === API);
  const state = new Set((config.components || []).filter((c) => c.type === 'state').map((c) => c.id));
  if (!dep || dep.inputs.filter((id) => !state.has(id)).length !== data.length) throw new SongError('changed', 'The song maker has changed and needs an update.');
  let n = 0;
  return dep.inputs.map((id) => (state.has(id) ? null : data[n++]));
}

export async function makeSong(o) {
  const f = o.fetch || fetch, base = o.base.replace(/\/+$/, '');
  const auth = o.token ? { Authorization: 'Bearer ' + o.token } : {};
  const info = await f(base + '/gradio_api/info', { headers: auth, signal: o.signal });
  if (!info.ok) throw new SongError('down', 'The song maker is asleep or busy. Try again in a minute.');
  const params = (await info.json())?.named_endpoints?.['/' + API]?.parameters;
  if (!params) throw new SongError('changed', 'The song maker has changed and needs an update.');
  const config = await f(base + '/config', { headers: auth, signal: o.signal });
  if (!config.ok) throw new SongError('down', 'The song maker is asleep or busy. Try again in a minute.');
  const data = padState(await config.json(), buildInputs(params, o));
  const start = await f(base + '/gradio_api/call/' + API, { method: 'POST', signal: o.signal, headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) });
  const id = start.ok ? (await start.json()).event_id : null;
  if (!id) throw new SongError('busy', 'The song maker is busy. Try again in a minute.');
  const stream = await f(base + '/gradio_api/call/' + API + '/' + encodeURIComponent(id), { headers: auth, signal: o.signal });
  if (!stream.ok) throw new SongError('busy', 'The song maker is busy. Try again in a minute.');
  let audio = null;
  await events(stream, (name, raw) => {
    if (name === 'error') return true;   /* Gradio sends no reason here, a used-up quota included */
    if (name === 'generating' || name === 'complete') { try { audio = findAudio(JSON.parse(raw)) || audio; } catch { /* partial */ } }
    return name === 'complete';
  });
  if (!audio) {
    throw new SongError('failed', "No song came back. The free daily limit may be used up, or the song maker is busy.");
  }
  // Always fetch from the Space itself, whatever host the reply names.
  const path = audio.url ? new URL(audio.url, base).pathname + new URL(audio.url, base).search : '/gradio_api/file=' + audio.path;
  const file = await f(base + path, { headers: auth, signal: o.signal });
  if (!file.ok) throw new SongError('failed', 'The song was made but could not be downloaded. Try again.');
  return await file.arrayBuffer();
}
