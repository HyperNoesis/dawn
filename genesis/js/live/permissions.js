/* Genesis Live roles (plan 5.3). Pure. The server decides again for every action; this only shapes the screen. */
(function (root) {
  'use strict';
  var ALL = ['host', 'cohost', 'presenter', 'attendee'], MODS = ['host', 'cohost'];
  var TABLE = {
    admit: MODS, remove: MODS, lock: MODS, mute: MODS, stopShare: MODS, lowerHand: MODS, chatToggle: MODS,
    share: ['host', 'cohost', 'presenter'], chat: ALL, react: ALL, hand: ALL, end: ['host'], record: ['host'], cohost: ['host'],
  };
  function can(role, action, room) {
    if (action === 'share' && role === 'attendee') return !!(room && room.shareAllowed);
    if (action === 'chat' && room && room.chatOff) return MODS.indexOf(role) >= 0;
    return (TABLE[action] || []).indexOf(role) >= 0;
  }
  var api = { ROLES: ALL, ACTIONS: Object.keys(TABLE), can: can };
  root.GenesisLivePerms = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
