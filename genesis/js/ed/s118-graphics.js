// F498 stickers, F499 shapes, F508 watermark
(function(g){
const SHAPES=['rectangle','circle','line','arrow','star','progress','timer','card','qr','doodle'];
function drawShape(x,kind,w,h,o={}){
  const fill=o.fill||'#D6AD70',sw=o.strokeWidth||0,l=-w/2,t=-h/2;
  x.save();x.beginPath();
  if(kind==='qr'){ /* F504: black on white with a quiet zone, so it scans */
    const Q=(o.qr||(g.VS&&g.VS.QR)),q=Q&&Q.encode(String(o.text||'https://example.com'),'M'),d=Math.min(w,h);
    x.fillStyle='#fff';x.fillRect(-d/2,-d/2,d,d);
    if(q){const c=d/(q.size+8);x.fillStyle='#000';for(let j=0;j<q.size;j++)for(let i=0;i<q.size;i++)if(q.get(i,j))x.fillRect(-d/2+(i+4)*c,-d/2+(j+4)*c,c+0.3,c+0.3);}
    x.restore();return;
  }
  if(kind==='doodle'){ /* F500: strokes are points in 0..1 of the box */
    x.strokeStyle=fill;x.lineWidth=sw||4;x.lineCap='round';x.lineJoin='round';
    for(const s of o.pts||[]){x.beginPath();s.forEach((p,i)=>x[i?'lineTo':'moveTo'](l+p[0]*w,t+p[1]*h));if(s.length===1)x.lineTo(l+s[0][0]*w+0.1,t+s[0][1]*h);x.stroke();}
    x.restore();return;
  }
  if(kind==='progress'||kind==='timer'||kind==='card'){ /* F505, F506 */
    const p=Math.min(1,Math.max(0,o.progress||0));
    if(kind!=='timer'){x.fillStyle=kind==='card'?fill:'rgba(255,255,255,.3)';x.fillRect(l,t,w,h);}
    if(kind==='progress'){x.fillStyle=fill;x.fillRect(l,t,w*p,h);}
    else{const s=Math.max(0,Math.ceil((o.left||0)-1e-6)),txt=kind==='timer'?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):String(o.text||'@yourname');
      x.fillStyle=kind==='timer'?fill:'#111';x.textAlign='center';x.textBaseline='middle';x.font='700 '+h*(kind==='timer'?0.8:0.45)+'px sans-serif';x.fillText(txt,0,0,w*0.92);}
    x.restore();return;
  }
  if(kind==='rectangle')x.rect(l,t,w,h);
  else if(kind==='circle')x.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);
  else if(kind==='star'){for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?0.42:1;x[i?'lineTo':'moveTo'](Math.cos(a)*r*w/2,Math.sin(a)*r*h/2);}x.closePath();}
  else if(kind==='line'){x.moveTo(l,0);x.lineTo(-l,0);}
  else if(kind==='arrow'){const s=h*0.2,n=Math.min(w*0.4,h);[[l,-s],[-l-n,-s],[-l-n,t],[-l,0],[-l-n,-t],[-l-n,s],[l,s]].forEach((p,i)=>x[i?'lineTo':'moveTo'](p[0],p[1]));x.closePath();}
  else {x.restore();throw new Error('Unknown shape: '+kind);}
  if(kind!=='line'){x.fillStyle=fill;x.fill();}
  if(sw||kind==='line'){x.lineWidth=sw||8;x.lineCap='round';x.strokeStyle=kind==='line'?fill:(o.stroke||'#fff');x.stroke();}
  x.restore();
}
// t and durations in seconds; loops
function frameIndex(d,t){const total=d.reduce((a,b)=>a+b,0);if(!total)return 0;let r=((t%total)+total)%total;for(let i=0;i<d.length;i++){if(r<d[i])return i;r-=d[i];}return d.length-1;}
async function loadSticker(file){
  if(!/^image\/(png|gif)$/.test(file.type))throw new Error('Choose a PNG or GIF file.');
  let frames=[],durations=[];
  if(file.type==='image/gif'){
    if(typeof ImageDecoder==='undefined')throw new Error('This browser cannot play animated GIFs here. Use a PNG.');
    const dec=new ImageDecoder({data:await file.arrayBuffer(),type:file.type});
    await dec.tracks.ready;await dec.completed;
    const n=Math.min(dec.tracks.selectedTrack.frameCount,300);
    for(let i=0;i<n;i++){const {image}=await dec.decode({frameIndex:i});durations.push((image.duration||100000)/1e6);frames.push(await createImageBitmap(image));image.close();}
    dec.close();
  }else{frames=[await createImageBitmap(file)];durations=[0];}
  return {w:frames[0].width,h:frames[0].height,frameAt:t=>frames[frameIndex(durations,t)],close:()=>frames.forEach(f=>f.close())};
}
function watermarkRect(cw,ch,iw,ih,o={}){
  const w=cw*Math.min(0.5,Math.max(0.05,o.scale||0.18)),h=w*ih/iw,m=Math.min(cw,ch)*0.04,p=o.position||'br';
  return {x:p[1]==='l'?m:cw-w-m,y:p[0]==='t'?m:ch-h-m,w,h};
}
// off unless the person turns it on
function drawWatermark(x,img,o,cw,ch){if(!o||!o.enabled||!img)return;const r=watermarkRect(cw,ch,img.width,img.height,o);x.save();x.globalAlpha=o.opacity??0.8;x.drawImage(img,r.x,r.y,r.w,r.h);x.restore();}
const api={SHAPES,drawShape,frameIndex,loadSticker,watermarkRect,drawWatermark};g.EdGraphics=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:this);
