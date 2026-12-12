// Disc blur: 24 taps on a golden-angle spiral. radius is a fraction of the layer width. SRC(uv) samples the layer; ASPECT makes the disc round.
vec4 FX(vec4 c, vec2 uv) {
  if (P_radius <= 0.0) return c;
  vec4 acc = c;
  for (int i = 1; i <= 24; i++) {
    float f = float(i) / 24.0, a = float(i) * 2.39996323;
    acc += SRC(uv + vec2(cos(a), sin(a) * ASPECT) * sqrt(f) * P_radius);
  }
  return acc / 25.0;
}
