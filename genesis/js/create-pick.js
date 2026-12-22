// Turns the Create page's Shape and Size selects into tappable chips. The selects stay the source of truth.
(function () {
  ['isRatio', 'isSize'].forEach(function (id) {
    var sel = document.getElementById(id);
    if (!sel) return;
    var box = document.createElement('div');
    box.className = 'is-pick';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', id === 'isRatio' ? 'Shape' : 'Size');
    Array.prototype.forEach.call(sel.options, function (o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.value = o.value;
      if (id === 'isRatio') {
        var p = o.value.split(':'), icon = document.createElement('i');
        icon.style.width = Math.round(16 * p[0] / p[1]) + 'px';
        b.appendChild(icon);
      }
      b.appendChild(document.createTextNode(o.textContent.split(' · ')[0]));
      b.title = o.textContent;
      b.addEventListener('click', function () {
        sel.value = o.value;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
      box.appendChild(b);
    });
    function sync() {
      Array.prototype.forEach.call(box.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.value === sel.value)); });
    }
    sel.addEventListener('change', sync);
    sel.classList.add('is-native');
    sel.tabIndex = -1;
    sel.after(box);
    sync();
    window.addEventListener('load', sync);
    setTimeout(sync, 600);
  });
})();
