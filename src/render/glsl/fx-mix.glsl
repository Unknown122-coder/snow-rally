// Puts shade and fog onto the picture, and marks which pixels belong to which car.
uniform sampler2D t, a, v;
uniform float n[13];
uniform vec3 me;
uniform mat4 cars[4];
void main() {
  vec3 c = texture2D(t, uv_).rgb;
  float z = texture2D(tD, uv_).x;
  vec3 wp = wpos(uv_);
  float far = z > 0.999995 ? 6000.0 + 9000.0 * max(normalize(wp - eye).y, 0.0) : length((wp - me).xz) + 0.6 * max(wp.y - me.y - 3.0, 0.0);
  if (z < 0.999995) {
    float pk = max(0.0, min(c.r, c.b * 1.05) - c.g) * n[5];
    c.r -= 0.85 * pk;
    c.b -= 0.30 * pk;
    c.g += 0.10 * pk;
    float lu = dot(c, vec3(0.25, 0.65, 0.10)),
      vi = smoothstep(0.05, 0.42, (c.b - c.r) / max(c.b, 1e-4)) * n[5];
    c = mix(c, lu * vec3(0.80, 0.985, 1.20), 0.50 * vi);
  }
  float oc = clamp(1.0 - texture2D(a, uv_).r, 0.0, 1.0);
  oc = oc * oc / (oc + 0.18) * 1.18;
  float o = 1.0 - oc * n[4];
  c *= mix(vec3(o), vec3(1.0), 0.0) * mix(vec3(1.0), mix(vec3(0.90, 0.95, 1.06), vec3(1.0), o), n[4]);
  vec4 f = texture2D(v, uv_);
  c = mix(c, c * f.a + f.rgb, n[10]);
  float isCar = 0.0;
  if (far < 120.0) for (int i = 0; i < 4; i++) {
    vec3 l = (cars[i] * vec4(wp, 1.0)).xyz;
    if (abs(l.x) < 1.0 && l.y > 0.05 && l.y < 1.95 && abs(l.z) < 2.12) isCar = float(i + 1);
  }
  gl_FragColor = vec4(min(c, vec3(60.0)), log2(far + 1.0) + 100.0 * isCar);
}
