// A simple daylight sky, only used for reflections when the HDRI sky is off.
varying vec3 d;
void main() {
  float y = normalize(d).y;
  gl_FragColor = vec4(mix(mix(vec3(1.25, 1.32, 1.38), vec3(0.42, 0.70, 0.98), smoothstep(0.0, 0.45, y)), vec3(0.62, 0.68, 0.74), smoothstep(0.02, -0.05, y)), 1.0);
  vec3 v = normalize(d);
  float wood = smoothstep(0.012, 0.03, y) * (1.0 - smoothstep(0.10, 0.16 + 0.05 * sin(atan(v.x, v.z) * 23.0) * sin(atan(v.x, v.z) * 61.0), y));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.10, 0.20, 0.17), wood * 0.85) + vec3(9.0) * smoothstep(0.985, 0.999, dot(v, normalize(vec3(-0.93, 0.33, 0.36))));
}
