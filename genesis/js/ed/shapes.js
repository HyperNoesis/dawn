/* Shapes (aspect ratios): picked by looking at them, the picture always fills the frame, wide shapes can be watched sideways full screen. */
(function (root) {
  'use strict';
  const d = root.document;
  const GROUPS = [['Phone', ['9:16', '9:19.5', '9:21']], ['Feed and photo', ['4:5', '1:1', '3:4', '2:3', '5:7', '5:4', '4:3', '3:2']],
    ['Wide', ['16:9', '1.91:1', '2:1', '19.5:9', '3:1', '32:9']], ['Cinema', ['1.85:1', '21:9', '2.39:1']]];
  const css = d.createElement('style');
  css.textContent = '.shp h4{margin:18px 0 10px;font-size:13px;opacity:.7}.shp-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px}' +
    '.shp button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 4px;border:1.5px solid #8883;border-radius:16px;background:none;color:inherit;font:600 13px system-ui,sans-serif}' +
    '.shp button.on{border-color:#F5C66B;background:#F5C66B1f}.shp .box{display:flex;align-items:center;justify-content:center;width:64px;height:64px}.shp i{display:block;border:2px solid currentColor;border-radius:4px}' +
    '.shp small{font:11px system-ui,sans-serif;opacity:.65;text-align:center}' +
    '.shp-big{position:absolute;right:8px;top:8px;z-index:5;min-height:44px;padding:0 14px;border:0;border-radius:22px;background:#000a;color:#fff;font:600 13px system-ui,sans-serif}' +
    '.shp-full{position:fixed;inset:0;z-index:3000;background:#000}.shp-full canvas{position:absolute;left:50%;top:50%}.shp-full button{position:absolute;right:10px;top:calc(10px + env(safe-area-inset-top,0px));width:44px;height:44px;border:0;border-radius:22px;background:#0009;color:#fff;font-size:22px}';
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

  let full = null;
  function openFull() {
    const U = root.EdUI, S = U.S;
    full = d.createElement('div'); full.className = 'shp-full';
    const cv = d.createElement('canvas'), x = d.createElement('button'); x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Close full view');
    full.append(cv, x); d.body.append(full);
    x.onclick = (e) => { e.stopPropagation(); full.remove(); full = null; };
    full.onclick = () => { if (S.eng.playing) S.eng.pause(); else S.eng.play(); };
    (function paint() {
      if (!full) return;
      const src = S.eng.cv, W = full.clientWidth, H = full.clientHeight, turn = (src.width > src.height) !== (W > H);
      const bw = turn ? H : W, bh = turn ? W : H, k = Math.min(bw / src.width, bh / src.height);
      if (cv.width !== src.width || cv.height !== src.height) { cv.width = src.width; cv.height = src.height; }
      cv.getContext('2d').drawImage(src, 0, 0);
      cv.style.width = src.width * k + 'px'; cv.style.height = src.height * k + 'px';
      cv.style.transform = 'translate(-50%,-50%)' + (turn ? ' rotate(90deg)' : '');
      root.requestAnimationFrame(paint);
    })();
  }
  d.addEventListener('DOMContentLoaded', () => {
    const st = d.querySelector('#stage'); if (!st) return;
    const b = d.createElement('button'); b.type = 'button'; b.className = 'shp-big'; b.textContent = 'Full screen'; b.onclick = (e) => { e.stopPropagation(); openFull(); };
    b.onpointerdown = (e) => e.stopPropagation(); st.append(b);
  });
  root.EdShapes = { GROUPS, grid, apply };
})(window);
