/* Online video engine. Server code: video-server/app.py. No account or key in the browser. */
const API = 'https://rejuvini-genesis-video.hf.space/gradio_api/call/generate';

export async function generateOnline({ prompt, seconds, shape, detail, signal }) {
  const start = await fetch(API, { method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [prompt.slice(0, 500), seconds, shape, detail, -1] }) });
  if (!start.ok) throw new Error('The online maker is not available.');
  const { event_id } = await start.json();
  const text = await (await fetch(API + '/' + event_id, { signal })).text();
  const done = text.match(/event: complete\s*\ndata: (.*)/);
  if (!done) throw new Error(/quota|limit/i.test(text) ? 'Today’s free online time is used up. Try a shorter video, or use this device.' : 'The video did not finish.');
  const file = JSON.parse(done[1])[0];
  const res = await fetch((file.video || file).url, { signal });
  if (!res.ok) throw new Error('The finished video could not be downloaded.');
  return res.blob();
}
