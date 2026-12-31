// Wheel spray: b.w is the kind of flake (0 powder, 1 flake, 2 lump).
varying vec2 vU;
varying vec4 vB;
varying vec3 vW;
uniform vec3 sunD, sunC, lampP, lampD;
uniform float n[13], dim, lampK;
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 q = vU * 2.0 - 1.0;
  float r = length(q);
  vec3 v = normalize(vW - cameraPosition);
  float back = pow(max(dot(v, sunD), 0.0), 5.0);
  vec3 amb = vec3(0.60, 0.70, 0.86) * dim, su = vec3(3.2, 2.7, 2.3) * dim;
  vec3 lr = vW - lampP;
  float ld = length(lr);
  vec3 lamp = vec3(1.0, 0.86, 0.66) * lampK * smoothstep(0.86, 0.97, dot(lr / ld, lampD)) / (1.0 + 0.05 * ld * ld);
  if (vB.w > 1.5) {
    float e = 0.80 + 0.25 * vn(vU * 4.0 + vB.z * 19.0);
    float a = smoothstep(e, e - 0.18, r);
    vec3 nn = normalize(vec3(q, sqrt(max(1.0 - r * r, 0.05))));
    float up = 0.5 + 0.5 * nn.y, rim = pow(r, 3.0) * back;
    gl_FragColor = vec4((amb * (0.45 + 0.9 * up) + su * (0.10 + 1.0 * rim) + lamp) * (0.75 + 0.4 * vn(vU * 9.0 + vB.z)), a * vB.x);
    return;
  }
  if (vB.w > 0.5) {
    float a = smoothstep(1.0, 0.45, r) * vB.x;
    gl_FragColor = vec4(amb * 1.25 + su * (0.12 + 0.9 * back) + lamp, a);
    return;
  }
  float body = vn(vU * 2.6 + vB.z * 31.0) * 0.6 + vn(vU * 6.0 + vB.z * 17.0) * 0.4,
    grain = smoothstep(0.52, 0.86, vn(vU * 34.0 + vB.z * 7.0) * 0.65 + 0.35 * vn(vU * 71.0 + vB.z * 3.0)),
    a = smoothstep(1.0, 0.30, r + (body - 0.5) * 1.3) * smoothstep(0.32, 0.70, body + 0.15 * (1.0 - r));
  a *= (0.16 + 1.25 * grain) * vB.x;
  gl_FragColor = vec4(amb * (0.85 + 0.6 * body) + su * (0.12 + 0.85 * back) * (0.4 + 0.9 * body) + lamp, clamp(a, 0.0, 1.0));
}
