// Genesis "Make a song": text to music with ACE-Step 1.5 on the model team's public Space. The Hugging Face token stays here.
// Switch it on: add a free "Read" token as the secret HF_TOKEN (Edge Functions > Secrets), or a row in ai_keys.
// The free GPU time on that token is shared by everyone who uses the app.
import { makeSong, SongError } from './space.mjs';

const env = (k: string) => Deno.env.get(k) || '';
const ORIGINS = (env('AI_ALLOWED_ORIGINS') || 'https://genesis-ultramatte-test.onrender.com,https://genesis-studio.onrender.com,https://hypernoesis.github.io,https://localhost,capacitor://localhost,http://localhost:8765').split(',');
const SPACE = env('MUSIC_SPACE_URL') || 'https://ace-music-ace-step-v1-5.hf.space';
const DAILY = Number(env('AI_DAILY_LIMIT') || 50);

async function token() {
  if (env('HF_TOKEN')) return env('HF_TOKEN');
  const k = env('SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(env('SUPABASE_URL') + '/rest/v1/ai_keys?select=value&name=eq.HF_TOKEN', { headers: { apikey: k, Authorization: 'Bearer ' + k } });
  return r.ok ? String((await r.json())[0]?.value || '') : '';
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || '';
  const h: Record<string, string> = { 'Access-Control-Allow-Headers': 'Authorization, Content-Type, apikey', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', Vary: 'Origin' };
  if (ORIGINS.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  const send = (code: number, body: unknown) => new Response(JSON.stringify(body), { status: code, headers: { ...h, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (origin && !ORIGINS.includes(origin)) return send(403, { ok: false, error: 'Origin not allowed.' });
  const hf = await token();
  if (req.method === 'GET') return send(200, { ok: true, ready: !!hf });
  if (req.method !== 'POST') return send(405, { ok: false, error: 'Not allowed.' });

  const headers = { apikey: env('SUPABASE_ANON_KEY'), Authorization: req.headers.get('authorization') || '', 'Content-Type': 'application/json' };
  const who = await fetch(env('SUPABASE_URL') + '/auth/v1/user', { headers });
  if (!who.ok) return send(401, { ok: false, code: 'sign_in', error: 'Sign in to make songs.' });
  if (!hf) return send(503, { ok: false, code: 'not_ready', error: 'Song making is not switched on yet.' });

  let b: any; try { b = JSON.parse((await req.text()).slice(0, 8000)); } catch { return send(400, { ok: false, error: 'Bad request.' }); }
  const prompt = String(b.prompt || '').trim().slice(0, 500), lyrics = String(b.lyrics || '').trim().slice(0, 2000);
  const singing = !!b.singing, seconds = Math.round(Math.min(180, Math.max(10, Number(b.seconds) || 30)));
  if (!prompt) return send(400, { ok: false, error: 'Describe the music first.' });
  if (singing && !lyrics) return send(400, { ok: false, error: 'Write a few lines to be sung.' });

  const used = await (await fetch(env('SUPABASE_URL') + '/rest/v1/rpc/bump_ai_usage', { method: 'POST', headers, body: '{}' })).json();
  if (typeof used !== 'number') return send(503, { ok: false, error: 'Song making is not available right now.' });
  if (used > DAILY) return send(429, { ok: false, code: 'daily_limit', error: "You have used today's AI requests. They come back tomorrow." });

  try {
    const audio = await makeSong({ base: SPACE, token: hf, prompt, lyrics, singing, seconds, signal: AbortSignal.timeout(140000) });
    return new Response(audio, { headers: { ...h, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('song', String(e));
    if (e instanceof SongError) return send(503, { ok: false, code: e.code, error: e.message });
    return send(503, { ok: false, code: 'busy', error: 'The song took too long. Try a shorter one.' });
  }
});
