// Motion blur along the way each point moved since the last picture.
uniform sampler2D t;
uniform float fr, amt;
uniform mat4 cars[4], cwp[4];
void main() {
  vec3 p = wpos(uv_), q = p;
  vec4 c0 = texture2D(t, uv_);
  float me = floor(c0.a / 100.0);
  if (me > 0.5) {
    for (int i = 0; i < 4; i++) if (float(i + 1) == me) q = (cwp[i] * (cars[i] * vec4(p, 1.0))).xyz;
  }
  vec4 c = VP * vec4(p, 1.0), o = pVP * vec4(q, 1.0);
  vec2 vel = (c.xy / c.w - o.xy / o.w) * 0.5 * amt;
  float m = length(vel);
  vel *= min(1.0, 0.085 / max(m, 1e-5));
  vec3 s = vec3(0.0);
  float w = 0.0, j = fract(ign(gl_FragCoord.xy) + fr * 0.6180340);
  for (int i = 0; i < 9; i++) {
    vec2 u = uv_ - vel * ((float(i) + j) / 9.0 - 0.5);
    vec4 cu = texelFetch(t, ivec2(clamp(u, 0.0, 0.9999) * vec2(textureSize(t, 0))), 0);
    float it = floor(cu.a / 100.0), g = it > 0.5 && it != me ? 0.0 : 1.0;
    s += cu.rgb * g;
    w += g;
  }
  gl_FragColor = vec4(w > 0.5 ? s / w : c0.rgb, mod(c0.a, 100.0));
}
