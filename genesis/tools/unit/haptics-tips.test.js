// K-03 and C-11: haptics respect the device and the setting; every editor icon button has a name; shortcuts show for desktop.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..');
let calls = [], store = {};
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('navigator', { vibrate: (p) => { calls.push(p); return true; }, platform: 'Linux' });
def('localStorage', { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } });
globalThis.matchMedia = () => ({ matches: false });
require(path.join(root, 'js/haptics.js'));
const H = globalThis.GenesisHaptics;
H.tick(); H.medium(); assert.deepStrictEqual(calls, [8, 22]);
H.setEnabled(false); H.tick(); assert.strictEqual(calls.length, 2, 'off means off');
H.setEnabled(true); globalThis.matchMedia = () => ({ matches: true }); H.tick(); assert.strictEqual(calls.length, 2, 'reduced motion means off');
globalThis.matchMedia = () => ({ matches: false }); delete globalThis.navigator.vibrate; assert.strictEqual(H.enabled(), false, 'no vibration support');
// editor icon buttons are named
const html = fs.readFileSync(path.join(root, 'editor-pro.html'), 'utf8');
for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) { const attrs = m[1], inner = m[2].replace(/<[^>]+>/g, '').trim(); if (/class="[^"]*\b(ibtn|tl-add)\b/.test(attrs)) assert(/aria-label="[^"]+"|title="[^"]+"/.test(attrs) || inner, 'unnamed icon button: ' + attrs.slice(0, 60)); }
require(path.join(root, 'js/tooltips.js'));
const T = globalThis.GenesisTips; assert(/Space/.test(T.SHORTCUTS.btnPlay) && /E$/.test(T.SHORTCUTS.btnExport) && T.SHORTCUTS.btnZoomIn === '+');
console.log('PASS haptics and tooltips');
