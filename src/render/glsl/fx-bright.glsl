// Keeps only the bright parts, for the glow.
uniform sampler2D t;
uniform float th;
void main() {
  vec3 c = texture2D(t, uv_).rgb;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * (th > 0.0 ? smoothstep(th, th * 2.2, l) : 1.0), 1.0);
}
