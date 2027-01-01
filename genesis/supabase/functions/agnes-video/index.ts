// Agnes image-to-video, owner only. {action:'start',prompt,image} -> {id}; {action:'poll',id} -> {status} or the MP4.
// Needs AGNES_API_KEY and OWNER_EMAIL (function secrets or ai_keys rows) and the video_slots migration.
const env = (n: string) => Deno.env.get(n) || '';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, apikey, x-client-info' };
const send = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const API = 'https://apihub.agnes-ai.com', MODEL = 'agnes-video-2.5-flash', BUCKET = 'agnes-frames';
const RATIOS = ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16']; // Agnes makes 16:9 unless told the shape
const service = () => { const k = env('SUPABASE_SERVICE_ROLE_KEY'); return { apikey: k, Authorization: 'Bearer ' + k }; };

async function setting(name: string) {
  if (env(name)) return env(name);
  const r = await fetch(`${env('SUPABASE_URL')}/rest/v1/ai_keys?select=value&name=eq.${name}`, { headers: service() });
  return r.ok ? String((await r.json())[0]?.value || '') : '';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return send(405, { error: 'POST only.' });
  try {
    const base = env('SUPABASE_URL');
    const headers = { apikey: env('SUPABASE_ANON_KEY'), Authorization: req.headers.get('authorization') || '', 'Content-Type': 'application/json' };
    const who = await fetch(base + '/auth/v1/user', { headers });
    if (!who.ok) return send(401, { error: 'Sign in first.' });
    const user = await who.json();
    const owner = (await setting('OWNER_EMAIL')).toLowerCase(), key = await setting('AGNES_API_KEY');
    if (!owner || !key) return send(503, { error: 'Video is not set up yet.' });
    if (String(user.email || '').toLowerCase() !== owner || !user.email_confirmed_at) return send(403, { error: 'Only the owner can use this.' });
    const b = await req.json(), agnes = { Authorization: 'Bearer ' + key };

    if (b.action === 'start') {
      const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(b.image || '')), prompt = String(b.prompt || '').trim().slice(0, 500);
      if (!m || !prompt || m[1].length > 2_000_000) return send(400, { error: 'Send a frame and a few words.' });
      const json = { ...service(), 'Content-Type': 'application/json' };
      await fetch(base + '/storage/v1/bucket', { method: 'POST', headers: json, body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }) });
      const path = `${BUCKET}/${user.id}/frame.jpg`;
      const up = await fetch(`${base}/storage/v1/object/${path}`, { method: 'POST', headers: { ...service(), 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)) });
      const sig = await fetch(`${base}/storage/v1/object/sign/${path}`, { method: 'POST', headers: json, body: JSON.stringify({ expiresIn: 3600 }) });
      if (!up.ok || !sig.ok) return send(502, { error: 'Could not store the frame.' });
      const slot = await fetch(base + '/rest/v1/rpc/claim_video_slot', { method: 'POST', headers, body: '{}' });
      if (!slot.ok) return send(429, { error: (await slot.json().catch(() => ({}))).message || 'Video limit check failed.' });
      const r = await fetch(API + '/v1/videos', { method: 'POST', headers: { ...agnes, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODEL, prompt, mode: 'keyframe', seconds: '5', size: '720P', aspect_ratio: RATIOS.includes(b.ratio) ? b.ratio : '16:9', first_frame: base + '/storage/v1' + (await sig.json()).signedURL }) });
      const j = await r.json().catch(() => ({})), id = j.video_id || j.task_id || j.id;
      if (!r.ok || !id) return send(502, { error: r.status === 503 ? 'Agnes queue is full. Try later.' : `Agnes refused the job (${r.status}).` });
      return send(200, { id });
    }

    const id = encodeURIComponent(String(b.id || ''));
    if (!id || id.length > 1000) return send(400, { error: 'Bad job.' });
    let r = await fetch(`${API}/agnesapi?video_id=${id}&model_name=${MODEL}`, { headers: agnes });
    if (!r.ok) r = await fetch(`${API}/v1/videos/${id}`, { headers: agnes });
    const j = await r.json().catch(() => ({}));
    if (j.status === 'failed') return send(502, { error: 'Agnes could not make this clip.' });
    if (j.status !== 'completed') return send(200, { status: j.status || 'waiting' });
    const url = [j.metadata?.url, j.url, j.video_url, j.remixed_from_video_id].find((u) => String(u).startsWith('https://'));
    const v = url ? await fetch(url) : null;
    if (!v || !v.ok) return send(502, { error: 'The clip could not be downloaded.' });
    return new Response(v.body, { headers: { ...cors, 'Content-Type': 'video/mp4' } });
  } catch (e) {
    console.error(e);
    return send(500, { error: 'Video failed.' });
  }
});
