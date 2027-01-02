/* Genesis Live data messages (plan 5.5). Pure. Anything from the network is untrusted: size limit and shape check. */
(function (root) {
  'use strict';
  var MAX_BYTES = 9000, MAX_TEXT = 2000;
  var REACTIONS = ['\ud83d\udc4d', '\ud83d\udc4f', '\u2764\ufe0f', '\ud83d\ude02', '\ud83c\udf89'];
  var SHAPE = {
    chat: function (m) { return typeof m.text === 'string' && m.text.length > 0 && m.text.length <= MAX_TEXT; },
    react: function (m) { return REACTIONS.indexOf(m.emoji) >= 0; },
    ui: function (m) { return m.op === 'lowerHand' || (m.op === 'hand' && typeof m.up === 'boolean'); },
  };
  function valid(m) { return !!m && m.v === 1 && typeof m.id === 'string' && m.id.length <= 40 && Object.prototype.hasOwnProperty.call(SHAPE, m.type) && SHAPE[m.type](m); }
  function encode(type, fields) {
    var m = Object.assign({}, fields, { v: 1, type: type, id: Math.random().toString(36).slice(2, 12), at: Date.now() });
    if (!valid(m)) throw new Error('bad message');
    return new TextEncoder().encode(JSON.stringify(m));
  }
  function decode(bytes) {
    if (!bytes || bytes.byteLength > MAX_BYTES) return null;
    try { var m = JSON.parse(new TextDecoder().decode(bytes)); return valid(m) ? m : null; } catch (e) { return null; }
  }
  var api = { MAX_TEXT: MAX_TEXT, REACTIONS: REACTIONS, encode: encode, decode: decode };
  root.GenesisLiveProtocol = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
