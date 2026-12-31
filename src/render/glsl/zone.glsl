// A small map of the whole stage: r = dark forest, g = dense pines, b = height of the road nearby.
uniform sampler2D tZone;
uniform vec4 zoneBox;
vec3 zoneAt(vec2 w) {
  return texture2D(tZone, (w - zoneBox.xy) * zoneBox.zw).rgb;
}
