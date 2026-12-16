'use strict';
const assert = require('assert');
const D = require('../../js/ed/s44-scene-changes.js');
const a = {hist:[1,0,0,0],mean:60};
const same = {hist:[1,0,0,0],mean:60};
const cut = {hist:[0,1,0,0],mean:160};
assert.strictEqual(D.histogramChange(a,same),0,'same scene has no change');
assert(D.histogramChange(a,cut)>0.8,'distinct colour histograms produce a strong change');
assert.strictEqual(D.histogramChange(a,{hist:[0.5,0.5],mean:60}),0,'different histogram shapes are not compared incorrectly');
const samples=[
 {t:0,hist:[1,0,0],mean:40},
 {t:0.5,hist:[1,0,0],mean:40},
 {t:1,hist:[0,1,0],mean:140},
 {t:1.5,hist:[0,1,0],mean:140},
 {t:2,hist:[0,0,1],mean:200},
 {t:2.5,hist:[0,0,1],mean:200},
 {t:3,hist:[0,0,1],mean:200}
];
const changes=D.detectChanges(samples,{threshold:0.25,minGap:0.5});
assert.deepStrictEqual(changes.map(x=>x.t),[1,2],'markers are placed at the first sample of each new scene');
assert(changes.every(x=>x.score>0.8));
assert.deepStrictEqual(D.detectChanges(samples,{threshold:0.95,minGap:0.5}),[],'high threshold suppresses weak changes');
assert.deepStrictEqual(D.detectChanges([],{}),[]);
assert.deepStrictEqual(D.detectChanges(samples).map(x=>x.t),[1,2],'default options use a practical threshold and spacing');
assert.deepStrictEqual(D.detectChanges(samples,{threshold:0.25,minGap:1.2}).map(x=>x.t),[1],'minimum gap suppresses nearby changes');
console.log('s44 scene changes: ok');
