// @ts-check
/* Streamed output: segments go to OPFS (or any writer) as produced, never accumulated in memory.
 * The manifest is written only after a segment's bytes are safe, so a crash never lists a partial segment. */
export function memoryWriter() {
  const files = new Map();
  return { files, async write(n, b) { files.set(n, b); }, async read(n) { return files.get(n) || null; }, async list() { return [...files.keys()]; }, async remove(n) { files.delete(n); } };
}
/** Browser writer: dir is an OPFS FileSystemDirectoryHandle. */
export function opfsWriter(dir) {
  return {
    async write(n, b) { const w = await (await dir.getFileHandle(n, { create: true })).createWritable(); await w.write(b); await w.close(); },
    async read(n) { try { return new Uint8Array(await (await (await dir.getFileHandle(n)).getFile()).arrayBuffer()); } catch (_) { return null; } },
    async list() { const o = []; for await (const k of dir.keys()) o.push(k); return o; },
    async remove(n) { try { await dir.removeEntry(n); } catch (_) { /* already gone */ } }
  };
}
const seg = (i) => 'seg-' + String(i).padStart(6, '0') + '.bin';
export function createSink(writer) {
  return {
    async write(i, bytes) { await writer.write(seg(i), bytes); const m = await this.segments(); if (!m.includes(i)) m.push(i); m.sort((a, b) => a - b); await writer.write('manifest.json', new TextEncoder().encode(JSON.stringify({ done: m }))); },
    async segments() { const b = await writer.read('manifest.json'); if (!b) return []; try { return JSON.parse(new TextDecoder().decode(b)).done || []; } catch (_) { return []; } },
    async readAll(total) { const parts = []; for (let i = 0; i < total; i++) { const b = await writer.read(seg(i)); if (!b) throw new Error('missing segment ' + i); parts.push(b); } return parts; },
    async clear() { for (const n of await writer.list()) await writer.remove(n); }
  };
}
