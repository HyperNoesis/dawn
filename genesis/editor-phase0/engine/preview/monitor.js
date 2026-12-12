// @ts-check
/* F147: dropped-frame indicator. Feed it the time every frame was PRESENTED; it works out how many deadlines were missed. Pure. */
export function createFrameMonitor({ fps = 30, windowSeconds = 3, okBelow = 0.01, warnBelow = 0.05 } = {}) {
  const interval = 1000 / fps; let last = null, ev = []; let totalDropped = 0, totalPresented = 0;
  const trim = (now) => { while (ev.length && now - ev[0].t > windowSeconds * 1000) ev.shift(); };
  const stats = (now = last) => {
    if (now != null) trim(now);
    let p = 0, d = 0; for (const e of ev) { p += 1; d += e.dropped; }
    const rate = p + d ? d / (p + d) : 0, state = rate < okBelow ? 'ok' : rate < warnBelow ? 'warn' : 'bad';
    return { state, dropRate: rate, droppedInWindow: d, presentedInWindow: p, totalDropped, totalPresented,
      advice: state === 'bad' ? 'Playback is dropping frames. Lower the preview quality.' : state === 'warn' ? 'Some frames are being skipped.' : '' };
  };
  return {
    /** call for every presented frame (ms timestamp, e.g. requestAnimationFrame time) */
    frame(t) {
      if (last !== null) {
        const dt = t - last;
        if (dt > 1000) { /* tab was hidden or paused: not a drop */ }
        else { const dropped = dt > interval * 1.5 ? Math.round(dt / interval) - 1 : 0; totalDropped += dropped; ev.push({ t, dropped }); }
      }
      last = t; totalPresented++; trim(t);
    },
    /** call on pause, seek, or when playback restarts: the next frame is a fresh start */
    reset() { last = null; ev = []; },
    setFps(f) { fps = f; interval = 1000 / f; },
    stats
  };
}
