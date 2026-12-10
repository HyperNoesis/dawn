"""W5: the voice chain sounds the same live and offline (spec: within 1 LU). A speech-like signal is rendered (a) in real time in an AudioContext
and captured, (b) offline with OfflineAudioContext, both through GenesisAudio.build/master. Loudness is measured with GenesisLoudness (BS.1770).
Run with a server on :8765. This proves the graph is shared and the numbers agree in headless Chromium; it is not a listening test on a phone."""
import json, sys
from playwright.sync_api import sync_playwright
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append("ASSERT " + m)
JS = """async (preset)=>{
  const SR=48000, N=SR*6, x=new Float32Array(N);
  for(let i=0;i<N;i++){const t=i/SR, env=(Math.sin(2*Math.PI*2.5*t)>0.1?1:0.05)*(0.35+0.25*Math.sin(2*Math.PI*0.7*t));
    x[i]=env*(0.5*Math.sin(2*Math.PI*180*t)+0.3*Math.sin(2*Math.PI*620*t)+0.2*Math.sin(2*Math.PI*2400*t));}
  const spec={preset,hp:true,comp:true,limit:true};
  const off=(await GenesisAudio.renderOffline([x],SR,spec))[0];
  const ac=new AudioContext({sampleRate:SR}); await ac.resume();
  const b=ac.createBuffer(1,N,SR); b.getChannelData(0).set(x);
  const s=ac.createBufferSource(); s.buffer=b; const ch=GenesisAudio.build(ac,spec), m=GenesisAudio.master(ac);
  s.connect(ch.input); ch.output.connect(m); const sp=ac.createScriptProcessor(4096,1,1); m.connect(sp); sp.connect(ac.destination);
  const got=[]; sp.onaudioprocess=(e)=>{got.push(new Float32Array(e.inputBuffer.getChannelData(0)))};
  s.start(); await new Promise(r=>{s.onended=r}); await new Promise(r=>setTimeout(r,300)); ac.close();
  const live=new Float32Array(got.length*4096); got.forEach((g,i)=>live.set(g,i*4096));
  // align: live capture starts a little after start(); compare loudness over the same 5 s window (skip first 0.5 s of both)
  const w=(a)=>a.subarray(SR/2, SR/2+SR*5);
  let peakL=0,peakO=0; for(const v of w(live)) peakL=Math.max(peakL,Math.abs(v)); for(const v of w(off)) peakO=Math.max(peakO,Math.abs(v));
  return {live:GenesisLoudness.measure([w(live)],SR), off:GenesisLoudness.measure([w(off)],SR), dry:GenesisLoudness.measure([x.subarray(SR/2,SR/2+SR*5)],SR), peakL, peakO};}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
    pg = b.new_page()
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.goto("http://localhost:8765/mix.html"); pg.wait_for_function("()=>window.GenesisAudio&&window.GenesisLoudness&&window.GenesisDuck")
    for preset in ("voice", "podcast"):
        r = pg.evaluate(JS, preset)
        d = abs(r["live"] - r["off"])
        ok(d <= 1.0, "%s: live %.2f LUFS vs offline %.2f LUFS differ by %.2f LU (dry %.2f)" % (preset, r["live"], r["off"], d, r["dry"]))
        ok(r["peakO"] <= 1.0 and r["peakL"] <= 1.0, "%s: master limiter keeps peaks at or below full scale (%.2f / %.2f)" % (preset, r["peakL"], r["peakO"]))
    off = pg.evaluate("""async()=>{const N=48000*3,x=new Float32Array(N);for(let i=0;i<N;i++)x[i]=0.2*Math.sin(2*Math.PI*440*i/48000);
      const o=(await GenesisAudio.renderOffline([x],48000,{preset:'off',master:false}))[0];return Math.abs(GenesisLoudness.measure([o.subarray(24000,N-1000)],48000)-GenesisLoudness.measure([x.subarray(24000,N-1000)],48000))<0.2}""")
    ok(off, "preset Off passes audio through at the same loudness (within 0.2 LU)")
    b.close()
print("\n".join(errs) if errs else "ALL PASS")
sys.exit(1 if errs else 0)
