/* Web Audio throws "The provided float value is non-finite" when a level, rate or frequency is NaN or Infinity
   (for example a music file whose length is not known yet). That error used to pop a "Something went wrong" box and
   scatter the edit. Here a non-finite number is simply ignored, so the sound keeps its last good value. */
(function (root) {
  'use strict';
  const AP = root.AudioParam && root.AudioParam.prototype; if (!AP || AP.__genesisSafe) return;
  const fin = (...a) => a.every((x) => typeof x !== 'number' || Number.isFinite(x));
  const d = Object.getOwnPropertyDescriptor(AP, 'value');
  if (d && d.set) Object.defineProperty(AP, 'value', { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { if (fin(v)) d.set.call(this, v); } });
  ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime'].forEach((n) => {
    const f = AP[n]; if (typeof f !== 'function') return;
    AP[n] = function () { return fin(...arguments) ? f.apply(this, arguments) : this; };
  });
  const c = AP.setValueCurveAtTime;
  if (typeof c === 'function') AP.setValueCurveAtTime = function (vals, t, dur) { const ok = vals && Array.prototype.every.call(vals, Number.isFinite) && fin(t, dur); return ok ? c.apply(this, arguments) : this; };
  AP.__genesisSafe = true;
})(typeof window !== 'undefined' ? window : globalThis);
