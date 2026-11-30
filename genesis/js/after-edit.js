/** Plain camera recording, then background replacement on a saved recording. No model loads until Process is tapped. */
(function () {
  const VS = window.VS, $ = (id) => document.getElementById(id);
  let stream = null, rec = null, picked = null, ctl = null;
  const say = (t) => { $('msg').textContent = t; };
  const link = (blob, name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.textContent = text; return a; };

  function stopCamera() { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; $('live').srcObject = null; $('rec').disabled = true; $('cam').textContent = 'Start camera'; }
  $('cam').onclick = async () => {
    if (rec) return say('Stop the recording first.');
    if (stream) return stopCamera();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      $('live').srcObject = stream; $('rec').disabled = false; $('cam').textContent = 'Stop camera'; say('');
    } catch (e) { say('Camera did not start: ' + e.message); }
  };
  $('rec').onclick = () => {
    if (rec) return rec.stop();
    const mime = VS.pickRecorderMime(), chunks = [];
    rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 4000000 } : undefined);
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      const blob = new Blob(chunks, { type: rec.mimeType }); rec = null; $('rec').textContent = 'Record';
      try { await VS.storage.saveRecording(blob, { title: 'Plain recording', createdAt: new Date().toLocaleString(), plain: true }); say('Saved. '); await list(); }
      catch (e) { say('Could not save (' + (e && e.message) + '). Download it now. '); }
      $('msg').appendChild(link(blob, 'genesis-' + Date.now() + '.' + VS.extForMime(blob.type), 'Download original'));
    };
    rec.start(2000); $('rec').textContent = 'Stop recording'; say('Recording. Keep this screen open.');
  };

  async function list() {
    const items = (await VS.storage.listRecordings()).sort((a, b) => b.createdAt - a.createdAt);
    $('list').textContent = items.length ? '' : 'Nothing saved yet.';
    items.forEach((r) => {
      const li = document.createElement('li'), b = document.createElement('button'); b.textContent = 'Edit';
      li.textContent = ((r.meta && r.meta.title) || 'Studio recording') + ' · ' + ((r.meta && r.meta.createdAt) || ''); li.appendChild(b); $('list').appendChild(li);
      b.onclick = async () => {
        if (ctl) return;
        const full = r.blob ? r : await VS.storage.getRecording(r.id); if (!full || !full.blob) return say('That recording could not be opened.');
        picked = full; $('edit').hidden = false; $('src').src = URL.createObjectURL(full.blob); $('out').hidden = true; $('done').textContent = ''; $('status').textContent = '';
        $('picked').textContent = r.meta && r.meta.plain ? 'Original camera footage.' : 'This recording may already have a background baked in. Plain recordings work best.';
        $('edit').scrollIntoView();
      };
    });
  }

  new VS.StaticEnvironmentProvider().list().filter((e) => !/custom/i.test(e.type)).forEach((e) => $('scene').add(new Option(e.name, e.id)));

  $('go').onclick = async () => {
    if (ctl) return ctl.abort();
    if (rec) { $('status').textContent = 'Stop the recording first.'; return; }
    if (!VS.Enhance.supported()) { $('status').textContent = 'This browser cannot process video. Use current Chrome.'; return; }
    stopCamera(); ctl = new AbortController(); $('go').textContent = 'Cancel'; $('done').textContent = ''; $('out').hidden = true;
    let lock = null, start = 0, first = 0;
    try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
    try {
      const file = $('pic').files[0], source = picked;
      const result = await VS.Enhance.run({
        model: 'ultramatte-full', blob: source.blob, jobId: 'um-' + source.id, fps: 15, signal: ctl.signal,
        envId: file ? 'custom-after-edit' : $('scene').value, envBitmap: file ? await createImageBitmap(file) : undefined,
        onProgress: (p) => {
          let eta = '';
          if (p.phase === 'matting') { if (!start) { start = Date.now(); first = p.done; } else if (p.done > first) eta = ' · about ' + Math.ceil((Date.now() - start) / (p.done - first) * (p.total - p.done) / 60000) + ' min left'; }
          $('status').textContent = ({ model: 'Preparing', matting: 'Cutting you out', rendering: 'Adding background' }[p.phase] || p.phase) + ' ' + p.done + '/' + p.total + eta;
        }
      });
      $('out').src = URL.createObjectURL(result.blob); $('out').hidden = false;
      $('done').appendChild(link(result.blob, 'genesis-edit-' + Date.now() + '.webm', 'Export (download WebM)'));
      const s = result.stats;
      $('status').textContent = 'Done' + (result.audio ? ' with sound.' : ' without sound.') + (result.truncated ? ' Only the first 2 minutes were processed.' : '') + ' This run: ' + s.frames + ' frames cut, tracker used on ' + s.trackedFrames + ', ' + s.refinedTiles + ' edge patches refined.';
      try { await VS.storage.saveRecording(result.blob, { title: 'Background edit', createdAt: new Date().toLocaleString() }); await list(); }
      catch (e) { $('status').textContent += ' Not saved in the app: download it now.'; }
    } catch (e) { $('status').textContent = e.name === 'AbortError' ? 'Cancelled. Tap Process to continue.' : 'Processing failed: ' + e.message; }
    finally { if (lock) lock.release().catch(() => {}); ctl = null; $('go').textContent = 'Process with UltraMatte Full'; }
  };
  list().catch((e) => say('Could not read saved recordings: ' + e.message));
})();
