/* Guided Studio stages and project-aware production recipe persistence. */
(function(){
'use strict';
const VS=window.VS||{},shell=document.getElementById('studioShell'),panel=document.querySelector('.control-panel');if(!shell||!panel)return;
const STAGES=[{id:'scene',title:'Scene & framing',target:'panel-env',panels:['panel-env','panel-composition','panel-looks','panel-realism','panel-refine']},{id:'camera',title:'Camera & sound',target:'panel-camera',panels:['panel-camera','panel-audio']},{id:'content',title:'Script & content',target:'panel-prompter',panels:['panel-prompter','panel-captions','panel-show','panel-graphics','panel-content','panel-templates']},{id:'output',title:'Output',target:'panel-quality',panels:['panel-quality','panel-recordings','panel-live']}];
const nav=document.createElement('nav');nav.className='creator-stage-nav';nav.setAttribute('aria-label','Studio production stages');nav.innerHTML=STAGES.map((s,i)=>'<button type="button" data-stage="'+s.id+'" aria-pressed="'+(i===0?'true':'false')+'"><span class="creator-stage-number">0'+(i+1)+'</span><span class="creator-stage-title">'+s.title+'</span></button>').join('');
const head=panel.querySelector('.insp-head');if(head)head.insertAdjacentElement('afterend',nav);else panel.insertBefore(nav,panel.firstChild);
function sync(){const t=document.querySelector('#toolRail .tool-tab.active'),id=t&&t.dataset.target,a=STAGES.find(s=>s.panels.includes(id));nav.querySelectorAll('[data-stage]').forEach(b=>{const on=!!a&&a.id===b.dataset.stage;b.setAttribute('aria-pressed',String(on));b.classList.toggle('is-active',on);});}
nav.addEventListener('click',e=>{const b=e.target.closest('[data-stage]');if(!b)return;const s=STAGES.find(x=>x.id===b.dataset.stage),t=s&&document.querySelector('#toolRail .tool-tab[data-target="'+s.target+'"]');if(t)t.click();sync();});
const rail=document.getElementById('toolRail');if(rail&&window.MutationObserver)new MutationObserver(sync).observe(rail,{subtree:true,attributes:true,attributeFilter:['class']});sync();
const el=id=>document.getElementById(id),val=id=>el(id)?el(id).value:undefined,checked=id=>!!(el(id)&&el(id).checked);
let restoring = false, recipeReady = false;
function recipe(){
  const visual = VS.currentConfigSnapshot ? VS.currentConfigSnapshot() : {};
  const gradeState = VS.Grade && VS.Grade.state ? VS.Grade.state : null;
  const sceneState = VS.sceneApi && VS.sceneApi.state ? VS.sceneApi.state() : null;
  const o = {
    environmentId: val('envSelect') || visual.env || undefined,
    quality: val('qualitySelect') || visual.quality || undefined,
    bitrate: val('bitrateSelect') || undefined,
    frameRate: val('framerateSelect') || undefined,
    keepOriginal: checked('keepRawToggle'),
    cameraId: val('cameraSelect') || undefined,
    microphoneId: val('micSelect') || undefined,
    aspect: visual.aspect || undefined,
    framing: { zoom: visual.zoom, panX: visual.panX, panY: visual.panY, guides: checked('guidesToggle') },
    realism: visual.realism || undefined,
    scene: sceneState || undefined,
    grade: gradeState && gradeState.id !== 'photo' ? {
      id: gradeState.id || 'none',
      strength: Number(gradeState.strength),
      exp: Number(gradeState.exp) || 0,
      temp: Number(gradeState.temp) || 0,
      tintShift: Number(gradeState.tintShift) || 0
    } : undefined,
    audio: { preset: val('audioPreset'), noiseReduction: checked('audioNs'), echoCancellation: checked('audioEc') },
    captions: { enabled: checked('captionsToggle'), language: val('captionLang'), style: val('captionSize') },
    teleprompter: {
      enabled: checked('prompterShow'),
      script: (val('prompterScript') || '').slice(0, 12000),
      speed: val('prompterSpeed'), mode: val('prompterMode'),
      size: val('prompterSize'), mirror: checked('prompterMirror')
    },
    brand: {
      color: visual.brandColor || val('brandColorInput') || undefined,
      logoEnabled: checked('watermarkToggle'),
      watermark: !!visual.watermark
    },
    graphics: {
      name: val('gfxName') || '', title: val('gfxTitle') || '',
      accent: val('gfxAccent') || undefined,
      tickerOn: checked('gfxTickerOn'), ticker: val('gfxTickerText') || '',
      tickerSpeed: val('gfxTickerSpeed') || undefined, clock: checked('gfxClock'),
      bannerOn: checked('gfxBannerToggle'), banner: val('gfxBannerText') || '',
      cardTitle: val('gfxCardTitle') || '', cardSub: val('gfxCardSub') || '',
      socialOn: checked('gfxSocialOn'), social: val('gfxSocialText') || '',
      qrOn: checked('gfxQrOn'), qr: val('gfxQrText') || '', qrCaption: val('gfxQrCaption') || '',
      bugOn: checked('gfxBugOn'), bug: val('gfxBugText') || ''
    },
    contentLayout: val('layoutModeSelect') || undefined
  };
  Object.keys(o).forEach(k => { if (o[k] === undefined) delete o[k]; });
  return o;
}
function setControl(id, value, type) {
  const node = el(id);
  if (!node || value === undefined || value === null) return;
  if (type === 'check') node.checked = !!value;
  else node.value = String(value);
  if (node.tagName === 'TEXTAREA' || (node.tagName === 'INPUT' && ['text','range','color','number'].includes(node.type))) {
    node.dispatchEvent(new Event('input', { bubbles: true }));
  }
  node.dispatchEvent(new Event('change', { bubbles: true }));
}
async function restoreRecipe(r) {
  if (!r || typeof r !== 'object') return;
  restoring = true;
  try {
    // Studio's capture application exposes its own canonical APIs. Use them rather than
    // writing renderer state or rebuilding the scene from a second implementation.
    if (VS.applyConfigSnapshot) {
      VS.applyConfigSnapshot({
        env: r.environmentId,
        quality: r.quality,
        aspect: r.aspect,
        zoom: r.framing && r.framing.zoom,
        panX: r.framing && r.framing.panX,
        panY: r.framing && r.framing.panY,
        realism: r.realism,
        brandColor: r.brand && r.brand.color,
        watermark: r.brand && r.brand.watermark
      });
    } else if (r.environmentId && VS.sceneApi && VS.sceneApi.pickEnv) {
      VS.sceneApi.pickEnv(r.environmentId);
    }
    if (r.scene && VS.sceneApi) {
      const scene = Object.assign({}, r.scene);
      const enabled = scene.enabled !== false;
      delete scene.enabled;
      if (VS.sceneApi.patch && Object.keys(scene).length) VS.sceneApi.patch(scene);
      if (VS.sceneApi.enable) VS.sceneApi.enable(enabled);
    }
    if (r.grade && VS.Grade && VS.Grade.setPreset && r.grade.id !== 'photo') {
      VS.Grade.setPreset(r.grade.id || 'none', Number.isFinite(r.grade.strength) ? r.grade.strength : 1);
      const grade = VS.Grade.state;
      if (grade) {
        grade.exp = Number(r.grade.exp) || 0;
        grade.temp = Number(r.grade.temp) || 0;
        grade.tintShift = Number(r.grade.tintShift) || 0;
        [['gradeExposure', grade.exp], ['gradeTemp', grade.temp], ['gradeTint', grade.tintShift]].forEach(([id,value]) => { const node=el(id); if(node) node.value=String(value); });
        const labels = [['gradeExposureVal',grade.exp],['gradeTempVal',grade.temp],['gradeTintVal',grade.tintShift]];
        labels.forEach(([id,value]) => { const node=el(id); if(node) node.textContent=(value>0?'+':'')+value; });
        if (VS.Grade.push) VS.Grade.push();
      }
    }
    setControl('bitrateSelect', r.bitrate);
    setControl('framerateSelect', r.frameRate);
    setControl('keepRawToggle', r.keepOriginal, 'check');
    setControl('guidesToggle', r.framing && r.framing.guides, 'check');
    setControl('audioPreset', r.audio && r.audio.preset);
    setControl('audioNs', r.audio && r.audio.noiseReduction, 'check');
    setControl('audioEc', r.audio && r.audio.echoCancellation, 'check');
    setControl('captionsToggle', r.captions && r.captions.enabled, 'check');
    setControl('captionLang', r.captions && r.captions.language);
    setControl('captionSize', r.captions && r.captions.style);
    setControl('prompterShow', r.teleprompter && r.teleprompter.enabled, 'check');
    setControl('prompterScript', r.teleprompter && r.teleprompter.script);
    setControl('prompterSpeed', r.teleprompter && r.teleprompter.speed);
    setControl('prompterMode', r.teleprompter && r.teleprompter.mode);
    setControl('prompterSize', r.teleprompter && r.teleprompter.size);
    setControl('prompterMirror', r.teleprompter && r.teleprompter.mirror, 'check');
    setControl('brandColorInput', r.brand && r.brand.color);
    setControl('watermarkToggle', r.brand && r.brand.logoEnabled, 'check');
    if (r.graphics) {
      const g = r.graphics;
      [['gfxName','name'],['gfxTitle','title'],['gfxAccent','accent'],['gfxTickerText','ticker'],['gfxTickerSpeed','tickerSpeed'],
       ['gfxBannerText','banner'],['gfxCardTitle','cardTitle'],['gfxCardSub','cardSub'],['gfxSocialText','social'],
       ['gfxQrText','qr'],['gfxQrCaption','qrCaption'],['gfxBugText','bug']].forEach(([id,key])=>setControl(id,g[key]));
      [['gfxTickerOn','tickerOn'],['gfxClock','clock'],['gfxBannerToggle','bannerOn'],['gfxSocialOn','socialOn'],
       ['gfxQrOn','qrOn'],['gfxBugOn','bugOn']].forEach(([id,key])=>setControl(id,g[key],'check'));
    }
    setControl('layoutModeSelect', r.contentLayout);
    // Camera and microphone identifiers are device-specific: restore them only when the
    // browser still exposes that exact option, otherwise preserve the current default.
    [['cameraSelect',r.cameraId],['micSelect',r.microphoneId]].forEach(([id,value])=>{
      const node=el(id); if(node && value && [...node.options].some(o=>o.value===value)) node.value=value;
    });
  } finally {
    restoring = false;
  }
}
let timer=0;function save(){if(restoring||!recipeReady||!VS.creatorProjects)return;clearTimeout(timer);timer=setTimeout(()=>VS.creatorProjects.updateRecipe(recipe()).catch(()=>{}),350);}
panel.addEventListener('input',save);panel.addEventListener('change',save);panel.addEventListener('click',e=>{if(e.target.closest('.env-card'))setTimeout(save,40);});
function waitForStudioReady() {
  if (VS.studioReady) return Promise.resolve();
  return new Promise(resolve => {
    const done = () => { window.removeEventListener('vs:studio-ready', done); resolve(); };
    window.addEventListener('vs:studio-ready', done, { once: true });
    if (VS.studioReady) done();
  });
}
async function init(){if(!VS.creatorProjects)return null;const q=new URLSearchParams(location.search);try{const ctx=await VS.creatorProjects.openStudio({projectId:q.get('project')||undefined,newProject:q.get('new')==='1',newSession:q.get('newSession')==='1',environmentId:q.get('env')||undefined});const label=el('sessionLabel');if(label)label.textContent=ctx.project.name||'Studio session';shell.dataset.creatorProject=ctx.projectId;document.title=(ctx.project.name||'Studio')+' · Genesis Studio';await waitForStudioReady();await restoreRecipe(ctx.project.creator && ctx.project.creator.recipe);recipeReady=true;VS.creatorReady=Promise.resolve(ctx);save();return ctx;}catch(error){VS.creatorReady=Promise.reject(error);VS.creatorReady.catch(()=>{});shell.dataset.projectWarning='unavailable';const status=el('saveState');if(status){status.textContent='Project link unavailable';status.title=error.message||'Project metadata could not be saved';}return null;}}
VS.creatorReady=init();window.addEventListener('vs:recording-started',()=>Promise.resolve(VS.creatorReady).then(()=>VS.creatorProjects.setState('recording')).catch(()=>{}));document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')save();});window.addEventListener('pagehide',()=>{if(recipeReady&&VS.creatorProjects)VS.creatorProjects.updateRecipe(recipe()).catch(()=>{});});
})();
