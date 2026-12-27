// The song maker adapter: our words go into the right inputs, hidden state is padded, a changed Space is refused.
const assert = require('assert');
(async () => {
  const S = await import('../../supabase/functions/genesis-music-ai/space.mjs');
  const P = (label, d) => ({ label, parameter_name: label, parameter_has_default: d !== undefined, parameter_default: d === undefined ? null : d });
  const params = [P('Song Description'), P('Prompt'), P('Lyrics'), P('Audio Duration (seconds)', -1), P('batch size', 2), P('Audio Format', 'flac'), P('LM Temperature', 0.85)];
  assert.deepStrictEqual(S.buildInputs(params, { prompt: 'p', singing: false, lyrics: 'x', seconds: 30 }), [null, 'p', '[Instrumental]', 30, 1, 'mp3', 0.85]);
  assert.strictEqual(S.buildInputs(params, { prompt: 'p', singing: true, lyrics: 'words', seconds: 30 })[2], 'words');
  assert.throws(() => S.buildInputs(params.slice(2), { prompt: 'p' }), /changed/);
  const config = { dependencies: [{ api_name: 'generation_wrapper', inputs: [1, 2, 3] }], components: [{ id: 1, type: 'textbox' }, { id: 2, type: 'state' }, { id: 3, type: 'number' }] };
  assert.deepStrictEqual(S.padState(config, ['a', 5]), ['a', null, 5]);
  assert.throws(() => S.padState(config, ['a']), /changed/);
  assert.strictEqual(S.findAudio([{ __type__: 'update' }, { value: { url: 'https://x/file=a.mp3' } }]).url, 'https://x/file=a.mp3');
  console.log('s73 song adapter: all passed');
})().catch((e) => { console.error(e); process.exit(1); });
