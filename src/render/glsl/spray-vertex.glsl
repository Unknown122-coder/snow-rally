// Wheel spray: turns one point per flake into a small plane facing the camera.
attribute vec4 a, b;
attribute vec3 c;
varying vec2 vU;
varying vec4 vB;
varying vec3 vW;
void main() {
  vU = uv;
  vB = b;
  vec4 p = viewMatrix * vec4(a.xyz, 1.0);
  vec2 q = position.xy;
  if (b.w > 0.5 && b.w < 1.5) {
    vec3 v = (viewMatrix * vec4(c, 0.0)).xyz;
    vec2 d = v.xy;
    float l = length(d);
    d = l > 0.01 ? d / l : vec2(1.0, 0.0);
    q = d * q.x * (1.0 + min(l * 0.25, 2.2)) + vec2(-d.y, d.x) * q.y;
  }
  else {
    float k = cos(b.y), s = sin(b.y);
    q = mat2(k, s, -s, k) * q;
  }
  p.xy += q * a.w;
  vW = a.xyz;
  gl_Position = projectionMatrix * p;
}
