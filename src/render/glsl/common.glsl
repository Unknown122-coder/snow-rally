// Shared by every surface: values from the game, noise, shade under cars, haze.
// DARKA, DARKB, PINA and PINB are metres along the road, defined in material.js.
uniform float wa;
uniform mat4 cars[4];
// how much sky a car takes away from the ground under and beside it
float bandK(float s, float a, float b, float w) {
  return smoothstep(a - w, a + w, s) * (1.0 - smoothstep(b - w, b + w, s));
}
float darkK(float s) {
  return bandK(s, DARKA, DARKB, 26.0);
}
float under(vec3 w) {
  float o = 1.0;
  for (int i = 0; i < 4; i++) {
    vec3 l = (cars[i] * vec4(w, 1.0)).xyz;
    if (abs(l.x) > 3.0 || abs(l.z) > 4.5) continue;
    float hi = exp(-max(-l.y - 0.10, 0.0) * 3.2);
    vec2 q = max(abs(l.xz) - vec2(0.62, 1.70), 0.0);
    float body = exp(-dot(q, q) * 5.5) * hi, wh = 0.0;
    for (int k = 0; k < 4; k++) {
      vec2 c = l.xz - vec2(k < 2 ? 0.805 : -0.805, (k == 0 || k == 2) ? 1.23 : -1.27);
      c.x /= 0.13;
      c.y /= 0.20;
      wh = max(wh, exp(-dot(c, c) * 0.9));
    }
    o *= (1.0 - 0.80 * body) * (1.0 - 0.75 * wh * hi * hi);
  }
  return o;
}
uniform float n[13];
uniform vec3 sunD, sunC, hazeA, hazeB;
uniform float haze, time;
uniform sampler2D tSnow, tTrackN, tTrackM, tRockC, tRockN, tIce, tMount;
varying vec3 vW;
varying vec3 vNW;
float h21(vec2 p) {
  p = mod(p, 1024.0);
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fb(vec2 p) {
  return 0.5 * vn(p) + 0.27 * vn(p * 2.13 + 7.1) + 0.15 * vn(p * 4.7 + 3.3) + 0.08 * vn(p * 9.7 + 1.7);
}
vec3 air(vec3 c, vec3 w) {
  vec3 r = w - cameraPosition;
  float l = length(r);
  vec3 v = r / max(l, 1e-3);
  float k = 1.0 - exp(-l * 0.000030 * haze - pow(l * 0.000135 * haze, 1.4));
  float s = pow(max(dot(v, sunD), 0.0), 6.0);
  return mix(c, mix(hazeA, hazeB, clamp(s, 0.0, 1.0)), clamp(k, 0.0, 1.0) * n[5]);
}
