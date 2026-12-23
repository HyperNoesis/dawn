'use strict';
// Free-tier model chain (all OpenAI-compatible): Cloudflare -> Gemini -> Groq. Keys are server env vars only:
// CF_ACCOUNT_ID + CF_API_TOKEN, GEMINI_API_KEY, GROQ_API_KEY. Models can be changed with the *_MODEL variables.
const cooling = new Map();   // provider name -> time it may be tried again
function providers(env) {
  const list = [];
  if (env.CF_ACCOUNT_ID && env.CF_API_TOKEN) list.push({ name: 'cloudflare', key: env.CF_API_TOKEN, url: 'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(env.CF_ACCOUNT_ID) + '/ai/v1/chat/completions', model: env.CF_TEXT_MODEL || '@cf/zai-org/glm-4.7-flash' });
  if (env.GEMINI_API_KEY) list.push({ name: 'gemini', key: env.GEMINI_API_KEY, url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: env.GEMINI_MODEL || 'gemini-3.5-flash-lite' });
  if (env.GROQ_API_KEY) list.push({ name: 'groq', key: env.GROQ_API_KEY, url: 'https://api.groq.com/openai/v1/chat/completions', model: env.GROQ_MODEL || 'openai/gpt-oss-120b' });
  return list;
}
async function callFree(o, env, f) {
  env = env || process.env; f = f || fetch;
  let last = 503;
  for (const p of providers(env)) {
    if ((cooling.get(p.name) || 0) > Date.now()) { last = 429; continue; }
    try {
      const r = await f(p.url, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { Authorization: 'Bearer ' + p.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: p.model, max_tokens: o.max_tokens, messages: [{ role: 'system', content: o.system }].concat(o.messages) }) });
      if (!r.ok) { last = r.status; cooling.set(p.name, Date.now() + (r.status === 429 ? 60000 : 15000)); console.error('ai-free:', p.name, r.status); continue; }
      const j = await r.json(), c = j.choices && j.choices[0], text = c && c.message && c.message.content;
      if (!text) { console.error('ai-free:', p.name, 'empty reply'); continue; }
      return { text, free: true, provider: p.name, model: p.model, stop: c.finish_reason === 'length' ? 'max_tokens' : 'end', usage: { input_tokens: (j.usage || {}).prompt_tokens, output_tokens: (j.usage || {}).completion_tokens } };
    } catch (e) { last = 504; cooling.set(p.name, Date.now() + 15000); console.error('ai-free:', p.name, e.message); }
  }
  throw Object.assign(new Error('all free providers unavailable'), { status: last === 429 ? 429 : 503 });
}
module.exports = { callFree, providers };
