/* Genesis contrast pairs: ONE list, read by Gate 2 (tools/audit/contrast.js) and by the Living Kit table (kit.html).
   A pair is [foreground token or #hex, background token, minimum ratio, kind]. Text needs 4.5, controls and non-text 3.0.
   Tokens are the names in css/tokens.css without the leading dashes. (Q-05, C-09) */
(function (root) {
  'use strict';
  const WB = [];   /* workbench: always dark */
  for (const bg of ['wb-1', 'wb-2']) for (const fg of ['tx', 'tx-2', 'tx-3']) WB.push([fg, bg, 4.5, 'text']);
  WB.push(['tx', 'wb-4', 4.5, 'text on selected surface']);
  for (const bg of ['wb-1', 'wb-2']) for (const fg of ['key', 'rec', 'ok', 'warn', 'err', 'pro-tx', 'ai', 'info']) WB.push([fg, bg, 4.5, 'signal text']);
  for (const bg of ['wb-1', 'wb-2']) WB.push(['wb-input', bg, 3, 'control border']);
  WB.push(['on-key', 'key', 4.5, 'primary button'], ['on-destroy', 'destroy', 4.5, 'destructive fill']);
  for (const f of ['pro', 'pro-hover', 'pro-press']) WB.push(['on-pro', f, 4.5, 'Pro fill']);
  for (const f of ['c-video', 'c-image', 'c-audio', 'c-text', 'c-effect', 'c-sticker', 'c-adjust']) WB.push(['#FFFFFF', f, 4.5, 'clip label']);
  /* The gold ring is drawn OUTSIDE the clip behind a 1 px dark keyline, so it is measured against what it touches (see contrast.md). */
  for (const bg of ['wb-0', 'wb-2', 'wb-3']) WB.push(['key', bg, 3, 'selection ring against what it touches']);
  WB.push(['on-rec-fill', 'rec-fill', 4.5, 'recording chip']);
  const LT = [];   /* hub, light theme */
  for (const bg of ['a-shell', 'a-canvas']) for (const fg of ['a-text', 'a-text-2', 'a-text-3', 'a-accent-text', 'a-record', 'a-success', 'a-warning', 'a-error', 'a-pro-tx', 'a-fn-ai', 'a-info']) LT.push([fg, bg, 4.5, 'text']);
  LT.push(['a-on-accent', 'a-accent', 4.5, 'primary button'], ['a-border-input', 'a-shell', 3, 'control border']);
  for (const f of ['a-pro', 'a-pro-hover', 'a-pro-press']) LT.push(['#FFFFFF', f, 4.5, 'Pro fill']);
  LT.push(['a-destructive-on', 'a-destructive-fill', 4.5, 'destructive fill']);
  const lum = (h) => { const c = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const l = [lum(a), lum(b)].sort((x, y) => y - x); return (l[0] + 0.05) / (l[1] + 0.05); };
  /* Tokens that carry text or a control edge and must therefore appear in a pair. Gate 2 fails if one is added to tokens.css and left out here. */
  const MUST_COVER = { workbench: /^(tx|tx-2|tx-3|key|rec|ok|warn|err|pro-tx|ai|info|wb-input|on-key|on-destroy|on-pro|on-rec-fill)$/, light: /^(a-text|a-text-2|a-text-3|a-accent-text|a-record|a-success|a-warning|a-error|a-pro-tx|a-fn-ai|a-info|a-border-input|a-on-accent|a-destructive-on)$/ };
  root.GenesisContrast = { WB, LT, lum, ratio, MUST_COVER, PAIRS: { workbench: WB, light: LT } };
  if (typeof module !== 'undefined') module.exports = root.GenesisContrast;
})(typeof window !== 'undefined' ? window : globalThis);
