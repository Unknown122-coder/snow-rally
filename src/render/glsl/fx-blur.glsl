// Blur in one direction. With sharp on, it does not blur across edges.
uniform sampler2D t;
uniform vec2 d;
uniform float sharp;
void main() {
  vec4 c = texture2D(t, uv_);
  float z = c.a > 0.99 && sharp > 0.5 ? c.g : 0.0;
  vec4 s = c * 0.24;
  float w = 0.24;
  for (int i = 1; i < 5; i++) {
    float g = exp(-float(i * i) / 9.0) * 0.24;
    for (int k = -1; k < 2; k += 2) {
      vec4 q = texture2D(t, uv_ + d * float(i * k));
      float ww = sharp > 0.5 ? g * exp(-abs(q.g - z) * 3.0 / (1.0 + z * 0.12)) : g;
      s += q * ww;
      w += ww;
    }
  }
  gl_FragColor = s / w;
}
