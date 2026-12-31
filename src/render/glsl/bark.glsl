// Tree trunks.
float w = fb(vec2(atan(vNW.z, vNW.x) * 5.0, vW.y * 1.6));
col *= 0.55 + 0.9 * w;
col = mix(col, vec3(0.86, 0.89, 0.94), smoothstep(0.35, 0.75, vNW.x * 0.7 + 0.3 * w + 0.1));
occ *= mix(1.0, mix(0.12, 0.62, smoothstep(0.5, 11.0, vH)), n[4] * wa);
