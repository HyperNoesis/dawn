// F624-F627 access, F630 haptics, F631 downloads
(function(g){
const KEY='genesis.access',DEF={textScale:1,reducedMotion:false,haptics:true};
const clean=s=>({textScale:Math.min(1.3,Math.max(1,Number(s.textScale)||1)),reducedMotion:!!s.reducedMotion,haptics:s.haptics!==false});
function load(){try{return clean({...DEF,...JSON.parse(localStorage.getItem(KEY)||'{}')});}catch{return {...DEF};}}
function apply(s){const r=document.documentElement;r.style.fontSize=(s.textScale*100)+'%';r.classList.toggle('reduce-motion',s.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches);}
function save(s){const v=clean(s);try{localStorage.setItem(KEY,JSON.stringify(v));}catch{}apply(v);return v;}
function buzz(ms=10){if(load().haptics&&typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(ms);}
function enhance(root){
  root.querySelectorAll('[title]:not([aria-label])').forEach(el=>el.setAttribute('aria-label',el.title));
  root.querySelectorAll('[role=button]:not([tabindex])').forEach(el=>el.tabIndex=0);
}
function init(){
  const st=document.createElement('style');st.textContent='.reduce-motion *{animation:none!important;transition:none!important}:focus-visible{outline:2px solid #D6AD70;outline-offset:2px}';document.head.append(st);
  apply(load());enhance(document);
  new MutationObserver(()=>enhance(document)).observe(document.body,{childList:true,subtree:true});
  document.addEventListener('keydown',e=>{const t=e.target;if((e.key==='Enter'||e.key===' ')&&t.matches?.('[role=button]:not(button)')){e.preventDefault();e.stopPropagation();t.click();}},true);
}
async function downloads(){const out=[];for(const name of await caches.keys()){const c=await caches.open(name);let bytes=0;for(const q of await c.keys()){const res=await c.match(q);bytes+=(await res.blob()).size;}out.push({name,bytes});}return out;}
const api={clean,load,save,buzz,enhance,init,downloads,removeDownload:n=>caches.delete(n)};g.EdAccess=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:this);
