/* GPU effects library: 73 original single-pass shader effects. No third-party shader code, so nothing to credit.
   Each effect registers into EdModel.FX and EdModel.FX_PARAMS, so the effect panel, stacking, one-clip targets, undo and export all work unchanged.
   _fx in engine.js hands the layer to EdGLFx.draw; preview and export therefore share the same shader.
   Shader contract: write `vec4 fx(vec2 uv)`. Available: S(uv) sample, o = original pixel is S(uv), I intensity 0..1, T seconds since the effect began,
   A and B the two sliders, R aspect (w/h), res pixels, MX(o,c) = mix by intensity, helpers H N L rot hsv rgb2hsv edge. */
(function (root) {
  'use strict';
  const M = root.EdModel; if (!M) return;
  const PRE = String.raw`
varying vec2 v;uniform sampler2D tex;uniform float I,T,A,B,R;uniform vec2 res;
vec4 S(vec2 u){return texture2D(tex,clamp(u,0.,1.));}
float H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1.,0.)),f.x),mix(H(i+vec2(0.,1.)),H(i+vec2(1.,1.)),f.x),f.y);}
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
vec4 MX(vec4 o,vec4 c){return vec4(mix(o.rgb,c.rgb,I),o.a);}
vec3 hsv(vec3 c){vec4 K=vec4(1.,2./3.,1./3.,3.);vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www);return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y);}
vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);float e=1.0e-10;return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x);}
float edge(vec2 u,float k){vec2 p=max(vec2(k*.0022/R,k*.0022),1./res);float tl=L(S(u+vec2(-p.x,p.y)).rgb),t=L(S(u+vec2(0.,p.y)).rgb),tr=L(S(u+p).rgb),l=L(S(u-vec2(p.x,0.)).rgb),r=L(S(u+vec2(p.x,0.)).rgb),bl=L(S(u-p).rgb),b=L(S(u-vec2(0.,p.y)).rgb),br=L(S(u+vec2(p.x,-p.y)).rgb);float gx=-tl-2.*l-bl+tr+2.*r+br,gy=-tl-2.*t-tr+bl+2.*b+br;return length(vec2(gx,gy));}
`;
  /* [id, name, category, sliderA [label,min,max,default] | null, sliderB | null, body] */
  const E = [
    /* ---- Distort ---- */
    ['swirl', 'Swirl', 'Distort', ['Twist', 0, 3, 1], ['Radius', 0.2, 1, 0.6], `vec4 fx(vec2 uv){vec2 p=(uv-.5)*vec2(R,1.);float d=length(p);float k=smoothstep(B,0.,d);float a=k*k*A*I*4.*(.6+.4*sin(T*2.));p=rot(a)*p;return S(p/vec2(R,1.)+.5);}`],
    ['bulge', 'Bulge', 'Distort', ['Size', 0.1, 1, 0.5], ['Strength', 0, 2, 1], `vec4 fx(vec2 uv){vec2 p=uv-.5;p.x*=R;float k=smoothstep(A,0.,length(p));p*=1.-k*B*I*.7;p.x/=R;return S(p+.5);}`],
    ['pinch', 'Pinch', 'Distort', ['Size', 0.1, 1, 0.5], ['Strength', 0, 2, 1], `vec4 fx(vec2 uv){vec2 p=uv-.5;p.x*=R;float k=smoothstep(A,0.,length(p));p*=1.+k*B*I*.9;p.x/=R;return S(p+.5);}`],
    ['fisheye', 'Fisheye', 'Distort', ['Strength', 0, 2, 1], null, `vec4 fx(vec2 uv){vec2 p=(uv-.5)*2.;float r2=dot(p,p);p*=1.-A*I*.35*r2;return S(p*.5+.5);}`],
    ['ripple', 'Ripple', 'Distort', ['Waves', 2, 30, 12], ['Speed', 0, 4, 1.5], `vec4 fx(vec2 uv){vec2 p=(uv-.5)*vec2(R,1.);float d=length(p);vec2 o=normalize(p+1e-5)*sin(d*A*6.2832-T*B*6.)*.014*I*smoothstep(1.,0.,d);o.x/=R;return S(uv+o);}`],
    ['shockwave', 'Shockwave', 'Distort', ['Speed', 0.2, 3, 1], ['Width', 0.02, 0.3, 0.1], `vec4 fx(vec2 uv){vec2 p=(uv-.5)*vec2(R,1.);float d=length(p);float r=fract(T*A*.5)*1.1;float w=exp(-pow((d-r)/B,2.))*I;vec2 off=normalize(p+1e-5)*w*.06;off.x/=R;return S(uv-off);}`],
    ['liquid', 'Liquid', 'Distort', ['Amount', 0, 3, 1], ['Speed', 0, 3, 1], `vec4 fx(vec2 uv){vec2 o=vec2(sin(uv.y*10.+T*B*3.),cos(uv.x*10.+T*B*3.))*.012*A*I;return S(uv+o);}`],
    ['melt', 'Melt', 'Distort', ['Drip', 0, 3, 1], null, `vec4 fx(vec2 uv){vec2 u=uv;u.y+=I*A*.3*N(vec2(uv.x*10.,T*.4))*(.5+.5*sin(T));return S(u);}`],
    ['kaleido', 'Kaleidoscope', 'Distort', ['Segments', 2, 16, 6], ['Spin', 0, 2, 0.3], `vec4 fx(vec2 uv){vec2 p=(uv-.5)*vec2(R,1.);float a=atan(p.y,p.x)+T*B*.3;float r=length(p);float s=6.2831853/floor(A+.5);a=mod(a,s);a=abs(a-s*.5);vec2 q=vec2(cos(a),sin(a))*r;q.x/=R;return MX(S(uv),S(q+.5));}`],
    ['tunnel', 'Tunnel', 'Distort', ['Speed', 0, 3, 1], ['Repeat', 1, 8, 3], `vec4 fx(vec2 uv){vec2 p=(uv-.5)*vec2(R,1.);float r=length(p),a=atan(p.y,p.x)/6.2831853;vec2 q=vec2(a*B*2.,.3/(r+.001)+T*A*.3);return MX(S(uv),S(fract(q)));}`],
    ['mirror4', 'Mirror Quad', 'Distort', null, null, `vec4 fx(vec2 uv){return MX(S(uv),S(.5-abs(uv-.5)));}`],
    ['tiles', 'Tile Grid', 'Distort', ['Tiles', 2, 8, 3], null, `vec4 fx(vec2 uv){return MX(S(uv),S(fract(uv*floor(A+.5))));}`],
    ['lens', 'Magnifier', 'Distort', ['Size', 0.1, 0.6, 0.3], ['Zoom', 1, 3, 1.8], `vec4 fx(vec2 uv){vec2 c=vec2(.5+.25*sin(T*.9),.5+.2*cos(T*.7));vec2 p=(uv-c)*vec2(R,1.);float d=length(p);float k=smoothstep(A,A*.9,d);vec4 col=S(c+(uv-c)/mix(1.,B,k*I));col.rgb+=smoothstep(A*.9,A*.97,d)*(1.-smoothstep(A*.97,A,d))*.35*I;return col;}`],
    ['stretch', 'Stretch Pop', 'Distort', ['Amount', 0, 2, 1], ['Rate', 0.2, 4, 1.5], `vec4 fx(vec2 uv){float k=1.+.35*A*I*pow(abs(sin(T*B*3.1416)),3.);return S(vec2((uv.x-.5)/k+.5,(uv.y-.5)*k+.5));}`],

    /* ---- Colour ---- */
    ['duotone', 'Duotone', 'Colour', ['Hue', 0, 1, 0.75], ['Contrast', 0.5, 2, 1.1], `vec4 fx(vec2 uv){vec4 o=S(uv);float l=clamp((L(o.rgb)-.5)*B+.5,0.,1.);vec3 c=mix(hsv(vec3(A,.85,.22)),hsv(vec3(fract(A+.12),.45,1.)),l);return MX(o,vec4(c,o.a));}`],
    ['thermal', 'Thermal', 'Colour', null, null, `vec4 fx(vec2 uv){vec4 o=S(uv);float l=L(o.rgb);vec3 c=vec3(smoothstep(.35,.75,l),smoothstep(.6,1.,l),smoothstep(0.,.3,l)*(1.-smoothstep(.3,.65,l))+smoothstep(.85,1.,l));c.b+=.25*smoothstep(.1,.3,l)*(1.-smoothstep(.3,.55,l));return MX(o,vec4(c,o.a));}`],
    ['nightvision', 'Night Vision', 'Colour', ['Noise', 0, 2, 1], null, `vec4 fx(vec2 uv){vec4 o=S(uv);float l=L(o.rgb)*1.7+(H(uv*vec2(R,1.)*400.+floor(T*24.))-.5)*.25*A;vec3 c=vec3(.1,1.,.25)*l;c*=1.-smoothstep(.35,.95,length((uv-.5)*vec2(R,1.)));return MX(o,vec4(c,o.a));}`],
    ['invert', 'Invert', 'Colour', null, null, `vec4 fx(vec2 uv){vec4 o=S(uv);return MX(o,vec4(1.-o.rgb,o.a));}`],
    ['solarize', 'Solarize', 'Colour', ['Threshold', 0.1, 1, 0.5], null, `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 c=mix(o.rgb,1.-o.rgb,step(A,o.rgb));return MX(o,vec4(c,o.a));}`],
    ['posterize', 'Posterize', 'Colour', ['Levels', 2, 12, 5], null, `vec4 fx(vec2 uv){vec4 o=S(uv);return MX(o,vec4(floor(o.rgb*A+.5)/A,o.a));}`],
    ['huecycle', 'Rainbow Cycle', 'Colour', ['Speed', 0, 3, 1], null, `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 h=rgb2hsv(o.rgb);h.x=fract(h.x+T*A*.2);return MX(o,vec4(hsv(h),o.a));}`],
    ['chanswap', 'Channel Swap', 'Colour', null, null, `vec4 fx(vec2 uv){vec4 o=S(uv);return MX(o,vec4(o.b,o.r,o.g,o.a));}`],
    ['neonedge', 'Neon Edges', 'Colour', ['Thickness', 0.5, 4, 1.5], ['Glow', 0.2, 3, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);float e=edge(uv,A);vec3 c=o.rgb*.18+hsv(vec3(fract(T*.1+uv.x*.5),1.,1.))*e*B*2.;return MX(o,vec4(c,o.a));}`],
    ['colorwash', 'Colour Wash', 'Colour', ['Hue', 0, 1, 0.08], ['Amount', 0, 1, 0.8], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 g=hsv(vec3(fract(A+uv.y*.2),.7,1.));return MX(o,vec4(mix(o.rgb,o.rgb*g*1.4,B),o.a));}`],
    ['splittone', 'Split Tone', 'Colour', ['Balance', 0.2, 0.8, 0.5], null, `vec4 fx(vec2 uv){vec4 o=S(uv);float l=L(o.rgb);vec3 c=mix(o.rgb*vec3(.8,1.05,1.12),o.rgb*vec3(1.18,1.,.82),smoothstep(A-.2,A+.2,l));return MX(o,vec4(c,o.a));}`],
    ['colorpop', 'Colour Pop', 'Colour', ['Hue', 0, 1, 0.0], ['Range', 0.03, 0.3, 0.1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 h=rgb2hsv(o.rgb);float d=abs(h.x-A);d=min(d,1.-d);float k=smoothstep(B,B*.5,d)*step(.12,h.y);return MX(o,vec4(mix(vec3(L(o.rgb)),o.rgb,k),o.a));}`],
    ['sepiaglow', 'Sepia Glow', 'Colour', null, null, `vec4 fx(vec2 uv){vec4 o=S(uv);float l=L(o.rgb);vec3 c=vec3(l)*vec3(1.15,.95,.72)+.04;return MX(o,vec4(c,o.a));}`],

    /* ---- Stylize ---- */
    ['restore', 'Restore Old Video', 'Enhance', ['Clean', 0, 2, 1], ['Colour', 0, 1, 0.5], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 p=1./res;vec3 n=S(uv+vec2(p.x,0.)).rgb,s=S(uv-vec2(p.x,0.)).rgb,e=S(uv+vec2(0.,p.y)).rgb,w=S(uv-vec2(0.,p.y)).rgb;vec3 avg=(n+s+e+w)*.25;vec3 c=mix(o.rgb,avg,.6*A*(1.-smoothstep(.02,.16,length(o.rgb-avg))));c+=(c-avg)*.7;c=(c-.5)*1.12+.5;float l=L(c);c=mix(vec3(l),c,1.+B*.6);return MX(o,vec4(clamp(c,0.,1.),o.a));}`],
    ['tinted', 'Tint Black and White', 'Enhance', ['Warmth', 0, 1, 0.6], null, `vec4 fx(vec2 uv){vec4 o=S(uv);float l=L(o.rgb);vec3 lo=mix(vec3(.08,.1,.18),vec3(.16,.08,.05),A),hi=mix(vec3(.9,.95,1.),vec3(1.,.9,.74),A),mid=mix(vec3(.42,.5,.55),vec3(.66,.47,.34),A);vec3 c=l<.5?mix(lo,mid,l*2.):mix(mid,hi,l*2.-1.);return MX(o,vec4(c,o.a));}`],
    ['shape', 'Body Width', 'Enhance', ['Width', -1, 1, 0.3], ['Area', 0.15, 0.6, 0.3], `vec4 fx(vec2 uv){float d=uv.x-.5;float k=1.-smoothstep(0.,B,abs(d));return S(vec2(.5+d*(1.+A*I*.35*k),uv.y));}`],
    ['halftone', 'Halftone', 'Stylize', ['Dots', 20, 120, 60], ['Colour', 0, 1, 0.7], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 g=vec2(R,1.)*A;vec2 p=uv*g;vec2 c=floor(p)+.5;vec3 col=S(c/g).rgb;float l=L(col);float d=length(p-c);float m=smoothstep(sqrt(1.-l)*.72,sqrt(1.-l)*.72-.15,d);vec3 ink=mix(vec3(0.),col*.9,B);return MX(o,vec4(mix(vec3(.96),ink,m),1.));}`],
    ['comic', 'Comic', 'Stylize', ['Levels', 2, 8, 4], ['Outline', 0, 1.5, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 c=floor(o.rgb*A+.5)/A*1.1;float e=edge(uv,1.5);c=mix(c,vec3(0.),smoothstep(.25,.7,e)*B);return MX(o,vec4(c,o.a));}`],
    ['sketch', 'Pencil Sketch', 'Stylize', ['Line weight', 0.3, 3, 1.2], ['Colour', 0, 1, 0.25], `vec4 fx(vec2 uv){vec4 o=S(uv);float e=edge(uv,A*1.4);vec3 paper=vec3(.97,.95,.9);vec3 c=paper*(1.-smoothstep(.05,.6,e));c=mix(c,c*o.rgb*1.35,B);return MX(o,vec4(c,o.a));}`],
    ['emboss', 'Emboss', 'Stylize', ['Depth', 0.5, 4, 1.5], null, `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 p=max(vec2(.0022/R,.0022),1./res)*A;float d=L(S(uv+p).rgb)-L(S(uv-p).rgb);return MX(o,vec4(vec3(.5+d*1.8),o.a));}`],
    ['oil', 'Oil Paint', 'Stylize', ['Brush', 0.5, 4, 1.6], null, `vec4 fx(vec2 uv){vec2 px=max(vec2(.0022/R,.0022),1./res)*A;vec3 best=vec3(0.);float bv=1e9;for(int k=0;k<4;k++){vec2 sg=vec2(k==0||k==2?1.:-1.,k<2?1.:-1.);vec3 m=vec3(0.);float s=0.;for(int i=0;i<3;i++){for(int j=0;j<3;j++){vec3 c=S(uv+sg*vec2(float(i),float(j))*px).rgb;m+=c;s+=dot(c,c);}}m/=9.;float vr=s/9.-dot(m,m);if(vr<bv){bv=vr;best=m;}}return MX(S(uv),vec4(best,1.));}`],
    ['pixelart', 'Pixel Art', 'Stylize', ['Pixel size', 6, 90, 36], ['Colours', 3, 16, 6], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 g=vec2(A*R,A);vec3 c=S((floor(uv*g)+.5)/g).rgb;c=floor(c*B+.5)/B;return MX(o,vec4(c,o.a));}`],
    ['hexmosaic', 'Hex Mosaic', 'Stylize', ['Cells', 10, 80, 36], null, `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 p=uv*vec2(R,1.)*A;vec2 r=vec2(1.,1.7320508);vec2 h=r*.5;vec2 a=mod(p,r)-h;vec2 b=mod(p-h,r)-h;vec2 gv=dot(a,a)<dot(b,b)?a:b;vec2 ctr=p-gv;vec3 c=S(ctr/(vec2(R,1.)*A)).rgb*(1.-.18*length(gv));return MX(o,vec4(c,o.a));}`],
    ['hatch', 'Cross Hatch', 'Stylize', ['Lines', 40, 160, 80], ['Colour', 0, 1, 0.2], `vec4 fx(vec2 uv){vec4 o=S(uv);float l=L(o.rgb);vec2 q=uv*vec2(R,1.)*A*.1;float k=0.;if(l<.78&&mod(q.x+q.y,1.)<.14)k=1.;if(l<.55&&mod(q.x-q.y,1.)<.14)k=1.;if(l<.35&&mod(q.x+q.y+.5,1.)<.14)k=1.;if(l<.18&&mod(q.x-q.y+.5,1.)<.14)k=1.;vec3 c=mix(vec3(.96),o.rgb*1.1,B)*(1.-k*.85);return MX(o,vec4(c,o.a));}`],
    ['stainedglass', 'Stained Glass', 'Stylize', ['Cells', 4, 24, 10], null, `vec4 fx(vec2 uv){vec2 p=uv*vec2(R,1.)*A;vec2 ip=floor(p);float m1=9.,m2=9.;vec2 mc=p;for(int j=-1;j<=1;j++){for(int i=-1;i<=1;i++){vec2 g=ip+vec2(float(i),float(j));vec2 q=vec2(H(g),H(g+7.7));vec2 c=g+.5+.42*sin(T*.3+6.2831*q);float d=distance(p,c);if(d<m1){m2=m1;m1=d;mc=c;}else if(d<m2){m2=d;}}}vec3 col=S(mc/(vec2(R,1.)*A)).rgb*mix(.15,1.,smoothstep(0.,.09,m2-m1));return MX(S(uv),vec4(col,1.));}`],
    ['dither', 'Dither', 'Stylize', ['Pixels', 60, 400, 180], ['Colour', 0, 1, 0.0], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 g=vec2(A*R,A);vec2 q=floor(uv*g);vec3 col=S((q+.5)/g).rgb;float l=L(col);float x=mod(q.x,2.),y=mod(q.y,2.);float t=(x<.5&&y<.5)?0.:((x>.5&&y<.5)?2.:((x<.5&&y>.5)?3.:1.));t=t/4.+.125;vec3 c=mix(vec3(step(t,l)),col*step(t,l),B);return MX(o,vec4(c,o.a));}`],

    /* ---- Glitch ---- */
    ['blockglitch', 'Block Glitch', 'Glitch', ['Amount', 0.2, 3, 1], ['Speed', 0.2, 3, 1], `vec4 fx(vec2 uv){float tt=floor(T*B*8.);vec2 g=floor(uv*vec2(8.,16.));float r=H(g+tt);float on=step(1.-.35*A*I,r);vec2 off=vec2((H(g+tt+3.)-.5)*.3*on,0.);vec4 c=S(uv+off);c.r=S(uv+off+vec2(.012*on,0.)).r;c.b=S(uv+off-vec2(.012*on,0.)).b;return c;}`],
    ['linejitter', 'Line Jitter', 'Glitch', ['Lines', 60, 400, 180], ['Amount', 0, 3, 1], `vec4 fx(vec2 uv){float j=(H(vec2(floor(uv.y*A),floor(T*12.)))-.5)*.05*I*B;return S(uv+vec2(j,0.));}`],
    ['staticnoise', 'TV Static', 'Glitch', ['Grain', 100, 600, 300], null, `vec4 fx(vec2 uv){vec4 o=S(uv);float n=H(floor(uv*vec2(R,1.)*A)+floor(T*24.));return MX(o,vec4(mix(o.rgb,vec3(n),.65),o.a));}`],
    ['chromashift', 'Chromatic Shift', 'Glitch', ['Amount', 0, 3, 1], ['Angle', 0, 6.28, 0.8], `vec4 fx(vec2 uv){vec2 d=vec2(cos(B),sin(B))*.012*A*I;return vec4(S(uv+d).r,S(uv).g,S(uv-d).b,S(uv).a);}`],
    ['stretchbars', 'Smear Bars', 'Glitch', ['Amount', 0.2, 3, 1], ['Speed', 0.2, 3, 1], `vec4 fx(vec2 uv){float row=floor(uv.y*14.);float tt=floor(T*B*5.);float on=step(1.-.3*A*I,H(vec2(row,tt)));return S(vec2(mix(uv.x,H(vec2(row,tt+9.)),on),uv.y));}`],
    ['signalloss', 'Signal Loss', 'Glitch', ['Noise', 0, 2, 1], ['Roll', 0, 2, 0.6], `vec4 fx(vec2 uv){vec2 u=uv;u.y=fract(uv.y+fract(T*.3*B)*I*.5*step(.5,H(vec2(floor(T*.6),1.))));vec4 c=S(u);c.rgb+=(H(vec2(floor(uv.y*200.),T*30.))-.5)*.35*I*A;return c;}`],
    ['vhstrack', 'VHS Tracking', 'Glitch', ['Wobble', 0, 3, 1], ['Noise', 0, 2, 1], `vec4 fx(vec2 uv){float y=uv.y;float band=pow(max(0.,sin((y*2.-T*.5)*3.1416)),30.);float dx=(sin(y*40.+T*8.)*.002+band*.03*(H(vec2(y*50.,T))-.5)*4.)*A*I;vec4 c=vec4(S(uv+vec2(dx+.004*I,0.)).r,S(uv+vec2(dx,0.)).g,S(uv+vec2(dx-.004*I,0.)).b,1.);c.rgb+=band*.3*B*I*vec3(H(vec2(uv.x*300.,floor(T*30.))));return c;}`],
    ['pixelsmear', 'Pixel Drift', 'Glitch', ['Amount', 0, 3, 1], null, `vec4 fx(vec2 uv){vec2 g=floor(uv*vec2(24.,14.));float r=H(g+floor(T*4.));vec2 q=(floor(uv*vec2(90.,50.))+.5)/vec2(90.,50.);float on=step(1.-.18*A*I,r);return S(mix(uv,q+vec2(0.,(r-.5)*.1),on));}`],

    /* ---- Light and weather ---- */
    ['lightleak', 'Light Leak', 'Light', ['Hue', 0, 1, 0.06], ['Amount', 0, 2, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 lk=hsv(vec3(fract(A+N(uv*1.5+T*.2)*.15),.75,1.));float m=pow(smoothstep(.2,1.,N(uv*vec2(1.5,2.)+vec2(T*.25,0.))),2.)*B;return vec4(1.-(1.-o.rgb)*(1.-lk*m*I*.9),o.a);}`],
    ['bloom', 'Bloom', 'Light', ['Size', 0.5, 4, 1.5], ['Threshold', 0, 0.9, 0.5], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 acc=vec3(0.);for(int i=0;i<12;i++){float a=float(i)*.5236;for(int j=1;j<=2;j++){float r=float(j)*A*.012;vec3 c=S(uv+vec2(cos(a)/R,sin(a))*r).rgb;acc+=max(c-B,0.);}}return vec4(o.rgb+acc/24.*I*3.2,o.a);}`],
    ['dreamglow', 'Dream Glow', 'Light', ['Softness', 0.5, 4, 1.5], ['Amount', 0, 2, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 acc=vec3(0.);for(int i=0;i<12;i++){float a=float(i)*.5236;for(int j=1;j<=2;j++){float r=float(j)*A*.014;acc+=S(uv+vec2(cos(a)/R,sin(a))*r).rgb;}}acc/=24.;return vec4(1.-(1.-o.rgb)*(1.-acc*I*B*.8),o.a);}`],
    ['rays', 'Light Rays', 'Light', ['Length', 0.3, 2, 1], ['Brightness', 0, 3, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 c=vec2(.5+.2*sin(T*.4),.9);vec2 d=(c-uv)/16.*A;vec2 p=uv;vec3 acc=vec3(0.);float dec=1.;for(int i=0;i<16;i++){p+=d;vec3 s=S(p).rgb;acc+=s*max(0.,L(s)-.55)*dec;dec*=.93;}return vec4(o.rgb+acc*B*I*.35,o.a);}`],
    ['flare', 'Lens Flare', 'Light', ['Size', 0.4, 2, 1], ['Brightness', 0, 2, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 c=vec2(.3+.4*sin(T*.5),.72);vec2 p=(uv-c)*vec2(R,1.);float d=length(p);vec3 f=vec3(1.,.9,.7)*exp(-d*d*80./A)*1.2;vec2 q=(uv-(1.-c))*vec2(R,1.);f+=vec3(.4,.6,1.)*smoothstep(.02,0.,abs(length(q)-.12*A))*.5;f+=vec3(1.,.5,.3)*exp(-pow(length((uv-mix(c,vec2(.5),1.6))*vec2(R,1.)),2.)*220./A)*.6;return vec4(1.-(1.-o.rgb)*(1.-f*B*I),o.a);}`],
    ['sparkle', 'Sparkles', 'Light', ['Density', 0.2, 3, 1], ['Size', 0.4, 2, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 g=uv*vec2(R,1.)*12.;vec2 id=floor(g);vec2 f=fract(g)-.5;float r=H(id);float ph=fract(T*.5+r);float tw=pow(max(0.,sin(ph*3.1416)),6.);float on=step(1.-.1*A,H(id+3.1));float cr=exp(-abs(f.x)*40./B)*exp(-abs(f.y)*3./B)+exp(-abs(f.y)*40./B)*exp(-abs(f.x)*3./B);return vec4(o.rgb+vec3(1.,.95,.8)*(cr+exp(-length(f)*20./B))*tw*on*I*1.4,o.a);}`],
    ['snow', 'Snowfall', 'Weather', ['Amount', 0.2, 3, 1], ['Speed', 0.2, 3, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 c=o.rgb;for(int k=0;k<3;k++){float fk=float(k);float sc=8.+fk*7.;vec2 p=uv*vec2(R,1.)*sc;p.y+=T*B*(.6+fk*.35);p.x+=sin(T*.5+fk)*.5;vec2 id=floor(p);vec2 f=fract(p)-.5;vec2 off=vec2(H(id+fk*17.)-.5,H(id+1.)-.5)*.5;float on=step(1.-.35*A,H(id+5.));c=mix(c,vec3(1.),on*smoothstep(.14,.05,length(f-off))*I*.9);}return vec4(c,o.a);}`],
    ['rain', 'Rain', 'Weather', ['Speed', 0.3, 3, 1], ['Density', 20, 90, 50], `vec4 fx(vec2 uv){vec4 o=S(uv);float col=floor(uv.x*R*B);float r=H(vec2(col,1.));float y=fract(uv.y*1.5+T*A*1.2*(.6+r)+r*5.);float st=smoothstep(0.,.02,y)*smoothstep(.12,0.,y)*step(.5,H(vec2(col,2.)));float fx2=fract(uv.x*R*B);st*=smoothstep(.5,.3,abs(fx2-.5)*2.);vec3 c=o.rgb*mix(1.,.86,I)*vec3(.95,.98,1.05)+st*vec3(.75,.85,1.)*.5*I;return vec4(c,o.a);}`],
    ['sparks', 'Sparks', 'Weather', ['Amount', 0.2, 3, 1], ['Speed', 0.2, 3, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 add=vec3(0.);for(int k=0;k<3;k++){float fk=float(k);float sc=7.+fk*5.;vec2 p=uv*vec2(R,1.)*sc;p.y+=T*B*(.5+fk*.3);p.x+=sin(T*.7+fk*2.+floor(p.y))*.35;vec2 id=floor(p);vec2 f=fract(p)-.5;vec2 off=vec2(H(id+fk*9.)-.5,H(id+3.)-.5)*.6;float on=step(1.-.28*A,H(id+7.));float fl=.6+.4*sin(T*9.+H(id)*40.);float d=length(f-off);add+=(vec3(1.,.55,.15)*smoothstep(.16,0.,d)*fl*(1.-fk*.2)+vec3(1.,.9,.6)*smoothstep(.05,0.,d))*on;}return vec4(o.rgb+add*I*1.2,o.a);}`],
    ['echo', 'Subject Echo', 'Stylize', ['Spread', 0.1, 2, 1], ['Copies', 1, 6, 4], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 dir=vec2(cos(T*.8),sin(T*.8)*.6)*.06*A;vec3 pr=o.rgb*o.a;float ac=o.a;for(int k=1;k<7;k++){if(float(k)>B+.01)break;float fk=float(k);vec4 c=S(.5+(uv-.5)/(1.-.04*fk*A)-dir*fk);float a=c.a*pow(.62,fk);pr+=c.rgb*a*(1.-ac);ac+=a*(1.-ac);}return mix(vec4(o.rgb*o.a,o.a),vec4(pr,ac),I);}`],
    ['fog', 'Fog', 'Weather', ['Density', 0, 2, 1], ['Drift', 0, 3, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);float f=N(uv*vec2(R,1.)*3.+vec2(T*B*.1,0.))*.6+N(uv*vec2(R,1.)*6.-vec2(T*B*.07,0.))*.4;return vec4(mix(o.rgb,vec3(.82,.86,.92),clamp(f*A*I*.75,0.,.9)),o.a);}`],
    ['bokeh', 'Bokeh Lights', 'Light', ['Amount', 0.2, 3, 1], null, `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 acc=vec3(0.);for(int k=0;k<2;k++){float fk=float(k);vec2 p=uv*vec2(R,1.)*(4.+fk*3.);vec2 id=floor(p),f=fract(p)-.5;float r=H(id+fk*9.);vec2 c=vec2(sin(T*.3+r*6.),cos(T*.25+r*9.))*.3;float rad=.12+.12*r;float m=smoothstep(rad,rad*.8,length(f-c))*step(.45,H(id+2.))*(.5+.5*sin(T+r*6.));acc+=hsv(vec3(fract(.08+r*.15),.45,1.))*m*.35;}return vec4(o.rgb+acc*A*I,o.a);}`],
    ['filmburn', 'Film Burn', 'Light', ['Speed', 0.2, 3, 1], ['Heat', 0, 2, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);float n=N(uv*vec2(R,1.)*3.+T*A*.3);float b=smoothstep(.45,.9,n+.25*sin(T*A*1.3));vec3 hot=mix(vec3(1.,.35,.05),vec3(1.,.9,.5),b*b);return vec4(1.-(1.-o.rgb)*(1.-hot*b*B*I),o.a);}`],
    ['speedlines', 'Speed Lines', 'Light', ['Lines', 2, 12, 6], ['Strength', 0, 1.5, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 p=(uv-.5)*vec2(R,1.);float a=atan(p.y,p.x);float d=length(p);float ln=smoothstep(.5,.9,N(vec2(a*A*1.6,floor(T*12.))))*smoothstep(.22,.7,d);return vec4(mix(o.rgb,vec3(1.),ln*I*.8*B),o.a);}`],

    /* ---- Blur ---- */
    ['zoomblur', 'Zoom Blur', 'Blur', ['Amount', 0, 3, 1], null, `vec4 fx(vec2 uv){vec3 acc=vec3(0.);for(int i=0;i<10;i++){acc+=S(mix(uv,vec2(.5),float(i)/10.*A*I*.25)).rgb;}return vec4(acc/10.,S(uv).a);}`],
    ['spinblur', 'Spin Blur', 'Blur', ['Amount', 0, 3, 1], null, `vec4 fx(vec2 uv){vec2 p=(uv-.5)*vec2(R,1.);vec3 acc=vec3(0.);for(int i=0;i<10;i++){float a=(float(i)/10.-.5)*A*I*.3;acc+=S(rot(a)*p/vec2(R,1.)+.5).rgb;}return vec4(acc/10.,S(uv).a);}`],
    ['motionblur', 'Motion Blur', 'Blur', ['Length', 0, 3, 1], ['Angle', 0, 6.28, 0], `vec4 fx(vec2 uv){vec2 d=vec2(cos(B)/R,sin(B))*A*I*.04;vec3 acc=vec3(0.);for(int i=0;i<10;i++){acc+=S(uv+d*(float(i)/9.-.5)).rgb;}return vec4(acc/10.,S(uv).a);}`],
    ['tiltshift', 'Tilt Shift', 'Blur', ['Focus line', 0.1, 0.9, 0.5], ['Blur', 0, 3, 1], `vec4 fx(vec2 uv){float k=smoothstep(.1,.45,abs(uv.y-A))*B*.02*I;vec3 acc=S(uv).rgb;for(int i=0;i<12;i++){float a=float(i)*.5236;acc+=S(uv+vec2(cos(a)/R,sin(a))*k).rgb;}return vec4(acc/13.,S(uv).a);}`],
    ['portraitblur', 'Portrait Blur', 'Blur', ['Clear area', 0.1, 0.9, 0.4], ['Blur', 0, 3, 1], `vec4 fx(vec2 uv){float d=length((uv-.5)*vec2(R,1.));float k=smoothstep(A*.8,A*1.6,d)*B*.02*I;vec3 acc=S(uv).rgb;for(int i=0;i<12;i++){float a=float(i)*.5236;acc+=S(uv+vec2(cos(a)/R,sin(a))*k).rgb;}return vec4(acc/13.,S(uv).a);}`],
    ['softblur', 'Soft Focus', 'Blur', ['Softness', 0.5, 4, 1.5], null, `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 acc=vec3(0.);for(int i=0;i<12;i++){float a=float(i)*.5236;for(int j=1;j<=2;j++){acc+=S(uv+vec2(cos(a)/R,sin(a))*float(j)*A*.01).rgb;}}acc/=24.;return vec4(mix(o.rgb,acc,.5*I+.25*I*I),o.a);}`],

    /* ---- Film and camera ---- */
    ['filmgrain', 'Film Grain', 'Film', ['Amount', 0, 3, 1], ['Size', 0.5, 4, 1.5], `vec4 fx(vec2 uv){vec4 o=S(uv);float n=H(floor(uv*vec2(R,1.)*(1000./B))+floor(T*24.));return vec4(o.rgb+(n-.5)*.28*A*I*(1.-.5*L(o.rgb)),o.a);}`],
    ['oldfilm', 'Old Film', 'Film', ['Scratches', 0, 2, 1], ['Flicker', 0, 2, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 c=mix(o.rgb,vec3(L(o.rgb))*vec3(1.1,.95,.75),.85*I);c*=1.-.25*I*B*H(vec2(floor(T*14.),0.));c*=1.-smoothstep(.45,.95,length((uv-.5)*vec2(R,1.)))*.6*I;float xs=H(vec2(floor(T*10.),3.));c+=smoothstep(.0015,0.,abs(uv.x-xs))*step(.5,H(vec2(floor(T*10.),4.)))*A*.5*I;c+=step(.9985,H(floor(uv*vec2(R,1.)*180.)+floor(T*12.)))*.6*I;return vec4(c,o.a);}`],
    ['crt', 'CRT TV', 'Film', ['Curve', 0, 3, 1], ['Scan lines', 0, 2, 1], `vec4 fx(vec2 uv){vec2 p=uv*2.-1.;p*=vec2(1.+p.y*p.y*.06*A*I,1.+p.x*p.x*.08*A*I);vec2 q=p*.5+.5;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return vec4(0.,0.,0.,1.);vec4 c=S(q);c.rgb*=1.-B*.3*I*(.5+.5*sin(q.y*1130.));c.rgb*=1.-.25*I*dot(p,p)*.5;return c;}`],
    ['handheld', 'Handheld', 'Film', ['Amount', 0, 3, 1], ['Speed', 0.2, 3, 1], `vec4 fx(vec2 uv){vec2 s=vec2(N(vec2(T*B*3.,1.))-.5,N(vec2(T*B*3.,7.))-.5)*.03*A*I;float a=(N(vec2(T*B*2.,3.))-.5)*.03*A*I;vec2 p=(uv-.5)*vec2(R,1.);p=rot(a)*p/(1.+.05*A*I);return S(p/vec2(R,1.)+.5+s);}`],
    ['relight', 'Relight', 'Film', ['Left to right', 0, 1, 0.25], ['Top to bottom', 0, 1, 0.25], `vec4 fx(vec2 uv){vec4 o=S(uv);float d=length((uv-vec2(A,1.-B))*vec2(R,1.));float g=1.-smoothstep(0.,1.1,d);vec3 c=o.rgb*(1.-.45*I*(1.-g))+vec3(1.,.93,.82)*g*g*.35*I*(.3+o.rgb);return vec4(clamp(c,0.,1.),o.a);}`],
    ['tvlines', 'Scan Bars', 'Retro', ['Amount',0,1,0.5], ['Speed',0,3,1], `vec4 fx(vec2 uv){vec4 o=S(uv);float s=step(.5,fract(uv.y*18.-T*B));return vec4(o.rgb*(1.-.6*I*A*s),o.a);}`],
    ['duotone', 'Duotone', 'Colour', ['Hue A',0,1,0.6], ['Hue B',0,1,0.1], `vec4 fx(vec2 uv){vec4 o=S(uv);float l=dot(o.rgb,vec3(.3,.59,.11));vec3 a=.5+.5*cos(6.283*(A+vec3(0.,.33,.67)));vec3 b=.5+.5*cos(6.283*(B+vec3(0.,.33,.67)));return vec4(mix(o.rgb,mix(a*.3,b*1.2,l),min(I,1.)),o.a);}`],
    ['mirrorx', 'Mirror', 'Split', ['Centre',0,1,0.5], null, `vec4 fx(vec2 uv){vec2 p=uv;if(p.x>A)p.x=2.*A-p.x;return mix(S(uv),S(p),min(I,1.));}`],
    ['quad', 'Four Up', 'Split', null, null, `vec4 fx(vec2 uv){return mix(S(uv),S(fract(uv*2.)),min(I,1.));}`],
    ['pixelate', 'Pixelate', 'Stylise', ['Block size',0,1,0.4], null, `vec4 fx(vec2 uv){float n=mix(220.,30.,clamp(A*I,0.,1.));vec2 g=vec2(n*R,n);return S((floor(uv*g)+.5)/g);}`],
    ['posterise', 'Posterise', 'Stylise', ['Levels',2,10,4], null, `vec4 fx(vec2 uv){vec4 o=S(uv);return vec4(mix(o.rgb,floor(o.rgb*A+.5)/A,min(I,1.)),o.a);}`],
    ['invertfx', 'Negative', 'Colour', null, null, `vec4 fx(vec2 uv){vec4 o=S(uv);return vec4(mix(o.rgb,1.-o.rgb,min(I,1.)),o.a);}`],
    ['zoompulse', 'Zoom Pulse', 'Motion', ['Depth',0,1,0.4], ['Beats per second',0.5,4,2], `vec4 fx(vec2 uv){float z=1.+.15*A*I*pow(1.-fract(T*B),3.);return S((uv-.5)/z+.5);}`],
    ['wavewarp', 'Wave Warp', 'Motion', ['Height',0,1,0.3], ['Speed',0,6,2], `vec4 fx(vec2 uv){vec2 p=uv;p.x+=sin(p.y*18.+T*B)*.04*A*I;return S(p);}`],
    ['edgeglow', 'Neon Edges', 'Stylise', ['Strength',0,3,1.5], null, `vec4 fx(vec2 uv){vec2 e=vec2(.004,.004*R);vec4 o=S(uv);float g=length(S(uv+vec2(e.x,0.)).rgb-S(uv-vec2(e.x,0.)).rgb)+length(S(uv+vec2(0.,e.y)).rgb-S(uv-vec2(0.,e.y)).rgb);return vec4(mix(o.rgb,o.rgb*.15+g*A*vec3(.2,.9,1.),min(I,1.)),o.a);}`],
    ['flicker', 'Light Flicker', 'Film', ['Depth', 0, 2, 1], ['Rate', 0.5, 4, 1.5], `vec4 fx(vec2 uv){vec4 o=S(uv);float f=1.-I*A*.45*step(.5,H(vec2(floor(T*B*12.),2.)));return vec4(o.rgb*f,o.a);}`],
    ['vignette', 'Vignette Pulse', 'Film', ['Strength', 0, 1.5, 1], ['Pulse', 0, 3, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);float d=length((uv-.5)*vec2(R,1.))*1.4;float k=smoothstep(.35,1.1,d*(1.+B*.12*sin(T*4.)))*I*A;return vec4(o.rgb*(1.-k),o.a);}`],

    /* ---- Motion ---- */
    ['spin', 'Spin', 'Motion', ['Speed', -3, 3, 1], null, `vec4 fx(vec2 uv){vec2 p=(uv-.5)*vec2(R,1.);p=rot(T*A*.8*I)*p/1.45;return S(p/vec2(R,1.)+.5);}`],
    ['rock', 'Rock and Roll', 'Motion', ['Angle', 0, 3, 1], ['Speed', 0.3, 3, 1], `vec4 fx(vec2 uv){vec2 p=(uv-.5)*vec2(R,1.);p=rot(sin(T*B*3.)*.15*I*A)*p/1.25;return S(p/vec2(R,1.)+.5);}`],
    ['scroll', 'Slide Loop', 'Motion', ['Speed X', -3, 3, 1], ['Speed Y', -3, 3, 0], `vec4 fx(vec2 uv){return S(fract(uv+vec2(T*A*.2,T*B*.2)*I));}`],
    ['echo', 'Ghost Echo', 'Motion', ['Copies', 0.3, 2, 1], null, `vec4 fx(vec2 uv){vec4 o=S(uv);vec4 c=o;for(int i=1;i<5;i++){float k=float(i);c=max(c,S((uv-.5)*(1.+k*.07*A)+.5)*(1.-k*.2));}return mix(o,c,I);}`],
    ['drift', 'Drift Zoom', 'Motion', ['Amount', 0, 3, 1], ['Speed', 0.2, 3, 1], `vec4 fx(vec2 uv){float z=1.+.08*A*I*(.5+.5*sin(T*B));vec2 s=vec2(sin(T*B*.7),cos(T*B*.5))*.015*A*I;return S((uv-.5)/z+.5+s);}`],
    ['gauss', 'Gaussian Blur', 'Blur', ['Amount', 0.2, 3, 1], null, `vec4 fx(vec2 uv){vec2 px=A*2.5/res;vec4 s=vec4(0.);float w=0.;for(int i=-4;i<=4;i++)for(int j=-4;j<=4;j++){float k=exp(-float(i*i+j*j)/10.);s+=S(uv+vec2(float(i),float(j))*px)*k;w+=k;}return mix(S(uv),s/w,I);}`],
    ['sweep', 'Light Sweep', 'Light', ['Width', 0.3, 3, 1], ['Brightness', 0, 2, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);float p=fract(T*.4)*2.6-.8;float d=(uv.x+uv.y*.5)-p;float band=exp(-d*d*60./(A*A));return vec4(o.rgb+vec3(1.,.95,.85)*band*.6*B*I,o.a);}`],
    ['anamflare', 'Anamorphic Flare', 'Light', ['Length', 0.3, 3, 1], ['Brightness', 0, 3, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec3 f=vec3(0.);for(int i=-12;i<=12;i++){float k=float(i)/12.;vec3 s=S(uv+vec2(k*.25*A,0.)).rgb;float b=max(0.,L(s)-.6)/.4;f+=s*b*exp(-k*k*3.);}f/=8.;return vec4(1.-(1.-o.rgb)*(1.-f*vec3(.5,.7,1.)*B*I),o.a);}`],
    ['dust', 'Film Dust', 'Film', ['Specks', 0, 3, 1], ['Brightness', 0, 2, 1], `vec4 fx(vec2 uv){vec4 o=S(uv);vec2 q=uv*vec2(R,1.)*90.;float t=floor(T*12.);float sp=step(1.-.03*A,H(floor(q)+t*7.3))*smoothstep(.5,0.,length(fract(q)-.5));float hair=smoothstep(.004,0.,abs(uv.x-H(vec2(t,9.))))*step(.7,H(vec2(t,5.)))*smoothstep(.3,0.,abs(uv.y-H(vec2(t,6.))));return vec4(o.rgb+((sp*.9+hair*.5)*B+(H(uv*res+t)-.5)*.05)*I,o.a);}`],
    ['super8', 'Super 8', 'Film', ['Weave', 0, 3, 1], ['Flicker', 0, 2, 1], `vec4 fx(vec2 uv){vec2 w=vec2(H(vec2(floor(T*18.),1.))-.5,H(vec2(floor(T*18.),2.))-.5)*.006*A;vec4 o=S(uv+w*I);vec3 c=o.rgb;c=mix(c,vec3(L(c)),.2);c*=vec3(1.08,.98,.82);c=c*(.8+.2*c)+.04;c*=1.-.18*B*H(vec2(floor(T*18.),0.));c*=1.-smoothstep(.35,1.,length((uv-.5)*vec2(R,1.)))*.7;c+=(H(uv*res+T)-.5)*.12;return vec4(mix(S(uv).rgb,c,I),o.a);}`]
  ];

  const byId = new Map(E.map((e) => [e[0], e])), programs = new Map(), failed = new Set();
  let gl = null, cv = null, tex = null;
  function init() {
    if (gl) return !gl.isContextLost();
    cv = document.createElement('canvas'); gl = cv.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; programs.clear(); });
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    return true;
  }
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  /* The wrapper premultiplies, because the page canvas holds premultiplied pixels. */
  const MAIN = '\nvoid main(){vec4 c=fx(v);c=clamp(c,0.,1.);gl_FragColor=vec4(c.rgb*c.a,c.a);}';
  function compile(id) {
    if (programs.has(id)) return programs.get(id);
    const e = byId.get(id); if (!e) return null;
    const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision > 0;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision ' + (hp ? 'highp' : 'mediump') + ' float;' + PRE + e[5] + MAIN));
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    const ok = gl.getProgramParameter(p, gl.LINK_STATUS);
    if (!ok) { failed.add(id); root.console && console.warn('Effect "' + id + '" did not compile'); }
    programs.set(id, ok ? p : null); return ok ? p : null;
  }
  /* Run effect `id` over canvas `src` and draw the result onto the 2D context x. False: caller keeps the picture as it was. */
  function draw(x, src, id, o, w, h) {
    if (!byId.has(id) || !init()) return false;
    const p = compile(id); if (!p) return false;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.useProgram(p); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const u = (n) => gl.getUniformLocation(p, n);
    gl.uniform1i(u('tex'), 0); gl.uniform1f(u('I'), o.i); gl.uniform1f(u('T'), o.t); gl.uniform1f(u('A'), o.a || 0); gl.uniform1f(u('B'), o.b || 0); gl.uniform1f(u('R'), w / h); gl.uniform2f(u('res'), w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    x.drawImage(cv, 0, 0); return true;
  }

  /* ---- register with the editor ---- */
  const FXID = (id) => 'gx.' + id;
  E.forEach((e) => {
    const id = FXID(e[0]);
    M.FX.push({ id, n: e[1], cat: e[2] });
    const ps = []; [[e[3], 'a'], [e[4], 'b']].forEach(([q, k]) => { if (q) ps.push({ id: k, n: q[0], kind: 'num', min: q[1], max: q[2], step: Math.max(0.01, +((q[2] - q[1]) / 100).toPrecision(1)), def: q[3], unit: '' }); });
    M.FX_PARAMS[id] = ps;
  });
  M.FX.forEach((f) => { f.cat = f.cat || 'Classic'; });
  /* F470: add a checked community effect (see s70-logic.checkPack). False when it does not compile. */
  function add(e) {
    const id = FXID(e[0]); byId.set(e[0], e); programs.delete(e[0]);
    if (init() && !compile(e[0])) { byId.delete(e[0]); programs.delete(e[0]); failed.delete(e[0]); return false; }
    if (!M.FX.some((f) => f.id === id)) M.FX.push({ id, n: e[1], cat: e[2] });
    M.FX_PARAMS[id] = []; return true;
  }
  const defs = {}; E.forEach((e) => { defs[FXID(e[0])] = e; });
  root.EdGLFx = { add, draw: (x, src, id, o, w, h) => draw(x, src, String(id).slice(3), o, w, h), has: (id) => typeof id === 'string' && id.startsWith('gx.') && byId.has(id.slice(3)), ids: () => E.map((e) => FXID(e[0])), cats: () => Array.from(new Set(E.map((e) => e[2]))), compile: (id) => { if (!init()) return null; return compile(String(id).slice(3)); }, failed: () => Array.from(failed), count: E.length };
})(typeof window !== 'undefined' ? window : globalThis);
