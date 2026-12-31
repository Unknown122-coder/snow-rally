// Light in thin fog: headlight cones, and sun where its shadow map says it gets through.
uniform float fr, gy, dk0, dk1, hasS;
uniform vec4 lp[8], ld[8];
uniform vec3 sunD, sunC;
uniform mat4 SM;
uniform highp sampler2DShadow sh;
float lit(vec3 q) {
  if (hasS < 0.5) return 1.0;
  vec4 c = SM * vec4(q, 1.0);
  vec3 u = c.xyz / c.w;
  if (u.x < 0.01 || u.x > 0.99 || u.y < 0.01 || u.y > 0.99 || u.z > 1.0) return 1.0;
  return texture(sh, vec3(u.xy, u.z - 0.0006));
}
void main() {
  vec3 p = wpos(uv_), v = p - eye;
  float L = length(v);
  v /= L;
  L = min(L, 95.0);
  float j = fract(ign(gl_FragCoord.xy) + fr * 0.6180340), T = 1.0;
  vec3 s = vec3(0.0);
  float pr = 0.0;
  float back = pow(max(dot(v, sunD), 0.0), 8.0);
  for (int i = 0; i < 11; i++) {
    float f = (float(i) + j) / 11.0, z = L * f * f, dz = z - pr;
    pr = z;
    vec3 q = eye + v * z;
    float hgt = max(q.y - gy, 0.0),
      nn = vn(q.xz * 0.16 + q.y * 0.22) * 0.65 + vn(q.xz * 0.55 - q.y * 0.4) * 0.35,
      dk = smoothstep(dk0 - 30.0, dk0 + 30.0, -q.z) * (1.0 - smoothstep(dk1 - 20.0, dk1 + 30.0, -q.z)),
      den = mix(0.0075, 0.0165, dk) * exp(-hgt * mix(0.16, 0.11, dk)) * (0.35 + 1.35 * nn);
    vec3 li = mix(vec3(0.22, 0.28, 0.40), vec3(0.030, 0.046, 0.075), dk) + sunC * vec3(0.040, 0.044, 0.050) * (0.22 + 2.2 * back) * lit(q) * mix(1.0, 0.04, dk);
    for (int k = 0; k < 4; k++) {
      if (lp[k].w <= 0.0) continue;
      vec3 r = q - lp[k].xyz;
      float d2 = dot(r, r), d1 = sqrt(d2), c = dot(r / d1, ld[k].xyz);
      li += vec3(1.0, 0.79, 0.60) * lp[k].w * (1.0 + 4.6 * dk) * (0.16 * smoothstep(0.955, 0.99, c) + 1.5 * smoothstep(0.9885, 0.9985, c)) / (1.6 + d1 * mix(0.9, 0.50, dk) + d2 * mix(0.22, 0.012, dk)) * (0.25 + 0.75 * smoothstep(0.0, 2.5, d1));
    }
    s += T * li * den * dz;
    T *= exp(-den * dz * 0.85);
  }
  gl_FragColor = vec4(s, T);
}
