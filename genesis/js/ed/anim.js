/* Genesis Editor Pro: animated images (GIF, animated WebP/PNG). Frames are decoded once with WebCodecs ImageDecoder into bitmaps;
   the engine picks the frame for the playhead and loops. Still images and browsers without ImageDecoder keep working as before. */
(function (root) {
  'use strict';
  const MAX_FRAMES = 300, MAX_PIXELS = 60e6;
  const supported = () => !!root.ImageDecoder;
  const isCandidate = (blob, name) => /^image\/(gif|webp|apng)$/.test(blob.type || '') || /\.(gif|webp|apng)$/i.test(name || '') || (blob.type === 'image/png' && /\.apng$/i.test(name || ''));
  /* -> { frames: [{ bmp, d }], total } (seconds) or null when the image is not animated / cannot be decoded */
  async function load(blob, name) {
    if (!supported() || !isCandidate(blob, name)) return null;
    let dec; try {
      dec = new ImageDecoder({ data: blob.stream(), type: blob.type || (/\.webp$/i.test(name) ? 'image/webp' : 'image/gif') }); await dec.tracks.ready;
      const tr = dec.tracks.selectedTrack, n = tr ? tr.frameCount : 0; if (!tr || !tr.animated || n < 2) { dec.close(); return null; }
      const frames = []; let total = 0, px = 0;
      for (let i = 0; i < Math.min(n, MAX_FRAMES); i++) {
        const r = await dec.decode({ frameIndex: i }), f = r.image; px += f.displayWidth * f.displayHeight; if (px > MAX_PIXELS) { f.close(); break; }
        const d = Math.max(0.02, (f.duration || 100000) / 1e6); frames.push({ bmp: await createImageBitmap(f), d }); total += d; f.close();
      }
      dec.close(); return frames.length > 1 ? { frames, total } : null;
    } catch (_) { try { dec && dec.close(); } catch (e) { /* ignore */ } return null; }
  }
  /* frame for local time lt (loops) */
  function frameAt(anim, lt) {
    let t = anim.total > 0 ? ((lt % anim.total) + anim.total) % anim.total : 0;
    for (let i = 0; i < anim.frames.length; i++) { if (t < anim.frames[i].d) return anim.frames[i].bmp; t -= anim.frames[i].d; }
    return anim.frames[anim.frames.length - 1].bmp;
  }
  root.EdAnim = { supported, isCandidate, load, frameAt };
})(typeof window !== 'undefined' ? window : globalThis);
