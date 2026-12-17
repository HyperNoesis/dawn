const assert = require('assert'), cp = require('child_process'), fsx = require('fs'), os = require('os'), path = require('path'), M = require('../../js/ed/model.js'), X = require('../../js/ed/s42-interchange.js');
const p = M.newProject('Trip edit', '9:16'); p.fps = 30;
p.assets.a1 = { id: 'a1', kind: 'video', name: 'beach.mp4', dur: 30, w: 1920, h: 1080 }; p.assets.a2 = { id: 'a2', kind: 'video', name: 'city.mov', dur: 20, w: 1920, h: 1080 }; p.assets.m1 = { id: 'm1', kind: 'audio', name: 'song.mp3', dur: 120 };
const c1 = M.baseClip({ type: 'video', assetId: 'a1', dur: 5, in: 2 }), c2 = M.baseClip({ type: 'video', assetId: 'a2', dur: 4, in: 0 }); c2.speed = 2; M.addClip(p, c1); M.addClip(p, c2);
const ov = M.baseClip({ type: 'video', assetId: 'a2', dur: 2, in: 3 }); ov.start = 6; M.addClip(p, ov, { overlay: true });
const tx = M.textClip(1, 'Day one'); tx.dur = 2; M.addClip(p, tx);
const au = M.baseClip({ type: 'audio', assetId: 'm1', dur: 8, in: 10 }); au.start = 0.5; M.addClip(p, au);
M.tidy(p);
/* open project file round trip */
const o = X.toOpen(p); assert.strictEqual(o.format, 'genesis-open-project'); assert.strictEqual(o.media.length, 3); assert(o.media.every((m) => /^media\//.test(m.path)));
const back = X.fromOpen(JSON.parse(JSON.stringify(o))); assert.notStrictEqual(back.id, p.id); assert.deepStrictEqual(back.tracks, p.tracks); assert.strictEqual(M.duration(back), M.duration(p)); assert.deepStrictEqual(back.offline.sort(), ['a1', 'a2', 'm1']);
assert.throws(() => X.fromOpen({ format: 'other' }), /not a Genesis/); assert.throws(() => X.fromOpen({ format: X.FORMAT, version: 9, project: {} }), /newer/);
const dir = fsx.mkdtempSync(path.join(os.tmpdir(), 's42x-')), otio = path.join(dir, 'a.otio'), fcp = path.join(dir, 'a.fcpxml');
fsx.writeFileSync(otio, X.toOTIO(p)); fsx.writeFileSync(fcp, X.toFCPXML(p));
let py = true; try { cp.execSync('python3 -c "import opentimelineio"', { stdio: 'ignore' }); } catch (_) { py = false; }
if (!py) console.log('opentimelineio (python) not installed: reference reading skipped');
else {
  const script = `
import opentimelineio as otio, json, sys
t = otio.adapters.read_from_file(sys.argv[1])
out = {'tracks': [], 'dur': t.duration().to_seconds()}
for tr in t.tracks:
    out['tracks'].append({'name': tr.name, 'kind': tr.kind, 'dur': tr.duration().to_seconds(), 'items': [{'type': type(i).__name__, 'name': i.name, 'dur': i.duration().to_seconds(), 'start': i.source_range.start_time.to_seconds() if isinstance(i, otio.schema.Clip) and i.source_range else None, 'speed': [e.time_scalar for e in i.effects if hasattr(e, 'time_scalar')] if hasattr(i, 'effects') else []} for i in tr]})
json.dump(out, sys.stdout)
otio.adapters.write_to_file(t, sys.argv[2])
`;
  fsx.writeFileSync(path.join(dir, 'r.py'), script);
  const out = JSON.parse(cp.execSync(`python3 -I ${path.join(dir, 'r.py')} ${otio} ${path.join(dir, 'b.otio')}`).toString());
  assert.deepStrictEqual(out.tracks.map((t) => t.kind + ':' + t.name), ['Video:V1', 'Video:V2', 'Video:V3 text', 'Audio:A1']);
  const v1 = out.tracks[0].items; assert.deepStrictEqual(v1.map((i) => i.type + ' ' + i.name), ['Clip beach.mp4', 'Clip city.mov']); assert(Math.abs(v1[0].dur - 5) < 0.04 && v1[0].start === 2 && Math.abs(v1[1].dur - 4) < 0.04, 'the 2x clip is 4 s on the timeline'); assert.deepStrictEqual(v1[1].speed, [2]);
  const v2 = out.tracks[1].items; assert.deepStrictEqual(v2.map((i) => i.type), ['Gap', 'Clip']); assert(Math.abs(v2[0].dur - 6) < 0.04);
  assert.deepStrictEqual(out.tracks[2].items.map((i) => i.type + ' ' + i.name), ['Gap ', 'Clip Day one']);
  const a1 = out.tracks[3].items; assert(Math.abs(a1[0].dur - 0.5) < 0.04 && a1[1].start === 10 && Math.abs(a1[1].dur - 8) < 0.04);
  assert(Math.abs(out.dur - M.duration(p)) < 0.04, 'timeline length agrees: ' + out.dur + ' vs ' + M.duration(p));
  /* a file that another tool re-wrote opens in Genesis with the same cut */
  const imp = X.fromOTIO(fsx.readFileSync(path.join(dir, 'b.otio'), 'utf8')), q = imp.project;
  assert.strictEqual(q.ratio, '9:16'); assert(Math.abs(M.duration(q) - M.duration(p)) < 0.04); const m = M.mainTrack(q).clips;
  assert.deepStrictEqual(m.map((c) => [q.assets[c.assetId].name, +c.dur.toFixed(2), +c.in.toFixed(2), c.speed]), [['beach.mp4', 5, 2, 1], ['city.mov', 4, 0, 2]]);
  assert(q.tracks.flatMap((t) => t.clips).some((c) => c.type === 'text' && c.text.str === 'Day one')); assert(q.tracks.some((t) => t.kind === 'audio' && t.clips[0].in === 10)); assert(q.offline.length === 3);
  /* the real adapter that reads Final Cut XML */
  const fscript = `
import opentimelineio as otio, sys, json
t = otio.adapters.read_from_file(sys.argv[1], adapter_name='fcpx_xml')
tl = t if isinstance(t, otio.schema.Timeline) else list(t.find_children(descended_from_type=otio.schema.Timeline))[0] if hasattr(t,'find_children') else t[0]
json.dump({'dur': tl.duration().to_seconds(), 'clips': [(c.name, round(c.duration().to_seconds(),2)) for c in tl.find_clips()], 'tracks': len(tl.tracks)}, sys.stdout)
`;
  fsx.writeFileSync(path.join(dir, 'f.py'), fscript);
  try { const f = JSON.parse(cp.execSync(`python3 -I ${path.join(dir, 'f.py')} ${fcp}`, { stdio: ['ignore', 'pipe', 'pipe'] }).toString());
    assert(f.clips.some((c) => c[0] === 'beach') && f.clips.some((c) => c[0] === 'city'), JSON.stringify(f)); assert(Math.abs(f.dur - M.duration(p)) < 0.1, 'fcpxml length ' + f.dur); console.log('fcpxml read by OpenTimelineIO:', JSON.stringify(f));
  } catch (e) { throw new Error('OpenTimelineIO could not read our fcpxml: ' + String(e.stderr || e).slice(-600)); }
}
const xml = fsx.readFileSync(fcp, 'utf8'); cp.execSync(`python3 -c "import xml.dom.minidom,sys;xml.dom.minidom.parse(sys.argv[1])" ${fcp}`);
assert(/<fcpxml version="1.9">/.test(xml) && /<spine>/.test(xml) && (xml.match(/<asset id=/g) || []).length === 3 && /<title /.test(xml) && /lane="-1"/.test(xml) && /lane="1"/.test(xml) && /<timeMap>/.test(xml));
console.log('s42 interchange ok');
