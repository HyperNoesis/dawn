/* Genesis Live call state: chat and raised hands. Pure. The sender's role comes from the server, never from the message. */
(function (root) {
  'use strict';
  var perms = root.GenesisLivePerms || (typeof require !== 'undefined' ? require('./permissions.js') : null);
  function create() {
    var s = { messages: [], hands: new Map() };
    function cap() { while (s.messages.length > 200) s.messages.shift(); }
    s.add = function (m) { s.messages.push(m); cap(); };
    s.load = function (history, me) {
      s.messages = (history || []).map(function (h) { return { from: h.from, name: h.from === me ? 'You' : h.name, text: h.text, private: !!h.private }; }).concat(s.messages); cap();
    };
    /* Returns what changed, or null when the message is refused. */
    s.apply = function (msg, sender, room) {
      if (msg.type === 'chat') {
        if (!perms.can(sender.role, 'chat', room)) return null;
        s.add({ from: sender.id, name: sender.name, text: msg.text, private: msg.private === true }); return 'chat';
      }
      if (msg.type === 'react') return 'react';
      if (msg.op === 'hand') { if (msg.up) { if (!s.hands.has(sender.id)) s.hands.set(sender.id, Date.now()); } else s.hands.delete(sender.id); return 'hand'; }
      return perms.can(sender.role, 'lowerHand') ? 'lowerHand' : null;
    };
    s.gone = function (id) { s.hands.delete(id); };
    s.clear = function () { s.messages = []; s.hands.clear(); };
    return s;
  }
  var api = { create: create };
  root.GenesisLiveStore = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
