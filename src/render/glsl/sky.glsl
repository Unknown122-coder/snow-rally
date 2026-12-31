// The sunset sky dome, with the sun disc and its glow.
varying vec3 d;
uniform sampler2D map;
uniform float az;
uniform float n[13], night;
uniform vec3 sunD, sunC;
void main() {
  vec3 v = normalize(d);
  float lon = atan(v.x, -v.z) - az, lat = degrees(asin(v.y));
  vec2 uv = vec2(lon / 6.2831853 + 0.5, clamp((lat + 4.0) / 67.0, 0.001, 0.999));
  vec3 c = texture2D(map, uv).rgb;
  c = (exp2(c * 8.5) - 1.0) / 4.0;
  float k = max(dot(v, sunD), 0.0);
  vec3 sun = sunC * (12.0 * smoothstep(0.99995, 0.99998, k) + 0.30 * pow(k, 900.0) + 0.05 * pow(k, 60.0));
  vec3 flatS = mix(vec3(0.40, 0.68, 0.95), vec3(0.62, 0.83, 0.98), smoothstep(0.5, 0.0, v.y));
  gl_FragColor = vec4(mix(flatS, (c + sun) * mix(vec3(1.0), vec3(0.27, 0.37, 0.43), night), n[5]), 1.0);
}
