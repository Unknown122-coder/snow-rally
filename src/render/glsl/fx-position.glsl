// World position of a pixel, from the depth picture.
uniform sampler2D tD;
uniform mat4 iVP, VP, pVP;
uniform vec3 eye;
vec3 wpos(vec2 u) {
  vec4 p = iVP * vec4(vec3(u, texture2D(tD, u).x) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
