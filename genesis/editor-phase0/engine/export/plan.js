// @ts-check
/* Export planning, resume and queue. Pure: the encoder, muxer and storage are injected (Step 0.6 / 0.9 B14).
 * The export is cut into fixed segments (default 2 s). A segment is atomic: it is written to the sink, then recorded as done.
 * After a crash or a killed tab, the queue restores the job and continues from the first segment not recorded. */
import { TICKS_PER_SECOND as TPS } from '../../core/time/ticks.js';

export function planSegments(durationTicks, fps, segmentSeconds = 2) {
  const total = Math.floor((durationTicks * fps.num) / (fps.den * TPS) + 1e-9), per = Math.max(1, Math.round((segmentSeconds * fps.num) / fps.den)), segs = [];
  for (let s = 0, i = 0; s < total; s += per, i++) segs.push({ index: i, startFrame: s, endFrame: Math.min(total, s + per) });
  return { totalFrames: total, framesPerSegment: per, segments: segs };
}

/** Fast stable hash (FNV-1a) of a project + settings so a resume refuses to continue against a changed edit. */
export function jobHash(project, settings) {
  const str = JSON.stringify([project.sequences, project.assets, project.canvas, project.fps, settings]); let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** Preflight before the first frame is rendered. Honest messages, no surprises half-way. */
export function preflight({ codecs, wantCodec, freeBytes, bitrate, durationSeconds, width, height, maxPixels }) {
  const issues = [], size = Math.round((bitrate / 8) * durationSeconds * 1.1);
  if (codecs && codecs[wantCodec] === false) issues.push({ code: 'codec', fatal: true, message: `This device cannot encode ${wantCodec}. Try H.264.` });
  if (freeBytes != null && size * 1.5 > freeBytes) issues.push({ code: 'storage', fatal: true, message: `Needs about ${(size / 1e6).toFixed(0)} MB free; only ${(freeBytes / 1e6).toFixed(0)} MB available.` });
  if (maxPixels && width * height > maxPixels) issues.push({ code: 'size', fatal: true, message: 'Resolution is above what this device can encode.' });
  if (durationSeconds > 600 && freeBytes == null) issues.push({ code: 'storage-unknown', fatal: false, message: 'Could not check free storage for a long export.' });
  return { ok: !issues.some((i) => i.fatal), estimatedBytes: size, issues };
}

/** Runs one job. deps: { renderSegment(seg)->Promise<Uint8Array|chunks>, sink:{writeSegment(i,data), finish()->Promise<any>}, signal } */
export async function runJob(job, deps) {
  const plan = planSegments(job.durationTicks, job.fps, job.segmentSeconds);
  job.total = plan.segments.length; job.state = 'running';
  for (const seg of plan.segments) {
    if (job.done.includes(seg.index)) continue;
    if (deps.signal && deps.signal.aborted) { job.state = 'paused'; return job; }
    const data = await deps.renderSegment(seg, job);
    if (deps.signal && deps.signal.aborted) { job.state = 'paused'; return job; } // an aborted segment is NOT recorded: it is redone
    await deps.sink.writeSegment(seg.index, data);
    job.done.push(seg.index); job.progress = job.done.length / job.total;
    if (deps.onProgress) await deps.onProgress(job);
  }
  job.result = await deps.sink.finish(); job.state = 'done'; job.progress = 1; return job;
}

/** Export queue. Serialisable, so it survives a killed tab. */
export function createQueue(saved) {
  const jobs = saved ? JSON.parse(JSON.stringify(saved)) : [];
  for (const j of jobs) if (j.state === 'running') j.state = 'paused'; // the tab died mid-run: resumable
  let n = jobs.length;
  return {
    add(spec) { const j = { id: 'job_' + (++n), state: 'queued', done: [], progress: 0, ...spec }; jobs.push(j); return j; },
    next: () => jobs.find((j) => j.state === 'queued' || j.state === 'paused') || null,
    /** Resume is refused when the edit changed since the segments were written. */
    canResume(job, project) { return job.hash === jobHash(project, job.settings); },
    discard(id) { const i = jobs.findIndex((j) => j.id === id); if (i >= 0) jobs.splice(i, 1); },
    list: () => jobs, serialize: () => JSON.parse(JSON.stringify(jobs))
  };
}

/** Sink that keeps only one segment in memory and streams it to a writable (e.g. an OPFS file handle). */
export function createStreamSink(writable, { onFinish, resumeFrom = 0 } = {}) {
  const pending = new Map(); let next = resumeFrom, written = 0, peak = 0, held = 0;
  return {
    async writeSegment(i, data) { pending.set(i, data); held += data.length; peak = Math.max(peak, held);
      while (pending.has(next)) { const d = pending.get(next); pending.delete(next); held -= d.length; await writable.write(d); written += d.length; next++; } },
    async finish() { if (pending.size) throw new Error('missing segment ' + next); await writable.close(); return onFinish ? onFinish(written) : { bytes: written }; },
    stats: () => ({ written, peakHeldBytes: peak })
  };
}
