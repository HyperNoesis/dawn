/* Face effects: MediaPipe FaceMesh (already vendored) follows the face, and the accessory becomes a normal keyframed
   overlay, so preview, export, undo and hand editing all work unchanged. Art: Fluent Emoji (MIT), bundled library.
   Limits: one face; a sped-up clip is followed at its steady speed (not speed curves or reverse). */
(function () {
  const U = window.EdUI, M = window.EdModel; if (!U || !M || !U.PANELS.sticker) return;
  const FX = [['glasses', 'Glasses', 'eyes', 1.1], ['sunglasses', 'Shades', 'eyes', 1.15], ['crown', 'Crown', 'head', 1.0], ['top-hat', 'Top hat', 'head', 1.1], ['graduation-cap', 'Grad cap', 'head', 1.3]];
  let mesh = null, last = null;
  async function tracker() {
    if (mesh) return mesh;
    if (!window.FaceMesh) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/mediapipe/face_mesh/face_mesh.js'; s.onload = ok; s.onerror = no; document.body.append(s); });
    const m = new window.FaceMesh({ locateFile: (f) => 'vendor/mediapipe/face_mesh/' + f });
    m.setOptions({ maxNumFaces: 1, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    m.onResults((r) => { last = r.multiFaceLandmarks && r.multiFaceLandmarks[0]; });
    await m.initialize(); return (mesh = m);
  }
  async function picture(icon) {
    const lib = await (await fetch('assets/library/stickers/objects.json')).json();
    const url = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 32 32">' + lib.icons[icon] + '</svg>'], { type: 'image/svg+xml' }));
    const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; cv.getContext('2d').drawImage(img, 0, 0); URL.revokeObjectURL(url);
    return new Promise((ok) => cv.toBlob(ok, 'image/png'));
  }
  function target() {
    const S = U.S, main = M.mainTrack(S.p).clips.filter((c) => c.type === 'video');
    return main.find((c) => c.id === S.sel) || main.find((c) => S.eng.t >= c.start && S.eng.t < c.start + c.dur) || main[0];
  }
  async function apply(fx) {
    const S = U.S, c = target(); if (!c) { U.toast('Add a video first'); return; }
    const done = U.busy('Finding the face…'), url = URL.createObjectURL(S.blobs[c.assetId]);
    try {
      const m = await tracker(), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
      const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight;
      const W = S.eng.w, H = S.eng.h, sw = v.videoWidth, sh = v.videoHeight, k = (c.fit === 'fill' ? Math.max : Math.min)(W / sw, H / sh);
      const kf = { x: [], y: [], s: [], r: [], o: [] }; let found = 0;
      for (let t = 0; t < c.dur; t += 0.1) {
        const at = Math.min(v.duration - 0.05, (c.in || 0) + t * (c.speed || 1));
        if (Math.abs(v.currentTime - at) > 0.001) await new Promise((ok) => { v.onseeked = ok; v.currentTime = at; });
        cv.getContext('2d').drawImage(v, 0, 0); last = null; await m.send({ image: cv });
        if (!last) { kf.o.push({ t, v: 0 }); continue; }
        found++;
        const zoom = M.propAt(c, 's', t), rot = M.propAt(c, 'r', t) * Math.PI / 180;
        const P = (i) => { let dx = (last[i].x - 0.5) * sw * k * zoom, dy = (last[i].y - 0.5) * sh * k * zoom; if (c.tf.fx) dx = -dx; return [W / 2 + M.propAt(c, 'x', t) * W + dx * Math.cos(rot) - dy * Math.sin(rot), H / 2 + M.propAt(c, 'y', t) * H + dx * Math.sin(rot) + dy * Math.cos(rot)]; };
        let a = P(33), b = P(263); if (a[0] > b[0]) [a, b] = [b, a];
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), l = P(234), r = P(454), face = Math.hypot(r[0] - l[0], r[1] - l[1]), size = face * fx[3];
        let p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (fx[2] === 'head') { const top = P(10); p = [top[0] + Math.sin(ang) * size * 0.3, top[1] - Math.cos(ang) * size * 0.3]; }
        kf.x.push({ t, v: (p[0] - W / 2) / W }); kf.y.push({ t, v: (p[1] - H / 2) / H }); kf.s.push({ t, v: size / (512 * Math.min(W / 512, H / 512)) }); kf.r.push({ t, v: ang * 180 / Math.PI }); kf.o.push({ t, v: 1 });
      }
      if (!found) { U.toast('No face found in this clip'); return; }
      const had = new Set(); S.p.tracks.forEach((tr) => tr.clips.forEach((q) => had.add(q.id)));
      await U.importBlobs([{ blob: await picture(fx[0]), name: fx[1] + '.png' }], { overlay: true, at: c.start });
      U.edit(() => S.p.tracks.forEach((tr) => tr.clips.forEach((q) => { if (!had.has(q.id)) { q.dur = c.dur; q.kf = kf; } })));
      U.toast(fx[1] + ' added');
    } finally { URL.revokeObjectURL(url); done(); }
  }
  const base = U.PANELS.sticker.build;
  U.PANELS.sticker.build = function (body) {
    const r = base.apply(this, arguments);
    body.prepend(U.h('div', null, U.h('small', null, 'FACE EFFECTS · follow the face'), U.h('div', { class: 'chips', 'data-lib': 'face' }, FX.map((f) => U.h('button', { class: 'chip', onclick: () => apply(f).catch((e) => U.toast('Face effect failed: ' + (e.message || e))) }, f[1])))));
    return r;
  };
})();
