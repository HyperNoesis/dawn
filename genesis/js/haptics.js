/* Genesis haptics (Design Vision v3, 5.9): a light tick on snap, a medium pulse on cut and on record start or stop.
   Silent when the device has no vibration, when the person turned haptics off, or when reduced motion is on. */
(function (root) {
  'use strict';
  const KEY = 'genesis.haptics';
  const enabled = () => {
    try { if (root.localStorage && root.localStorage.getItem(KEY) === 'off') return false; } catch (e) { /* storage blocked: stay on */ }
    try { if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return false; } catch (e) { /* ignore */ }
    return !!(root.navigator && typeof root.navigator.vibrate === 'function');
  };
  const buzz = (pattern) => { if (!enabled()) return false; try { return root.navigator.vibrate(pattern); } catch (e) { return false; } };
  root.GenesisHaptics = {
    tick: () => buzz(8),            /* snap */
    medium: () => buzz(22),         /* cut, record start, record stop */
    setEnabled: (on) => { try { root.localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* ignore */ } },
    enabled,
  };
})(typeof window !== 'undefined' ? window : globalThis);
