/* Send an export to a review link, or a copy of the project to a team's files. Uses the signed-in account. */
(function (root) {
  'use strict';
  const U = root.EdUI; if (!U) return;
  const S = U.S, h = U.h, toast = U.toast;
  async function account() {
    const cfg = (root.VS && root.VS.config) || {}; if (!root.supabase || !cfg.supabaseUrl) throw new Error('Online accounts are not set up.');
    const sb = root.__gsSb || (root.__gsSb = root.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey));
    const { data } = await sb.auth.getSession(), me = data && data.session && data.session.user;
    if (!me) throw new Error('Sign in first.'); return { sb, me };
  }
  async function review(blob, title) {
    if (blob.size > 52428800) throw new Error('This video is over 50 MB. Export at a lower quality.');
    const { sb, me } = await account(), type = blob.type.split(';')[0], path = me.id + '/' + crypto.randomUUID() + (type === 'video/mp4' ? '.mp4' : '.webm');
    const up = await sb.storage.from('reviews').upload(path, blob, { contentType: type }); if (up.error) throw up.error;
    const r = await sb.from('review_links').insert({ title: String(title || 'My video').slice(0, 120), path }).select('id').single();
    if (r.error) { await sb.storage.from('reviews').remove([path]); throw r.error; }
    return new URL('review.html?r=' + r.data.id, location.href).href;
  }
  function reviewButton(blob) {
    let link = null; const b = h('button', { class: 'btn', 'data-act': 'review-link', onclick: async () => {
      if (link) { navigator.clipboard.writeText(link).then(() => toast('Link copied'), () => toast(link)); return; }
      b.disabled = true; b.textContent = 'Uploading\u2026';
      try { link = await review(blob, S.p.name); b.textContent = 'Copy review link'; } catch (e) { toast(e.message || 'Could not make the link'); b.textContent = 'Get review link'; }
      b.disabled = false;
    } }, 'Get review link');
    return b;
  }
  async function sendProject() {
    try {
      const { sb } = await account(), t = await sb.from('teams').select('id,name').order('created_at'); if (t.error) throw t.error;
      if (!t.data.length) { toast('Create a team first, on the Teams page.'); return; }
      const note = h('p', { class: 'mut' }, 'Viewers cannot add files. The limit is 20 MB.');
      const m = U.modal([h('h3', null, 'Send a copy to a team'), note, h('div', { class: 'chips' }, t.data.map((team) => h('button', { class: 'chip', onclick: async () => {
        note.textContent = 'Packing and uploading\u2026';
        try {
          const items = []; for (const id of Object.keys(S.p.assets)) { const rec = await U.Store.getMedia(id); if (!rec || !rec.blob) throw new Error('Some media is missing from this device.'); items.push({ id, blob: rec.blob, name: S.p.assets[id].name }); }
          const file = root.EdBundle.pack(S.p, items); if (file.size > 20971520) throw new Error('This project is over 20 MB.');
          const up = await sb.storage.from('team').upload(team.id + '/' + root.EdBundle.slug(S.p.name) + '-' + Date.now() + '.genp', file, { contentType: 'application/octet-stream' }); if (up.error) throw up.error;
          m.close(); toast('Sent to ' + team.name + '. Teammates download it, then use Import.');
        } catch (e) { note.textContent = e.message || 'Could not send'; }
      } }, team.name))), h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'))]);
    } catch (e) { toast(e.message || 'Could not reach your teams'); }
  }
  const teamButton = () => h('button', { class: 'btn', 'data-act': 'team-send', onclick: sendProject }, 'Send project to team');
  root.EdTeamShare = { review, reviewButton, teamButton, sendProject };
})(typeof window !== 'undefined' ? window : globalThis);
