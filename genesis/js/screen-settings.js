/* Settings > Appearance: default mode and a choice for each screen. js/guard.js applies it. */
(function () {
  const box = document.getElementById('screenThemes');
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const seg = (key, value, opts) => `<div class="th-seg" role="group" data-key="${key}">` + opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === value}">${t}</button>`).join('') + '</div>';
  const SCREENS = { home: 'Home', studio: 'Studio', editor: 'Editor', mix: 'Mix', library: 'Library and projects', create: 'Picture and video', account: 'Profile and settings' };
  function draw() {
    const all = read('genesis.appearance.v1').mode || 'dark', own = read('genesis.screens.v1');
    box.innerHTML = '<p class="th-h">Default</p>' + seg('default', all, [['light', 'Light'], ['dark', 'Dark'], ['system', 'Device']])
      + '<p class="th-h">Screens</p><p class="set-d">Turn a screen on to give it its own look.</p>'
      + Object.entries(SCREENS).map(([id, name]) => `<div class="th-row"><label><input type="checkbox" role="switch" data-screen="${id}" ${own[id] ? 'checked' : ''}><span>${name}</span></label>`
        + (own[id] ? seg(id, own[id], [['light', 'Light'], ['dark', 'Dark']]) : '<small>Uses default</small>') + '</div>').join('');
  }
  function save(k, v) {
    write(k, v);
    if (k === 'genesis.appearance.v1') return location.reload();
    draw(); window.dispatchEvent(new Event('genesis:appearance'));
  }
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.th-seg button'); if (!b) return;
    const key = b.parentNode.dataset.key;
    if (key === 'default') save('genesis.appearance.v1', { ...read('genesis.appearance.v1'), mode: b.dataset.v });
    else save('genesis.screens.v1', { ...read('genesis.screens.v1'), [key]: b.dataset.v });
  });
  box.addEventListener('change', (e) => {
    const id = e.target.dataset.screen; if (!id) return;
    const own = read('genesis.screens.v1');
    if (e.target.checked) own[id] = document.documentElement.dataset.theme || 'dark'; else delete own[id];
    save('genesis.screens.v1', own);
  });
  draw();
})();
