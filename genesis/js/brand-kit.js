/* One brand kit for Studio and Editor (spec P1). Studio's Graphics tab owns the colours (localStorage 'vs_gfx' -> ext.brand); this reads them,
   so a colour set once shows up as swatches in Editor text and backgrounds. No second copy is stored. */
(function (root) {
  'use strict';
  const HEX = /^#[0-9a-f]{6}$/i;
  function parse(raw) {
    try { const o = JSON.parse(raw || 'null'), b = o && o.ext && o.ext.brand; if (!b) return []; return [b.primary, b.secondary].filter((c) => HEX.test(c || '')).map((c) => c.toLowerCase()); } catch (_) { return []; }
  }
  function colors() { let raw = null; try { raw = root.localStorage.getItem('vs_gfx'); } catch (_) {} return parse(raw); }
  const api = { colors, parse };
  root.GenesisBrandKit = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
