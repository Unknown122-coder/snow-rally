// Distant trees, drawn as flat pictures of the near ones.
float sn = smoothstep(0.35, 0.75, min(col.r, col.b));
vec2 uu = vMapUv;
float sx = (fract(uu.x * 6.0) - 0.5) * 2.0;
nW = normalize(vec3(sx * 0.8, 0.55, 0.45));
col *= mix(vec3(0.26, 0.54, 0.42), vec3(0.85), sn);
float back = pow(max(dot(-toC, sunD), 0.0), 4.0);
glow += n[8] * sunC * back * sn * vec3(0.020, 0.024, 0.030);
occ *= mix(1.0, mix(0.15, 1.0, smoothstep(0.02, 0.52, uu.y)), n[4] * wa);
