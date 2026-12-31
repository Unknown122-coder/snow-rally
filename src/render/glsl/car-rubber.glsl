// Tyres: snow packed into the tread.
vec3 nl = vNL;
float cake = 0.0, dust = 0.0;
float ff = fb(vL.xz * 34.0 + vL.y * 21.0);
float rr = length(vL.xz);
cake = smoothstep(0.42, 0.62, ff + 0.18 * (1.0 - smoothstep(0.300, 0.327, rr))) * n[1] * 0.9;
col = mix(col, vec3(0.80, 0.84, 0.90), cake);
