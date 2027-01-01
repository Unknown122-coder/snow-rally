// The ground: snow, the ploughed road, tyre tracks and ice patches.
// The road is 8.4 m wide (HALF_WIDTH in stage.js). d and s: place on the road. q: place in the world. vDir: which way is right of the road
float d = vD, a = abs(d), s = vS;
vec2 q = vec2(vW.x, -vW.z);
float road = 1.0 - smoothstep(3.82, 4.25, a + 0.35 * (fb(vec2(s * 0.8, d)) - 0.5));
vec3 flatC = mix(vec3(0.93, 0.95, 0.98), vec3(0.80, 0.86, 0.93), 1.0 - smoothstep(4.1, 4.2, a));
float big = fb(q * 0.05), mid = fb(q * 0.9);
vec2 uvR = vec2(sign(d) * (a < 3.2 ? a : 6.4 - a) / 6.4 + 0.5, s / 9.6); // the picture is 6.4 m wide; its edge is mirrored
vec4 tm = texture2D(tTrackM, uvR), tn = texture2D(tTrackN, uvR), s1 = texture2D(tSnow, q / 2.5),
  s2 = texture2D(tSnow, q.yx / 9.1 + 0.37);
float press = tm.r * road, dirt = tm.g * road, crumb = tm.b * road,
  icy = road * smoothstep(0.50 - 0.20 * vZ, 0.68 - 0.22 * vZ, fb(vec2(d * 0.35 + 3.0, s * 0.055))) * smoothstep(0.15, 0.7, tm.r + 0.35);
vec3 c = mix(vec3(0.90, 0.92, 0.95), vec3(0.80, 0.85, 0.92), 0.55 * mid + 0.3 * (1.0 - s1.b));
c = mix(c, vec3(0.74, 0.78, 0.83), 0.55 * road);
float rutK = 1.0 - smoothstep(0.10, 0.26, abs(a - 0.80 - 0.13 * sin(s / 17.0 + sign(d) * 2.4) * sign(d)));
press = max(press, 0.85 * rutK * road);
c = mix(c, vec3(0.42, 0.47, 0.54), (0.42 + 0.38 * n[2]) * press);
c = mix(c, vec3(0.19, 0.16, 0.14), 0.70 * dirt);
c = mix(c, vec3(0.90, 0.93, 0.97), 0.6 * crumb);
c = mix(c, mix(vec3(0.60, 0.68, 0.75), vec3(0.20, 0.29, 0.37), n[3]), 0.80 * icy);
c *= 0.94 + 0.12 * big;
c *= mix(vec3(1.0), vec3(0.90, 0.985, 1.03), n[5]);
col = mix(flatC, c, n[1]);
float bankK = smoothstep(4.1, 4.6, a) * (1.0 - smoothstep(5.8, 8.2, a));
vec3 p = vec3(0.0);
p.xz += (s1.rg - 0.5) * (0.62 + 0.5 * bankK) * (1.0 - 0.55 * road);
p.xz += (s2.rg - 0.5) * 0.55 * (1.0 - road);
vec2 tread = (tn.rg - 0.5) * 2.5 * road * (1.0 - 0.96 * icy);
p.xz += vDir * tread.x + vec2(-vDir.y, vDir.x) * tread.y;
nW = normalize(nW + p * n[2] * (1.0 + 0.9 * (1.0 - n[5])));
vec3 rv = reflect(-toC, normalize(mix(vec3(0.0, 1.0, 0.0), nW, 0.25)));
float wl = 0.13 + 0.05 * sin(atan(rv.x, rv.z) * 23.0) * sin(atan(rv.x, rv.z) * 61.0);
vec3 sk = mix(mix(vec3(1.20, 1.28, 1.34), vec3(0.34, 0.62, 0.95), smoothstep(0.0, 0.50, rv.y)), vec3(0.05, 0.13, 0.11), 0.92 * (1.0 - smoothstep(wl, wl + 0.03, rv.y)));
float Fi = 0.50 + 0.50 * pow(1.0 - max(toC.y, 0.0), 3.0);
col = mix(col, vec3(0.05, 0.10, 0.14), 0.75 * icy * n[3] * (1.0 - n[5]));
glow += sk * Fi * icy * n[3] * (1.0 - n[5]);
float r = mix(0.80, mix(0.52, 0.66, n[5]), press);
r = mix(r, 0.90, crumb * 0.8);
r = mix(r, 0.09 + 0.10 * mid, icy);
r = mix(r, 0.85, dirt * (1.0 - icy));
rough = mix(0.62, r, n[3]);
occ = mix(1.0, under(vW), n[4]) * mix(1.0, 1.0 - 0.35 * rutK * road, n[4]);
float edge_ = a + 1.6 * (vn(vW.xz * 0.55) - 0.5);
occ *= mix(1.0, 1.0 - 0.72 * smoothstep(5.8, 10.0, edge_) * zoneAt(vW.xz).g, n[4] * wa);
// light that goes into the snow comes out again: thin crests glow against the sun, shaded snow turns blue
float back = pow(max(dot(-toC, sunD), 0.0), 3.0),
  thin = clamp(vCrest * 1.5 + 0.55 * (s1.b - 0.42) * (1.0 - 0.8 * road), 0.0, 1.0),
  wrap = 0.55 + 0.45 * clamp((dot(nW, sunD) + 0.55) / 1.55, 0.0, 1.0);
glow += n[8] * col * (sunC * vec3(1.0, 0.94, 0.74) * 0.25 * (0.30 + 1.7 * back) * thin * wrap + vec3(0.022, 0.055, 0.085) * (0.35 + 0.65 * thin) * (1.0 - 0.6 * road));
// single crystals flash
vec2 g = q * 42.0;
vec2 gi = mod(floor(g), 311.0);
float rn = h21(gi);
vec3 fl = normalize(vec3(h21(gi + 3.1) - 0.5, 0.75, h21(gi + 7.7) - 0.5));
float dist = length(cameraPosition - vW);
glow += n[3] * sunC * 0.8 * step(0.86, rn) * pow(max(dot(fl, normalize(sunD + toC)), 0.0), 220.0) * (1.0 - smoothstep(9.0, 26.0, dist)) * (1.0 - length(fract(g) - 0.5) * 1.6);
