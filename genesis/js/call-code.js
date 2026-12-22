/* Meet helpers: make a hard-to-guess room code, remember your name, Enter to join. */
(function () {
  const $ = (id) => document.getElementById(id);
  const make = $('callNewCode'), room = $('callRoomInput'), name = $('callNameInput'), join = $('callJoinBtn');
  if (!make || !room || !name || !join) return;
  const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
  make.addEventListener('click', () => {
    const r = crypto.getRandomValues(new Uint8Array(8));
    const s = Array.from(r, (n) => ABC[n % ABC.length]).join('');
    room.value = s.slice(0, 4) + '-' + s.slice(4);
    join.textContent = 'Start call';
  });
  room.addEventListener('input', () => { join.textContent = 'Join call'; });
  try {
    const saved = localStorage.getItem('g_callName');
    if (saved) setTimeout(() => { if (!name.value || name.value === 'Guest') name.value = saved; }, 800);
    name.addEventListener('change', () => localStorage.setItem('g_callName', name.value.trim()));
  } catch (e) { /* private mode */ }
  [room, name].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') join.click(); }));
})();
