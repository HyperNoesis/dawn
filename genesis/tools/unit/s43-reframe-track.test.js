'use strict';
const assert = require('assert');
const T = require('../../js/ed/s43-reframe-track.js');
const samples = [
  {t:0,x:0.2,y:0.5},{t:1,x:0.8,y:0.5},{t:2,x:0.2,y:0.5},
  {t:3,x:0.8,y:0.5},{t:4,x:0.2,y:0.5}
];
assert.deepStrictEqual(T.smoothPoints(samples,0), samples, 'zero smoothing preserves the tracker path');
const smooth=T.smoothPoints(samples,1);
assert.strictEqual(smooth.length,samples.length);
const variation = a => a.slice(1).reduce((s,p,i)=>s+Math.abs(p.x-a[i].x),0);
assert(variation(smooth) < variation(samples), 'stronger smoothing reduces frame-to-frame movement');
assert.deepStrictEqual(T.smoothPoints([{t:0,x:0.4,y:0.6}],1),[{t:0,x:0.4,y:0.6}], 'single sample remains stable');
const offsets=T.reframeOffsets([{t:0,x:0.25,y:0.5},{t:2,x:0.75,y:0.5}],16/9,9/16,0);
assert(offsets[0].x>0 && offsets[1].x<0, 'subject on the left moves right; subject on the right moves left');
const c={dur:4,fit:'fit',tf:{x:0,y:0,s:1,r:0},kf:{v:[{t:1,v:0.5}],x:[{t:1,v:0.1}]},motion:'zoomIn'};
const written=T.applyKeyframes(c,samples,16/9,9/16,0.5);
assert.strictEqual(c.fit,'fill');
assert.strictEqual(c.motion,undefined);
assert.strictEqual(c.kf.x.length,samples.length);
assert.strictEqual(c.kf.y.length,samples.length);
assert.strictEqual(c.kf.v.length,1, 'volume keyframes are preserved');
assert(written[0].t===0 && written[written.length-1].t===4, 'first and last keys span the entire clip');
assert.strictEqual(T.applyKeyframes(c,[],16/9,9/16,0.5).length,0, 'empty tracking data does not mutate');
console.log('s43 reframe tracking: ok');
