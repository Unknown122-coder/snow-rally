// Branches: green needles, snow on top, light coming through.
float sn = smoothstep(0.35, 0.75, min(col.r, col.b));
float inn = vMapUv.y;
col *= mix(0.30, 1.0, smoothstep(0.0, 0.75, inn));
col = mix(col, col * vec3(0.26, 0.62, 0.44), 1.0 - sn);
rough = mix(0.6, 0.85, sn);
col *= mix(0.85, 1.0, sn);
float back = pow(max(dot(-toC, sunD), 0.0), 4.0);
glow += n[8] * sunC * back * (sn * vec3(0.042, 0.050, 0.062) + (1.0 - sn) * vec3(0.003, 0.010, 0.004));
occ *= mix(1.0, mix(0.13, 1.0, smoothstep(0.4, 9.0, vH)) * mix(0.42, 1.0, smoothstep(0.10, 0.95, inn)), n[4] * wa);
