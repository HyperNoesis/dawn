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

  // 3. leaving part way and coming back carries on from the saved pieces
  const store = new Map();
  global.caches = { open: async () => ({ match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined), put: async (k, r) => store.set(k, await r.arrayBuffer()) }) };
  const big = Uint8Array.from({ length: 600000 }, (_, i) => i % 251), from = [];
  const net = (cut) => async (url, init) => {
    const at = Number(/bytes=(\d+)-/.exec(init.headers.get('Range'))[1]); from.push(at); let sent = false;
    return new Response(new ReadableStream({ pull(c) { if (!sent) { sent = true; c.enqueue(big.slice(at, cut || big.length)); if (!cut) c.close(); return; } return new Promise(() => {}); } }), { status: 206, headers: { 'content-length': String(big.length - at) } });
  };
  const first = (await Wake.steadyFetch(net(300000), 5000, 3)('https://m.test/big.onnx')).body.getReader();
  await first.read();   // then the person leaves
  const again = new Uint8Array(await (await Wake.steadyFetch(net(0), 50, 3)('https://m.test/big.onnx')).arrayBuffer());
  assert.deepStrictEqual(from, [0, 300000]);
  assert.ok(Buffer.from(again).equals(Buffer.from(big)));
  console.log('PASS downloads stay and resume');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
