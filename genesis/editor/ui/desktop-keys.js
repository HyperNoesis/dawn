// Pure helpers for the desktop shell (Node-tested).
export function commandFor(e) {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.ctrlKey || e.metaKey) return { k: 'palette', b: e.shiftKey ? 'splitAll' : 'split', z: e.shiftKey ? 'redo' : 'undo', y: 'redo', i: 'import', e: 'export', c: 'copy', x: 'cut', v: 'paste' }[k] || null;
  if (e.altKey) return { ArrowLeft: 'moveLeft', ArrowRight: 'moveRight' }[k] || null;
  if (e.shiftKey && k === 'z') return 'fit';
  return { ' ': 'play', k: 'stop', j: 'shuttleBack', l: 'shuttleFwd', i: 'markIn', o: 'markOut', p: 'magnet', e: 'disable', v: 'select', q: 'trimStart', w: 'trimEnd', Delete: 'delete', Backspace: 'delete', Escape: 'close', ArrowUp: 'prevCut', ArrowDown: 'nextCut', Home: 'start', End: 'end', '+': 'zoomIn', '=': 'zoomIn', '-': 'zoomOut' }[k] || null;
}
// spans: [{ left, width }] in timeline pixels; x is the playhead position.
export const clipIndexAt = (spans, x) => spans.findIndex(s => x + 1 >= s.left && x + 1 < s.left + s.width);
export function cutFrom(spans, x, dir) {
  const cuts = spans.flatMap(s => [s.left, s.left + s.width]).sort((a, b) => a - b);
  if (dir > 0) return cuts.find(c => c > x + 1) ?? cuts.at(-1) ?? 0;
  return cuts.reverse().find(c => c < x - 1) ?? 0;
}
