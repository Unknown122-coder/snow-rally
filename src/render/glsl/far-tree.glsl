// Distant trees, drawn as flat pictures of the near ones.
float sn = smoothstep(0.35, 0.75, min(col.r, col.b));
vec2 uu = vMapUv;
float sx = (fract(uu.x * 6.0) - 0.5) * 2.0;
vec3 front = normalize(vec3(toC.x, 0.0, toC.z)); // they always face the camera
nW = normalize(vec3(front.z, 0.0, -front.x) * sx * 0.8 + vec3(0.0, 0.55, 0.0) + front * 0.45);
col *= mix(vec3(0.26, 0.54, 0.42), vec3(0.85), sn);
float back = pow(max(dot(-toC, sunD), 0.0), 4.0);
glow += n[8] * sunC * back * sn * vec3(0.020, 0.024, 0.030);
occ *= mix(1.0, mix(0.15, 1.0, smoothstep(0.02, 0.52, uu.y)), n[4] * wa);
