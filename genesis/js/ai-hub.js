/* Rejuvini chat hub: the settings screen and the offer of beep-free listening, in everyday words. */
(function (root) {
  'use strict';
  const d = root.document;
  const OFFER = 'genesis.ai.silent.offer';
  const get = (k) => { try { return root.localStorage.getItem(k); } catch (_) { return null; } };
  const put = (k, v) => { try { root.localStorage.setItem(k, v); } catch (_) { /* private mode */ } };

  /* The download button, its progress bar and its finished state: one block used in the chat and in Settings. */
  function quietControl(h, { compact } = {}) {
    const { el, btn } = h, s = h.silent;
    const box = el('div', { className: 'gh-quiet' });
    let wakeCard = null;
    const paint = () => {
      const D = root.caches && root.GenesisDownloads;
      if (D && wakeCard && wakeCard.parentNode === box && s.state() === 'downloading' && (D.get('wake') || {}).status !== 'done') return;   // the card updates itself
      box.textContent = ''; wakeCard = null;
      if (s.on()) {
        box.append(el('p', { className: 'gh-done', textContent: h.heardState() === 'failed' ? 'Beep-free listening could not start just now. It will try again; meanwhile tap the Rejuvini button.' : 'Done. Rejuvini now waits for its name without the beep.' }));
        if (!compact) box.append(btn('Switch back to the normal microphone', () => s.off(), 'gh-plain'));
        return;
      }
      /* the shared download card: progress, Pause, Continue and Cancel, the same everywhere in the app */
      const at = D && (D.get('wake') || {}).status;
      if (D && s.state() === 'downloading') {
        const settingUp = at === 'done';
        if (settingUp) { box.append(el('p', { textContent: 'Downloaded. Setting it up on your phone.' })); return; }
        box.append(wakeCard = D.card('wake'), el('p', { textContent: 'You can keep using Genesis. It carries on from any screen.' }));
        return;
      }
      if (s.state() === 'downloading') {
        const bar = el('div', { className: 'gh-bar' }, el('i')); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuenow', s.percent()); bar.setAttribute('aria-label', 'Downloading');
        bar.firstChild.style.transform = 'scaleX(' + s.percent() / 100 + ')';
        box.append(bar, el('p', { textContent: s.percent() >= 99 ? 'Almost done. Setting it up on your phone.' : 'Downloading, ' + s.percent() + '% done. Keep the app open.' }), btn('Cancel', () => s.off(), 'gh-plain'));
        return;
      }
      if (s.has()) {
        box.append(el('p', { className: 'gh-done', textContent: 'Downloaded and saved on this phone.' }), btn('Turn on beep-free listening', () => s.use(), 'gold gh-get'));
        return;
      }
      if (s.state() === 'failed') box.append(el('p', { textContent: 'The download stopped. Check your internet and try again.' }));
      box.append(btn(s.state() === 'failed' ? 'Try again' : 'Download (about 65 MB)', () => s.start(), 'gold gh-get'));
    };
    s.watch(box, paint);
    return box;
  }

  const WHY = 'Some phones beep each time the microphone switches on to listen for “Rejuvini”. You can stop that with one download. After that, your phone listens for the name by itself, and nothing you say is sent out until you call.';
  const SMALL = 'About 65 MB of data, one time only. Wi-Fi is best. You can switch it off later.';

  /* the card inside the chat; null when there is nothing to offer */
  function offer(h) {
    if (h.silent.on() || h.silent.has() || !h.wakeOn() || !root.navigator.mediaDevices || !root.Worker) return null;
    if (get(OFFER) === 'no' && h.silent.state() !== 'downloading') return null;
    const { el, btn } = h;
    const no = btn('No, keep it as it is', () => { put(OFFER, 'no'); card.remove(); }, 'gh-plain');
    const card = el('section', { className: 'gh-offer' },
      el('h3', { textContent: 'Is the microphone beep bothering you?' }),
      el('p', { textContent: 'Some phones beep while listening for “Rejuvini”. One download of about 65 MB stops it. Wi-Fi is best.' }),
      quietControl(h, { compact: true }), no);
    card.setAttribute('aria-label', 'Stop the microphone beep');
    h.silent.watch(card, () => { no.hidden = h.silent.on() || h.silent.state() === 'downloading'; });
    return card;
  }

  function settings(h) {
    const { el, btn, svg } = h;
    const page = el('div', { className: 'ga-list gh-set' });
    const group = (title, ...kids) => el('section', { className: 'gh-group' }, el('h3', { textContent: title }), el('div', { className: 'gh-card' }, ...kids));
    const tile = (name) => { const t = el('span', { className: 'gh-tile' }, svg(name)); t.setAttribute('aria-hidden', 'true'); return t; };
    const words = (title, note) => el('span', { className: 'gh-words' }, el('b', { textContent: title }), note ? el('small', { textContent: note }) : null);
    const toggle = (name, title, note, read, write) => {
      const b = el('button', { type: 'button', className: 'gh-row' }, tile(name), words(title, note), el('span', { className: 'gh-switch' }, el('i')));
      b.setAttribute('role', 'switch');
      const paint = () => b.setAttribute('aria-checked', String(!!read()));
      b.onclick = () => { write(!read()); paint(); status(); }; paint(); return b;
    };
    const go = (name, title, note, fn) => el('button', { type: 'button', className: 'gh-row', onclick: fn }, tile(name), words(title, note), el('span', { className: 'gh-next', textContent: '›' }));

    const line = el('b'), help = el('p');
    function status() {
      const s = h.heardState();
      const [a, b] = !h.canListen() ? ['This browser cannot listen', 'Type to Rejuvini instead.']
        : s === 'denied' ? ['The microphone is blocked', 'Allow it in your browser’s site settings, then come back.']
          : h.wakeOn() ? ['Say “Rejuvini”', 'It answers on any screen while Genesis is open.']
            : ['Name listening is off', 'Hold the Rejuvini button to talk instead.'];
      line.textContent = a; help.textContent = b;
    }
    const face = el('div', { className: 'gh-face' }, el('img', { src: h.logo, alt: '' }));
    page.append(el('div', { className: 'gh-hero' }, face, el('div', null, line, help)));
    if (root.GenesisOrb) root.GenesisOrb.make(face, face, { edge: false });
    status();

    const voice = [
      toggle('mic', 'Answer to my voice', 'Wake Rejuvini by saying its name', h.wakeOn, h.setWake),
      toggle('wave', 'Voice calls', 'Talk out loud and hear the answer', h.calls, h.setCalls)
    ];
    const callNow = go('sound', 'Call Rejuvini now', 'Start talking straight away', h.call);
    voice.push(callNow);
    page.append(group('Voice', ...voice));

    page.append(group('Microphone beep',
      el('div', { className: 'gh-explain' }, el('p', { textContent: WHY }), el('p', { className: 'gh-small', textContent: SMALL }), quietControl(h))));

    const seg = el('div', { className: 'gh-seg' }); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Mode');
    h.levels.forEach(([id, title]) => {
      const b = el('button', { type: 'button', onclick: () => { h.setLevel(id); paint(); } }, el('b', { textContent: title }));
      b.setAttribute('role', 'radio'); b.dataset.level = id; seg.append(b);
    });
    const paint = () => seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.level === h.level())));
    paint(); page.append(group('Mode', seg));

    const P = h.powers, chats = [go('history', 'Past chats', 'Search and reopen them', h.history)];
    if (P) {
      chats.push(toggle('retry', 'Sync across devices', 'Keep chats on your other phones and computers', () => P.syncOn(), (on) => P.syncOn(on)));
      const facts = P.memory();
      facts.forEach((fact) => {
        const row = el('div', { className: 'gh-row gh-fact' }, words(fact, 'Rejuvini remembers this'), h.icon('trash', 'Forget this', () => { P.forget(fact); row.remove(); }));
        chats.push(row);
      });
    }
    page.append(group('Chats', ...chats));
    return page;
  }

  root.GenesisHub = { settings, offer };
})(window);
