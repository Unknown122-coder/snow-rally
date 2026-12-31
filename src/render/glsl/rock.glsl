// Boulders with snow on their backs. Textures are read from three sides.
vec3 b = pow(abs(vNW), vec3(4.0));
b /= b.x + b.y + b.z;
vec3 q = vW / 5.0 * 1.6;
vec3 cc = texture2D(tRockC, q.zy).rgb * b.x + texture2D(tRockC, q.xz).rgb * b.y + texture2D(tRockC, q.xy).rgb * b.z;
vec3 nx = texture2D(tRockN, q.zy).rgb, ny = texture2D(tRockN, q.xz).rgb,
  nz = texture2D(tRockN, q.xy).rgb;
float hh = nx.b * b.x + ny.b * b.y + nz.b * b.z;
vec3 pn = vec3(0.0, -(nx.g - 0.5), nx.r - 0.5) * b.x + vec3(ny.r - 0.5, 0.0, -(ny.g - 0.5)) * b.y + vec3(nz.r - 0.5, -(nz.g - 0.5), 0.0) * b.z;
float sn = smoothstep(0.50, 0.68, vNW.y + 0.55 * (hh - 0.42) + 0.30 * (fb(vW.xz * 1.6) - 0.5));
col = mix(vec3(0.44, 0.44, 0.47), mix(cc * 0.95, vec3(0.88, 0.91, 0.95), sn), n[1]);
nW = normalize(nW + pn * 2.0 * n[2] * (1.0 - sn));
rough = mix(0.62, mix(0.55 + 0.35 * hh, 0.85, sn), n[3]);
glow += n[8] * sn * vec3(0.03, 0.06, 0.11);
