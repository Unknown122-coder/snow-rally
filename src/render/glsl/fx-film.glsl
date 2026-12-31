// The last step: glow, exposure, film curve, colour, grain, and conversion to sRGB.
uniform sampler2D t, b0, b1, b2, b3, b4;
uniform float n[13], seed, ex;
uniform vec2 px;
vec3 film(vec3 x) {
  x *= 0.78;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 srgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec2 c = uv_ - 0.5;
  float r2 = dot(c, c);
  vec3 x = texture2D(t, uv_).rgb;
  if (n[12] > 0.0) {
    vec2 ca = c * r2 * 0.006 * n[12];
    x.r = texture2D(t, uv_ + ca).r;
    x.b = texture2D(t, uv_ - ca).b;
  }
  vec3 b = texture2D(b0, uv_).rgb * 0.30 + texture2D(b1, uv_).rgb * 0.26 + texture2D(b2, uv_).rgb * 0.20 + texture2D(b3, uv_).rgb * 0.14 + texture2D(b4, uv_).rgb * 0.10;
  x += b * 0.55 * n[12];
  x *= ex;
  x = mix(x, x * vec3(1.01, 1.015, 0.965), n[5]);
  vec3 plain = x / (1.0 + max(x - 0.75, 0.0) * 0.9);
  vec3 g = film(x * (1.0 - 0.42 * smoothstep(0.10, 0.60, r2)));
  float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  g = mix(vec3(l), g, 1.10);
  g += (vec3(-0.014, 0.000, 0.016) * (1.0 - smoothstep(0.0, 0.45, l)) + vec3(0.028, 0.006, -0.026) * smoothstep(0.35, 0.95, l));
  g = mix(g, g * g * (3.0 - 2.0 * g), 0.34);
  vec3 o = srgb(mix(plain, g, n[12]));
  float gn = h21(floor(gl_FragCoord.xy) * 0.01373 + fract(seed * 0.6180) * 3.1 + 0.37) + h21(floor(gl_FragCoord.yx) * 0.01171 + fract(seed * 0.7548) * 2.7 + 0.11) - 1.0;
  o += gn * 0.028 * n[12] * (1.0 - 0.6 * l);
  gl_FragColor = vec4(o, 1.0);
}
