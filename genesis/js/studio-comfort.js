/* Keeps the presenter's face clear: a movable script box, slim picture buttons, a clear Record button in full screen. */
(function () {
  'use strict';
  const prompter = document.getElementById('prompter');
  if (!prompter) return;
  const css = document.createElement('style');
  css.textContent = `
#prompter[data-place]{top:auto!important;bottom:auto!important;left:4%!important;right:4%!important;height:28%!important;border-radius:16px!important}
#prompter[data-place="bottom"]{bottom:92px!important;height:24%!important}
#prompter[data-place="top"]{top:2%!important;height:22%!important}
#prompter[data-place="left"]{left:2%!important;right:62%!important;top:14%!important;height:60%!important}
#prompter[data-place="right"]{left:62%!important;right:2%!important;top:14%!important;height:60%!important}
body.sc-script #atRooms{display:none!important}
.sc-place{position:absolute;left:50%;transform:translateX(-50%);z-index:26;display:flex;gap:2px;padding:3px;border-radius:99px;background:rgba(10,12,18,.7)}
.sc-place[hidden]{display:none}
.sc-place button{min-width:52px;min-height:32px;border:0;border-radius:99px;background:none;color:#fff;font:600 11px system-ui;cursor:pointer}
.sc-place button[aria-pressed="true"]{background:#d6ad70;color:#111}
#previewFrame .gx-tools{left:auto!important;right:6px!important;top:56px!important;flex-direction:column;align-items:flex-end;max-width:none!important}
#previewFrame .gx-tools button{min-height:34px!important;padding:5px 10px!important;font-size:11px!important;background:rgba(10,12,18,.55)!important}
body.gx-full #previewFrame .gx-tools button:last-child{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);min-width:150px;min-height:56px!important;font-size:16px!important;background:#d93636!important;border:2px solid #fff!important}
`;
  document.head.append(css);
  const KEY = 'genesis.prompter.place';
  const bar = document.createElement('div'); bar.className = 'sc-place'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Where the script sits'); bar.hidden = true;
  let place = 'bottom'; try { place = localStorage.getItem(KEY) || place; } catch (e) { /* private window */ }
  const set = (p) => {
    place = p; prompter.dataset.place = p;
    try { localStorage.setItem(KEY, p); } catch (e) { /* private window */ }
    bar.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === p)));
    requestAnimationFrame(follow);
  };
  [['top', 'Top'], ['left', 'Left'], ['right', 'Right'], ['bottom', 'Bottom']].forEach(([p, label]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.p = p; b.textContent = label; b.addEventListener('click', (e) => { e.stopPropagation(); set(p); }); bar.append(b);
  });
  prompter.parentNode.append(bar);
  const follow = () => { if (bar.hidden) return; bar.style.top = (place === 'top' ? prompter.offsetTop + prompter.offsetHeight + 4 : Math.max(4, prompter.offsetTop - 42)) + 'px'; };
  const sync = () => { bar.hidden = prompter.style.display === 'none'; document.body.classList.toggle('sc-script', !bar.hidden); follow(); };
  window.addEventListener('resize', follow); setInterval(follow, 800);
  new MutationObserver(sync).observe(prompter, { attributes: true, attributeFilter: ['style'] });
  set(place); sync();
})();
