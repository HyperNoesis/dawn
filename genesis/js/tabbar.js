/* Six destinations for compact workspace navigation. */
(function () {
  var P = 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';
  var T = [
    ['home.html', 'Home', '<path d="m3 11 9-7 9 7"/><path d="M5 10v10h14V10"/>'],
    ['studio.html', 'Studio', '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>'],
    ['editor-pro.html', 'Editor', '<circle cx="6" cy="6.5" r="2.6"/><circle cx="6" cy="17.5" r="2.6"/><path d="M8.2 8 20 18.5M8.2 16 20 5.5"/>'],
    ['image.html', 'Create', '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="9" r="1.6"/><path d="m21 15-5-5L5 20"/>'],
    ['library.html', 'Library', '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M7 4h10"/><path d="m10 11 5 2.5-5 2.5z"/>'],
    ['me.html', 'Me', '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>']
  ];
  var here = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  var n = document.createElement('nav'); n.className = 'tabs'; n.setAttribute('aria-label', 'Primary');
  var items = T.map(function (t) {
    return '<a href="' + t[0] + '"' + (t[0] === here + '.html' ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" width="24" height="24" ' + P + ' aria-hidden="true">' + t[2] + '</svg><span>' + t[1] + '</span></a>';
  });
  items.splice(3, 0, '<button type="button" data-open-ai aria-label="Rejuvini AI"><img src="assets/rejuvini-logo.svg" alt="" width="34" height="34"><span>Rejuvini</span></button>');
  n.innerHTML = items.join('');
  document.body.appendChild(n); document.body.classList.add('has-tabs');
})();
