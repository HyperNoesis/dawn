/* Genesis Editor Pro: persistence (own IndexedDB for derived data; projects and media via GenesisStore) + media analysis (thumbnails, waveforms). */
(function (root) {
  'use strict';
  const DB = 'genesis-editor-pro', V = 3;
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, V);
      r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' }); if (!d.objectStoreNames.contains('media')) d.createObjectStore('media'); if (!d.objectStoreNames.contains('cache')) d.createObjectStore('cache'); ['versions', 'templates', 'jobs'].forEach((n) => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); }); if (!d.objectStoreNames.contains('jobchunks')) d.createObjectStore('jobchunks'); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => { const t = d.transaction(store, mode); const out = fn(t.objectStore(store)); t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  }
  /* Projects and media live in the one Genesis store (js/services/store.js). This database keeps only derived data
     (thumbnails, mattes), versions, templates and export jobs. Without the store (Node tests) it falls back to itself. */
  const one = () => (root.GenesisStore ? root.GenesisStore.shared() : null);
  const ready = async () => { const s = one(); if (s) await s.ready(); return s; };
  const putProject = async (p) => { const s = await ready(); return s ? s.putProject(p) : tx('projects', 'readwrite', (st) => st.put(p)); };
  const getProject = async (id) => { const s = await ready(); return s ? s.loadProject(id) : tx('projects', 'readonly', (st) => st.get(id)); };
  const listProjects = async () => { const s = await ready(); return s ? s.listProjects() : ((await tx('projects', 'readonly', (st) => st.getAll())) || []).sort((a, b) => b.updated - a.updated); };
  const delProject = async (id) => { const s = await ready(); return s ? s.delProject(id) : tx('projects', 'readwrite', (st) => st.delete(id)); };
  const putMedia = async (id, blob, meta) => {
    const s = await ready(); if (!s) return tx('media', 'readwrite', (st) => st.put({ blob, meta: meta || {} }, id));
    const old = await s.getAsset(id);
    await s._put({ id, blob, mime: blob.type || '', size: blob.size || 0, hash: null, source: old ? old.source : 'import', created: old ? old.created : Date.now(), meta: meta || {} });
  };
  const getMedia = async (id) => { const s = await ready(); if (!s) return tx('media', 'readonly', (st) => st.get(id)); const r = await s.getAsset(id); return r ? { blob: r.blob, meta: r.meta || {} } : undefined; };
  /* Removing a project never removes a Studio take: takes belong to the Library. */
  const delMedia = async (id) => { cacheDrop(id); const s = await ready(); if (!s) return tx('media', 'readwrite', (st) => st.delete(id)); const r = await s.getAsset(id); if (r && r.source !== 'studio') await s.deleteAsset(id); };
  /* derived data (thumbnails, waveform peaks) is cached in IndexedDB so reopening a project does not decode every clip again. Best effort: failures are ignored. */
  const cacheGet = (key) => tx('cache', 'readonly', (s) => s.get(key)).catch(() => undefined);
  const cachePut = (key, val) => tx('cache', 'readwrite', (s) => s.put(val, key)).catch(() => undefined);
  const cachePut2 = cachePut, cacheDel = (key) => tx('cache', 'readwrite', (s) => s.delete(key)).catch(() => undefined);
  function cacheDrop(id) {
    open().then((d) => { const t = d.transaction('cache', 'readwrite'), s = t.objectStore('cache'); ['th:', 'pk:', 'mt:'].forEach((p) => s.delete(IDBKeyRange.bound(p + id + ':', p + id + ':\uffff'))); }).catch(() => undefined);
  }

  /* ---- version history, templates, resumable export jobs ---- */
  const putVersion = (v) => tx('versions', 'readwrite', (s) => s.put(v));
  const listVersions = async (pid) => ((await tx('versions', 'readonly', (s) => s.getAll())) || []).filter((v) => v.pid === pid).sort((a, b) => b.t - a.t);
  const delVersion = (id) => tx('versions', 'readwrite', (s) => s.delete(id));
  const delVersionsOf = async (pid) => { for (const v of await listVersions(pid)) await delVersion(v.id); };
  const putTemplate = (t) => tx('templates', 'readwrite', (s) => s.put(t));
  const listTemplates = async () => ((await tx('templates', 'readonly', (s) => s.getAll())) || []).sort((a, b) => b.created - a.created);
  const delTemplate = (id) => tx('templates', 'readwrite', (s) => s.delete(id));
  const putJob = (j) => tx('jobs', 'readwrite', (s) => s.put(j));
  const getJob = (id) => tx('jobs', 'readonly', (s) => s.get(id));
  const listJobs = async () => (await tx('jobs', 'readonly', (s) => s.getAll())) || [];
  const putJobChunk = (key, val) => tx('jobchunks', 'readwrite', (s) => s.put(val, key));
  const getJobChunk = (key) => tx('jobchunks', 'readonly', (s) => s.get(key));
  const delJob = async (id) => { await tx('jobs', 'readwrite', (s) => s.delete(id)); const d = await open(); await new Promise((res) => { const t = d.transaction('jobchunks', 'readwrite'); t.objectStore('jobchunks').delete(IDBKeyRange.bound(id + ':', id + ':\uffff')); t.oncomplete = res; t.onerror = res; t.onabort = res; }); };

  /* ---- probing ---- */
  function kindOf(blob, name) {
    const t = (blob.type || '').toLowerCase(), n = (name || '').toLowerCase();
    if (t.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif)$/.test(n)) return 'image';
    if (t.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|flac)$/.test(n)) return 'audio';
    return 'video';
  }
  function probe(blob, name) {
    const kind = kindOf(blob, name), url = URL.createObjectURL(blob);
    return new Promise((res, rej) => {
      if (kind === 'image') { const im = new Image(); im.onload = () => res({ kind, url, w: im.naturalWidth, h: im.naturalHeight, dur: 0, img: im }); im.onerror = () => rej(new Error('Image could not be read')); im.src = url; return; }
      const el = document.createElement(kind === 'audio' ? 'audio' : 'video'); el.preload = 'metadata'; el.muted = true; el.playsInline = true;
      const to = setTimeout(() => rej(new Error('Could not read this file')), 15000);
      el.onloadedmetadata = () => {
        clearTimeout(to);
        const fin = () => res({ kind, url, w: el.videoWidth || 0, h: el.videoHeight || 0, dur: el.duration || 0 });
        if (!isFinite(el.duration)) { el.currentTime = 1e7; el.ontimeupdate = () => { el.ontimeupdate = null; el.currentTime = 0; fin(); }; } else fin();
      };
      el.onerror = () => { clearTimeout(to); rej(new Error('Unsupported or damaged file')); };
      el.src = url;
    });
  }

  /* ---- thumbnails: n frames across the asset ---- */
  async function frames(url, dur, n, h) {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise((r) => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 6000); });
    const out = [], c = document.createElement('canvas'), x = c.getContext('2d');
    const w = Math.round(h * ((v.videoWidth || 16) / (v.videoHeight || 9))); c.width = w; c.height = h;
    for (let i = 0; i < n; i++) {
      const t = Math.min(Math.max(0, dur - 0.05), (i + 0.5) * dur / n);
      await new Promise((r) => { let done = false; const f = () => { if (!done) { done = true; r(); } }; v.onseeked = f; v.currentTime = t; setTimeout(f, 1200); });
      try { x.drawImage(v, 0, 0, w, h); out.push(c.toDataURL('image/jpeg', 0.6)); } catch (e) { out.push(''); }
    }
    v.removeAttribute('src'); v.load(); return { urls: out, w, t: dur / n };
  }
  /* Where the action is: edge + motion weighted centre of a clip's frames, as 0..1 of the source. */
  async function saliency(url, dur, n) {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise((r) => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 6000); });
    const W = 48, H = Math.max(8, Math.round(W * (v.videoHeight || 9) / (v.videoWidth || 16))), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
    let sx = 0, sy = 0, sw = 0, prev = null;
    for (let i = 0; i < n; i++) {
      const t = Math.min(Math.max(0, dur - 0.05), (i + 0.5) * dur / n);
      await new Promise((r) => { let d = false; const f = () => { if (!d) { d = true; r(); } }; v.onseeked = f; v.currentTime = t; setTimeout(f, 1200); });
      let d; try { x.drawImage(v, 0, 0, W, H); d = x.getImageData(0, 0, W, H).data; } catch (e) { continue; }
      const L = new Float32Array(W * H); for (let k = 0; k < W * H; k++) L[k] = d[k * 4] * 0.3 + d[k * 4 + 1] * 0.59 + d[k * 4 + 2] * 0.11;
      for (let yy = 1; yy < H - 1; yy++) for (let xx = 1; xx < W - 1; xx++) {
        const k = yy * W + xx, g = Math.abs(L[k + 1] - L[k - 1]) + Math.abs(L[k + W] - L[k - W]), m = prev ? Math.abs(L[k] - prev[k]) : 0, wt = g + 2 * m;
        sx += wt * (xx + 0.5) / W; sy += wt * (yy + 0.5) / H; sw += wt;
      }
      prev = L;
    }
    v.removeAttribute('src'); v.load(); return sw > 0 ? { x: sx / sw, y: sy / sw } : { x: 0.5, y: 0.5 };
  }
  /* Track a chosen point through sampled frames. Local clip times are preserved for editable transform keyframes. */
  async function saliencyTrack(url, samples, seed) {
    if (!Array.isArray(samples) || samples.length < 2) throw new Error('At least two tracking samples are required');
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
    await new Promise((resolve, reject) => {
      let finished = false;
      const done = (err) => { if (finished) return; finished = true; clearTimeout(timer);
        v.removeEventListener('loadeddata', loaded); v.removeEventListener('error', failed);
        if (err) reject(err); else resolve();
      };
      const loaded = () => done(); const failed = () => done(new Error('Could not read this video for subject tracking'));
      const timer = setTimeout(() => done(new Error('Video loading timed out during subject tracking')), 8000);
      v.addEventListener('loadeddata', loaded); v.addEventListener('error', failed); v.src = url;
      if (v.readyState >= 2) Promise.resolve().then(loaded);
    });
    const W = 48, H = Math.max(8, Math.round(W * (v.videoHeight || 9) / (v.videoWidth || 16)));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    let focus = { x: Math.max(0, Math.min(1, seed && Number.isFinite(Number(seed.x)) ? Number(seed.x) : 0.5)), y: Math.max(0, Math.min(1, seed && Number.isFinite(Number(seed.y)) ? Number(seed.y) : 0.5)) };
    let previous = null; const output = [];
    try {
      for (const sample of samples.slice(0, 24)) {
        const last = Math.max(0, (Number(v.duration) || 0) - 0.05), target = Math.max(0, Math.min(last, Number(sample.source) || 0));
        if (Math.abs((v.currentTime || 0) - target) > 0.01) {
          await new Promise((resolve) => {
            let finished = false;
            const done = () => { if (finished) return; finished = true; clearTimeout(timer); v.removeEventListener('seeked', done); resolve(); };
            const timer = setTimeout(done, 1400); v.addEventListener('seeked', done);
            try { v.currentTime = target; } catch (_) { done(); }
          });
        }
        try { ctx.drawImage(v, 0, 0, W, H); } catch (_) { continue; }
        let px; try { px = ctx.getImageData(0, 0, W, H).data; } catch (_) { continue; }
        const lum = new Float32Array(W * H);
        for (let k = 0; k < W * H; k++) lum[k] = px[k * 4] * 0.3 + px[k * 4 + 1] * 0.59 + px[k * 4 + 2] * 0.11;
        let sx = 0, sy = 0, sw = 0;
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
          const k = y * W + x;
          const edge = Math.abs(lum[k + 1] - lum[k - 1]) + Math.abs(lum[k + W] - lum[k - W]);
          const motion = previous ? Math.abs(lum[k] - previous[k]) : 0;
          const nx = (x + 0.5) / W, ny = (y + 0.5) / H, dx = nx - focus.x, dy = ny - focus.y;
          const prior = Math.exp(-(dx * dx + dy * dy) / (2 * 0.22 * 0.22));
          const weight = (2 + edge + motion * 2) * (0.18 + prior * 1.5);
          sx += nx * weight; sy += ny * weight; sw += weight;
        }
        if (sw > 0) {
          let tx = sx / sw, ty = sy / sw, dx = tx - focus.x, dy = ty - focus.y;
          const distance = Math.hypot(dx, dy), maxStep = 0.2;
          if (distance > maxStep) { dx *= maxStep / distance; dy *= maxStep / distance; }
          focus = { x: Math.max(0, Math.min(1, focus.x + dx * 0.7)), y: Math.max(0, Math.min(1, focus.y + dy * 0.7)) };
        }
        output.push({ t: Math.max(0, Number(sample.t) || 0), x: focus.x, y: focus.y });
        previous = lum;
      }
    } finally { v.removeAttribute('src'); v.load(); }
    if (output.length < 2) throw new Error('Could not track a subject in enough frames');
    return output;
  }
  /* Sample low-resolution colour histograms at local timeline times for editor scene-cut detection. */
  async function sceneSamples(url, samples) {
    if (!url || !Array.isArray(samples) || samples.length < 2) throw new Error('A video and at least two sample times are required');
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
    await new Promise((resolve,reject)=>{
      let done=false;
      const finish=(err)=>{if(done)return;done=true;clearTimeout(timer);v.removeEventListener('loadeddata',loaded);v.removeEventListener('error',failed);if(err)reject(err);else resolve();};
      const loaded=()=>finish(),failed=()=>finish(new Error('Could not read the video for scene analysis'));
      const timer=setTimeout(()=>finish(new Error('Video loading timed out during scene analysis')),8000);
      v.addEventListener('loadeddata',loaded);v.addEventListener('error',failed);v.src=url;
      if(v.readyState>=2)Promise.resolve().then(loaded);
    });
    const W=48,H=Math.max(8,Math.round(W*(v.videoHeight||9)/(v.videoWidth||16))),cv=document.createElement('canvas');
    cv.width=W;cv.height=H;const x=cv.getContext('2d',{willReadFrequently:true});
    if(!x){v.removeAttribute('src');v.load();throw new Error('Canvas analysis is unavailable');}
    const out=[];
    try{
      for(const s of samples.slice(0,300)){
        const target=Math.max(0,Math.min(Math.max(0,(v.duration||0)-0.04),Number(s.source)||0));
        if(Math.abs((v.currentTime||0)-target)>0.015){
          await new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);v.removeEventListener('seeked',finish);resolve();};
            const timer=setTimeout(finish,1600);v.addEventListener('seeked',finish);try{v.currentTime=target;}catch(_){finish();}});
        }
        try{x.drawImage(v,0,0,W,H);}catch(_){continue;}
        let pixels;try{pixels=x.getImageData(0,0,W,H).data;}catch(_){continue;}
        const hist=new Array(64).fill(0);let mean=0;
        for(let i=0;i<W*H;i++){
          const p=i*4,r=pixels[p]>>6,g=pixels[p+1]>>6,b=pixels[p+2]>>6;
          hist[(r<<4)|(g<<2)|b]++;mean+=pixels[p]*0.3+pixels[p+1]*0.59+pixels[p+2]*0.11;
        }
        const n=W*H;for(let k=0;k<hist.length;k++)hist[k]/=n;
        out.push({t:Math.max(0,Number(s.t)||0),hist,mean:mean/n});
      }
    }finally{v.removeAttribute('src');v.load();}
    if(out.length<2)throw new Error('Not enough usable video frames for scene analysis');
    return out;
  }
  const frameCache = new Map();
  function thumbs(id, url, dur, n, h) {
    if (!frameCache.has(id)) {
      const key = 'th:' + id + ':' + n + ':' + (h || 56);
      frameCache.set(id, (async () => {
        const hit = await cacheGet(key); if (hit && hit.urls && hit.urls.length && hit.urls.every(Boolean)) return hit;
        const f = await frames(url, dur, n, h || 56); if (f.urls.length && f.urls.every(Boolean)) cachePut(key, f); return f;
      })().catch(() => ({ urls: [], w: 0, t: 1 })));
    }
    return frameCache.get(id);
  }
  async function posterOf(blob) {
    const url = URL.createObjectURL(blob);
    try { const f = await frames(url, 0.6, 1, 120); return f.urls[0]; } finally { URL.revokeObjectURL(url); }
  }

  /* ---- waveform peaks at 20/s ---- */
  const peakCache = new Map();
  function peaks(id, blob) {
    if (peakCache.has(id)) return peakCache.get(id);
    const pr = (async () => {
      if (blob.size > 90 * 1024 * 1024) return null;
      const hit = await cacheGet('pk:' + id + ':20'); if (hit instanceof Float32Array) return hit;
      const AC = root.AudioContext || root.webkitAudioContext; const ac = new AC();
      try {
        const buf = await ac.decodeAudioData(await blob.arrayBuffer());
        const ch = buf.getChannelData(0), per = Math.floor(buf.sampleRate / 20), n = Math.ceil(ch.length / per), out = new Float32Array(n); let mx = 0;
        for (let i = 0; i < n; i++) { let m = 0; const a = i * per, b = Math.min(ch.length, a + per); for (let j = a; j < b; j += 8) { const v = Math.abs(ch[j]); if (v > m) m = v; } out[i] = m; if (m > mx) mx = m; }
        if (mx > 0) for (let i = 0; i < n; i++) out[i] /= mx;
        cachePut('pk:' + id + ':20', out); return out;
      } catch (e) { return null; } finally { try { ac.close(); } catch (e2) { /* ignore */ } }
    })();
    peakCache.set(id, pr); return pr;
  }
  async function snapshotImage(canvas, w) {
    const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * canvas.height / canvas.width);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.7);
  }

  root.EdStore = { open, putProject, getProject, listProjects, delProject, putMedia, getMedia, delMedia, kindOf, probe, thumbs, posterOf, peaks, snapshotImage, saliency, saliencyTrack, sceneSamples, putVersion, listVersions, delVersion, delVersionsOf, putTemplate, listTemplates, delTemplate, putJob, getJob, listJobs, putJobChunk, getJobChunk, delJob, cacheGet, cachePut: cachePut2, cacheDel };
})(typeof window !== 'undefined' ? window : globalThis);
