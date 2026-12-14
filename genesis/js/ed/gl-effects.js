/* GPU video effects (our own shaders). Each body is `vec4 fx(vec2 uv)` using: tex(uv), amt (0..1 intensity), time (seconds into the effect),
   res (pixels), px (one pixel), lum(rgb), rnd(vec2), noise(vec2), hsv(rgb), rgb(hsv), blur(uv,radius), edge(uv). uv.y points up. */
(function (root) {
  'use strict';
  const GL = root.EdGL, M = root.EdModel; if (!GL || !M) return;
  const R = 'vec4 o=tex(uv);';
  const out = (expr) => R + 'return vec4(mix(o.rgb,' + expr + ',amt),o.a);';
  const warp = (expr) => 'vec2 c=uv-.5;vec2 q=' + expr + ';return tex(q);';
  const E = {
    Lens: [
      ['zoomblur', 'Zoom Blur', 'vec4 s=vec4(0);for(int i=0;i<16;i++){s+=tex(.5+(uv-.5)*(1.-amt*.18*float(i)/15.));}return s/16.;'],
      ['spinblur', 'Spin Blur', 'vec4 s=vec4(0);vec2 c=(uv-.5)*vec2(ratio,1.);for(int i=0;i<16;i++){float a=amt*.12*(float(i)/15.-.5);mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));s+=tex(m*c/vec2(ratio,1.)+.5);}return s/16.;'],
      ['motionblur', 'Motion Blur', 'vec4 s=vec4(0);for(int i=0;i<16;i++){s+=tex(uv+vec2((float(i)/15.-.5)*amt*.08,0.));}return s/16.;'],
      ['tiltshift', 'Tilt Shift', 'return blur(uv,amt*14.*smoothstep(.08,.4,abs(uv.y-.5)));'],
      ['radialfocus', 'Focus Ring', 'return blur(uv,amt*14.*smoothstep(.15,.6,length((uv-.5)*vec2(ratio,1.))));'],
      ['fisheye', 'Fisheye', warp('.5+c*(1.-amt*.55+amt*1.1*dot(c,c))')],
      ['pinch', 'Pinch', warp('.5+c*(1.+amt*.9*(.5-length(c)))')],
      ['bulge', 'Bulge', warp('.5+c*(1.-amt*.7*max(0.,.5-length(c))*1.6)')],
      ['chroma', 'Chromatic', 'vec2 d=(uv-.5)*amt*.06;vec4 o=tex(uv);return vec4(tex(uv+d).r,o.g,tex(uv-d).b,o.a);'],
      ['prism', 'Prism', 'vec2 d=vec2(cos(time),sin(time))*amt*.025;vec4 o=tex(uv);return vec4(tex(uv+d).r,tex(uv+d.yx*vec2(-1.,1.)).g,tex(uv-d).b,o.a);']
    ],
    Distort: [
      ['ripple', 'Ripple', warp('uv+normalize(c+1e-4)*sin(length(c)*55.-time*9.)*.018*amt')],
      ['swirl', 'Swirl', 'vec2 c=(uv-.5)*vec2(ratio,1.);float a=amt*5.*max(0.,.5-length(c));mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));return tex(m*c/vec2(ratio,1.)+.5);'],
      ['liquid', 'Liquid', 'vec2 d=vec2(noise(uv*5.+time),noise(uv*5.-time+7.))-.5;return tex(uv+d*.06*amt);'],
      ['heat', 'Heat Haze', 'return tex(uv+vec2(sin(uv.y*60.+time*8.),0.)*.006*amt*(1.-uv.y));'],
      ['kaleido', 'Kaleidoscope', 'vec2 c=(uv-.5)*vec2(ratio,1.);float a=atan(c.y,c.x)+time*.3,r=length(c),s=6.2832/6.;a=abs(mod(a,s)-s*.5);vec2 q=vec2(cos(a),sin(a))*r/vec2(ratio,1.)+.5;return mix(tex(uv),tex(q),step(.05,amt));'],
      ['mirrorv', 'Mirror Down', 'return tex(vec2(uv.x,mix(uv.y,.5+abs(uv.y-.5),step(.05,amt))));'],
      ['quad', 'Four Up', 'return tex(mix(uv,fract(uv*2.),step(.05,amt)));'],
      ['wall', 'Video Wall', 'float n=floor(2.+amt*4.);return tex(fract(uv*n));'],
      ['shards', 'Glass Shards', 'vec2 g=floor(uv*vec2(9.*ratio,9.)+rnd(floor(uv.yx*5.)));return tex(uv+(vec2(rnd(g),rnd(g+3.))-.5)*.07*amt);'],
      ['slicer', 'Slicer', 'float y=floor(uv.y*18.);return tex(uv+vec2((rnd(vec2(y,floor(time*8.)))-.5)*.18*amt,0.));']
    ],
    Retro: [
      ['crt', 'CRT', 'vec2 c=uv-.5;vec2 q=.5+c*(1.+dot(c,c)*.25*amt);if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return vec4(0,0,0,tex(uv).a);vec4 o=tex(q);o.rgb*=1.-amt*.3*step(.5,fract(q.y*res.y/4.));return o;'],
      ['filmburn', 'Film Burn', R + 'float n=noise(uv*3.+vec2(time*.7,0.));vec3 f=vec3(1.,.45,.1)*smoothstep(.45,.95,n+uv.x*.25);return vec4(1.-(1.-o.rgb)*(1.-f*amt),o.a);'],
      ['dust', 'Dust and Scratches', R + 'float t=floor(time*12.);float d=step(.997,rnd(floor(uv*res/3.)+t));float s=step(.996,rnd(vec2(floor(uv.x*res.x/2.),t)));return vec4(mix(o.rgb,vec3(.9),(d+s*.6)*amt),o.a);'],
      ['super8', 'Super 8', R + 'float f=1.+(rnd(vec2(floor(time*16.)))-.5)*.25;vec3 c=vec3(dot(o.rgb,vec3(.45,.5,.2)),dot(o.rgb,vec3(.3,.55,.15)),dot(o.rgb,vec3(.2,.35,.12)))*f;c*=1.-.8*dot(uv-.5,uv-.5);c+=(rnd(uv*res+time)-.5)*.18;return vec4(mix(o.rgb,c,amt),o.a);'],
      ['sepia', 'Old Photo', out('vec3(dot(o.rgb,vec3(.39,.77,.19)),dot(o.rgb,vec3(.35,.69,.17)),dot(o.rgb,vec3(.27,.53,.13)))')],
      ['gameboy', 'Handheld 4 Tone', 'float s=1.+floor(amt*5.);vec4 o=tex((floor(uv*res/s)+.5)*s/res);float l=floor(lum(o.rgb)*3.999)/3.;return vec4(mix(vec3(.06,.22,.06),vec3(.61,.74,.06),l),o.a);'],
      ['bits', '8 Bit', 'float s=1.+floor(amt*9.);vec4 o=tex((floor(uv*res/s)+.5)*s/res);float n=mix(32.,5.,amt);return vec4(floor(o.rgb*n+.5)/n,o.a);'],
      ['interlace', 'Interlace', 'float row=mod(floor(uv.y*res.y/3.),2.);vec4 o=tex(uv+vec2((row-.5)*.02*amt,0.));o.rgb*=1.-row*.2*amt;return o;'],
      ['tracking', 'Tape Tracking', 'float band=smoothstep(.08,0.,abs(uv.y-fract(time*.35)));vec2 q=uv+vec2(band*(rnd(vec2(floor(uv.y*res.y/2.),time))-.5)*.12*amt,0.);vec4 o=tex(q);o.r=tex(q+vec2(.006*amt,0.)).r;o.rgb+=band*.25*amt;return o;'],
      ['projector', 'Projector', R + 'float f=.8+.35*noise(vec2(time*18.,0.));float v=smoothstep(.8,.2,length(uv-.5));return vec4(o.rgb*mix(1.,f*v,amt),o.a);']
    ],
    Art: [
      ['comic', 'Comic', R + 'vec3 c=floor(o.rgb*4.+.5)/4.;c*=1.-smoothstep(.15,.5,edge(uv));return vec4(mix(o.rgb,c,amt),o.a);'],
      ['sketch', 'Pencil Sketch', out('vec3(1.-smoothstep(.02,.45,edge(uv)))')],
      ['ink', 'Ink', out('vec3(step(.45,lum(o.rgb))*(1.-step(.35,edge(uv))))')],
      ['halftone', 'Halftone', 'vec4 o=tex(uv);float s=4.+amt*8.;vec2 p=uv*res;vec2 g=(floor(p/s)+.5)*s;float l=lum(tex(g/res).rgb);float d=step(length(p-g),(1.-l)*s*.72);return vec4(mix(o.rgb,mix(vec3(.96),vec3(.08),d),step(.02,amt)),o.a);'],
      ['dots', 'Colour Dots', 'float s=4.+amt*14.;vec2 p=uv*res;vec2 g=(floor(p/s)+.5)*s;vec4 o=tex(g/res);return vec4(o.rgb*smoothstep(s*.55,s*.4,length(p-g)),o.a);'],
      ['poster', 'Posterise', 'vec4 o=tex(uv);float n=mix(16.,3.,amt);return vec4(floor(o.rgb*n)/(n-1.),o.a);'],
      ['emboss', 'Emboss', out('vec3(.5+lum(tex(uv+px*1.5).rgb)-lum(tex(uv-px*1.5).rgb))')],
      ['neon', 'Neon Edges', R + 'vec3 c=rgb(vec3(fract(uv.y+time*.2),.9,1.))*smoothstep(.08,.5,edge(uv));return vec4(mix(o.rgb,c,amt),o.a);'],
      ['oil', 'Oil Paint', 'vec4 o=tex(uv);vec2 d=(vec2(noise(uv*res/6.),noise(uv*res/6.+9.))-.5)*px*14.*amt;vec3 c=blur(uv+d,amt*2.5).rgb;return vec4(floor(c*9.+.5)/9.,o.a);'],
      ['mosaic', 'Hex Mosaic', 'vec2 s=vec2(1.,1.732)*(4.+amt*18.);vec2 p=uv*res;vec2 a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?p-a:p-b;return tex(g/res);'],
      ['blueprint', 'Blueprint', out('mix(vec3(.03,.19,.43),vec3(.85,.93,1.),smoothstep(.05,.5,edge(uv)))')],
      ['crosshatch', 'Crosshatch', R + 'float l=lum(o.rgb);vec2 p=uv*res;float h=1.;if(l<.8)h*=step(1.5,mod(p.x+p.y,7.));if(l<.55)h*=step(1.5,mod(p.x-p.y,7.));if(l<.3)h*=step(1.5,mod(p.x,5.));return vec4(mix(o.rgb,vec3(.95*h),amt),o.a);']
    ],
    Colour: [
      ['invert', 'Invert', out('1.-o.rgb')],
      ['thermal', 'Thermal', out('rgb(vec3((1.-lum(o.rgb))*.72,.95,.35+lum(o.rgb)*.65))')],
      ['nightvision', 'Night Vision', out('vec3(.1,1.,.2)*(lum(blur(uv,1.).rgb)*1.6+(rnd(uv*res+time)-.5)*.2)*smoothstep(.85,.2,length(uv-.5))')],
      ['duotonea', 'Duotone Violet', out('mix(vec3(.16,.02,.36),vec3(1.,.72,.35),lum(o.rgb))')],
      ['duotoneb', 'Duotone Teal', out('mix(vec3(.01,.18,.22),vec3(.96,.93,.8),lum(o.rgb))')],
      ['duotonec', 'Duotone Rose', out('mix(vec3(.28,.01,.12),vec3(1.,.82,.86),lum(o.rgb))')],
      ['hueshift', 'Hue Cycle', R + 'vec3 h=hsv(o.rgb);h.x=fract(h.x+time*.4);return vec4(mix(o.rgb,rgb(h),amt),o.a);'],
      ['solar', 'Solarise', out('abs(o.rgb-step(.5,o.rgb))*2.')],
      ['xpro', 'Cross Process', out('vec3(smoothstep(0.,1.,o.r),o.g*o.g*(3.-2.*o.g)*.97+.02,o.b*.7+.15)')],
      ['redpop', 'Keep Red', out('mix(vec3(lum(o.rgb)),o.rgb,smoothstep(.12,.3,o.r-max(o.g,o.b)))')],
      ['bluepop', 'Keep Blue', out('mix(vec3(lum(o.rgb)),o.rgb,smoothstep(.08,.25,o.b-max(o.r,o.g*.8)))')]
    ],
    Light: [
      ['leak', 'Light Leak', R + 'vec2 p=vec2(.5+.6*sin(time*.7),.7+.3*cos(time*.5));vec3 l=vec3(1.,.55,.2)*smoothstep(.8,0.,length(uv-p))+vec3(.9,.2,.6)*smoothstep(.7,0.,length(uv-(1.-p)));return vec4(1.-(1.-o.rgb)*(1.-l*amt*.8),o.a);'],
      ['sweep', 'Light Sweep', R + 'float b=smoothstep(.16,0.,abs(uv.x+uv.y*.4-mod(time*.9,2.2)+.4));return vec4(o.rgb+b*amt*.6,o.a);'],
      ['rays', 'Light Rays', R + 'vec3 s=vec3(0);for(int i=1;i<=20;i++){vec3 c=tex(mix(uv,vec2(.5,.95),float(i)*.028)).rgb;s+=max(c-.55,0.);}return vec4(o.rgb+s*.16*amt,o.a);'],
      ['bloom', 'Bloom', R + 'vec3 g=max(blur(uv,10.).rgb-.45,0.);return vec4(o.rgb+g*amt*1.6,o.a);'],
      ['bokeh', 'Bokeh', R + 'vec3 s=vec3(0);for(int i=0;i<14;i++){float f=float(i);vec2 p=vec2(rnd(vec2(f,1.)),fract(rnd(vec2(f,2.))+time*(.03+.05*rnd(vec2(f,3.)))));float r=.03+.06*rnd(vec2(f,4.));s+=rgb(vec3(.05+.15*rnd(vec2(f,5.)),.55,1.))*smoothstep(r,r*.6,length((uv-p)*vec2(ratio,1.)))*.35;}return vec4(o.rgb+s*amt,o.a);'],
      ['flare', 'Lens Flare', R + 'vec2 p=vec2(.2+.6*fract(time*.15),.8),d=(uv-p)*vec2(ratio,1.);vec3 f=vec3(1.,.9,.7)*(.02/(length(d)+.02));f+=vec3(.5,.7,1.)*smoothstep(.012,0.,abs(d.y))*smoothstep(.6,0.,abs(d.x));f+=vec3(.4,1.,.7)*.25*smoothstep(.07,.05,length((uv-(1.-p))*vec2(ratio,1.)));return vec4(o.rgb+f*amt,o.a);'],
      ['spotlight', 'Spotlight', R + 'vec2 p=vec2(.5+.25*sin(time),.55);float v=smoothstep(.55,.15,length((uv-p)*vec2(ratio,1.)));return vec4(o.rgb*mix(1.,.12+v,amt),o.a);'],
      ['disco', 'Disco', R + 'vec3 c=rgb(vec3(fract(floor(time*4.)*.17+step(.5,uv.x)*.33),.85,1.));return vec4(mix(o.rgb,o.rgb*c*1.5,amt),o.a);'],
      ['softglow', 'Soft Glow', R + 'vec3 g=blur(uv,8.).rgb;return vec4(mix(o.rgb,1.-(1.-o.rgb)*(1.-g*.6),amt),o.a);']
    ],
    Weather: [
      ['rain', 'Rain', R + 'float a=0.;for(int i=0;i<3;i++){float f=float(i);vec2 p=vec2(uv.x*(60.+f*30.)+uv.y*(6.+f*3.),uv.y*(5.+f*2.)+time*(9.+f*4.));vec2 g=floor(p);a+=step(.93,rnd(g+f))*smoothstep(.5,0.,abs(fract(p.x)-.5))*fract(p.y)*.55;}return vec4(o.rgb+vec3(.7,.8,1.)*a*amt,o.a);'],
      ['snow', 'Snow', R + 'float a=0.;for(int i=0;i<4;i++){float f=float(i);float s=9.+f*7.;vec2 p=uv*vec2(s*ratio,s);p.y+=time*(1.+f*.4);p.x+=sin(time+p.y*.6+f)*.4;vec2 g=floor(p);vec2 c=fract(p)-.5-(vec2(rnd(g+f),rnd(g+f+5.))-.5)*.6;a+=smoothstep(.13-.02*f,.02,length(c))*step(.55,rnd(g+9.));}return vec4(mix(o.rgb,vec3(1.),clamp(a*amt,0.,1.)),o.a);'],
      ['fog', 'Fog', R + 'float n=noise(uv*3.+vec2(time*.25,0.))*.6+noise(uv*7.-vec2(time*.4,0.))*.4;return vec4(mix(o.rgb,vec3(.82,.84,.87),clamp(n*(1.2-uv.y*.6),0.,1.)*amt),o.a);'],
      ['sparks', 'Sparks', R + 'vec3 s=vec3(0);for(int i=0;i<24;i++){float f=float(i);float t=fract(rnd(vec2(f,1.))+time*(.25+.4*rnd(vec2(f,2.))));vec2 p=vec2(rnd(vec2(f,3.))+.08*sin(t*9.+f),t);s+=vec3(1.,.55,.15)*(.0025/(length((uv-p)*vec2(ratio,1.))+.002))*(1.-t);}return vec4(o.rgb+s*.5*amt,o.a);'],
      ['confetti', 'Confetti', R + 'vec3 c=o.rgb;for(int i=0;i<40;i++){float f=float(i);vec2 p=vec2(rnd(vec2(f,1.))+.03*sin(time*3.+f),fract(rnd(vec2(f,2.))-time*(.12+.18*rnd(vec2(f,3.)))));vec2 d=(uv-p)*vec2(ratio,1.);float a=time*4.+f;d=mat2(cos(a),sin(a),-sin(a),cos(a))*d;if(abs(d.x)<.012&&abs(d.y)<.006)c=mix(c,rgb(vec3(rnd(vec2(f,4.)),.8,1.)),amt);}return vec4(c,o.a);'],
      ['bubbles', 'Bubbles', R + 'float a=0.;for(int i=0;i<16;i++){float f=float(i);vec2 p=vec2(rnd(vec2(f,1.))+.04*sin(time*2.+f),fract(rnd(vec2(f,2.))+time*(.08+.1*rnd(vec2(f,3.)))));float r=.015+.04*rnd(vec2(f,4.)),d=length((uv-p)*vec2(ratio,1.));a+=smoothstep(.006,0.,abs(d-r))+.12*step(d,r);}return vec4(o.rgb+a*amt*.7,o.a);']
    ]
  };
  const have = new Set(M.FX.map((f) => f.id));
  Object.keys(E).forEach((cat) => E[cat].forEach(([key, n, code]) => {
    const id = 'gl.' + key; GL.addEffect(id, code); if (!have.has(id)) M.FX.push({ id, n, cat });
  }));
})(typeof window !== 'undefined' ? window : globalThis);
