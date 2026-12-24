/* Rejuvini's abilities: point at buttons, act after one tap, remember across devices, and coach before you record. */
(function (root) {
  'use strict';
  const d = root.document;
  const ROOMS = { 'moody-blue-backdrop': 'Ocean Lounge', 'podcast-studio': 'Walnut Studio', 'corporate-office': 'City Penthouse', newsroom: 'World News', classroom: 'Grand Library', outdoor: 'Island Beach', 'interview-studio': 'Summit Lounge', 'concrete-studio': 'Star Cockpit', 'broadcast-wall': 'Ancient Forest', 'brick-podcast-room': 'Spaceship Deck', 'color-backdrop-studio': 'Desert Night', 'gear-room': 'Beach House' };
  const PAGES = { home: 'home.html', studio: 'studio.html', editor: 'editor-pro.html', create: 'image.html', library: 'library.html', me: 'me.html', call: 'call.html', settings: 'settings.html' };
  const RULES = ' You can act. When it helps, end your reply with ONE block: ```do\n{...}\n``` using only these keys. "point":"exact visible label" highlights that control (use when asked where or how to do something on this screen). "room":"id" and/or "script":"full teleprompter text" sets up the Studio after the person taps to confirm; room ids: ' + Object.entries(ROOMS).map(([k, v]) => k + '=' + v).join(', ') + '. "open":"' + Object.keys(PAGES).join('|') + '" offers to open a screen. "remember":"short fact" saves a lasting preference or fact the person told you about themselves; never health, money or other private matters unless they ask you to. Never say it is done before they confirm. No block for ordinary chat.';

  /* reply -> words to show, and a checked action (or null) */
  function split(raw) {
    let action = null;
    const text = String(raw || '').replace(/```do\s*([\s\S]*?)(```|$)/g, (_, body) => {
      try {
        const j = JSON.parse(body.trim()), a = {};
        ['point', 'script', 'remember'].forEach((k) => { if (typeof j[k] === 'string' && j[k].trim()) a[k] = j[k].trim().slice(0, k === 'script' ? 4000 : 160); });
        if (Object.prototype.hasOwnProperty.call(ROOMS, j.room)) a.room = j.room;
        if (Object.prototype.hasOwnProperty.call(PAGES, j.open)) a.open = j.open;
        if (Object.keys(a).length) action = a;
      } catch (_e) { /* a broken block is dropped */ }
      return '';
    }).trim();
    return { text: text || (action ? 'Here you go.' : ''), action };
  }

  /* ---- memory and chats: kept on the phone, synced to the person's own private row ---- */
  const CHATS = 'genesis.ai.chats.v1', MEM = 'rejuvini.memory.v1', GONE = 'rejuvini.gone.v1', OWNER = 'rejuvini.owner.v1', SYNC = 'rejuvini.sync.v1';
  const get = (k, f) => { try { const v = JSON.parse(root.localStorage.getItem(k)); return v == null ? f : v; } catch (_) { return f; } };
  const set = (k, v) => { try { root.localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* full or private mode */ } };
  function merge(a, b) {
    const gone = Array.from(new Set([...(a.gone || []), ...(b.gone || [])])).slice(-300);
    const byId = new Map();
    [...(b.chats || []), ...(a.chats || [])].forEach((c) => { const old = byId.get(c.id); if (!old || (c.u || 0) >= (old.u || 0)) byId.set(c.id, c); });
    const chats = [...byId.values()].filter((c) => !gone.includes(c.id)).sort((x, y) => (y.u || y.id) - (x.u || x.id)).slice(0, 30);
    const memory = Array.from(new Set([...(b.memory || []), ...(a.memory || [])])).filter((m) => !gone.includes(m)).slice(-40);
    while (chats.length > 1 && JSON.stringify(chats).length > 900000) chats.pop();
    return { chats, memory, gone };
  }
  const local = () => ({ chats: get(CHATS, []), memory: get(MEM, []), gone: get(GONE, []) });
  const keep = (x) => { set(CHATS, x.chats); set(MEM, x.memory); set(GONE, x.gone); };
  let running = null, again = false;
  async function syncOnce() {
    const V = root.VS || {}, c = V.config || {};
    if (get(SYNC, 1) === 0 || !c.supabaseUrl || !V.auth || !V.auth.getAccessToken) return;
    const token = await V.auth.getAccessToken(); if (!token) return;
    let uid = ''; try { uid = JSON.parse(root.atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || ''; } catch (_) { return; }
    /* someone else signed in on this phone: their account must not receive the previous person's chats */
    const owner = get(OWNER, ''); if (owner && owner !== uid) keep({ chats: [], memory: [], gone: [] });
    set(OWNER, uid);
    const url = c.supabaseUrl + '/rest/v1/rejuvini_data', headers = { apikey: c.supabaseAnonKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    const r = await root.fetch(url + '?select=data&user_id=eq.' + encodeURIComponent(uid), { headers, cache: 'no-store' });
    if (!r.ok) return;
    const all = merge(local(), ((await r.json())[0] || {}).data || {});
    keep(all);
    await root.fetch(url + '?on_conflict=user_id', { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: uid, data: all, updated_at: new Date().toISOString() }) });
  }
  function sync() {
    if (running) { again = true; return running; }
    running = syncOnce().catch(() => {}).then(() => { running = null; if (again) { again = false; sync(); } });
    return running;
  }
  const memory = () => get(MEM, []);
  function remember(fact) { set(GONE, get(GONE, []).filter((x) => x !== fact)); set(MEM, [...memory().filter((m) => m !== fact), fact].slice(-40)); sync(); }
  function forget(key) { set(GONE, [...get(GONE, []), key].slice(-300)); set(MEM, memory().filter((m) => m !== key)); sync(); }
  const syncOn = (v) => { if (v === undefined) return get(SYNC, 1) !== 0; set(SYNC, v ? 1 : 0); if (v) sync(); return v; };

  /* ---- point: ring the control with that label ---- */
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function find(label) {
    const want = norm(label); if (!want) return null;
    let best = null, score = 0;
    d.querySelectorAll('button,a[href],[role=tab],label,select,input').forEach((n) => {
      if (n.closest('.ga') || !n.getClientRects().length) return;
      const t = norm(n.getAttribute('aria-label') || n.textContent || n.placeholder); if (!t) return;
      const s = t === want ? 3 : t.startsWith(want) ? 2 : (' ' + t + ' ').includes(' ' + want + ' ') ? 1 : 0;
      if (s > score) { best = n; score = s; }
    });
    return best;
  }
  function point(label) {
    const n = find(label); if (!n) return false;
    n.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    root.setTimeout(() => {
      d.querySelectorAll('.rj-ring').forEach((x) => x.remove());
      const r = n.getBoundingClientRect(), ring = d.createElement('div'); ring.className = 'rj-ring'; ring.setAttribute('aria-hidden', 'true');
      Object.assign(ring.style, { position: 'fixed', left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px', border: '3px solid #B9A8FF', borderRadius: '16px', boxShadow: '0 0 0 9999px rgba(5,4,14,.55),0 0 24px #8F7BFF', pointerEvents: 'none', zIndex: 2147483000 });
      d.body.append(ring);
      const off = () => ring.remove(); root.setTimeout(off, 4500); d.addEventListener('pointerdown', off, { once: true, capture: true });
    }, 450);
    return true;
  }

  /* ---- act: room and script go to the Studio, now or when it opens ---- */
  const JOB = 'rejuvini.studio.v1';
  function writeScript(text) {
    const ta = d.getElementById('prompterScript'); if (!ta) return false;
    ta.value = text; ta.dispatchEvent(new Event('input', { bubbles: true }));
    const show = d.getElementById('prompterShow'); if (show && !show.checked) show.click();
    return true;
  }
  function setUp(a) {
    if (a.script) set(JOB, { script: a.script, at: Date.now() });
    root.location.href = 'studio.html' + (a.room ? '?env=' + encodeURIComponent(a.room) : '');
  }
  const job = get(JOB, null);
  if (job && d.getElementById('prompterScript')) root.setTimeout(() => { if (Date.now() - job.at < 600000) writeScript(job.script); try { root.localStorage.removeItem(JOB); } catch (_) { /* private mode */ } }, 2500);

  /* ---- coach: measure the light on the phone and hand back one frame for framing advice ---- */
  function light(px, w, h) {
    let all = 0, mid = 0, midN = 0, left = 0, right = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, l = 0.21 * px[i] + 0.72 * px[i + 1] + 0.07 * px[i + 2];
      all += l; if (x < w / 2) left += l; else right += l;
      if (x > w * 0.3 && x < w * 0.7 && y > h * 0.15 && y < h * 0.7) { mid += l; midN++; }
    }
    const n = w * h, mean = all / n, centre = mid / midN, edge = (all - mid) / (n - midN), side = (left - right) / (n / 2), out = [];
    if (mean < 70) out.push('It is dark. Face a window or a lamp.'); else if (mean > 190) out.push('It is very bright. Step back from the light.');
    if (edge - centre > 35) out.push('The light is behind you. Turn so it falls on your face.');
    if (Math.abs(side) > 35) out.push('Your ' + (side > 0 ? 'right' : 'left') + ' side of the picture is darker. Turn a little or add a second light.');
    return out.length ? out : ['Light looks good.'];
  }
  function coach() {
    const v = d.getElementById('video'); if (!v || !v.videoWidth) return null;
    const small = d.createElement('canvas'); small.width = 64; small.height = 64; const s = small.getContext('2d', { willReadFrequently: true }); s.drawImage(v, 0, 0, 64, 64);
    const k = Math.min(1, 768 / Math.max(v.videoWidth, v.videoHeight)), big = d.createElement('canvas'); big.width = Math.round(v.videoWidth * k); big.height = Math.round(v.videoHeight * k); big.getContext('2d').drawImage(v, 0, 0, big.width, big.height);
    return { notes: light(s.getImageData(0, 0, 64, 64).data, 64, 64), image: big.toDataURL('image/jpeg', 0.75).split(',')[1] };
  }

  root.RejuviniPowers = { RULES, ROOMS, PAGES, split, merge, light, sync, syncOn, memory, remember, forget, point, setUp, writeScript, coach };
  if (typeof module !== 'undefined') module.exports = root.RejuviniPowers;
})(typeof window !== 'undefined' ? window : globalThis);
