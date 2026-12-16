'use strict';
const assert = require('assert');
const G = require('../../js/ed/s41-graphics-widgets.js');
assert.strictEqual(G.progressAt(0, 10), 0);
assert.strictEqual(G.progressAt(5, 10), 0.5);
assert.strictEqual(G.progressAt(20, 10), 1);
assert.strictEqual(G.progressAt(-2, 10), 0);
assert.strictEqual(G.progressAt(2, 0), 0);
assert.strictEqual(G.timerText(10, 70), '01:00');
assert.strictEqual(G.timerText(69.2, 70), '00:01');
assert.strictEqual(G.timerText(80, 70), '00:00');
const progress = G.cleanGraphic({ kind: 'progress', duration: 10, color: '#00ff00' });
assert.strictEqual(progress.kind, 'progress');
assert.strictEqual(progress.duration, 10);
assert.strictEqual(progress.color, '#00ff00');
assert.strictEqual(G.cleanGraphic({ kind: 'invalid' }).kind, 'progress');
const handle = G.cleanGraphic({ kind: 'handle', text: '@daniel' });
assert.strictEqual(handle.text, '@daniel');
assert.strictEqual(G.cleanGraphic({ kind: 'subscribe', text: 'My channel' }).kind, 'subscribe');
assert.strictEqual(G.cleanGraphic({ kind: 'subscribe', text: 'x'.repeat(100) }).text.length, 60);
const calls = [];
const ctx = { fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '', globalAlpha: 1,
  save(){}, restore(){}, fillRect(x,y,w,h){ calls.push({kind:'rect',fill:this.fillStyle,x,y,w,h}); },
  fillText(text,x,y){ calls.push({kind:'text',fill:this.fillStyle,text,x,y}); },
  measureText(text){ return {width:String(text).length*10}; }
};
const b = G.drawGraphic(ctx, progress, 1000, 1800, 5);
assert.strictEqual(calls.filter(x=>x.kind==='rect').length, 2, 'progress has a track and fill');
assert.strictEqual(calls[1].w, 420, 'half progress fills half the track');
assert.strictEqual(b.w, 0.84);
calls.length = 0;
G.drawGraphic(ctx, G.cleanGraphic({kind:'timer',duration:70}), 1000, 1800, 10);
assert(calls.some(x=>x.kind==='text' && x.text==='01:00'), 'countdown displays remaining project time');
calls.length = 0;
G.drawGraphic(ctx, handle, 1000, 1800, 0);
assert(calls.some(x=>x.kind==='text' && x.text==='@daniel'));
assert(calls.some(x=>x.kind==='text' && x.text==='FOLLOW'));
calls.length = 0;
G.drawGraphic(ctx, G.cleanGraphic({kind:'subscribe',text:'My channel'}), 1000, 1800, 0);
assert(calls.some(x=>x.kind==='text' && x.text==='SUBSCRIBE'));
assert.throws(()=>G.drawGraphic(null, progress, 1000, 1800, 0), /canvas context/);
console.log('s41 graphics widgets: ok');
