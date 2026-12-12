// @ts-check
/* WebGL2 compositor (Step 0.5). Draws the layer list from describeFrame(); decides nothing itself.
 * Each layer is one full-screen pass that reads the previous result and writes the next (ping-pong, 16-bit float when the
 * device allows), so blend modes and effect chains need no special cases. Effects come from plugin manifests + GLSL snippets:
 * the shader for a layer is generated from its effect chain, so adding an effect needs no compositor code. */
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

function layerFS(chain) {
  const decl = chain.map((e, k) => e.manifest.params.map((p) => `uniform float u_${k}_${p.id};`).join('\n')).join('\n');
  const fns = chain.map((e, k) => e.glsl.replace(/\bFX\b/g, 'fx_' + k).replace(/\bSRC\(/g, 'srcAt(').replace(/\bASPECT\b/g, '(u_rect.x / u_rect.y)').replace(/\bP_([A-Za-z0-9]+)\b/g, (_, n) => `u_${k}_${n}`)).join('\n');
  const calls = chain.map((_, k) => `c = fx_${k}(c, uv);`).join('\n    ');
  return `#version 300 es
precision highp float;
uniform sampler2D u_dst, u_src; uniform vec2 u_canvas, u_center, u_rect, u_scale; uniform float u_cos, u_sin, u_opacity, u_radius, u_bw; uniform int u_blend, u_shape; uniform vec4 u_crop; uniform vec3 u_bcol;
vec4 srcAt(vec2 uv) { return texture(u_src, u_crop.xy + uv * (1.0 - u_crop.xy - u_crop.zw)); }
${decl}
${fns}
out vec4 o;
void main(){
  vec2 frag = vec2(gl_FragCoord.x, u_canvas.y - gl_FragCoord.y);
  vec4 d = texelFetch(u_dst, ivec2(gl_FragCoord.xy), 0);
  vec2 dd = frag - u_center;
  vec2 l = vec2(u_cos * dd.x + u_sin * dd.y, -u_sin * dd.x + u_cos * dd.y) / u_scale;
  vec2 uv = l / u_rect + 0.5;
  float cover = 1.0, bmix = 0.0;
  if (u_shape == 1) {
    float msc = (abs(u_scale.x) + abs(u_scale.y)) * 0.5; vec2 h = u_rect * 0.5; float rad = u_radius * min(h.x, h.y); vec2 q = abs(l) - (h - rad);
    float sd = (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad) * msc;
    cover = clamp(0.5 - sd, 0.0, 1.0); if (cover <= 0.0) { o = d; return; }
    float inner = clamp(0.5 - (sd + u_bw), 0.0, 1.0); bmix = u_bw > 0.0 ? (cover - inner) / max(cover, 1e-4) : 0.0;
    uv = clamp(uv, 0.0, 1.0);
  } else if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { o = d; return; }
  vec4 c = srcAt(uv);
    ${calls}
  c.rgb = mix(c.rgb, u_bcol, bmix);
  float a = c.a * u_opacity * cover;
  vec3 b = c.rgb;
  if (u_blend == 1) b = d.rgb * c.rgb; else if (u_blend == 2) b = 1.0 - (1.0 - d.rgb) * (1.0 - c.rgb);
  o = vec4(mix(d.rgb, b, a), 1.0);
}`;
}
const BLEND_ID = { 'source-over': 0, multiply: 1, screen: 2 };

export function createGL2Compositor(canvas, plugins = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const floatOK = !!gl.getExtension('EXT_color_buffer_float');
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const progs = new Map(), tex = new Map();
  const mkTex = (w, h, internal, fmt, type, data, filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const targets = [0, 1].map(() => { const t = mkTex(canvas.width, canvas.height, floatOK ? gl.RGBA16F : gl.RGBA8, gl.RGBA, floatOK ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null, gl.NEAREST), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; });
  function program(chain) {
    const key = chain.map((e) => e.manifest.id + '@' + e.manifest.version).join('|'); if (progs.has(key)) return progs.get(key);
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, layerFS(chain))); gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const entry = { pr, loc: (n) => gl.getUniformLocation(pr, n) }; progs.set(key, entry); return entry;
  }
  function sourceTexture(id, s) {
    if (tex.has(id)) return tex.get(id);
    const t = s.kind === 'solid' ? mkTex(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(s.color.map((v) => Math.round(v * 255))), gl.LINEAR)
      : mkTex(s.w, s.h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, s.data, gl.LINEAR);
    tex.set(id, t); return t;
  }
  /** desc = describeFrame(); sources = { assetId: {kind,w,h,...} }; effect params must already be resolved (resolveParams). */
  function render(desc, sources) {
    const W = canvas.width, H = canvas.height, bg = (desc.background && desc.background.rgb) || [0, 0, 0];
    gl.disable(gl.BLEND); gl.viewport(0, 0, W, H);
    let cur = 0; gl.bindFramebuffer(gl.FRAMEBUFFER, targets[cur].f); gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const L of desc.layers) {
      const s = sources[L.source.assetId], chain = (L.effects || []).map((e) => plugins[e.pluginId] && { ...plugins[e.pluginId], params: e.params }).filter(Boolean), P = program(chain);
      const cr = L.crop || { l: 0, t: 0, r: 0, b: 0 }, st = L.style || { radius: 0, borderWidth: 0, borderColor: [1, 1, 1] }, sw = s.w * (1 - cr.l - cr.r), sh = s.h * (1 - cr.t - cr.b), k = (L.fit === 'cover' ? Math.max : Math.min)(W / sw, H / sh), th = (L.transform.rotation * Math.PI) / 180, nxt = 1 - cur; gl.useProgram(P.pr);
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[nxt].f);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, targets[cur].t); gl.uniform1i(P.loc('u_dst'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sourceTexture(L.source.assetId, s)); gl.uniform1i(P.loc('u_src'), 1);
      gl.uniform2f(P.loc('u_canvas'), W, H); gl.uniform2f(P.loc('u_center'), W / 2 + L.transform.x * W, H / 2 + L.transform.y * H); gl.uniform2f(P.loc('u_rect'), sw * k, sh * k); gl.uniform4f(P.loc('u_crop'), cr.l, cr.t, cr.r, cr.b); gl.uniform1i(P.loc('u_shape'), st.radius > 0 || st.borderWidth > 0 ? 1 : 0); gl.uniform1f(P.loc('u_radius'), st.radius); gl.uniform1f(P.loc('u_bw'), st.borderWidth); gl.uniform3f(P.loc('u_bcol'), st.borderColor[0], st.borderColor[1], st.borderColor[2]);
      gl.uniform2f(P.loc('u_scale'), L.transform.scaleX, L.transform.scaleY); gl.uniform1f(P.loc('u_cos'), Math.cos(th)); gl.uniform1f(P.loc('u_sin'), Math.sin(th));
      gl.uniform1f(P.loc('u_opacity'), L.opacity); gl.uniform1i(P.loc('u_blend'), BLEND_ID[L.blend] || 0);
      chain.forEach((e, i) => { for (const p of e.manifest.params) gl.uniform1f(P.loc(`u_${i}_${p.id}`), Number(e.params[p.id])); });
      gl.drawArrays(gl.TRIANGLES, 0, 3); cur = nxt;
    }
    // final blit to the canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, targets[cur].f);
    const out = new Uint8ClampedArray(W * H * 4);
    if (floatOK) { const f = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, f); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (let c = 0; c < 4; c++) out[(j * W + i) * 4 + c] = f[((H - 1 - j) * W + i) * 4 + c] * 255 + 0.5; }
    else { const u = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, u); for (let j = 0; j < H; j++) out.set(u.subarray((H - 1 - j) * W * 4, (H - j) * W * 4), j * W * 4); }
    return out;
  }
  return { render, floatPipeline: floatOK, dispose() { tex.forEach((t) => gl.deleteTexture(t)); tex.clear(); } };
}
