vec4 FX(vec4 c, vec2 uv) {
  vec3 rgb = c.rgb + P_brightness;
  rgb = (rgb - 0.5) * P_contrast + 0.5;
  float l = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  rgb = mix(vec3(l), rgb, P_saturation);
  return vec4(clamp(rgb, 0.0, 1.0), c.a);
}
