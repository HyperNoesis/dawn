struct P { amount: f32 }; @group(0) @binding(0) var tex: texture_2d<f32>; @group(0) @binding(1) var smp: sampler; @group(0) @binding(2) var<uniform> p: P;
@fragment fn main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> { let s = p.amount * 0.02;
  return vec4<f32>(textureSample(tex, smp, uv + vec2<f32>(s, 0.0)).r, textureSample(tex, smp, uv).g, textureSample(tex, smp, uv - vec2<f32>(s, 0.0)).b, textureSample(tex, smp, uv).a); }
