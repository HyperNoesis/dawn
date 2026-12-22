/* First-run onboarding on Home (Constitution journey A). 3 short steps, ends in the first recording.
   Shows once. Key g_onboarded is the same one the old privacy note used, so people who already dismissed it never see this.
   Nothing here starts the camera: Studio does that only when the person presses Start. */
(function () {
  'use strict';
  const KEY = 'g_onboarded';
  try { if (localStorage.getItem(KEY) === '1') return; } catch (e) {}

  const css = '' +
    '#frDlg{border:1px solid var(--g-border);border-radius:16px;padding:0;max-width:440px;width:calc(100% - 24px);background:var(--g-panel);color:var(--g-text)}' +
    '#frDlg::backdrop{background:rgba(0,0,0,.6)}' +
    '#frDlg .fr-in{padding:22px 20px 18px;display:grid;gap:14px}' +
    '#frDlg h2{margin:0;font-size:1.25rem}' +
    '#frDlg p{margin:0;line-height:1.5;opacity:.88}' +
    '#frDlg .fr-step{font-size:.8rem;opacity:.7}' +
    '#frDlg .fr-dots{display:flex;gap:6px}' +
    '#frDlg .fr-dots i{height:4px;flex:1;border-radius:6px;background:rgba(128,128,128,.35)}' +
    '#frDlg .fr-dots i.on{background:var(--g-key)}' +
    '#frDlg ul{margin:0;padding-left:18px;display:grid;gap:8px;line-height:1.45}' +
    '#frDlg .fr-rooms{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
    '#frDlg .fr-room{min-height:44px;border:2px solid transparent;border-radius:10px;padding:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;overflow:hidden;display:block}' +
    '#frDlg .fr-room[aria-pressed="true"]{border-color:var(--g-key)}' +
    '#frDlg .fr-th{display:block;aspect-ratio:16/10;background-size:cover;background-position:center;border-radius:10px 10px 0 0}' +
    '#frDlg .fr-nm{display:block;padding:8px 10px;font-size:.9rem}' +
    '#frDlg .fr-row{display:flex;gap:10px;justify-content:space-between;align-items:center;flex-wrap:wrap}' +
    '#frDlg .g-btn{min-height:44px}' +
    '#frDlg .fr-skip{background:none;border:0;color:inherit;opacity:.75;font:inherit;min-height:44px;padding:0 6px;cursor:pointer;text-decoration:underline}';

  function mount() {
    if (document.getElementById('frDlg') || typeof HTMLDialogElement === 'undefined') return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const dlg = document.createElement('dialog');
    dlg.id = 'frDlg'; dlg.setAttribute('aria-labelledby', 'frTitle');
    document.body.appendChild(dlg);

    let step = 0, envId = '', rooms = [];
    const done = () => { try { localStorage.setItem(KEY, '1'); } catch (e) {} };
    const finish = (go) => {
      done(); dlg.close(); dlg.remove();
      if (go) location.href = 'studio.html?' + (envId ? 'env=' + encodeURIComponent(envId) + '&' : '') + 'action=start';
    };

    const dots = () => '<div class="fr-dots" aria-hidden="true">' + [0, 1, 2].map((i) => '<i class="' + (i <= step ? 'on' : '') + '"></i>').join('') + '</div>';
    const head = (t) => dots() + '<div class="fr-step">Step ' + (step + 1) + ' of 3</div><h2 id="frTitle" tabindex="-1">' + t + '</h2>';

    function render() {
      let body = '';
      if (step === 0) {
        body = head('Make a studio-looking video from your phone') +
          '<p>Pick a room, find your frame and press record. Genesis removes your background and places you in the room.</p>' +
          '<p><b>Private by default.</b> The camera and mic start only when you press Start. Nothing is uploaded unless you go live.</p>' +
          '<div class="fr-row"><button type="button" class="fr-skip" id="frSkip">Skip</button><button type="button" class="g-btn g-btn--primary" id="frNext">Next</button></div>';
      } else if (step === 1) {
        const grid = rooms.length
          ? '<div class="fr-rooms" role="group" aria-label="Choose a room">' + rooms.map((r) => '<button type="button" class="fr-room" data-id="' + r.id + '" aria-pressed="' + (r.id === envId) + '"><span class="fr-th" style="' + r.style + '"></span><span class="fr-nm"></span></button>').join('') + '</div>'
          : '<p>You can pick a room inside Studio.</p>';
        body = head('Pick a room to start with') + '<p>You can change it any time.</p>' + grid +
          '<div class="fr-row"><button type="button" class="g-btn g-btn--secondary" id="frBack">Back</button><button type="button" class="fr-skip" id="frNow">Record now</button><button type="button" class="g-btn g-btn--primary" id="frNext">Next</button></div>';
      } else {
        body = head('Three things for a better first take') +
          '<ul><li><b>Face the light.</b> A window in front of you beats a lamp behind you.</li><li><b>Hold the phone at eye level</b> and keep it still.</li><li><b>Fit me in frame</b> and <b>Smart light</b> are in Studio if the framing or brightness looks off.</li></ul>' +
          '<div class="fr-row"><button type="button" class="g-btn g-btn--secondary" id="frBack">Back</button><button type="button" class="g-btn g-btn--primary" id="frGo">Start my first recording</button></div>';
      }
      dlg.innerHTML = '<div class="fr-in">' + body + '</div>';
      dlg.querySelectorAll('.fr-room').forEach((b) => {
        const r = rooms.find((x) => x.id === b.dataset.id); b.querySelector('.fr-nm').textContent = r ? r.name : '';
        b.addEventListener('click', () => { envId = b.dataset.id; dlg.querySelectorAll('.fr-room').forEach((c) => c.setAttribute('aria-pressed', String(c === b))); });
      });
      const on = (id, fn) => { const el = dlg.querySelector('#' + id); if (el) el.addEventListener('click', fn); };
      on('frNext', () => { step++; render(); });
      on('frBack', () => { step--; render(); });
      on('frSkip', () => finish(false));
      on('frGo', () => finish(true));
      on('frNow', () => finish(true));
      const t = dlg.querySelector('#frTitle'); if (t) t.focus();
    }

    // Rooms come from the same provider Home uses; if it is unavailable the room step just points to Studio.
    const load = async () => {
      try {
        if (window.VS && VS.StaticEnvironmentProvider) {
          const p = new VS.StaticEnvironmentProvider();
          await p.hydrateFromStorage();
          const all = p.list().filter((e) => e.type !== 'image');
          const pick = all.filter((e) => /premium/.test(e.id)).concat(all).filter((e, i, a) => a.indexOf(e) === i).slice(0, 4);
          rooms = pick.map((e) => ({ id: e.id, name: e.name, style: p.getPreviewStyle(e.id) }));
          if (rooms[0]) envId = rooms[0].id;
        }
      } catch (e) { rooms = []; }
    };
    load().then(() => { render(); try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } });
    // Escape closes for now without marking it done, so it comes back next visit; Skip is the explicit "not again".
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
