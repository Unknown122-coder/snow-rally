// Ambient occlusion at half size: a small radius and a wide one.
uniform vec2 px;
uniform float fr, k, nw;
void main() {
  vec2 uc = (floor(uv_ / px + 0.25) + 0.5) * px;
  float z = texture2D(tD, uc).x;
  if (z >= 0.99999) {
    gl_FragColor = vec4(1.0);
    return;
  }
  vec3 p = wpos(uc), dx1 = wpos(uc + vec2(px.x, 0)) - p, dx2 = p - wpos(uc - vec2(px.x, 0)),
    dy1 = wpos(uc + vec2(0, px.y)) - p, dy2 = p - wpos(uc - vec2(0, px.y));
  vec3 nn = normalize(cross(dot(dx1, dx1) < dot(dx2, dx2) ? dx1 : dx2, dot(dy1, dy1) < dot(dy2, dy2) ? dy1 : dy2));
  float dist = length(p - eye), s = 0.0, w = 0.0;
  float B_ = mix(0.07, 0.30, nw), Bk = mix(1.0, 1.4286, nw);
  float a0 = fract(ign(gl_FragCoord.xy) + fr * 0.6180340) * 6.2831853,
    j = fract(h21(gl_FragCoord.xy * 0.731 + 3.7) + fr * 0.7548777);
  for (int q = 0; q < 2; q++) {
    float R = q == 0 ? 0.42 : 2.2, rp = min(R / dist * 1.15, 0.16);
    for (int i = 0; i < 5; i++) {
      float f = (float(i) + j) / 5.0, a = a0 + float(i) * 2.39996 + float(q) * 1.3;
      vec2 o = vec2(cos(a), sin(a)) * f * rp * vec2(px.x / px.y, 1.0);
      vec3 v = wpos(uc + o) - p;
      float l2 = dot(v, v), fall = max(1.0 - l2 / (R * R), 0.0);
      s += max((dot(v, nn) - 0.05) / sqrt(l2 + 1e-5) - B_, 0.0) * Bk * fall * (q == 0 ? 1.45 : 1.08);
      w += 1.0;
    }
  }
  float o = clamp(1.0 - s / w * 3.1, 0.0, 1.0);
  gl_FragColor = vec4(mix(o, 1.0, smoothstep(60.0, 140.0, dist)), dist, 0.0, 1.0);
}
