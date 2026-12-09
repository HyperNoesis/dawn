const assert = require('assert'), path = require('path');
global.EdModel = require(path.join(__dirname, '..', 'js', 'ed', 'model.js'));
const E = require(path.join(__dirname, '..', 'js', 'ed', 'export.js')), M = global.EdModel;
assert.equal(E.longSide(1080, M.ratioOf('9:16')), 1920); assert.equal(E.longSide(1080, M.ratioOf('16:9')), 1920); assert.equal(E.longSide(720, M.ratioOf('1:1')), 720);
assert.ok(E.bitrateFor(1920, 1080, 30, 0.16) > 5e6 && E.bitrateFor(1920, 1080, 30, 0.16) < 15e6, 'about 8 Mbps for 1080p30 ' + E.bitrateFor(1920, 1080, 30, 0.16));
assert.ok(E.bitrateFor(3840, 2160, 60, 0.26) <= 80e6 && E.bitrateFor(320, 180, 24, 0.1) >= 1.5e6, 'clamped');
assert.ok(E.bitrateFor(3840, 2160, 30, 0.16) > E.bitrateFor(1920, 1080, 30, 0.16));
assert.equal(E.avcCodec(1280, 720), 'avc1.64001f'); assert.equal(E.avcCodec(1920, 1080), 'avc1.640028'); assert.equal(E.avcCodec(3840, 2160), 'avc1.640033');
assert.ok(E.PRESETS.every((p) => ['9:16', '16:9'].includes(p.ratio) && p.fps >= 24));
console.log('export OK');
// 4K60 and 1080p60 need higher H.264 levels than the 30 fps ones
const A = require(path.join(__dirname, '..', 'js', 'ed', 'export.js'));
assert.equal(A.avcCodec(1920, 1080, 30), 'avc1.640028'); assert.equal(A.avcCodec(1920, 1080, 60), 'avc1.64002a'); assert.equal(A.avcCodec(3840, 2160, 30), 'avc1.640033'); assert.equal(A.avcCodec(3840, 2160, 60), 'avc1.640034');
assert.ok(A.PRESETS.some((p) => p.res === 2160 && p.fps === 60), '4K60 preset');
assert.equal(A.segFramesOf(30), 60); assert.equal(A.segFramesOf(60), 120); assert.equal(A.fnv('abc'), A.fnv('abc')); assert.notEqual(A.fnv('abc'), A.fnv('abd'));
console.log('export 4k60 OK');
