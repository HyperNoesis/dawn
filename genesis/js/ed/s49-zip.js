/* F599 helper: a tiny ZIP writer that stores files without compressing (PNG frames are already compressed). Pure, no DOM. */
(function (root) {
  'use strict';
  let T = null;
  function crc32(u8) {
    if (!T) { T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
  }
  const enc = (s) => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s) : Buffer.from(s));
  /* A writer: add(name, u8) one file at a time (so frames can be dropped from memory), finish() -> array of Uint8Array parts. */
  function writer() {
    const parts = [], dir = []; let off = 0, n = 0;
    const push = (u8) => { parts.push(u8); off += u8.length; };
    return {
      add(name, data) {
        const nm = enc(name), crc = crc32(data), h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
        h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
        dir.push({ nm, crc, size: data.length, off }); push(new Uint8Array(h.buffer)); push(nm); push(data); n++;
      },
      count: () => n,
      finish() {
        const start = off; dir.forEach((d) => {
          const h = new DataView(new ArrayBuffer(46));
          h.setUint32(0, 0x02014b50, true); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x0800, true); h.setUint16(10, 0, true); h.setUint16(12, 0, true); h.setUint16(14, 0x21, true);
          h.setUint32(16, d.crc, true); h.setUint32(20, d.size, true); h.setUint32(24, d.size, true); h.setUint16(28, d.nm.length, true); h.setUint32(42, d.off, true);
          push(new Uint8Array(h.buffer)); push(d.nm);
        });
        const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, dir.length, true); e.setUint16(10, dir.length, true); e.setUint32(12, off - start, true); e.setUint32(16, start, true);
        push(new Uint8Array(e.buffer)); return parts;
      }
    };
  }
  const api = { crc32, writer }; root.EdZip = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
