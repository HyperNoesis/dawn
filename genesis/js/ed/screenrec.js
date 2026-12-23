/* Screen recording into the project. Uses the browser's own screen picker; phone browsers do not offer it. */
(function (root) {
  'use strict';
  const U = root.EdUI; if (!U || !U.PANELS) return;
  const { h } = U;
  let rec = null;
  const can = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && root.MediaRecorder);
  async function start() {
    let stream; try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true }); } catch (e) { U.toast('Screen recording was not allowed'); return; }
    const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)), chunks = [];
    rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop()); const mime = rec.mimeType || 'video/webm'; rec = null; U.renderSheet();
      const blob = new Blob(chunks, { type: mime }); if (blob.size) await U.importBlobs([{ blob, name: 'Screen recording.' + (mime.includes('mp4') ? 'mp4' : 'webm') }]);
    };
    stream.getVideoTracks()[0].addEventListener('ended', stop); rec.start(1000); U.renderSheet();
  }
  function stop() { if (rec && rec.state !== 'inactive') rec.stop(); }
  U.PANELS.screenrec = {
    title: () => 'Screen record',
    build(body) {
      if (!can()) { body.append(h('small', { class: 'mut' }, 'This browser cannot record the screen. Record with your phone’s own screen recorder, then import the video.')); return; }
      body.append(h('small', { class: 'mut' }, rec ? 'Recording. Press Stop when you are done.' : 'Records a screen, window or tab and adds it to your video.'),
        h('div', { class: 'chips' }, h('button', { class: 'chip' + (rec ? ' on' : ''), 'data-rec': rec ? 'stop' : 'start', onclick: rec ? stop : start }, rec ? 'Stop' : 'Start recording')));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
