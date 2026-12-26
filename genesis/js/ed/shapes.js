/* Shapes (aspect ratios): picked by looking at them, the picture always fills the frame, wide shapes can be watched sideways full screen. */
(function (root) {
  'use strict';
  const d = root.document;
  const GROUPS = [['Phone', ['9:16', '9:19.5', '9:20', '9:21', '10:16', '3:5', '1:2']], ['Feed and photo', ['4:5', '1:1', '3:4', '2:3', '5:7', '5:4', '4:3', '3:2', '11:14', '17:22', '210:297']],
    ['Wide', ['16:9', '16:10', '5:3', '1.75:1', '1.91:1', '2:1', '19.5:9', '20:9', '3:1', '4:1', '32:9']], ['Cinema', ['1.37:1', '1.43:1', '1.66:1', '1.85:1', '1.9:1', '2.2:1', '21:9', '2.35:1', '2.39:1', '2.4:1', '2.55:1', '2.76:1']]];
  const css = d.createElement('style');
  css.textContent = '.shp h4{margin:18px 0 10px;font-size:13px;opacity:.7}.shp-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px}' +
    '.shp button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 4px;border:1.5px solid #8883;border-radius:16px;background:none;color:inherit;font:600 13px system-ui,sans-serif}' +
    '.shp button.on{border-color:#F5C66B;background:#F5C66B1f}.shp .box{display:flex;align-items:center;justify-content:center;width:64px;height:64px}.shp i{display:block;border:2px solid currentColor;border-radius:4px}' +
    '.shp small{font:11px system-ui,sans-serif;opacity:.65;text-align:center}' +
    '.shp-full{position:fixed;inset:0;z-index:100000;background:#000;touch-action:none;cursor:pointer}.shp-full canvas{position:absolute;left:50%;top:50%}' +
    '.shp-full button{position:absolute;border:0;border-radius:50%;background:#0008;color:#fff;display:flex;align-items:center;justify-content:center;padding:0}.shp-full .pl{left:50%;top:50%;transform:translate(-50%,-50%);width:84px;height:84px}' +
    '.shp-full .x{left:12px;top:calc(12px + env(safe-area-inset-top,0px));width:44px;height:44px;font-size:24px}.shp-full.on button{display:none}';
  d.head.appendChild(css);

  function grid(current, pick) {
    const M = root.EdModel, U = root.EdUI, h = U.h;
    return h('div', { class: 'shp' }, GROUPS.map(([title, ids]) => h('div', null, h('h4', null, title), h('div', { class: 'shp-g' }, ids.map((id) => {
      const r = M.ratioOf(id), k = 60 / Math.max(r.w, r.h);
      return h('button', { type: 'button', class: id === current ? 'on' : '', 'data-ratio': id, 'aria-pressed': String(id === current), onclick: () => pick(id) },
        h('span', { class: 'box' }, h('i', { style: 'width:' + Math.round(r.w * k) + 'px;height:' + Math.round(r.h * k) + 'px' })), id, h('small', null, r.n));
    })))));
  }
  /* Choosing a shape means "fill it": no blurred padding, every main-track picture covers the frame. */
  function apply(p, id) {
    p.ratio = id; p.ratioPicked = true;
    if (p.bg.type === 'blur') p.bg.type = 'color';
    root.EdModel.mainTrack(p).clips.forEach((c) => { if (c.type === 'video' || c.type === 'image') c.fit = 'fill'; });
  }

  /* Full screen is only the edit: nothing on top while it plays. Tap to play or pause; paused shows play and close. */
  let full = null;
  function close() {
    if (!full) return;
    const el = full; full = null; root.EdUI.kit.pause(); el.remove(); d.removeEventListener('keydown', onKey, true); root.removeEventListener('popstate', close);
    if (d.fullscreenElement) d.exitFullscreen().catch(() => {});
    if (root.history.state && root.history.state.shpFull) root.history.back();
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function openFull() {
    const U = root.EdUI, S = U.S;
    if (full || !S.eng) return;
    U.kit.pause();
    full = d.createElement('div'); full.className = 'shp-full';
    full.innerHTML = '<canvas></canvas><button type="button" class="pl" aria-label="Play"><svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></button><button type="button" class="x" aria-label="Close">×</button>';
    const cv = full.querySelector('canvas');
    d.body.append(full);
    full.querySelector('.x').onclick = (e) => { e.stopPropagation(); close(); };
    full.onclick = (e) => { e.stopPropagation(); if (S.eng.playing) U.kit.pause(); else U.kit.play(); };
    d.addEventListener('keydown', onKey, true);
    root.history.pushState({ shpFull: 1 }, ''); root.addEventListener('popstate', close);   // the phone's Back button closes it
    if (full.requestFullscreen) full.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    (function paint() {
      if (!full) return;
      const src = S.eng.cv, W = full.clientWidth, H = full.clientHeight, turn = (src.width > src.height) !== (W > H) && src.width !== src.height;
      const k = Math.min((turn ? H : W) / src.width, (turn ? W : H) / src.height);
      if (cv.width !== src.width || cv.height !== src.height) { cv.width = src.width; cv.height = src.height; }
      const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(src, 0, 0);
      cv.style.width = src.width * k + 'px'; cv.style.height = src.height * k + 'px';
      cv.style.transform = 'translate(-50%,-50%)' + (turn ? ' rotate(90deg)' : '');
      full.classList.toggle('on', S.eng.playing);
      root.requestAnimationFrame(paint);
    })();
  }
  d.addEventListener('click', (e) => {   // the editor's own full screen button opens this player
    if (e.target.closest && e.target.closest('#btnFull')) { e.preventDefault(); e.stopPropagation(); openFull(); }
  }, true);
  root.EdShapes = { GROUPS, grid, apply, openFull };
})(window);
