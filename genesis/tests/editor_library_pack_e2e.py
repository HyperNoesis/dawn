from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); pg = b.new_page(viewport={"width": 390, "height": 844}); err = []
    pg.on("pageerror", lambda e: err.append(str(e)))
    pg.goto("http://localhost:8765/editor-pro.html"); pg.wait_for_selector(".pcard.new")
    pg.click(".pcard.new"); pg.click(".mcard .btn.key:has-text('Create')"); pg.wait_for_selector("#studio:not([hidden])"); pg.click(".seg button:has-text('This device')")
    with pg.expect_file_chooser() as fc: pg.click("button:has-text('Choose photos')")
    fc.value.set_files(["/tmp/media/b.webm"]); pg.wait_for_selector(".clip.t-video", timeout=20000)
    r = pg.evaluate("""()=>{const M=EdUI.M,V=EdVersions,bad=[];
      const src=document.createElement('canvas');src.width=src.height=96;const x=src.getContext('2d');
      for(let i=0;i<96;i+=8){x.fillStyle=`hsl(${i*4},80%,${30+i/3}%)`;x.fillRect(i,0,8,96);x.fillStyle='#fff';x.fillRect(i,i,6,6)}
      const out=document.createElement('canvas');out.width=out.height=96;const y=out.getContext('2d',{willReadFrequently:true});const base=x.getImageData(0,0,96,96).data;
      for(const id of 'tvlines duotone mirrorx quad pixelate posterise invertfx zoompulse wavewarp edgeglow'.split(' ')){const f='gx.'+id,ps=M.FX_PARAMS[f],o={i:1,t:.3};ps.forEach(p=>o[p.id]=p.def);
        y.clearRect(0,0,96,96);const ok=EdGLFx.draw(y,src,f,o,96,96);const d=y.getImageData(0,0,96,96).data;let n=0;for(let i=0;i<d.length;i+=4)n+=Math.abs(d[i]-base[i]);if(!ok||n<500)bad.push(id+':'+n)}
      for(const t of M.TEXT_TEMPLATES){const c=M.templateClip(0,t);if(!M.ANIM_IN.some(a=>(a[0]||a)===c.aIn))bad.push('anim '+t.n)}
      for(const f of M.FILTERS)for(const k in f.a)if(!M.ADJ_KEYS.includes(k))bad.push('key '+f.id+' '+k);
      for(const t of V.BUILTIN){const p=V.fromTemplate(t);if(!p)bad.push('tpl '+t.id)}
      return {bad,n:[M.FILTERS.length,M.TEXT_PRESETS.length,M.TEXT_TEMPLATES.length,V.BUILTIN.length,M.FX.length]}}""")
    print(r); assert not r['bad']
    print(pg.evaluate("()=>{const s={},d=[];for(const f of EdUI.M.FILTERS){const k=f.n.toLowerCase();if(s[k])d.push([f.n,s[k],f.id]);s[k]=f.id}return d}"))
    pg.evaluate("()=>EdUI.openTool('text')"); assert pg.locator("[data-tpl='Hook']").count() == 1
    assert not err, err; print("PASS"); b.close()
