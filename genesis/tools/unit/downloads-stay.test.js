/* Downloads must survive app updates, and a stalled model download must carry on from where it stopped. */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
const Wake = require(path.join(root, 'js/wake-local.js'));

(async () => {
  // 1. updating the service worker keeps every download
  const names = ['genesis-shell-old', 'genesis-runtime-v1', 'genesis-models-v1', 'transformers-cache', 'kokoro-voices'];
  const deleted = [], handlers = {};
  const caches = { keys: async () => names, delete: async (n) => deleted.push(n), open: async () => ({ keys: async () => [], put: async () => {} }) };
  const self = { addEventListener: (n, f) => { handlers[n] = f; }, clients: { claim() {} }, location: { origin: 'https://x.test' }, skipWaiting() {} };
  new Function('self', 'caches', fs.readFileSync(path.join(root, 'sw.js'), 'utf8'))(self, caches);
  let done; handlers.activate({ waitUntil: (p) => { done = p; } }); await done;
  assert.deepStrictEqual(deleted.sort(), ['genesis-runtime-v1', 'genesis-shell-old']);

  // 2. a download that goes quiet part way resumes and arrives whole
  const data = Uint8Array.from({ length: 1000 }, (_, i) => i % 251), asked = [];
  const real = async (url, init) => {
    const from = Number(/bytes=(\d+)-/.exec(init.headers.get('Range'))[1]); asked.push(from);
    let sent = false;
    const body = new ReadableStream({ pull(c) {
      if (asked.length === 1) { if (!sent) { sent = true; c.enqueue(data.slice(0, 300)); return; } return new Promise(() => {}); }   // stalls at 30%
      c.enqueue(data.slice(from)); c.close();
    } });
    return new Response(body, { status: 206, headers: { 'content-length': String(data.length - from) } });
  };
  const got = new Uint8Array(await (await Wake.steadyFetch(real, 50, 3)('https://m.test/model.onnx')).arrayBuffer());
  assert.deepStrictEqual(asked, [0, 300]);
  assert.deepStrictEqual(got, data);
  console.log('PASS downloads stay and resume');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
