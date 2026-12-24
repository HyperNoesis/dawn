/* On-device video engine: Wan 2.1 T2V 1.3B (Apache 2.0) through Diffusers.js on WebGPU.
   No server, no key: the model downloads to this browser and runs on this device's graphics chip.
   UI lives in js/video-create.js. To remove the whole feature, see the note at the top of video.html. */
const LIB = new URL('../../vendor/diffusers/diffusers.min.js', import.meta.url).href; // the same copy the editor's AI video panel uses
const MODEL = 'Wan-AI/Wan2.1-T2V-1.3B-Diffusers';
const NEGATIVE = 'text, watermark, logo, blurry, low quality, distorted, flickering, camera shake';

let lib = null, pipe = null, abort = null;
let onLoad = () => {};

export async function check() {
  if (!navigator.gpu) return { ok: false, reason: 'This browser has no graphics access for it. Try Chrome or Edge on a computer.' };
  try {
    lib = lib || await import(LIB);
    return await lib.WanPipeline.checkAvailability(MODEL);
  } catch (e) { return { ok: false, reason: 'Could not load the video engine. Check your internet and reload.' }; }
}

export async function generate({ prompt, width, height, frames, steps, onDownload, onStage }) {
  lib = lib || await import(LIB);
  onLoad = onDownload;
  try {
    if (!pipe) {
      abort = new AbortController(); // stays with the pipeline: it also stops the weight downloads
      pipe = await lib.WanPipeline.from_pretrained(MODEL, { device_map: 'cpu', signal: abort.signal, progress_callback: (e) => onLoad(e) });
      pipe.enable_model_cpu_offload(); // one part on the graphics chip at a time, so it needs much less memory
    }
    const out = await pipe({
      prompt, negative_prompt: NEGATIVE, width, height,
      num_frames: frames, num_inference_steps: steps, guidance_scale: 5,
      generator: new lib.Generator().manual_seed(crypto.getRandomValues(new Uint32Array(1))[0]),
      progress_callback: (stage, step, total) => onStage(stage, step, total),
      signal: abort.signal,
    });
    return await lib.export_to_video(out.frames[0], undefined, 16);
  } catch (e) {
    await release(); // a lost or full graphics device cannot be reused; downloaded files stay cached
    throw e;
  }
}

export async function release() {
  const p = pipe; pipe = null;
  if (p) { try { await p.dispose(); } catch (e) {} }
}

export async function cancel() {
  if (abort) abort.abort(new DOMException('Cancelled', 'AbortError'));
}
