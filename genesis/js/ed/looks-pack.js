/* 144 extra colour looks, baked to LUTs on demand by gpu.js. Twelve families x twelve moods, all generated from the
   parameters below (our own grades, not measured film stocks). Ids are stable: projects store "b:<id>". */
(function (root) {
  'use strict';
  const G = root.EdGpu || (typeof require !== 'undefined' ? require('./gpu.js') : null); if (!G) return;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const s = (v, c) => (v < 0.5 ? 0.5 * Math.pow(2 * v, c) : 1 - 0.5 * Math.pow(2 * (1 - v), c));
  /* [exposure, contrast, saturation, warmth, tint, shadow rgb, highlight rgb, lift, mono] */
  const FAMILIES = [
    ['portrait', 'Portrait', [0.02, 1.02, 0.96, 0.03, 0.005, [0.01, 0, 0.005], [0.03, 0.01, -0.01], 0.02, 0]],
    ['cinema', 'Cinema', [-0.02, 1.2, 0.95, 0, 0, [-0.05, 0.01, 0.07], [0.07, 0.01, -0.06], 0, 0]],
    ['film', 'Film', [0, 1.08, 0.86, 0.02, -0.005, [0.01, 0.02, 0.01], [0.04, 0.02, -0.02], 0.06, 0]],
    ['vintage', 'Vintage', [0.01, 0.94, 0.72, 0.09, 0, [0.04, 0.01, -0.02], [0.06, 0.03, -0.05], 0.09, 0]],
    ['travel', 'Travel', [0.02, 1.12, 1.22, 0.02, 0, [-0.03, 0.01, 0.04], [0.03, 0.02, -0.02], 0, 0]],
    ['food', 'Food', [0.04, 1.1, 1.2, 0.07, 0.008, [0.01, 0, -0.01], [0.04, 0.02, -0.03], 0, 0]],
    ['night', 'Night', [-0.06, 1.18, 1.05, -0.09, 0.015, [-0.01, -0.01, 0.08], [0, 0.02, 0.04], 0.01, 0]],
    ['nature', 'Nature', [0, 1.08, 1.15, -0.01, -0.025, [-0.02, 0.03, 0], [0.02, 0.03, -0.02], 0, 0]],
    ['pastel', 'Pastel', [0.07, 0.84, 0.8, 0.01, 0.015, [0.03, 0.01, 0.05], [0.02, 0, 0.01], 0.12, 0]],
    ['mood', 'Mood', [-0.08, 1.22, 0.7, -0.04, -0.008, [-0.02, 0.02, 0.04], [0.02, 0, -0.02], 0.02, 0]],
    ['studio', 'Studio', [0.03, 1.1, 1.04, -0.01, 0, [0, 0, 0.01], [0.01, 0.01, 0.01], 0, 0]],
    ['mono', 'Mono', [0, 1.14, 1, 0, 0, [0, 0, 0], [0, 0, 0], 0.01, 1]]
  ];
  /* each mood shifts the family base: [name, exposure, contrast x, saturation x, warmth, lift, split x] */
  const MOODS = [
    ['Classic', 0, 1, 1, 0, 0, 1], ['Soft', 0.03, 0.86, 0.92, 0.01, 0.04, 0.7], ['Rich', -0.02, 1.14, 1.18, 0.01, 0, 1.2], ['Bright', 0.09, 0.96, 1.05, 0, 0.01, 0.8],
    ['Deep', -0.09, 1.2, 1, -0.01, -0.01, 1.3], ['Warm', 0.01, 1, 1.02, 0.08, 0, 1], ['Cool', 0, 1, 0.98, -0.08, 0, 1], ['Faded', 0.03, 0.88, 0.75, 0, 0.1, 0.8],
    ['Bold', 0, 1.3, 1.32, 0, -0.01, 1.4], ['Muted', 0, 0.97, 0.6, 0, 0.03, 0.9], ['Dawn', 0.05, 0.93, 1.06, 0.05, 0.05, 1.6], ['Dusk', -0.05, 1.08, 1.02, -0.04, 0.02, 1.8]
  ];
  const MONO_TINTS = [[0, 0, 0], [0.01, 0.005, 0], [0, 0, 0], [0, 0, 0], [-0.005, 0, 0.01], [0.07, 0.03, -0.05], [-0.04, 0, 0.06], [0.04, 0.03, 0.02], [0, 0, 0], [0.02, 0.02, 0.02], [0.08, 0.02, -0.02], [-0.02, -0.01, 0.07]];
  const make = (b, m, mi) => (r, g, bl) => {
    const [ex, co, sa, wm, ti, sh, hi, lift, mono] = b; let c = [r, g, bl];
    const l0 = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    if (mono) { const w = [[0.21, 0.72, 0.07], [0.3, 0.6, 0.1], [0.5, 0.4, 0.1]][mi % 3]; const y = r * w[0] + g * w[1] + bl * w[2]; c = [y, y, y]; }
    else c = c.map((v) => l0 + (v - l0) * sa * m[3]);
    const warm = wm + m[4], shadow = 1 - clamp(l0 * 1.6), high = clamp((l0 - 0.35) * 1.7), tint = mono ? MONO_TINTS[mi] : null;
    c = c.map((v, i) => {
      v += ex + m[1];
      v = s(clamp(v), co * m[2]);
      v += (i === 0 ? warm : i === 2 ? -warm : 0) * 0.9 + (i === 1 ? -ti : ti * 0.5);
      v += (sh[i] * shadow + hi[i] * high) * m[6];
      if (tint) v += tint[i] * (0.4 + 0.6 * (1 - Math.abs(2 * l0 - 1)));
      const floor = Math.max(0, lift + m[5]); return clamp(floor + v * (1 - floor));
    });
    return c;
  };
  const have = new Set(G.LOOKS.map((x) => x.id));
  FAMILIES.forEach(([key, group, base]) => MOODS.forEach((m, mi) => { const id = key + '-' + m[0].toLowerCase(); if (!have.has(id)) G.LOOKS.push({ id, n: group + ' ' + m[0], group, f: make(base, m, mi) }); }));
})(typeof window !== 'undefined' ? window : globalThis);
