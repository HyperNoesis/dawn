/* Longpipe vendored by Genesis. MIT, (c) 2026 Sam Bhattacharyya. See vendor/longpipe/LICENSE and VENDOR.md. */
var qa=Object.defineProperty;var $a=(u,t,a)=>t in u?qa(u,t,{enumerable:!0,configurable:!0,writable:!0,value:a}):u[t]=a;var o=(u,t,a)=>$a(u,typeof t!="symbol"?t+"":t,a);var Z=new Float32Array(1),ie=new Uint32Array(Z.buffer);function Ka(u){Z[0]=u;let t=ie[0],a=t>>>16&32768,e=t&2147483647,i=(e>>>23)-127+15;if((t&2139095040)===2139095040)return(t&8388607)!==0?a|32256:a|31744;if(i>=31)return a|31744;if(i<=0){if(i<-10)return a;let c=e&8388607|8388608,l=14-i,f=c>>>l,g=c>>>l-1&1,v=(c&(1<<l-1)-1)!==0?1:0;return g&&(v||f&1)&&(f+=1),a|f}let r=e>>>13&1023,s=e>>>12&1,n=(e&4095)!==0?1:0,p=i<<10|r;return s&&(n||r&1)&&(p+=1,(p>>>10&31)===31)?a|31744:a|p}function rr(u){let t=(u&32768)<<16,a=(u&31744)>>>10,e=u&1023;if(a===0){if(e===0)return ie[0]=t,Z[0];let i=e,r=1;for(;(i&1024)===0;)i<<=1,r-=1;return i&=1023,ie[0]=t|r+127-15<<23|i<<13,Z[0]}return a===31?(ie[0]=t|2139095040|e<<13,Z[0]):(ie[0]=t|a+127-15<<23|e<<13,Z[0])}function pe(u){let t=new Uint16Array(u.length);for(let a=0;a<u.length;a++)t[a]=Ka(u[a]);return t}function ee(u){let t=new Float32Array(u.length);for(let a=0;a<u.length;a++)t[a]=rr(u[a]);return t}var h=class{constructor(t){o(this,"backend",t);o(this,"shader","");o(this,"pipeline");o(this,"bindGroup");o(this,"uniformDefs",[]);o(this,"uniformBuffers",{})}createUniform(t,a){this.uniformDefs.push({name:t,type:a})}setUniform(t,a){let e=this.backend.device.createBuffer({size:a.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST,mappedAtCreation:!0});a instanceof Uint32Array?new Uint32Array(e.getMappedRange()).set(a):new Float32Array(e.getMappedRange()).set(a),e.unmap(),this.uniformBuffers[t]=e}defaultBindGroup(){let t=[],a=0;for(let e of this.inputs)t.push({binding:a++,resource:{buffer:e.buffer}});for(let e of this.weights)t.push({binding:a++,resource:{buffer:e.buffer}});for(let e of this.uniformDefs)t.push({binding:a++,resource:{buffer:this.uniformBuffers[e.name]}});return t.push({binding:a,resource:{buffer:this.output.buffer}}),this.backend.device.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:t})}defaultSetup(){let t=this.backend.device.createShaderModule({code:this.shader});this.pipeline=this.backend.device.createComputePipeline({layout:"auto",compute:{module:t,entryPoint:"main"}}),this.bindGroup=this.defaultBindGroup()}run(){let t=this.backend.computePass();if(t){this.encode(t);return}let a=this.backend.device.createCommandEncoder(),e=a.beginComputePass();this.encode(e),e.end(),this.backend.device.queue.submit([a.finish()])}encode(t){t.setPipeline(this.pipeline),t.setBindGroup(0,this.bindGroup),t.dispatchWorkgroups(...this.dispatch)}};var gr=`// Conv2d, output-channel-blocked (K=2) \u2014 drop-in replacement for conv2d.wgsl.
//
// Identical math, layout, and output to conv2d.wgsl, but each thread computes 2
// output channel-groups (8 channels) for one pixel, loading each input vec4 ONCE
// and reusing it across both groups' mat4x4 weight blocks in registers. Half the
// register pressure of the K=4 variant (2 accumulators vs 4). Output is bit-
// identical to conv2d.wgsl (\u22641 ULP from FMA contraction). Dispatch
// ceil(out_groups / 2) in z (see conv2d.ts).
//
// Tensor layout: NHWC, channels in vec4 groups (same as conv2d.wgsl).
// Weight layout: [K*K][out_groups][in_groups] array of mat4x4 (same as conv2d.wgsl).

struct Params {
    in_h        : u32,
    in_w        : u32,
    out_h       : u32,
    out_w       : u32,
    in_groups   : u32,   // in_channels / 4
    out_groups  : u32,   // out_channels / 4
    kernel_h    : u32,
    kernel_w    : u32,
    stride      : u32,
    pad_top     : u32,
    pad_left    : u32,
    activation  : u32,   // 0 = none, 1 = relu6, 2 = relu, 3 = leaky, 4 = hswish, 5 = sigmoid
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<mat4x4<f32>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f32>>;
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f32>>;

const KB = 2u;

fn act(v: vec4<f32>, a: u32) -> vec4<f32> {
    if (a == 1u) { return clamp(v, vec4<f32>(0.0), vec4<f32>(6.0)); }
    if (a == 2u) { return max(v, vec4<f32>(0.0)); }
    if (a == 3u) { return max(v, 0.1 * v); }   // leaky relu (slope 0.1)
    if (a == 4u) { return v * clamp(v + 3.0, vec4<f32>(0.0), vec4<f32>(6.0)) / 6.0; }   // hard-swish
    if (a == 5u) { return 1.0 / (1.0 + exp(-v)); }                                       // sigmoid
    return v;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x  = gid.x;       // output column
    let y  = gid.y;       // output row
    let o0 = gid.z * KB;  // first output channel group

    if (x >= params.out_w || y >= params.out_h || o0 >= params.out_groups) {
        return;
    }

    let I = params.in_groups;
    let O = params.out_groups;
    // Tail handling when out_groups is odd: clamp the spare lane to o0 (valid
    // index, no OOB) and just don't write it.
    let has1 = (o0 + 1u) < O;
    let o1 = select(o0, o0 + 1u, has1);

    var acc0 = bias_buf[o0];
    var acc1 = bias_buf[o1];

    for (var ky = 0u; ky < params.kernel_h; ky++) {
        for (var kx = 0u; kx < params.kernel_w; kx++) {
            let in_y_s = i32(y * params.stride + ky) - i32(params.pad_top);
            let in_x_s = i32(x * params.stride + kx) - i32(params.pad_left);

            if (in_y_s < 0 || in_x_s < 0 ||
                u32(in_y_s) >= params.in_h || u32(in_x_s) >= params.in_w) {
                continue;
            }

            let z   = ky * params.kernel_w + kx;
            let inB = u32(in_y_s) * params.in_w * I + u32(in_x_s) * I;
            let wb0 = z * O * I + o0 * I;
            let wb1 = z * O * I + o1 * I;
            for (var i = 0u; i < I; i++) {
                let iv = input_buf[inB + i];   // loaded ONCE, reused across 2 groups
                acc0 += weight_buf[wb0 + i] * iv;
                acc1 += weight_buf[wb1 + i] * iv;
            }
        }
    }

    let baseO = y * params.out_w * O + x * O;
    output_buf[baseO + o0] = act(acc0, params.activation);
    if (has1) { output_buf[baseO + o1] = act(acc1, params.activation); }
}
`;var _r=`enable f16;

// Conv2d, output-channel-blocked (K=2) \u2014 full f16. Drop-in replacement for
// conv2d_f16.wgsl. Each thread computes 2 output channel-groups for one pixel,
// loading each input vec4 ONCE and reusing it across both weight blocks. Half the
// register pressure of the K=4 variant (2 accumulators vs 4). Output is bit-
// identical to conv2d_f16.wgsl. Dispatch ceil(out_groups / 2) in z.

struct Params {
    in_h        : u32,
    in_w        : u32,
    out_h       : u32,
    out_w       : u32,
    in_groups   : u32,
    out_groups  : u32,
    kernel_h    : u32,
    kernel_w    : u32,
    stride      : u32,
    pad_top     : u32,
    pad_left    : u32,
    activation  : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<mat4x4<f16>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f16>>;

const KB = 2u;

fn act(v: vec4<f16>, a: u32) -> vec4<f16> {
    if (a == 1u) { return clamp(v, vec4<f16>(0.0h), vec4<f16>(6.0h)); }
    if (a == 2u) { return max(v, vec4<f16>(0.0h)); }
    if (a == 3u) { return max(v, 0.1h * v); }   // leaky relu (slope 0.1)
    if (a == 4u) { return v * clamp(v + 3.0h, vec4<f16>(0.0h), vec4<f16>(6.0h)) / 6.0h; }   // hard-swish
    if (a == 5u) { return vec4<f16>(1.0 / (1.0 + exp(-vec4<f32>(v)))); }                     // sigmoid (f32 exp)
    return v;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x  = gid.x;
    let y  = gid.y;
    let o0 = gid.z * KB;

    if (x >= params.out_w || y >= params.out_h || o0 >= params.out_groups) {
        return;
    }

    let I = params.in_groups;
    let O = params.out_groups;
    let has1 = (o0 + 1u) < O;
    let o1 = select(o0, o0 + 1u, has1);

    var acc0 = bias_buf[o0];
    var acc1 = bias_buf[o1];

    for (var ky = 0u; ky < params.kernel_h; ky++) {
        for (var kx = 0u; kx < params.kernel_w; kx++) {
            let in_y_s = i32(y * params.stride + ky) - i32(params.pad_top);
            let in_x_s = i32(x * params.stride + kx) - i32(params.pad_left);

            if (in_y_s < 0 || in_x_s < 0 ||
                u32(in_y_s) >= params.in_h || u32(in_x_s) >= params.in_w) {
                continue;
            }

            let z   = ky * params.kernel_w + kx;
            let inB = u32(in_y_s) * params.in_w * I + u32(in_x_s) * I;
            let wb0 = z * O * I + o0 * I;
            let wb1 = z * O * I + o1 * I;
            for (var i = 0u; i < I; i++) {
                let iv = input_buf[inB + i];   // loaded ONCE, reused across 2 groups
                acc0 += weight_buf[wb0 + i] * iv;
                acc1 += weight_buf[wb1 + i] * iv;
            }
        }
    }

    let baseO = y * params.out_w * O + x * O;
    output_buf[baseO + o0] = act(acc0, params.activation);
    if (has1) { output_buf[baseO + o1] = act(acc1, params.activation); }
}
`;function P(u,t,a,e){return typeof e=="number"?Math.floor((u+2*e-t)/a)+1:e==="same"?Math.ceil(u/a):Math.floor((u-t)/a)+1}function te(u,t,a,e){return(u-1)*a-2*e+t}function Ja(u,t,a,e){return Math.floor(Math.max((t-1)*e+a-u,0)/2)}function C(u,t,a,e,i){return typeof u=="number"?u:u==="same"?Ja(t,a,e,i):0}function O(u){switch(u){case"relu6":return 1;case"relu":return 2;case"leaky":return 3;case"hswish":return 4;case"sigmoid":return 5;default:return 0}}function m(u){return u instanceof Float32Array||u instanceof Uint16Array?u:new Float32Array(u)}function w(u){let t=Math.max(4,Math.ceil(u.length/4)*4),a=new Float32Array(t),e=u instanceof Uint16Array;for(let i=0;i<u.length;i++)a[i]=e?rr(u[i]):u[i];return a}var ce=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?_r:gr;let s=P(e.h,r.kernel,r.stride,r.padding),n=P(e.w,r.kernel,r.stride,r.padding),p=e.c/4,c=r.outChannels/4,l=C(r.padding,e.h,s,r.kernel,r.stride),f=C(r.padding,e.w,n,r.kernel,r.stride);this.output=a.tensor(s,n,r.outChannels),this.inputs=[e],this.weights=[a.upload(m(i.weights)),a.upload(m(i.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,s,n,p,c,r.kernel,r.kernel,r.stride,l,f,O(r.activation)])),this.defaultSetup(),this.dispatch=[Math.ceil(n/8),Math.ceil(s/8),Math.ceil(c/2)]}};var br=`// ConvTranspose2d \u2014 gather form, f32 variant. See conv_transpose2d_f16.wgsl for
// the math; this is the f32 storage build (mat4x4<f32>).

struct Params {
    in_h       : u32,
    in_w       : u32,
    out_h      : u32,
    out_w      : u32,
    in_groups  : u32,
    out_groups : u32,
    kernel_h   : u32,
    kernel_w   : u32,
    stride     : u32,
    pad_top    : u32,
    pad_left   : u32,
    activation : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<mat4x4<f32>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f32>>;
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f32>>;

fn act(v: vec4<f32>, a: u32) -> vec4<f32> {
    if (a == 1u) { return clamp(v, vec4<f32>(0.0), vec4<f32>(6.0)); }
    if (a == 2u) { return max(v, vec4<f32>(0.0)); }
    if (a == 3u) { return max(v, 0.1 * v); }
    if (a == 4u) { return v * clamp(v + 3.0, vec4<f32>(0.0), vec4<f32>(6.0)) / 6.0; }   // hard-swish
    if (a == 5u) { return 1.0 / (1.0 + exp(-v)); }                                       // sigmoid
    return v;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let o  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || o >= params.out_groups) {
        return;
    }

    let I = params.in_groups;
    let O = params.out_groups;
    let s = i32(params.stride);

    var result = bias_buf[o];

    for (var ky = 0u; ky < params.kernel_h; ky++) {
        for (var kx = 0u; kx < params.kernel_w; kx++) {
            let iy_num = i32(oy) + i32(params.pad_top)  - i32(ky);
            let ix_num = i32(ox) + i32(params.pad_left) - i32(kx);
            if (iy_num < 0 || ix_num < 0 || (iy_num % s) != 0 || (ix_num % s) != 0) {
                continue;
            }
            let iy = iy_num / s;
            let ix = ix_num / s;
            if (iy >= i32(params.in_h) || ix >= i32(params.in_w)) {
                continue;
            }

            let z = ky * params.kernel_w + kx;
            for (var i = 0u; i < I; i++) {
                let in_idx = u32(iy) * params.in_w * I + u32(ix) * I + i;
                let w_idx  = z * O * I + o * I + i;
                result += weight_buf[w_idx] * input_buf[in_idx];
            }
        }
    }

    output_buf[oy * params.out_w * O + ox * O + o] = act(result, params.activation);
}
`;var vr=`enable f16;

// ConvTranspose2d \u2014 gather form, full f16 variant.
// Each output (oy,ox) sums every input pixel + kernel tap that maps onto it:
//   iy = (oy + pad - ky) / stride   (must divide evenly and be in bounds)
// No explicit kernel flip \u2014 the (oy + pad - ky) indexing carries it.
// Weight layout is IDENTICAL to conv2d (mat4x4[z][o][i], M[in_sub][out_sub] =
// W(in, out, ky, kx)), so the op uploads the flat buffer unchanged.

struct Params {
    in_h       : u32,
    in_w       : u32,
    out_h      : u32,
    out_w      : u32,
    in_groups  : u32,
    out_groups : u32,
    kernel_h   : u32,
    kernel_w   : u32,
    stride     : u32,
    pad_top    : u32,
    pad_left   : u32,
    activation : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<mat4x4<f16>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f16>>;

fn act(v: vec4<f16>, a: u32) -> vec4<f16> {
    if (a == 1u) { return clamp(v, vec4<f16>(0.0h), vec4<f16>(6.0h)); }
    if (a == 2u) { return max(v, vec4<f16>(0.0h)); }
    if (a == 3u) { return max(v, 0.1h * v); }
    if (a == 4u) { return v * clamp(v + 3.0h, vec4<f16>(0.0h), vec4<f16>(6.0h)) / 6.0h; }   // hard-swish
    if (a == 5u) { return vec4<f16>(1.0 / (1.0 + exp(-vec4<f32>(v)))); }                  // sigmoid (f32 exp)
    return v;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let o  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || o >= params.out_groups) {
        return;
    }

    let I = params.in_groups;
    let O = params.out_groups;
    let s = i32(params.stride);

    var result = bias_buf[o];

    for (var ky = 0u; ky < params.kernel_h; ky++) {
        for (var kx = 0u; kx < params.kernel_w; kx++) {
            let iy_num = i32(oy) + i32(params.pad_top)  - i32(ky);
            let ix_num = i32(ox) + i32(params.pad_left) - i32(kx);
            if (iy_num < 0 || ix_num < 0 || (iy_num % s) != 0 || (ix_num % s) != 0) {
                continue;
            }
            let iy = iy_num / s;
            let ix = ix_num / s;
            if (iy >= i32(params.in_h) || ix >= i32(params.in_w)) {
                continue;
            }

            let z = ky * params.kernel_w + kx;
            for (var i = 0u; i < I; i++) {
                let in_idx = u32(iy) * params.in_w * I + u32(ix) * I + i;
                let w_idx  = z * O * I + o * I + i;
                result += weight_buf[w_idx] * input_buf[in_idx];
            }
        }
    }

    output_buf[oy * params.out_w * O + ox * O + o] = act(result, params.activation);
}
`;var le=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?vr:br;let s=te(e.h,r.kernel,r.stride,r.padding),n=te(e.w,r.kernel,r.stride,r.padding),p=e.c/4,c=r.outChannels/4;this.output=a.tensor(s,n,r.outChannels),this.inputs=[e],this.weights=[a.upload(m(i.weights)),a.upload(m(i.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,s,n,p,c,r.kernel,r.kernel,r.stride,r.padding,r.padding,O(r.activation)])),this.defaultSetup(),this.dispatch=[Math.ceil(n/8),Math.ceil(s/8),c]}};var xr=`// Depthwise Conv2d \u2014 groups = in_channels (each channel convolved independently).
//
// Weight layout: [K*K][channel_groups] array of vec4
//   weight index = (ky*kernel_w + kx) * channel_groups + c
//   Each vec4 holds the kernel weight for 4 consecutive channels at one spatial position.
//   Operation: element-wise multiply (each input channel multiplied by its own weight).
//
// Contrast with conv2d.wgsl which uses mat4x4 (dense cross-channel mixing).
// 4\xD7 smaller weight buffer than a diagonal mat4x4 representation (4 floats vs 16 per group).
//
// Padding model: only \`pad_top\` and \`pad_left\` are applied to the input offset.
// Asymmetric SAME padding is handled implicitly via the in_h/in_w bounds check.

struct Params {
    in_h           : u32,
    in_w           : u32,
    out_h          : u32,
    out_w          : u32,
    channel_groups : u32,   // channels / 4
    kernel_h       : u32,
    kernel_w       : u32,
    stride         : u32,
    pad_top        : u32,
    pad_left       : u32,
    activation     : u32,   // 0 none, 1 relu6, 2 relu, 3 leaky, 4 hswish, 5 sigmoid
    _pad0          : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f32>>;
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;  // output column
    let y = gid.y;  // output row
    let c = gid.z;  // channel group

    if (x >= params.out_w || y >= params.out_h || c >= params.channel_groups) {
        return;
    }

    let C = params.channel_groups;

    var result = bias_buf[c];

    for (var ky = 0u; ky < params.kernel_h; ky++) {
        for (var kx = 0u; kx < params.kernel_w; kx++) {
            let in_y_s = i32(y * params.stride + ky) - i32(params.pad_top);
            let in_x_s = i32(x * params.stride + kx) - i32(params.pad_left);

            if (in_y_s < 0 || in_x_s < 0 ||
                u32(in_y_s) >= params.in_h || u32(in_x_s) >= params.in_w) {
                continue;
            }

            let in_y = u32(in_y_s);
            let in_x = u32(in_x_s);
            let z    = ky * params.kernel_w + kx;

            let in_idx = in_y * params.in_w * C + in_x * C + c;
            let w_idx  = z * C + c;
            result += weight_buf[w_idx] * input_buf[in_idx];
        }
    }

    let a = params.activation;
    if (a == 1u)      { result = clamp(result, vec4<f32>(0.0), vec4<f32>(6.0)); }
    else if (a == 2u) { result = max(result, vec4<f32>(0.0)); }
    else if (a == 3u) { result = max(result, 0.1 * result); }
    else if (a == 4u) { result = result * clamp(result + 3.0, vec4<f32>(0.0), vec4<f32>(6.0)) / 6.0; }
    else if (a == 5u) { result = 1.0 / (1.0 + exp(-result)); }

    let out_idx = y * params.out_w * C + x * C + c;
    output_buf[out_idx] = result;
}
`;var yr=`enable f16;

// Depthwise conv2d \u2014 full f16 variant. All buffers f16.

struct Params {
    in_h           : u32,
    in_w           : u32,
    out_h          : u32,
    out_w          : u32,
    channel_groups : u32,
    kernel_h       : u32,
    kernel_w       : u32,
    stride         : u32,
    pad_top        : u32,
    pad_left       : u32,
    activation     : u32,   // 0 none, 1 relu6, 2 relu, 3 leaky, 4 hswish, 5 sigmoid
    _pad0          : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let c = gid.z;

    if (x >= params.out_w || y >= params.out_h || c >= params.channel_groups) {
        return;
    }

    let C = params.channel_groups;

    var result = bias_buf[c];

    for (var ky = 0u; ky < params.kernel_h; ky++) {
        for (var kx = 0u; kx < params.kernel_w; kx++) {
            let in_y_s = i32(y * params.stride + ky) - i32(params.pad_top);
            let in_x_s = i32(x * params.stride + kx) - i32(params.pad_left);

            if (in_y_s < 0 || in_x_s < 0 ||
                u32(in_y_s) >= params.in_h || u32(in_x_s) >= params.in_w) {
                continue;
            }

            let in_y = u32(in_y_s);
            let in_x = u32(in_x_s);
            let z    = ky * params.kernel_w + kx;

            let in_idx = in_y * params.in_w * C + in_x * C + c;
            let w_idx  = z * C + c;
            result += weight_buf[w_idx] * input_buf[in_idx];
        }
    }

    let a = params.activation;
    if (a == 1u)      { result = clamp(result, vec4<f16>(0.0h), vec4<f16>(6.0h)); }
    else if (a == 2u) { result = max(result, vec4<f16>(0.0h)); }
    else if (a == 3u) { result = max(result, 0.1h * result); }
    else if (a == 4u) { result = result * clamp(result + 3.0h, vec4<f16>(0.0h), vec4<f16>(6.0h)) / 6.0h; }
    else if (a == 5u) { result = vec4<f16>(1.0 / (1.0 + exp(-vec4<f32>(result)))); }

    output_buf[y * params.out_w * C + x * C + c] = result;
}
`;var fe=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?yr:xr;let s=P(e.h,r.kernel,r.stride,r.padding),n=P(e.w,r.kernel,r.stride,r.padding),p=e.c/4,c=C(r.padding,e.h,s,r.kernel,r.stride),l=C(r.padding,e.w,n,r.kernel,r.stride);this.output=a.tensor(s,n,e.c),this.inputs=[e],this.weights=[a.upload(m(i.weights)),a.upload(m(i.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,s,n,p,r.kernel,r.kernel,r.stride,c,l,O(r.activation),0])),this.defaultSetup(),this.dispatch=[Math.ceil(n/8),Math.ceil(s/8),p]}};var wr=`// Element-wise add of two tensors \u2014 used for residual connections in MBConv blocks.
// Operates on the flat float buffer directly; layout is irrelevant for a pure element-wise op.

struct Params {
    size  : u32,   // total number of f32 elements
    _pad0 : u32,
    _pad1 : u32,
    _pad2 : u32,
}

@group(0) @binding(0) var<storage, read>       input_a : array<f32>;
@group(0) @binding(1) var<storage, read>       input_b : array<f32>;
@group(0) @binding(2) var<uniform>             params  : Params;
@group(0) @binding(3) var<storage, read_write> output  : array<f32>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let idx = gid.x;
    if (idx >= params.size) { return; }
    output[idx] = input_a[idx] + input_b[idx];
}
`;var Tr=`enable f16;

// Element-wise add \u2014 full f16 variant.
// array<f16> is binary-compatible with array<vec4<f16>> written by the f16 conv shaders.

struct Params {
    size  : u32,
    _pad0 : u32,
    _pad1 : u32,
    _pad2 : u32,
}

@group(0) @binding(0) var<storage, read>       input_a : array<f16>;
@group(0) @binding(1) var<storage, read>       input_b : array<f16>;
@group(0) @binding(2) var<uniform>             params  : Params;
@group(0) @binding(3) var<storage, read_write> output  : array<f16>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let idx = gid.x;
    if (idx >= params.size) { return; }
    output[idx] = input_a[idx] + input_b[idx];
}
`;var me=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Tr:wr;let r=e.h*e.w*e.c;this.output=a.tensor(e.h,e.w,e.c),this.inputs=[e,i],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([r,0,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(r/256),1,1]}};var kr=`// Element-wise sigmoid: output = 1 / (1 + exp(-x)).
// Operates on packed vec4 buffers (NHWC layout). exp() and arithmetic are element-wise on vec4.

struct Params {
    n_groups : u32,   // total vec4 elements (H * W * channel_groups)
    _pad0    : u32,
    _pad1    : u32,
    _pad2    : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let idx = gid.x;
    if (idx >= params.n_groups) { return; }
    output_buf[idx] = 1.0 / (1.0 + exp(-input_buf[idx]));
}
`;var Pr=`enable f16;

// Sigmoid \u2014 full f16 variant.

struct Params {
    n_groups : u32,
    _pad0    : u32,
    _pad1    : u32,
    _pad2    : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let idx = gid.x;
    if (idx >= params.n_groups) { return; }
    let x = vec4<f32>(input_buf[idx]);
    output_buf[idx] = vec4<f16>(1.0 / (1.0 + exp(-x)));
}
`;var de=class extends h{constructor(a,e){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Pr:kr;let i=e.h*e.w*(e.c/4);this.output=a.tensor(e.h,e.w,e.c),this.inputs=[e],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([i,0,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(i/256),1,1]}};var Cr=`// Element-wise tanh \u2014 used by ConvGRU candidate activation.
// Operates on packed vec4 buffers (NHWC layout). tanh() is element-wise on vec4.

struct Params {
    n_groups : u32,
    _pad0    : u32,
    _pad1    : u32,
    _pad2    : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let idx = gid.x;
    if (idx >= params.n_groups) { return; }
    output_buf[idx] = tanh(input_buf[idx]);
}
`;var Wr=`enable f16;

// Tanh \u2014 full f16 variant.

struct Params {
    n_groups : u32,
    _pad0    : u32,
    _pad1    : u32,
    _pad2    : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let idx = gid.x;
    if (idx >= params.n_groups) { return; }
    let x = vec4<f32>(input_buf[idx]);
    output_buf[idx] = vec4<f16>(tanh(x));
}
`;var he=class extends h{constructor(a,e){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Wr:Cr;let i=e.h*e.w*(e.c/4);this.output=a.tensor(e.h,e.w,e.c),this.inputs=[e],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([i,0,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(i/256),1,1]}};var Gr=`// Element-wise multiply \u2014 used in ConvGRU for r \u2299 h_prev.
// Same flat-float layout as add.wgsl.

struct Params {
    size  : u32,
    _pad0 : u32,
    _pad1 : u32,
    _pad2 : u32,
}

@group(0) @binding(0) var<storage, read>       input_a : array<f32>;
@group(0) @binding(1) var<storage, read>       input_b : array<f32>;
@group(0) @binding(2) var<uniform>             params  : Params;
@group(0) @binding(3) var<storage, read_write> output  : array<f32>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let idx = gid.x;
    if (idx >= params.size) { return; }
    output[idx] = input_a[idx] * input_b[idx];
}
`;var Ur=`enable f16;

// Element-wise multiply \u2014 full f16 variant.
// array<f16> is binary-compatible with array<vec4<f16>> written by the f16 conv shaders.

struct Params {
    size  : u32,
    _pad0 : u32,
    _pad1 : u32,
    _pad2 : u32,
}

@group(0) @binding(0) var<storage, read>       input_a : array<f16>;
@group(0) @binding(1) var<storage, read>       input_b : array<f16>;
@group(0) @binding(2) var<uniform>             params  : Params;
@group(0) @binding(3) var<storage, read_write> output  : array<f16>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let idx = gid.x;
    if (idx >= params.size) { return; }
    output[idx] = input_a[idx] * input_b[idx];
}
`;var ge=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Ur:Gr;let r=e.h*e.w*e.c;this.output=a.tensor(e.h,e.w,e.c),this.inputs=[e,i],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([r,0,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(r/256),1,1]}};var Br=`// Bilinear gather-warp (f32). See warp_f16.wgsl for the math.

struct Params {
    h          : u32,
    w          : u32,
    flow_scale : f32,
    groups     : u32,   // source/output channel groups (c/4); flow is always 1 group
}

@group(0) @binding(0) var<storage, read>       source_buf : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       flow_buf   : array<vec4<f32>>;
@group(0) @binding(2) var<uniform>             params     : Params;
@group(0) @binding(3) var<storage, read_write> output_buf : array<vec4<f32>>;

fn samp(x: i32, y: i32, W: i32, H: i32, g: u32) -> vec4<f32> {
    let cx = clamp(x, 0, W - 1);
    let cy = clamp(y, 0, H - 1);
    return source_buf[(u32(cy) * u32(W) + u32(cx)) * params.groups + g];
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let g = gid.z;
    if (x >= params.w || y >= params.h || g >= params.groups) { return; }

    let W = i32(params.w);
    let H = i32(params.h);

    let f  = flow_buf[y * params.w + x].xy;
    let sx = clamp(f32(x) + params.flow_scale * f.x, 0.0, f32(W - 1));
    let sy = clamp(f32(y) + params.flow_scale * f.y, 0.0, f32(H - 1));

    let x0 = i32(floor(sx));
    let y0 = i32(floor(sy));
    let tx = sx - f32(x0);
    let ty = sy - f32(y0);

    let top = mix(samp(x0, y0, W, H, g), samp(x0 + 1, y0, W, H, g), tx);
    let bot = mix(samp(x0, y0 + 1, W, H, g), samp(x0 + 1, y0 + 1, W, H, g), tx);
    output_buf[(y * params.w + x) * params.groups + g] = mix(top, bot, ty);
}
`;var Lr=`enable f16;

// Bilinear gather-warp (f16 storage, f32 coordinate math). For each output pixel
// p, sample the source at p + flow_scale\xB7flow[p].xy and bilinearly interpolate,
// clamping the sample to the edge (border-replicate). Source + flow are 4-ch
// (1 group), same resolution; flow vector is in .xy.

struct Params {
    h          : u32,
    w          : u32,
    flow_scale : f32,
    groups     : u32,   // source/output channel groups (c/4); flow is always 1 group
}

@group(0) @binding(0) var<storage, read>       source_buf : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       flow_buf   : array<vec4<f16>>;
@group(0) @binding(2) var<uniform>             params     : Params;
@group(0) @binding(3) var<storage, read_write> output_buf : array<vec4<f16>>;

fn samp(x: i32, y: i32, W: i32, H: i32, g: u32) -> vec4<f32> {
    let cx = clamp(x, 0, W - 1);
    let cy = clamp(y, 0, H - 1);
    return vec4<f32>(source_buf[(u32(cy) * u32(W) + u32(cx)) * params.groups + g]);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let g = gid.z;
    if (x >= params.w || y >= params.h || g >= params.groups) { return; }

    let W = i32(params.w);
    let H = i32(params.h);
    

    let f  = vec2<f32>(flow_buf[y * params.w + x].xy);
    let sx = clamp(f32(x) + params.flow_scale * f.x, 0.0, f32(W - 1));
    let sy = clamp(f32(y) + params.flow_scale * f.y, 0.0, f32(H - 1));

    let x0 = i32(floor(sx));
    let y0 = i32(floor(sy));
    let tx = sx - f32(x0);
    let ty = sy - f32(y0);

    let top = mix(samp(x0, y0, W, H, g), samp(x0 + 1, y0, W, H, g), tx);
    let bot = mix(samp(x0, y0 + 1, W, H, g), samp(x0 + 1, y0 + 1, W, H, g), tx);
    output_buf[(y * params.w + x) * params.groups + g] = vec4<f16>(mix(top, bot, ty));
}
`;var _e=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Lr:Br,this.output=a.tensor(e.h,e.w,e.c),this.inputs=[e,i],this.createUniform("params","Params");let s=new Uint32Array(4);s[0]=e.h,s[1]=e.w,new Float32Array(s.buffer)[2]=r.flowScale,s[3]=e.c/4,this.setUniform("params",s),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),e.c/4]}};var Ar=`// Face-box decode from 5-keypoint heatmaps (f32). One workgroup: threads 0-4
// each soft-argmax one channel (peak + windowed centroid \u2014 hard argmax snaps
// to whole cells and jitters the crop); thread 0 combines the keypoint hull
// into a pixel-square box.
//
// Output (1 vec4): (cx, cy, halfSide, score) in FRAME FRACTIONS \u2014 halfSide as
// a fraction of frame WIDTH. The heatmap grid shares the frame's aspect, so
// squaring in grid-cell px squares in frame px. score = min keypoint peak,
// forced to 0 if any peak < thresh.

struct Params {
    h         : u32,
    w         : u32,
    win       : i32,
    thresh    : f32,
    box_scale : f32,
}

@group(0) @binding(0) var<storage, read>       hm_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<uniform>             params  : Params;
@group(0) @binding(2) var<storage, read_write> out_buf : array<vec4<f32>>;

var<workgroup> kp_x : array<f32, 5>;   // continuous cell coords
var<workgroup> kp_y : array<f32, 5>;
var<workgroup> kp_s : array<f32, 5>;   // peak scores

fn hm_at(x: u32, y: u32, k: u32) -> f32 {
    var v = hm_buf[(y * params.w + x) * 2u + (k / 4u)];   // 8ch \u2192 2 vec4 groups
    return v[k % 4u];
}

@compute @workgroup_size(5, 1, 1)
fn main(@builtin(local_invocation_id) lid: vec3<u32>) {
    let k = lid.x;

    // Peak.
    var peak = -1.0;
    var pr = 0u;
    var pc = 0u;
    for (var y = 0u; y < params.h; y++) {
        for (var x = 0u; x < params.w; x++) {
            let v = hm_at(x, y, k);
            if (v > peak) { peak = v; pr = y; pc = x; }
        }
    }

    // Windowed soft-argmax centroid around the peak.
    let r0 = u32(max(0, i32(pr) - params.win));
    let r1 = u32(min(i32(params.h), i32(pr) + params.win + 1));
    let c0 = u32(max(0, i32(pc) - params.win));
    let c1 = u32(min(i32(params.w), i32(pc) + params.win + 1));
    var wsum = 0.0;
    var sy = 0.0;
    var sx = 0.0;
    for (var y = r0; y < r1; y++) {
        for (var x = c0; x < c1; x++) {
            let v = hm_at(x, y, k);
            wsum += v;
            sy += v * f32(y);
            sx += v * f32(x);
        }
    }
    wsum = max(wsum, 1e-6);
    kp_x[k] = sx / wsum;
    kp_y[k] = sy / wsum;
    kp_s[k] = peak;
    workgroupBarrier();

    if (k != 0u) { return; }

    // Hull over the 5 keypoints, in grid-cell px.
    var x0 = 1e9; var x1 = -1e9;
    var y0 = 1e9; var y1 = -1e9;
    var score = 1e9;
    for (var i = 0u; i < 5u; i++) {
        x0 = min(x0, kp_x[i]); x1 = max(x1, kp_x[i]);
        y0 = min(y0, kp_y[i]); y1 = max(y1, kp_y[i]);
        score = min(score, kp_s[i]);
    }
    if (score < params.thresh) { score = 0.0; }

    // Square box: side = boxScale \xD7 hull long side (grid px == frame-px aspect).
    let half_px = 0.5 * params.box_scale * max(x1 - x0, y1 - y0);
    let cx = ((x0 + x1) * 0.5 + 0.5) / f32(params.w);   // +0.5: cell \u2192 center
    let cy = ((y0 + y1) * 0.5 + 0.5) / f32(params.h);
    out_buf[0] = vec4<f32>(cx, cy, half_px / f32(params.w), score);
}
`;var Sr=`enable f16;

// Face-box decode from 5-keypoint heatmaps (f16 storage, f32 math). One workgroup: threads 0-4
// each soft-argmax one channel (peak + windowed centroid \u2014 hard argmax snaps
// to whole cells and jitters the crop); thread 0 combines the keypoint hull
// into a pixel-square box.
//
// Output (1 vec4): (cx, cy, halfSide, score) in FRAME FRACTIONS \u2014 halfSide as
// a fraction of frame WIDTH. The heatmap grid shares the frame's aspect, so
// squaring in grid-cell px squares in frame px. score = min keypoint peak,
// forced to 0 if any peak < thresh.

struct Params {
    h         : u32,
    w         : u32,
    win       : i32,
    thresh    : f32,
    box_scale : f32,
}

@group(0) @binding(0) var<storage, read>       hm_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<uniform>             params  : Params;
@group(0) @binding(2) var<storage, read_write> out_buf : array<vec4<f16>>;

var<workgroup> kp_x : array<f32, 5>;   // continuous cell coords
var<workgroup> kp_y : array<f32, 5>;
var<workgroup> kp_s : array<f32, 5>;   // peak scores

fn hm_at(x: u32, y: u32, k: u32) -> f32 {
    var v = hm_buf[(y * params.w + x) * 2u + (k / 4u)];   // 8ch \u2192 2 vec4 groups
    return f32(v[k % 4u]);
}

@compute @workgroup_size(5, 1, 1)
fn main(@builtin(local_invocation_id) lid: vec3<u32>) {
    let k = lid.x;

    // Peak.
    var peak = -1.0;
    var pr = 0u;
    var pc = 0u;
    for (var y = 0u; y < params.h; y++) {
        for (var x = 0u; x < params.w; x++) {
            let v = hm_at(x, y, k);
            if (v > peak) { peak = v; pr = y; pc = x; }
        }
    }

    // Windowed soft-argmax centroid around the peak.
    let r0 = u32(max(0, i32(pr) - params.win));
    let r1 = u32(min(i32(params.h), i32(pr) + params.win + 1));
    let c0 = u32(max(0, i32(pc) - params.win));
    let c1 = u32(min(i32(params.w), i32(pc) + params.win + 1));
    var wsum = 0.0;
    var sy = 0.0;
    var sx = 0.0;
    for (var y = r0; y < r1; y++) {
        for (var x = c0; x < c1; x++) {
            let v = hm_at(x, y, k);
            wsum += v;
            sy += v * f32(y);
            sx += v * f32(x);
        }
    }
    wsum = max(wsum, 1e-6);
    kp_x[k] = sx / wsum;
    kp_y[k] = sy / wsum;
    kp_s[k] = peak;
    workgroupBarrier();

    if (k != 0u) { return; }

    // Hull over the 5 keypoints, in grid-cell px.
    var x0 = 1e9; var x1 = -1e9;
    var y0 = 1e9; var y1 = -1e9;
    var score = 1e9;
    for (var i = 0u; i < 5u; i++) {
        x0 = min(x0, kp_x[i]); x1 = max(x1, kp_x[i]);
        y0 = min(y0, kp_y[i]); y1 = max(y1, kp_y[i]);
        score = min(score, kp_s[i]);
    }
    if (score < params.thresh) { score = 0.0; }

    // Square box: side = boxScale \xD7 hull long side (grid px == frame-px aspect).
    let half_px = 0.5 * params.box_scale * max(x1 - x0, y1 - y0);
    let cx = ((x0 + x1) * 0.5 + 0.5) / f32(params.w);   // +0.5: cell \u2192 center
    let cy = ((y0 + y1) * 0.5 + 0.5) / f32(params.h);
    out_buf[0] = vec4<f16>(vec4<f32>(cx, cy, half_px / f32(params.w), score));
}
`;var be=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch",[1,1,1]);o(this,"shader");if(e.c!==8)throw new Error(`FaceBoxFromHeatmaps: expected 8-ch heatmaps (5 real), got ${e.c}`);this.shader=a.dtype==="f16"?Sr:Ar,this.output=a.tensor(1,1,4),this.inputs=[e],this.createUniform("params","Params");let r=new Uint32Array(5);r[0]=e.h,r[1]=e.w,new Int32Array(r.buffer)[2]=i.win;let s=new Float32Array(r.buffer);s[3]=i.thresh,s[4]=i.boxScale,this.setUniform("params",r),this.defaultSetup()}};var Er=`// MULTI-FACE box decode from 5-keypoint heatmaps (f32) \u2192 1\xD7K\xD74 box tensor.
// The multi-face sibling of face_box.wgsl (which is single-face: one global
// argmax per channel + hull, so two faces merge into one box).
//
// Stage 1 (threads 0-4, one channel each): 3\xD73 local-maximum candidates above
//   thresh, top-MAX_CAND by peak score, refined with the windowed soft-argmax
//   centroid (the required decode \u2014 hard argmax cell-snaps and jitters the
//   crop), deduped by refined position.
// Stage 2 (thread 0): every (L-eye, R-eye) candidate pair is a face hypothesis.
//   The pair fixes the face's center, scale (interocular distance) and roll, so
//   nose + mouth corners are PREDICTED from the ArcFace canonical template and
//   matched against candidates within tol \xD7 interocular. Cross-pairing (face A's
//   left eye with face B's right eye) survives stage 1 but dies here: the
//   implied scale is wrong and there's no nose/mouth support where the template
//   says there should be.
// Stage 3/4 (thread 0): score = mean matched peak \u2212 LAMBDA \xB7 mean normalized
//   residual; greedy NMS rejects any hypothesis reusing a consumed candidate.
//
// Output slot i: (cx, cy, halfSide, score) in FRAME FRACTIONS, halfSide as a
// fraction of frame WIDTH (the grid shares the frame's aspect, so squaring in
// grid px squares in frame px). Slots past the face count are zeroed \u2014 score 0
// means "no face", which every consumer already gates on.
//
// CPU reference (kept in sync deliberately): sdk/demo/face.ts findCandidates /
// groupFaces.

struct Params {
    h         : u32,
    w         : u32,
    win       : i32,
    thresh    : f32,
    box_scale : f32,
    max_faces : u32,
    tol       : f32,
}

@group(0) @binding(0) var<storage, read>       hm_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<uniform>             params  : Params;
@group(0) @binding(2) var<storage, read_write> out_buf : array<vec4<f32>>;

const N_KP     : u32 = 5u;
const MAX_CAND : u32 = 5u;    // candidates per channel
const LAMBDA   : f32 = 0.5;   // geometric-residual weight
const MIN_SEP  : f32 = 1.0;   // cells \u2014 closer refined centroids are one blob
const MIN_EYE  : f32 = 1.0;   // cells \u2014 below this the grid can't resolve a pair

// Candidate table, N_KP \xD7 MAX_CAND, filled by stage 1 (thread k owns row k).
var<workgroup> c_x : array<f32, 25>;   // refined cell coords
var<workgroup> c_y : array<f32, 25>;
var<workgroup> c_s : array<f32, 25>;   // peak scores
var<workgroup> c_n : array<u32, 5>;    // candidates found per channel

fn hm_at(x: u32, y: u32, k: u32) -> f32 {
    var v = hm_buf[(y * params.w + x) * 2u + (k / 4u)];   // 8ch \u2192 2 vec4 groups
    return v[k % 4u];
}

// ArcFace canonical 5-point template in the EYE FRAME: origin = L-eye, +u along
// the L-eye\u2192R-eye vector, +w perpendicular (image-down for an upright face),
// both normalized by interocular distance. t: 0 = nose, 1 = L-mouth, 2 = R-mouth.
fn tmpl_u(t: u32) -> f32 {
    if (t == 0u) { return 0.50002; }
    if (t == 1u) { return 0.08598; }
    return 0.91410;
}
fn tmpl_w(t: u32) -> f32 {
    if (t == 0u) { return 0.57150; }
    return 1.15462;   // both mouth corners sit at the same depth
}

@compute @workgroup_size(5, 1, 1)
fn main(@builtin(local_invocation_id) lid: vec3<u32>) {
    let k = lid.x;

    // \u2500\u2500 stage 1: local-maximum candidates for channel k \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    var pr : array<u32, 5>;
    var pc : array<u32, 5>;
    var ps : array<f32, 5>;
    var n  = 0u;

    for (var y = 0u; y < params.h; y++) {
        for (var x = 0u; x < params.w; x++) {
            let v = hm_at(x, y, k);
            if (v < params.thresh) { continue; }

            // 3\xD73 strict local max. The index tiebreak keeps exactly one member
            // of a plateau (f16 heatmaps produce exact ties).
            var is_max = true;
            for (var dy: i32 = -1; dy <= 1; dy++) {
                for (var dx: i32 = -1; dx <= 1; dx++) {
                    if (dx == 0 && dy == 0) { continue; }
                    let rr = i32(y) + dy;
                    let cc = i32(x) + dx;
                    if (rr < 0 || rr >= i32(params.h) || cc < 0 || cc >= i32(params.w)) { continue; }
                    let u = hm_at(u32(cc), u32(rr), k);
                    if (u > v || (u == v && u32(rr) * params.w + u32(cc) < y * params.w + x)) {
                        is_max = false;
                    }
                }
            }
            if (!is_max) { continue; }

            // Insert into the score-ordered top-MAX_CAND list.
            var slot = n;
            if (n == MAX_CAND) {
                if (v <= ps[MAX_CAND - 1u]) { continue; }
                slot = MAX_CAND - 1u;
            } else {
                n = n + 1u;
            }
            while (slot > 0u && ps[slot - 1u] < v) {
                ps[slot] = ps[slot - 1u];
                pr[slot] = pr[slot - 1u];
                pc[slot] = pc[slot - 1u];
                slot = slot - 1u;
            }
            ps[slot] = v; pr[slot] = y; pc[slot] = x;
        }
    }

    // Refine each peak with the windowed soft-argmax centroid, dropping any that
    // lands on top of a higher-scoring one (two maxima on a single blob).
    var m = 0u;
    for (var i = 0u; i < n; i++) {
        var rx = f32(pc[i]);
        var ry = f32(pr[i]);
        if (params.win > 0) {
            let r0 = u32(max(0, i32(pr[i]) - params.win));
            let r1 = u32(min(i32(params.h), i32(pr[i]) + params.win + 1));
            let c0 = u32(max(0, i32(pc[i]) - params.win));
            let c1 = u32(min(i32(params.w), i32(pc[i]) + params.win + 1));
            var wsum = 0.0; var sy = 0.0; var sx = 0.0;
            for (var y = r0; y < r1; y++) {
                for (var x = c0; x < c1; x++) {
                    let v = hm_at(x, y, k);
                    wsum += v; sy += v * f32(y); sx += v * f32(x);
                }
            }
            wsum = max(wsum, 1e-6);
            rx = sx / wsum; ry = sy / wsum;
        }
        var dup = false;
        for (var j = 0u; j < m; j++) {
            let dx = c_x[k * MAX_CAND + j] - rx;
            let dy = c_y[k * MAX_CAND + j] - ry;
            if (sqrt(dx * dx + dy * dy) < MIN_SEP) { dup = true; }
        }
        if (dup) { continue; }
        c_x[k * MAX_CAND + m] = rx;
        c_y[k * MAX_CAND + m] = ry;
        c_s[k * MAX_CAND + m] = ps[i];
        m = m + 1u;
    }
    c_n[k] = m;

    workgroupBarrier();
    if (k != 0u) { return; }

    // \u2500\u2500 stage 2: eye-pair hypotheses \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    var h_score : array<f32, 25>;
    var h_kp    : array<i32, 125>;   // hypothesis q, channel t \u2192 candidate idx (-1 = unmatched)
    var nh = 0u;
    let max_eye = f32(params.w) * 0.45;   // a face wider than ~half the frame

    for (var i = 0u; i < c_n[0]; i++) {
        for (var j = 0u; j < c_n[1]; j++) {
            let ax = c_x[i];
            let ay = c_y[i];
            let bx = c_x[MAX_CAND + j];
            let by = c_y[MAX_CAND + j];
            let evx = bx - ax;
            let evy = by - ay;
            let len = sqrt(evx * evx + evy * evy);
            if (len < MIN_EYE || len > max_eye) { continue; }
            let ex = vec2<f32>(evx / len, evy / len);
            let ey = vec2<f32>(-ex.y, ex.x);

            var sc      = c_s[i] + c_s[MAX_CAND + j];
            var resid   = 0.0;
            var n_match = 2u;
            var mouths  = 0u;
            var nose    = -1;
            var mo      = array<i32, 2>(-1, -1);

            for (var t = 0u; t < 3u; t++) {
                let kk = t + 2u;
                let px = ax + len * (tmpl_u(t) * ex.x + tmpl_w(t) * ey.x);
                let py = ay + len * (tmpl_u(t) * ex.y + tmpl_w(t) * ey.y);
                var best   = -1;
                var best_d = params.tol * len;
                for (var q = 0u; q < c_n[kk]; q++) {
                    let dx = c_x[kk * MAX_CAND + q] - px;
                    let dy = c_y[kk * MAX_CAND + q] - py;
                    let d  = sqrt(dx * dx + dy * dy);
                    if (d < best_d) { best_d = d; best = i32(q); }
                }
                if (best < 0) { continue; }
                sc += c_s[kk * MAX_CAND + u32(best)];
                resid += best_d / len;
                n_match += 1u;
                if (t == 0u) { nose = best; } else { mo[t - 1u] = best; mouths += 1u; }
            }
            // Support floor: a hypothesis needs the nose and at least one mouth
            // corner, otherwise two stray eye peaks become a face.
            if (nose < 0 || mouths < 1u) { continue; }

            h_score[nh] = sc / f32(n_match) - LAMBDA * (resid / f32(n_match - 2u));
            h_kp[nh * N_KP + 0u] = i32(i);
            h_kp[nh * N_KP + 1u] = i32(j);
            h_kp[nh * N_KP + 2u] = nose;
            h_kp[nh * N_KP + 3u] = mo[0];
            h_kp[nh * N_KP + 4u] = mo[1];
            nh = nh + 1u;
        }
    }

    // \u2500\u2500 stage 3/4: greedy NMS by score \u2192 boxes \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    var used : array<bool, 25>;
    for (var i = 0u; i < N_KP * MAX_CAND; i++) { used[i] = false; }
    var out_n = 0u;

    for (var iter = 0u; iter < 25u; iter++) {
        if (out_n >= params.max_faces) { break; }

        // Best remaining hypothesis. Consumed ones are marked -1e9; real scores
        // are bounded well above -1e8 (mean peak \u2208 [0,1] minus LAMBDA\xB7tol).
        var best   = -1;
        var best_s = -1e8;
        for (var q = 0u; q < nh; q++) {
            if (h_score[q] > best_s) { best_s = h_score[q]; best = i32(q); }
        }
        if (best < 0) { break; }
        let q = u32(best);
        h_score[q] = -1e9;

        var clash = false;
        for (var t = 0u; t < N_KP; t++) {
            let ci = h_kp[q * N_KP + t];
            if (ci < 0) { continue; }
            if (used[t * MAX_CAND + u32(ci)]) { clash = true; }
        }
        if (clash) { continue; }

        // Hull over this face's matched keypoints, in grid cells.
        var x0 = 1e9; var x1 = -1e9;
        var y0 = 1e9; var y1 = -1e9;
        var score = 1e9;
        for (var t = 0u; t < N_KP; t++) {
            let ci = h_kp[q * N_KP + t];
            if (ci < 0) { continue; }
            let e = t * MAX_CAND + u32(ci);
            used[e] = true;
            x0 = min(x0, c_x[e]); x1 = max(x1, c_x[e]);
            y0 = min(y0, c_y[e]); y1 = max(y1, c_y[e]);
            score = min(score, c_s[e]);
        }

        let half_px = 0.5 * params.box_scale * max(x1 - x0, y1 - y0);
        let cx = ((x0 + x1) * 0.5 + 0.5) / f32(params.w);   // +0.5: cell \u2192 center
        let cy = ((y0 + y1) * 0.5 + 0.5) / f32(params.h);
        out_buf[out_n] = vec4<f32>(cx, cy, half_px / f32(params.w), score);
        out_n = out_n + 1u;
    }

    for (var i = out_n; i < params.max_faces; i++) {
        out_buf[i] = vec4<f32>(0.0, 0.0, 0.0, 0.0);
    }
}
`;var Fr=`enable f16;

// MULTI-FACE box decode from 5-keypoint heatmaps (f16 storage, f32 math) \u2192 1\xD7K\xD74 box tensor.
// The multi-face sibling of face_box.wgsl (which is single-face: one global
// argmax per channel + hull, so two faces merge into one box).
//
// Stage 1 (threads 0-4, one channel each): 3\xD73 local-maximum candidates above
//   thresh, top-MAX_CAND by peak score, refined with the windowed soft-argmax
//   centroid (the required decode \u2014 hard argmax cell-snaps and jitters the
//   crop), deduped by refined position.
// Stage 2 (thread 0): every (L-eye, R-eye) candidate pair is a face hypothesis.
//   The pair fixes the face's center, scale (interocular distance) and roll, so
//   nose + mouth corners are PREDICTED from the ArcFace canonical template and
//   matched against candidates within tol \xD7 interocular. Cross-pairing (face A's
//   left eye with face B's right eye) survives stage 1 but dies here: the
//   implied scale is wrong and there's no nose/mouth support where the template
//   says there should be.
// Stage 3/4 (thread 0): score = mean matched peak \u2212 LAMBDA \xB7 mean normalized
//   residual; greedy NMS rejects any hypothesis reusing a consumed candidate.
//
// Output slot i: (cx, cy, halfSide, score) in FRAME FRACTIONS, halfSide as a
// fraction of frame WIDTH (the grid shares the frame's aspect, so squaring in
// grid px squares in frame px). Slots past the face count are zeroed \u2014 score 0
// means "no face", which every consumer already gates on.
//
// CPU reference (kept in sync deliberately): sdk/demo/face.ts findCandidates /
// groupFaces.

struct Params {
    h         : u32,
    w         : u32,
    win       : i32,
    thresh    : f32,
    box_scale : f32,
    max_faces : u32,
    tol       : f32,
}

@group(0) @binding(0) var<storage, read>       hm_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<uniform>             params  : Params;
@group(0) @binding(2) var<storage, read_write> out_buf : array<vec4<f16>>;

const N_KP     : u32 = 5u;
const MAX_CAND : u32 = 5u;    // candidates per channel
const LAMBDA   : f32 = 0.5;   // geometric-residual weight
const MIN_SEP  : f32 = 1.0;   // cells \u2014 closer refined centroids are one blob
const MIN_EYE  : f32 = 1.0;   // cells \u2014 below this the grid can't resolve a pair

// Candidate table, N_KP \xD7 MAX_CAND, filled by stage 1 (thread k owns row k).
var<workgroup> c_x : array<f32, 25>;   // refined cell coords
var<workgroup> c_y : array<f32, 25>;
var<workgroup> c_s : array<f32, 25>;   // peak scores
var<workgroup> c_n : array<u32, 5>;    // candidates found per channel

fn hm_at(x: u32, y: u32, k: u32) -> f32 {
    var v = hm_buf[(y * params.w + x) * 2u + (k / 4u)];   // 8ch \u2192 2 vec4 groups
    return f32(v[k % 4u]);
}

// ArcFace canonical 5-point template in the EYE FRAME: origin = L-eye, +u along
// the L-eye\u2192R-eye vector, +w perpendicular (image-down for an upright face),
// both normalized by interocular distance. t: 0 = nose, 1 = L-mouth, 2 = R-mouth.
fn tmpl_u(t: u32) -> f32 {
    if (t == 0u) { return 0.50002; }
    if (t == 1u) { return 0.08598; }
    return 0.91410;
}
fn tmpl_w(t: u32) -> f32 {
    if (t == 0u) { return 0.57150; }
    return 1.15462;   // both mouth corners sit at the same depth
}

@compute @workgroup_size(5, 1, 1)
fn main(@builtin(local_invocation_id) lid: vec3<u32>) {
    let k = lid.x;

    // \u2500\u2500 stage 1: local-maximum candidates for channel k \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    var pr : array<u32, 5>;
    var pc : array<u32, 5>;
    var ps : array<f32, 5>;
    var n  = 0u;

    for (var y = 0u; y < params.h; y++) {
        for (var x = 0u; x < params.w; x++) {
            let v = hm_at(x, y, k);
            if (v < params.thresh) { continue; }

            // 3\xD73 strict local max. The index tiebreak keeps exactly one member
            // of a plateau (f16 heatmaps produce exact ties).
            var is_max = true;
            for (var dy: i32 = -1; dy <= 1; dy++) {
                for (var dx: i32 = -1; dx <= 1; dx++) {
                    if (dx == 0 && dy == 0) { continue; }
                    let rr = i32(y) + dy;
                    let cc = i32(x) + dx;
                    if (rr < 0 || rr >= i32(params.h) || cc < 0 || cc >= i32(params.w)) { continue; }
                    let u = hm_at(u32(cc), u32(rr), k);
                    if (u > v || (u == v && u32(rr) * params.w + u32(cc) < y * params.w + x)) {
                        is_max = false;
                    }
                }
            }
            if (!is_max) { continue; }

            // Insert into the score-ordered top-MAX_CAND list.
            var slot = n;
            if (n == MAX_CAND) {
                if (v <= ps[MAX_CAND - 1u]) { continue; }
                slot = MAX_CAND - 1u;
            } else {
                n = n + 1u;
            }
            while (slot > 0u && ps[slot - 1u] < v) {
                ps[slot] = ps[slot - 1u];
                pr[slot] = pr[slot - 1u];
                pc[slot] = pc[slot - 1u];
                slot = slot - 1u;
            }
            ps[slot] = v; pr[slot] = y; pc[slot] = x;
        }
    }

    // Refine each peak with the windowed soft-argmax centroid, dropping any that
    // lands on top of a higher-scoring one (two maxima on a single blob).
    var m = 0u;
    for (var i = 0u; i < n; i++) {
        var rx = f32(pc[i]);
        var ry = f32(pr[i]);
        if (params.win > 0) {
            let r0 = u32(max(0, i32(pr[i]) - params.win));
            let r1 = u32(min(i32(params.h), i32(pr[i]) + params.win + 1));
            let c0 = u32(max(0, i32(pc[i]) - params.win));
            let c1 = u32(min(i32(params.w), i32(pc[i]) + params.win + 1));
            var wsum = 0.0; var sy = 0.0; var sx = 0.0;
            for (var y = r0; y < r1; y++) {
                for (var x = c0; x < c1; x++) {
                    let v = hm_at(x, y, k);
                    wsum += v; sy += v * f32(y); sx += v * f32(x);
                }
            }
            wsum = max(wsum, 1e-6);
            rx = sx / wsum; ry = sy / wsum;
        }
        var dup = false;
        for (var j = 0u; j < m; j++) {
            let dx = c_x[k * MAX_CAND + j] - rx;
            let dy = c_y[k * MAX_CAND + j] - ry;
            if (sqrt(dx * dx + dy * dy) < MIN_SEP) { dup = true; }
        }
        if (dup) { continue; }
        c_x[k * MAX_CAND + m] = rx;
        c_y[k * MAX_CAND + m] = ry;
        c_s[k * MAX_CAND + m] = ps[i];
        m = m + 1u;
    }
    c_n[k] = m;

    workgroupBarrier();
    if (k != 0u) { return; }

    // \u2500\u2500 stage 2: eye-pair hypotheses \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    var h_score : array<f32, 25>;
    var h_kp    : array<i32, 125>;   // hypothesis q, channel t \u2192 candidate idx (-1 = unmatched)
    var nh = 0u;
    let max_eye = f32(params.w) * 0.45;   // a face wider than ~half the frame

    for (var i = 0u; i < c_n[0]; i++) {
        for (var j = 0u; j < c_n[1]; j++) {
            let ax = c_x[i];
            let ay = c_y[i];
            let bx = c_x[MAX_CAND + j];
            let by = c_y[MAX_CAND + j];
            let evx = bx - ax;
            let evy = by - ay;
            let len = sqrt(evx * evx + evy * evy);
            if (len < MIN_EYE || len > max_eye) { continue; }
            let ex = vec2<f32>(evx / len, evy / len);
            let ey = vec2<f32>(-ex.y, ex.x);

            var sc      = c_s[i] + c_s[MAX_CAND + j];
            var resid   = 0.0;
            var n_match = 2u;
            var mouths  = 0u;
            var nose    = -1;
            var mo      = array<i32, 2>(-1, -1);

            for (var t = 0u; t < 3u; t++) {
                let kk = t + 2u;
                let px = ax + len * (tmpl_u(t) * ex.x + tmpl_w(t) * ey.x);
                let py = ay + len * (tmpl_u(t) * ex.y + tmpl_w(t) * ey.y);
                var best   = -1;
                var best_d = params.tol * len;
                for (var q = 0u; q < c_n[kk]; q++) {
                    let dx = c_x[kk * MAX_CAND + q] - px;
                    let dy = c_y[kk * MAX_CAND + q] - py;
                    let d  = sqrt(dx * dx + dy * dy);
                    if (d < best_d) { best_d = d; best = i32(q); }
                }
                if (best < 0) { continue; }
                sc += c_s[kk * MAX_CAND + u32(best)];
                resid += best_d / len;
                n_match += 1u;
                if (t == 0u) { nose = best; } else { mo[t - 1u] = best; mouths += 1u; }
            }
            // Support floor: a hypothesis needs the nose and at least one mouth
            // corner, otherwise two stray eye peaks become a face.
            if (nose < 0 || mouths < 1u) { continue; }

            h_score[nh] = sc / f32(n_match) - LAMBDA * (resid / f32(n_match - 2u));
            h_kp[nh * N_KP + 0u] = i32(i);
            h_kp[nh * N_KP + 1u] = i32(j);
            h_kp[nh * N_KP + 2u] = nose;
            h_kp[nh * N_KP + 3u] = mo[0];
            h_kp[nh * N_KP + 4u] = mo[1];
            nh = nh + 1u;
        }
    }

    // \u2500\u2500 stage 3/4: greedy NMS by score \u2192 boxes \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    var used : array<bool, 25>;
    for (var i = 0u; i < N_KP * MAX_CAND; i++) { used[i] = false; }
    var out_n = 0u;

    for (var iter = 0u; iter < 25u; iter++) {
        if (out_n >= params.max_faces) { break; }

        // Best remaining hypothesis. Consumed ones are marked -1e9; real scores
        // are bounded well above -1e8 (mean peak \u2208 [0,1] minus LAMBDA\xB7tol).
        var best   = -1;
        var best_s = -1e8;
        for (var q = 0u; q < nh; q++) {
            if (h_score[q] > best_s) { best_s = h_score[q]; best = i32(q); }
        }
        if (best < 0) { break; }
        let q = u32(best);
        h_score[q] = -1e9;

        var clash = false;
        for (var t = 0u; t < N_KP; t++) {
            let ci = h_kp[q * N_KP + t];
            if (ci < 0) { continue; }
            if (used[t * MAX_CAND + u32(ci)]) { clash = true; }
        }
        if (clash) { continue; }

        // Hull over this face's matched keypoints, in grid cells.
        var x0 = 1e9; var x1 = -1e9;
        var y0 = 1e9; var y1 = -1e9;
        var score = 1e9;
        for (var t = 0u; t < N_KP; t++) {
            let ci = h_kp[q * N_KP + t];
            if (ci < 0) { continue; }
            let e = t * MAX_CAND + u32(ci);
            used[e] = true;
            x0 = min(x0, c_x[e]); x1 = max(x1, c_x[e]);
            y0 = min(y0, c_y[e]); y1 = max(y1, c_y[e]);
            score = min(score, c_s[e]);
        }

        let half_px = 0.5 * params.box_scale * max(x1 - x0, y1 - y0);
        let cx = ((x0 + x1) * 0.5 + 0.5) / f32(params.w);   // +0.5: cell \u2192 center
        let cy = ((y0 + y1) * 0.5 + 0.5) / f32(params.h);
        out_buf[out_n] = vec4<f16>(vec4<f32>(cx, cy, half_px / f32(params.w), score));
        out_n = out_n + 1u;
    }

    for (var i = out_n; i < params.max_faces; i++) {
        out_buf[i] = vec4<f16>(0.0h, 0.0h, 0.0h, 0.0h);
    }
}
`;var ve=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch",[1,1,1]);o(this,"shader");if(e.c!==8)throw new Error(`FaceBoxesFromHeatmaps: expected 8-ch heatmaps (5 real), got ${e.c}`);if(i.maxFaces<1||i.maxFaces>6)throw new Error(`FaceBoxesFromHeatmaps: maxFaces must be 1..6, got ${i.maxFaces}`);this.shader=a.dtype==="f16"?Fr:Er,this.output=a.tensor(1,i.maxFaces,4),this.inputs=[e],this.createUniform("params","Params");let r=new ArrayBuffer(32),s=new Uint32Array(r),n=new Int32Array(r),p=new Float32Array(r);s[0]=e.h,s[1]=e.w,n[2]=i.win,p[3]=i.thresh,p[4]=i.boxScale,s[5]=i.maxFaces,p[6]=i.tol,this.setUniform("params",s),this.defaultSetup()}};var Dr=`// Auto-reframe state update (f32) \u2014 one thread, one frame of camera work.
// In:  boxes (1\xD7K\xD74, FaceBoxesFromHeatmaps), prev state, command.
// Out: new state, 1\xD71\xD78 = two vec4s:
//        [0] (cx, cy, size, moving)   \u2014 the view rect; all FRAME FRACTIONS
//        [1] (subjX, subjY, subjHs, valid) \u2014 the incumbent subject, for hysteresis
//
// The subject is remembered by POSITION, not by slot: FaceBoxesFromHeatmaps
// orders its slots by NMS score, so slot 1 can be a different person next frame.
//
// \`size\` is a fraction of BOTH width and height, which is what preserves the
// frame's aspect: equal fractions of a 640\xD7400 frame is still 8:5.
//
// The rule (tuned in demo/reframe.ts):
//   centre = frameCentre + gravity\xB7(subject \u2212 frameCentre)   \u2014 pull, never centre
//   crop   = frame / zoom
//   constraints: the crop stays INSIDE the frame AND contains the subject+margin
// Neither is a special case; "head in the corner does nothing" falls out of them:
// once the crop centre clamps to the frame edge, containment reduces to
// x >= half+margin regardless of zoom, so an edge subject simply never fits and
// the solve falls through to its full-frame fallback (= no reframe). The zoom
// relaxation earns its keep elsewhere \u2014 backing off for a subject too BIG for
// the requested crop.
//
// Smoothing is deadband + ease: hold, move deliberately, hold. A plain EMA reads
// as swimming as the subject breathes.
//
// State is threaded across frames by the renderer with copyTensor \u2014 same carrier
// pattern as the flow stabilizer's stabPrev. No readback anywhere.

struct Params {
    k        : u32,
    zoom     : f32,
    gravity  : f32,
    margin   : f32,
    deadband : f32,
    ease     : f32,
    aspect   : f32,   // frame w/h \u2014 the box's halfSide is a fraction of WIDTH
    _pad     : f32,
}

// cmd.x \u2014 0 auto (track), 1 manual-hold (frozen), 2 manual-solve (snap once).
const MODE_HOLD  : f32 = 1.0;
const MODE_SOLVE : f32 = 2.0;
// Subject hysteresis: a challenger must be this much bigger than the incumbent
// to take the camera, and the incumbent is re-found within this radius (or 2\xD7
// its own halfSide, whichever is larger).
const SWITCH_RATIO     : f32 = 1.25;
const TRACK_RADIUS_MIN : f32 = 0.1;

@group(0) @binding(0) var<storage, read>       box_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       prev_buf : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read>       cmd_buf  : array<vec4<f32>>;
@group(0) @binding(3) var<uniform>             params   : Params;
@group(0) @binding(4) var<storage, read_write> out_buf  : array<vec4<f32>>;

@compute @workgroup_size(1, 1, 1)
fn main() {
    let prev   = prev_buf[0];
    let prev_s = prev_buf[1];
    let mode   = cmd_buf[0].x;

    // \u2500\u2500 subject selection, with hysteresis \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    // Challenger = the largest live face.
    var chal = -1;
    var chal_hs = 0.0;
    for (var i = 0u; i < params.k; i++) {
        let b = box_buf[i];
        if (b.w > 0.0 && b.z > chal_hs) { chal_hs = b.z; chal = i32(i); }
    }
    if (chal < 0) {
        out_buf[0] = prev;
        out_buf[1] = prev_s;   // keep the memory: a one-frame detection miss must
        return;                // not hand the camera to someone else
    }

    // Incumbent = the live face nearest where the subject was, tracked by
    // position because slot indices aren't stable identities.
    var inc = -1;
    var inc_d = 1e9;
    if (prev_s.w > 0.5) {
        let radius = max(TRACK_RADIUS_MIN, prev_s.z * 2.0);
        for (var i = 0u; i < params.k; i++) {
            let b = box_buf[i];
            if (b.w <= 0.0) { continue; }
            let d = length(vec2<f32>(b.x - prev_s.x, b.y - prev_s.y));
            if (d < radius && d < inc_d) { inc_d = d; inc = i32(i); }
        }
    }

    // Stick with the incumbent unless the challenger is decisively bigger.
    // halfSide \u2248 1/distance, so 1.25\xD7 \u2248 "20% closer to the camera" \u2014 enough that
    // two people sitting side by side can't trade the camera back and forth.
    var pick = chal;
    if (inc >= 0 && chal_hs <= box_buf[u32(inc)].z * SWITCH_RATIO) { pick = inc; }
    let subj = box_buf[u32(pick)];
    out_buf[1] = vec4<f32>(subj.x, subj.y, subj.z, 1.0);

    // Solve. Stepped relaxation rather than closed-form: the frame-edge clamp
    // makes the centre depend on the crop size, so it's implicit.
    let half_x = subj.z;
    let half_y = subj.z * params.aspect;
    // Fallback = the FULL frame, i.e. no reframe at all. A subject too close to
    // the edge to contain can't be rescued by relaxing zoom (once the crop centre
    // clamps to the frame edge, the containment test reduces to x >= half+margin,
    // independent of zoom) \u2014 so it falls through to this and eases out to the raw
    // frame. That IS "head in the corner does nothing"; holding the last crop
    // instead would freeze on a shot the subject is walking out of.
    //
    // What the relaxation actually buys is the other axis: a subject too BIG for
    // the requested zoom (a close-up) backs the crop off until they fit.
    var w_cx = 0.5; var w_cy = 0.5; var w_s = 1.0;
    for (var t = 0; t <= 25; t++) {
        let z = params.zoom + (1.0 - params.zoom) * (f32(t) / 25.0);
        let s = 1.0 / z;
        let cx = clamp(0.5 + params.gravity * (subj.x - 0.5), s * 0.5, 1.0 - s * 0.5);
        let cy = clamp(0.5 + params.gravity * (subj.y - 0.5), s * 0.5, 1.0 - s * 0.5);
        if (abs(subj.x - cx) + half_x + params.margin <= s * 0.5 &&
            abs(subj.y - cy) + half_y + params.margin <= s * 0.5) {
            w_cx = cx; w_cy = cy; w_s = s;
            break;
        }
    }
    // size 0 = uninitialised: snap rather than easing in from nothing. This is
    // also what makes manual mode "reframe once when enabled, then freeze".
    if (prev.z <= 0.0 || mode == MODE_SOLVE) {
        out_buf[0] = vec4<f32>(w_cx, w_cy, w_s, 0.0);
        return;
    }
    if (mode == MODE_HOLD) { out_buf[0] = prev; return; }

    let d = length(vec2<f32>(w_cx - prev.x, w_cy - prev.y)) + abs(w_s - prev.z);
    var moving = prev.w;
    if (d > params.deadband) { moving = 1.0; }
    else if (d < params.deadband * 0.3) { moving = 0.0; }
    if (moving < 0.5) { out_buf[0] = vec4<f32>(prev.xyz, 0.0); return; }

    out_buf[0] = vec4<f32>(
        mix(prev.x, w_cx, params.ease),
        mix(prev.y, w_cy, params.ease),
        mix(prev.z, w_s,  params.ease),
        1.0,
    );
}
`;var Or=`enable f16;

// Auto-reframe state update (f16 storage, f32 math) \u2014 one thread, one frame of camera work.
// NOTE f16: the ease step is ~0.07\xB7d and only runs while d > deadband(0.09), so
// steps are ~1.9e-3 \u2014 comfortably above f16's ~4.9e-4 resolution near 0.5. It
// converges to the deadband then holds exactly (prev is passed through, not
// re-lerped), so there's no slow drift.
// In:  boxes (1\xD7K\xD74, FaceBoxesFromHeatmaps), prev state, command.
// Out: new state, 1\xD71\xD78 = two vec4s:
//        [0] (cx, cy, size, moving)   \u2014 the view rect; all FRAME FRACTIONS
//        [1] (subjX, subjY, subjHs, valid) \u2014 the incumbent subject, for hysteresis
//
// The subject is remembered by POSITION, not by slot: FaceBoxesFromHeatmaps
// orders its slots by NMS score, so slot 1 can be a different person next frame.
//
// \`size\` is a fraction of BOTH width and height, which is what preserves the
// frame's aspect: equal fractions of a 640\xD7400 frame is still 8:5.
//
// The rule (tuned in demo/reframe.ts):
//   centre = frameCentre + gravity\xB7(subject \u2212 frameCentre)   \u2014 pull, never centre
//   crop   = frame / zoom
//   constraints: the crop stays INSIDE the frame AND contains the subject+margin
// Neither is a special case; "head in the corner does nothing" falls out of them:
// once the crop centre clamps to the frame edge, containment reduces to
// x >= half+margin regardless of zoom, so an edge subject simply never fits and
// the solve falls through to its full-frame fallback (= no reframe). The zoom
// relaxation earns its keep elsewhere \u2014 backing off for a subject too BIG for
// the requested crop.
//
// Smoothing is deadband + ease: hold, move deliberately, hold. A plain EMA reads
// as swimming as the subject breathes.
//
// State is threaded across frames by the renderer with copyTensor \u2014 same carrier
// pattern as the flow stabilizer's stabPrev. No readback anywhere.

struct Params {
    k        : u32,
    zoom     : f32,
    gravity  : f32,
    margin   : f32,
    deadband : f32,
    ease     : f32,
    aspect   : f32,   // frame w/h \u2014 the box's halfSide is a fraction of WIDTH
    _pad     : f32,
}

// cmd.x \u2014 0 auto (track), 1 manual-hold (frozen), 2 manual-solve (snap once).
const MODE_HOLD  : f32 = 1.0;
const MODE_SOLVE : f32 = 2.0;
// Subject hysteresis: a challenger must be this much bigger than the incumbent
// to take the camera, and the incumbent is re-found within this radius (or 2\xD7
// its own halfSide, whichever is larger).
const SWITCH_RATIO     : f32 = 1.25;
const TRACK_RADIUS_MIN : f32 = 0.1;

@group(0) @binding(0) var<storage, read>       box_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       prev_buf : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       cmd_buf  : array<vec4<f16>>;
@group(0) @binding(3) var<uniform>             params   : Params;
@group(0) @binding(4) var<storage, read_write> out_buf  : array<vec4<f16>>;

@compute @workgroup_size(1, 1, 1)
fn main() {
    let prev   = vec4<f32>(prev_buf[0]);
    let prev_s = vec4<f32>(prev_buf[1]);
    let mode   = f32(cmd_buf[0].x);

    // \u2500\u2500 subject selection, with hysteresis \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    // Challenger = the largest live face.
    var chal = -1;
    var chal_hs = 0.0;
    for (var i = 0u; i < params.k; i++) {
        let b = vec4<f32>(box_buf[i]);
        if (b.w > 0.0 && b.z > chal_hs) { chal_hs = b.z; chal = i32(i); }
    }
    if (chal < 0) {
        out_buf[0] = vec4<f16>(prev);
        out_buf[1] = vec4<f16>(prev_s);   // keep the memory: a one-frame detection miss must
        return;                // not hand the camera to someone else
    }

    // Incumbent = the live face nearest where the subject was, tracked by
    // position because slot indices aren't stable identities.
    var inc = -1;
    var inc_d = 1e9;
    if (prev_s.w > 0.5) {
        let radius = max(TRACK_RADIUS_MIN, prev_s.z * 2.0);
        for (var i = 0u; i < params.k; i++) {
            let b = vec4<f32>(box_buf[i]);
            if (b.w <= 0.0) { continue; }
            let d = length(vec2<f32>(b.x - prev_s.x, b.y - prev_s.y));
            if (d < radius && d < inc_d) { inc_d = d; inc = i32(i); }
        }
    }

    // Stick with the incumbent unless the challenger is decisively bigger.
    // halfSide \u2248 1/distance, so 1.25\xD7 \u2248 "20% closer to the camera" \u2014 enough that
    // two people sitting side by side can't trade the camera back and forth.
    var pick = chal;
    if (inc >= 0 && chal_hs <= f32(box_buf[u32(inc)].z) * SWITCH_RATIO) { pick = inc; }
    let subj = vec4<f32>(box_buf[u32(pick)]);
    out_buf[1] = vec4<f16>(vec4<f32>(subj.x, subj.y, subj.z, 1.0));

    // Solve. Stepped relaxation rather than closed-form: the frame-edge clamp
    // makes the centre depend on the crop size, so it's implicit.
    let half_x = subj.z;
    let half_y = subj.z * params.aspect;
    // Fallback = the FULL frame, i.e. no reframe at all. A subject too close to
    // the edge to contain can't be rescued by relaxing zoom (once the crop centre
    // clamps to the frame edge, the containment test reduces to x >= half+margin,
    // independent of zoom) \u2014 so it falls through to this and eases out to the raw
    // frame. That IS "head in the corner does nothing"; holding the last crop
    // instead would freeze on a shot the subject is walking out of.
    //
    // What the relaxation actually buys is the other axis: a subject too BIG for
    // the requested zoom (a close-up) backs the crop off until they fit.
    var w_cx = 0.5; var w_cy = 0.5; var w_s = 1.0;
    for (var t = 0; t <= 25; t++) {
        let z = params.zoom + (1.0 - params.zoom) * (f32(t) / 25.0);
        let s = 1.0 / z;
        let cx = clamp(0.5 + params.gravity * (subj.x - 0.5), s * 0.5, 1.0 - s * 0.5);
        let cy = clamp(0.5 + params.gravity * (subj.y - 0.5), s * 0.5, 1.0 - s * 0.5);
        if (abs(subj.x - cx) + half_x + params.margin <= s * 0.5 &&
            abs(subj.y - cy) + half_y + params.margin <= s * 0.5) {
            w_cx = cx; w_cy = cy; w_s = s;
            break;
        }
    }
    // size 0 = uninitialised: snap rather than easing in from nothing. This is
    // also what makes manual mode "reframe once when enabled, then freeze".
    if (prev.z <= 0.0 || mode == MODE_SOLVE) {
        out_buf[0] = vec4<f16>(vec4<f32>(w_cx, w_cy, w_s, 0.0));
        return;
    }
    if (mode == MODE_HOLD) { out_buf[0] = vec4<f16>(prev); return; }

    let d = length(vec2<f32>(w_cx - prev.x, w_cy - prev.y)) + abs(w_s - prev.z);
    var moving = prev.w;
    if (d > params.deadband) { moving = 1.0; }
    else if (d < params.deadband * 0.3) { moving = 0.0; }
    if (moving < 0.5) { out_buf[0] = vec4<f16>(vec4<f32>(prev.xyz, 0.0)); return; }

    out_buf[0] = vec4<f16>(vec4<f32>(
        mix(prev.x, w_cx, params.ease),
        mix(prev.y, w_cy, params.ease),
        mix(prev.z, w_s,  params.ease),
        1.0,
    ));
}
`;var xe=class extends h{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch",[1,1,1]);o(this,"shader");this.shader=a.dtype==="f16"?Or:Dr,this.output=a.tensor(1,1,8),this.inputs=[e,i,r],this.createUniform("params","Params");let n=new ArrayBuffer(32);new Uint32Array(n,0,1)[0]=e.w*e.h;let p=new Float32Array(n,4,7);p[0]=s.zoom,p[1]=s.gravity,p[2]=s.margin,p[3]=s.deadband,p[4]=s.ease,p[5]=s.aspect,this.setUniform("params",new Uint32Array(n)),this.defaultSetup()}};var Rr=`// Apply the reframe crop (f32): sample \`src\` through the view rect. Same shape
// in and out \u2014 this is the geometric slot of the one-compositor design.
//
// Applied AFTER the effect chain (touch-up draws its mesh at FULL-frame landmark
// coords; reframing upstream would land every face effect in the wrong place),
// and to the foreground + alpha only. The background is bound separately by the
// compositor and deliberately does NOT move \u2014 you zoom toward the person, the
// virtual backdrop behind them stays put. Blur backgrounds are derived from the
// foreground, so they follow for free; no per-mode special case.
//
// rect = (cx, cy, size, moving) in frame fractions; size is a fraction of BOTH
// dims (that's what preserves aspect). size \u2264 0 means uninitialised \u2192 identity.

struct Params {
    h : u32,
    w : u32,
}

@group(0) @binding(0) var<storage, read>       src_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       rect_buf : array<vec4<f32>>;
@group(0) @binding(2) var<uniform>             params   : Params;
@group(0) @binding(3) var<storage, read_write> out_buf  : array<vec4<f32>>;

fn samp(x: i32, y: i32) -> vec4<f32> {
    let cx = clamp(x, 0, i32(params.w) - 1);
    let cy = clamp(y, 0, i32(params.h) - 1);
    return src_buf[u32(cy) * params.w + u32(cx)];
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    if (gid.x >= params.w || gid.y >= params.h) { return; }

    let r = rect_buf[0];
    var s = r.z; var rcx = r.x; var rcy = r.y;
    if (s <= 0.0) { s = 1.0; rcx = 0.5; rcy = 0.5; }   // identity until the first solve

    let fx = (rcx - s * 0.5) + ((f32(gid.x) + 0.5) / f32(params.w)) * s;
    let fy = (rcy - s * 0.5) + ((f32(gid.y) + 0.5) / f32(params.h)) * s;
    // frame fraction \u2192 texel index (a texel's centre sits at index + 0.5), so an
    // identity rect samples each texel exactly and the op is a bit-exact copy.
    let sx = fx * f32(params.w) - 0.5;
    let sy = fy * f32(params.h) - 0.5;

    let x0 = i32(floor(sx));
    let y0 = i32(floor(sy));
    let tx = sx - f32(x0);
    let ty = sy - f32(y0);

    let top = mix(samp(x0, y0),     samp(x0 + 1, y0),     tx);
    let bot = mix(samp(x0, y0 + 1), samp(x0 + 1, y0 + 1), tx);
    out_buf[gid.y * params.w + gid.x] = mix(top, bot, ty);
}
`;var Ir=`enable f16;

// Apply the reframe crop (f16 storage, f32 math): sample \`src\` through the view rect. Same shape
// in and out \u2014 this is the geometric slot of the one-compositor design.
//
// Applied AFTER the effect chain (touch-up draws its mesh at FULL-frame landmark
// coords; reframing upstream would land every face effect in the wrong place),
// and to the foreground + alpha only. The background is bound separately by the
// compositor and deliberately does NOT move \u2014 you zoom toward the person, the
// virtual backdrop behind them stays put. Blur backgrounds are derived from the
// foreground, so they follow for free; no per-mode special case.
//
// rect = (cx, cy, size, moving) in frame fractions; size is a fraction of BOTH
// dims (that's what preserves aspect). size \u2264 0 means uninitialised \u2192 identity.

struct Params {
    h : u32,
    w : u32,
}

@group(0) @binding(0) var<storage, read>       src_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       rect_buf : array<vec4<f16>>;
@group(0) @binding(2) var<uniform>             params   : Params;
@group(0) @binding(3) var<storage, read_write> out_buf  : array<vec4<f16>>;

fn samp(x: i32, y: i32) -> vec4<f32> {
    let cx = clamp(x, 0, i32(params.w) - 1);
    let cy = clamp(y, 0, i32(params.h) - 1);
    return vec4<f32>(src_buf[u32(cy) * params.w + u32(cx)]);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    if (gid.x >= params.w || gid.y >= params.h) { return; }

    let r = vec4<f32>(rect_buf[0]);
    var s = r.z; var rcx = r.x; var rcy = r.y;
    if (s <= 0.0) { s = 1.0; rcx = 0.5; rcy = 0.5; }   // identity until the first solve

    let fx = (rcx - s * 0.5) + ((f32(gid.x) + 0.5) / f32(params.w)) * s;
    let fy = (rcy - s * 0.5) + ((f32(gid.y) + 0.5) / f32(params.h)) * s;
    // frame fraction \u2192 texel index (a texel's centre sits at index + 0.5), so an
    // identity rect samples each texel exactly and the op is a bit-exact copy.
    let sx = fx * f32(params.w) - 0.5;
    let sy = fy * f32(params.h) - 0.5;

    let x0 = i32(floor(sx));
    let y0 = i32(floor(sy));
    let tx = sx - f32(x0);
    let ty = sy - f32(y0);

    let top = mix(samp(x0, y0),     samp(x0 + 1, y0),     tx);
    let bot = mix(samp(x0, y0 + 1), samp(x0 + 1, y0 + 1), tx);
    out_buf[gid.y * params.w + gid.x] = vec4<f16>(mix(top, bot, ty));
}
`;var ye=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Ir:Rr,this.output=a.tensor(e.h,e.w,4),this.inputs=[e,i],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),1]}};var Mr=`// Box-driven square crop + bilinear resample + channel normalization (f32).
// Reads the box tensor (FaceBoxFromHeatmaps output: cx, cy, halfSide, score in
// frame fractions; halfSide as a fraction of frame WIDTH) and emits the
// landmark model's input: ((rgb - mean) / std), .w = 0.
//
// Sampling mirrors landmark training's warpAffine: src = center + (u - out/2)
// \xB7 side/out \u2014 u is the integer output pixel index (cv2 convention).

struct Params {
    in_h  : u32,
    in_w  : u32,
    out_h : u32,
    out_w : u32,
    slot  : u32,        // box-tensor slot (multi-face); 0 for the single-face path
    pad0  : u32,
    pad1  : u32,
    pad2  : u32,
    mean  : vec4<f32>,   // .xyz used
    stdev : vec4<f32>,   // .xyz used
}

@group(0) @binding(0) var<storage, read>       frame_buf : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       box_buf   : array<vec4<f32>>;
@group(0) @binding(2) var<uniform>             params    : Params;
@group(0) @binding(3) var<storage, read_write> out_buf   : array<vec4<f32>>;

fn samp(x: i32, y: i32, W: i32, H: i32) -> vec4<f32> {
    let cx = clamp(x, 0, W - 1);
    let cy = clamp(y, 0, H - 1);
    return frame_buf[u32(cy) * u32(W) + u32(cx)];
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    if (x >= params.out_w || y >= params.out_h) { return; }

    let W = i32(params.in_w);
    let H = i32(params.in_h);
    let box = box_buf[params.slot];
    let cx   = box.x * f32(params.in_w);
    let cy   = box.y * f32(params.in_h);
    let side = 2.0 * box.z * f32(params.in_w);   // square in frame px

    let sx = clamp(cx + (f32(x) - f32(params.out_w) * 0.5) * side / f32(params.out_w), 0.0, f32(W - 1));
    let sy = clamp(cy + (f32(y) - f32(params.out_h) * 0.5) * side / f32(params.out_h), 0.0, f32(H - 1));

    let x0 = i32(floor(sx));
    let y0 = i32(floor(sy));
    let tx = sx - f32(x0);
    let ty = sy - f32(y0);

    let top = mix(samp(x0, y0, W, H), samp(x0 + 1, y0, W, H), tx);
    let bot = mix(samp(x0, y0 + 1, W, H), samp(x0 + 1, y0 + 1, W, H), tx);
    let v = mix(top, bot, ty);

    let n = (v.rgb - params.mean.rgb) / params.stdev.rgb;
    out_buf[y * params.out_w + x] = vec4<f32>(n, 0.0);
}
`;var zr=`enable f16;

// Box-driven square crop + bilinear resample + channel normalization (f16 storage, f32 math).
// Reads the box tensor (FaceBoxFromHeatmaps output: cx, cy, halfSide, score in
// frame fractions; halfSide as a fraction of frame WIDTH) and emits the
// landmark model's input: ((rgb - mean) / std), .w = 0.
//
// Sampling mirrors landmark training's warpAffine: src = center + (u - out/2)
// \xB7 side/out \u2014 u is the integer output pixel index (cv2 convention).

struct Params {
    in_h  : u32,
    in_w  : u32,
    out_h : u32,
    out_w : u32,
    slot  : u32,        // box-tensor slot (multi-face); 0 for the single-face path
    pad0  : u32,
    pad1  : u32,
    pad2  : u32,
    mean  : vec4<f32>,   // .xyz used
    stdev : vec4<f32>,   // .xyz used
}

@group(0) @binding(0) var<storage, read>       frame_buf : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       box_buf   : array<vec4<f16>>;
@group(0) @binding(2) var<uniform>             params    : Params;
@group(0) @binding(3) var<storage, read_write> out_buf   : array<vec4<f16>>;

fn samp(x: i32, y: i32, W: i32, H: i32) -> vec4<f32> {
    let cx = clamp(x, 0, W - 1);
    let cy = clamp(y, 0, H - 1);
    return vec4<f32>(frame_buf[u32(cy) * u32(W) + u32(cx)]);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    if (x >= params.out_w || y >= params.out_h) { return; }

    let W = i32(params.in_w);
    let H = i32(params.in_h);
    let box = vec4<f32>(box_buf[params.slot]);
    let cx   = box.x * f32(params.in_w);
    let cy   = box.y * f32(params.in_h);
    let side = 2.0 * box.z * f32(params.in_w);   // square in frame px

    let sx = clamp(cx + (f32(x) - f32(params.out_w) * 0.5) * side / f32(params.out_w), 0.0, f32(W - 1));
    let sy = clamp(cy + (f32(y) - f32(params.out_h) * 0.5) * side / f32(params.out_h), 0.0, f32(H - 1));

    let x0 = i32(floor(sx));
    let y0 = i32(floor(sy));
    let tx = sx - f32(x0);
    let ty = sy - f32(y0);

    let top = mix(samp(x0, y0, W, H), samp(x0 + 1, y0, W, H), tx);
    let bot = mix(samp(x0, y0 + 1, W, H), samp(x0 + 1, y0 + 1, W, H), tx);
    let v = mix(top, bot, ty);

    let n = (v.rgb - params.mean.rgb) / params.stdev.rgb;
    out_buf[y * params.out_w + x] = vec4<f16>(vec4<f32>(n, 0.0));
}
`;var we=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?zr:Mr,this.output=a.tensor(r.outH,r.outW,4),this.inputs=[e,i];let s=r.slot??0;if(s>=i.w*i.h)throw new Error(`CropResample: slot ${s} out of range for a ${i.h}\xD7${i.w} box tensor`);this.createUniform("params","Params");let n=new ArrayBuffer(64),p=new Uint32Array(n,0,5);p[0]=e.h,p[1]=e.w,p[2]=r.outH,p[3]=r.outW,p[4]=s,new Float32Array(n,32,4).set([...r.mean,0]),new Float32Array(n,48,4).set([...r.std,1]),this.setUniform("params",new Uint32Array(n)),this.defaultSetup(),this.dispatch=[Math.ceil(r.outW/8),Math.ceil(r.outH/8),1]}};var Hr=`// Landmark overlay (f32) \u2014 draws the image, then VERTEX-PULLS landmark dots
// straight from the LandmarkNet output tensor: the vertex shader fetches
// landmark i from the storage buffer and transforms crop coords \u2192 canvas NDC
// via the box tensor. The per-frame landmark data never touches the CPU.
//
// Entry points: vs_img/fs_img (fullscreen image, 6 verts) and vs_pts/fs_pts
// (count \xD7 6 verts \u2014 one quad per landmark; WebGPU has no point size).

struct Params {
    img_w      : u32,
    count      : u32,
    thresh     : f32,   // hide all dots when box score < thresh
    point_size : f32,   // dot diameter in canvas px
    slot       : u32,   // box-tensor slot to read (multi-face); 0 = single-face
    color      : vec4<f32>,
    canvas     : vec4<f32>,   // .xy = canvas w, h
}

@group(0) @binding(0) var<storage, read> image_buf : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> lm_buf    : array<vec4<f32>>;   // 478 \xD7 (x, y), [0,1] crop coords
@group(0) @binding(2) var<storage, read> box_buf   : array<vec4<f32>>;   // (cx, cy, halfSide/W, score) frame fractions
@group(0) @binding(3) var<uniform>       params    : Params;

// \u2500\u2500 image pass \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

struct VOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs_img(@builtin(vertex_index) vi: u32) -> VOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

@fragment
fn fs_img(in: VOut) -> @location(0) vec4<f32> {
    let i = u32(in.pos.y) * params.img_w + u32(in.pos.x);
    return vec4<f32>(image_buf[i].rgb, 1.0);
}

// \u2500\u2500 landmark dots \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

@vertex
fn vs_pts(@builtin(vertex_index) vi: u32) -> VOut {
    let i      = vi / 6u;
    let corner = vi % 6u;
    var out: VOut;

    let box = box_buf[params.slot];
    if (box.w < params.thresh || i >= params.count) {
        out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);   // clipped away
        return out;
    }

    // Landmark i: two (x, y) pairs per vec4.
    var g = lm_buf[i / 2u];
    let lx = g[(i % 2u) * 2u];
    let ly = g[(i % 2u) * 2u + 1u];

    // Crop coords [0,1] \u2192 frame fractions. halfSide is a fraction of WIDTH;
    // the y half-extent rescales by the canvas aspect (the box is px-square).
    let hsx = box.z;
    let hsy = box.z * params.canvas.x / params.canvas.y;
    let px = (box.x - hsx) + lx * 2.0 * hsx;
    let py = (box.y - hsy) + ly * 2.0 * hsy;

    let corners = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    let off = corners[corner] * params.point_size / params.canvas.xy;   // NDC half-extents \xD72
    out.pos = vec4<f32>(px * 2.0 - 1.0 + off.x, 1.0 - 2.0 * py + off.y, 0.0, 1.0);
    return out;
}

@fragment
fn fs_pts(in: VOut) -> @location(0) vec4<f32> {
    return vec4<f32>(params.color.rgb, 1.0);
}
`;var Nr=`enable f16;

// Landmark overlay (f16 storage, f32 math) \u2014 draws the image, then VERTEX-PULLS landmark dots
// straight from the LandmarkNet output tensor: the vertex shader fetches
// landmark i from the storage buffer and transforms crop coords \u2192 canvas NDC
// via the box tensor. The per-frame landmark data never touches the CPU.
//
// Entry points: vs_img/fs_img (fullscreen image, 6 verts) and vs_pts/fs_pts
// (count \xD7 6 verts \u2014 one quad per landmark; WebGPU has no point size).

struct Params {
    img_w      : u32,
    count      : u32,
    thresh     : f32,   // hide all dots when box score < thresh
    point_size : f32,   // dot diameter in canvas px
    slot       : u32,   // box-tensor slot to read (multi-face); 0 = single-face
    color      : vec4<f32>,
    canvas     : vec4<f32>,   // .xy = canvas w, h
}

@group(0) @binding(0) var<storage, read> image_buf : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> lm_buf    : array<vec4<f16>>;   // 478 \xD7 (x, y), [0,1] crop coords
@group(0) @binding(2) var<storage, read> box_buf   : array<vec4<f16>>;   // (cx, cy, halfSide/W, score) frame fractions
@group(0) @binding(3) var<uniform>       params    : Params;

// \u2500\u2500 image pass \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

struct VOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs_img(@builtin(vertex_index) vi: u32) -> VOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

@fragment
fn fs_img(in: VOut) -> @location(0) vec4<f32> {
    let i = u32(in.pos.y) * params.img_w + u32(in.pos.x);
    return vec4<f32>(vec3<f32>(image_buf[i].rgb), 1.0);
}

// \u2500\u2500 landmark dots \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

@vertex
fn vs_pts(@builtin(vertex_index) vi: u32) -> VOut {
    let i      = vi / 6u;
    let corner = vi % 6u;
    var out: VOut;

    let box = vec4<f32>(box_buf[params.slot]);
    if (box.w < params.thresh || i >= params.count) {
        out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);   // clipped away
        return out;
    }

    // Landmark i: two (x, y) pairs per vec4.
    var g = vec4<f32>(lm_buf[i / 2u]);
    let lx = g[(i % 2u) * 2u];
    let ly = g[(i % 2u) * 2u + 1u];

    // Crop coords [0,1] \u2192 frame fractions. halfSide is a fraction of WIDTH;
    // the y half-extent rescales by the canvas aspect (the box is px-square).
    let hsx = box.z;
    let hsy = box.z * params.canvas.x / params.canvas.y;
    let px = (box.x - hsx) + lx * 2.0 * hsx;
    let py = (box.y - hsy) + ly * 2.0 * hsy;

    let corners = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    let off = corners[corner] * params.point_size / params.canvas.xy;   // NDC half-extents \xD72
    out.pos = vec4<f32>(px * 2.0 - 1.0 + off.x, 1.0 - 2.0 * py + off.y, 0.0, 1.0);
    return out;
}

@fragment
fn fs_pts(in: VOut) -> @location(0) vec4<f32> {
    return vec4<f32>(params.color.rgb, 1.0);
}
`;var Te=class{constructor(t,a,e,i,r){o(this,"backend",t);o(this,"imgPipeline");o(this,"ptsPipeline");o(this,"imgBindGroup");o(this,"ptsBindGroup");o(this,"count");o(this,"drawImage");o(this,"outputView",null);if(e.c<r.count*2)throw new Error(`LandmarkOverlay: landmarks tensor holds ${e.c/2} points < count ${r.count}`);let s=r.slot??0;if(s>=i.w*i.h)throw new Error(`LandmarkOverlay: slot ${s} out of range for a ${i.h}\xD7${i.w} box tensor`);this.count=r.count,this.drawImage=r.drawImage??!0;let n=t.device,p=n.createBuffer({size:64,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),c=new ArrayBuffer(64),l=new Uint32Array(c,0,2);l[0]=a.w,l[1]=r.count;let f=new Float32Array(c,8,2);f[0]=r.thresh,f[1]=r.pointSize,new Uint32Array(c,16,1)[0]=s,new Float32Array(c,32,4).set([...r.color,1]),new Float32Array(c,48,4).set([a.w,a.h,0,0]),n.queue.writeBuffer(p,0,c);let g=n.createShaderModule({code:t.dtype==="f16"?Nr:Hr}),v=[{format:t.canvasFormat}];this.imgPipeline=n.createRenderPipeline({layout:"auto",vertex:{module:g,entryPoint:"vs_img"},fragment:{module:g,entryPoint:"fs_img",targets:v},primitive:{topology:"triangle-list"}}),this.ptsPipeline=n.createRenderPipeline({layout:"auto",vertex:{module:g,entryPoint:"vs_pts"},fragment:{module:g,entryPoint:"fs_pts",targets:v},primitive:{topology:"triangle-list"}}),this.imgBindGroup=n.createBindGroup({layout:this.imgPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:a.buffer}},{binding:3,resource:{buffer:p}}]}),this.ptsBindGroup=n.createBindGroup({layout:this.ptsPipeline.getBindGroupLayout(0),entries:[{binding:1,resource:{buffer:e.buffer}},{binding:2,resource:{buffer:i.buffer}},{binding:3,resource:{buffer:p}}]})}setOutput(t){this.outputView=t.createView()}run(){if(!this.outputView)throw new Error("LandmarkOverlayWebGPU.run() called before setOutput()");let t=this.backend.batchEncoder(),a=t??this.backend.device.createCommandEncoder(),e=a.beginRenderPass({colorAttachments:[{view:this.outputView,clearValue:[0,0,0,1],loadOp:this.drawImage?"clear":"load",storeOp:"store"}]});this.drawImage&&(e.setPipeline(this.imgPipeline),e.setBindGroup(0,this.imgBindGroup),e.draw(6)),e.setPipeline(this.ptsPipeline),e.setBindGroup(0,this.ptsBindGroup),e.draw(this.count*6),e.end(),t||this.backend.device.queue.submit([a.finish()]),this.outputView=null}};var or=`// UV-space face touch-up (f32) \u2014 five passes, one module:
//   unwrap    : canonical mesh \u2192 512\xB2 atlas; vertex at canonical UV, textured
//               by the frame at its landmark's position (vertex-pulled from the
//               landmark tensor, crop \u2192 frame via the box tensor). The
//               rasterizer's barycentric interpolation IS the piecewise-affine
//               warp \u2014 one draw call.
//   blur \xD72   : separable gaussian on the atlas (freq-sep low band). Uses the
//               framebuffer-aligned vquad_fb so read row == write row and no
//               vertical flip accumulates across passes (WebGPU NDC-y is up,
//               texel rows are down).
//   combine   : low + (atlas \u2212 low) \xB7 detail \u2014 smooths skin, keeps pores.
//   composite : frame passthrough, then the mesh drawn at landmark screen
//               positions sampling the smoothed atlas, blended by the static
//               weight mask \xD7 strength. Score-gated: no face \u2192 passthrough.
//
// Landmarks are [0,1] CROP coords; the box tensor (cx, cy, halfSide/W, score,
// frame fractions) turns them into frame fractions in the vertex shaders \u2014
// the whole path stays GPU-resident.

struct Uni {
    frame_w  : u32,
    frame_h  : u32,
    sigma    : f32,
    detail   : f32,
    strength : f32,
    thresh   : f32,
    dir      : vec2<f32>,   // blur step (1/atlas, 0) or (0, 1/atlas)
    canvas   : vec2<f32>,   // frame w, h (aspect for the box y half-extent)
    slots    : u32,         // faces packed into lm_buf / box_buf (1 or 4)
    grid     : u32,         // atlas tile grid: 1 \u2192 whole atlas, 2 \u2192 2\xD72 tiles
}

@group(0) @binding(0) var<storage, read> frame_buf : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> lm_buf    : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> box_buf   : array<vec4<f32>>;
@group(0) @binding(3) var<uniform>       uni       : Uni;
@group(0) @binding(4) var samp : sampler;
@group(0) @binding(5) var tex0 : texture_2d<f32>;
@group(0) @binding(6) var tex1 : texture_2d<f32>;

// Bilinear sample of the frame tensor buffer at frame-fraction coords.
fn frame_at(px: i32, py: i32) -> vec3<f32> {
    let x = clamp(px, 0, i32(uni.frame_w) - 1);
    let y = clamp(py, 0, i32(uni.frame_h) - 1);
    return frame_buf[u32(y) * uni.frame_w + u32(x)].rgb;
}
fn frame_bilinear(f: vec2<f32>) -> vec3<f32> {
    let sx = clamp(f.x * f32(uni.frame_w) - 0.5, 0.0, f32(uni.frame_w - 1u));
    let sy = clamp(f.y * f32(uni.frame_h) - 0.5, 0.0, f32(uni.frame_h - 1u));
    let x0 = i32(floor(sx));
    let y0 = i32(floor(sy));
    let tx = sx - f32(x0);
    let ty = sy - f32(y0);
    let top = mix(frame_at(x0, y0),     frame_at(x0 + 1, y0),     tx);
    let bot = mix(frame_at(x0, y0 + 1), frame_at(x0 + 1, y0 + 1), tx);
    return mix(top, bot, ty);
}

// Landmark i \u2192 (frame-fraction x, y, score). halfSide is a fraction of frame
// WIDTH; the y half-extent rescales by the aspect (the box is px-square).
fn lm_frame(i: u32, face: u32) -> vec3<f32> {
    let box = box_buf[face];
    // lm_buf packs \`slots\` faces \xD7 478 landmarks (ChannelConcat of the K
    // LandmarkNet outputs); 478 is even, so face f starts on a vec4 boundary.
    let gi = face * 478u + i;
    var g = lm_buf[gi / 2u];
    let lx = g[(gi % 2u) * 2u];
    let ly = g[(gi % 2u) * 2u + 1u];
    let hsx = box.z;
    let hsy = box.z * uni.canvas.x / uni.canvas.y;
    return vec3<f32>((box.x - hsx) + lx * 2.0 * hsx, (box.y - hsy) + ly * 2.0 * hsy, box.w);
}

// Face \`face\` owns tile (face % grid, face / grid) of the atlas. grid=1 (K=1)
// maps to the whole atlas \u2014 i.e. the single-face layout, unchanged.
fn tile_uv(uv: vec2<f32>, face: u32) -> vec2<f32> {
    let g = f32(uni.grid);
    return (uv + vec2<f32>(f32(face % uni.grid), f32(face / uni.grid))) / g;
}

// The tile containing \`uv\`, as (lo.x, lo.y, hi.x, hi.y) \u2014 filter passes clamp
// their taps to it so one face's skin can't bleed into a neighbour's tile.
fn tile_bounds(uv: vec2<f32>) -> vec4<f32> {
    let g = f32(uni.grid);
    let t = floor(clamp(uv, vec2<f32>(0.0), vec2<f32>(0.99999)) * g);
    return vec4<f32>(t / g, (t + vec2<f32>(1.0, 1.0)) / g);
}

// \u2500\u2500 unwrap: mesh \u2192 atlas \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

struct UnwrapOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) src: vec2<f32>,   // frame-fraction sample position
};

@vertex
fn vs_unwrap(@builtin(instance_index) inst: u32,
             @location(0) a_uv: vec2<f32>, @location(1) a_idx: f32) -> UnwrapOut {
    var out: UnwrapOut;
    let l = lm_frame(u32(a_idx), inst);
    if (l.z < uni.thresh) {
        out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
        return out;
    }
    out.src = l.xy;
    let uv = tile_uv(a_uv, inst);
    out.pos = vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - 2.0 * uv.y, 0.0, 1.0);   // atlas row == uv.y
    return out;
}

@fragment
fn fs_unwrap(in: UnwrapOut) -> @location(0) vec4<f32> {
    return vec4<f32>(frame_bilinear(in.src), 1.0);
}

// \u2500\u2500 fullscreen quads \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

struct QOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

// Framebuffer-aligned uv for FILTER passes: uv.y equals the output texel's
// row so read == write and no flip accumulates.
@vertex
fn vs_quad_fb(@builtin(vertex_index) vi: u32) -> QOut {
    let p = array<vec2<f32>, 3>(vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
    var out: QOut;
    out.pos = vec4<f32>(p[vi], 0.0, 1.0);
    out.uv = vec2<f32>(p[vi].x * 0.5 + 0.5, 0.5 - p[vi].y * 0.5);
    return out;
}

@fragment
fn fs_blur(in: QOut) -> @location(0) vec4<f32> {
    // dir is always \xB11/ATLAS, so this recovers the atlas texel size.
    let tb = tile_bounds(in.uv);
    let ht = max(uni.dir.x, uni.dir.y) * 0.5;
    let lo = tb.xy + ht;
    let hi = tb.zw - ht;
    let s = max(uni.sigma, 0.001);
    let R = i32(clamp(ceil(s * 2.5), 1.0, 48.0));
    var sum = vec4<f32>(0.0);
    var wsum = 0.0;
    for (var i = -48; i <= 48; i++) {
        if (i < -R || i > R) { continue; }
        let w = exp(-f32(i * i) / (2.0 * s * s));
        sum += textureSample(tex0, samp, clamp(in.uv + uni.dir * f32(i), lo, hi)) * w;
        wsum += w;
    }
    return sum / wsum;
}

@fragment
fn fs_combine(in: QOut) -> @location(0) vec4<f32> {
    let a  = textureSample(tex0, samp, in.uv);
    let lo = textureSample(tex1, samp, in.uv);
    return clamp(lo + (a - lo) * uni.detail, vec4<f32>(0.0), vec4<f32>(1.0));
}

// Single-pass edge-preserving bilateral (style 'bilateral'). uni.dir carries
// the 2D texel size here; range sigma 0.15 (edge stop), spatial radius \u2264 12.
@fragment
fn fs_bilateral(in: QOut) -> @location(0) vec4<f32> {
    let btb = tile_bounds(in.uv);
    let bht = max(uni.dir.x, uni.dir.y) * 0.5;
    let blo = btb.xy + bht;
    let bhi = btb.zw - bht;
    let ss = max(uni.sigma, 0.001);
    let R = i32(clamp(ceil(ss), 1.0, 12.0));
    let sr = 0.15;
    let c = textureSample(tex0, samp, in.uv).rgb;
    var sum = vec3<f32>(0.0);
    var wsum = 0.0;
    for (var y = -12; y <= 12; y++) {
        if (y < -R || y > R) { continue; }
        for (var x = -12; x <= 12; x++) {
            if (x < -R || x > R) { continue; }
            let sc = textureSample(tex0, samp, clamp(in.uv + uni.dir * vec2<f32>(f32(x), f32(y)), blo, bhi)).rgb;
            let ws = exp(-f32(x * x + y * y) / (2.0 * ss * ss));
            let d = sc - c;
            let wr = exp(-dot(d, d) / (2.0 * sr * sr));
            sum += sc * ws * wr;
            wsum += ws * wr;
        }
    }
    return vec4<f32>(sum / wsum, 1.0);
}

// \u2500\u2500 composite: passthrough + mesh over the face \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

@vertex
fn vs_pass(@builtin(vertex_index) vi: u32) -> QOut {
    let p = array<vec2<f32>, 3>(vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
    var out: QOut;
    out.pos = vec4<f32>(p[vi], 0.0, 1.0);
    out.uv = vec2<f32>(0.0);
    return out;
}

@fragment
fn fs_pass(in: QOut) -> @location(0) vec4<f32> {
    let i = u32(in.pos.y) * uni.frame_w + u32(in.pos.x);
    return vec4<f32>(frame_buf[i].rgb, 1.0);
}

struct CompOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,      // TILED atlas uv \u2014 the atlas is per-face
    @location(1) src: vec2<f32>,     // frame-fraction position
    @location(2) uv_mask: vec2<f32>, // UNTILED canonical uv \u2014 the weight mask is
                                     // one static 512\xB2 asset shared by every face
};

@vertex
fn vs_comp(@builtin(instance_index) inst: u32,
           @location(0) a_uv: vec2<f32>, @location(1) a_idx: f32) -> CompOut {
    var out: CompOut;
    let l = lm_frame(u32(a_idx), inst);
    if (l.z < uni.thresh) {
        out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
        return out;
    }
    out.uv = tile_uv(a_uv, inst);
    out.uv_mask = a_uv;
    out.src = l.xy;
    out.pos = vec4<f32>(l.x * 2.0 - 1.0, 1.0 - 2.0 * l.y, 0.0, 1.0);
    return out;
}

@fragment
fn fs_comp(in: CompOut) -> @location(0) vec4<f32> {
    let orig = frame_bilinear(in.src);
    let sm   = textureSample(tex0, samp, in.uv).rgb;                   // smoothed atlas \u2014 TILED
    // The weight mask is NOT tiled: it's one canonical 512\xB2 asset, so it must be
    // sampled with the untiled uv. Using the tiled uv here made every face read
    // only its quadrant OF THE MASK, stretched over the whole face \u2014 invisible at
    // slots=1 (tile_uv is identity) and badly wrong at slots=4.
    let w    = textureSample(tex1, samp, in.uv_mask).r * uni.strength; // weight mask \u2014 UNTILED
    return vec4<f32>(mix(orig, sm, w), 1.0);
}

// \u2500\u2500 stage mode: unpack the composited float texture into the output tensor \u2500\u2500
// (WebGPU tensors are storage buffers; the mesh passes need a raster target.
// copyTextureToBuffer has a 256-byte bytesPerRow constraint that arbitrary
// widths violate, so a tiny compute blit does the copy instead.)

@group(0) @binding(7) var<storage, read_write> unpack_out : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn cs_unpack(@builtin(global_invocation_id) gid: vec3<u32>) {
    if (gid.x >= uni.frame_w || gid.y >= uni.frame_h) { return; }
    let v = textureLoad(tex0, vec2<i32>(i32(gid.x), i32(gid.y)), 0);
    unpack_out[gid.y * uni.frame_w + gid.x] = v;
}
`;var ar=`enable f16;

// UV-space face touch-up (f16 storage, f32 math) \u2014 five passes, one module:
//   unwrap    : canonical mesh \u2192 512\xB2 atlas; vertex at canonical UV, textured
//               by the frame at its landmark's position (vertex-pulled from the
//               landmark tensor, crop \u2192 frame via the box tensor). The
//               rasterizer's barycentric interpolation IS the piecewise-affine
//               warp \u2014 one draw call.
//   blur \xD72   : separable gaussian on the atlas (freq-sep low band). Uses the
//               framebuffer-aligned vquad_fb so read row == write row and no
//               vertical flip accumulates across passes (WebGPU NDC-y is up,
//               texel rows are down).
//   combine   : low + (atlas \u2212 low) \xB7 detail \u2014 smooths skin, keeps pores.
//   composite : frame passthrough, then the mesh drawn at landmark screen
//               positions sampling the smoothed atlas, blended by the static
//               weight mask \xD7 strength. Score-gated: no face \u2192 passthrough.
//
// Landmarks are [0,1] CROP coords; the box tensor (cx, cy, halfSide/W, score,
// frame fractions) turns them into frame fractions in the vertex shaders \u2014
// the whole path stays GPU-resident.

struct Uni {
    frame_w  : u32,
    frame_h  : u32,
    sigma    : f32,
    detail   : f32,
    strength : f32,
    thresh   : f32,
    dir      : vec2<f32>,   // blur step (1/atlas, 0) or (0, 1/atlas)
    canvas   : vec2<f32>,   // frame w, h (aspect for the box y half-extent)
    slots    : u32,         // faces packed into lm_buf / box_buf (1 or 4)
    grid     : u32,         // atlas tile grid: 1 \u2192 whole atlas, 2 \u2192 2\xD72 tiles
}

@group(0) @binding(0) var<storage, read> frame_buf : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> lm_buf    : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> box_buf   : array<vec4<f16>>;
@group(0) @binding(3) var<uniform>       uni       : Uni;
@group(0) @binding(4) var samp : sampler;
@group(0) @binding(5) var tex0 : texture_2d<f32>;
@group(0) @binding(6) var tex1 : texture_2d<f32>;

// Bilinear sample of the frame tensor buffer at frame-fraction coords.
fn frame_at(px: i32, py: i32) -> vec3<f32> {
    let x = clamp(px, 0, i32(uni.frame_w) - 1);
    let y = clamp(py, 0, i32(uni.frame_h) - 1);
    return vec3<f32>(frame_buf[u32(y) * uni.frame_w + u32(x)].rgb);
}
fn frame_bilinear(f: vec2<f32>) -> vec3<f32> {
    let sx = clamp(f.x * f32(uni.frame_w) - 0.5, 0.0, f32(uni.frame_w - 1u));
    let sy = clamp(f.y * f32(uni.frame_h) - 0.5, 0.0, f32(uni.frame_h - 1u));
    let x0 = i32(floor(sx));
    let y0 = i32(floor(sy));
    let tx = sx - f32(x0);
    let ty = sy - f32(y0);
    let top = mix(frame_at(x0, y0),     frame_at(x0 + 1, y0),     tx);
    let bot = mix(frame_at(x0, y0 + 1), frame_at(x0 + 1, y0 + 1), tx);
    return mix(top, bot, ty);
}

// Landmark i \u2192 (frame-fraction x, y, score). halfSide is a fraction of frame
// WIDTH; the y half-extent rescales by the aspect (the box is px-square).
fn lm_frame(i: u32, face: u32) -> vec3<f32> {
    let box = vec4<f32>(box_buf[face]);
    // lm_buf packs \`slots\` faces \xD7 478 landmarks (ChannelConcat of the K
    // LandmarkNet outputs); 478 is even, so face f starts on a vec4 boundary.
    let gi = face * 478u + i;
    var g = vec4<f32>(lm_buf[gi / 2u]);
    let lx = g[(gi % 2u) * 2u];
    let ly = g[(gi % 2u) * 2u + 1u];
    let hsx = box.z;
    let hsy = box.z * uni.canvas.x / uni.canvas.y;
    return vec3<f32>((box.x - hsx) + lx * 2.0 * hsx, (box.y - hsy) + ly * 2.0 * hsy, box.w);
}

// Face \`face\` owns tile (face % grid, face / grid) of the atlas. grid=1 (K=1)
// maps to the whole atlas \u2014 i.e. the single-face layout, unchanged.
fn tile_uv(uv: vec2<f32>, face: u32) -> vec2<f32> {
    let g = f32(uni.grid);
    return (uv + vec2<f32>(f32(face % uni.grid), f32(face / uni.grid))) / g;
}

// The tile containing \`uv\`, as (lo.x, lo.y, hi.x, hi.y) \u2014 filter passes clamp
// their taps to it so one face's skin can't bleed into a neighbour's tile.
fn tile_bounds(uv: vec2<f32>) -> vec4<f32> {
    let g = f32(uni.grid);
    let t = floor(clamp(uv, vec2<f32>(0.0), vec2<f32>(0.99999)) * g);
    return vec4<f32>(t / g, (t + vec2<f32>(1.0, 1.0)) / g);
}

// \u2500\u2500 unwrap: mesh \u2192 atlas \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

struct UnwrapOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) src: vec2<f32>,   // frame-fraction sample position
};

@vertex
fn vs_unwrap(@builtin(instance_index) inst: u32,
             @location(0) a_uv: vec2<f32>, @location(1) a_idx: f32) -> UnwrapOut {
    var out: UnwrapOut;
    let l = lm_frame(u32(a_idx), inst);
    if (l.z < uni.thresh) {
        out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
        return out;
    }
    out.src = l.xy;
    let uv = tile_uv(a_uv, inst);
    out.pos = vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - 2.0 * uv.y, 0.0, 1.0);   // atlas row == uv.y
    return out;
}

@fragment
fn fs_unwrap(in: UnwrapOut) -> @location(0) vec4<f32> {
    return vec4<f32>(frame_bilinear(in.src), 1.0);
}

// \u2500\u2500 fullscreen quads \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

struct QOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

// Framebuffer-aligned uv for FILTER passes: uv.y equals the output texel's
// row so read == write and no flip accumulates.
@vertex
fn vs_quad_fb(@builtin(vertex_index) vi: u32) -> QOut {
    let p = array<vec2<f32>, 3>(vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
    var out: QOut;
    out.pos = vec4<f32>(p[vi], 0.0, 1.0);
    out.uv = vec2<f32>(p[vi].x * 0.5 + 0.5, 0.5 - p[vi].y * 0.5);
    return out;
}

@fragment
fn fs_blur(in: QOut) -> @location(0) vec4<f32> {
    // dir is always \xB11/ATLAS, so this recovers the atlas texel size.
    let tb = tile_bounds(in.uv);
    let ht = max(uni.dir.x, uni.dir.y) * 0.5;
    let lo = tb.xy + ht;
    let hi = tb.zw - ht;
    let s = max(uni.sigma, 0.001);
    let R = i32(clamp(ceil(s * 2.5), 1.0, 48.0));
    var sum = vec4<f32>(0.0);
    var wsum = 0.0;
    for (var i = -48; i <= 48; i++) {
        if (i < -R || i > R) { continue; }
        let w = exp(-f32(i * i) / (2.0 * s * s));
        sum += textureSample(tex0, samp, clamp(in.uv + uni.dir * f32(i), lo, hi)) * w;
        wsum += w;
    }
    return sum / wsum;
}

@fragment
fn fs_combine(in: QOut) -> @location(0) vec4<f32> {
    let a  = textureSample(tex0, samp, in.uv);
    let lo = textureSample(tex1, samp, in.uv);
    return clamp(lo + (a - lo) * uni.detail, vec4<f32>(0.0), vec4<f32>(1.0));
}

// Single-pass edge-preserving bilateral (style 'bilateral'). uni.dir carries
// the 2D texel size here; range sigma 0.15 (edge stop), spatial radius \u2264 12.
@fragment
fn fs_bilateral(in: QOut) -> @location(0) vec4<f32> {
    let btb = tile_bounds(in.uv);
    let bht = max(uni.dir.x, uni.dir.y) * 0.5;
    let blo = btb.xy + bht;
    let bhi = btb.zw - bht;
    let ss = max(uni.sigma, 0.001);
    let R = i32(clamp(ceil(ss), 1.0, 12.0));
    let sr = 0.15;
    let c = textureSample(tex0, samp, in.uv).rgb;
    var sum = vec3<f32>(0.0);
    var wsum = 0.0;
    for (var y = -12; y <= 12; y++) {
        if (y < -R || y > R) { continue; }
        for (var x = -12; x <= 12; x++) {
            if (x < -R || x > R) { continue; }
            let sc = textureSample(tex0, samp, clamp(in.uv + uni.dir * vec2<f32>(f32(x), f32(y)), blo, bhi)).rgb;
            let ws = exp(-f32(x * x + y * y) / (2.0 * ss * ss));
            let d = sc - c;
            let wr = exp(-dot(d, d) / (2.0 * sr * sr));
            sum += sc * ws * wr;
            wsum += ws * wr;
        }
    }
    return vec4<f32>(sum / wsum, 1.0);
}

// \u2500\u2500 composite: passthrough + mesh over the face \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

@vertex
fn vs_pass(@builtin(vertex_index) vi: u32) -> QOut {
    let p = array<vec2<f32>, 3>(vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
    var out: QOut;
    out.pos = vec4<f32>(p[vi], 0.0, 1.0);
    out.uv = vec2<f32>(0.0);
    return out;
}

@fragment
fn fs_pass(in: QOut) -> @location(0) vec4<f32> {
    let i = u32(in.pos.y) * uni.frame_w + u32(in.pos.x);
    return vec4<f32>(vec3<f32>(frame_buf[i].rgb), 1.0);
}

struct CompOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,      // TILED atlas uv \u2014 the atlas is per-face
    @location(1) src: vec2<f32>,     // frame-fraction position
    @location(2) uv_mask: vec2<f32>, // UNTILED canonical uv \u2014 the weight mask is
                                     // one static 512\xB2 asset shared by every face
};

@vertex
fn vs_comp(@builtin(instance_index) inst: u32,
           @location(0) a_uv: vec2<f32>, @location(1) a_idx: f32) -> CompOut {
    var out: CompOut;
    let l = lm_frame(u32(a_idx), inst);
    if (l.z < uni.thresh) {
        out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
        return out;
    }
    out.uv = tile_uv(a_uv, inst);
    out.uv_mask = a_uv;
    out.src = l.xy;
    out.pos = vec4<f32>(l.x * 2.0 - 1.0, 1.0 - 2.0 * l.y, 0.0, 1.0);
    return out;
}

@fragment
fn fs_comp(in: CompOut) -> @location(0) vec4<f32> {
    let orig = frame_bilinear(in.src);
    let sm   = textureSample(tex0, samp, in.uv).rgb;                   // smoothed atlas \u2014 TILED
    // The weight mask is NOT tiled: it's one canonical 512\xB2 asset, so it must be
    // sampled with the untiled uv. Using the tiled uv here made every face read
    // only its quadrant OF THE MASK, stretched over the whole face \u2014 invisible at
    // slots=1 (tile_uv is identity) and badly wrong at slots=4.
    let w    = textureSample(tex1, samp, in.uv_mask).r * uni.strength; // weight mask \u2014 UNTILED
    return vec4<f32>(mix(orig, sm, w), 1.0);
}

// \u2500\u2500 stage mode: unpack the composited float texture into the output tensor \u2500\u2500
// (WebGPU tensors are storage buffers; the mesh passes need a raster target.
// copyTextureToBuffer has a 256-byte bytesPerRow constraint that arbitrary
// widths violate, so a tiny compute blit does the copy instead.)

@group(0) @binding(7) var<storage, read_write> unpack_out : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn cs_unpack(@builtin(global_invocation_id) gid: vec3<u32>) {
    if (gid.x >= uni.frame_w || gid.y >= uni.frame_h) { return; }
    let v = textureLoad(tex0, vec2<i32>(i32(gid.x), i32(gid.y)), 0);
    unpack_out[gid.y * uni.frame_w + gid.x] = vec4<f16>(v);
}
`;var re=512,ke=class{constructor(t,a,e,i,r,s){o(this,"backend",t);o(this,"device");o(this,"passes");o(this,"uvBuf");o(this,"idxBuf");o(this,"slots");o(this,"activeSlots");o(this,"outputView",null);let n=s.slots??1;if(n!==1&&n!==4)throw new Error(`FaceTouchup: slots must be 1 or 4, got ${n}`);let p=n===4?2:1;if(i.w*i.h<n)throw new Error(`FaceTouchup: slots ${n} exceeds the ${i.h}\xD7${i.w} box tensor`);if(e.c<n*956)throw new Error(`FaceTouchup: landmarks tensor holds ${e.c/956} faces < slots ${n}`);this.slots=n,this.activeSlots=n;let c=t.device;this.device=c,this.uvBuf=c.createBuffer({size:r.uv.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST}),c.queue.writeBuffer(this.uvBuf,0,r.uv.buffer,r.uv.byteOffset,r.uv.byteLength),this.idxBuf=c.createBuffer({size:r.idx.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST}),c.queue.writeBuffer(this.idxBuf,0,r.idx.buffer,r.idx.byteOffset,r.idx.byteLength);let l=()=>c.createTexture({size:[re,re],format:"rgba8unorm",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}),f=l(),g=l(),v=l(),_=l(),x=c.createTexture({size:[r.weightMask.width,r.weightMask.height],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});c.queue.copyExternalImageToTexture({source:r.weightMask},{texture:x},[r.weightMask.width,r.weightMask.height]);let b=c.createSampler({magFilter:"linear",minFilter:"linear"}),y=W=>{let L=c.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),H=new ArrayBuffer(48),k=new Uint32Array(H,0,2);k[0]=a.w,k[1]=a.h;let G=new Float32Array(H,8,8);return G[0]=W.sigma??0,G[1]=s.detail,G[2]=s.strength,G[3]=s.thresh,G[4]=W.dirX??0,G[5]=W.dirY??0,G[6]=a.w,G[7]=a.h,new Uint32Array(H,40,2).set([n,p]),c.queue.writeBuffer(L,0,H),L},U=y({}),B=y({sigma:s.amount,dirX:1/re}),N=y({sigma:s.amount,dirY:1/re}),V=y({sigma:s.amount,dirX:1/re,dirY:1/re}),Y=c.createShaderModule({code:t.dtype==="f16"?ar:or}),Q=[{arrayStride:8,attributes:[{shaderLocation:0,offset:0,format:"float32x2"}]},{arrayStride:4,attributes:[{shaderLocation:1,offset:0,format:"float32"}]}],F=(W,L,H,k)=>c.createRenderPipeline({layout:"auto",vertex:{module:Y,entryPoint:W,buffers:k?Q:[]},fragment:{module:Y,entryPoint:L,targets:[{format:H}]},primitive:{topology:"triangle-list"}}),A=(W,L,H)=>c.createBindGroup({layout:W.getBindGroupLayout(0),entries:[...H,{binding:3,resource:{buffer:L}}]}),X=(W,L)=>({binding:W,resource:{buffer:L}}),S=(W,L)=>({binding:W,resource:L.createView()}),D=a.buffer,M=e.buffer,z=i.buffer,J=F("vs_unwrap","fs_unwrap","rgba8unorm",!0),oe=F("vs_pass","fs_pass",t.canvasFormat,!1),ae=F("vs_comp","fs_comp",t.canvasFormat,!0),ne=(s.style??"freq-sep")==="bilateral"?(()=>{let W=F("vs_quad_fb","fs_bilateral","rgba8unorm",!1);return[{pipeline:W,target:_.createView(),verts:3,mesh:!1,load:!1,bind:A(W,V,[{binding:4,resource:b},S(5,f)])}]})():(()=>{let W=F("vs_quad_fb","fs_blur","rgba8unorm",!1),L=F("vs_quad_fb","fs_combine","rgba8unorm",!1);return[{pipeline:W,target:g.createView(),verts:3,mesh:!1,load:!1,bind:A(W,B,[{binding:4,resource:b},S(5,f)])},{pipeline:W,target:v.createView(),verts:3,mesh:!1,load:!1,bind:A(W,N,[{binding:4,resource:b},S(5,g)])},{pipeline:L,target:_.createView(),verts:3,mesh:!1,load:!1,bind:A(L,U,[{binding:4,resource:b},S(5,f),S(6,v)])}]})();this.passes=[{pipeline:J,target:f.createView(),verts:r.count,mesh:!0,load:!1,bind:A(J,U,[X(0,D),X(1,M),X(2,z)])},...ne,{pipeline:oe,target:null,verts:3,mesh:!1,load:!1,bind:A(oe,U,[X(0,D)])},{pipeline:ae,target:null,verts:r.count,mesh:!0,load:!0,bind:A(ae,U,[X(0,D),X(1,M),X(2,z),{binding:4,resource:b},S(5,_),S(6,x)])}]}setOutput(t){this.outputView=t.createView()}run(){if(!this.outputView)throw new Error("FaceTouchupWebGPU.run() called before setOutput()");let t=this.backend.batchEncoder(),a=t??this.device.createCommandEncoder();for(let e of this.passes){let i=a.beginRenderPass({colorAttachments:[{view:e.target??this.outputView,clearValue:[0,0,0,1],loadOp:e.load?"load":"clear",storeOp:"store"}]});i.setPipeline(e.pipeline),i.setBindGroup(0,e.bind),e.mesh&&(i.setVertexBuffer(0,this.uvBuf),i.setVertexBuffer(1,this.idxBuf)),i.draw(e.verts,e.mesh?this.activeSlots:1),i.end()}t||this.device.queue.submit([a.finish()]),this.outputView=null}},Pe=class{constructor(t,a,e,i,r,s){o(this,"backend",t);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"device");o(this,"passes");o(this,"unpackPipeline");o(this,"unpackBind");o(this,"unpackDispatch");o(this,"uvBuf");o(this,"idxBuf");o(this,"meshCount");o(this,"slots");o(this,"activeSlots");let p=s.slots??1;if(p!==1&&p!==4)throw new Error(`FaceTouchup: slots must be 1 or 4, got ${p}`);let c=p===4?2:1;if(i.w*i.h<p)throw new Error(`FaceTouchup: slots ${p} exceeds the ${i.h}\xD7${i.w} box tensor`);if(e.c<p*956)throw new Error(`FaceTouchup: landmarks tensor holds ${e.c/956} faces < slots ${p}`);this.slots=p,this.activeSlots=p;let l=t.device;this.device=l,this.inputs=[a,e,i],this.output=t.tensor(a.h,a.w,4),this.meshCount=r.count,this.uvBuf=l.createBuffer({size:r.uv.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST}),l.queue.writeBuffer(this.uvBuf,0,r.uv.buffer,r.uv.byteOffset,r.uv.byteLength),this.idxBuf=l.createBuffer({size:r.idx.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST}),l.queue.writeBuffer(this.idxBuf,0,r.idx.buffer,r.idx.byteOffset,r.idx.byteLength);let f=()=>l.createTexture({size:[512,512],format:"rgba8unorm",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}),g=f(),v=f(),_=f(),x=f(),b=t.dtype==="f16"?"rgba16float":"rgba32float",y=l.createTexture({size:[a.w,a.h],format:b,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}),U=l.createTexture({size:[r.weightMask.width,r.weightMask.height],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});l.queue.copyExternalImageToTexture({source:r.weightMask},{texture:U},[r.weightMask.width,r.weightMask.height]);let B=l.createSampler({magFilter:"linear",minFilter:"linear"}),N=k=>{let G=l.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),j=new ArrayBuffer(48),ue=new Uint32Array(j,0,2);ue[0]=a.w,ue[1]=a.h;let q=new Float32Array(j,8,8);return q[0]=k.sigma??0,q[1]=s.detail,q[2]=s.strength,q[3]=s.thresh,q[4]=k.dirX??0,q[5]=k.dirY??0,q[6]=a.w,q[7]=a.h,new Uint32Array(j,40,2).set([p,c]),l.queue.writeBuffer(G,0,j),G},V=N({}),Y=N({sigma:s.amount,dirX:1/512}),Q=N({sigma:s.amount,dirY:1/512}),F=N({sigma:s.amount,dirX:1/512,dirY:1/512}),A=l.createShaderModule({code:t.dtype==="f16"?ar:or}),X=[{arrayStride:8,attributes:[{shaderLocation:0,offset:0,format:"float32x2"}]},{arrayStride:4,attributes:[{shaderLocation:1,offset:0,format:"float32"}]}],S=(k,G,j,ue)=>l.createRenderPipeline({layout:"auto",vertex:{module:A,entryPoint:k,buffers:ue?X:[]},fragment:{module:A,entryPoint:G,targets:[{format:j}]},primitive:{topology:"triangle-list"}}),D=(k,G,j)=>l.createBindGroup({layout:k.getBindGroupLayout(0),entries:[...j,{binding:3,resource:{buffer:G}}]}),M=(k,G)=>({binding:k,resource:{buffer:G}}),z=(k,G)=>({binding:k,resource:G.createView()}),J=a.buffer,oe=e.buffer,ae=i.buffer,ne=S("vs_unwrap","fs_unwrap","rgba8unorm",!0),W=S("vs_pass","fs_pass",b,!1),L=S("vs_comp","fs_comp",b,!0),H=(s.style??"freq-sep")==="bilateral"?(()=>{let k=S("vs_quad_fb","fs_bilateral","rgba8unorm",!1);return[{pipeline:k,target:x.createView(),verts:3,mesh:!1,load:!1,bind:D(k,F,[{binding:4,resource:B},z(5,g)])}]})():(()=>{let k=S("vs_quad_fb","fs_blur","rgba8unorm",!1),G=S("vs_quad_fb","fs_combine","rgba8unorm",!1);return[{pipeline:k,target:v.createView(),verts:3,mesh:!1,load:!1,bind:D(k,Y,[{binding:4,resource:B},z(5,g)])},{pipeline:k,target:_.createView(),verts:3,mesh:!1,load:!1,bind:D(k,Q,[{binding:4,resource:B},z(5,v)])},{pipeline:G,target:x.createView(),verts:3,mesh:!1,load:!1,bind:D(G,V,[{binding:4,resource:B},z(5,g),z(6,_)])}]})();this.passes=[{pipeline:ne,target:g.createView(),verts:r.count,mesh:!0,load:!1,bind:D(ne,V,[M(0,J),M(1,oe),M(2,ae)])},...H,{pipeline:W,target:y.createView(),verts:3,mesh:!1,load:!1,bind:D(W,V,[M(0,J)])},{pipeline:L,target:y.createView(),verts:r.count,mesh:!0,load:!0,bind:D(L,V,[M(0,J),M(1,oe),M(2,ae),{binding:4,resource:B},z(5,x),z(6,U)])}],this.unpackPipeline=l.createComputePipeline({layout:"auto",compute:{module:A,entryPoint:"cs_unpack"}}),this.unpackBind=D(this.unpackPipeline,V,[z(5,y),M(7,this.output.buffer)]),this.unpackDispatch=[Math.ceil(a.w/8),Math.ceil(a.h/8)]}setActiveSlots(t){this.activeSlots=Math.max(0,Math.min(t,this.slots))}run(){let t=this.backend.batchEncoder(),a=t??this.device.createCommandEncoder();for(let i of this.passes){let r=a.beginRenderPass({colorAttachments:[{view:i.target,clearValue:[0,0,0,1],loadOp:i.load?"load":"clear",storeOp:"store"}]});r.setPipeline(i.pipeline),r.setBindGroup(0,i.bind),i.mesh&&(r.setVertexBuffer(0,this.uvBuf),r.setVertexBuffer(1,this.idxBuf)),r.draw(i.verts,i.mesh?this.activeSlots:1),r.end()}let e=a.beginComputePass();e.setPipeline(this.unpackPipeline),e.setBindGroup(0,this.unpackBind),e.dispatchWorkgroups(this.unpackDispatch[0],this.unpackDispatch[1],1),e.end(),t||this.device.queue.submit([a.finish()])}};var Vr=`// Flow-gated temporal stabilizer (f32). See stabilize_f16.wgsl for the math.

struct Params {
    h        : u32,
    w        : u32,
    t_lo     : f32,
    t_hi     : f32,
    leak     : f32,
    release  : f32,
    t_div    : f32,
    div_scale: f32,
    step_x   : u32,
    step_y   : u32,
}

@group(0) @binding(0) var<storage, read>       flow_buf     : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       pred_buf     : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read>       ref_buf      : array<vec4<f32>>;
@group(0) @binding(3) var<storage, read>       env_prev_buf : array<vec4<f32>>;
@group(0) @binding(4) var<uniform>             params       : Params;
@group(0) @binding(5) var<storage, read_write> output_buf   : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }
    let idx = y * params.w + x;

    let mag      = length(flow_buf[idx].xy);
    let env_prev = env_prev_buf[idx].y;
    let env      = max(mag, params.release * env_prev);

    let xr = min(x + params.step_x, params.w - 1u);
    let xl = select(x - params.step_x, 0u, x < params.step_x);
    let yd = min(y + params.step_y, params.h - 1u);
    let yu = select(y - params.step_y, 0u, y < params.step_y);
    let dfx = flow_buf[y * params.w + xr].x - flow_buf[y * params.w + xl].x;
    let dfy = flow_buf[yd * params.w + x].y - flow_buf[yu * params.w + x].y;
    let divg = abs(dfx + dfy);

    let g_mag = clamp((env - params.t_lo) / max(params.t_hi - params.t_lo, 1e-3), 0.0, 1.0);
    let g_div = clamp((divg - params.t_div) / max(params.div_scale, 1e-3), 0.0, 1.0);
    let g = max(max(g_mag, g_div), params.leak);

    let pred = pred_buf[idx].x;
    let refv = ref_buf[idx].x;
    let stab = g * pred + (1.0 - g) * refv;

    output_buf[idx] = vec4<f32>(stab, env, 0.0, 0.0);
}
`;var Xr=`enable f16;

// Flow-gated temporal stabilizer (f16 storage, f32 gate math). Per pixel:
//   env = max(|flow.xy|, release\xB7envPrev.y)      peak-hold (fast attack, slow release)
//   div = |\u2202fx/\u2202x + \u2202fy/\u2202y|                       flow divergence (occlusion seam)
//   g   = max(clamp((env-tLo)/(tHi-tLo),0,1), clamp((div-tDiv)/divScale,0,1), leak)
//   out = vec4((g\xB7pred + (1-g)\xB7ref).x, env, 0, 0)
// The divergence term opens the gate at occlusion/disocclusion boundaries (where
// the flow tears but the revealed-background magnitude is ~0). Finite-difference
// step spans ~1 base/4 pixel. alpha is in .x of pred/ref; env threads via .y.

struct Params {
    h        : u32,
    w        : u32,
    t_lo     : f32,
    t_hi     : f32,
    leak     : f32,
    release  : f32,
    t_div    : f32,
    div_scale: f32,
    step_x   : u32,
    step_y   : u32,
}

@group(0) @binding(0) var<storage, read>       flow_buf     : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       pred_buf     : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       ref_buf      : array<vec4<f16>>;
@group(0) @binding(3) var<storage, read>       env_prev_buf : array<vec4<f16>>;
@group(0) @binding(4) var<uniform>             params       : Params;
@group(0) @binding(5) var<storage, read_write> output_buf   : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }
    let idx = y * params.w + x;

    let mag      = length(vec2<f32>(flow_buf[idx].xy));
    let env_prev = f32(env_prev_buf[idx].y);
    let env      = max(mag, params.release * env_prev);

    // Flow divergence over a \xB1step finite-difference (clamped to the edges).
    let xr = min(x + params.step_x, params.w - 1u);
    let xl = select(x - params.step_x, 0u, x < params.step_x);
    let yd = min(y + params.step_y, params.h - 1u);
    let yu = select(y - params.step_y, 0u, y < params.step_y);
    let dfx = f32(flow_buf[y * params.w + xr].x) - f32(flow_buf[y * params.w + xl].x);
    let dfy = f32(flow_buf[yd * params.w + x].y) - f32(flow_buf[yu * params.w + x].y);
    let divg = abs(dfx + dfy);

    let g_mag = clamp((env - params.t_lo) / max(params.t_hi - params.t_lo, 1e-3), 0.0, 1.0);
    let g_div = clamp((divg - params.t_div) / max(params.div_scale, 1e-3), 0.0, 1.0);
    let g = max(max(g_mag, g_div), params.leak);

    let pred = f32(pred_buf[idx].x);
    let refv = f32(ref_buf[idx].x);
    let stab = g * pred + (1.0 - g) * refv;

    output_buf[idx] = vec4<f16>(f16(stab), f16(env), 0.0h, 0.0h);
}
`;var Ce=class extends h{constructor(a,e,i,r,s,n){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Xr:Vr,this.output=a.tensor(e.h,e.w,4),this.inputs=[e,i,r,s],this.createUniform("params","Params");let p=new Uint32Array(10);p[0]=e.h,p[1]=e.w;let c=new Float32Array(p.buffer);c[2]=n.tLo,c[3]=n.tHi,c[4]=n.leak,c[5]=n.release,c[6]=n.tDiv,c[7]=n.divScale,p[8]=n.stepX,p[9]=n.stepY,this.setUniform("params",p),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),1]}};var jr=`// Bilinear upsample (arbitrary ratio), align_corners=False (matches PyTorch default).
// Input/output in NHWC vec4 format: index = y*W*(C/4) + x*(C/4) + c_group.
// Each thread computes one output pixel for one channel group (vec4 = 4 channels).

struct Params {
    in_h           : u32,
    in_w           : u32,
    out_h          : u32,
    out_w          : u32,
    channel_groups : u32,
    _pad0          : u32,
    _pad1          : u32,
    _pad2          : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let c  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || c >= params.channel_groups) {
        return;
    }

    let IH = params.in_h;
    let IW = params.in_w;
    let C  = params.channel_groups;

    // align_corners=False: src = (out + 0.5) * (in / out) - 0.5
    let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
    let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

    // Clamp to [0, in-1] for border replication. Use i32 intermediates so that
    // floor() returning -1.0 doesn't produce an invalid u32 conversion.
    let x0 = u32(clamp(i32(floor(src_x)),     0, i32(IW) - 1));
    let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(IW) - 1));
    let y0 = u32(clamp(i32(floor(src_y)),     0, i32(IH) - 1));
    let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(IH) - 1));

    let wx = src_x - floor(src_x);
    let wy = src_y - floor(src_y);

    let tl = input_buf[y0 * IW * C + x0 * C + c];
    let tr = input_buf[y0 * IW * C + x1 * C + c];
    let bl = input_buf[y1 * IW * C + x0 * C + c];
    let br = input_buf[y1 * IW * C + x1 * C + c];

    // Bilinear blend \u2014 vec4 ops are element-wise, so all 4 channels blend identically.
    let result = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
               +        wy  * ((1.0 - wx) * bl + wx * br);

    output_buf[oy * params.out_w * C + ox * C + c] = result;
}
`;var qr=`enable f16;

// Bilinear upsample 2\xD7 \u2014 full f16 variant.
// Interpolation weights (wx, wy) and intermediate blends computed in f32 for
// accuracy; result cast to f16 on write.

struct Params {
    in_h           : u32,
    in_w           : u32,
    out_h          : u32,
    out_w          : u32,
    channel_groups : u32,
    _pad0          : u32,
    _pad1          : u32,
    _pad2          : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let c  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || c >= params.channel_groups) {
        return;
    }

    let IH = params.in_h;
    let IW = params.in_w;
    let C  = params.channel_groups;

    let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
    let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

    let x0 = u32(clamp(i32(floor(src_x)),     0, i32(IW) - 1));
    let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(IW) - 1));
    let y0 = u32(clamp(i32(floor(src_y)),     0, i32(IH) - 1));
    let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(IH) - 1));

    let wx = src_x - floor(src_x);
    let wy = src_y - floor(src_y);

    let tl = vec4<f32>(input_buf[y0 * IW * C + x0 * C + c]);
    let tr = vec4<f32>(input_buf[y0 * IW * C + x1 * C + c]);
    let bl = vec4<f32>(input_buf[y1 * IW * C + x0 * C + c]);
    let br = vec4<f32>(input_buf[y1 * IW * C + x1 * C + c]);

    let result = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
               +        wy  * ((1.0 - wx) * bl + wx * br);

    output_buf[oy * params.out_w * C + ox * C + c] = vec4<f16>(result);
}
`;var We=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?qr:jr;let r=e.c/4;this.output=a.tensor(i.outH,i.outW,e.c),this.inputs=[e],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,i.outH,i.outW,r,0,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(i.outW/8),Math.ceil(i.outH/8),r]}};var $r=`// Top-left crop (f32). See crop_f16.wgsl.

struct Params {
    in_w   : u32,
    out_h  : u32,
    out_w  : u32,
    groups : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let g = gid.z;
    if (x >= params.out_w || y >= params.out_h || g >= params.groups) { return; }
    let G = params.groups;
    output_buf[y * params.out_w * G + x * G + g] = input_buf[y * params.in_w * G + x * G + g];
}
`;var Kr=`enable f16;

// Top-left crop: output[y,x,g] = input[y,x,g] for y<outH, x<outW (training crop_like).

struct Params {
    in_w   : u32,
    out_h  : u32,
    out_w  : u32,
    groups : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let g = gid.z;
    if (x >= params.out_w || y >= params.out_h || g >= params.groups) { return; }
    let G = params.groups;
    output_buf[y * params.out_w * G + x * G + g] = input_buf[y * params.in_w * G + x * G + g];
}
`;var Ge=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Kr:$r;let r=e.c/4;this.output=a.tensor(i.outH,i.outW,e.c),this.inputs=[e],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.w,i.outH,i.outW,r])),this.defaultSetup(),this.dispatch=[Math.ceil(i.outW/8),Math.ceil(i.outH/8),r]}};var Yr=`// Bicubic upsample (arbitrary scale) \u2014 Keys cubic, a=-0.75 (PyTorch default
// for mode='bicubic', align_corners=False). Direct 2D, 4\xD74 = 16 taps per
// output pixel. NHWC vec4 layout: index = y*W*(C/4) + x*(C/4) + c_group.

struct Params {
    in_h           : u32,
    in_w           : u32,
    out_h          : u32,
    out_w          : u32,
    channel_groups : u32,
    _pad0          : u32,
    _pad1          : u32,
    _pad2          : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f32>>;

const A: f32 = -0.75;

fn wcubic(d: f32) -> f32 {
    let ad = abs(d);
    if (ad <= 1.0) { return ((A + 2.0) * ad - (A + 3.0)) * ad * ad + 1.0; }
    if (ad <  2.0) { return ((A * ad - 5.0 * A) * ad + 8.0 * A) * ad - 4.0 * A; }
    return 0.0;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let c  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || c >= params.channel_groups) {
        return;
    }

    let IH = params.in_h;
    let IW = params.in_w;
    let C  = params.channel_groups;

    let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
    let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

    let x0 = i32(floor(src_x));
    let y0 = i32(floor(src_y));
    let fx = src_x - f32(x0);
    let fy = src_y - f32(y0);

    var wx: array<f32, 4>;
    var wy: array<f32, 4>;
    wx[0] = wcubic(1.0 + fx); wx[1] = wcubic(fx); wx[2] = wcubic(1.0 - fx); wx[3] = wcubic(2.0 - fx);
    wy[0] = wcubic(1.0 + fy); wy[1] = wcubic(fy); wy[2] = wcubic(1.0 - fy); wy[3] = wcubic(2.0 - fy);

    var acc: vec4<f32> = vec4<f32>(0.0);
    for (var j: i32 = 0; j < 4; j = j + 1) {
        let sy = u32(clamp(y0 + j - 1, 0, i32(IH) - 1));
        for (var i: i32 = 0; i < 4; i = i + 1) {
            let sx = u32(clamp(x0 + i - 1, 0, i32(IW) - 1));
            let v  = input_buf[sy * IW * C + sx * C + c];
            acc = acc + (wx[i] * wy[j]) * v;
        }
    }

    output_buf[oy * params.out_w * C + ox * C + c] = acc;
}
`;var Qr=`enable f16;

// Bicubic upsample \u2014 full f16 storage variant. Bicubic weights and the per-
// pixel accumulator are computed in f32 (cheap to keep precision around the
// kernel arithmetic), then demoted to f16 when written to the output buffer.

struct Params {
    in_h           : u32,
    in_w           : u32,
    out_h          : u32,
    out_w          : u32,
    channel_groups : u32,
    _pad0          : u32,
    _pad1          : u32,
    _pad2          : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f16>>;

const A: f32 = -0.75;

fn wcubic(d: f32) -> f32 {
    let ad = abs(d);
    if (ad <= 1.0) { return ((A + 2.0) * ad - (A + 3.0)) * ad * ad + 1.0; }
    if (ad <  2.0) { return ((A * ad - 5.0 * A) * ad + 8.0 * A) * ad - 4.0 * A; }
    return 0.0;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let c  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || c >= params.channel_groups) {
        return;
    }

    let IH = params.in_h;
    let IW = params.in_w;
    let C  = params.channel_groups;

    let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
    let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

    let x0 = i32(floor(src_x));
    let y0 = i32(floor(src_y));
    let fx = src_x - f32(x0);
    let fy = src_y - f32(y0);

    var wx: array<f32, 4>;
    var wy: array<f32, 4>;
    wx[0] = wcubic(1.0 + fx); wx[1] = wcubic(fx); wx[2] = wcubic(1.0 - fx); wx[3] = wcubic(2.0 - fx);
    wy[0] = wcubic(1.0 + fy); wy[1] = wcubic(fy); wy[2] = wcubic(1.0 - fy); wy[3] = wcubic(2.0 - fy);

    var acc: vec4<f32> = vec4<f32>(0.0);
    for (var j: i32 = 0; j < 4; j = j + 1) {
        let sy = u32(clamp(y0 + j - 1, 0, i32(IH) - 1));
        for (var i: i32 = 0; i < 4; i = i + 1) {
            let sx = u32(clamp(x0 + i - 1, 0, i32(IW) - 1));
            let v  = vec4<f32>(input_buf[sy * IW * C + sx * C + c]);
            acc = acc + (wx[i] * wy[j]) * v;
        }
    }

    output_buf[oy * params.out_w * C + ox * C + c] = vec4<f16>(acc);
}
`;var Ue=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Qr:Yr;let r=e.c/4;this.output=a.tensor(i.outH,i.outW,e.c),this.inputs=[e],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,i.outH,i.outW,r,0,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(i.outW/8),Math.ceil(i.outH/8),r]}};var Jr=`// Channel concatenation: output = cat(A, B, dim=channel).
// Both A and B must share the same H\xD7W and be in NHWC vec4 format.
// Output layout: for each (y, x), the first a_groups vec4s come from A,
// followed by b_groups vec4s from B.

struct Params {
    height    : u32,
    width     : u32,
    a_groups  : u32,  // Ca / 4
    b_groups  : u32,  // Cb / 4
    out_groups: u32,  // a_groups + b_groups
    _pad0     : u32,
    _pad1     : u32,
    _pad2     : u32,
}

@group(0) @binding(0) var<storage, read>       input_a    : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       input_b    : array<vec4<f32>>;
@group(0) @binding(2) var<uniform>             params     : Params;
@group(0) @binding(3) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let c = gid.z;  // output channel group

    let W   = params.width;
    let Ag  = params.a_groups;
    let Bg  = params.b_groups;
    let Cg  = params.out_groups;

    if (x >= W || y >= params.height || c >= Cg) {
        return;
    }

    let out_idx = y * W * Cg + x * Cg + c;

    if (c < Ag) {
        output_buf[out_idx] = input_a[y * W * Ag + x * Ag + c];
    } else {
        let c_b = c - Ag;
        output_buf[out_idx] = input_b[y * W * Bg + x * Bg + c_b];
    }
}
`;var Zr=`enable f16;

// Channel concatenation \u2014 full f16 variant.

struct Params {
    height    : u32,
    width     : u32,
    a_groups  : u32,
    b_groups  : u32,
    out_groups: u32,
    _pad0     : u32,
    _pad1     : u32,
    _pad2     : u32,
}

@group(0) @binding(0) var<storage, read>       input_a    : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       input_b    : array<vec4<f16>>;
@group(0) @binding(2) var<uniform>             params     : Params;
@group(0) @binding(3) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let c = gid.z;

    let W  = params.width;
    let Ag = params.a_groups;
    let Bg = params.b_groups;
    let Cg = params.out_groups;

    if (x >= W || y >= params.height || c >= Cg) { return; }

    let out_idx = y * W * Cg + x * Cg + c;
    if (c < Ag) {
        output_buf[out_idx] = input_a[y * W * Ag + x * Ag + c];
    } else {
        let c_b = c - Ag;
        output_buf[out_idx] = input_b[y * W * Bg + x * Bg + c_b];
    }
}
`;var Be=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Zr:Jr;let r=e.c/4,s=i.c/4,n=r+s;this.output=a.tensor(e.h,e.w,e.c+i.c),this.inputs=[e,i],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,r,s,n,0,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),n]}};var eo=`// Conv2d + skip add fused.
// Identical to conv2d.wgsl except skip is an activation input (binding 1),
// added element-wise to the conv result at write time.
// Eliminates the separate add dispatch and its intermediate buffer round-trip.
// Binding order: input(0), skip(1), weights(2), bias(3), params(4), output(5)

struct Params {
    in_h        : u32,
    in_w        : u32,
    out_h       : u32,
    out_w       : u32,
    in_groups   : u32,
    out_groups  : u32,
    kernel_h    : u32,
    kernel_w    : u32,
    stride      : u32,
    pad_top     : u32,
    pad_left    : u32,
    activation  : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       skip_buf   : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<mat4x4<f32>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f32>>;
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let o = gid.z;

    if (x >= params.out_w || y >= params.out_h || o >= params.out_groups) {
        return;
    }

    let I = params.in_groups;
    let O = params.out_groups;

    var result = bias_buf[o];

    for (var ky = 0u; ky < params.kernel_h; ky++) {
        for (var kx = 0u; kx < params.kernel_w; kx++) {
            let in_y_s = i32(y * params.stride + ky) - i32(params.pad_top);
            let in_x_s = i32(x * params.stride + kx) - i32(params.pad_left);

            if (in_y_s < 0 || in_x_s < 0 ||
                u32(in_y_s) >= params.in_h || u32(in_x_s) >= params.in_w) {
                continue;
            }

            let in_y = u32(in_y_s);
            let in_x = u32(in_x_s);
            let z    = ky * params.kernel_w + kx;

            for (var i = 0u; i < I; i++) {
                let in_idx = in_y * params.in_w * I + in_x * I + i;
                let w_idx  = z * O * I + o * I + i;
                result += weight_buf[w_idx] * input_buf[in_idx];
            }
        }
    }

    if (params.activation == 1u) {
        result = clamp(result, vec4<f32>(0.0), vec4<f32>(6.0));
    } else if (params.activation == 2u) {
        result = max(result, vec4<f32>(0.0));
    }

    let out_idx = y * params.out_w * O + x * O + o;
    output_buf[out_idx] = result + skip_buf[out_idx];
}
`;var to=`enable f16;

// Conv2d + skip add fused \u2014 full f16 variant.

struct Params {
    in_h        : u32,
    in_w        : u32,
    out_h       : u32,
    out_w       : u32,
    in_groups   : u32,
    out_groups  : u32,
    kernel_h    : u32,
    kernel_w    : u32,
    stride      : u32,
    pad_top     : u32,
    pad_left    : u32,
    activation  : u32,
}

// Binding order matches conv2d_add.wgsl: input(0), skip(1), weight(2), bias(3),
// params(4), output(5).
@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       skip_buf   : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<mat4x4<f16>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let o = gid.z;

    if (x >= params.out_w || y >= params.out_h || o >= params.out_groups) {
        return;
    }

    let I = params.in_groups;
    let O = params.out_groups;

    var result = bias_buf[o];

    for (var ky = 0u; ky < params.kernel_h; ky++) {
        for (var kx = 0u; kx < params.kernel_w; kx++) {
            let in_y_s = i32(y * params.stride + ky) - i32(params.pad_top);
            let in_x_s = i32(x * params.stride + kx) - i32(params.pad_left);

            if (in_y_s < 0 || in_x_s < 0 ||
                u32(in_y_s) >= params.in_h || u32(in_x_s) >= params.in_w) {
                continue;
            }

            let in_y = u32(in_y_s);
            let in_x = u32(in_x_s);
            let z    = ky * params.kernel_w + kx;

            for (var i = 0u; i < I; i++) {
                let in_idx = in_y * params.in_w * I + in_x * I + i;
                let w_idx  = z * O * I + o * I + i;
                result += weight_buf[w_idx] * input_buf[in_idx];
            }
        }
    }

    if (params.activation == 1u) {
        result = clamp(result, vec4<f16>(0.0h), vec4<f16>(6.0h));
    } else if (params.activation == 2u) {
        result = max(result, vec4<f16>(0.0h));
    }

    let out_idx = y * params.out_w * O + x * O + o;
    output_buf[out_idx] = result + skip_buf[out_idx];
}
`;var Le=class extends h{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?to:eo;let n=P(e.h,s.kernel,s.stride,s.padding),p=P(e.w,s.kernel,s.stride,s.padding),c=e.c/4,l=s.outChannels/4,f=C(s.padding,e.h,n,s.kernel,s.stride),g=C(s.padding,e.w,p,s.kernel,s.stride);this.output=a.tensor(n,p,s.outChannels),this.inputs=[e,i],this.weights=[a.upload(m(r.weights)),a.upload(m(r.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,n,p,c,l,s.kernel,s.kernel,s.stride,f,g,s.activation==="relu6"?1:0])),this.defaultSetup(),this.dispatch=[Math.ceil(p/8),Math.ceil(n/8),l]}};var ro=`// proj_residual: bespoke 1\xD71 conv (no activation) + residual add, fused.
// Specializes conv2d_add to kernel=1 / stride=1 / pad=0 / no activation: drops
// the kernel loop, the padding checks, and the activation branch. Used by the
// MBConv project+residual tail. Both inputs share the same spatial resolution.
//
// Weight layout: [out_groups][in_groups] mat4x4 (no K*K dim since K=1).
// Bias: [out_groups] vec4.
// Binding order: input(0), skip(1), weights(2), bias(3), params(4), output(5)

struct Params {
    h          : u32,
    w          : u32,
    in_groups  : u32,
    out_groups : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       skip_buf   : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<mat4x4<f32>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f32>>;
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let o = gid.z;

    if (x >= params.w || y >= params.h || o >= params.out_groups) {
        return;
    }

    let I = params.in_groups;
    let O = params.out_groups;
    let pix = y * params.w + x;

    var result = bias_buf[o];
    for (var i = 0u; i < I; i++) {
        result += weight_buf[o * I + i] * input_buf[pix * I + i];
    }
    result += skip_buf[pix * O + o];

    output_buf[pix * O + o] = result;
}
`;var oo=`enable f16;

// proj_residual \u2014 full f16 variant. See proj_residual.wgsl for layout details.
// Bespoke 1\xD71 conv (no activation) + residual add, fused.
// Binding order: input(0), skip(1), weights(2), bias(3), params(4), output(5)

struct Params {
    h          : u32,
    w          : u32,
    in_groups  : u32,
    out_groups : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       skip_buf   : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<mat4x4<f16>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    let o = gid.z;

    if (x >= params.w || y >= params.h || o >= params.out_groups) {
        return;
    }

    let I = params.in_groups;
    let O = params.out_groups;
    let pix = y * params.w + x;

    var result = bias_buf[o];
    for (var i = 0u; i < I; i++) {
        result += weight_buf[o * I + i] * input_buf[pix * I + i];
    }
    result += skip_buf[pix * O + o];

    output_buf[pix * O + o] = result;
}
`;var Ae=class extends h{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?oo:ro;let n=e.c/4,p=s.outChannels/4;this.output=a.tensor(e.h,e.w,s.outChannels),this.inputs=[e,i],this.weights=[a.upload(m(r.weights)),a.upload(m(r.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,n,p])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),p]}};var ao=`// concat_conv2d: fuses [concat(a, b) \u2192 conv 3\xD73 (pad 1) \u2192 relu6] into one
// dispatch. Both inputs are already at the output resolution (the upstream
// upsample stays a separate dispatch writing a clean intermediate, so the conv
// reads are plain-indexed). Identical math to conv2d; the only difference is
// that input channels are split across two buffers: weight cols [0, a_groups)
// read a, [a_groups, I) read b.
//
// Weight layout matches conv2d: [kpos][out_groups][in_groups] mat4x4, where
// in_groups = a_groups + b_groups and the input channel order is [a, b].
// Binding order: a(0), b(1), weights(2), bias(3), params(4), output(5)

struct Params {
    h          : u32,   // a, b and output all share this shape
    w          : u32,
    a_groups   : u32,
    b_groups   : u32,
    out_groups : u32,
    _pad0      : u32,
    _pad1      : u32,
    _pad2      : u32,
}

@group(0) @binding(0) var<storage, read>       buf_a      : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       buf_b      : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<mat4x4<f32>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f32>>;
@group(0) @binding(4) var<uniform>             p          : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y; let o = gid.z;
    if (x >= p.w || y >= p.h || o >= p.out_groups) { return; }

    let A = p.a_groups;
    let B = p.b_groups;
    let I = A + B;
    let O = p.out_groups;

    var result = bias_buf[o];

    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let nx = i32(x + kx) - 1;
            let ny = i32(y + ky) - 1;
            if (nx < 0 || ny < 0 || u32(nx) >= p.w || u32(ny) >= p.h) { continue; }
            let z   = ky * 3u + kx;
            let pix = u32(ny) * p.w + u32(nx);
            for (var i = 0u; i < A; i++) {
                result += weight_buf[z * O * I + o * I + i] * buf_a[pix * A + i];
            }
            for (var i = 0u; i < B; i++) {
                result += weight_buf[z * O * I + o * I + (A + i)] * buf_b[pix * B + i];
            }
        }
    }

    result = clamp(result, vec4<f32>(0.0), vec4<f32>(6.0));
    output_buf[(y * p.w + x) * O + o] = result;
}
`;var io=`enable f16;

// concat_conv2d \u2014 full f16 variant. See concat_conv2d.wgsl for layout details.
// Fuses [concat(a, b) \u2192 conv 3\xD73 (pad 1) \u2192 relu6] into one dispatch.
// Binding order: a(0), b(1), weights(2), bias(3), params(4), output(5)

struct Params {
    h          : u32,
    w          : u32,
    a_groups   : u32,
    b_groups   : u32,
    out_groups : u32,
    _pad0      : u32,
    _pad1      : u32,
    _pad2      : u32,
}

@group(0) @binding(0) var<storage, read>       buf_a      : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       buf_b      : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<mat4x4<f16>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(4) var<uniform>             p          : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y; let o = gid.z;
    if (x >= p.w || y >= p.h || o >= p.out_groups) { return; }

    let A = p.a_groups;
    let B = p.b_groups;
    let I = A + B;
    let O = p.out_groups;

    var result = bias_buf[o];

    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let nx = i32(x + kx) - 1;
            let ny = i32(y + ky) - 1;
            if (nx < 0 || ny < 0 || u32(nx) >= p.w || u32(ny) >= p.h) { continue; }
            let z   = ky * 3u + kx;
            let pix = u32(ny) * p.w + u32(nx);
            for (var i = 0u; i < A; i++) {
                result += weight_buf[z * O * I + o * I + i] * buf_a[pix * A + i];
            }
            for (var i = 0u; i < B; i++) {
                result += weight_buf[z * O * I + o * I + (A + i)] * buf_b[pix * B + i];
            }
        }
    }

    result = clamp(result, vec4<f16>(0.0h), vec4<f16>(6.0h));
    output_buf[(y * p.w + x) * O + o] = result;
}
`;var Se=class extends h{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?io:ao;let n=e.c/4,p=i.c/4,c=s.outChannels/4;this.output=a.tensor(e.h,e.w,s.outChannels),this.inputs=[e,i],this.weights=[a.upload(m(r.weights)),a.upload(m(r.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,n,p,c,0,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),c]}};var so=`// gates_fused: ConvGRU z + r gates, fused into one dispatch.
// Production config (c_up=2, split_ratio=0.5 \u2192 passthrough=1, recurrent=1):
//   u_in   : c_up=2 packed in a vec4 (.x = passthrough a, .y = recurrent b)
//   h_prev : hidden carrier \u2014 recurrent state in .z (see cand_update_fused: the
//            GRU output tensor doubles as next frame's h_prev, hidden in .z)
// Weight: 9 vec4 per kpos = (z_w_b, z_w_h, r_w_b, r_w_h). Bias .xy = (z, r).
// Output: vec4(z, r, 0, 0) \u2014 consumed by cand_update_fused.
// Binding order: u_in(0), h_prev(1), weights(2), bias(3), params(4), output(5)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_in_buf   : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       h_prev_buf : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<vec4<f32>>;   // 9 vec4
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f32>>;   // .xy = (z, r)
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    let bias = bias_buf[0].xy;
    var z_pre = bias.x;
    var r_pre = bias.y;

    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let idx  = u32(iy) * params.w + u32(ix);
            let b_n  = u_in_buf[idx].y;
            let h_n  = h_prev_buf[idx].z;
            let w    = weight_buf[kpos];
            z_pre += w.x * b_n + w.y * h_n;
            r_pre += w.z * b_n + w.w * h_n;
        }
    }

    let z = 1.0 / (1.0 + exp(-z_pre));
    let r = 1.0 / (1.0 + exp(-r_pre));
    output_buf[y * params.w + x] = vec4<f32>(z, r, 0.0, 0.0);
}
`;var no=`enable f16;

// gates_fused \u2014 full f16 variant. See gates_fused.wgsl for layout details.
// ConvGRU z + r gates (production config c_up=2, recurrent=1).
// Binding order: u_in(0), h_prev(1), weights(2), bias(3), params(4), output(5)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_in_buf   : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       h_prev_buf : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<vec4<f16>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    let bias = bias_buf[0].xy;
    var z_pre = bias.x;
    var r_pre = bias.y;

    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let idx  = u32(iy) * params.w + u32(ix);
            let b_n  = u_in_buf[idx].y;
            let h_n  = h_prev_buf[idx].z;
            let w    = weight_buf[kpos];
            z_pre += w.x * b_n + w.y * h_n;
            r_pre += w.z * b_n + w.w * h_n;
        }
    }

    let z = 1.0h / (1.0h + exp(-z_pre));
    let r = 1.0h / (1.0h + exp(-r_pre));
    output_buf[y * params.w + x] = vec4<f16>(z, r, 0.0h, 0.0h);
}
`;var Ee=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?no:so,this.output=a.tensor(e.h,e.w,4),this.inputs=[e,i],this.weights=[a.upload(m(r.weights)),a.upload(w(r.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),1]}};var uo=`// cand_update_fused: ConvGRU candidate path + state update + output, fused.
// Production config (c_up=2, recurrent=1):
//   u_in      : c_up=2 (.x = a passthrough, .y = b recurrent)
//   h_prev    : hidden carrier \u2014 recurrent state in .z (the previous frame's
//               output of THIS op; on frame 0 it is a zero tensor)
//   gates_out : (.x = z, .y = r) from gates_fused
// cand_pre = bias + \u03A3_kpos (b_w*b_n + rh_w*(r_n*h_n));  h_til = tanh(cand_pre);
//   h_new = (1-z)*h_prev + z*h_til;  b_out = b + gamma*h_new.
// Output: vec4(a, b_out, h_new, 0) \u2014 .xy is the c_up=2 feature consumed
// downstream; .z carries h_new so the same tensor is fed back as next h_prev
// (no separate hidden-state buffer). Cand weight: 9 vec4 per kpos, .xy = (b_w, rh_w).
// Binding order: u_in(0), h_prev(1), gates_out(2), weight(3), bias(4), gamma(5), params(6), output(7)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_in_buf      : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       h_prev_buf    : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read>       gates_out_buf : array<vec4<f32>>;
@group(0) @binding(3) var<storage, read>       weight_buf    : array<vec4<f32>>;   // 9 vec4
@group(0) @binding(4) var<storage, read>       bias_buf      : array<vec4<f32>>;   // .x = cand_bias
@group(0) @binding(5) var<storage, read>       gamma_buf     : array<vec4<f32>>;   // .x = gamma
@group(0) @binding(6) var<uniform>             params        : Params;
@group(0) @binding(7) var<storage, read_write> output_buf    : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var cand_pre = bias_buf[0].x;
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let idx  = u32(iy) * params.w + u32(ix);
            let b_n  = u_in_buf[idx].y;
            let h_n  = h_prev_buf[idx].z;
            let r_n  = gates_out_buf[idx].y;
            let w    = weight_buf[kpos].xy;
            cand_pre += w.x * b_n + w.y * (r_n * h_n);
        }
    }

    let h_til      = tanh(cand_pre);
    let cur        = y * params.w + x;
    let u_cur      = u_in_buf[cur];
    let z_cur      = gates_out_buf[cur].x;
    let h_prev_cur = h_prev_buf[cur].z;
    let h_new      = (1.0 - z_cur) * h_prev_cur + z_cur * h_til;
    let b_out      = u_cur.y + gamma_buf[0].x * h_new;
    output_buf[cur] = vec4<f32>(u_cur.x, b_out, h_new, 0.0);
}
`;var po=`enable f16;

// cand_update_fused \u2014 full f16 variant. See cand_update_fused.wgsl for details.
// ConvGRU candidate + state update + output (production config c_up=2, recurrent=1).
// Binding order: u_in(0), h_prev(1), gates_out(2), weight(3), bias(4), gamma(5), params(6), output(7)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_in_buf      : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       h_prev_buf    : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       gates_out_buf : array<vec4<f16>>;
@group(0) @binding(3) var<storage, read>       weight_buf    : array<vec4<f16>>;
@group(0) @binding(4) var<storage, read>       bias_buf      : array<vec4<f16>>;
@group(0) @binding(5) var<storage, read>       gamma_buf     : array<vec4<f16>>;
@group(0) @binding(6) var<uniform>             params        : Params;
@group(0) @binding(7) var<storage, read_write> output_buf    : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var cand_pre = bias_buf[0].x;
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let idx  = u32(iy) * params.w + u32(ix);
            let b_n  = u_in_buf[idx].y;
            let h_n  = h_prev_buf[idx].z;
            let r_n  = gates_out_buf[idx].y;
            let w    = weight_buf[kpos].xy;
            cand_pre += w.x * b_n + w.y * (r_n * h_n);
        }
    }

    let h_til      = tanh(cand_pre);
    let cur        = y * params.w + x;
    let u_cur      = u_in_buf[cur];
    let z_cur      = gates_out_buf[cur].x;
    let h_prev_cur = h_prev_buf[cur].z;
    let h_new      = (1.0h - z_cur) * h_prev_cur + z_cur * h_til;
    let b_out      = u_cur.y + gamma_buf[0].x * h_new;
    output_buf[cur] = vec4<f16>(u_cur.x, b_out, h_new, 0.0h);
}
`;var Fe=class extends h{constructor(a,e,i,r,s,n){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?po:uo,this.output=a.tensor(e.h,e.w,4),this.inputs=[e,i,r],this.weights=[a.upload(m(s.weights)),a.upload(w(s.bias)),a.upload(w(n))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),1]}};var co=`// conv_expand: bespoke N\u21922 conv 3\xD73 (pad 1) + relu (wrapper expand_feat).
// Expands feat_lr (in_c, mult of 4) to the c_up=2 carrier \u2014 output .xy = the 2
// native channels, .zw = 0. mat4x2 per (kpos, in_group) with a vec2 accumulator.
// Weight: 9 * in_groups mat4x2 (8 floats each, col-major). Bias .xy.
// Binding order: input(0), weights(1), bias(2), params(3), output(4)

struct Params { h: u32, w: u32, in_groups: u32, _pad: u32 }

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<mat4x2<f32>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f32>>;   // .xy used
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var result = bias_buf[0].xy;
    let I = params.in_groups;

    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            for (var i = 0u; i < I; i++) {
                let in_idx = (u32(iy) * params.w + u32(ix)) * I + i;
                result += weight_buf[kpos * I + i] * input_buf[in_idx];
            }
        }
    }

    result = max(result, vec2<f32>(0.0));   // expand_feat is F.relu
    output_buf[y * params.w + x] = vec4<f32>(result, 0.0, 0.0);
}
`;var lo=`enable f16;

// conv_expand \u2014 full f16 variant. See conv_expand.wgsl for layout details.
// Bespoke N\u21922 conv 3\xD73 (pad 1) + relu (wrapper expand_feat).
// Binding order: input(0), weights(1), bias(2), params(3), output(4)

struct Params { h: u32, w: u32, in_groups: u32, _pad: u32 }

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<mat4x2<f16>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var result = bias_buf[0].xy;
    let I = params.in_groups;

    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            for (var i = 0u; i < I; i++) {
                let in_idx = (u32(iy) * params.w + u32(ix)) * I + i;
                result += weight_buf[kpos * I + i] * input_buf[in_idx];
            }
        }
    }

    result = max(result, vec2<f16>(0.0h));
    output_buf[y * params.w + x] = vec4<f16>(result, 0.0h, 0.0h);
}
`;var De=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?lo:co;let r=e.c/4;this.output=a.tensor(e.h,e.w,4),this.inputs=[e],this.weights=[a.upload(m(i.weights)),a.upload(w(i.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,r,0])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),1]}};var fo=`// cat_conv_6to2: fused concat(u, d) + 6\u21922 conv 3\xD73 (pad 1) + relu (E up1_combine).
// u = c_up=2 carrier (.xy); d = c_high=4 (full vec4). Both same resolution.
// Channel order concat([u, d]) = (u.x, u.y, d.x, d.y, d.z, d.w), split into
//   v3a = (u.x, u.y, d.x)   v3b = d.yzw
// Weight: 9 * 2 mat3x2 (6 floats each, col-major). Bias .xy. Output c_up=2 carrier.
// Binding order: u(0), d(1), weights(2), bias(3), params(4), output(5)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_buf      : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       d_buf      : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<mat3x2<f32>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f32>>;   // .xy used
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var result = bias_buf[0].xy;
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let pix = u32(iy) * params.w + u32(ix);
            let u = u_buf[pix];
            let d = d_buf[pix];
            let v3a = vec3<f32>(u.xy, d.x);
            let v3b = d.yzw;
            result += weight_buf[kpos * 2u + 0u] * v3a;
            result += weight_buf[kpos * 2u + 1u] * v3b;
        }
    }

    result = max(result, vec2<f32>(0.0));   // up1_combine is F.relu
    output_buf[y * params.w + x] = vec4<f32>(result, 0.0, 0.0);
}
`;var mo=`enable f16;

// cat_conv_6to2 \u2014 full f16 variant. See cat_conv_6to2.wgsl for layout details.
// Fused concat(u, d) + 6\u21922 conv 3\xD73 (pad 1) + relu (E up1_combine).
// Binding order: u(0), d(1), weights(2), bias(3), params(4), output(5)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_buf      : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       d_buf      : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<mat3x2<f16>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var result = bias_buf[0].xy;
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let pix = u32(iy) * params.w + u32(ix);
            let u = u_buf[pix];
            let d = d_buf[pix];
            let v3a = vec3<f16>(u.xy, d.x);
            let v3b = d.yzw;
            result += weight_buf[kpos * 2u + 0u] * v3a;
            result += weight_buf[kpos * 2u + 1u] * v3b;
        }
    }

    result = max(result, vec2<f16>(0.0h));
    output_buf[y * params.w + x] = vec4<f16>(result, 0.0h, 0.0h);
}
`;var Oe=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?mo:fo,this.output=a.tensor(e.h,e.w,4),this.inputs=[e,i],this.weights=[a.upload(m(r.weights)),a.upload(w(r.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),1]}};var ho=`// down_adapter: fused stride-N 3\xD73 conv (4\u21924) + relu + 1\xD71 adapter (4\u21923, no
// act) into one dispatch. E variant: down2 (c_high=4 \u2192 c_low=4, stride 2) +
// adapter. A/B variant: down1 (RGB .xyz \u2192 4, stride 2/3) + adapter (the down
// weight's 4th input column is zeroed at export for RGB input). Symmetric pad.
//
// down_w: 9 mat4x4 (3\xD73, 4\u21924). adapt_w: 1 mat4x4 (1\xD71, 4\u21924 padded from 4\u21923,
// last row 0). adapt_b: .xyz used. Output: vec4(adapter.xyz, 0).
// Binding order: input(0), down_w(1), down_b(2), adapt_w(3), adapt_b(4), params(5), output(6)

struct Params {
    in_h     : u32,
    in_w     : u32,
    out_h    : u32,
    out_w    : u32,
    stride   : u32,
    pad_top  : u32,
    pad_left : u32,
    _pad     : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       down_w     : array<mat4x4<f32>>;   // 9 mat4x4
@group(0) @binding(2) var<storage, read>       down_b     : array<vec4<f32>>;     // 1 vec4
@group(0) @binding(3) var<storage, read>       adapt_w    : array<mat4x4<f32>>;   // 1 mat4x4
@group(0) @binding(4) var<storage, read>       adapt_b    : array<vec4<f32>>;     // .xyz used
@group(0) @binding(5) var<uniform>             p          : Params;
@group(0) @binding(6) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= p.out_w || y >= p.out_h) { return; }

    var down_out = down_b[0];
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y * p.stride + ky) - i32(p.pad_top);
            let ix = i32(x * p.stride + kx) - i32(p.pad_left);
            if (iy < 0 || ix < 0 || u32(iy) >= p.in_h || u32(ix) >= p.in_w) { continue; }
            let kpos = ky * 3u + kx;
            down_out += down_w[kpos] * input_buf[u32(iy) * p.in_w + u32(ix)];
        }
    }
    down_out = max(down_out, vec4<f32>(0.0));   // F.relu

    let adapt_out = adapt_w[0] * down_out + adapt_b[0];
    output_buf[y * p.out_w + x] = vec4<f32>(adapt_out.xyz, 0.0);
}
`;var go=`enable f16;

// down_adapter \u2014 full f16 variant. See down_adapter.wgsl for layout details.
// Fused stride-N 3\xD73 conv (4\u21924) + relu + 1\xD71 adapter (4\u21923, no act).
// Binding order: input(0), down_w(1), down_b(2), adapt_w(3), adapt_b(4), params(5), output(6)

struct Params {
    in_h     : u32,
    in_w     : u32,
    out_h    : u32,
    out_w    : u32,
    stride   : u32,
    pad_top  : u32,
    pad_left : u32,
    _pad     : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       down_w     : array<mat4x4<f16>>;
@group(0) @binding(2) var<storage, read>       down_b     : array<vec4<f16>>;
@group(0) @binding(3) var<storage, read>       adapt_w    : array<mat4x4<f16>>;
@group(0) @binding(4) var<storage, read>       adapt_b    : array<vec4<f16>>;
@group(0) @binding(5) var<uniform>             p          : Params;
@group(0) @binding(6) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= p.out_w || y >= p.out_h) { return; }

    var down_out = down_b[0];
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y * p.stride + ky) - i32(p.pad_top);
            let ix = i32(x * p.stride + kx) - i32(p.pad_left);
            if (iy < 0 || ix < 0 || u32(iy) >= p.in_h || u32(ix) >= p.in_w) { continue; }
            let kpos = ky * 3u + kx;
            down_out += down_w[kpos] * input_buf[u32(iy) * p.in_w + u32(ix)];
        }
    }
    down_out = max(down_out, vec4<f16>(0.0h));

    let adapt_out = adapt_w[0] * down_out + adapt_b[0];
    output_buf[y * p.out_w + x] = vec4<f16>(adapt_out.xyz, 0.0h);
}
`;var Re=class extends h{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?go:ho;let n=P(e.h,3,s.stride,1),p=P(e.w,3,s.stride,1),c=C(1,e.h,n,3,s.stride),l=C(1,e.w,p,3,s.stride);this.output=a.tensor(n,p,4),this.inputs=[e],this.weights=[a.upload(m(i.weights)),a.upload(w(i.bias)),a.upload(m(r.weights)),a.upload(w(r.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,n,p,s.stride,c,l,0])),this.defaultSetup(),this.dispatch=[Math.ceil(p/8),Math.ceil(n/8),1]}};var _o=`// up_final: fused concat(u, rgb) \u2192 conv 3\xD73 5\u21921 \u2192 sigmoid (A/B alpha head).
// u = c_up=2 carrier (.xy); rgb = x_hr (.xyz). 5 inputs \u2192 1 alpha (output .x).
// Weight: 18 vec4 \u2014 [0..8] = (w0, w1, 0, 0) for u per kpos; [9..17] =
// (w2, w3, w4, 0) for rgb per kpos. Bias .x.
// Binding order: u(0), rgb(1), weights(2), bias(3), params(4), output(5)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_gru      : array<vec4<f32>>;   // .xy
@group(0) @binding(1) var<storage, read>       rgb        : array<vec4<f32>>;   // .xyz
@group(0) @binding(2) var<storage, read>       weight_buf : array<vec4<f32>>;   // 18 vec4
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f32>>;   // .x
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f32>>;   // .x = alpha

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var acc = bias_buf[0].x;
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let p = u32(iy) * params.w + u32(ix);
            acc += dot(weight_buf[kpos].xy,       u_gru[p].xy);
            acc += dot(weight_buf[9u + kpos].xyz, rgb[p].xyz);
        }
    }

    output_buf[y * params.w + x] = vec4<f32>(1.0 / (1.0 + exp(-acc)), 0.0, 0.0, 0.0);
}
`;var bo=`enable f16;

// up_final \u2014 full f16 variant. See up_final.wgsl for layout details.
// Fused concat(u, rgb) \u2192 conv 3\xD73 5\u21921 \u2192 sigmoid (A/B alpha head).
// Binding order: u(0), rgb(1), weights(2), bias(3), params(4), output(5)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_gru      : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       rgb        : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       weight_buf : array<vec4<f16>>;
@group(0) @binding(3) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(4) var<uniform>             params     : Params;
@group(0) @binding(5) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var acc = bias_buf[0].x;
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let p = u32(iy) * params.w + u32(ix);
            acc += dot(weight_buf[kpos].xy,       u_gru[p].xy);
            acc += dot(weight_buf[9u + kpos].xyz, rgb[p].xyz);
        }
    }

    output_buf[y * params.w + x] = vec4<f16>(1.0h / (1.0h + exp(-acc)), 0.0h, 0.0h, 0.0h);
}
`;var Ie=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?bo:_o,this.output=a.tensor(e.h,e.w,4),this.inputs=[e,i],this.weights=[a.upload(m(r.weights)),a.upload(w(r.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),1]}};var vo=`// up_final_skip: C/D alpha head. Fused concat(u, d_full, rgb) \u2192 conv 3\xD73 9\u21921
// \u2192 sigmoid. u = c_up=2 (.xy); d_full = c_high=4 full-res skip (full vec4);
// rgb = x_hr (.xyz). Channel order concat = 2 + 4 + 3 = 9. Output .x = alpha.
// Weight: 27 vec4 (3 per kpos): [kpos*3+0]=(w0,w1,0,0) u; [kpos*3+1]=(w2..w5)
// d_full; [kpos*3+2]=(w6,w7,w8,0) rgb. Bias .x.
// Binding order: u(0), d_full(1), rgb(2), weights(3), bias(4), params(5), output(6)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_gru      : array<vec4<f32>>;   // .xy
@group(0) @binding(1) var<storage, read>       d_full     : array<vec4<f32>>;   // full vec4
@group(0) @binding(2) var<storage, read>       rgb        : array<vec4<f32>>;   // .xyz
@group(0) @binding(3) var<storage, read>       weight_buf : array<vec4<f32>>;   // 27 vec4
@group(0) @binding(4) var<storage, read>       bias_buf   : array<vec4<f32>>;   // .x
@group(0) @binding(5) var<uniform>             params     : Params;
@group(0) @binding(6) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var acc = bias_buf[0].x;
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let p = u32(iy) * params.w + u32(ix);
            acc += dot(weight_buf[kpos * 3u + 0u].xy,  u_gru[p].xy);
            acc += dot(weight_buf[kpos * 3u + 1u],     d_full[p]);
            acc += dot(weight_buf[kpos * 3u + 2u].xyz, rgb[p].xyz);
        }
    }

    output_buf[y * params.w + x] = vec4<f32>(1.0 / (1.0 + exp(-acc)), 0.0, 0.0, 0.0);
}
`;var xo=`enable f16;

// up_final_skip \u2014 full f16 variant. See up_final_skip.wgsl for layout details.
// C/D alpha head: fused concat(u, d_full, rgb) \u2192 conv 3\xD73 9\u21921 \u2192 sigmoid.
// Binding order: u(0), d_full(1), rgb(2), weights(3), bias(4), params(5), output(6)

struct Params { h: u32, w: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var<storage, read>       u_gru      : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       d_full     : array<vec4<f16>>;
@group(0) @binding(2) var<storage, read>       rgb        : array<vec4<f16>>;
@group(0) @binding(3) var<storage, read>       weight_buf : array<vec4<f16>>;
@group(0) @binding(4) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(5) var<uniform>             params     : Params;
@group(0) @binding(6) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x; let y = gid.y;
    if (x >= params.w || y >= params.h) { return; }

    var acc = bias_buf[0].x;
    for (var ky = 0u; ky < 3u; ky++) {
        for (var kx = 0u; kx < 3u; kx++) {
            let iy = i32(y + ky) - 1; let ix = i32(x + kx) - 1;
            if (iy < 0 || ix < 0 || u32(iy) >= params.h || u32(ix) >= params.w) { continue; }
            let kpos = ky * 3u + kx;
            let p = u32(iy) * params.w + u32(ix);
            acc += dot(weight_buf[kpos * 3u + 0u].xy,  u_gru[p].xy);
            acc += dot(weight_buf[kpos * 3u + 1u],     d_full[p]);
            acc += dot(weight_buf[kpos * 3u + 2u].xyz, rgb[p].xyz);
        }
    }

    output_buf[y * params.w + x] = vec4<f16>(1.0h / (1.0h + exp(-acc)), 0.0h, 0.0h, 0.0h);
}
`;var Me=class extends h{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?xo:vo,this.output=a.tensor(e.h,e.w,4),this.inputs=[e,i,r],this.weights=[a.upload(m(s.weights)),a.upload(w(s.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(e.w/8),Math.ceil(e.h/8),1]}};var yo=`// Bilinear upsample + channel concat fused.
// input_a is the decoder tensor at small spatial resolution (in_h \xD7 in_w).
// input_b is the encoder skip feature already at output resolution (out_h \xD7 out_w).
// For output channels 0..a_groups-1: bilinearly interpolate from input_a.
// For output channels a_groups..out_groups-1: copy directly from input_b.
// Eliminates the intermediate upsample buffer and the separate concat dispatch.

struct Params {
    in_h       : u32,   // input_a spatial height
    in_w       : u32,   // input_a spatial width
    out_h      : u32,
    out_w      : u32,
    a_groups   : u32,   // input_a channel groups (upsampled)
    b_groups   : u32,   // input_b channel groups (encoder feature)
    out_groups : u32,   // a_groups + b_groups
    _pad0      : u32,
}

@group(0) @binding(0) var<storage, read>       input_a    : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       input_b    : array<vec4<f32>>;
@group(0) @binding(2) var<uniform>             params     : Params;
@group(0) @binding(3) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let c  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || c >= params.out_groups) { return; }

    let out_idx = oy * params.out_w * params.out_groups + ox * params.out_groups + c;

    if (c < params.a_groups) {
        let IH = params.in_h;
        let IW = params.in_w;
        let AG = params.a_groups;

        let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
        let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

        let x0 = u32(clamp(i32(floor(src_x)),     0, i32(IW) - 1));
        let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(IW) - 1));
        let y0 = u32(clamp(i32(floor(src_y)),     0, i32(IH) - 1));
        let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(IH) - 1));

        let wx = src_x - floor(src_x);
        let wy = src_y - floor(src_y);

        let tl = input_a[y0 * IW * AG + x0 * AG + c];
        let tr = input_a[y0 * IW * AG + x1 * AG + c];
        let bl = input_a[y1 * IW * AG + x0 * AG + c];
        let br = input_a[y1 * IW * AG + x1 * AG + c];

        output_buf[out_idx] = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
                            +        wy  * ((1.0 - wx) * bl + wx * br);
    } else {
        let c_b = c - params.a_groups;
        output_buf[out_idx] = input_b[oy * params.out_w * params.b_groups + ox * params.b_groups + c_b];
    }
}
`;var wo=`enable f16;

// Bilinear upsample + channel concat fused \u2014 full f16 variant.
// Bilinear weights (wx, wy) and intermediate blends computed in f32; result cast to f16.

struct Params {
    in_h       : u32,
    in_w       : u32,
    out_h      : u32,
    out_w      : u32,
    a_groups   : u32,
    b_groups   : u32,
    out_groups : u32,
    _pad0      : u32,
}

@group(0) @binding(0) var<storage, read>       input_a    : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       input_b    : array<vec4<f16>>;
@group(0) @binding(2) var<uniform>             params     : Params;
@group(0) @binding(3) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let c  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || c >= params.out_groups) { return; }

    let out_idx = oy * params.out_w * params.out_groups + ox * params.out_groups + c;

    if (c < params.a_groups) {
        let IH = params.in_h;
        let IW = params.in_w;
        let AG = params.a_groups;

        let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
        let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

        let x0 = u32(clamp(i32(floor(src_x)),     0, i32(IW) - 1));
        let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(IW) - 1));
        let y0 = u32(clamp(i32(floor(src_y)),     0, i32(IH) - 1));
        let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(IH) - 1));

        let wx = src_x - floor(src_x);
        let wy = src_y - floor(src_y);

        let tl = vec4<f32>(input_a[y0 * IW * AG + x0 * AG + c]);
        let tr = vec4<f32>(input_a[y0 * IW * AG + x1 * AG + c]);
        let bl = vec4<f32>(input_a[y1 * IW * AG + x0 * AG + c]);
        let br = vec4<f32>(input_a[y1 * IW * AG + x1 * AG + c]);

        let result = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
                   +        wy  * ((1.0 - wx) * bl + wx * br);
        output_buf[out_idx] = vec4<f16>(result);
    } else {
        let c_b = c - params.a_groups;
        output_buf[out_idx] = input_b[oy * params.out_w * params.b_groups + ox * params.b_groups + c_b];
    }
}
`;var ze=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?wo:yo;let s=e.c/4,n=i.c/4,p=s+n;this.output=a.tensor(r.outH,r.outW,e.c+i.c),this.inputs=[e,i],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,r.outH,r.outW,s,n,p,0])),this.defaultSetup(),this.dispatch=[Math.ceil(r.outW/8),Math.ceil(r.outH/8),p]}};var To=`// Bilinear upsample + 1\xD71 pointwise conv fused.
// For each output pixel, bilinearly samples the small input for each in_group,
// immediately applies the 1\xD71 conv weights, and writes the activated result.
// Eliminates the intermediate full-resolution upsample buffer.

struct Params {
    in_h       : u32,
    in_w       : u32,
    out_h      : u32,
    out_w      : u32,
    in_groups  : u32,
    out_groups : u32,
    activation : u32,
    _pad0      : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<mat4x4<f32>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f32>>;
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let og = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || og >= params.out_groups) { return; }

    let IH = params.in_h;
    let IW = params.in_w;
    let IG = params.in_groups;

    let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
    let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

    let x0 = u32(clamp(i32(floor(src_x)),     0, i32(IW) - 1));
    let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(IW) - 1));
    let y0 = u32(clamp(i32(floor(src_y)),     0, i32(IH) - 1));
    let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(IH) - 1));

    let wx = src_x - floor(src_x);
    let wy = src_y - floor(src_y);

    var result = bias_buf[og];

    for (var ig = 0u; ig < IG; ig++) {
        let tl = input_buf[y0 * IW * IG + x0 * IG + ig];
        let tr = input_buf[y0 * IW * IG + x1 * IG + ig];
        let bl = input_buf[y1 * IW * IG + x0 * IG + ig];
        let br = input_buf[y1 * IW * IG + x1 * IG + ig];

        let sampled = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
                    +        wy  * ((1.0 - wx) * bl + wx * br);

        result += weight_buf[og * IG + ig] * sampled;
    }

    if (params.activation == 1u) {
        result = clamp(result, vec4<f32>(0.0), vec4<f32>(6.0));
    } else if (params.activation == 2u) {
        result = result * clamp(result + 3.0, vec4<f32>(0.0), vec4<f32>(6.0)) / 6.0;
    }

    output_buf[oy * params.out_w * params.out_groups + ox * params.out_groups + og] = result;
}
`;var ko=`enable f16;

// Bilinear upsample + 1\xD71 pointwise conv fused \u2014 full f16 variant.
// Bilinear weights and intermediate blends computed in f32; conv accumulation in f16.

struct Params {
    in_h       : u32,
    in_w       : u32,
    out_h      : u32,
    out_w      : u32,
    in_groups  : u32,
    out_groups : u32,
    activation : u32,
    _pad0      : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       weight_buf : array<mat4x4<f16>>;
@group(0) @binding(2) var<storage, read>       bias_buf   : array<vec4<f16>>;
@group(0) @binding(3) var<uniform>             params     : Params;
@group(0) @binding(4) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let og = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || og >= params.out_groups) { return; }

    let IH = params.in_h;
    let IW = params.in_w;
    let IG = params.in_groups;

    let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
    let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

    let x0 = u32(clamp(i32(floor(src_x)),     0, i32(IW) - 1));
    let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(IW) - 1));
    let y0 = u32(clamp(i32(floor(src_y)),     0, i32(IH) - 1));
    let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(IH) - 1));

    let wx = src_x - floor(src_x);
    let wy = src_y - floor(src_y);

    var result = bias_buf[og];

    for (var ig = 0u; ig < IG; ig++) {
        let tl = vec4<f32>(input_buf[y0 * IW * IG + x0 * IG + ig]);
        let tr = vec4<f32>(input_buf[y0 * IW * IG + x1 * IG + ig]);
        let bl = vec4<f32>(input_buf[y1 * IW * IG + x0 * IG + ig]);
        let br = vec4<f32>(input_buf[y1 * IW * IG + x1 * IG + ig]);

        let sampled = vec4<f16>((1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
                              +        wy  * ((1.0 - wx) * bl + wx * br));

        result += weight_buf[og * IG + ig] * sampled;
    }

    if (params.activation == 1u) {
        result = clamp(result, vec4<f16>(0.0h), vec4<f16>(6.0h));
    } else if (params.activation == 2u) {
        result = result * clamp(result + 3.0h, vec4<f16>(0.0h), vec4<f16>(6.0h)) / 6.0h;
    }

    output_buf[oy * params.out_w * params.out_groups + ox * params.out_groups + og] = result;
}
`;var He=class extends h{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?ko:To;let s=e.c/4,n=r.outChannels/4;this.output=a.tensor(r.outH,r.outW,r.outChannels),this.inputs=[e],this.weights=[a.upload(m(i.weights)),a.upload(m(i.bias))],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,r.outH,r.outW,s,n,r.activation==="relu6"?1:0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(r.outW/8),Math.ceil(r.outH/8),n]}};var Po=`// Bilinear upsample + sigmoid fused.
// Identical to bilinear_upsample.wgsl except sigmoid is applied at write time.
// Eliminates the intermediate full-resolution buffer and the separate sigmoid dispatch.

struct Params {
    in_h           : u32,
    in_w           : u32,
    out_h          : u32,
    out_w          : u32,
    channel_groups : u32,
    _pad0          : u32,
    _pad1          : u32,
    _pad2          : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let c  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || c >= params.channel_groups) {
        return;
    }

    let IH = params.in_h;
    let IW = params.in_w;
    let C  = params.channel_groups;

    let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
    let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

    let x0 = u32(clamp(i32(floor(src_x)),     0, i32(IW) - 1));
    let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(IW) - 1));
    let y0 = u32(clamp(i32(floor(src_y)),     0, i32(IH) - 1));
    let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(IH) - 1));

    let wx = src_x - floor(src_x);
    let wy = src_y - floor(src_y);

    let tl = input_buf[y0 * IW * C + x0 * C + c];
    let tr = input_buf[y0 * IW * C + x1 * C + c];
    let bl = input_buf[y1 * IW * C + x0 * C + c];
    let br = input_buf[y1 * IW * C + x1 * C + c];

    let result = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
               +        wy  * ((1.0 - wx) * bl + wx * br);

    output_buf[oy * params.out_w * C + ox * C + c] = 1.0 / (1.0 + exp(-result));
}
`;var Co=`enable f16;

// Bilinear upsample + sigmoid fused \u2014 full f16 variant.
// Interpolation computed in f32 for accuracy; sigmoid and result cast to f16.

struct Params {
    in_h           : u32,
    in_w           : u32,
    out_h          : u32,
    out_w          : u32,
    channel_groups : u32,
    _pad0          : u32,
    _pad1          : u32,
    _pad2          : u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let ox = gid.x;
    let oy = gid.y;
    let c  = gid.z;

    if (ox >= params.out_w || oy >= params.out_h || c >= params.channel_groups) {
        return;
    }

    let IH = params.in_h;
    let IW = params.in_w;
    let C  = params.channel_groups;

    let src_x = (f32(ox) + 0.5) * (f32(IW) / f32(params.out_w)) - 0.5;
    let src_y = (f32(oy) + 0.5) * (f32(IH) / f32(params.out_h)) - 0.5;

    let x0 = u32(clamp(i32(floor(src_x)),     0, i32(IW) - 1));
    let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(IW) - 1));
    let y0 = u32(clamp(i32(floor(src_y)),     0, i32(IH) - 1));
    let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(IH) - 1));

    let wx = src_x - floor(src_x);
    let wy = src_y - floor(src_y);

    let tl = vec4<f32>(input_buf[y0 * IW * C + x0 * C + c]);
    let tr = vec4<f32>(input_buf[y0 * IW * C + x1 * C + c]);
    let bl = vec4<f32>(input_buf[y1 * IW * C + x0 * C + c]);
    let br = vec4<f32>(input_buf[y1 * IW * C + x1 * C + c]);

    let result = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
               +        wy  * ((1.0 - wx) * bl + wx * br);

    output_buf[oy * params.out_w * C + ox * C + c] = vec4<f16>(1.0 / (1.0 + exp(-result)));
}
`;var Ne=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?Co:Po;let r=e.c/4;this.output=a.tensor(i.outH,i.outW,e.c),this.inputs=[e],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h,e.w,i.outH,i.outW,r,0,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(i.outW/8),Math.ceil(i.outH/8),r]}};var Wo=`// Composite an RGBA image over a solid background, gated by a 1-ch alpha.
// Fragment writes the canvas's swapchain texture (premultiplied output).
//
// Caller invariants (matched in CompositeSolidWebGPU):
//   - image and alpha are NHWC vec4 storage buffers, same h \xD7 w
//   - canvas.width === image.w, canvas.height === image.h (no resampling)

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width:    u32,           // image width in pixels (= canvas width)
    _pad0:    u32,
    _pad1:    u32,
    _pad2:    u32,
    bgColor:  vec4<f32>,     // .rgb used; .a ignored
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> alpha:  array<vec4<f32>>;
@group(0) @binding(2) var<uniform>       params: Params;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;

    let fg = image[i].rgb;
    let a  = alpha[i].r;
    let rgb = fg * a + params.bgColor.rgb * (1.0 - a);
    return vec4<f32>(rgb, 1.0);
}
`;var Go=`enable f16;

// Composite an RGBA image over a solid background, gated by a 1-ch alpha.
// f16 variant: image and alpha are stored as f16; values promote to f32 on
// read and the fragment writes f32 to the canvas swapchain (color attachment
// format is the swapchain's preferred format, always f32-equivalent).
//
// Caller invariants (matched in CompositeSolidWebGPU):
//   - image and alpha are NHWC vec4 storage buffers, same h \xD7 w
//   - canvas.width === image.w, canvas.height === image.h (no resampling)

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width:    u32,
    _pad0:    u32,
    _pad1:    u32,
    _pad2:    u32,
    bgColor:  vec4<f32>,
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> alpha:  array<vec4<f16>>;
@group(0) @binding(2) var<uniform>       params: Params;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;

    let fg = vec3<f32>(image[i].rgb);
    let a  = f32(alpha[i].r);
    let rgb = fg * a + params.bgColor.rgb * (1.0 - a);
    return vec4<f32>(rgb, 1.0);
}
`;var Ve=class{constructor(t,a,e,i){o(this,"backend",t);o(this,"pipeline");o(this,"bindGroup");o(this,"uniformBuffer");o(this,"outputView",null);if(a.h!==e.h||a.w!==e.w)throw new Error(`CompositeSolid: image (${a.h}\xD7${a.w}) and alpha (${e.h}\xD7${e.w}) must match. Run the upscaler first.`);let r=t.device;this.uniformBuffer=r.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});let s=new ArrayBuffer(32);new Uint32Array(s,0,1)[0]=a.w,new Float32Array(s,16,4).set([i[0],i[1],i[2],0]),r.queue.writeBuffer(this.uniformBuffer,0,s);let n=t.dtype==="f16"?Go:Wo,p=r.createShaderModule({code:n});this.pipeline=r.createRenderPipeline({layout:"auto",vertex:{module:p,entryPoint:"vs"},fragment:{module:p,entryPoint:"fs",targets:[{format:t.canvasFormat}]},primitive:{topology:"triangle-list"}}),this.bindGroup=r.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:a.buffer}},{binding:1,resource:{buffer:e.buffer}},{binding:2,resource:{buffer:this.uniformBuffer}}]})}setOutput(t){this.outputView=t.createView()}run(){if(!this.outputView)throw new Error("CompositeSolidWebGPU.run() called before setOutput()");let t=this.backend.batchEncoder(),a=t??this.backend.device.createCommandEncoder(),e=a.beginRenderPass({colorAttachments:[{view:this.outputView,clearValue:[0,0,0,1],loadOp:"clear",storeOp:"store"}]});e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.draw(6),e.end(),t||this.backend.device.queue.submit([a.finish()]),this.outputView=null}};var Uo=`// Like composite_solid but bg is an NHWC vec4 storage buffer (e.g. virtual
// background image, or a blurred copy of the input).

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width: u32,
    _pad0: u32,
    _pad1: u32,
    _pad2: u32,
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> alpha:  array<vec4<f32>>;
@group(0) @binding(2) var<uniform>       params: Params;
@group(0) @binding(3) var<storage, read> bg:     array<vec4<f32>>;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;

    let fg  = image[i].rgb;
    let a   = alpha[i].r;
    let bgc = bg[i].rgb;
    let rgb = fg * a + bgc * (1.0 - a);
    return vec4<f32>(rgb, 1.0);
}
`;var Bo=`enable f16;

// Like composite_solid_f16 but bg is an NHWC vec4<f16> storage buffer (e.g. a
// virtual background image, or a blurred copy of the input).

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width: u32,
    _pad0: u32,
    _pad1: u32,
    _pad2: u32,
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> alpha:  array<vec4<f16>>;
@group(0) @binding(2) var<uniform>       params: Params;
@group(0) @binding(3) var<storage, read> bg:     array<vec4<f16>>;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;

    let fg  = vec3<f32>(image[i].rgb);
    let a   = f32(alpha[i].r);
    let bgc = vec3<f32>(bg[i].rgb);
    let rgb = fg * a + bgc * (1.0 - a);
    return vec4<f32>(rgb, 1.0);
}
`;var Xe=class{constructor(t,a,e,i){o(this,"backend",t);o(this,"pipeline");o(this,"bindGroup");o(this,"uniformBuffer");o(this,"outputView",null);if(a.h!==e.h||a.w!==e.w||a.h!==i.h||a.w!==i.w)throw new Error(`CompositeImage: image (${a.h}\xD7${a.w}), alpha (${e.h}\xD7${e.w}), and bg (${i.h}\xD7${i.w}) must all match. Run upscaler / resizer first.`);let r=t.device;this.uniformBuffer=r.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});let s=new ArrayBuffer(16);new Uint32Array(s,0,1)[0]=a.w,r.queue.writeBuffer(this.uniformBuffer,0,s);let n=t.dtype==="f16"?Bo:Uo,p=r.createShaderModule({code:n});this.pipeline=r.createRenderPipeline({layout:"auto",vertex:{module:p,entryPoint:"vs"},fragment:{module:p,entryPoint:"fs",targets:[{format:t.canvasFormat}]},primitive:{topology:"triangle-list"}}),this.bindGroup=r.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:a.buffer}},{binding:1,resource:{buffer:e.buffer}},{binding:2,resource:{buffer:this.uniformBuffer}},{binding:3,resource:{buffer:i.buffer}}]})}setOutput(t){this.outputView=t.createView()}run(){if(!this.outputView)throw new Error("CompositeImageWebGPU.run() called before setOutput()");let t=this.backend.batchEncoder(),a=t??this.backend.device.createCommandEncoder(),e=a.beginRenderPass({colorAttachments:[{view:this.outputView,clearValue:[0,0,0,1],loadOp:"clear",storeOp:"store"}]});e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.draw(6),e.end(),t||this.backend.device.queue.submit([a.finish()]),this.outputView=null}};var Lo=`// Like composite_image but bg is sampled bilinearly \u2014 bg may be smaller than
// (image, alpha). Used by CompositorBlur to skip the final full-res upsample
// in the blur pyramid and let this shader's own per-pixel scan do the
// expansion (the work is already happening here for the composite anyway).
//
// Layout invariant: image, alpha share output dims (canvas h \xD7 w); bg is
// at a smaller resolution (bg_h \xD7 bg_w). All NHWC vec4 storage buffers,
// channelGroups = 1 (RGB padded to vec4).

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    out_w: u32,
    out_h: u32,
    bg_w:  u32,
    bg_h:  u32,
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> alpha:  array<vec4<f32>>;
@group(0) @binding(2) var<uniform>       params: Params;
@group(0) @binding(3) var<storage, read> bg:     array<vec4<f32>>;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.out_w + x;

    let fg = image[i].rgb;
    let a  = alpha[i].r;

    // Bilinear sample bg at the corresponding location. align_corners=False.
    let src_x = (f32(x) + 0.5) * (f32(params.bg_w) / f32(params.out_w)) - 0.5;
    let src_y = (f32(y) + 0.5) * (f32(params.bg_h) / f32(params.out_h)) - 0.5;
    let x0 = u32(clamp(i32(floor(src_x)),     0, i32(params.bg_w) - 1));
    let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(params.bg_w) - 1));
    let y0 = u32(clamp(i32(floor(src_y)),     0, i32(params.bg_h) - 1));
    let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(params.bg_h) - 1));
    let wx = src_x - floor(src_x);
    let wy = src_y - floor(src_y);

    let tl = bg[y0 * params.bg_w + x0].rgb;
    let tr = bg[y0 * params.bg_w + x1].rgb;
    let bl = bg[y1 * params.bg_w + x0].rgb;
    let br = bg[y1 * params.bg_w + x1].rgb;
    let bgc = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
            +        wy  * ((1.0 - wx) * bl + wx * br);

    let rgb = fg * a + bgc * (1.0 - a);
    return vec4<f32>(rgb, 1.0);
}
`;var Ao=`enable f16;

// f16 storage variant of composite_image_bilinear. bg is at a smaller
// resolution and is bilinearly sampled to match (image, alpha) at full res.
// Computation in f32; storage in f16.

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    out_w: u32,
    out_h: u32,
    bg_w:  u32,
    bg_h:  u32,
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> alpha:  array<vec4<f16>>;
@group(0) @binding(2) var<uniform>       params: Params;
@group(0) @binding(3) var<storage, read> bg:     array<vec4<f16>>;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.out_w + x;

    let fg = vec3<f32>(image[i].rgb);
    let a  = f32(alpha[i].r);

    let src_x = (f32(x) + 0.5) * (f32(params.bg_w) / f32(params.out_w)) - 0.5;
    let src_y = (f32(y) + 0.5) * (f32(params.bg_h) / f32(params.out_h)) - 0.5;
    let x0 = u32(clamp(i32(floor(src_x)),     0, i32(params.bg_w) - 1));
    let x1 = u32(clamp(i32(floor(src_x)) + 1, 0, i32(params.bg_w) - 1));
    let y0 = u32(clamp(i32(floor(src_y)),     0, i32(params.bg_h) - 1));
    let y1 = u32(clamp(i32(floor(src_y)) + 1, 0, i32(params.bg_h) - 1));
    let wx = src_x - floor(src_x);
    let wy = src_y - floor(src_y);

    let tl = vec3<f32>(bg[y0 * params.bg_w + x0].rgb);
    let tr = vec3<f32>(bg[y0 * params.bg_w + x1].rgb);
    let bl = vec3<f32>(bg[y1 * params.bg_w + x0].rgb);
    let br = vec3<f32>(bg[y1 * params.bg_w + x1].rgb);
    let bgc = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
            +        wy  * ((1.0 - wx) * bl + wx * br);

    let rgb = fg * a + bgc * (1.0 - a);
    return vec4<f32>(rgb, 1.0);
}
`;var je=class{constructor(t,a,e,i){o(this,"backend",t);o(this,"pipeline");o(this,"bindGroup");o(this,"uniformBuffer");o(this,"outputView",null);if(a.h!==e.h||a.w!==e.w)throw new Error(`CompositeImageBilinear: image (${a.h}\xD7${a.w}) and alpha (${e.h}\xD7${e.w}) must match.`);let r=t.device;this.uniformBuffer=r.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});let s=new ArrayBuffer(16),n=new Uint32Array(s);n[0]=a.w,n[1]=a.h,n[2]=i.w,n[3]=i.h,r.queue.writeBuffer(this.uniformBuffer,0,s);let p=t.dtype==="f16"?Ao:Lo,c=r.createShaderModule({code:p});this.pipeline=r.createRenderPipeline({layout:"auto",vertex:{module:c,entryPoint:"vs"},fragment:{module:c,entryPoint:"fs",targets:[{format:t.canvasFormat}]},primitive:{topology:"triangle-list"}}),this.bindGroup=r.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:a.buffer}},{binding:1,resource:{buffer:e.buffer}},{binding:2,resource:{buffer:this.uniformBuffer}},{binding:3,resource:{buffer:i.buffer}}]})}setOutput(t){this.outputView=t.createView()}run(){if(!this.outputView)throw new Error("CompositeImageBilinearWebGPU.run() called before setOutput()");let t=this.backend.batchEncoder(),a=t??this.backend.device.createCommandEncoder(),e=a.beginRenderPass({colorAttachments:[{view:this.outputView,clearValue:[0,0,0,1],loadOp:"clear",storeOp:"store"}]});e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.draw(6),e.end(),t||this.backend.device.queue.submit([a.finish()]),this.outputView=null}};var So=`// Passthrough "compositor" \u2014 writes the image directly to the canvas
// swapchain texture with no alpha math and no background. Used by RenderOp
// when the renderer is in disabled state, so the output canvas reflects
// the unmodified input frame instead of a stale matted result.
//
// Caller invariants (matched in CompositePassthroughWebGPU):
//   - image is an NHWC vec4 storage buffer
//   - canvas.width === image.w, canvas.height === image.h (no resampling)

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width: u32,
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f32>>;
@group(0) @binding(1) var<uniform>       params: Params;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;
    return vec4<f32>(image[i].rgb, 1.0);
}
`;var Eo=`enable f16;

// Passthrough "compositor" \u2014 f16 variant. Image is stored as f16; values
// promote to f32 on read and the fragment writes f32 to the canvas
// swapchain (color attachment is the swapchain's preferred f32-equivalent
// format). See composite_passthrough.wgsl for the f32 version.

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width: u32,
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f16>>;
@group(0) @binding(1) var<uniform>       params: Params;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;
    return vec4<f32>(vec3<f32>(image[i].rgb), 1.0);
}
`;var qe=class{constructor(t,a){o(this,"backend",t);o(this,"pipeline");o(this,"bindGroup");o(this,"uniformBuffer");o(this,"outputView",null);let e=t.device;this.uniformBuffer=e.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});let i=new ArrayBuffer(16);new Uint32Array(i,0,1)[0]=a.w,e.queue.writeBuffer(this.uniformBuffer,0,i);let r=t.dtype==="f16"?Eo:So,s=e.createShaderModule({code:r});this.pipeline=e.createRenderPipeline({layout:"auto",vertex:{module:s,entryPoint:"vs"},fragment:{module:s,entryPoint:"fs",targets:[{format:t.canvasFormat}]},primitive:{topology:"triangle-list"}}),this.bindGroup=e.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:a.buffer}},{binding:1,resource:{buffer:this.uniformBuffer}}]})}setOutput(t){this.outputView=t.createView()}run(){if(!this.outputView)throw new Error("CompositePassthroughWebGPU.run() called before setOutput()");let t=this.backend.batchEncoder(),a=t??this.backend.device.createCommandEncoder(),e=a.beginRenderPass({colorAttachments:[{view:this.outputView,clearValue:[0,0,0,1],loadOp:"clear",storeOp:"store"}]});e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.draw(6),e.end(),t||this.backend.device.queue.submit([a.finish()]),this.outputView=null}};var Fo=`// Composite an RGBA image over TRANSPARENCY, gated by a 1-ch alpha. The matte
// becomes the canvas alpha channel, so the subject is isolated on a transparent
// background (premultiplied output) \u2014 whatever sits behind the canvas shows
// through wherever the matte is 0. Mirrors composite_solid.wgsl without the
// background color.
//
// Caller invariants (matched in CompositeTransparentWebGPU):
//   - image and alpha are NHWC vec4 storage buffers, same h \xD7 w
//   - canvas.width === image.w, canvas.height === image.h (no resampling)

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width: u32,           // image width in pixels (= canvas width)
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> alpha:  array<vec4<f32>>;
@group(0) @binding(2) var<uniform>       params: Params;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;

    let fg = image[i].rgb;
    let a  = alpha[i].r;
    // Premultiplied subject over transparency: rgb\xB7a, matte as alpha.
    return vec4<f32>(fg * a, a);
}
`;var Do=`enable f16;

// Composite an RGBA image over TRANSPARENCY, gated by a 1-ch alpha. The matte
// becomes the canvas alpha channel, so the subject is isolated on a transparent
// background (premultiplied output). f16 variant: image and alpha are stored as
// f16 and promote to f32 on read; the fragment writes f32 to the swapchain.
//
// Caller invariants (matched in CompositeTransparentWebGPU):
//   - image and alpha are NHWC vec4 storage buffers, same h \xD7 w
//   - canvas.width === image.w, canvas.height === image.h (no resampling)

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width: u32,
};

@group(0) @binding(0) var<storage, read> image:  array<vec4<f16>>;
@group(0) @binding(1) var<storage, read> alpha:  array<vec4<f16>>;
@group(0) @binding(2) var<uniform>       params: Params;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;

    let fg = vec3<f32>(image[i].rgb);
    let a  = f32(alpha[i].r);
    return vec4<f32>(fg * a, a);
}
`;var $e=class{constructor(t,a,e){o(this,"backend",t);o(this,"pipeline");o(this,"bindGroup");o(this,"uniformBuffer");o(this,"outputView",null);if(a.h!==e.h||a.w!==e.w)throw new Error(`CompositeTransparent: image (${a.h}\xD7${a.w}) and alpha (${e.h}\xD7${e.w}) must match. Run the upscaler first.`);let i=t.device;this.uniformBuffer=i.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});let r=new ArrayBuffer(16);new Uint32Array(r,0,1)[0]=a.w,i.queue.writeBuffer(this.uniformBuffer,0,r);let s=t.dtype==="f16"?Do:Fo,n=i.createShaderModule({code:s});this.pipeline=i.createRenderPipeline({layout:"auto",vertex:{module:n,entryPoint:"vs"},fragment:{module:n,entryPoint:"fs",targets:[{format:t.canvasFormat}]},primitive:{topology:"triangle-list"}}),this.bindGroup=i.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:a.buffer}},{binding:1,resource:{buffer:e.buffer}},{binding:2,resource:{buffer:this.uniformBuffer}}]})}setOutput(t){this.outputView=t.createView()}run(){if(!this.outputView)throw new Error("CompositeTransparentWebGPU.run() called before setOutput()");let t=this.backend.device.createCommandEncoder(),a=t.beginRenderPass({colorAttachments:[{view:this.outputView,clearValue:[0,0,0,0],loadOp:"clear",storeOp:"store"}]});a.setPipeline(this.pipeline),a.setBindGroup(0,this.bindGroup),a.draw(6),a.end(),this.backend.device.queue.submit([t.finish()]),this.outputView=null}};var Oo=`// Render the raw 1-channel alpha matte as a premultiplied white silhouette
// (rgb = a, alpha = a) to the canvas swapchain. Doubles as a debug view AND a
// reusable mask a consumer can composite against their own source. Alpha only \u2014
// no image, no background.
//
// Caller invariants (matched in CompositeMatteWebGPU):
//   - alpha is an NHWC vec4 storage buffer
//   - canvas.width === alpha.w, canvas.height === alpha.h (no resampling)

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width: u32,
};

@group(0) @binding(0) var<storage, read> alpha:  array<vec4<f32>>;
@group(0) @binding(1) var<uniform>       params: Params;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;
    let a = alpha[i].r;
    return vec4<f32>(a, a, a, a);
}
`;var Ro=`enable f16;

// Render the raw 1-channel alpha matte as a premultiplied white silhouette
// (rgb = a, alpha = a) to the canvas swapchain. f16 variant: alpha is stored as
// f16 and promotes to f32 on read. Alpha only \u2014 no image, no background.
//
// Caller invariants (matched in CompositeMatteWebGPU):
//   - alpha is an NHWC vec4 storage buffer
//   - canvas.width === alpha.w, canvas.height === alpha.h (no resampling)

struct VertexOut {
    @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VertexOut {
    let verts = array<vec2<f32>, 6>(
        vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
        vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    );
    var out: VertexOut;
    out.pos = vec4<f32>(verts[vi], 0.0, 1.0);
    return out;
}

struct Params {
    width: u32,
};

@group(0) @binding(0) var<storage, read> alpha:  array<vec4<f16>>;
@group(0) @binding(1) var<uniform>       params: Params;

@fragment
fn fs(in: VertexOut) -> @location(0) vec4<f32> {
    let x = u32(in.pos.x);
    let y = u32(in.pos.y);
    let i = y * params.width + x;
    let a = f32(alpha[i].r);
    return vec4<f32>(a, a, a, a);
}
`;var Ke=class{constructor(t,a){o(this,"backend",t);o(this,"pipeline");o(this,"bindGroup");o(this,"uniformBuffer");o(this,"outputView",null);let e=t.device;this.uniformBuffer=e.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});let i=new ArrayBuffer(16);new Uint32Array(i,0,1)[0]=a.w,e.queue.writeBuffer(this.uniformBuffer,0,i);let r=t.dtype==="f16"?Ro:Oo,s=e.createShaderModule({code:r});this.pipeline=e.createRenderPipeline({layout:"auto",vertex:{module:s,entryPoint:"vs"},fragment:{module:s,entryPoint:"fs",targets:[{format:t.canvasFormat}]},primitive:{topology:"triangle-list"}}),this.bindGroup=e.createBindGroup({layout:this.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:a.buffer}},{binding:1,resource:{buffer:this.uniformBuffer}}]})}setOutput(t){this.outputView=t.createView()}run(){if(!this.outputView)throw new Error("CompositeMatteWebGPU.run() called before setOutput()");let t=this.backend.device.createCommandEncoder(),a=t.beginRenderPass({colorAttachments:[{view:this.outputView,clearValue:[0,0,0,0],loadOp:"clear",storeOp:"store"}]});a.setPipeline(this.pipeline),a.setBindGroup(0,this.bindGroup),a.draw(6),a.end(),this.backend.device.queue.submit([t.finish()]),this.outputView=null}};var Io=`// Input op \u2014 sample a regular 2D source texture (RGBA8 unorm) into the NHWC
// vec4<f32> output buffer at the target resolution. Used for ImageBitmap
// sources, which are uploaded into a persistent staging texture via
// copyExternalImageToTexture before each dispatch.

struct Params {
    out_w : u32,
    out_h : u32,
    _pad0 : u32,
    _pad1 : u32,
    // Orientation: upright uv \u2192 source uv (see model/orientation.ts).
    // su = dot(uv_x.xyz, (u, v, 1)), sv = dot(uv_y.xyz, (u, v, 1)).
    uv_x  : vec4<f32>,
    uv_y  : vec4<f32>,
}

@group(0) @binding(0) var                       src_tex     : texture_2d<f32>;
@group(0) @binding(1) var                       src_sampler : sampler;
@group(0) @binding(2) var<uniform>              params      : Params;
@group(0) @binding(3) var<storage, read_write>  output_buf  : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    if (x >= params.out_w || y >= params.out_h) { return; }

    let out_uv = vec3<f32>(
        (f32(x) + 0.5) / f32(params.out_w),
        (f32(y) + 0.5) / f32(params.out_h),
        1.0,
    );
    let uv = vec2<f32>(dot(params.uv_x.xyz, out_uv), dot(params.uv_y.xyz, out_uv));
    let rgba = textureSampleLevel(src_tex, src_sampler, uv, 0.0);
    output_buf[y * params.out_w + x] = rgba;
}
`;var Mo=`enable f16;

// Input op \u2014 f16 storage variant. Source is sampled as vec4<f32>; only the
// store is demoted to vec4<f16>.

struct Params {
    out_w : u32,
    out_h : u32,
    _pad0 : u32,
    _pad1 : u32,
    // Orientation: upright uv \u2192 source uv (see model/orientation.ts).
    // su = dot(uv_x.xyz, (u, v, 1)), sv = dot(uv_y.xyz, (u, v, 1)).
    uv_x  : vec4<f32>,
    uv_y  : vec4<f32>,
}

@group(0) @binding(0) var                       src_tex     : texture_2d<f32>;
@group(0) @binding(1) var                       src_sampler : sampler;
@group(0) @binding(2) var<uniform>              params      : Params;
@group(0) @binding(3) var<storage, read_write>  output_buf  : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    if (x >= params.out_w || y >= params.out_h) { return; }

    let out_uv = vec3<f32>(
        (f32(x) + 0.5) / f32(params.out_w),
        (f32(y) + 0.5) / f32(params.out_h),
        1.0,
    );
    let uv = vec2<f32>(dot(params.uv_x.xyz, out_uv), dot(params.uv_y.xyz, out_uv));
    let rgba = textureSampleLevel(src_tex, src_sampler, uv, 0.0);
    output_buf[y * params.out_w + x] = vec4<f16>(rgba);
}
`;var zo=`// Input op \u2014 sample a GPUExternalTexture (zero-copy VideoFrame import) into
// the NHWC vec4<f32> output buffer at the target resolution. Used when the
// caller passes a VideoFrame to setSource(); requires importExternalTexture
// to be called in the same task as the dispatch (the texture is invalidated
// after the current task completes).

struct Params {
    out_w : u32,
    out_h : u32,
    _pad0 : u32,
    _pad1 : u32,
    // Orientation: upright uv \u2192 source uv (see model/orientation.ts).
    // su = dot(uv_x.xyz, (u, v, 1)), sv = dot(uv_y.xyz, (u, v, 1)).
    uv_x  : vec4<f32>,
    uv_y  : vec4<f32>,
}

@group(0) @binding(0) var                       src_tex     : texture_external;
@group(0) @binding(1) var                       src_sampler : sampler;
@group(0) @binding(2) var<uniform>              params      : Params;
@group(0) @binding(3) var<storage, read_write>  output_buf  : array<vec4<f32>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    if (x >= params.out_w || y >= params.out_h) { return; }

    let out_uv = vec3<f32>(
        (f32(x) + 0.5) / f32(params.out_w),
        (f32(y) + 0.5) / f32(params.out_h),
        1.0,
    );
    let uv = vec2<f32>(dot(params.uv_x.xyz, out_uv), dot(params.uv_y.xyz, out_uv));
    let rgba = textureSampleBaseClampToEdge(src_tex, src_sampler, uv);
    output_buf[y * params.out_w + x] = rgba;
}
`;var Ho=`enable f16;

// Input op \u2014 texture_external + f16 storage. Sample in f32, store as f16.

struct Params {
    out_w : u32,
    out_h : u32,
    _pad0 : u32,
    _pad1 : u32,
    // Orientation: upright uv \u2192 source uv (see model/orientation.ts).
    // su = dot(uv_x.xyz, (u, v, 1)), sv = dot(uv_y.xyz, (u, v, 1)).
    uv_x  : vec4<f32>,
    uv_y  : vec4<f32>,
}

@group(0) @binding(0) var                       src_tex     : texture_external;
@group(0) @binding(1) var                       src_sampler : sampler;
@group(0) @binding(2) var<uniform>              params      : Params;
@group(0) @binding(3) var<storage, read_write>  output_buf  : array<vec4<f16>>;

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let x = gid.x;
    let y = gid.y;
    if (x >= params.out_w || y >= params.out_h) { return; }

    let out_uv = vec3<f32>(
        (f32(x) + 0.5) / f32(params.out_w),
        (f32(y) + 0.5) / f32(params.out_h),
        1.0,
    );
    let uv = vec2<f32>(dot(params.uv_x.xyz, out_uv), dot(params.uv_y.xyz, out_uv));
    let rgba = textureSampleBaseClampToEdge(src_tex, src_sampler, uv);
    output_buf[y * params.out_w + x] = vec4<f16>(rgba);
}
`;var Ye=Object.freeze({rotation:0,flip:!1});function No(u){return!u||u.rotation===0&&!u.flip}function ir(u,t){let a=u??Ye,e=t??Ye;return a.rotation===e.rotation&&a.flip===e.flip}function Ps(u){let t=(Math.round(Number(u)/90)*90%360+360)%360;return Number.isFinite(t)?t:0}function Cs(u,t,a){return a&&(a.rotation===90||a.rotation===270)?{w:t,h:u}:{w:u,h:t}}function se(u){let t=u?.rotation??0,a;switch(t){case 90:a=[0,1,0,-1,0,1];break;case 180:a=[-1,0,1,0,-1,1];break;case 270:a=[0,-1,1,1,0,0];break;default:a=[1,0,0,0,1,0]}return u?.flip&&(a=[-a[0],a[1],a[0]+a[2],-a[3],a[4],a[3]+a[5]]),a}function Ws(u,t,a){return[u[0]*t+u[1]*a+u[2],u[3]*t+u[4]*a+u[5]]}var Vo=new WeakMap;function Gs(u,t){t&&!No(t)&&Vo.set(u,t)}function Us(u){return Vo.get(u)??Ye}var sr=u=>typeof VideoFrame<"u"&&u instanceof VideoFrame,Qe=class{constructor(t,a,e){o(this,"output");o(this,"backend");o(this,"device");o(this,"dtype");o(this,"sampler");o(this,"uniformBuffer");o(this,"dispatch");o(this,"pipeline2d",null);o(this,"pipelineExternal",null);o(this,"stagingTex",null);o(this,"stagingW",0);o(this,"stagingH",0);o(this,"source",null);o(this,"outW");o(this,"outH");o(this,"orientation",null);o(this,"externalUnsupported",!1);this.backend=t,this.device=t.device,this.dtype=t.dtype,this.output=t.tensor(a,e,4),this.sampler=this.device.createSampler({magFilter:"linear",minFilter:"linear",addressModeU:"clamp-to-edge",addressModeV:"clamp-to-edge"}),this.uniformBuffer=this.device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),this.outW=e,this.outH=a,this.writeParams(null),this.dispatch=[Math.ceil(e/8),Math.ceil(a/8),1],this.pipeline2d=this.buildPipeline(this.dtype==="f16"?Mo:Io)}setSource(t,a){this.source=t,ir(a,this.orientation)||this.writeParams(a??null)}writeParams(t){let a=new ArrayBuffer(48);new Uint32Array(a,0,2).set([this.outW,this.outH]);let e=se(t);new Float32Array(a,16,8).set([e[0],e[1],e[2],0,e[3],e[4],e[5],0]),this.device.queue.writeBuffer(this.uniformBuffer,0,a),this.orientation=t}run(){if(!this.source)throw new Error("InputWebGPU.run() called before setSource()");if(sr(this.source)){if(!this.externalUnsupported)try{this.runExternal(this.source);return}catch(t){this.externalUnsupported=!0,console.warn("[longpipe] importExternalTexture unavailable, using copyExternalImageToTexture:",t?.message??t)}this.run2d(this.source)}else this.run2d(this.source)}run2d(t){let a=sr(t)?t.displayWidth:t.width,e=sr(t)?t.displayHeight:t.height;this.ensureStagingTexture(a,e),this.backend.flush(),this.device.queue.copyExternalImageToTexture({source:t,flipY:!1},{texture:this.stagingTex},[a,e]);let i=this.device.createBindGroup({layout:this.pipeline2d.getBindGroupLayout(0),entries:[{binding:0,resource:this.stagingTex.createView()},{binding:1,resource:this.sampler},{binding:2,resource:{buffer:this.uniformBuffer}},{binding:3,resource:{buffer:this.output.buffer}}]});this.dispatchOnce(this.pipeline2d,i)}runExternal(t){if(typeof this.device.importExternalTexture!="function")throw new Error("importExternalTexture not supported");this.pipelineExternal||(this.pipelineExternal=this.buildPipeline(this.dtype==="f16"?Ho:zo));let a=this.device.importExternalTexture({source:t}),e=this.device.createBindGroup({layout:this.pipelineExternal.getBindGroupLayout(0),entries:[{binding:0,resource:a},{binding:1,resource:this.sampler},{binding:2,resource:{buffer:this.uniformBuffer}},{binding:3,resource:{buffer:this.output.buffer}}]});this.dispatchOnce(this.pipelineExternal,e)}ensureStagingTexture(t,a){this.stagingTex&&this.stagingW===t&&this.stagingH===a||(this.stagingTex?.destroy(),this.stagingTex=this.device.createTexture({size:[t,a,1],format:"rgba8unorm",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT}),this.stagingW=t,this.stagingH=a)}buildPipeline(t){let a=this.device.createShaderModule({code:t});return this.device.createComputePipeline({layout:"auto",compute:{module:a,entryPoint:"main"}})}dispatchOnce(t,a){let e=this.backend.computePass();if(e){e.setPipeline(t),e.setBindGroup(0,a),e.dispatchWorkgroups(...this.dispatch);return}let i=this.device.createCommandEncoder(),r=i.beginComputePass();r.setPipeline(t),r.setBindGroup(0,a),r.dispatchWorkgroups(...this.dispatch),r.end(),this.device.queue.submit([i.finish()])}};var Xo=`// Global average pool: (H, W, C) \u2192 (1, 1, C). One 256-thread workgroup per
// channel group; each thread sums a strided slice of the plane, then the
// partials are tree-reduced in workgroup memory. Accumulates in f32 for both
// storage dtypes. Ported from the webrtcHacks selfie-segmentation demo (a
// single thread walking the plane was 80% of that network's GPU time).

struct Params {
    n  : u32,   // H * W
    g  : u32,   // channel groups
    _p0: u32,
    _p1: u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f32>>;

var<workgroup> partial : array<vec4<f32>, 256>;

@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) t: u32, @builtin(workgroup_id) wg: vec3<u32>) {
    let c = wg.x;
    var sum = vec4<f32>(0.0);
    for (var i = t; i < params.n; i += 256u) { sum += input_buf[i * params.g + c]; }
    partial[t] = sum;
    workgroupBarrier();
    for (var stride = 128u; stride > 0u; stride >>= 1u) {
        if (t < stride) { partial[t] += partial[t + stride]; }
        workgroupBarrier();
    }
    if (t == 0u) { output_buf[c] = partial[0] / f32(params.n); }
}
`;var jo=`enable f16;
// Global average pool: (H, W, C) \u2192 (1, 1, C). One 256-thread workgroup per
// channel group; each thread sums a strided slice of the plane, then the
// partials are tree-reduced in workgroup memory. Accumulates in f32 for both
// storage dtypes. Ported from the webrtcHacks selfie-segmentation demo (a
// single thread walking the plane was 80% of that network's GPU time).

struct Params {
    n  : u32,   // H * W
    g  : u32,   // channel groups
    _p0: u32,
    _p1: u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<uniform>             params     : Params;
@group(0) @binding(2) var<storage, read_write> output_buf : array<vec4<f16>>;

var<workgroup> partial : array<vec4<f32>, 256>;

@compute @workgroup_size(256)
fn main(@builtin(local_invocation_index) t: u32, @builtin(workgroup_id) wg: vec3<u32>) {
    let c = wg.x;
    var sum = vec4<f32>(0.0);
    for (var i = t; i < params.n; i += 256u) { sum += vec4<f32>(input_buf[i * params.g + c]); }
    partial[t] = sum;
    workgroupBarrier();
    for (var stride = 128u; stride > 0u; stride >>= 1u) {
        if (t < stride) { partial[t] += partial[t + stride]; }
        workgroupBarrier();
    }
    if (t == 0u) { output_buf[c] = vec4<f16>(partial[0] / f32(params.n)); }
}
`;var Je=class extends h{constructor(a,e){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");this.shader=a.dtype==="f16"?jo:Xo;let i=e.c/4;this.output=a.tensor(1,1,e.c),this.inputs=[e],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([e.h*e.w,i,0,0])),this.defaultSetup(),this.dispatch=[i,1,1]}};var qo=`// Per-channel scale: out[y, x, c] = x[y, x, c] * scale[c], scale is (1, 1, C).
// The broadcast multiply behind squeeze-excite / attention gates.

struct Params {
    n  : u32,   // H * W * channel groups (vec4 count)
    g  : u32,   // channel groups
    _p0: u32,
    _p1: u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f32>>;
@group(0) @binding(1) var<storage, read>       scale_buf  : array<vec4<f32>>;
@group(0) @binding(2) var<uniform>             params     : Params;
@group(0) @binding(3) var<storage, read_write> output_buf : array<vec4<f32>>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let i = gid.x;
    if (i >= params.n) { return; }
    output_buf[i] = input_buf[i] * scale_buf[i % params.g];
}
`;var $o=`enable f16;
// Per-channel scale: out[y, x, c] = x[y, x, c] * scale[c], scale is (1, 1, C).
// The broadcast multiply behind squeeze-excite / attention gates.

struct Params {
    n  : u32,   // H * W * channel groups (vec4 count)
    g  : u32,   // channel groups
    _p0: u32,
    _p1: u32,
}

@group(0) @binding(0) var<storage, read>       input_buf  : array<vec4<f16>>;
@group(0) @binding(1) var<storage, read>       scale_buf  : array<vec4<f16>>;
@group(0) @binding(2) var<uniform>             params     : Params;
@group(0) @binding(3) var<storage, read_write> output_buf : array<vec4<f16>>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    let i = gid.x;
    if (i >= params.n) { return; }
    output_buf[i] = input_buf[i] * scale_buf[i % params.g];
}
`;var Ze=class extends h{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader");if(i.h!==1||i.w!==1||i.c!==e.c)throw new Error(`ChannelScale: scale must be 1\xD71\xD7${e.c}, got ${i.h}\xD7${i.w}\xD7${i.c}`);this.shader=a.dtype==="f16"?$o:qo;let r=e.c/4,s=e.h*e.w*r;this.output=a.tensor(e.h,e.w,e.c),this.inputs=[e,i],this.createUniform("params","Params"),this.setUniform("params",new Uint32Array([s,r,0,0])),this.defaultSetup(),this.dispatch=[Math.ceil(s/256),1,1]}};var Es=navigator.gpu?GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST:0,nr=class u{constructor(t,a,e){o(this,"device",t);o(this,"canvas",a);o(this,"dtype",e);o(this,"ops");o(this,"presenters");o(this,"canvasContext");o(this,"canvasFormat");o(this,"bytesPerElement");o(this,"contexts",new Map);o(this,"batchState",{depth:0,enc:null,pass:null});this.bytesPerElement=e==="f16"?2:4;let i=a.getContext("webgpu");if(!i)throw new Error("Failed to get WebGPU context from canvas");this.canvasFormat=navigator.gpu.getPreferredCanvasFormat(),this.configureContext(i),this.canvasContext=i,this.contexts.set("main",i),this.ops={Conv2d:(r,s,n)=>new ce(this,r,s,n),ConvTranspose2d:(r,s,n)=>new le(this,r,s,n),DepthwiseConv2d:(r,s,n)=>new fe(this,r,s,n),Add:(r,s)=>new me(this,r,s),Sigmoid:r=>new de(this,r),Tanh:r=>new he(this,r),ElementwiseMul:(r,s)=>new ge(this,r,s),GlobalAvgPool:r=>new Je(this,r),ChannelScale:(r,s)=>new Ze(this,r,s),Warp:(r,s,n)=>new _e(this,r,s,n),FaceBoxFromHeatmaps:(r,s)=>new be(this,r,s),FaceBoxesFromHeatmaps:(r,s)=>new ve(this,r,s),ReframeState:(r,s,n,p)=>new xe(this,r,s,n,p),Reframe:(r,s)=>new ye(this,r,s),CropResample:(r,s,n)=>new we(this,r,s,n),FaceTouchupStage:(r,s,n,p,c)=>new Pe(this,r,s,n,p,c),Stabilize:(r,s,n,p,c)=>new Ce(this,r,s,n,p,c),BilinearUpsample:(r,s)=>new We(this,r,s),Crop:(r,s)=>new Ge(this,r,s),BicubicUpsample:(r,s)=>new Ue(this,r,s),ChannelConcat:(r,s)=>new Be(this,r,s),Conv2dAdd:(r,s,n,p)=>new Le(this,r,s,n,p),ProjResidual:(r,s,n,p)=>new Ae(this,r,s,n,p),ConcatConv2d:(r,s,n,p)=>new Se(this,r,s,n,p),GatesFused:(r,s,n)=>new Ee(this,r,s,n),CandUpdateFused:(r,s,n,p,c)=>new Fe(this,r,s,n,p,c),ConvExpand:(r,s)=>new De(this,r,s),CatConv6to2:(r,s,n)=>new Oe(this,r,s,n),DownAdapter:(r,s,n,p)=>new Re(this,r,s,n,p),UpFinal:(r,s,n)=>new Ie(this,r,s,n),UpFinalSkip:(r,s,n,p)=>new Me(this,r,s,n,p),UpsampleConcat:(r,s,n)=>new ze(this,r,s,n),UpsampleConv1x1:(r,s,n)=>new He(this,r,s,n),UpsampleSigmoid:(r,s)=>new Ne(this,r,s),Input:(r,s)=>new Qe(this,r,s)},this.presenters={CompositeSolid:(r,s,n,p="main")=>{let c=new Ve(this,r,s,n);return{run:()=>{c.setOutput(this.getCurrentDisplayTexture(p)),c.run()}}},CompositeImage:(r,s,n,p="main")=>{let c=new Xe(this,r,s,n);return{run:()=>{c.setOutput(this.getCurrentDisplayTexture(p)),c.run()}}},CompositeImageBilinear:(r,s,n,p="main")=>{let c=new je(this,r,s,n);return{run:()=>{c.setOutput(this.getCurrentDisplayTexture(p)),c.run()}}},CompositePassthrough:(r,s="main")=>{let n=new qe(this,r);return{run:()=>{n.setOutput(this.getCurrentDisplayTexture(s)),n.run()}}},LandmarkOverlay:(r,s,n,p,c="main")=>{let l=new Te(this,r,s,n,p);return{run:()=>{l.setOutput(this.getCurrentDisplayTexture(c)),l.run()}}},FaceTouchup:(r,s,n,p,c,l="main")=>{let f=new ke(this,r,s,n,p,c);return{run:()=>{f.setOutput(this.getCurrentDisplayTexture(l)),f.run()}}},CompositeTransparent:(r,s,n="main")=>{let p=new $e(this,r,s);return{run:()=>{p.setOutput(this.getCurrentDisplayTexture(n)),p.run()}}},CompositeMatte:(r,s="main")=>{let n=new Ke(this,r);return{run:()=>{n.setOutput(this.getCurrentDisplayTexture(s)),n.run()}}}}}batch(t){let a=this.batchState;a.depth++;try{return t()}finally{--a.depth===0&&this.flush()}}computePass(){let t=this.batchState;return t.depth===0?null:(t.pass||(t.pass=this.batchEncoder().beginComputePass()),t.pass)}batchEncoder(){let t=this.batchState;return t.depth===0?null:(t.pass&&(t.pass.end(),t.pass=null),t.enc??(t.enc=this.device.createCommandEncoder()))}flush(){let t=this.batchState;if(t.pass&&(t.pass.end(),t.pass=null),t.enc){let a=t.enc;t.enc=null,this.device.queue.submit([a.finish()])}}configureContext(t){t.configure({device:this.device,format:this.canvasFormat,alphaMode:"premultiplied"})}attachCanvas(t,a){if(t==="main")throw new Error("attachCanvas: 'main' is reserved for the create() canvas");let e=a.getContext("webgpu");if(!e)throw new Error(`attachCanvas: failed to get WebGPU context for target '${t}'`);this.configureContext(e),this.contexts.set(t,e)}static async isAvailable(){return navigator.gpu?await navigator.gpu.requestAdapter()!==null:!1}static async hasF16Support(){if(!navigator.gpu)return!1;let t=await navigator.gpu.requestAdapter();return t?t.features.has("shader-f16"):!1}static async create(t){let a=t.dtype??"f32",e=t.device;if(e){if(a==="f16"&&!e.features.has("shader-f16"))throw new Error("WebGPU dtype='f16' requested but supplied device lacks `shader-f16`")}else{let i=await navigator.gpu.requestAdapter();if(!i)throw new Error("WebGPU adapter not available");if(a==="f16"&&!i.features.has("shader-f16"))throw new Error("WebGPU dtype='f16' requested but adapter lacks `shader-f16` feature");e=await i.requestDevice({requiredFeatures:a==="f16"?["shader-f16"]:[]})}return new u(e,t.canvas,a)}getCurrentDisplayTexture(t="main"){let a=this.contexts.get(t);if(!a)throw new Error(`getCurrentDisplayTexture: no canvas attached for target '${t}'`);try{return a.getCurrentTexture()}catch{return this.configureContext(a),a.getCurrentTexture()}}tensor(t,a,e,i){let s=t*a*e*this.bytesPerElement,n=this.device.createBuffer({size:s,usage:Es,mappedAtCreation:i!==void 0});if(i!==void 0){let p=n.getMappedRange();this.writeView(p,i),n.unmap()}return{h:t,w:a,c:e,buffer:n}}upload(t){let e=t.length*this.bytesPerElement,i=this.device.createBuffer({size:e,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST,mappedAtCreation:!0});return this.writeView(i.getMappedRange(),t),i.unmap(),{buffer:i}}writeView(t,a){let e=this.dtype==="f16",i=a instanceof Uint16Array;if(e===i){e?new Uint16Array(t).set(a):new Float32Array(t).set(a);return}e?new Uint16Array(t).set(pe(a)):new Float32Array(t).set(ee(a))}async readback(t){this.flush();let a=this.device.createBuffer({size:t.buffer.size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}),e=this.device.createCommandEncoder();e.copyBufferToBuffer(t.buffer,0,a,0,t.buffer.size),this.device.queue.submit([e.finish()]),await a.mapAsync(GPUMapMode.READ);let i=a.getMappedRange(),r=this.dtype==="f16"?ee(new Uint16Array(i.slice(0))):new Float32Array(i.slice(0));return a.unmap(),a.destroy(),r}copyTensor(t,a){if(t.buffer.size!==a.buffer.size)throw new Error(`copyTensor: size mismatch (src ${t.buffer.size} vs dst ${a.buffer.size})`);let e=this.batchEncoder(),i=e??this.device.createCommandEncoder();i.copyBufferToBuffer(t.buffer,0,a.buffer,0,t.buffer.size),e||this.device.queue.submit([i.finish()])}async sync(){this.flush(),await this.device.queue.onSubmittedWorkDone()}destroy(){this.batchState.pass=null,this.batchState.enc=null,this.device.destroy()}};var Fs=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,d=class{constructor(t){o(this,"backend",t);o(this,"shader","");o(this,"program");o(this,"samplers",[]);o(this,"uniformInts",{});o(this,"uniformFloats",{});o(this,"glCache",null)}makeTexture(t,a,e){let i=this.backend.gl,r=this.backend.textureFormat,s=this.backend.toTextureView(t),n=i.createTexture();return i.bindTexture(i.TEXTURE_2D,n),i.texImage2D(i.TEXTURE_2D,0,r.internalFormat,a,e,0,r.format,r.type,s),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE),n}defaultSetup(){let t=this.backend.gl,a=t.createShader(t.VERTEX_SHADER);t.shaderSource(a,Fs),t.compileShader(a);let e=t.createShader(t.FRAGMENT_SHADER);if(t.shaderSource(e,this.shader),t.compileShader(e),!t.getShaderParameter(e,t.COMPILE_STATUS))throw new Error(`GLSL compile error: ${t.getShaderInfoLog(e)}`);if(this.program=t.createProgram(),t.attachShader(this.program,a),t.attachShader(this.program,e),t.linkProgram(this.program),!t.getProgramParameter(this.program,t.LINK_STATUS))throw new Error(`GLSL link error: ${t.getProgramInfoLog(this.program)}`)}run(){let t=this.backend.gl;t.useProgram(this.program);let a=this.glCache;if(!a||a.target!==this.output.texture){a&&t.deleteFramebuffer(a.fbo);let e=t.createFramebuffer();t.bindFramebuffer(t.FRAMEBUFFER,e),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,this.output.texture,0),a=this.glCache={samplerLocs:this.samplers.map(({name:i},r)=>{let s=t.getUniformLocation(this.program,i);return t.uniform1i(s,r),s}),ints:new Map,floats:new Map,fbo:e,target:this.output.texture}}this.samplers.forEach(({name:e,texture:i},r)=>{if(r>=a.samplerLocs.length){let s=t.getUniformLocation(this.program,e);t.uniform1i(s,r),a.samplerLocs.push(s)}t.activeTexture(t.TEXTURE0+r),t.bindTexture(t.TEXTURE_2D,i)});for(let[e,i]of Object.entries(this.uniformInts)){let r=a.ints.get(e);r||a.ints.set(e,r={loc:t.getUniformLocation(this.program,e),val:void 0}),r.val!==i&&(t.uniform1i(r.loc,i),r.val=i)}for(let[e,i]of Object.entries(this.uniformFloats)){let r=a.floats.get(e);r||a.floats.set(e,r={loc:t.getUniformLocation(this.program,e),val:void 0}),r.val!==i&&(t.uniform1f(r.loc,i),r.val=i)}t.bindFramebuffer(t.FRAMEBUFFER,a.fbo),t.viewport(0,0,this.dispatch[0],this.dispatch[1]),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6)}};var Ko=`#version 300 es
// Conv2d \u2014 handles all variants: 1\xD71 (pointwise), 3\xD73, 5\xD75, strided, BN-fused.
//
// Tensor layout: NHWC vec4 \u2014 texture dimensions (W * C/4, H).
//   texel (x * C_groups + c_group, y) = channels [c_group*4 .. c_group*4+3] at pixel (x,y).
//
// Weight layout: (I_groups * 4, K\xB2 * O_groups) RGBA32F texture.
//   Row  = z * u_out_c_groups + o_group   (kernel_pos outer, out_group inner)
//   Col  = i_group * 4 + mat_col          (4 texels per mat4)
//   mat4[col][row] = weight(in_channel=col, out_channel=row)
//   Operation: (mat4 * in_val)[r] = \u03A3_c weight(in=c, out=r) * in_val[c]  \u2014 same as WGSL.
//
// Bias layout: (O_groups, 1).
//
// Padding model: pad_top / pad_left applied to input offset; right/bottom asymmetry
// is handled implicitly by the bounds check, same as the WGSL implementation.

precision highp float;
precision highp int;

uniform sampler2D u_input;    // (in_W * in_C_groups, in_H)
uniform sampler2D u_weights;  // (in_C_groups * 4, K\xB2 * out_C_groups)
uniform sampler2D u_bias;     // (out_C_groups, 1)

uniform int u_in_w;
uniform int u_in_h;
uniform int u_in_c_groups;
uniform int u_out_c_groups;
uniform int u_kernel_h;
uniform int u_kernel_w;
uniform int u_stride;
uniform int u_pad_top;
uniform int u_pad_left;
uniform int u_activation;   // 0 = none, 1 = relu6, 2 = relu, 3 = leaky(0.1), 4 = hswish, 5 = sigmoid

out vec4 fragColor;

void main() {
    int fx      = int(gl_FragCoord.x);
    int fy      = int(gl_FragCoord.y);
    int x_out   = fx / u_out_c_groups;
    int y_out   = fy;
    int o_group = fx - x_out * u_out_c_groups;

    vec4 result = texelFetch(u_bias, ivec2(o_group, 0), 0);

    for (int ky = 0; ky < u_kernel_h; ky++) {
        for (int kx = 0; kx < u_kernel_w; kx++) {
            int in_y = y_out * u_stride + ky - u_pad_top;
            int in_x = x_out * u_stride + kx - u_pad_left;

            if (in_y < 0 || in_y >= u_in_h || in_x < 0 || in_x >= u_in_w) continue;

            int z     = ky * u_kernel_w + kx;
            int w_row = z * u_out_c_groups + o_group;

            for (int i = 0; i < u_in_c_groups; i++) {
                vec4 in_val = texelFetch(u_input, ivec2(in_x * u_in_c_groups + i, in_y), 0);

                int base = i * 4;
                mat4 w = mat4(
                    texelFetch(u_weights, ivec2(base,     w_row), 0),
                    texelFetch(u_weights, ivec2(base + 1, w_row), 0),
                    texelFetch(u_weights, ivec2(base + 2, w_row), 0),
                    texelFetch(u_weights, ivec2(base + 3, w_row), 0)
                );
                result += w * in_val;
            }
        }
    }

    if      (u_activation == 1) result = clamp(result, 0.0, 6.0);
    else if (u_activation == 2) result = max(result, vec4(0.0));
    else if (u_activation == 3) result = max(result, 0.1 * result);
    else if (u_activation == 4) result = result * clamp(result + 3.0, 0.0, 6.0) / 6.0;   // hard-swish
    else if (u_activation == 5) result = 1.0 / (1.0 + exp(-result));                      // sigmoid

    fragColor = result;
}
`;var et=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Ko);let s=P(e.h,r.kernel,r.stride,r.padding),n=P(e.w,r.kernel,r.stride,r.padding),p=e.c/4,c=r.outChannels/4,l=C(r.padding,e.h,s,r.kernel,r.stride),f=C(r.padding,e.w,n,r.kernel,r.stride),g=m(i.weights),v=m(i.bias),_=this.makeTexture(g,p*4,r.kernel*r.kernel*c),x=this.makeTexture(v,c,1),b=n*c,y=this.makeTexture(null,b,s);this.output={h:s,w:n,c:r.outChannels,texture:y,texW:b,texH:s},this.inputs=[e],this.weights=[],this.samplers=[{name:"u_input",texture:e.texture},{name:"u_weights",texture:_},{name:"u_bias",texture:x}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_in_c_groups:p,u_out_c_groups:c,u_kernel_h:r.kernel,u_kernel_w:r.kernel,u_stride:r.stride,u_pad_top:l,u_pad_left:f,u_activation:O(r.activation)},this.defaultSetup(),this.dispatch=[b,s]}};var Yo=`#version 300 es
// ConvTranspose2d \u2014 gather form. Identical texture layouts + mat4 weight
// semantics as conv2d.glsl; only the spatial mapping differs:
//   in_y = (y_out + pad - ky) / stride   (must divide evenly + be in bounds)
// No explicit kernel flip \u2014 the (y_out + pad - ky) indexing carries it.

precision highp float;
precision highp int;

uniform sampler2D u_input;    // (in_W * in_C_groups, in_H)
uniform sampler2D u_weights;  // (in_C_groups * 4, K\xB2 * out_C_groups)
uniform sampler2D u_bias;     // (out_C_groups, 1)

uniform int u_in_w;
uniform int u_in_h;
uniform int u_in_c_groups;
uniform int u_out_c_groups;
uniform int u_kernel_h;
uniform int u_kernel_w;
uniform int u_stride;
uniform int u_pad_top;
uniform int u_pad_left;
uniform int u_activation;   // 0 = none, 1 = relu6, 2 = relu, 3 = leaky(0.1), 4 = hswish, 5 = sigmoid

out vec4 fragColor;

void main() {
    int fx      = int(gl_FragCoord.x);
    int fy      = int(gl_FragCoord.y);
    int x_out   = fx / u_out_c_groups;
    int y_out   = fy;
    int o_group = fx - x_out * u_out_c_groups;

    vec4 result = texelFetch(u_bias, ivec2(o_group, 0), 0);

    for (int ky = 0; ky < u_kernel_h; ky++) {
        for (int kx = 0; kx < u_kernel_w; kx++) {
            int iy_num = y_out + u_pad_top  - ky;
            int ix_num = x_out + u_pad_left - kx;
            if (iy_num < 0 || ix_num < 0) continue;
            if ((iy_num % u_stride) != 0 || (ix_num % u_stride) != 0) continue;
            int in_y = iy_num / u_stride;
            int in_x = ix_num / u_stride;
            if (in_y >= u_in_h || in_x >= u_in_w) continue;

            int z     = ky * u_kernel_w + kx;
            int w_row = z * u_out_c_groups + o_group;

            for (int i = 0; i < u_in_c_groups; i++) {
                vec4 in_val = texelFetch(u_input, ivec2(in_x * u_in_c_groups + i, in_y), 0);

                int base = i * 4;
                mat4 w = mat4(
                    texelFetch(u_weights, ivec2(base,     w_row), 0),
                    texelFetch(u_weights, ivec2(base + 1, w_row), 0),
                    texelFetch(u_weights, ivec2(base + 2, w_row), 0),
                    texelFetch(u_weights, ivec2(base + 3, w_row), 0)
                );
                result += w * in_val;
            }
        }
    }

    if      (u_activation == 1) result = clamp(result, 0.0, 6.0);
    else if (u_activation == 2) result = max(result, vec4(0.0));
    else if (u_activation == 3) result = max(result, 0.1 * result);
    else if (u_activation == 4) result = result * clamp(result + 3.0, 0.0, 6.0) / 6.0;   // hard-swish
    else if (u_activation == 5) result = 1.0 / (1.0 + exp(-result));                      // sigmoid

    fragColor = result;
}
`;var tt=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Yo);let s=te(e.h,r.kernel,r.stride,r.padding),n=te(e.w,r.kernel,r.stride,r.padding),p=e.c/4,c=r.outChannels/4,l=m(i.weights),f=m(i.bias),g=this.makeTexture(l,p*4,r.kernel*r.kernel*c),v=this.makeTexture(f,c,1),_=n*c,x=this.makeTexture(null,_,s);this.output={h:s,w:n,c:r.outChannels,texture:x,texW:_,texH:s},this.inputs=[e],this.weights=[],this.samplers=[{name:"u_input",texture:e.texture},{name:"u_weights",texture:g},{name:"u_bias",texture:v}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_in_c_groups:p,u_out_c_groups:c,u_kernel_h:r.kernel,u_kernel_w:r.kernel,u_stride:r.stride,u_pad_top:r.padding,u_pad_left:r.padding,u_activation:O(r.activation)},this.defaultSetup(),this.dispatch=[_,s]}};var Qo=`#version 300 es
// Depthwise Conv2d \u2014 groups = in_channels (each channel convolved independently).
//
// Weight layout: (C_groups, K\xB2) RGBA32F texture \u2014 contrast with conv2d which uses mat4.
//   texel (c_group, z) = vec4 kernel weights for 4 channels at kernel position z.
//   Operation: element-wise multiply (not matmul). 4\xD7 smaller than a mat4 approach.
//
// Padding model: same asymmetric SAME-pad handling as conv2d.glsl.

precision highp float;
precision highp int;

uniform sampler2D u_input;    // (in_W * C_groups, in_H)
uniform sampler2D u_weights;  // (C_groups, K\xB2)
uniform sampler2D u_bias;     // (C_groups, 1)

uniform int u_in_w;
uniform int u_in_h;
uniform int u_c_groups;
uniform int u_kernel_h;
uniform int u_kernel_w;
uniform int u_stride;
uniform int u_pad_top;
uniform int u_pad_left;
uniform int u_activation;    // 0 = none, 1 = relu6, 2 = relu, 3 = leaky(0.1), 4 = hswish, 5 = sigmoid

out vec4 fragColor;

void main() {
    int fx      = int(gl_FragCoord.x);
    int fy      = int(gl_FragCoord.y);
    int x_out   = fx / u_c_groups;
    int y_out   = fy;
    int c_group = fx - x_out * u_c_groups;

    vec4 result = texelFetch(u_bias, ivec2(c_group, 0), 0);

    for (int ky = 0; ky < u_kernel_h; ky++) {
        for (int kx = 0; kx < u_kernel_w; kx++) {
            int in_y = y_out * u_stride + ky - u_pad_top;
            int in_x = x_out * u_stride + kx - u_pad_left;

            if (in_y < 0 || in_y >= u_in_h || in_x < 0 || in_x >= u_in_w) continue;

            int z = ky * u_kernel_w + kx;

            vec4 in_val = texelFetch(u_input,   ivec2(in_x * u_c_groups + c_group, in_y), 0);
            vec4 w      = texelFetch(u_weights, ivec2(c_group, z), 0);

            result += w * in_val;  // element-wise multiply, not matmul
        }
    }

    if      (u_activation == 1) result = clamp(result, 0.0, 6.0);
    else if (u_activation == 2) result = max(result, vec4(0.0));
    else if (u_activation == 3) result = max(result, 0.1 * result);
    else if (u_activation == 4) result = result * clamp(result + 3.0, 0.0, 6.0) / 6.0;
    else if (u_activation == 5) result = 1.0 / (1.0 + exp(-result));

    fragColor = result;
}
`;var rt=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Qo);let s=P(e.h,r.kernel,r.stride,r.padding),n=P(e.w,r.kernel,r.stride,r.padding),p=e.c/4,c=C(r.padding,e.h,s,r.kernel,r.stride),l=C(r.padding,e.w,n,r.kernel,r.stride),f=m(i.weights),g=m(i.bias),v=this.makeTexture(f,p,r.kernel*r.kernel),_=this.makeTexture(g,p,1),x=n*p,b=this.makeTexture(null,x,s);this.output={h:s,w:n,c:e.c,texture:b,texW:x,texH:s},this.inputs=[e],this.weights=[],this.samplers=[{name:"u_input",texture:e.texture},{name:"u_weights",texture:v},{name:"u_bias",texture:_}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_c_groups:p,u_kernel_h:r.kernel,u_kernel_w:r.kernel,u_stride:r.stride,u_pad_top:c,u_pad_left:l,u_activation:O(r.activation)},this.defaultSetup(),this.dispatch=[x,s]}};var Jo=`#version 300 es
// Element-wise add \u2014 both inputs and output share the same texture dimensions.
// Works for any 2D layout; used here with a flat (nVec4, 1) texture.

precision highp float;

uniform sampler2D u_input_a;
uniform sampler2D u_input_b;

out vec4 fragColor;

void main() {
    ivec2 fc = ivec2(gl_FragCoord.xy);
    fragColor = texelFetch(u_input_a, fc, 0) + texelFetch(u_input_b, fc, 0);
}
`;var ot=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",Jo);let r=e,s=this.makeTexture(null,r.texW,r.texH);this.output={h:e.h,w:e.w,c:e.c,texture:s,texW:r.texW,texH:r.texH},this.inputs=[e,i],this.samplers=[{name:"u_input_a",texture:e.texture},{name:"u_input_b",texture:i.texture}],this.defaultSetup(),this.dispatch=[r.texW,r.texH]}};var Zo=`#version 300 es
// Element-wise sigmoid \u2014 works on any texture layout (flat or spatial).

precision highp float;

uniform sampler2D u_input;

out vec4 fragColor;

void main() {
    vec4 x = texelFetch(u_input, ivec2(gl_FragCoord.xy), 0);
    fragColor = 1.0 / (1.0 + exp(-x));
}
`;var at=class extends d{constructor(a,e){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",Zo);let i=e,r=this.makeTexture(null,i.texW,i.texH);this.output={h:e.h,w:e.w,c:e.c,texture:r,texW:i.texW,texH:i.texH},this.inputs=[e],this.samplers=[{name:"u_input",texture:i.texture}],this.defaultSetup(),this.dispatch=[i.texW,i.texH]}};var ea=`#version 300 es
// Element-wise tanh \u2014 used by ConvGRU candidate activation.
// Layout-agnostic (flat or spatial); GLSL tanh is element-wise on vec4.

precision highp float;

uniform sampler2D u_input;

out vec4 fragColor;

void main() {
    fragColor = tanh(texelFetch(u_input, ivec2(gl_FragCoord.xy), 0));
}
`;var it=class extends d{constructor(a,e){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",ea);let i=e,r=this.makeTexture(null,i.texW,i.texH);this.output={h:e.h,w:e.w,c:e.c,texture:r,texW:i.texW,texH:i.texH},this.inputs=[e],this.samplers=[{name:"u_input",texture:i.texture}],this.defaultSetup(),this.dispatch=[i.texW,i.texH]}};var ta=`#version 300 es
// Element-wise multiply \u2014 used in ConvGRU for r \u2299 h_prev.
// Same shape constraint as add.glsl.

precision highp float;

uniform sampler2D u_input_a;
uniform sampler2D u_input_b;

out vec4 fragColor;

void main() {
    ivec2 fc = ivec2(gl_FragCoord.xy);
    fragColor = texelFetch(u_input_a, fc, 0) * texelFetch(u_input_b, fc, 0);
}
`;var st=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",ta);let r=e,s=this.makeTexture(null,r.texW,r.texH);this.output={h:e.h,w:e.w,c:e.c,texture:s,texW:r.texW,texH:r.texH},this.inputs=[e,i],this.samplers=[{name:"u_input_a",texture:e.texture},{name:"u_input_b",texture:i.texture}],this.defaultSetup(),this.dispatch=[r.texW,r.texH]}};var ra=`#version 300 es
// Bilinear gather-warp. out[p] = sample(source, p + flow_scale\xB7flow[p].xy),
// edge-clamped. Source/output are (W\xB7G, H) with G = c/4 channel groups
// (fragment x decomposes to pixel + group, like conv); flow is 4-ch, same
// spatial resolution, vector in .xy.

precision highp float;
precision highp int;

uniform sampler2D u_source;   // (W * G, H)
uniform sampler2D u_flow;     // (W, H), flow in .xy
uniform int   u_w;
uniform int   u_h;
uniform int   u_groups;
uniform float u_flow_scale;

out vec4 fragColor;

vec4 samp(int x, int y, int g) {
    int cx = clamp(x, 0, u_w - 1);
    int cy = clamp(y, 0, u_h - 1);
    return texelFetch(u_source, ivec2(cx * u_groups + g, cy), 0);
}

void main() {
    int fx = int(gl_FragCoord.x);
    int y  = int(gl_FragCoord.y);
    int x  = fx / u_groups;
    int g  = fx - x * u_groups;

    vec2 f  = texelFetch(u_flow, ivec2(x, y), 0).xy;
    float sx = clamp(float(x) + u_flow_scale * f.x, 0.0, float(u_w - 1));
    float sy = clamp(float(y) + u_flow_scale * f.y, 0.0, float(u_h - 1));

    int x0 = int(floor(sx));
    int y0 = int(floor(sy));
    float tx = sx - float(x0);
    float ty = sy - float(y0);

    vec4 top = mix(samp(x0, y0, g), samp(x0 + 1, y0, g), tx);
    vec4 bot = mix(samp(x0, y0 + 1, g), samp(x0 + 1, y0 + 1, g), tx);
    fragColor = mix(top, bot, ty);
}
`;var nt=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",ra);let s=e.w,n=e.h,p=e.c/4,c=this.makeTexture(null,s*p,n);this.output={h:n,w:s,c:e.c,texture:c,texW:s*p,texH:n},this.inputs=[e,i],this.samplers=[{name:"u_source",texture:e.texture},{name:"u_flow",texture:i.texture}],this.uniformInts={u_w:s,u_h:n,u_groups:p},this.uniformFloats={u_flow_scale:r.flowScale},this.defaultSetup(),this.dispatch=[s*p,n]}};var oa=`#version 300 es
// Face-box decode from 5-keypoint heatmaps. Output is a 1\xD71 texture:
// (cx, cy, halfSide, score) in FRAME FRACTIONS (halfSide as a fraction of
// frame WIDTH; the heatmap grid shares the frame's aspect, so squaring in
// grid px squares in frame px). Peaks refined with a windowed soft-argmax
// centroid \u2014 NEVER hard argmax (whole-cell snapping jitters the crop).
//
// Single fragment does all 5 channels serially \u2014 the grid is tiny (\u2264 ~48\xD728).
// Heatmap texture: (w * 2, h) \u2014 8 channels = 2 vec4 groups per pixel.

precision highp float;
precision highp int;

uniform sampler2D u_hm;
uniform int u_h;
uniform int u_w;
uniform int u_win;
uniform float u_thresh;
uniform float u_box_scale;

out vec4 fragColor;

float hmAt(int x, int y, int k) {
    vec4 v = texelFetch(u_hm, ivec2(x * 2 + k / 4, y), 0);
    return v[k % 4];
}

void main() {
    float x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, score = 1e9;

    for (int k = 0; k < 5; k++) {
        // Peak.
        float peak = -1.0;
        int pr = 0, pc = 0;
        for (int y = 0; y < u_h; y++) {
            for (int x = 0; x < u_w; x++) {
                float v = hmAt(x, y, k);
                if (v > peak) { peak = v; pr = y; pc = x; }
            }
        }
        // Windowed soft-argmax centroid.
        int r0 = max(0, pr - u_win), r1 = min(u_h, pr + u_win + 1);
        int c0 = max(0, pc - u_win), c1 = min(u_w, pc + u_win + 1);
        float wsum = 0.0, sy = 0.0, sx = 0.0;
        for (int y = r0; y < r1; y++) {
            for (int x = c0; x < c1; x++) {
                float v = hmAt(x, y, k);
                wsum += v; sy += v * float(y); sx += v * float(x);
            }
        }
        wsum = max(wsum, 1e-6);
        float kx = sx / wsum, ky = sy / wsum;
        x0 = min(x0, kx); x1 = max(x1, kx);
        y0 = min(y0, ky); y1 = max(y1, ky);
        score = min(score, peak);
    }
    if (score < u_thresh) score = 0.0;

    float halfPx = 0.5 * u_box_scale * max(x1 - x0, y1 - y0);
    float cx = ((x0 + x1) * 0.5 + 0.5) / float(u_w);
    float cy = ((y0 + y1) * 0.5 + 0.5) / float(u_h);
    fragColor = vec4(cx, cy, halfPx / float(u_w), score);
}
`;var ut=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch",[1,1]);o(this,"shader",oa);if(e.c!==8)throw new Error(`FaceBoxFromHeatmaps: expected 8-ch heatmaps (5 real), got ${e.c}`);let r=this.makeTexture(null,1,1);this.output={h:1,w:1,c:4,texture:r,texW:1,texH:1},this.inputs=[e],this.samplers=[{name:"u_hm",texture:e.texture}],this.uniformInts={u_h:e.h,u_w:e.w,u_win:i.win},this.uniformFloats={u_thresh:i.thresh,u_box_scale:i.boxScale},this.defaultSetup()}};var aa=`#version 300 es
// MULTI-FACE box decode from 5-keypoint heatmaps \u2192 1\xD7K texture, slot i =
// (cx, cy, halfSide, score) in FRAME FRACTIONS (halfSide a fraction of frame
// WIDTH). The multi-face sibling of face_box.glsl. See face_boxes.wgsl for the
// full algorithm commentary \u2014 this mirrors it exactly.
//
// WebGL has no compute and no shared memory, so each fragment (= one face slot)
// independently redoes the ENTIRE decode \u2014 candidates for all 5 channels,
// hypotheses, NMS \u2014 and emits the slot matching its own x. That's K\xD7 redundant
// work, which is fine here: the grid is \u2264 ~48\xD728 and K \u2264 6, and it keeps the
// WGSL and GLSL paths line-for-line comparable.
//
// Heatmap texture: (w * 2, h) \u2014 8 channels = 2 vec4 groups per pixel.

precision highp float;
precision highp int;

uniform sampler2D u_hm;
uniform int u_h;
uniform int u_w;
uniform int u_win;
uniform float u_thresh;
uniform float u_box_scale;
uniform int u_max_faces;
uniform float u_tol;

out vec4 fragColor;

const int N_KP     = 5;
const int MAX_CAND = 5;
const float LAMBDA  = 0.5;
const float MIN_SEP = 1.0;
const float MIN_EYE = 1.0;

float c_x[25];
float c_y[25];
float c_s[25];
int   c_n[5];

float hmAt(int x, int y, int k) {
    vec4 v = texelFetch(u_hm, ivec2(x * 2 + k / 4, y), 0);
    return v[k % 4];
}

// ArcFace canonical template in the eye frame (origin = L-eye, +u along the
// L\u2192R eye vector, +w perpendicular), normalized by interocular distance.
float tmplU(int t) { return t == 0 ? 0.50002 : (t == 1 ? 0.08598 : 0.91410); }
float tmplW(int t) { return t == 0 ? 0.57150 : 1.15462; }

void main() {
    int myFace = int(gl_FragCoord.x);

    // \u2500\u2500 stage 1: local-maximum candidates, per channel \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    for (int k = 0; k < N_KP; k++) {
        int   pr[5];
        int   pc[5];
        float ps[5];
        int n = 0;

        for (int y = 0; y < u_h; y++) {
            for (int x = 0; x < u_w; x++) {
                float v = hmAt(x, y, k);
                if (v < u_thresh) continue;

                bool isMax = true;
                for (int dy = -1; dy <= 1; dy++) {
                    for (int dx = -1; dx <= 1; dx++) {
                        if (dx == 0 && dy == 0) continue;
                        int rr = y + dy, cc = x + dx;
                        if (rr < 0 || rr >= u_h || cc < 0 || cc >= u_w) continue;
                        float u = hmAt(cc, rr, k);
                        if (u > v || (u == v && rr * u_w + cc < y * u_w + x)) isMax = false;
                    }
                }
                if (!isMax) continue;

                int slot = n;
                if (n == MAX_CAND) {
                    if (v <= ps[MAX_CAND - 1]) continue;
                    slot = MAX_CAND - 1;
                } else {
                    n++;
                }
                while (slot > 0 && ps[slot - 1] < v) {
                    ps[slot] = ps[slot - 1]; pr[slot] = pr[slot - 1]; pc[slot] = pc[slot - 1];
                    slot--;
                }
                ps[slot] = v; pr[slot] = y; pc[slot] = x;
            }
        }

        int m = 0;
        for (int i = 0; i < n; i++) {
            float rx = float(pc[i]);
            float ry = float(pr[i]);
            if (u_win > 0) {
                int r0 = max(0, pr[i] - u_win), r1 = min(u_h, pr[i] + u_win + 1);
                int c0 = max(0, pc[i] - u_win), c1 = min(u_w, pc[i] + u_win + 1);
                float wsum = 0.0, sy = 0.0, sx = 0.0;
                for (int y = r0; y < r1; y++) {
                    for (int x = c0; x < c1; x++) {
                        float v = hmAt(x, y, k);
                        wsum += v; sy += v * float(y); sx += v * float(x);
                    }
                }
                wsum = max(wsum, 1e-6);
                rx = sx / wsum; ry = sy / wsum;
            }
            bool dup = false;
            for (int j = 0; j < m; j++) {
                float dx = c_x[k * MAX_CAND + j] - rx;
                float dy = c_y[k * MAX_CAND + j] - ry;
                if (sqrt(dx * dx + dy * dy) < MIN_SEP) dup = true;
            }
            if (dup) continue;
            c_x[k * MAX_CAND + m] = rx;
            c_y[k * MAX_CAND + m] = ry;
            c_s[k * MAX_CAND + m] = ps[i];
            m++;
        }
        c_n[k] = m;
    }

    // \u2500\u2500 stage 2: eye-pair hypotheses \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    float h_score[25];
    int   h_kp[125];
    int nh = 0;
    float maxEye = float(u_w) * 0.45;

    for (int i = 0; i < c_n[0]; i++) {
        for (int j = 0; j < c_n[1]; j++) {
            float ax = c_x[i], ay = c_y[i];
            float bx = c_x[MAX_CAND + j], by = c_y[MAX_CAND + j];
            float evx = bx - ax, evy = by - ay;
            float len = sqrt(evx * evx + evy * evy);
            if (len < MIN_EYE || len > maxEye) continue;
            vec2 ex = vec2(evx / len, evy / len);
            vec2 ey = vec2(-ex.y, ex.x);

            float sc = c_s[i] + c_s[MAX_CAND + j];
            float resid = 0.0;
            int nMatch = 2, mouths = 0, nose = -1;
            int mo[2];
            mo[0] = -1; mo[1] = -1;

            for (int t = 0; t < 3; t++) {
                int kk = t + 2;
                float px = ax + len * (tmplU(t) * ex.x + tmplW(t) * ey.x);
                float py = ay + len * (tmplU(t) * ex.y + tmplW(t) * ey.y);
                int best = -1;
                float bestD = u_tol * len;
                for (int q = 0; q < c_n[kk]; q++) {
                    float dx = c_x[kk * MAX_CAND + q] - px;
                    float dy = c_y[kk * MAX_CAND + q] - py;
                    float d = sqrt(dx * dx + dy * dy);
                    if (d < bestD) { bestD = d; best = q; }
                }
                if (best < 0) continue;
                sc += c_s[kk * MAX_CAND + best];
                resid += bestD / len;
                nMatch++;
                if (t == 0) nose = best; else { mo[t - 1] = best; mouths++; }
            }
            if (nose < 0 || mouths < 1) continue;

            h_score[nh] = sc / float(nMatch) - LAMBDA * (resid / float(nMatch - 2));
            h_kp[nh * N_KP + 0] = i;
            h_kp[nh * N_KP + 1] = j;
            h_kp[nh * N_KP + 2] = nose;
            h_kp[nh * N_KP + 3] = mo[0];
            h_kp[nh * N_KP + 4] = mo[1];
            nh++;
        }
    }

    // \u2500\u2500 stage 3/4: greedy NMS \u2192 the box for slot myFace \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    bool used[25];
    for (int i = 0; i < N_KP * MAX_CAND; i++) used[i] = false;
    int outN = 0;

    for (int iter = 0; iter < 25; iter++) {
        if (outN >= u_max_faces) break;

        int best = -1;
        float bestS = -1e8;
        for (int q = 0; q < nh; q++) {
            if (h_score[q] > bestS) { bestS = h_score[q]; best = q; }
        }
        if (best < 0) break;
        h_score[best] = -1e9;

        bool clash = false;
        for (int t = 0; t < N_KP; t++) {
            int ci = h_kp[best * N_KP + t];
            if (ci < 0) continue;
            if (used[t * MAX_CAND + ci]) clash = true;
        }
        if (clash) continue;

        float x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, score = 1e9;
        for (int t = 0; t < N_KP; t++) {
            int ci = h_kp[best * N_KP + t];
            if (ci < 0) continue;
            int e = t * MAX_CAND + ci;
            used[e] = true;
            x0 = min(x0, c_x[e]); x1 = max(x1, c_x[e]);
            y0 = min(y0, c_y[e]); y1 = max(y1, c_y[e]);
            score = min(score, c_s[e]);
        }

        if (outN == myFace) {
            float halfPx = 0.5 * u_box_scale * max(x1 - x0, y1 - y0);
            float cx = ((x0 + x1) * 0.5 + 0.5) / float(u_w);
            float cy = ((y0 + y1) * 0.5 + 0.5) / float(u_h);
            fragColor = vec4(cx, cy, halfPx / float(u_w), score);
            return;
        }
        outN++;
    }

    fragColor = vec4(0.0);   // no face in this slot
}
`;var pt=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",aa);if(e.c!==8)throw new Error(`FaceBoxesFromHeatmaps: expected 8-ch heatmaps (5 real), got ${e.c}`);if(i.maxFaces<1||i.maxFaces>6)throw new Error(`FaceBoxesFromHeatmaps: maxFaces must be 1..6, got ${i.maxFaces}`);let r=i.maxFaces;this.dispatch=[r,1];let s=this.makeTexture(null,r,1);this.output={h:1,w:r,c:4,texture:s,texW:r,texH:1},this.inputs=[e],this.samplers=[{name:"u_hm",texture:e.texture}],this.uniformInts={u_h:e.h,u_w:e.w,u_win:i.win,u_max_faces:r},this.uniformFloats={u_thresh:i.thresh,u_box_scale:i.boxScale,u_tol:i.tol},this.defaultSetup()}};var ia=`#version 300 es
// Auto-reframe state update \u2192 1\xD71\xD78 tensor, i.e. a 2\xD71 texture of vec4 groups:
//   x=0  (cx, cy, size, moving)          \u2014 the view rect
//   x=1  (subjX, subjY, subjHs, valid)   \u2014 the incumbent subject, for hysteresis
// See reframe_state.wgsl for the full commentary \u2014 this mirrors it.
//
// A fragment shader writes ONE vec4, so both fragments redo the whole (tiny)
// computation and each emits its own group \u2014 same shape as face_boxes.glsl.

precision highp float;
precision highp int;

uniform sampler2D u_box;    // 1\xD7K \u2014 (cx, cy, halfSide/W, score)
uniform sampler2D u_prev;   // 1\xD71 \u2014 previous state
uniform sampler2D u_cmd;    // 1\xD71 \u2014 .x = mode
uniform int   u_k;
uniform float u_zoom;
uniform float u_gravity;
uniform float u_margin;
uniform float u_deadband;
uniform float u_ease;
uniform float u_aspect;     // frame w/h

out vec4 fragColor;

const float MODE_HOLD  = 1.0;
const float MODE_SOLVE = 2.0;
const float SWITCH_RATIO     = 1.25;
const float TRACK_RADIUS_MIN = 0.1;

void main() {
    int group = int(gl_FragCoord.x);   // 0 = view rect, 1 = subject memory
    vec4 prev  = texelFetch(u_prev, ivec2(0, 0), 0);
    vec4 prevS = texelFetch(u_prev, ivec2(1, 0), 0);
    float mode = texelFetch(u_cmd, ivec2(0, 0), 0).x;

    // Challenger = largest live face.
    int chal = -1;
    float chalHs = 0.0;
    for (int i = 0; i < u_k; i++) {
        vec4 b = texelFetch(u_box, ivec2(i, 0), 0);
        if (b.w > 0.0 && b.z > chalHs) { chalHs = b.z; chal = i; }
    }
    if (chal < 0) {
        // Hold, and keep the subject memory \u2014 a one-frame detection miss must not
        // hand the camera to someone else.
        fragColor = (group == 0) ? prev : prevS;
        return;
    }

    // Incumbent = the live face nearest where the subject was (slot indices are
    // not stable identities, so it's tracked by position).
    int inc = -1;
    float incD = 1e9;
    if (prevS.w > 0.5) {
        float radius = max(TRACK_RADIUS_MIN, prevS.z * 2.0);
        for (int i = 0; i < u_k; i++) {
            vec4 b = texelFetch(u_box, ivec2(i, 0), 0);
            if (b.w <= 0.0) continue;
            float d = length(vec2(b.x - prevS.x, b.y - prevS.y));
            if (d < radius && d < incD) { incD = d; inc = i; }
        }
    }

    int pick = chal;
    if (inc >= 0 && chalHs <= texelFetch(u_box, ivec2(inc, 0), 0).z * SWITCH_RATIO) pick = inc;
    vec4 subj = texelFetch(u_box, ivec2(pick, 0), 0);
    if (group == 1) { fragColor = vec4(subj.x, subj.y, subj.z, 1.0); return; }

    float halfX = subj.z;
    float halfY = subj.z * u_aspect;
    // Fallback = the full frame (no reframe) \u2014 see reframe_state.wgsl.
    float wcx = 0.5, wcy = 0.5, ws = 1.0;
    for (int t = 0; t <= 25; t++) {
        float z = u_zoom + (1.0 - u_zoom) * (float(t) / 25.0);
        float s = 1.0 / z;
        float cx = clamp(0.5 + u_gravity * (subj.x - 0.5), s * 0.5, 1.0 - s * 0.5);
        float cy = clamp(0.5 + u_gravity * (subj.y - 0.5), s * 0.5, 1.0 - s * 0.5);
        if (abs(subj.x - cx) + halfX + u_margin <= s * 0.5 &&
            abs(subj.y - cy) + halfY + u_margin <= s * 0.5) {
            wcx = cx; wcy = cy; ws = s;
            break;
        }
    }
    if (prev.z <= 0.0 || mode == MODE_SOLVE) { fragColor = vec4(wcx, wcy, ws, 0.0); return; }
    if (mode == MODE_HOLD) { fragColor = prev; return; }

    float d = length(vec2(wcx - prev.x, wcy - prev.y)) + abs(ws - prev.z);
    float moving = prev.w;
    if (d > u_deadband) moving = 1.0;
    else if (d < u_deadband * 0.3) moving = 0.0;
    if (moving < 0.5) { fragColor = vec4(prev.xyz, 0.0); return; }

    fragColor = vec4(
        mix(prev.x, wcx, u_ease),
        mix(prev.y, wcy, u_ease),
        mix(prev.z, ws,  u_ease),
        1.0
    );
}
`;var ct=class extends d{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch",[2,1]);o(this,"shader",ia);let n=this.makeTexture(null,2,1);this.output={h:1,w:1,c:8,texture:n,texW:2,texH:1},this.inputs=[e,i,r],this.samplers=[{name:"u_box",texture:e.texture},{name:"u_prev",texture:i.texture},{name:"u_cmd",texture:r.texture}],this.uniformInts={u_k:e.w*e.h},this.uniformFloats={u_zoom:s.zoom,u_gravity:s.gravity,u_margin:s.margin,u_deadband:s.deadband,u_ease:s.ease,u_aspect:s.aspect},this.defaultSetup()}};var sa=`#version 300 es
// Apply the reframe crop: sample \`src\` through the view rect. Same shape in and
// out. See reframe.wgsl for why this sits after the effect chain and touches
// only the foreground + alpha (never the background).
//
// rect = (cx, cy, size, moving), frame fractions; size \u2264 0 \u2192 identity.

precision highp float;
precision highp int;

uniform sampler2D u_src;
uniform sampler2D u_rect;   // 1\xD71
uniform int u_h;
uniform int u_w;

out vec4 fragColor;

vec4 samp(int x, int y) {
    return texelFetch(u_src, ivec2(clamp(x, 0, u_w - 1), clamp(y, 0, u_h - 1)), 0);
}

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    vec4 r = texelFetch(u_rect, ivec2(0, 0), 0);
    float s = r.z, rcx = r.x, rcy = r.y;
    if (s <= 0.0) { s = 1.0; rcx = 0.5; rcy = 0.5; }

    float fx = (rcx - s * 0.5) + ((float(x) + 0.5) / float(u_w)) * s;
    float fy = (rcy - s * 0.5) + ((float(y) + 0.5) / float(u_h)) * s;
    // fraction \u2192 texel index; an identity rect lands exactly on texel centres,
    // making the op a bit-exact copy.
    float sx = fx * float(u_w) - 0.5;
    float sy = fy * float(u_h) - 0.5;

    int x0 = int(floor(sx));
    int y0 = int(floor(sy));
    float tx = sx - float(x0);
    float ty = sy - float(y0);

    vec4 top = mix(samp(x0, y0),     samp(x0 + 1, y0),     tx);
    vec4 bot = mix(samp(x0, y0 + 1), samp(x0 + 1, y0 + 1), tx);
    fragColor = mix(top, bot, ty);
}
`;var lt=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",sa);let r=this.makeTexture(null,e.w,e.h);this.output={h:e.h,w:e.w,c:4,texture:r,texW:e.w,texH:e.h},this.inputs=[e,i],this.samplers=[{name:"u_src",texture:e.texture},{name:"u_rect",texture:i.texture}],this.uniformInts={u_h:e.h,u_w:e.w},this.defaultSetup(),this.dispatch=[e.w,e.h]}};var na=`#version 300 es
// Box-driven square crop + bilinear resample + ((rgb - mean)/std) normalize.
// Reads the box tensor (face_box output: cx, cy, halfSide, score in frame
// fractions; halfSide as a fraction of frame WIDTH) and emits the landmark
// model's input, .w = 0. Sampling mirrors landmark training's warpAffine:
// src = center + (u - out/2) \xB7 side/out.
//
// frame texture: (w, h) \u2014 4-ch, 1 group. box texture: 1\xD71.

precision highp float;
precision highp int;

uniform sampler2D u_frame;
uniform sampler2D u_box;
uniform int u_in_h;
uniform int u_in_w;
uniform int u_out_h;
uniform int u_out_w;
uniform int u_slot;   // box-tensor slot (multi-face); 0 for the single-face path
uniform float u_mean_r;
uniform float u_mean_g;
uniform float u_mean_b;
uniform float u_std_r;
uniform float u_std_g;
uniform float u_std_b;

out vec4 fragColor;

vec4 samp(int x, int y) {
    return texelFetch(u_frame, ivec2(clamp(x, 0, u_in_w - 1), clamp(y, 0, u_in_h - 1)), 0);
}

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    vec4 box = texelFetch(u_box, ivec2(u_slot, 0), 0);
    float cx   = box.x * float(u_in_w);
    float cy   = box.y * float(u_in_h);
    float side = 2.0 * box.z * float(u_in_w);

    float sx = clamp(cx + (float(x) - float(u_out_w) * 0.5) * side / float(u_out_w), 0.0, float(u_in_w - 1));
    float sy = clamp(cy + (float(y) - float(u_out_h) * 0.5) * side / float(u_out_h), 0.0, float(u_in_h - 1));

    int x0 = int(floor(sx));
    int y0 = int(floor(sy));
    float tx = sx - float(x0);
    float ty = sy - float(y0);

    vec4 top = mix(samp(x0, y0),     samp(x0 + 1, y0),     tx);
    vec4 bot = mix(samp(x0, y0 + 1), samp(x0 + 1, y0 + 1), tx);
    vec4 v = mix(top, bot, ty);

    vec3 mean = vec3(u_mean_r, u_mean_g, u_mean_b);
    vec3 std  = vec3(u_std_r, u_std_g, u_std_b);
    fragColor = vec4((v.rgb - mean) / std, 0.0);
}
`;var ft=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",na);let s=r.slot??0;if(s>=i.w*i.h)throw new Error(`CropResample: slot ${s} out of range for a ${i.h}\xD7${i.w} box tensor`);let n=this.makeTexture(null,r.outW,r.outH);this.output={h:r.outH,w:r.outW,c:4,texture:n,texW:r.outW,texH:r.outH},this.inputs=[e,i],this.samplers=[{name:"u_frame",texture:e.texture},{name:"u_box",texture:i.texture}],this.uniformInts={u_in_h:e.h,u_in_w:e.w,u_out_h:r.outH,u_out_w:r.outW,u_slot:s},this.uniformFloats={u_mean_r:r.mean[0],u_mean_g:r.mean[1],u_mean_b:r.mean[2],u_std_r:r.std[0],u_std_g:r.std[1],u_std_b:r.std[2]},this.defaultSetup(),this.dispatch=[r.outW,r.outH]}};var mt=`#version 300 es
// Passthrough "compositor": writes the image directly to the canvas
// (default framebuffer). No alpha math, no background. Used by RenderOp
// when the renderer is in disabled state.
//
// Caller invariants:
//   - canvas (viewport) === image h \xD7 w (no resampling here)

precision highp float;

uniform sampler2D u_image;   // image as NHWC vec4 (RGBA)

out vec4 fragColor;

void main() {
    // WebGL gl_FragCoord origin is bottom-left; tensor textures are stored
    // top-down. Flip y so the displayed image is upright. (Matches what the
    // existing composite_solid.glsl does.)
    int H = textureSize(u_image, 0).y;
    ivec2 px = ivec2(int(gl_FragCoord.x), H - 1 - int(gl_FragCoord.y));
    vec3  rgb = texelFetch(u_image, px, 0).rgb;
    fragColor = vec4(rgb, 1.0);
}
`;var Ys=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,Qs=`#version 300 es
precision highp float;
uniform sampler2D u_lm;
uniform sampler2D u_box;
uniform int u_slot;
uniform float u_thresh;
uniform float u_point_size;
uniform float u_canvas_w;
uniform float u_canvas_h;

void main() {
    int i = gl_VertexID;
    vec4 box = texelFetch(u_box, ivec2(u_slot, 0), 0);
    if (box.w < u_thresh) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // clipped away
        gl_PointSize = 0.0;
        return;
    }
    vec4 g = texelFetch(u_lm, ivec2(i / 2, 0), 0);
    float lx = g[(i % 2) * 2];
    float ly = g[(i % 2) * 2 + 1];

    float hsx = box.z;
    float hsy = box.z * u_canvas_w / u_canvas_h;
    float px = (box.x - hsx) + lx * 2.0 * hsx;
    float py = (box.y - hsy) + ly * 2.0 * hsy;

    gl_Position = vec4(px * 2.0 - 1.0, 1.0 - 2.0 * py, 0.0, 1.0);
    gl_PointSize = u_point_size;
}`,Js=`#version 300 es
precision highp float;
uniform vec3 u_color;
out vec4 fragColor;
void main() { fragColor = vec4(u_color, 1.0); }`;function ua(u,t,a,e){let i=u.createShader(u.VERTEX_SHADER);if(u.shaderSource(i,t),u.compileShader(i),!u.getShaderParameter(i,u.COMPILE_STATUS))throw new Error(`${e} vert compile error: ${u.getShaderInfoLog(i)}`);let r=u.createShader(u.FRAGMENT_SHADER);if(u.shaderSource(r,a),u.compileShader(r),!u.getShaderParameter(r,u.COMPILE_STATUS))throw new Error(`${e} frag compile error: ${u.getShaderInfoLog(r)}`);let s=u.createProgram();if(u.attachShader(s,i),u.attachShader(s,r),u.linkProgram(s),!u.getProgramParameter(s,u.LINK_STATUS))throw new Error(`${e} link error: ${u.getProgramInfoLog(s)}`);return s}var dt=class{constructor(t,a,e,i,r){o(this,"backend",t);o(this,"imgProgram");o(this,"ptsProgram");o(this,"imageTex");o(this,"lmTex");o(this,"boxTex");o(this,"params");o(this,"canvasW");o(this,"canvasH");o(this,"slot");if(e.c<r.count*2)throw new Error(`LandmarkOverlay: landmarks tensor holds ${e.c/2} points < count ${r.count}`);if(this.slot=r.slot??0,this.slot>=i.w*i.h)throw new Error(`LandmarkOverlay: slot ${this.slot} out of range for a ${i.h}\xD7${i.w} box tensor`);this.imageTex=a.texture,this.lmTex=e.texture,this.boxTex=i.texture,this.params=r,this.canvasW=a.w,this.canvasH=a.h;let s=t.gl;this.imgProgram=ua(s,Ys,mt,"landmark_overlay img"),this.ptsProgram=ua(s,Qs,Js,"landmark_overlay pts")}run(){let t=this.backend.gl;this.backend.bindDisplayFramebuffer(),t.bindVertexArray(null),(this.params.drawImage??!0)&&(t.useProgram(this.imgProgram),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.imageTex),t.uniform1i(t.getUniformLocation(this.imgProgram,"u_image"),0),t.drawArrays(t.TRIANGLES,0,6)),t.useProgram(this.ptsProgram),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.lmTex),t.uniform1i(t.getUniformLocation(this.ptsProgram,"u_lm"),0),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,this.boxTex),t.uniform1i(t.getUniformLocation(this.ptsProgram,"u_box"),1),t.uniform1i(t.getUniformLocation(this.ptsProgram,"u_slot"),this.slot),t.uniform1f(t.getUniformLocation(this.ptsProgram,"u_thresh"),this.params.thresh),t.uniform1f(t.getUniformLocation(this.ptsProgram,"u_point_size"),this.params.pointSize),t.uniform1f(t.getUniformLocation(this.ptsProgram,"u_canvas_w"),this.canvasW),t.uniform1f(t.getUniformLocation(this.ptsProgram,"u_canvas_h"),this.canvasH),t.uniform3f(t.getUniformLocation(this.ptsProgram,"u_color"),this.params.color[0],this.params.color[1],this.params.color[2]),t.drawArrays(t.POINTS,0,this.params.count)}};var $=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,ur=`
uniform sampler2D u_lm;
uniform sampler2D u_box;
uniform float u_thresh;
uniform float u_canvas_w;
uniform float u_canvas_h;
uniform int u_grid;

vec3 lmFrame(int i, int face) {
    vec4 box = texelFetch(u_box, ivec2(face, 0), 0);
    int gi = face * 478 + i;
    vec4 g = texelFetch(u_lm, ivec2(gi / 2, 0), 0);
    float lx = g[(gi % 2) * 2];
    float ly = g[(gi % 2) * 2 + 1];
    float hsx = box.z;
    float hsy = box.z * u_canvas_w / u_canvas_h;
    return vec3((box.x - hsx) + lx * 2.0 * hsx, (box.y - hsy) + ly * 2.0 * hsy, box.w);
}

// Face 'face' owns tile (face % grid, face / grid). grid=1 (K=1) -> the whole
// atlas, i.e. the single-face layout unchanged.
vec2 tileUv(vec2 uv, int face) {
    float g = float(u_grid);
    return (uv + vec2(float(face % u_grid), float(face / u_grid))) / g;
}`,pa=`#version 300 es
precision highp float;
layout(location = 0) in vec2 a_uv;
layout(location = 1) in float a_idx;
${ur}
out vec2 v_src;
void main() {
    vec3 l = lmFrame(int(a_idx), gl_InstanceID);
    if (l.z < u_thresh) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    v_src = l.xy;
    gl_Position = vec4(tileUv(a_uv, gl_InstanceID) * 2.0 - 1.0, 0.0, 1.0);
}`,ca=`
uniform sampler2D u_frame;
uniform float u_frame_w;
uniform float u_frame_h;

vec3 frameAt(int x, int y) {
    return texelFetch(u_frame, ivec2(clamp(x, 0, int(u_frame_w) - 1), clamp(y, 0, int(u_frame_h) - 1)), 0).rgb;
}
vec3 frameBilinear(vec2 f) {
    float sx = clamp(f.x * u_frame_w - 0.5, 0.0, u_frame_w - 1.0);
    float sy = clamp(f.y * u_frame_h - 0.5, 0.0, u_frame_h - 1.0);
    int x0 = int(floor(sx));
    int y0 = int(floor(sy));
    float tx = sx - float(x0);
    float ty = sy - float(y0);
    vec3 top = mix(frameAt(x0, y0),     frameAt(x0 + 1, y0),     tx);
    vec3 bot = mix(frameAt(x0, y0 + 1), frameAt(x0 + 1, y0 + 1), tx);
    return mix(top, bot, ty);
}`,la=`#version 300 es
precision highp float;
precision highp int;
in vec2 v_src;
${ca}
out vec4 fragColor;
void main() { fragColor = vec4(frameBilinear(v_src), 1.0); }`,fa=`#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_dir;
uniform float u_sigma;
uniform int u_grid;
// The tile containing 'uv', as (lo.xy, hi.zw) - filter taps clamp to it so one
// face's skin can't bleed into a neighbour's tile.
vec4 tileBounds(vec2 uv) {
    float g = float(u_grid);
    vec2 t = floor(clamp(uv, vec2(0.0), vec2(0.99999)) * g);
    return vec4(t / g, (t + vec2(1.0)) / g);
}
out vec4 fragColor;
void main() {
    vec2 uv = gl_FragCoord.xy / 512.0;
    vec4 tb = tileBounds(uv);
    float ht = 0.5 / 512.0;
    vec2 lo = tb.xy + ht, hi = tb.zw - ht;
    float s = max(u_sigma, 0.001);
    int R = int(clamp(ceil(s * 2.5), 1.0, 48.0));
    vec4 sum = vec4(0.0);
    float wsum = 0.0;
    for (int i = -48; i <= 48; i++) {
        if (i < -R || i > R) continue;
        float w = exp(-float(i * i) / (2.0 * s * s));
        sum += texture(u_tex, clamp(uv + u_dir * float(i), lo, hi)) * w;
        wsum += w;
    }
    fragColor = sum / wsum;
}`,ma=`#version 300 es
precision highp float;
uniform sampler2D u_atlas;
uniform sampler2D u_low;
uniform float u_detail;
out vec4 fragColor;
void main() {
    vec2 uv = gl_FragCoord.xy / 512.0;
    vec4 a  = texture(u_atlas, uv);
    vec4 lo = texture(u_low, uv);
    fragColor = clamp(lo + (a - lo) * u_detail, 0.0, 1.0);
}`,da=`#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform float u_sigma;
uniform int u_grid;
vec4 tileBounds(vec2 uv) {
    float g = float(u_grid);
    vec2 t = floor(clamp(uv, vec2(0.0), vec2(0.99999)) * g);
    return vec4(t / g, (t + vec2(1.0)) / g);
}
out vec4 fragColor;
void main() {
    vec2 uv = gl_FragCoord.xy / 512.0;
    vec2 texel = vec2(1.0 / 512.0);
    vec4 tb = tileBounds(uv);
    vec2 blo = tb.xy + texel * 0.5, bhi = tb.zw - texel * 0.5;
    float ss = max(u_sigma, 0.001);
    int R = int(clamp(ceil(ss), 1.0, 12.0));
    float sr = 0.15;
    vec3 c = texture(u_tex, uv).rgb;
    vec3 sum = vec3(0.0);
    float wsum = 0.0;
    for (int y = -12; y <= 12; y++) {
        if (y < -R || y > R) continue;
        for (int x = -12; x <= 12; x++) {
            if (x < -R || x > R) continue;
            vec3 sc = texture(u_tex, clamp(uv + texel * vec2(float(x), float(y)), blo, bhi)).rgb;
            float ws = exp(-float(x * x + y * y) / (2.0 * ss * ss));
            vec3 d = sc - c;
            float wr = exp(-dot(d, d) / (2.0 * sr * sr));
            sum += sc * ws * wr;
            wsum += ws * wr;
        }
    }
    fragColor = vec4(sum / wsum, 1.0);
}`,Zs=`#version 300 es
precision highp float;
uniform sampler2D u_image;
out vec4 fragColor;
void main() {
    int H = textureSize(u_image, 0).y;
    ivec2 px = ivec2(int(gl_FragCoord.x), H - 1 - int(gl_FragCoord.y));
    fragColor = vec4(texelFetch(u_image, px, 0).rgb, 1.0);
}`,en=`#version 300 es
precision highp float;
layout(location = 0) in vec2 a_uv;
layout(location = 1) in float a_idx;
${ur}
out vec2 v_uv;        // TILED atlas uv \u2014 the atlas is per-face
out vec2 v_uv_mask;   // UNTILED canonical uv \u2014 the weight mask is one shared asset
out vec2 v_src;
void main() {
    vec3 l = lmFrame(int(a_idx), gl_InstanceID);
    if (l.z < u_thresh) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    v_uv = tileUv(a_uv, gl_InstanceID);
    v_uv_mask = a_uv;
    v_src = l.xy;
    gl_Position = vec4(l.x * 2.0 - 1.0, 1.0 - 2.0 * l.y, 0.0, 1.0);
}`,ha=`#version 300 es
precision highp float;
precision highp int;
in vec2 v_uv;
in vec2 v_uv_mask;
in vec2 v_src;
uniform sampler2D u_smoothed;
uniform sampler2D u_weight;
uniform float u_strength;
${ca}
out vec4 fragColor;
void main() {
    vec3 orig = frameBilinear(v_src);
    vec3 sm   = texture(u_smoothed, v_uv).rgb;
    // v_uv_mask, not v_uv: the atlas is tiled per face, the weight mask is one
    // shared canonical asset. See face_touchup.wgsl fs_comp.
    float w   = texture(u_weight, v_uv_mask).r * u_strength;
    fragColor = vec4(mix(orig, sm, w), 1.0);
}`;function R(u,t,a,e){let i=(s,n,p)=>{let c=u.createShader(s);if(u.shaderSource(c,n),u.compileShader(c),!u.getShaderParameter(c,u.COMPILE_STATUS))throw new Error(`${e} ${p} compile error: ${u.getShaderInfoLog(c)}`);return c},r=u.createProgram();if(u.attachShader(r,i(u.VERTEX_SHADER,t,"vert")),u.attachShader(r,i(u.FRAGMENT_SHADER,a,"frag")),u.linkProgram(r),!u.getProgramParameter(r,u.LINK_STATUS))throw new Error(`${e} link error: ${u.getProgramInfoLog(r)}`);return r}var ht=class{constructor(t,a,e,i,r,s){o(this,"backend",t);o(this,"progs");o(this,"meshVao");o(this,"fbo");o(this,"atlas");o(this,"ping");o(this,"low");o(this,"smoothed");o(this,"weight");o(this,"frame");o(this,"lm");o(this,"box");o(this,"count");o(this,"params");o(this,"slots");o(this,"grid");o(this,"activeSlots");let n=t.gl;if(this.frame=a,this.lm=e,this.box=i,this.count=r.count,this.params=s,this.slots=s.slots??1,this.slots!==1&&this.slots!==4)throw new Error(`FaceTouchup: slots must be 1 or 4, got ${this.slots}`);if(this.grid=this.slots===4?2:1,this.activeSlots=this.slots,i.w*i.h<this.slots)throw new Error(`FaceTouchup: slots ${this.slots} exceeds the ${i.h}\xD7${i.w} box tensor`);if(e.c<this.slots*956)throw new Error(`FaceTouchup: landmarks tensor holds ${e.c/956} faces < slots ${this.slots}`);this.progs={unwrap:R(n,pa,la,"touchup unwrap"),blur:R(n,$,fa,"touchup blur"),combine:R(n,$,ma,"touchup combine"),bilateral:R(n,$,da,"touchup bilateral"),blit:R(n,$,Zs,"touchup blit"),comp:R(n,en,ha,"touchup comp")},this.meshVao=n.createVertexArray(),n.bindVertexArray(this.meshVao);let p=n.createBuffer();n.bindBuffer(n.ARRAY_BUFFER,p),n.bufferData(n.ARRAY_BUFFER,r.uv,n.STATIC_DRAW),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0);let c=n.createBuffer();n.bindBuffer(n.ARRAY_BUFFER,c),n.bufferData(n.ARRAY_BUFFER,r.idx,n.STATIC_DRAW),n.enableVertexAttribArray(1),n.vertexAttribPointer(1,1,n.FLOAT,!1,0,0),n.bindVertexArray(null);let l=f=>{let g=n.createTexture();return n.bindTexture(n.TEXTURE_2D,g),f?n.texImage2D(n.TEXTURE_2D,0,n.RGBA8,n.RGBA,n.UNSIGNED_BYTE,f):n.texImage2D(n.TEXTURE_2D,0,n.RGBA8,512,512,0,n.RGBA,n.UNSIGNED_BYTE,null),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),g};this.atlas=l(null),this.ping=l(null),this.low=l(null),this.smoothed=l(null),this.weight=l(r.weightMask),this.fbo=n.createFramebuffer()}bindTex(t,a,e,i){let r=this.backend.gl;r.activeTexture(r.TEXTURE0+a),r.bindTexture(r.TEXTURE_2D,i),r.uniform1i(r.getUniformLocation(t,e),a)}lmUniforms(t){let a=this.backend.gl;this.bindTex(t,4,"u_lm",this.lm.texture),this.bindTex(t,5,"u_box",this.box.texture),a.uniform1f(a.getUniformLocation(t,"u_thresh"),this.params.thresh),a.uniform1f(a.getUniformLocation(t,"u_canvas_w"),this.frame.w),a.uniform1f(a.getUniformLocation(t,"u_canvas_h"),this.frame.h),a.uniform1i(a.getUniformLocation(t,"u_grid"),this.grid)}frameUniforms(t){let a=this.backend.gl;this.bindTex(t,0,"u_frame",this.frame.texture),a.uniform1f(a.getUniformLocation(t,"u_frame_w"),this.frame.w),a.uniform1f(a.getUniformLocation(t,"u_frame_h"),this.frame.h)}atlasPass(t,a){let e=this.backend.gl;e.bindFramebuffer(e.FRAMEBUFFER,this.fbo),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t,0),e.viewport(0,0,512,512),a()}run(){let t=this.backend.gl;if(this.atlasPass(this.atlas,()=>{t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT),t.useProgram(this.progs.unwrap),this.frameUniforms(this.progs.unwrap),this.lmUniforms(this.progs.unwrap),t.bindVertexArray(this.meshVao),t.drawArraysInstanced(t.TRIANGLES,0,this.count,this.activeSlots),t.bindVertexArray(null)}),(this.params.style??"freq-sep")==="bilateral")this.atlasPass(this.smoothed,()=>{t.useProgram(this.progs.bilateral),this.bindTex(this.progs.bilateral,0,"u_tex",this.atlas),t.uniform1f(t.getUniformLocation(this.progs.bilateral,"u_sigma"),this.params.amount),t.uniform1i(t.getUniformLocation(this.progs.bilateral,"u_grid"),this.grid),t.drawArrays(t.TRIANGLES,0,6)});else{let a=(e,i,r,s)=>this.atlasPass(i,()=>{t.useProgram(this.progs.blur),this.bindTex(this.progs.blur,0,"u_tex",e),t.uniform2f(t.getUniformLocation(this.progs.blur,"u_dir"),r,s),t.uniform1f(t.getUniformLocation(this.progs.blur,"u_sigma"),this.params.amount),t.uniform1i(t.getUniformLocation(this.progs.blur,"u_grid"),this.grid),t.drawArrays(t.TRIANGLES,0,6)});a(this.atlas,this.ping,1/512,0),a(this.ping,this.low,0,1/512),this.atlasPass(this.smoothed,()=>{t.useProgram(this.progs.combine),this.bindTex(this.progs.combine,0,"u_atlas",this.atlas),this.bindTex(this.progs.combine,1,"u_low",this.low),t.uniform1f(t.getUniformLocation(this.progs.combine,"u_detail"),this.params.detail),t.drawArrays(t.TRIANGLES,0,6)})}this.backend.bindDisplayFramebuffer(),t.viewport(0,0,this.frame.w,this.frame.h),t.useProgram(this.progs.blit),this.bindTex(this.progs.blit,0,"u_image",this.frame.texture),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6),t.useProgram(this.progs.comp),this.frameUniforms(this.progs.comp),this.lmUniforms(this.progs.comp),this.bindTex(this.progs.comp,1,"u_smoothed",this.smoothed),this.bindTex(this.progs.comp,2,"u_weight",this.weight),t.uniform1f(t.getUniformLocation(this.progs.comp,"u_strength"),this.params.strength),t.bindVertexArray(this.meshVao),t.drawArraysInstanced(t.TRIANGLES,0,this.count,this.activeSlots),t.bindVertexArray(null)}},tn=`#version 300 es
precision highp float;
uniform sampler2D u_image;
out vec4 fragColor;
void main() {
    ivec2 px = ivec2(gl_FragCoord.xy);
    fragColor = vec4(texelFetch(u_image, px, 0).rgb, 1.0);
}`,rn=`#version 300 es
precision highp float;
layout(location = 0) in vec2 a_uv;
layout(location = 1) in float a_idx;
${ur}
out vec2 v_uv;        // TILED atlas uv \u2014 the atlas is per-face
out vec2 v_uv_mask;   // UNTILED canonical uv \u2014 the weight mask is one shared asset
out vec2 v_src;
void main() {
    vec3 l = lmFrame(int(a_idx), gl_InstanceID);
    if (l.z < u_thresh) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    v_uv = tileUv(a_uv, gl_InstanceID);
    v_uv_mask = a_uv;
    v_src = l.xy;
    gl_Position = vec4(l.x * 2.0 - 1.0, l.y * 2.0 - 1.0, 0.0, 1.0);
}`,gt=class{constructor(t,a,e,i,r,s){o(this,"backend",t);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"progs");o(this,"meshVao");o(this,"fbo");o(this,"atlas");o(this,"ping");o(this,"low");o(this,"smoothed");o(this,"weightTex");o(this,"frame");o(this,"lm");o(this,"box");o(this,"count");o(this,"params");o(this,"slots");o(this,"grid");o(this,"activeSlots");let n=t.gl;if(this.inputs=[a,e,i],this.frame=a,this.lm=e,this.box=i,this.count=r.count,this.params=s,this.slots=s.slots??1,this.slots!==1&&this.slots!==4)throw new Error(`FaceTouchup: slots must be 1 or 4, got ${this.slots}`);if(this.grid=this.slots===4?2:1,this.activeSlots=this.slots,i.w*i.h<this.slots)throw new Error(`FaceTouchup: slots ${this.slots} exceeds the ${i.h}\xD7${i.w} box tensor`);if(e.c<this.slots*956)throw new Error(`FaceTouchup: landmarks tensor holds ${e.c/956} faces < slots ${this.slots}`);this.output=t.tensor(a.h,a.w,4),this.progs={unwrap:R(n,pa,la,"touchup-stage unwrap"),blur:R(n,$,fa,"touchup-stage blur"),combine:R(n,$,ma,"touchup-stage combine"),bilateral:R(n,$,da,"touchup-stage bilateral"),blitT:R(n,$,tn,"touchup-stage blitT"),compT:R(n,rn,ha,"touchup-stage compT")},this.meshVao=n.createVertexArray(),n.bindVertexArray(this.meshVao);let p=n.createBuffer();n.bindBuffer(n.ARRAY_BUFFER,p),n.bufferData(n.ARRAY_BUFFER,r.uv,n.STATIC_DRAW),n.enableVertexAttribArray(0),n.vertexAttribPointer(0,2,n.FLOAT,!1,0,0);let c=n.createBuffer();n.bindBuffer(n.ARRAY_BUFFER,c),n.bufferData(n.ARRAY_BUFFER,r.idx,n.STATIC_DRAW),n.enableVertexAttribArray(1),n.vertexAttribPointer(1,1,n.FLOAT,!1,0,0),n.bindVertexArray(null);let l=f=>{let g=n.createTexture();return n.bindTexture(n.TEXTURE_2D,g),f?n.texImage2D(n.TEXTURE_2D,0,n.RGBA8,n.RGBA,n.UNSIGNED_BYTE,f):n.texImage2D(n.TEXTURE_2D,0,n.RGBA8,512,512,0,n.RGBA,n.UNSIGNED_BYTE,null),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),g};this.atlas=l(null),this.ping=l(null),this.low=l(null),this.smoothed=l(null),this.weightTex=l(r.weightMask),this.fbo=n.createFramebuffer()}bindTex(t,a,e,i){let r=this.backend.gl;r.activeTexture(r.TEXTURE0+a),r.bindTexture(r.TEXTURE_2D,i),r.uniform1i(r.getUniformLocation(t,e),a)}lmUniforms(t){let a=this.backend.gl;this.bindTex(t,4,"u_lm",this.lm.texture),this.bindTex(t,5,"u_box",this.box.texture),a.uniform1f(a.getUniformLocation(t,"u_thresh"),this.params.thresh),a.uniform1f(a.getUniformLocation(t,"u_canvas_w"),this.frame.w),a.uniform1f(a.getUniformLocation(t,"u_canvas_h"),this.frame.h),a.uniform1i(a.getUniformLocation(t,"u_grid"),this.grid)}frameUniforms(t){let a=this.backend.gl;this.bindTex(t,0,"u_frame",this.frame.texture),a.uniform1f(a.getUniformLocation(t,"u_frame_w"),this.frame.w),a.uniform1f(a.getUniformLocation(t,"u_frame_h"),this.frame.h)}pass(t,a,e,i){let r=this.backend.gl;r.bindFramebuffer(r.FRAMEBUFFER,this.fbo),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,t,0),r.viewport(0,0,a,e),i()}setActiveSlots(t){this.activeSlots=Math.max(0,Math.min(t,this.slots))}run(){let t=this.backend.gl;if(this.pass(this.atlas,512,512,()=>{t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT),t.useProgram(this.progs.unwrap),this.frameUniforms(this.progs.unwrap),this.lmUniforms(this.progs.unwrap),t.bindVertexArray(this.meshVao),t.drawArraysInstanced(t.TRIANGLES,0,this.count,this.activeSlots),t.bindVertexArray(null)}),(this.params.style??"freq-sep")==="bilateral")this.pass(this.smoothed,512,512,()=>{t.useProgram(this.progs.bilateral),this.bindTex(this.progs.bilateral,0,"u_tex",this.atlas),t.uniform1f(t.getUniformLocation(this.progs.bilateral,"u_sigma"),this.params.amount),t.uniform1i(t.getUniformLocation(this.progs.bilateral,"u_grid"),this.grid),t.drawArrays(t.TRIANGLES,0,6)});else{let a=(e,i,r,s)=>this.pass(i,512,512,()=>{t.useProgram(this.progs.blur),this.bindTex(this.progs.blur,0,"u_tex",e),t.uniform2f(t.getUniformLocation(this.progs.blur,"u_dir"),r,s),t.uniform1f(t.getUniformLocation(this.progs.blur,"u_sigma"),this.params.amount),t.uniform1i(t.getUniformLocation(this.progs.blur,"u_grid"),this.grid),t.drawArrays(t.TRIANGLES,0,6)});a(this.atlas,this.ping,1/512,0),a(this.ping,this.low,0,1/512),this.pass(this.smoothed,512,512,()=>{t.useProgram(this.progs.combine),this.bindTex(this.progs.combine,0,"u_atlas",this.atlas),this.bindTex(this.progs.combine,1,"u_low",this.low),t.uniform1f(t.getUniformLocation(this.progs.combine,"u_detail"),this.params.detail),t.drawArrays(t.TRIANGLES,0,6)})}this.pass(this.output.texture,this.frame.w,this.frame.h,()=>{t.useProgram(this.progs.blitT),this.bindTex(this.progs.blitT,0,"u_image",this.frame.texture),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6),t.useProgram(this.progs.compT),this.frameUniforms(this.progs.compT),this.lmUniforms(this.progs.compT),this.bindTex(this.progs.compT,1,"u_smoothed",this.smoothed),this.bindTex(this.progs.compT,2,"u_weight",this.weightTex),t.uniform1f(t.getUniformLocation(this.progs.compT,"u_strength"),this.params.strength),t.bindVertexArray(this.meshVao),t.drawArraysInstanced(t.TRIANGLES,0,this.count,this.activeSlots),t.bindVertexArray(null)})}};var ga=`#version 300 es
// Flow-gated temporal stabilizer. Per pixel:
//   env = max(|flow.xy|, release\xB7envPrev.y)   peak-hold
//   g   = max(clamp((env - tLo)/(tHi - tLo), 0, 1), leak)
//   out = vec4((g\xB7pred + (1-g)\xB7ref).x, env, 0, 0)

precision highp float;
precision highp int;

uniform sampler2D u_flow;
uniform sampler2D u_pred;
uniform sampler2D u_ref;
uniform sampler2D u_env_prev;
uniform int   u_w;
uniform int   u_h;
uniform float u_t_lo;
uniform float u_t_hi;
uniform float u_leak;
uniform float u_release;
uniform float u_t_div;
uniform float u_div_scale;
uniform int   u_step_x;
uniform int   u_step_y;

out vec4 fragColor;

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    float mag     = length(texelFetch(u_flow, ivec2(x, y), 0).xy);
    float envPrev = texelFetch(u_env_prev, ivec2(x, y), 0).y;
    float env     = max(mag, u_release * envPrev);

    // Flow divergence over a \xB1step finite-difference (clamped to the edges).
    int xr = min(x + u_step_x, u_w - 1);
    int xl = max(x - u_step_x, 0);
    int yd = min(y + u_step_y, u_h - 1);
    int yu = max(y - u_step_y, 0);
    float dfx = texelFetch(u_flow, ivec2(xr, y), 0).x - texelFetch(u_flow, ivec2(xl, y), 0).x;
    float dfy = texelFetch(u_flow, ivec2(x, yd), 0).y - texelFetch(u_flow, ivec2(x, yu), 0).y;
    float divg = abs(dfx + dfy);

    float gMag = clamp((env - u_t_lo) / max(u_t_hi - u_t_lo, 1e-3), 0.0, 1.0);
    float gDiv = clamp((divg - u_t_div) / max(u_div_scale, 1e-3), 0.0, 1.0);
    float g = max(max(gMag, gDiv), u_leak);

    float pred = texelFetch(u_pred, ivec2(x, y), 0).x;
    float refv = texelFetch(u_ref,  ivec2(x, y), 0).x;
    float stab = g * pred + (1.0 - g) * refv;

    fragColor = vec4(stab, env, 0.0, 0.0);
}
`;var _t=class extends d{constructor(a,e,i,r,s,n){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",ga);let p=e.w,c=e.h,l=this.makeTexture(null,p,c);this.output={h:c,w:p,c:4,texture:l,texW:p,texH:c},this.inputs=[e,i,r,s],this.samplers=[{name:"u_flow",texture:e.texture},{name:"u_pred",texture:i.texture},{name:"u_ref",texture:r.texture},{name:"u_env_prev",texture:s.texture}],this.uniformInts={u_w:p,u_h:c,u_step_x:n.stepX,u_step_y:n.stepY},this.uniformFloats={u_t_lo:n.tLo,u_t_hi:n.tHi,u_leak:n.leak,u_release:n.release,u_t_div:n.tDiv,u_div_scale:n.divScale},this.defaultSetup(),this.dispatch=[p,c]}};var _a=`#version 300 es
// Bilinear upsample (arbitrary scale) \u2014 align_corners=False.
//
// Hardware texture filtering can't be used: adjacent texels in x belong to
// different channel groups, not spatial neighbours. Manual 4-tap blend.
//
// Input:  (in_W  * c_groups, in_H)
// Output: (out_W * c_groups, out_H)

precision highp float;
precision highp int;

uniform sampler2D u_input;
uniform int u_in_w;
uniform int u_in_h;
uniform int u_out_w;
uniform int u_out_h;
uniform int u_c_groups;

out vec4 fragColor;

void main() {
    ivec2 fc    = ivec2(gl_FragCoord.xy);
    int x_out   = fc.x / u_c_groups;
    int y_out   = fc.y;
    int c_group = fc.x - x_out * u_c_groups;

    float scale_x = float(u_in_w) / float(u_out_w);
    float scale_y = float(u_in_h) / float(u_out_h);
    float src_x = (float(x_out) + 0.5) * scale_x - 0.5;
    float src_y = (float(y_out) + 0.5) * scale_y - 0.5;

    int x0 = int(floor(src_x));
    int y0 = int(floor(src_y));
    int x1 = x0 + 1;
    int y1 = y0 + 1;
    float fx = src_x - float(x0);
    float fy = src_y - float(y0);

    x0 = clamp(x0, 0, u_in_w - 1);
    y0 = clamp(y0, 0, u_in_h - 1);
    x1 = clamp(x1, 0, u_in_w - 1);
    y1 = clamp(y1, 0, u_in_h - 1);

    vec4 v00 = texelFetch(u_input, ivec2(x0 * u_c_groups + c_group, y0), 0);
    vec4 v10 = texelFetch(u_input, ivec2(x1 * u_c_groups + c_group, y0), 0);
    vec4 v01 = texelFetch(u_input, ivec2(x0 * u_c_groups + c_group, y1), 0);
    vec4 v11 = texelFetch(u_input, ivec2(x1 * u_c_groups + c_group, y1), 0);

    fragColor = mix(mix(v00, v10, fx), mix(v01, v11, fx), fy);
}
`;var bt=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",_a);let r=e.c/4,s=i.outW*r,n=this.makeTexture(null,s,i.outH);this.output={h:i.outH,w:i.outW,c:e.c,texture:n,texW:s,texH:i.outH},this.inputs=[e],this.samplers=[{name:"u_input",texture:e.texture}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_out_w:i.outW,u_out_h:i.outH,u_c_groups:r},this.defaultSetup(),this.dispatch=[s,i.outH]}};var ba=`#version 300 es
// Top-left crop: the output viewport is smaller than the input texture, so reading
// the same fragment coord yields the top-left subregion (channel groups packed in
// the x axis line up because group count is unchanged).

precision highp float;
precision highp int;

uniform sampler2D u_input;
out vec4 fragColor;

void main() {
    fragColor = texelFetch(u_input, ivec2(int(gl_FragCoord.x), int(gl_FragCoord.y)), 0);
}
`;var vt=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",ba);let r=e.c/4,s=i.outW*r,n=this.makeTexture(null,s,i.outH);this.output={h:i.outH,w:i.outW,c:e.c,texture:n,texW:s,texH:i.outH},this.inputs=[e],this.samplers=[{name:"u_input",texture:e.texture}],this.defaultSetup(),this.dispatch=[s,i.outH]}};var va=`#version 300 es
// Bicubic upsample (arbitrary scale) \u2014 Keys cubic, a=-0.75 (PyTorch default
// for mode='bicubic', align_corners=False).
//
// Direct 2D, 4\xD74 = 16 taps per output pixel. Hardware texture filtering
// can't be used (NHWC vec4 layout means adjacent texels in x belong to
// different channel groups, not spatial neighbours).

precision highp float;
precision highp int;

uniform sampler2D u_input;
uniform int u_in_w;
uniform int u_in_h;
uniform int u_out_w;
uniform int u_out_h;
uniform int u_c_groups;

const float A = -0.75;

float wcubic(float d) {
    float ad = abs(d);
    if (ad <= 1.0) return ((A + 2.0) * ad - (A + 3.0)) * ad * ad + 1.0;
    if (ad <  2.0) return ((A * ad - 5.0 * A) * ad + 8.0 * A) * ad - 4.0 * A;
    return 0.0;
}

out vec4 fragColor;

void main() {
    ivec2 fc    = ivec2(gl_FragCoord.xy);
    int x_out   = fc.x / u_c_groups;
    int y_out   = fc.y;
    int c_group = fc.x - x_out * u_c_groups;

    float src_x = (float(x_out) + 0.5) * float(u_in_w) / float(u_out_w) - 0.5;
    float src_y = (float(y_out) + 0.5) * float(u_in_h) / float(u_out_h) - 0.5;

    int   x0 = int(floor(src_x));
    int   y0 = int(floor(src_y));
    float fx = src_x - float(x0);
    float fy = src_y - float(y0);

    // Weights for offsets {-1, 0, 1, 2} from x0/y0.
    float wx[4];
    float wy[4];
    wx[0] = wcubic(1.0 + fx); wx[1] = wcubic(fx);       wx[2] = wcubic(1.0 - fx); wx[3] = wcubic(2.0 - fx);
    wy[0] = wcubic(1.0 + fy); wy[1] = wcubic(fy);       wy[2] = wcubic(1.0 - fy); wy[3] = wcubic(2.0 - fy);

    vec4 acc = vec4(0.0);
    for (int j = 0; j < 4; j++) {
        int sy = clamp(y0 + j - 1, 0, u_in_h - 1);
        for (int i = 0; i < 4; i++) {
            int sx = clamp(x0 + i - 1, 0, u_in_w - 1);
            vec4 v = texelFetch(u_input, ivec2(sx * u_c_groups + c_group, sy), 0);
            acc += (wx[i] * wy[j]) * v;
        }
    }
    fragColor = acc;
}
`;var xt=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",va);let r=e.c/4,s=i.outW*r,n=this.makeTexture(null,s,i.outH);this.output={h:i.outH,w:i.outW,c:e.c,texture:n,texW:s,texH:i.outH},this.inputs=[e],this.samplers=[{name:"u_input",texture:e.texture}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_out_w:i.outW,u_out_h:i.outH,u_c_groups:r},this.defaultSetup(),this.dispatch=[s,i.outH]}};var xa=`#version 300 es
// Channel concat \u2014 concatenates two NHWC textures along the channel dimension.
// Both inputs must share the same spatial dimensions (W, H). Channel counts are
// multiples of 4 so each "group" is one vec4 texel.
//
// Input  A: (W * a_c_groups, H)
// Input  B: (W * b_c_groups, H)
// Output:   (W * (a_c_groups + b_c_groups), H)

precision highp float;
precision highp int;

uniform sampler2D u_input_a;
uniform sampler2D u_input_b;
uniform int u_a_c_groups;
uniform int u_b_c_groups;

out vec4 fragColor;

void main() {
    ivec2 fc       = ivec2(gl_FragCoord.xy);
    int out_groups = u_a_c_groups + u_b_c_groups;
    int x_spatial  = fc.x / out_groups;
    int c_out      = fc.x - x_spatial * out_groups;
    int y          = fc.y;

    if (c_out < u_a_c_groups) {
        fragColor = texelFetch(u_input_a, ivec2(x_spatial * u_a_c_groups + c_out, y), 0);
    } else {
        int c_b = c_out - u_a_c_groups;
        fragColor = texelFetch(u_input_b, ivec2(x_spatial * u_b_c_groups + c_b, y), 0);
    }
}
`;var yt=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",xa);let r=e.c/4,s=i.c/4,n=r+s,p=e.c+i.c,c=e.w*n,l=this.makeTexture(null,c,e.h);this.output={h:e.h,w:e.w,c:p,texture:l,texW:c,texH:e.h},this.inputs=[e,i],this.samplers=[{name:"u_input_a",texture:e.texture},{name:"u_input_b",texture:i.texture}],this.uniformInts={u_a_c_groups:r,u_b_c_groups:s},this.defaultSetup(),this.dispatch=[c,e.h]}};var ya=`#version 300 es
// Bilinear upsample + sigmoid fused \u2014 sigmoid applied at write time, no intermediate buffer.
// See bilinear_upsample.glsl for the manual 4-tap blend rationale.
//
// Input:  (in_W  * c_groups, in_H)
// Output: (out_W * c_groups, out_H)

precision highp float;
precision highp int;

uniform sampler2D u_input;
uniform int u_in_w;
uniform int u_in_h;
uniform int u_out_w;
uniform int u_out_h;
uniform int u_c_groups;

out vec4 fragColor;

void main() {
    ivec2 fc    = ivec2(gl_FragCoord.xy);
    int x_out   = fc.x / u_c_groups;
    int y_out   = fc.y;
    int c_group = fc.x - x_out * u_c_groups;

    float scale_x = float(u_in_w) / float(u_out_w);
    float scale_y = float(u_in_h) / float(u_out_h);
    float src_x = (float(x_out) + 0.5) * scale_x - 0.5;
    float src_y = (float(y_out) + 0.5) * scale_y - 0.5;

    int x0 = int(floor(src_x));
    int y0 = int(floor(src_y));
    int x1 = x0 + 1;
    int y1 = y0 + 1;
    float fx = src_x - float(x0);
    float fy = src_y - float(y0);

    x0 = clamp(x0, 0, u_in_w - 1);
    y0 = clamp(y0, 0, u_in_h - 1);
    x1 = clamp(x1, 0, u_in_w - 1);
    y1 = clamp(y1, 0, u_in_h - 1);

    vec4 v00 = texelFetch(u_input, ivec2(x0 * u_c_groups + c_group, y0), 0);
    vec4 v10 = texelFetch(u_input, ivec2(x1 * u_c_groups + c_group, y0), 0);
    vec4 v01 = texelFetch(u_input, ivec2(x0 * u_c_groups + c_group, y1), 0);
    vec4 v11 = texelFetch(u_input, ivec2(x1 * u_c_groups + c_group, y1), 0);

    vec4 result = mix(mix(v00, v10, fx), mix(v01, v11, fx), fy);
    fragColor = 1.0 / (1.0 + exp(-result));
}
`;var wt=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",ya);let r=e.c/4,s=i.outW*r,n=this.makeTexture(null,s,i.outH);this.output={h:i.outH,w:i.outW,c:e.c,texture:n,texW:s,texH:i.outH},this.inputs=[e],this.samplers=[{name:"u_input",texture:e.texture}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_out_w:i.outW,u_out_h:i.outH,u_c_groups:r},this.defaultSetup(),this.dispatch=[s,i.outH]}};var wa=`#version 300 es
// Bilinear upsample (input_a) + channel concat (with input_b) fused.
// input_a is the decoder tensor at small spatial res (in_h \xD7 in_w), bilinearly resized to (out_h \xD7 out_w).
// input_b is the encoder skip feature already at output resolution.
// Output channels [0..a_groups-1] come from upsampled input_a.
// Output channels [a_groups..out_groups-1] come from input_b (passthrough).

precision highp float;
precision highp int;

uniform sampler2D u_input_a;
uniform sampler2D u_input_b;
uniform int u_in_w;
uniform int u_in_h;
uniform int u_out_w;
uniform int u_out_h;
uniform int u_a_c_groups;
uniform int u_b_c_groups;

out vec4 fragColor;

void main() {
    ivec2 fc       = ivec2(gl_FragCoord.xy);
    int out_groups = u_a_c_groups + u_b_c_groups;
    int x_out      = fc.x / out_groups;
    int c_out      = fc.x - x_out * out_groups;
    int y_out      = fc.y;

    if (c_out < u_a_c_groups) {
        // Bilinear sample from input_a at (x_out, y_out) for channel group c_out.
        float scale_x = float(u_in_w) / float(u_out_w);
        float scale_y = float(u_in_h) / float(u_out_h);
        float src_x = (float(x_out) + 0.5) * scale_x - 0.5;
        float src_y = (float(y_out) + 0.5) * scale_y - 0.5;

        int x0 = int(floor(src_x));
        int y0 = int(floor(src_y));
        int x1 = x0 + 1;
        int y1 = y0 + 1;
        float fx = src_x - float(x0);
        float fy = src_y - float(y0);

        x0 = clamp(x0, 0, u_in_w - 1);
        y0 = clamp(y0, 0, u_in_h - 1);
        x1 = clamp(x1, 0, u_in_w - 1);
        y1 = clamp(y1, 0, u_in_h - 1);

        vec4 v00 = texelFetch(u_input_a, ivec2(x0 * u_a_c_groups + c_out, y0), 0);
        vec4 v10 = texelFetch(u_input_a, ivec2(x1 * u_a_c_groups + c_out, y0), 0);
        vec4 v01 = texelFetch(u_input_a, ivec2(x0 * u_a_c_groups + c_out, y1), 0);
        vec4 v11 = texelFetch(u_input_a, ivec2(x1 * u_a_c_groups + c_out, y1), 0);

        fragColor = mix(mix(v00, v10, fx), mix(v01, v11, fx), fy);
    } else {
        int c_b = c_out - u_a_c_groups;
        fragColor = texelFetch(u_input_b, ivec2(x_out * u_b_c_groups + c_b, y_out), 0);
    }
}
`;var Tt=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",wa);let s=e.c/4,n=i.c/4,p=s+n,c=e.c+i.c,l=r.outW*p,f=this.makeTexture(null,l,r.outH);this.output={h:r.outH,w:r.outW,c,texture:f,texW:l,texH:r.outH},this.inputs=[e,i],this.samplers=[{name:"u_input_a",texture:e.texture},{name:"u_input_b",texture:i.texture}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_out_w:r.outW,u_out_h:r.outH,u_a_c_groups:s,u_b_c_groups:n},this.defaultSetup(),this.dispatch=[l,r.outH]}};var Ta=`#version 300 es
// Bilinear upsample + 1\xD71 pointwise conv fused.
// For each output pixel + out group, bilinearly samples each in_group from input,
// applies the 1\xD71 conv weight, and writes the activated result.
//
// Input:   (in_W  * in_groups,  in_H)
// Output:  (out_W * out_groups, out_H)
// Weights: (in_groups * 4, out_groups)  (K=1, so kernel-row dimension collapses)
//          mat4[col][row] = weight(in_channel=col, out_channel=row)
// Bias:    (out_groups, 1)

precision highp float;
precision highp int;

uniform sampler2D u_input;
uniform sampler2D u_weights;
uniform sampler2D u_bias;

uniform int u_in_w;
uniform int u_in_h;
uniform int u_out_w;
uniform int u_out_h;
uniform int u_in_c_groups;
uniform int u_out_c_groups;
uniform int u_activation;   // 0 = none, 1 = relu6, 2 = relu

out vec4 fragColor;

void main() {
    int fx      = int(gl_FragCoord.x);
    int fy      = int(gl_FragCoord.y);
    int x_out   = fx / u_out_c_groups;
    int y_out   = fy;
    int o_group = fx - x_out * u_out_c_groups;

    float scale_x = float(u_in_w) / float(u_out_w);
    float scale_y = float(u_in_h) / float(u_out_h);
    float src_x = (float(x_out) + 0.5) * scale_x - 0.5;
    float src_y = (float(y_out) + 0.5) * scale_y - 0.5;

    int x0 = int(floor(src_x));
    int y0 = int(floor(src_y));
    int x1 = x0 + 1;
    int y1 = y0 + 1;
    float fx_w = src_x - float(x0);
    float fy_w = src_y - float(y0);

    x0 = clamp(x0, 0, u_in_w - 1);
    y0 = clamp(y0, 0, u_in_h - 1);
    x1 = clamp(x1, 0, u_in_w - 1);
    y1 = clamp(y1, 0, u_in_h - 1);

    vec4 result = texelFetch(u_bias, ivec2(o_group, 0), 0);

    for (int i = 0; i < u_in_c_groups; i++) {
        vec4 v00 = texelFetch(u_input, ivec2(x0 * u_in_c_groups + i, y0), 0);
        vec4 v10 = texelFetch(u_input, ivec2(x1 * u_in_c_groups + i, y0), 0);
        vec4 v01 = texelFetch(u_input, ivec2(x0 * u_in_c_groups + i, y1), 0);
        vec4 v11 = texelFetch(u_input, ivec2(x1 * u_in_c_groups + i, y1), 0);

        vec4 sampled = mix(mix(v00, v10, fx_w), mix(v01, v11, fx_w), fy_w);

        int base = i * 4;
        mat4 w = mat4(
            texelFetch(u_weights, ivec2(base,     o_group), 0),
            texelFetch(u_weights, ivec2(base + 1, o_group), 0),
            texelFetch(u_weights, ivec2(base + 2, o_group), 0),
            texelFetch(u_weights, ivec2(base + 3, o_group), 0)
        );
        result += w * sampled;
    }

    if      (u_activation == 1) result = clamp(result, 0.0, 6.0);
    else if (u_activation == 2) result = max(result, vec4(0.0));

    fragColor = result;
}
`;var kt=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Ta);let s=e.c/4,n=r.outChannels/4,p=m(i.weights),c=m(i.bias),l=this.makeTexture(p,s*4,n),f=this.makeTexture(c,n,1),g=r.outW*n,v=this.makeTexture(null,g,r.outH);this.output={h:r.outH,w:r.outW,c:r.outChannels,texture:v,texW:g,texH:r.outH},this.inputs=[e],this.weights=[],this.samplers=[{name:"u_input",texture:e.texture},{name:"u_weights",texture:l},{name:"u_bias",texture:f}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_out_w:r.outW,u_out_h:r.outH,u_in_c_groups:s,u_out_c_groups:n,u_activation:r.activation==="relu6"?1:0},this.defaultSetup(),this.dispatch=[g,r.outH]}};var ka=`#version 300 es
// Conv2d + skip add fused \u2014 identical to conv2d.glsl with a skip texture added at write time.
// See conv2d.glsl for tensor/weight layout details.

precision highp float;
precision highp int;

uniform sampler2D u_input;
uniform sampler2D u_skip;
uniform sampler2D u_weights;
uniform sampler2D u_bias;

uniform int u_in_w;
uniform int u_in_h;
uniform int u_in_c_groups;
uniform int u_out_c_groups;
uniform int u_kernel_h;
uniform int u_kernel_w;
uniform int u_stride;
uniform int u_pad_top;
uniform int u_pad_left;
uniform int u_activation;   // 0 = none, 1 = relu6, 2 = relu

out vec4 fragColor;

void main() {
    int fx      = int(gl_FragCoord.x);
    int fy      = int(gl_FragCoord.y);
    int x_out   = fx / u_out_c_groups;
    int y_out   = fy;
    int o_group = fx - x_out * u_out_c_groups;

    vec4 result = texelFetch(u_bias, ivec2(o_group, 0), 0);

    for (int ky = 0; ky < u_kernel_h; ky++) {
        for (int kx = 0; kx < u_kernel_w; kx++) {
            int in_y = y_out * u_stride + ky - u_pad_top;
            int in_x = x_out * u_stride + kx - u_pad_left;

            if (in_y < 0 || in_y >= u_in_h || in_x < 0 || in_x >= u_in_w) continue;

            int z     = ky * u_kernel_w + kx;
            int w_row = z * u_out_c_groups + o_group;

            for (int i = 0; i < u_in_c_groups; i++) {
                vec4 in_val = texelFetch(u_input, ivec2(in_x * u_in_c_groups + i, in_y), 0);

                int base = i * 4;
                mat4 w = mat4(
                    texelFetch(u_weights, ivec2(base,     w_row), 0),
                    texelFetch(u_weights, ivec2(base + 1, w_row), 0),
                    texelFetch(u_weights, ivec2(base + 2, w_row), 0),
                    texelFetch(u_weights, ivec2(base + 3, w_row), 0)
                );
                result += w * in_val;
            }
        }
    }

    if      (u_activation == 1) result = clamp(result, 0.0, 6.0);
    else if (u_activation == 2) result = max(result, vec4(0.0));

    fragColor = result + texelFetch(u_skip, ivec2(fx, fy), 0);
}
`;var Pt=class extends d{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",ka);let n=P(e.h,s.kernel,s.stride,s.padding),p=P(e.w,s.kernel,s.stride,s.padding),c=e.c/4,l=s.outChannels/4,f=C(s.padding,e.h,n,s.kernel,s.stride),g=C(s.padding,e.w,p,s.kernel,s.stride),v=m(r.weights),_=m(r.bias),x=this.makeTexture(v,c*4,s.kernel*s.kernel*l),b=this.makeTexture(_,l,1),y=p*l,U=this.makeTexture(null,y,n);this.output={h:n,w:p,c:s.outChannels,texture:U,texW:y,texH:n},this.inputs=[e,i],this.weights=[],this.samplers=[{name:"u_input",texture:e.texture},{name:"u_skip",texture:i.texture},{name:"u_weights",texture:x},{name:"u_bias",texture:b}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_in_c_groups:c,u_out_c_groups:l,u_kernel_h:s.kernel,u_kernel_w:s.kernel,u_stride:s.stride,u_pad_top:f,u_pad_left:g,u_activation:s.activation==="relu6"?1:0},this.defaultSetup(),this.dispatch=[y,n]}};var Pa=`#version 300 es
// proj_residual: bespoke 1\xD71 conv (no activation) + residual add, fused.
// Specializes conv2d_add to kernel=1 / stride=1 / pad=0 / no activation. Both
// inputs share the same spatial resolution. See conv2d.glsl for the weight
// texture layout (here K=1, so the weight texture is (inGroups*4, outGroups)).

precision highp float;
precision highp int;

uniform sampler2D u_input;
uniform sampler2D u_skip;
uniform sampler2D u_weights;
uniform sampler2D u_bias;

uniform int u_in_c_groups;
uniform int u_out_c_groups;

out vec4 fragColor;

void main() {
    int fx      = int(gl_FragCoord.x);
    int fy      = int(gl_FragCoord.y);
    int x_out   = fx / u_out_c_groups;
    int o_group = fx - x_out * u_out_c_groups;

    vec4 result = texelFetch(u_bias, ivec2(o_group, 0), 0);

    for (int i = 0; i < u_in_c_groups; i++) {
        vec4 in_val = texelFetch(u_input, ivec2(x_out * u_in_c_groups + i, fy), 0);

        int base = i * 4;
        mat4 w = mat4(
            texelFetch(u_weights, ivec2(base,     o_group), 0),
            texelFetch(u_weights, ivec2(base + 1, o_group), 0),
            texelFetch(u_weights, ivec2(base + 2, o_group), 0),
            texelFetch(u_weights, ivec2(base + 3, o_group), 0)
        );
        result += w * in_val;
    }

    fragColor = result + texelFetch(u_skip, ivec2(fx, fy), 0);
}
`;var Ct=class extends d{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Pa);let n=e.c/4,p=s.outChannels/4,c=m(r.weights),l=m(r.bias),f=this.makeTexture(c,n*4,p),g=this.makeTexture(l,p,1),v=e.w*p,_=this.makeTexture(null,v,e.h);this.output={h:e.h,w:e.w,c:s.outChannels,texture:_,texW:v,texH:e.h},this.inputs=[e,i],this.weights=[],this.samplers=[{name:"u_input",texture:e.texture},{name:"u_skip",texture:i.texture},{name:"u_weights",texture:f},{name:"u_bias",texture:g}],this.uniformInts={u_in_c_groups:n,u_out_c_groups:p},this.defaultSetup(),this.dispatch=[v,e.h]}};var Ca=`#version 300 es
// concat_conv2d: fuses [concat(a, b) \u2192 conv 3\xD73 (pad 1) \u2192 relu6] into one pass.
// Both inputs already at output resolution. Weight cols [0, a_groups) read a,
// [a_groups, I) read b. Weight texture layout matches conv2d.glsl
// ((in_groups*4, 9*out_groups), in_groups = a_groups + b_groups).

precision highp float;
precision highp int;

uniform sampler2D u_a;
uniform sampler2D u_b;
uniform sampler2D u_weights;
uniform sampler2D u_bias;

uniform int u_w;
uniform int u_h;
uniform int u_a_groups;
uniform int u_b_groups;
uniform int u_out_c_groups;

out vec4 fragColor;

void main() {
    int fx      = int(gl_FragCoord.x);
    int fy      = int(gl_FragCoord.y);
    int x_out   = fx / u_out_c_groups;
    int o_group = fx - x_out * u_out_c_groups;
    int A = u_a_groups;
    int B = u_b_groups;
    int I = A + B;

    vec4 result = texelFetch(u_bias, ivec2(o_group, 0), 0);

    for (int ky = 0; ky < 3; ky++) {
        for (int kx = 0; kx < 3; kx++) {
            int in_y = fy    + ky - 1;
            int in_x = x_out + kx - 1;
            if (in_x < 0 || in_y < 0 || in_x >= u_w || in_y >= u_h) continue;

            int z     = ky * 3 + kx;
            int w_row = z * u_out_c_groups + o_group;

            for (int i = 0; i < I; i++) {
                vec4 in_val = (i < A)
                    ? texelFetch(u_a, ivec2(in_x * A + i,       in_y), 0)
                    : texelFetch(u_b, ivec2(in_x * B + (i - A), in_y), 0);

                int base = i * 4;
                mat4 w = mat4(
                    texelFetch(u_weights, ivec2(base,     w_row), 0),
                    texelFetch(u_weights, ivec2(base + 1, w_row), 0),
                    texelFetch(u_weights, ivec2(base + 2, w_row), 0),
                    texelFetch(u_weights, ivec2(base + 3, w_row), 0)
                );
                result += w * in_val;
            }
        }
    }

    fragColor = clamp(result, 0.0, 6.0);
}
`;var Wt=class extends d{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Ca);let n=e.c/4,p=i.c/4,c=n+p,l=s.outChannels/4,f=m(r.weights),g=m(r.bias),v=this.makeTexture(f,c*4,9*l),_=this.makeTexture(g,l,1),x=e.w*l,b=this.makeTexture(null,x,e.h);this.output={h:e.h,w:e.w,c:s.outChannels,texture:b,texW:x,texH:e.h},this.inputs=[e,i],this.weights=[],this.samplers=[{name:"u_a",texture:e.texture},{name:"u_b",texture:i.texture},{name:"u_weights",texture:v},{name:"u_bias",texture:_}],this.uniformInts={u_w:e.w,u_h:e.h,u_a_groups:n,u_b_groups:p,u_out_c_groups:l},this.defaultSetup(),this.dispatch=[x,e.h]}};var Wa=`#version 300 es
// gates_fused: ConvGRU z + r gates, fused. Production config (c_up=2,
// recurrent=1). u_in (.x=a, .y=b), h_prev (.x). weights 9 vec4 =
// (z_w_b, z_w_h, r_w_b, r_w_h) in a (9,1) texture. bias .xy. output (z, r, 0, 0).

precision highp float;
precision highp int;

uniform sampler2D u_u_in;     // (W, H)
uniform sampler2D u_h_prev;   // (W, H)
uniform sampler2D u_weights;  // (9, 1)
uniform sampler2D u_bias;     // (1, 1)
uniform int u_w;
uniform int u_h;

out vec4 fragColor;

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    vec2 b = texelFetch(u_bias, ivec2(0, 0), 0).xy;
    float z_pre = b.x;
    float r_pre = b.y;

    for (int ky = 0; ky < 3; ky++) {
        for (int kx = 0; kx < 3; kx++) {
            int iy = y + ky - 1;
            int ix = x + kx - 1;
            if (iy < 0 || ix < 0 || iy >= u_h || ix >= u_w) continue;
            int kpos  = ky * 3 + kx;
            float b_n = texelFetch(u_u_in,   ivec2(ix, iy), 0).y;
            float h_n = texelFetch(u_h_prev, ivec2(ix, iy), 0).z;
            vec4 w    = texelFetch(u_weights, ivec2(kpos, 0), 0);
            z_pre += w.x * b_n + w.y * h_n;
            r_pre += w.z * b_n + w.w * h_n;
        }
    }

    float z = 1.0 / (1.0 + exp(-z_pre));
    float r = 1.0 / (1.0 + exp(-r_pre));
    fragColor = vec4(z, r, 0.0, 0.0);
}
`;var Gt=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Wa);let s=this.makeTexture(m(r.weights),9,1),n=this.makeTexture(w(r.bias),1,1),p=e.w,c=this.makeTexture(null,p,e.h);this.output={h:e.h,w:e.w,c:4,texture:c,texW:p,texH:e.h},this.inputs=[e,i],this.weights=[],this.samplers=[{name:"u_u_in",texture:e.texture},{name:"u_h_prev",texture:i.texture},{name:"u_weights",texture:s},{name:"u_bias",texture:n}],this.uniformInts={u_w:e.w,u_h:e.h},this.defaultSetup(),this.dispatch=[p,e.h]}};var Ga=`#version 300 es
// cand_update_fused: ConvGRU candidate + state update + output, fused.
// Production config (c_up=2, recurrent=1). u_in (.x=a, .y=b), h_prev (.x),
// gates_out (.x=z, .y=r). weights 9 vec4 (.xy = b_w, rh_w) in a (9,1) texture.
// bias .x, gamma .x. output (a, b_out, 0, 0).

precision highp float;
precision highp int;

uniform sampler2D u_u_in;       // (W, H)
uniform sampler2D u_h_prev;     // (W, H)
uniform sampler2D u_gates_out;  // (W, H)
uniform sampler2D u_weights;    // (9, 1)
uniform sampler2D u_bias;       // (1, 1)
uniform sampler2D u_gamma;      // (1, 1)
uniform int u_w;
uniform int u_h;

out vec4 fragColor;

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    float cand_pre = texelFetch(u_bias, ivec2(0, 0), 0).x;
    for (int ky = 0; ky < 3; ky++) {
        for (int kx = 0; kx < 3; kx++) {
            int iy = y + ky - 1;
            int ix = x + kx - 1;
            if (iy < 0 || ix < 0 || iy >= u_h || ix >= u_w) continue;
            int kpos  = ky * 3 + kx;
            float b_n = texelFetch(u_u_in,      ivec2(ix, iy), 0).y;
            float h_n = texelFetch(u_h_prev,    ivec2(ix, iy), 0).z;
            float r_n = texelFetch(u_gates_out, ivec2(ix, iy), 0).y;
            vec4 w    = texelFetch(u_weights,   ivec2(kpos, 0), 0);
            cand_pre += w.x * b_n + w.y * (r_n * h_n);
        }
    }

    float h_til      = tanh(cand_pre);
    vec4  u_cur      = texelFetch(u_u_in,      ivec2(x, y), 0);
    float z_cur      = texelFetch(u_gates_out, ivec2(x, y), 0).x;
    float h_prev_cur = texelFetch(u_h_prev,    ivec2(x, y), 0).z;
    float h_new      = (1.0 - z_cur) * h_prev_cur + z_cur * h_til;
    float gamma      = texelFetch(u_gamma,     ivec2(0, 0), 0).x;
    float b_out      = u_cur.y + gamma * h_new;
    fragColor = vec4(u_cur.x, b_out, h_new, 0.0);
}
`;var Ut=class extends d{constructor(a,e,i,r,s,n){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Ga);let p=this.makeTexture(m(s.weights),9,1),c=this.makeTexture(w(s.bias),1,1),l=this.makeTexture(w(n),1,1),f=e.w,g=this.makeTexture(null,f,e.h);this.output={h:e.h,w:e.w,c:4,texture:g,texW:f,texH:e.h},this.inputs=[e,i,r],this.weights=[],this.samplers=[{name:"u_u_in",texture:e.texture},{name:"u_h_prev",texture:i.texture},{name:"u_gates_out",texture:r.texture},{name:"u_weights",texture:p},{name:"u_bias",texture:c},{name:"u_gamma",texture:l}],this.uniformInts={u_w:e.w,u_h:e.h},this.defaultSetup(),this.dispatch=[f,e.h]}};var Ua=`#version 300 es
// conv_expand: bespoke N\u21922 conv 3\xD73 (pad 1) + relu (wrapper expand_feat).
// Input N ch (in_groups vec4); output 2ch in .xy (.zw = 0). Weights: 9 *
// in_groups mat4x2 (8 floats each, col-major c0r0,c0r1,...,c3r0,c3r1) in a
// 1-row texture \u2014 bounded small (feat_ch \u2264 32).

precision highp float;
precision highp int;

uniform sampler2D u_input;    // (W*in_groups, H)
uniform sampler2D u_weights;  // (ceil(9*in_groups*8/4), 1)
uniform sampler2D u_bias;     // (1, 1) \u2014 .xy
uniform int u_w;
uniform int u_h;
uniform int u_in_groups;

out vec4 fragColor;

float wf(int i) { return texelFetch(u_weights, ivec2(i / 4, 0), 0)[i & 3]; }

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    vec2 result = texelFetch(u_bias, ivec2(0, 0), 0).xy;

    for (int ky = 0; ky < 3; ky++) {
        for (int kx = 0; kx < 3; kx++) {
            int iy = y + ky - 1;
            int ix = x + kx - 1;
            if (iy < 0 || ix < 0 || iy >= u_h || ix >= u_w) continue;
            int kpos = ky * 3 + kx;
            for (int ig = 0; ig < u_in_groups; ig++) {
                vec4 v = texelFetch(u_input, ivec2(ix * u_in_groups + ig, iy), 0);
                int base = (kpos * u_in_groups + ig) * 8;  // mat4x2 = 8 floats
                result.x += wf(base + 0) * v.x + wf(base + 2) * v.y + wf(base + 4) * v.z + wf(base + 6) * v.w;
                result.y += wf(base + 1) * v.x + wf(base + 3) * v.y + wf(base + 5) * v.z + wf(base + 7) * v.w;
            }
        }
    }

    fragColor = vec4(max(result, vec2(0.0)), 0.0, 0.0);   // expand_feat is F.relu
}
`;var Bt=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Ua);let r=e.c/4,s=this.makeTexture(m(i.weights),18*r,1),n=this.makeTexture(w(i.bias),1,1),p=e.w,c=this.makeTexture(null,p,e.h);this.output={h:e.h,w:e.w,c:4,texture:c,texW:p,texH:e.h},this.inputs=[e],this.weights=[],this.samplers=[{name:"u_input",texture:e.texture},{name:"u_weights",texture:s},{name:"u_bias",texture:n}],this.uniformInts={u_w:e.w,u_h:e.h,u_in_groups:r},this.defaultSetup(),this.dispatch=[p,e.h]}};var Ba=`#version 300 es
// cat_conv_6to2: fused concat(u[2], d[4]) \u2192 6\u21922 conv 3\xD73 (pad 1) + relu
// (E up1_combine). Channel order v3a=(u.x,u.y,d.x), v3b=d.yzw. weights = 9*2
// mat3x2 (6 floats each, col-major) in a 1-row (27-texel) texture.

precision highp float;
precision highp int;

uniform sampler2D u_u_in;     // (W, H) \u2014 .xy
uniform sampler2D u_d_in;     // (W, H) \u2014 full vec4
uniform sampler2D u_weights;  // (27, 1)
uniform sampler2D u_bias;     // (1, 1) \u2014 .xy
uniform int u_w;
uniform int u_h;

out vec4 fragColor;

float wf(int i) { return texelFetch(u_weights, ivec2(i / 4, 0), 0)[i & 3]; }

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    vec2 result = texelFetch(u_bias, ivec2(0, 0), 0).xy;
    for (int ky = 0; ky < 3; ky++) {
        for (int kx = 0; kx < 3; kx++) {
            int iy = y + ky - 1;
            int ix = x + kx - 1;
            if (iy < 0 || ix < 0 || iy >= u_h || ix >= u_w) continue;
            int kpos = ky * 3 + kx;
            vec4 u = texelFetch(u_u_in, ivec2(ix, iy), 0);
            vec4 d = texelFetch(u_d_in, ivec2(ix, iy), 0);
            vec3 v3a = vec3(u.x, u.y, d.x);
            vec3 v3b = d.yzw;
            for (int ig = 0; ig < 2; ig++) {
                int base = (kpos * 2 + ig) * 6;
                vec3 v3 = (ig == 0) ? v3a : v3b;
                for (int col = 0; col < 3; col++) {
                    result.x += wf(base + col * 2 + 0) * v3[col];
                    result.y += wf(base + col * 2 + 1) * v3[col];
                }
            }
        }
    }

    fragColor = vec4(max(result, vec2(0.0)), 0.0, 0.0);   // up1_combine is F.relu
}
`;var Lt=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Ba);let s=this.makeTexture(m(r.weights),27,1),n=this.makeTexture(w(r.bias),1,1),p=e.w,c=this.makeTexture(null,p,e.h);this.output={h:e.h,w:e.w,c:4,texture:c,texW:p,texH:e.h},this.inputs=[e,i],this.weights=[],this.samplers=[{name:"u_u_in",texture:e.texture},{name:"u_d_in",texture:i.texture},{name:"u_weights",texture:s},{name:"u_bias",texture:n}],this.uniformInts={u_w:e.w,u_h:e.h},this.defaultSetup(),this.dispatch=[p,e.h]}};var La=`#version 300 es
// down_adapter: stride-N 3\xD73 conv (mat4x4, 4\u21924) + relu, then 1\xD71 adapter
// (4\u21923, last row 0). down_w = 9 mat4x4 (1-row, 36 texels); adapt_w = 1 mat4x4
// (4 texels). Output 3ch in .xyz (.w=0). Symmetric pad. Weight packing matches
// conv2d (col-major mat4x4 via the flat accessor).

precision highp float;
precision highp int;

uniform sampler2D u_input;     // (in_W, in_H) \u2014 in_c padded to 1 vec4
uniform sampler2D u_down_w;    // (36, 1)
uniform sampler2D u_down_b;    // (1, 1)
uniform sampler2D u_adapt_w;   // (4, 1)
uniform sampler2D u_adapt_b;   // (1, 1) \u2014 .xyz
uniform int u_in_w;
uniform int u_in_h;
uniform int u_stride;
uniform int u_pad;

out vec4 fragColor;

float dwf(int i) { return texelFetch(u_down_w,  ivec2(i / 4, 0), 0)[i & 3]; }
float awf(int i) { return texelFetch(u_adapt_w, ivec2(i / 4, 0), 0)[i & 3]; }

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    vec4 d = texelFetch(u_down_b, ivec2(0, 0), 0);
    for (int ky = 0; ky < 3; ky++) {
        for (int kx = 0; kx < 3; kx++) {
            int iy = y * u_stride + ky - u_pad;
            int ix = x * u_stride + kx - u_pad;
            if (iy < 0 || ix < 0 || iy >= u_in_h || ix >= u_in_w) continue;
            int kpos = ky * 3 + kx;
            vec4 v = texelFetch(u_input, ivec2(ix, iy), 0);
            int m = kpos * 16;
            d.x += dwf(m + 0) * v.x + dwf(m + 4) * v.y + dwf(m + 8)  * v.z + dwf(m + 12) * v.w;
            d.y += dwf(m + 1) * v.x + dwf(m + 5) * v.y + dwf(m + 9)  * v.z + dwf(m + 13) * v.w;
            d.z += dwf(m + 2) * v.x + dwf(m + 6) * v.y + dwf(m + 10) * v.z + dwf(m + 14) * v.w;
            d.w += dwf(m + 3) * v.x + dwf(m + 7) * v.y + dwf(m + 11) * v.z + dwf(m + 15) * v.w;
        }
    }
    d = max(d, vec4(0.0));   // relu

    vec4 ab = texelFetch(u_adapt_b, ivec2(0, 0), 0);
    vec4 a;
    a.x = awf(0) * d.x + awf(4) * d.y + awf(8)  * d.z + awf(12) * d.w + ab.x;
    a.y = awf(1) * d.x + awf(5) * d.y + awf(9)  * d.z + awf(13) * d.w + ab.y;
    a.z = awf(2) * d.x + awf(6) * d.y + awf(10) * d.z + awf(14) * d.w + ab.z;
    fragColor = vec4(a.xyz, 0.0);
}
`;var At=class extends d{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",La);let n=P(e.h,3,s.stride,1),p=P(e.w,3,s.stride,1),c=C(1,e.h,n,3,s.stride),l=this.makeTexture(m(i.weights),36,1),f=this.makeTexture(w(i.bias),1,1),g=this.makeTexture(m(r.weights),4,1),v=this.makeTexture(w(r.bias),1,1),_=p,x=this.makeTexture(null,_,n);this.output={h:n,w:p,c:4,texture:x,texW:_,texH:n},this.inputs=[e],this.weights=[],this.samplers=[{name:"u_input",texture:e.texture},{name:"u_down_w",texture:l},{name:"u_down_b",texture:f},{name:"u_adapt_w",texture:g},{name:"u_adapt_b",texture:v}],this.uniformInts={u_in_w:e.w,u_in_h:e.h,u_stride:s.stride,u_pad:c},this.defaultSetup(),this.dispatch=[_,n]}};var Aa=`#version 300 es
// up_final: cat(u[2], rgb[3]) \u2192 conv 3\xD73 5\u21921 \u2192 sigmoid (A/B alpha head).
// weights 18 vec4 (1-row): [kpos]=(w0,w1,0,0) for u, [9+kpos]=(w2,w3,w4,0) rgb.

precision highp float;
precision highp int;

uniform sampler2D u_u_gru;    // (W, H) \u2014 .xy
uniform sampler2D u_rgb;      // (W, H) \u2014 .xyz
uniform sampler2D u_weights;  // (18, 1)
uniform sampler2D u_bias;     // (1, 1) \u2014 .x
uniform int u_w;
uniform int u_h;

out vec4 fragColor;

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    float acc = texelFetch(u_bias, ivec2(0, 0), 0).x;
    for (int ky = 0; ky < 3; ky++) {
        for (int kx = 0; kx < 3; kx++) {
            int iy = y + ky - 1;
            int ix = x + kx - 1;
            if (iy < 0 || ix < 0 || iy >= u_h || ix >= u_w) continue;
            int kpos = ky * 3 + kx;
            vec4 u  = texelFetch(u_u_gru,   ivec2(ix, iy), 0);
            vec4 r  = texelFetch(u_rgb,     ivec2(ix, iy), 0);
            vec4 wu = texelFetch(u_weights, ivec2(kpos, 0), 0);
            vec4 wr = texelFetch(u_weights, ivec2(9 + kpos, 0), 0);
            acc += dot(wu.xy, u.xy);
            acc += dot(wr.xyz, r.xyz);
        }
    }

    fragColor = vec4(1.0 / (1.0 + exp(-acc)), 0.0, 0.0, 0.0);
}
`;var St=class extends d{constructor(a,e,i,r){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Aa);let s=this.makeTexture(m(r.weights),18,1),n=this.makeTexture(w(r.bias),1,1),p=e.w,c=this.makeTexture(null,p,e.h);this.output={h:e.h,w:e.w,c:4,texture:c,texW:p,texH:e.h},this.inputs=[e,i],this.weights=[],this.samplers=[{name:"u_u_gru",texture:e.texture},{name:"u_rgb",texture:i.texture},{name:"u_weights",texture:s},{name:"u_bias",texture:n}],this.uniformInts={u_w:e.w,u_h:e.h},this.defaultSetup(),this.dispatch=[p,e.h]}};var Sa=`#version 300 es
// up_final_skip (C/D alpha head): cat(u[2], d_full[4], rgb[3]) \u2192 conv 9\u21921 \u2192
// sigmoid. Weights = 27 vec4 (3 per kpos): [kpos*3+0]=(w0,w1,0,0) u;
// [kpos*3+1]=(w2..w5) d_full; [kpos*3+2]=(w6,w7,w8,0) rgb.

precision highp float;
precision highp int;

uniform sampler2D u_u_gru;    // (W, H) \u2014 .xy
uniform sampler2D u_d_full;   // (W, H) \u2014 full vec4
uniform sampler2D u_rgb;      // (W, H) \u2014 .xyz
uniform sampler2D u_weights;  // (27, 1)
uniform sampler2D u_bias;     // (1, 1) \u2014 .x
uniform int u_w;
uniform int u_h;

out vec4 fragColor;

float wf(int i) { return texelFetch(u_weights, ivec2(i / 4, 0), 0)[i & 3]; }

void main() {
    int x = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);

    float acc = texelFetch(u_bias, ivec2(0, 0), 0).x;
    for (int ky = 0; ky < 3; ky++) {
        for (int kx = 0; kx < 3; kx++) {
            int iy = y + ky - 1;
            int ix = x + kx - 1;
            if (iy < 0 || ix < 0 || iy >= u_h || ix >= u_w) continue;
            int kpos = ky * 3 + kx;
            vec4 u = texelFetch(u_u_gru,  ivec2(ix, iy), 0);
            vec4 d = texelFetch(u_d_full, ivec2(ix, iy), 0);
            vec4 r = texelFetch(u_rgb,    ivec2(ix, iy), 0);
            int b0 = (kpos * 3 + 0) * 4, b1 = (kpos * 3 + 1) * 4, b2 = (kpos * 3 + 2) * 4;
            acc += wf(b0 + 0) * u.x + wf(b0 + 1) * u.y;
            acc += wf(b1 + 0) * d.x + wf(b1 + 1) * d.y + wf(b1 + 2) * d.z + wf(b1 + 3) * d.w;
            acc += wf(b2 + 0) * r.x + wf(b2 + 1) * r.y + wf(b2 + 2) * r.z;
        }
    }

    fragColor = vec4(1.0 / (1.0 + exp(-acc)), 0.0, 0.0, 0.0);
}
`;var Et=class extends d{constructor(a,e,i,r,s){super(a);o(this,"inputs");o(this,"weights");o(this,"output");o(this,"dispatch");o(this,"shader",Sa);let n=this.makeTexture(m(s.weights),27,1),p=this.makeTexture(w(s.bias),1,1),c=e.w,l=this.makeTexture(null,c,e.h);this.output={h:e.h,w:e.w,c:4,texture:l,texW:c,texH:e.h},this.inputs=[e,i,r],this.weights=[],this.samplers=[{name:"u_u_gru",texture:e.texture},{name:"u_d_full",texture:i.texture},{name:"u_rgb",texture:r.texture},{name:"u_weights",texture:n},{name:"u_bias",texture:p}],this.uniformInts={u_w:e.w,u_h:e.h},this.defaultSetup(),this.dispatch=[c,e.h]}};var Ea=`#version 300 es
// Composite an RGBA image over a solid background color, gated by a
// 1-channel alpha mask. Output: premultiplied RGBA.
//
// Assumes image and alpha textures are the same h\xD7w and that the canvas
// (viewport) matches that resolution \u2014 no resampling here. The upscaler op
// (separate) handles aligning alpha to the image resolution upstream.

precision highp float;

uniform sampler2D u_image;   // image as NHWC vec4 (RGBA in vec4)
uniform sampler2D u_alpha;   // alpha as NHWC vec4 (value in .r)
uniform vec3      u_bgColor; // straight-alpha background color, [0,1]

out vec4 fragColor;

void main() {
    // WebGL gl_FragCoord origin is bottom-left, but tensor textures are
    // stored top-down (matches NHWC + getImageData). Flip y when sampling so
    // the displayed image is upright. (WebGPU's @builtin(position) is already
    // top-down, so its compositor doesn't need this.)
    int H = textureSize(u_image, 0).y;
    ivec2 px = ivec2(int(gl_FragCoord.x), H - 1 - int(gl_FragCoord.y));
    vec3  fg = texelFetch(u_image, px, 0).rgb;
    float a  = texelFetch(u_alpha, px, 0).r;

    // Straight-alpha composite, then premultiply for the canvas's
    // premultiplied surface format.
    vec3 rgb = fg * a + u_bgColor * (1.0 - a);
    fragColor = vec4(rgb, 1.0);
}
`;var Tn=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,Ft=class{constructor(t,a,e,i){o(this,"backend",t);o(this,"program");o(this,"imageTex");o(this,"alphaTex");o(this,"bgColor");if(a.h!==e.h||a.w!==e.w)throw new Error(`CompositeSolid: image (${a.h}\xD7${a.w}) and alpha (${e.h}\xD7${e.w}) must match. Run the upscaler first.`);let r=a,s=e;this.imageTex=r.texture,this.alphaTex=s.texture,this.bgColor=i;let n=t.gl,p=n.createShader(n.VERTEX_SHADER);n.shaderSource(p,Tn),n.compileShader(p);let c=n.createShader(n.FRAGMENT_SHADER);if(n.shaderSource(c,Ea),n.compileShader(c),!n.getShaderParameter(c,n.COMPILE_STATUS))throw new Error(`composite_solid GLSL compile error: ${n.getShaderInfoLog(c)}`);if(this.program=n.createProgram(),n.attachShader(this.program,p),n.attachShader(this.program,c),n.linkProgram(this.program),!n.getProgramParameter(this.program,n.LINK_STATUS))throw new Error(`composite_solid GLSL link error: ${n.getProgramInfoLog(this.program)}`)}run(){let t=this.backend.gl;t.useProgram(this.program),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.imageTex),t.uniform1i(t.getUniformLocation(this.program,"u_image"),0),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,this.alphaTex),t.uniform1i(t.getUniformLocation(this.program,"u_alpha"),1),t.uniform3f(t.getUniformLocation(this.program,"u_bgColor"),this.bgColor[0],this.bgColor[1],this.bgColor[2]),this.backend.bindDisplayFramebuffer(),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6)}};var Fa=`#version 300 es
// Same as composite_solid but bg is a texture (NHWC vec4 tensor) instead of
// a uniform color. Caller invariants: image, alpha, bg all share h \xD7 w, and
// canvas dimensions match.

precision highp float;
precision highp int;

uniform sampler2D u_image;
uniform sampler2D u_alpha;
uniform sampler2D u_bg;

out vec4 fragColor;

void main() {
    // WebGL gl_FragCoord origin is bottom-left; tensor textures are top-down.
    int H = textureSize(u_image, 0).y;
    ivec2 px = ivec2(int(gl_FragCoord.x), H - 1 - int(gl_FragCoord.y));

    vec3  fg = texelFetch(u_image, px, 0).rgb;
    float a  = texelFetch(u_alpha, px, 0).r;
    vec3  bg = texelFetch(u_bg,    px, 0).rgb;

    vec3 rgb = fg * a + bg * (1.0 - a);
    fragColor = vec4(rgb, 1.0);
}
`;var Pn=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,Dt=class{constructor(t,a,e,i){o(this,"backend",t);o(this,"program");o(this,"imageTex");o(this,"alphaTex");o(this,"bgTex");if(a.h!==e.h||a.w!==e.w||a.h!==i.h||a.w!==i.w)throw new Error(`CompositeImage: image (${a.h}\xD7${a.w}), alpha (${e.h}\xD7${e.w}), and bg (${i.h}\xD7${i.w}) must all match. Run upscaler / resizer first.`);this.imageTex=a.texture,this.alphaTex=e.texture,this.bgTex=i.texture;let r=t.gl,s=r.createShader(r.VERTEX_SHADER);r.shaderSource(s,Pn),r.compileShader(s);let n=r.createShader(r.FRAGMENT_SHADER);if(r.shaderSource(n,Fa),r.compileShader(n),!r.getShaderParameter(n,r.COMPILE_STATUS))throw new Error(`composite_image GLSL compile error: ${r.getShaderInfoLog(n)}`);if(this.program=r.createProgram(),r.attachShader(this.program,s),r.attachShader(this.program,n),r.linkProgram(this.program),!r.getProgramParameter(this.program,r.LINK_STATUS))throw new Error(`composite_image GLSL link error: ${r.getProgramInfoLog(this.program)}`)}run(){let t=this.backend.gl;t.useProgram(this.program),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.imageTex),t.uniform1i(t.getUniformLocation(this.program,"u_image"),0),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,this.alphaTex),t.uniform1i(t.getUniformLocation(this.program,"u_alpha"),1),t.activeTexture(t.TEXTURE2),t.bindTexture(t.TEXTURE_2D,this.bgTex),t.uniform1i(t.getUniformLocation(this.program,"u_bg"),2),this.backend.bindDisplayFramebuffer(),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6)}};var Da=`#version 300 es
// Like composite_image but bg is bilinearly sampled \u2014 bg is at a smaller
// resolution than (image, alpha) at canvas h \xD7 w. Used by CompositorBlur to
// skip the final full-res upsample in the blur pyramid.
//
// Tensor textures are top-down (origin at top-left of the source image),
// while gl_FragCoord origin is bottom-left \u2014 flip y when computing px.

precision highp float;
precision highp int;

uniform sampler2D u_image;
uniform sampler2D u_alpha;
uniform sampler2D u_bg;

uniform int u_out_w;
uniform int u_out_h;
uniform int u_bg_w;
uniform int u_bg_h;

out vec4 fragColor;

void main() {
    int x = int(gl_FragCoord.x);
    int y = u_out_h - 1 - int(gl_FragCoord.y);

    vec3  fg = texelFetch(u_image, ivec2(x, y), 0).rgb;
    float a  = texelFetch(u_alpha, ivec2(x, y), 0).r;

    // Bilinear sample bg at the corresponding location. align_corners=False.
    float src_x = (float(x) + 0.5) * (float(u_bg_w) / float(u_out_w)) - 0.5;
    float src_y = (float(y) + 0.5) * (float(u_bg_h) / float(u_out_h)) - 0.5;
    int x0 = clamp(int(floor(src_x)),     0, u_bg_w - 1);
    int x1 = clamp(int(floor(src_x)) + 1, 0, u_bg_w - 1);
    int y0 = clamp(int(floor(src_y)),     0, u_bg_h - 1);
    int y1 = clamp(int(floor(src_y)) + 1, 0, u_bg_h - 1);
    float wx = src_x - floor(src_x);
    float wy = src_y - floor(src_y);

    vec3 tl = texelFetch(u_bg, ivec2(x0, y0), 0).rgb;
    vec3 tr = texelFetch(u_bg, ivec2(x1, y0), 0).rgb;
    vec3 bl = texelFetch(u_bg, ivec2(x0, y1), 0).rgb;
    vec3 br = texelFetch(u_bg, ivec2(x1, y1), 0).rgb;
    vec3 bg = (1.0 - wy) * ((1.0 - wx) * tl + wx * tr)
            +        wy  * ((1.0 - wx) * bl + wx * br);

    vec3 rgb = fg * a + bg * (1.0 - a);
    fragColor = vec4(rgb, 1.0);
}
`;var Wn=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,Ot=class{constructor(t,a,e,i){o(this,"backend",t);o(this,"program");o(this,"imageTex");o(this,"alphaTex");o(this,"bgTex");o(this,"outW");o(this,"outH");o(this,"bgW");o(this,"bgH");if(a.h!==e.h||a.w!==e.w)throw new Error(`CompositeImageBilinear: image (${a.h}\xD7${a.w}) and alpha (${e.h}\xD7${e.w}) must match.`);this.imageTex=a.texture,this.alphaTex=e.texture,this.bgTex=i.texture,this.outW=a.w,this.outH=a.h,this.bgW=i.w,this.bgH=i.h;let r=t.gl,s=r.createShader(r.VERTEX_SHADER);r.shaderSource(s,Wn),r.compileShader(s);let n=r.createShader(r.FRAGMENT_SHADER);if(r.shaderSource(n,Da),r.compileShader(n),!r.getShaderParameter(n,r.COMPILE_STATUS))throw new Error(`composite_image_bilinear GLSL compile error: ${r.getShaderInfoLog(n)}`);if(this.program=r.createProgram(),r.attachShader(this.program,s),r.attachShader(this.program,n),r.linkProgram(this.program),!r.getProgramParameter(this.program,r.LINK_STATUS))throw new Error(`composite_image_bilinear GLSL link error: ${r.getProgramInfoLog(this.program)}`)}run(){let t=this.backend.gl;t.useProgram(this.program),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.imageTex),t.uniform1i(t.getUniformLocation(this.program,"u_image"),0),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,this.alphaTex),t.uniform1i(t.getUniformLocation(this.program,"u_alpha"),1),t.activeTexture(t.TEXTURE2),t.bindTexture(t.TEXTURE_2D,this.bgTex),t.uniform1i(t.getUniformLocation(this.program,"u_bg"),2),t.uniform1i(t.getUniformLocation(this.program,"u_out_w"),this.outW),t.uniform1i(t.getUniformLocation(this.program,"u_out_h"),this.outH),t.uniform1i(t.getUniformLocation(this.program,"u_bg_w"),this.bgW),t.uniform1i(t.getUniformLocation(this.program,"u_bg_h"),this.bgH),this.backend.bindDisplayFramebuffer(),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6)}};var Gn=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,Rt=class{constructor(t,a){o(this,"backend",t);o(this,"program");o(this,"imageTex");this.imageTex=a.texture;let e=t.gl,i=e.createShader(e.VERTEX_SHADER);e.shaderSource(i,Gn),e.compileShader(i);let r=e.createShader(e.FRAGMENT_SHADER);if(e.shaderSource(r,mt),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw new Error(`composite_passthrough GLSL compile error: ${e.getShaderInfoLog(r)}`);if(this.program=e.createProgram(),e.attachShader(this.program,i),e.attachShader(this.program,r),e.linkProgram(this.program),!e.getProgramParameter(this.program,e.LINK_STATUS))throw new Error(`composite_passthrough GLSL link error: ${e.getProgramInfoLog(this.program)}`)}run(){let t=this.backend.gl;t.useProgram(this.program),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.imageTex),t.uniform1i(t.getUniformLocation(this.program,"u_image"),0),this.backend.bindDisplayFramebuffer(),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6)}};var Oa=`#version 300 es
// Composite an RGBA image over TRANSPARENCY, gated by a 1-channel alpha mask.
// Output: premultiplied RGBA with the matte as the alpha channel, so the
// subject is isolated on a transparent background \u2014 whatever sits behind the
// canvas shows through wherever the matte is 0. Mirrors composite_solid.glsl
// but drops the background color (the "background" is nothing).
//
// Assumes image and alpha textures are the same h\xD7w and that the canvas
// (viewport) matches that resolution \u2014 no resampling here.

precision highp float;

uniform sampler2D u_image;   // image as NHWC vec4 (RGBA in vec4)
uniform sampler2D u_alpha;   // alpha as NHWC vec4 (value in .r)

out vec4 fragColor;

void main() {
    // WebGL gl_FragCoord origin is bottom-left, but tensor textures are stored
    // top-down. Flip y when sampling so the displayed image is upright (matches
    // composite_solid.glsl).
    int H = textureSize(u_image, 0).y;
    ivec2 px = ivec2(int(gl_FragCoord.x), H - 1 - int(gl_FragCoord.y));
    vec3  fg = texelFetch(u_image, px, 0).rgb;
    float a  = texelFetch(u_alpha, px, 0).r;

    // Premultiplied output: rgb\xB7a with the matte as the alpha channel. On the
    // canvas's premultiplied surface this is a correct straight-alpha subject
    // over transparency.
    fragColor = vec4(fg * a, a);
}
`;var Bn=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,It=class{constructor(t,a,e){o(this,"backend",t);o(this,"program");o(this,"imageTex");o(this,"alphaTex");if(a.h!==e.h||a.w!==e.w)throw new Error(`CompositeTransparent: image (${a.h}\xD7${a.w}) and alpha (${e.h}\xD7${e.w}) must match. Run the upscaler first.`);this.imageTex=a.texture,this.alphaTex=e.texture;let i=t.gl,r=i.createShader(i.VERTEX_SHADER);i.shaderSource(r,Bn),i.compileShader(r);let s=i.createShader(i.FRAGMENT_SHADER);if(i.shaderSource(s,Oa),i.compileShader(s),!i.getShaderParameter(s,i.COMPILE_STATUS))throw new Error(`composite_transparent GLSL compile error: ${i.getShaderInfoLog(s)}`);if(this.program=i.createProgram(),i.attachShader(this.program,r),i.attachShader(this.program,s),i.linkProgram(this.program),!i.getProgramParameter(this.program,i.LINK_STATUS))throw new Error(`composite_transparent GLSL link error: ${i.getProgramInfoLog(this.program)}`)}run(){let t=this.backend.gl;t.useProgram(this.program),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.imageTex),t.uniform1i(t.getUniformLocation(this.program,"u_image"),0),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,this.alphaTex),t.uniform1i(t.getUniformLocation(this.program,"u_alpha"),1),this.backend.bindDisplayFramebuffer(),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6)}};var Ra=`#version 300 es
// Render the raw 1-channel alpha matte as a premultiplied white silhouette
// (rgb = a, alpha = a). Doubles as a debug view AND a reusable mask: a consumer
// can composite it against their own full-resolution source (e.g. drawImage
// with globalCompositeOperation 'destination-in'). No image input \u2014 matte only.
//
// Assumes the canvas (viewport) matches the alpha texture h\xD7w \u2014 no resampling.

precision highp float;

uniform sampler2D u_alpha;   // alpha as NHWC vec4 (value in .r)

out vec4 fragColor;

void main() {
    // WebGL gl_FragCoord origin is bottom-left; tensor textures are stored
    // top-down. Flip y so the displayed mask is upright.
    int H = textureSize(u_alpha, 0).y;
    ivec2 px = ivec2(int(gl_FragCoord.x), H - 1 - int(gl_FragCoord.y));
    float a = texelFetch(u_alpha, px, 0).r;
    // Premultiplied white \xD7 matte: (a, a, a, a).
    fragColor = vec4(vec3(a), a);
}
`;var An=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,Mt=class{constructor(t,a){o(this,"backend",t);o(this,"program");o(this,"alphaTex");this.alphaTex=a.texture;let e=t.gl,i=e.createShader(e.VERTEX_SHADER);e.shaderSource(i,An),e.compileShader(i);let r=e.createShader(e.FRAGMENT_SHADER);if(e.shaderSource(r,Ra),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw new Error(`composite_matte GLSL compile error: ${e.getShaderInfoLog(r)}`);if(this.program=e.createProgram(),e.attachShader(this.program,i),e.attachShader(this.program,r),e.linkProgram(this.program),!e.getProgramParameter(this.program,e.LINK_STATUS))throw new Error(`composite_matte GLSL link error: ${e.getProgramInfoLog(this.program)}`)}run(){let t=this.backend.gl;t.useProgram(this.program),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.alphaTex),t.uniform1i(t.getUniformLocation(this.program,"u_alpha"),0),this.backend.bindDisplayFramebuffer(),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6)}};var Ia=`#version 300 es
precision highp float;

// Input op \u2014 bilinear-sample a source texture (RGBA8 unorm uploaded from an
// ImageBitmap or VideoFrame) at the target resolution. Output texture format
// is RGBA32F or RGBA16F depending on backend.dtype; the framebuffer write
// stores fragColor into whatever format is bound.

uniform sampler2D u_src;
uniform int       u_out_w;
uniform int       u_out_h;
// Orientation: upright uv \u2192 source uv (see model/orientation.ts).
uniform vec3      u_uv_x;
uniform vec3      u_uv_y;

out vec4 fragColor;

void main() {
    // gl_FragCoord is already at the pixel centre (x.5).
    vec3 o = vec3(gl_FragCoord.xy / vec2(float(u_out_w), float(u_out_h)), 1.0);
    fragColor = texture(u_src, vec2(dot(u_uv_x, o), dot(u_uv_y, o)));
}
`;var En=`#version 300 es
const vec2 VERTS[6] = vec2[6](
    vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0),
    vec2(-1.0,1.0),  vec2(1.0,-1.0), vec2(1.0,1.0)
);
void main() { gl_Position = vec4(VERTS[gl_VertexID], 0.0, 1.0); }`,zt=class{constructor(t,a,e){o(this,"backend",t);o(this,"output");o(this,"gl");o(this,"program");o(this,"srcTex");o(this,"uOutW");o(this,"uOutH");o(this,"uSrc");o(this,"uUvX");o(this,"uUvY");o(this,"orientation",null);o(this,"source",null);let i=t.gl;this.gl=i,this.output=t.tensor(a,e,4),this.srcTex=i.createTexture(),i.bindTexture(i.TEXTURE_2D,this.srcTex),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE);let r=i.createShader(i.VERTEX_SHADER);i.shaderSource(r,En),i.compileShader(r);let s=i.createShader(i.FRAGMENT_SHADER);if(i.shaderSource(s,Ia),i.compileShader(s),!i.getShaderParameter(s,i.COMPILE_STATUS))throw new Error(`Input GLSL compile error: ${i.getShaderInfoLog(s)}`);if(this.program=i.createProgram(),i.attachShader(this.program,r),i.attachShader(this.program,s),i.linkProgram(this.program),!i.getProgramParameter(this.program,i.LINK_STATUS))throw new Error(`Input GLSL link error: ${i.getProgramInfoLog(this.program)}`);this.uSrc=i.getUniformLocation(this.program,"u_src"),this.uOutW=i.getUniformLocation(this.program,"u_out_w"),this.uOutH=i.getUniformLocation(this.program,"u_out_h"),this.uUvX=i.getUniformLocation(this.program,"u_uv_x"),this.uUvY=i.getUniformLocation(this.program,"u_uv_y")}setSource(t,a){this.source=t,this.orientation=a??null}run(){if(!this.source)throw new Error("InputWebGL.run() called before setSource()");let t=this.gl;t.bindTexture(t.TEXTURE_2D,this.srcTex),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,t.RGBA,t.UNSIGNED_BYTE,this.source),t.useProgram(this.program),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.srcTex),t.uniform1i(this.uSrc,0),t.uniform1i(this.uOutW,this.output.w),t.uniform1i(this.uOutH,this.output.h);let a=se(this.orientation);t.uniform3f(this.uUvX,a[0],a[1],a[2]),t.uniform3f(this.uUvY,a[3],a[4],a[5]),t.bindFramebuffer(t.FRAMEBUFFER,this.backend.fbo),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,this.output.texture,0),t.viewport(0,0,this.output.texW,this.output.texH),t.bindVertexArray(null),t.drawArrays(t.TRIANGLES,0,6)}};var Ma=`#version 300 es
// Global average pool, pass 1 of 2: mean over x for each (row, channel group).
// Fragment shaders can't share work across pixels, so the pool is split into a
// row pass (out: (C_groups, H)) and a column pass (pool_cols.glsl).
precision highp float;
precision highp int;

uniform sampler2D u_input;   // (in_W * C_groups, in_H)
uniform int u_in_w;
uniform int u_c_groups;

out vec4 fragColor;

void main() {
    int c = int(gl_FragCoord.x);
    int y = int(gl_FragCoord.y);
    vec4 sum = vec4(0.0);
    for (int x = 0; x < u_in_w; x++) sum += texelFetch(u_input, ivec2(x * u_c_groups + c, y), 0);
    fragColor = sum / float(u_in_w);
}
`;var za=`#version 300 es
// Global average pool, pass 2 of 2: mean of the row means \u2192 (C_groups, 1).
precision highp float;
precision highp int;

uniform sampler2D u_input;   // (C_groups, in_H) \u2014 pool_rows output
uniform int u_in_h;

out vec4 fragColor;

void main() {
    int c = int(gl_FragCoord.x);
    vec4 sum = vec4(0.0);
    for (int y = 0; y < u_in_h; y++) sum += texelFetch(u_input, ivec2(c, y), 0);
    fragColor = sum / float(u_in_h);
}
`;var pr=class extends d{constructor(a,e){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",Ma);let i=e.c/4;this.output={h:e.h,w:1,c:e.c,texture:this.makeTexture(null,i,e.h),texW:i,texH:e.h},this.inputs=[e],this.samplers=[{name:"u_input",texture:e.texture}],this.uniformInts={u_in_w:e.w,u_c_groups:i},this.defaultSetup(),this.dispatch=[i,e.h]}},cr=class extends d{constructor(a,e){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",za);let i=e.c/4;this.output={h:1,w:1,c:e.c,texture:this.makeTexture(null,i,1),texW:i,texH:1},this.inputs=[e],this.samplers=[{name:"u_input",texture:e.texture}],this.uniformInts={u_in_h:e.h},this.defaultSetup(),this.dispatch=[i,1]}},Ht=class{constructor(t,a){o(this,"inputs");o(this,"output");o(this,"rows");o(this,"cols");this.inputs=[a],this.rows=new pr(t,a),this.cols=new cr(t,this.rows.output),this.output=this.cols.output}run(){this.rows.run(),this.cols.run()}};var Ha=`#version 300 es
// Per-channel scale: x (W * C_groups, H) * scale (C_groups, 1), broadcast over H\xD7W.
precision highp float;
precision highp int;

uniform sampler2D u_input;
uniform sampler2D u_scale;
uniform int u_c_groups;

out vec4 fragColor;

void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    fragColor = texelFetch(u_input, p, 0) * texelFetch(u_scale, ivec2(p.x % u_c_groups, 0), 0);
}
`;var Nt=class extends d{constructor(a,e,i){super(a);o(this,"inputs");o(this,"weights",[]);o(this,"output");o(this,"dispatch");o(this,"shader",Ha);if(i.h!==1||i.w!==1||i.c!==e.c)throw new Error(`ChannelScale: scale must be 1\xD71\xD7${e.c}, got ${i.h}\xD7${i.w}\xD7${i.c}`);let r=e;this.output={h:e.h,w:e.w,c:e.c,texture:this.makeTexture(null,r.texW,r.texH),texW:r.texW,texH:r.texH},this.inputs=[e,i],this.samplers=[{name:"u_input",texture:r.texture},{name:"u_scale",texture:i.texture}],this.uniformInts={u_c_groups:e.c/4},this.defaultSetup(),this.dispatch=[r.texW,r.texH]}};var lr=class u{constructor(t,a,e){o(this,"gl",t);o(this,"canvas",a);o(this,"dtype",e);o(this,"ops");o(this,"presenters");o(this,"fbo");o(this,"textureFormat");this.fbo=t.createFramebuffer(),this.textureFormat=e==="f16"?{internalFormat:t.RGBA16F,format:t.RGBA,type:t.HALF_FLOAT,bytesPerElement:2}:{internalFormat:t.RGBA32F,format:t.RGBA,type:t.FLOAT,bytesPerElement:4},this.ops={Conv2d:(i,r,s)=>new et(this,i,r,s),ConvTranspose2d:(i,r,s)=>new tt(this,i,r,s),DepthwiseConv2d:(i,r,s)=>new rt(this,i,r,s),Add:(i,r)=>new ot(this,i,r),Sigmoid:i=>new at(this,i),Tanh:i=>new it(this,i),ElementwiseMul:(i,r)=>new st(this,i,r),GlobalAvgPool:i=>new Ht(this,i),ChannelScale:(i,r)=>new Nt(this,i,r),Warp:(i,r,s)=>new nt(this,i,r,s),FaceBoxFromHeatmaps:(i,r)=>new ut(this,i,r),FaceBoxesFromHeatmaps:(i,r)=>new pt(this,i,r),ReframeState:(i,r,s,n)=>new ct(this,i,r,s,n),Reframe:(i,r)=>new lt(this,i,r),CropResample:(i,r,s)=>new ft(this,i,r,s),FaceTouchupStage:(i,r,s,n,p)=>new gt(this,i,r,s,n,p),Stabilize:(i,r,s,n,p)=>new _t(this,i,r,s,n,p),BilinearUpsample:(i,r)=>new bt(this,i,r),Crop:(i,r)=>new vt(this,i,r),BicubicUpsample:(i,r)=>new xt(this,i,r),ChannelConcat:(i,r)=>new yt(this,i,r),Conv2dAdd:(i,r,s,n)=>new Pt(this,i,r,s,n),ProjResidual:(i,r,s,n)=>new Ct(this,i,r,s,n),ConcatConv2d:(i,r,s,n)=>new Wt(this,i,r,s,n),GatesFused:(i,r,s)=>new Gt(this,i,r,s),CandUpdateFused:(i,r,s,n,p)=>new Ut(this,i,r,s,n,p),ConvExpand:(i,r)=>new Bt(this,i,r),CatConv6to2:(i,r,s)=>new Lt(this,i,r,s),DownAdapter:(i,r,s,n)=>new At(this,i,r,s,n),UpFinal:(i,r,s)=>new St(this,i,r,s),UpFinalSkip:(i,r,s,n)=>new Et(this,i,r,s,n),UpsampleConcat:(i,r,s)=>new Tt(this,i,r,s),UpsampleConv1x1:(i,r,s)=>new kt(this,i,r,s),UpsampleSigmoid:(i,r)=>new wt(this,i,r),Input:(i,r)=>new zt(this,i,r)},this.presenters={CompositeSolid:(i,r,s)=>new Ft(this,i,r,s),CompositeImage:(i,r,s)=>new Dt(this,i,r,s),CompositeImageBilinear:(i,r,s)=>new Ot(this,i,r,s),CompositePassthrough:i=>new Rt(this,i),LandmarkOverlay:(i,r,s,n)=>new dt(this,i,r,s,n),FaceTouchup:(i,r,s,n,p)=>new ht(this,i,r,s,n,p),CompositeTransparent:(i,r)=>new It(this,i,r),CompositeMatte:i=>new Mt(this,i)}}static isAvailable(){let t=null;try{return t=new OffscreenCanvas(1,1).getContext("webgl2"),!(!t||!t.getExtension("EXT_color_buffer_float"))}catch{return!1}finally{t?.getExtension("WEBGL_lose_context")?.loseContext()}}static create(t){let a=t.canvas.getContext("webgl2");if(!a)throw new Error("WebGL2 not available");if(!a.getExtension("EXT_color_buffer_float"))throw new Error("EXT_color_buffer_float not available");return new u(a,t.canvas,t.dtype??"f32")}attachCanvas(t){throw new Error(`WebGLBackend.attachCanvas('${t}'): WebGL cannot render to a second canvas; use the renderer's snapshot-and-present path for preview output`)}bindDisplayFramebuffer(){this.gl.bindFramebuffer(this.gl.FRAMEBUFFER,null),this.gl.viewport(0,0,this.canvas.width,this.canvas.height)}toTextureView(t){if(t===null)return null;let a=this.dtype==="f16",e=t instanceof Uint16Array;return a===e?t:a?pe(t):ee(t)}tensor(t,a,e,i){let r=a*(e/4),s=t,n=this.gl,p=n.createTexture(),c=this.textureFormat,l=this.toTextureView(i??null);return n.bindTexture(n.TEXTURE_2D,p),n.texImage2D(n.TEXTURE_2D,0,c.internalFormat,r,s,0,c.format,c.type,l),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.NEAREST),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),{h:t,w:a,c:e,texture:p,texW:r,texH:s}}upload(t){return{data:t}}async readback(t){let a=this.gl,e=this.textureFormat;if(a.bindFramebuffer(a.FRAMEBUFFER,this.fbo),a.framebufferTexture2D(a.FRAMEBUFFER,a.COLOR_ATTACHMENT0,a.TEXTURE_2D,t.texture,0),this.dtype==="f16"){let r=new Uint16Array(t.texW*t.texH*4);return a.readPixels(0,0,t.texW,t.texH,e.format,a.HALF_FLOAT,r),a.bindFramebuffer(a.FRAMEBUFFER,null),ee(r)}let i=new Float32Array(t.texW*t.texH*4);return a.readPixels(0,0,t.texW,t.texH,e.format,a.FLOAT,i),a.bindFramebuffer(a.FRAMEBUFFER,null),i}copyTensor(t,a){if(t.texW!==a.texW||t.texH!==a.texH)throw new Error(`copyTensor: size mismatch (src ${t.texW}\xD7${t.texH} vs dst ${a.texW}\xD7${a.texH})`);let e=this.gl;e.bindFramebuffer(e.FRAMEBUFFER,this.fbo),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,t.texture,0),e.bindTexture(e.TEXTURE_2D,a.texture),e.copyTexSubImage2D(e.TEXTURE_2D,0,0,0,0,0,t.texW,t.texH),e.bindFramebuffer(e.FRAMEBUFFER,null)}async sync(){let t=this.gl,a=t.fenceSync(t.SYNC_GPU_COMMANDS_COMPLETE,0);if(!a){t.finish();return}for(t.flush();;){let e=t.clientWaitSync(a,0,0);if(e===t.ALREADY_SIGNALED||e===t.CONDITION_SATISFIED){t.deleteSync(a);return}if(e===t.WAIT_FAILED)throw t.deleteSync(a),new Error("WebGLBackend.sync: clientWaitSync returned WAIT_FAILED");await new Promise(i=>setTimeout(i,1))}}destroy(){this.gl.deleteFramebuffer(this.fbo),this.gl.getExtension("WEBGL_lose_context")?.loseContext()}};function I(u,t){return u.batch?u.batch(t):t()}function Na(u,t,a,e){let i=e.variant,r=i==="E"||i==="D",s=i==="D",n=t.h,p=t.w,c=[],l=null,f=null,g=0,v=0,_;if(r)if(s){if(!a.down2)throw new Error("variant D requires w.down2");g=Math.round(n/1.25),v=Math.round(p/1.25);let x=u.ops.Conv2d(t,a.down1,{outChannels:e.cHigh,kernel:3,stride:1,padding:1,activation:"relu"});c.push(x),f=x.output;let b=u.ops.BilinearUpsample(f,{outH:g,outW:v});c.push(b),l=b.output;let y=u.ops.DownAdapter(l,a.down2,a.adapter,{stride:2});c.push(y),_=y.output}else{if(!a.down2)throw new Error("variant E requires w.down2");let x=u.ops.Conv2d(t,a.down1,{outChannels:e.cHigh,kernel:3,stride:2,padding:1,activation:"relu"});c.push(x),l=x.output,g=l.h,v=l.w;let b=u.ops.DownAdapter(l,a.down2,a.adapter,{stride:2});c.push(b),_=b.output}else{let x=i==="A"?2:3,b=u.ops.DownAdapter(t,a.down1,a.adapter,{stride:x});c.push(b),_=b.output}return{steps:c,adapted:_,d1:l,dFull:f,midH:g,midW:v}}function Va(u,t,a,e,i,r,s,n,p){let c=p.variant,l=c==="E"||c==="D",f=c==="D",g=[],v=u.ops.ConvExpand(a,n.expandFeat);g.push(v);let _=v.output,x;if(l){if(!n.up1Combine)throw new Error("two-stage variant requires w.up1Combine");let y=u.ops.BilinearUpsample(_,{outH:r,outW:s});g.push(y);let U=u.ops.CatConv6to2(y.output,e,n.up1Combine);g.push(U);let B=u.ops.BilinearUpsample(U.output,{outH:t.h,outW:t.w});g.push(B),x=B.output}else{let y=u.ops.BilinearUpsample(_,{outH:t.h,outW:t.w});g.push(y),x=y.output}let b=f?u.ops.UpFinalSkip(x,i,t,n.upCombine):u.ops.UpFinal(x,t,n.upCombine);return g.push(b),{steps:g,alpha:b.output}}var fr=class{constructor(t,a,e,i,r,s){o(this,"backend",t);o(this,"inputs");o(this,"output");o(this,"encoderTaps");o(this,"halfTap");o(this,"steps");this.inputs=[a];let n=Na(t,a,i,r),p=new s(t,n.adapted,e),c=t.ops.BilinearUpsample(p.featLowRes,{outH:n.adapted.h,outW:n.adapted.w}),l=Va(t,a,c.output,n.d1,n.dFull,n.midH,n.midW,i,r);this.steps=[...n.steps,p,c,...l.steps],this.output=l.alpha,this.encoderTaps=p.encoderTaps,this.halfTap=p.halfTap}run(){I(this.backend,()=>{for(let t of this.steps)t.run()})}};var K=class{constructor(t,a,e,i){o(this,"inputs");o(this,"output");o(this,"dwOp");o(this,"pwOp");this.inputs=[a],this.dwOp=t.ops.DepthwiseConv2d(a,e.dw,{kernel:i.kernel,stride:i.stride,padding:i.padding,activation:"relu6"}),this.pwOp=t.ops.Conv2d(this.dwOp.output,e.pw,{outChannels:i.outChannels,kernel:1,stride:1,padding:0,activation:"none"}),this.output=this.pwOp.output}run(){this.dwOp.run(),this.pwOp.run()}};var T=class{constructor(t,a,e,i){o(this,"inputs");o(this,"output");o(this,"expandOp");o(this,"dwOp");o(this,"projOp");this.inputs=[a];let r=i.midChannels!==i.inChannels,s=i.stride===1&&i.inChannels===i.outChannels;this.expandOp=r?t.ops.Conv2d(a,e.expand,{outChannels:i.midChannels,kernel:1,stride:1,padding:0,activation:"relu6"}):null;let n=this.expandOp?this.expandOp.output:a;this.dwOp=t.ops.DepthwiseConv2d(n,e.dw,{kernel:i.kernel,stride:i.stride,padding:i.padding,activation:"relu6"}),this.projOp=s?t.ops.ProjResidual(this.dwOp.output,a,e.proj,{outChannels:i.outChannels}):t.ops.Conv2d(this.dwOp.output,e.proj,{outChannels:i.outChannels,kernel:1,stride:1,padding:0,activation:"none"}),this.output=this.projOp.output}run(){this.expandOp?.run(),this.dwOp.run(),this.projOp.run()}};var E=class{constructor(t,a,e,i,r){o(this,"inputs");o(this,"output");o(this,"upOp");o(this,"concatConvOp");o(this,"conv2Op");this.inputs=[a,e],this.upOp=t.ops.BilinearUpsample(a,{outH:e.h,outW:e.w}),this.concatConvOp=t.ops.ConcatConv2d(this.upOp.output,e,i.conv1,{outChannels:r.outChannels}),this.conv2Op=t.ops.Conv2d(this.concatConvOp.output,i.conv2,{outChannels:r.outChannels,kernel:3,stride:1,padding:1,activation:"relu6"}),this.output=this.conv2Op.output}run(){this.upOp.run(),this.concatConvOp.run(),this.conv2Op.run()}};var Vt=class{constructor(t,a,e){o(this,"output");o(this,"featLowRes");o(this,"encoderTaps");o(this,"halfTap");o(this,"stem");o(this,"s0");o(this,"s1b0");o(this,"s1b1");o(this,"s2b0");o(this,"s2b1");o(this,"s3b0");o(this,"s3b1");o(this,"s3b2");o(this,"s4b0");o(this,"s4b1");o(this,"s4b2");o(this,"bottleneck");o(this,"dec0");o(this,"dec1");o(this,"finalUp");o(this,"outConv");o(this,"alpha");this.stem=t.ops.Conv2d(a,e.encoder.stem,{outChannels:32,kernel:3,stride:2,padding:"same",activation:"relu6"}),this.s0=new K(t,this.stem.output,e.encoder.s0,{outChannels:16,kernel:3,stride:1,padding:1}),this.s1b0=new T(t,this.s0.output,e.encoder.s1[0],{inChannels:16,midChannels:96,outChannels:24,kernel:3,stride:2,padding:"same"}),this.s1b1=new T(t,this.s1b0.output,e.encoder.s1[1],{inChannels:24,midChannels:144,outChannels:24,kernel:3,stride:1,padding:1}),this.s2b0=new T(t,this.s1b1.output,e.encoder.s2[0],{inChannels:24,midChannels:144,outChannels:40,kernel:5,stride:2,padding:"same"}),this.s2b1=new T(t,this.s2b0.output,e.encoder.s2[1],{inChannels:40,midChannels:240,outChannels:40,kernel:5,stride:1,padding:2}),this.s3b0=new T(t,this.s2b1.output,e.encoder.s3[0],{inChannels:40,midChannels:240,outChannels:80,kernel:3,stride:2,padding:"same"}),this.s3b1=new T(t,this.s3b0.output,e.encoder.s3[1],{inChannels:80,midChannels:480,outChannels:80,kernel:3,stride:1,padding:1}),this.s3b2=new T(t,this.s3b1.output,e.encoder.s3[2],{inChannels:80,midChannels:480,outChannels:80,kernel:3,stride:1,padding:1}),this.s4b0=new T(t,this.s3b2.output,e.encoder.s4[0],{inChannels:80,midChannels:480,outChannels:112,kernel:5,stride:1,padding:2}),this.s4b1=new T(t,this.s4b0.output,e.encoder.s4[1],{inChannels:112,midChannels:672,outChannels:112,kernel:5,stride:1,padding:2}),this.s4b2=new T(t,this.s4b1.output,e.encoder.s4[2],{inChannels:112,midChannels:672,outChannels:112,kernel:5,stride:1,padding:2}),this.bottleneck=t.ops.Conv2d(this.s4b2.output,e.bottleneck,{outChannels:128,kernel:1,stride:1,padding:0,activation:"relu6"}),this.dec0=new E(t,this.bottleneck.output,this.s2b1.output,e.decoder.blocks[0],{outChannels:64}),this.dec1=new E(t,this.dec0.output,this.s1b1.output,e.decoder.blocks[1],{outChannels:32}),this.finalUp=t.ops.UpsampleConv1x1(this.dec1.output,e.decoder.finalUpsample,{outH:this.dec1.output.h*2,outW:this.dec1.output.w*2,outChannels:32,activation:"relu6"}),this.featLowRes=this.finalUp.output,this.encoderTaps=[this.s1b1.output,this.s2b1.output,this.s4b2.output],this.halfTap=this.s0.output,this.outConv=t.ops.Conv2d(this.finalUp.output,e.decoder.outputConv,{outChannels:4,kernel:1,stride:1,padding:0,activation:"none"}),this.alpha=t.ops.UpsampleSigmoid(this.outConv.output,{outH:this.outConv.output.h*2,outW:this.outConv.output.w*2}),this.output=this.alpha.output}run(){this.stem.run(),this.s0.run(),this.s1b0.run(),this.s1b1.run(),this.s2b0.run(),this.s2b1.run(),this.s3b0.run(),this.s3b1.run(),this.s3b2.run(),this.s4b0.run(),this.s4b1.run(),this.s4b2.run(),this.bottleneck.run(),this.dec0.run(),this.dec1.run(),this.finalUp.run(),this.outConv.run(),this.alpha.run()}};var Xt=class{constructor(t,a,e){o(this,"output");o(this,"featLowRes");o(this,"encoderTaps");o(this,"stem");o(this,"s0");o(this,"s1b0");o(this,"s1b1");o(this,"s2b0");o(this,"s2b1");o(this,"s3b0");o(this,"s3b1");o(this,"s3b2");o(this,"s4b0");o(this,"s4b1");o(this,"s4b2");o(this,"s5b0");o(this,"s5b1");o(this,"s5b2");o(this,"s5b3");o(this,"s6b0");o(this,"bottleneck");o(this,"dec0");o(this,"dec1");o(this,"dec2");o(this,"finalUp");o(this,"outConv");o(this,"alpha");this.stem=t.ops.Conv2d(a,e.encoder.stem,{outChannels:32,kernel:3,stride:2,padding:"same",activation:"relu6"}),this.s0=new K(t,this.stem.output,e.encoder.s0,{outChannels:16,kernel:3,stride:1,padding:1}),this.s1b0=new T(t,this.s0.output,e.encoder.s1[0],{inChannels:16,midChannels:96,outChannels:24,kernel:3,stride:2,padding:"same"}),this.s1b1=new T(t,this.s1b0.output,e.encoder.s1[1],{inChannels:24,midChannels:144,outChannels:24,kernel:3,stride:1,padding:1}),this.s2b0=new T(t,this.s1b1.output,e.encoder.s2[0],{inChannels:24,midChannels:144,outChannels:40,kernel:5,stride:2,padding:"same"}),this.s2b1=new T(t,this.s2b0.output,e.encoder.s2[1],{inChannels:40,midChannels:240,outChannels:40,kernel:5,stride:1,padding:2}),this.s3b0=new T(t,this.s2b1.output,e.encoder.s3[0],{inChannels:40,midChannels:240,outChannels:80,kernel:3,stride:2,padding:"same"}),this.s3b1=new T(t,this.s3b0.output,e.encoder.s3[1],{inChannels:80,midChannels:480,outChannels:80,kernel:3,stride:1,padding:1}),this.s3b2=new T(t,this.s3b1.output,e.encoder.s3[2],{inChannels:80,midChannels:480,outChannels:80,kernel:3,stride:1,padding:1}),this.s4b0=new T(t,this.s3b2.output,e.encoder.s4[0],{inChannels:80,midChannels:480,outChannels:112,kernel:5,stride:1,padding:2}),this.s4b1=new T(t,this.s4b0.output,e.encoder.s4[1],{inChannels:112,midChannels:672,outChannels:112,kernel:5,stride:1,padding:2}),this.s4b2=new T(t,this.s4b1.output,e.encoder.s4[2],{inChannels:112,midChannels:672,outChannels:112,kernel:5,stride:1,padding:2}),this.s5b0=new T(t,this.s4b2.output,e.encoder.s5[0],{inChannels:112,midChannels:672,outChannels:192,kernel:5,stride:2,padding:"same"}),this.s5b1=new T(t,this.s5b0.output,e.encoder.s5[1],{inChannels:192,midChannels:1152,outChannels:192,kernel:5,stride:1,padding:2}),this.s5b2=new T(t,this.s5b1.output,e.encoder.s5[2],{inChannels:192,midChannels:1152,outChannels:192,kernel:5,stride:1,padding:2}),this.s5b3=new T(t,this.s5b2.output,e.encoder.s5[3],{inChannels:192,midChannels:1152,outChannels:192,kernel:5,stride:1,padding:2}),this.s6b0=new T(t,this.s5b3.output,e.encoder.s6[0],{inChannels:192,midChannels:1152,outChannels:320,kernel:3,stride:1,padding:1}),this.bottleneck=t.ops.Conv2d(this.s6b0.output,e.bottleneck,{outChannels:128,kernel:1,stride:1,padding:0,activation:"relu6"}),this.dec0=new E(t,this.bottleneck.output,this.s4b2.output,e.decoder.blocks[0],{outChannels:64}),this.dec1=new E(t,this.dec0.output,this.s2b1.output,e.decoder.blocks[1],{outChannels:32}),this.dec2=new E(t,this.dec1.output,this.s1b1.output,e.decoder.blocks[2],{outChannels:16}),this.finalUp=t.ops.UpsampleConv1x1(this.dec2.output,e.decoder.finalUpsample,{outH:this.dec2.output.h*2,outW:this.dec2.output.w*2,outChannels:16,activation:"relu6"}),this.featLowRes=this.finalUp.output,this.encoderTaps=[this.s1b1.output,this.s2b1.output,this.s4b2.output,this.s6b0.output],this.outConv=t.ops.Conv2d(this.finalUp.output,e.decoder.outputConv,{outChannels:4,kernel:1,stride:1,padding:0,activation:"none"}),this.alpha=t.ops.UpsampleSigmoid(this.outConv.output,{outH:this.outConv.output.h*2,outW:this.outConv.output.w*2}),this.output=this.alpha.output}run(){this.stem.run(),this.s0.run(),this.s1b0.run(),this.s1b1.run(),this.s2b0.run(),this.s2b1.run(),this.s3b0.run(),this.s3b1.run(),this.s3b2.run(),this.s4b0.run(),this.s4b1.run(),this.s4b2.run(),this.s5b0.run(),this.s5b1.run(),this.s5b2.run(),this.s5b3.run(),this.s6b0.run(),this.bottleneck.run(),this.dec0.run(),this.dec1.run(),this.dec2.run(),this.finalUp.run(),this.outConv.run(),this.alpha.run()}};var mr=[[{in:24,mid:144,out:32,k:3,s:2},{in:32,mid:192,out:32,k:3,s:1},{in:32,mid:192,out:32,k:3,s:1}],[{in:32,mid:192,out:48,k:5,s:2},{in:48,mid:288,out:48,k:5,s:1},{in:48,mid:288,out:48,k:5,s:1}],[{in:48,mid:288,out:96,k:3,s:2},{in:96,mid:576,out:96,k:3,s:1},{in:96,mid:576,out:96,k:3,s:1},{in:96,mid:576,out:96,k:3,s:1},{in:96,mid:576,out:96,k:3,s:1}],[{in:96,mid:576,out:136,k:5,s:1},{in:136,mid:816,out:136,k:5,s:1},{in:136,mid:816,out:136,k:5,s:1},{in:136,mid:816,out:136,k:5,s:1},{in:136,mid:816,out:136,k:5,s:1}],[{in:136,mid:816,out:232,k:5,s:2},{in:232,mid:1392,out:232,k:5,s:1},{in:232,mid:1392,out:232,k:5,s:1},{in:232,mid:1392,out:232,k:5,s:1},{in:232,mid:1392,out:232,k:5,s:1},{in:232,mid:1392,out:232,k:5,s:1}],[{in:232,mid:1392,out:384,k:3,s:1}]],jt=class{constructor(t,a,e){o(this,"output");o(this,"featLowRes");o(this,"encoderTaps");o(this,"stem");o(this,"s0");o(this,"stages");o(this,"bottleneck");o(this,"dec0");o(this,"dec1");o(this,"dec2");o(this,"finalUp");o(this,"outConv");o(this,"alpha");this.stem=t.ops.Conv2d(a,e.encoder.stem,{outChannels:32,kernel:3,stride:2,padding:"same",activation:"relu6"}),this.s0=new K(t,this.stem.output,e.encoder.s0,{outChannels:24,kernel:3,stride:1,padding:1});let i=[e.encoder.s1,e.encoder.s2,e.encoder.s3,e.encoder.s4,e.encoder.s5,e.encoder.s6];this.stages=[];let r=this.s0.output;for(let f=0;f<mr.length;f++){let g=[];for(let v=0;v<mr[f].length;v++){let _=mr[f][v],x=new T(t,r,i[f][v],{inChannels:_.in,midChannels:_.mid,outChannels:_.out,kernel:_.k,stride:_.s,padding:_.s===2?"same":(_.k-1)/2});g.push(x),r=x.output}this.stages.push(g)}let s=f=>this.stages[f][this.stages[f].length-1].output,n=s(0),p=s(1),c=s(3),l=s(5);this.bottleneck=t.ops.Conv2d(l,e.bottleneck,{outChannels:256,kernel:1,stride:1,padding:0,activation:"relu6"}),this.dec0=new E(t,this.bottleneck.output,c,e.decoder.blocks[0],{outChannels:128}),this.dec1=new E(t,this.dec0.output,p,e.decoder.blocks[1],{outChannels:64}),this.dec2=new E(t,this.dec1.output,n,e.decoder.blocks[2],{outChannels:32}),this.finalUp=t.ops.UpsampleConv1x1(this.dec2.output,e.decoder.finalUpsample,{outH:this.dec2.output.h*2,outW:this.dec2.output.w*2,outChannels:32,activation:"relu6"}),this.featLowRes=this.finalUp.output,this.encoderTaps=[n,p,c,l],this.outConv=t.ops.Conv2d(this.finalUp.output,e.decoder.outputConv,{outChannels:4,kernel:1,stride:1,padding:0,activation:"none"}),this.alpha=t.ops.UpsampleSigmoid(this.outConv.output,{outH:this.outConv.output.h*2,outW:this.outConv.output.w*2}),this.output=this.alpha.output}run(){this.stem.run(),this.s0.run();for(let t of this.stages)for(let a of t)a.run();this.bottleneck.run(),this.dec0.run(),this.dec1.run(),this.dec2.run(),this.finalUp.run(),this.outConv.run(),this.alpha.run()}};var Xa=Vt,ja=Xt,Rn=jt,In={xs:{base:Xa,wrapper:{variant:"B",cHigh:4,cLow:4,cUp:2},canvasRes:{w:384,h:240},baseRes:{w:128,h:80},flowFuseStem:!0},small:{base:Xa,wrapper:{variant:"A",cHigh:4,cLow:4,cUp:2},canvasRes:{w:384,h:224},baseRes:{w:192,h:112}},medium:{base:ja,wrapper:{variant:"A",cHigh:4,cLow:4,cUp:2},canvasRes:{w:512,h:320},baseRes:{w:256,h:160}},large:{base:ja,wrapper:{variant:"D",cHigh:4,cLow:4,cUp:2},canvasRes:{w:640,h:400},baseRes:{w:256,h:160}},xl:{base:Rn,wrapper:{variant:"E",cHigh:4,cLow:4,cUp:2},canvasRes:{w:1280,h:768},baseRes:{w:320,h:192}}};var Mn=[5,5,3,3],zn=[2,2,1,1];function qt(u,t,a,e){if(t.h===a.h&&t.w===a.w)return t;let i=u.ops.Crop(t,{outH:a.h,outW:a.w});return e.push(i),i.output}var dr=class{constructor(t,a,e,i,r,s=16,n={}){o(this,"backend",t);o(this,"inputs");o(this,"output");o(this,"steps");this.inputs=[a,e,...i,...n.halfTap?[n.halfTap]:[]];let p=[],c=t.ops.ChannelConcat(a,e);p.push(c);let l=t.ops.Conv2d(c.output,r.stem,{outChannels:s,kernel:7,stride:2,padding:3,activation:"relu6"});p.push(l);let f=[],g=l.output;if(n.fuseStem&&n.halfTap){let b=qt(t,n.halfTap,l.output,p),y=t.ops.ChannelConcat(l.output,b);p.push(y),f.push(y.output),g=y.output}for(let b=0;b<i.length;b++){let y=t.ops.Conv2d(g,r.stages[b],{outChannels:s,kernel:Mn[b],stride:2,padding:zn[b],activation:"relu6"});p.push(y);let U=qt(t,i[b],y.output,p),B=t.ops.ChannelConcat(y.output,U);p.push(B),f.push(B.output),g=B.output}let v=t.ops.Conv2d(f[f.length-1],r.predictBot,{outChannels:4,kernel:3,stride:1,padding:1,activation:"none"});p.push(v);let _=v.output,x=f[f.length-1];for(let b=0;b<f.length-1;b++){let y=f.length-2-b,U=t.ops.BilinearUpsample(x,{outH:x.h*2,outW:x.w*2}),B=t.ops.Conv2d(U.output,r.deconv[b],{outChannels:s,kernel:3,stride:1,padding:1,activation:"relu6"}),N=t.ops.BilinearUpsample(_,{outH:_.h*2,outW:_.w*2});p.push(U,B,N);let V=qt(t,B.output,f[y],p),Y=qt(t,N.output,f[y],p),Q=t.ops.ChannelConcat(f[y],V),F=t.ops.ChannelConcat(Q.output,Y);p.push(Q,F);let A=t.ops.Conv2d(F.output,r.predict[b],{outChannels:4,kernel:3,stride:1,padding:1,activation:"none"});p.push(A),_=A.output,x=F.output}this.output=_,this.steps=p}run(){I(this.backend,()=>{for(let t of this.steps)t.run()})}};var $t=class{constructor(t,a,e,i){o(this,"op");this.op=t.ops.BilinearUpsample(a,{outH:e,outW:i})}get output(){return this.op.output}run(){this.op.run()}};var Kt=class{constructor(t,a,e,i){o(this,"op");this.op=t.ops.BicubicUpsample(a,{outH:e,outW:i})}get output(){return this.op.output}run(){this.op.run()}};var Yt=class{constructor(t,a,e,i,r="main"){o(this,"presenter");this.presenter=t.presenters.CompositeSolid(a,e,i,r)}run(){this.presenter.run()}};var Qt=class{constructor(t,a,e,i,r="main"){o(this,"presenter");this.presenter=t.presenters.CompositeImage(a,e,i,r)}run(){this.presenter.run()}};var Jt=class{constructor(t,a,e){o(this,"downs",[]);o(this,"ups",[]);let i=Hn(e),r=a;for(let s=0;s<i;s++){let n=t.ops.BilinearUpsample(r,{outH:Math.max(1,Math.floor(r.h/2)),outW:Math.max(1,Math.floor(r.w/2))});this.downs.push(n),r=n.output}for(let s=i-1;s>=1;s--){let n=this.downs[s-1].output,p=t.ops.BilinearUpsample(r,{outH:n.h,outW:n.w});this.ups.push(p),r=p.output}}get output(){return this.ups.length>0?this.ups[this.ups.length-1].output:this.downs[0].output}run(){for(let t of this.downs)t.run();for(let t of this.ups)t.run()}};function Hn(u){let t=Math.max(1,3*u);return Math.max(2,Math.min(6,Math.round(Math.log2(t))))}var Nn=.05,Zt=class{constructor(t,a,e,i,r="main"){o(this,"blur");o(this,"presenter");i<=Nn?(this.blur=null,this.presenter=t.presenters.CompositeImage(a,e,a,r)):(this.blur=new Jt(t,a,i),this.presenter=t.presenters.CompositeImageBilinear(a,e,this.blur.output,r))}run(){this.blur?.run(),this.presenter.run()}};var er=class{constructor(t,a,e,i="main"){o(this,"presenter");this.presenter=t.presenters.CompositeTransparent(a,e,i)}run(){this.presenter.run()}};var tr=class{constructor(t,a,e="main"){o(this,"presenter");this.presenter=t.presenters.CompositeMatte(a,e)}run(){this.presenter.run()}};var hr=class{constructor(t){o(this,"backend",t);o(this,"displayInput");o(this,"image");o(this,"network",null);o(this,"networkInput",null);o(this,"upscaler",null);o(this,"upscalerMode","bilinear");o(this,"bgConfig",{mode:"solid",color:[0,0,0]});o(this,"effectChain",[]);o(this,"viewRect",null);o(this,"viewFg",null);o(this,"viewAlpha",null);o(this,"displayDirty",!1);o(this,"compositors",new Map);let a=t.canvas;this.displayInput=t.ops.Input(a.height,a.width),this.image=this.displayInput.output}attachNetwork(t,a,e){this.network=t,this.networkInput=a,this.upscalerMode=e.upscaler,this.bgConfig=e.background,this.upscaler=this.makeUpscaler(),this.rebuildView(),this.compositors.clear()}hasNetwork(){return this.network!==null}setSource(t,a){this.networkInput?.setSource(t,a),this.displayInput.setSource(t,a),this.displayDirty=!0}setUpscaler(t){t!==this.upscalerMode&&(this.upscalerMode=t,this.network&&(this.upscaler=this.makeUpscaler(),this.rebuildView(),this.compositors.clear()))}setBackground(t){this.bgConfig=t}get displayImage(){return this.image}fgImage(){return this.viewFg?this.viewFg.output:this.chainTail()}chainTail(){return this.effectChain.length?this.effectChain[this.effectChain.length-1].output:this.image}alphaImage(){if(!this.upscaler)throw new Error("RenderOp.alphaImage called before attachNetwork");return this.viewAlpha?this.viewAlpha.output:this.upscaler.output}setViewTransform(t){this.viewRect=t,this.rebuildView(),this.compositors.clear()}rebuildView(){this.viewFg=null,this.viewAlpha=null,this.viewRect&&(this.viewFg=this.backend.ops.Reframe(this.chainTail(),this.viewRect),this.upscaler&&(this.viewAlpha=this.backend.ops.Reframe(this.upscaler.output,this.viewRect)))}setEffectChain(t){this.effectChain=t,this.rebuildView(),this.compositors.clear()}runEffects(){for(let t of this.effectChain)t.run();this.viewFg?.run(),this.viewAlpha?.run()}run(){I(this.backend,()=>{this.runModel(),this.runDisplay()})}runDisplay(){I(this.backend,()=>{this.refreshDisplayInput(),this.runEffects(),this.compositeMain("effect")})}runFgPassthrough(){I(this.backend,()=>{this.refreshDisplayInput(),this.runEffects(),this.compositeMain("fg")})}runPassthrough(){I(this.backend,()=>{this.refreshDisplayInput(),this.compositeMain("raw")})}compositeMain(t){let a=t==="effect"?this.bgConfig:t==="fg"?{mode:"fg-passthrough"}:{mode:"passthrough"};this.compositeTo("main",a)}refreshDisplayInput(){this.displayDirty&&(this.displayInput.run(),this.displayDirty=!1)}compositeTo(t,a){let e=this.compositors.get(t);if(e&&Vn(e.spec,a)){e.handle.run();return}let i=this.buildCompositor(t,a);this.compositors.set(t,{spec:a,handle:i}),i.run()}applyAlpha(t){if(!this.network||!this.upscaler)throw new Error("RenderOp.applyAlpha called before attachNetwork");I(this.backend,()=>{this.backend.copyTensor(t,this.network.output),this.upscaler.run()})}runModel(){if(!this.network||!this.networkInput||!this.upscaler)throw new Error("RenderOp.runModel called before attachNetwork");let{networkInput:t,network:a,upscaler:e}=this;I(this.backend,()=>{t.run(),a.run(),e.run()})}makeUpscaler(){if(!this.network)throw new Error("makeUpscaler called with no network");let{backend:t,network:a,image:e}=this;return this.upscalerMode==="bicubic"?new Kt(t,a.output,e.h,e.w):new $t(t,a.output,e.h,e.w)}buildCompositor(t,a){let{backend:e,image:i}=this;if(a.mode==="passthrough")return e.presenters.CompositePassthrough(i,t);let r=this.fgImage();if(a.mode==="fg-passthrough")return e.presenters.CompositePassthrough(r,t);if(!this.upscaler)throw new Error("RenderOp.compositeTo (effect spec) called before attachNetwork");let s=this.alphaImage();switch(a.mode){case"solid":return new Yt(e,r,s,a.color,t);case"image":return new Qt(e,r,s,a.image,t);case"blur":return new Zt(e,r,s,a.sigma,t);case"transparent":return new er(e,r,s,t);case"matte":return new tr(e,s,t)}}};function Vn(u,t){if(u.mode!==t.mode)return!1;switch(t.mode){case"passthrough":return!0;case"fg-passthrough":return!0;case"transparent":return!0;case"matte":return!0;case"solid":{let a=u.color;return a[0]===t.color[0]&&a[1]===t.color[1]&&a[2]===t.color[2]}case"blur":return u.sigma===t.sigma;case"image":return u.image===t.image}}var Xn=u=>typeof u=="object"&&u!==null&&typeof u.offset=="number"&&typeof u.length=="number";function jn(u){if(u.byteLength<4)throw new Error("weights buffer too small");let t=new DataView(u,0,4).getUint32(0,!0),a=4+t;if(u.byteLength<a)throw new Error("weights buffer truncated (header)");let e=new Uint8Array(u,4,t),i=JSON.parse(new TextDecoder().decode(e)),r=i.__dtype__??"f32",s=r==="f16"?2:4;if(a%s!==0)throw new Error(`payload not ${s}-byte aligned (header=${t})`);let n=(u.byteLength-a)/s,p=c=>{if(Xn(c)){let{offset:l,length:f}=c;if(l+f>n)throw new Error(`array ref out of range: offset=${l} length=${f}`);let g=a+l*s;return r==="f16"?new Uint16Array(u,g,f):new Float32Array(u,g,f)}if(Array.isArray(c))return c.map(p);if(typeof c=="object"&&c!==null){let l={};for(let f of Object.keys(c))f!=="__dtype__"&&(l[f]=p(c[f]));return l}return c};return p(i)}var qn="https://cdn.longpipe.dev/models/v/0.0.5/";var J0=Object.freeze({upstream:"https://github.com/sb2702/longpipe",commit:"41c6aebf4f9b542c958c1cf97d89e83cb79445ab",version:"0.0.29",weightsRelease:"v0.0.5"});export{qn as DEFAULT_WEIGHTS_BASE_URL,Ye as IDENTITY_ORIENTATION,J0 as LONGPIPE_VENDOR,dr as OpticalFlowNet,hr as RenderOp,In as TIER_CONFIG,fr as TierModel,lr as WebGLBackend,nr as WebGPUBackend,Ws as applyUvMatrix,Us as frameResidualOrientation,No as isIdentity,jn as loadWeightsFromBinary,Ps as normalizeRotation,se as orientationUvMatrix,I as runBatched,ir as sameOrientation,Gs as tagFrameOrientation,Cs as uprightSize};
