// Snow and dirt caked on the car. CAKE (0 to 1) is how much this part collects.
vec3 nl = normalize(vNL);
vec2 uu = abs(nl.z) > max(abs(nl.x), abs(nl.y)) ? vL.xy : abs(nl.x) > abs(nl.y) ? vL.zy + 7.3 : vL.xz + 3.1;
float f1 = fb(uu * 5.0 + 2.0), f2 = fb(uu * 26.0), f3 = fb(uu * 90.0);
float rear = smoothstep(0.15, 0.85, nl.z) * (1.0 - smoothstep(0.50, 1.22, vL.y)),
  side = smoothstep(0.3, 0.9, abs(nl.x)) * (1.0 - smoothstep(0.20, 0.72, vL.y)) * 0.8,
  top = smoothstep(0.55, 0.95, nl.y) * (0.34 + 0.30 * step(vL.y, 0.7)),
  low = 1.0 - smoothstep(0.12, 0.42, vL.y);
float want = clamp(max(max(rear * 0.95, side), max(top, low * 0.85)), 0.0, 1.0) * CAKE,
  cakeH = f1 * 0.62 + f2 * 0.30 + f3 * 0.08,
  cake = smoothstep(1.02 - want * 0.95, 1.16 - want * 0.95, cakeH + 0.30) * step(0.02, want) * n[1],
  dust = clamp(want * 0.75 + 0.10, 0.0, 0.8) * (0.55 + 0.6 * f2) * n[1];
float run = fb(vec2(uu.x * 16.0, uu.y * 1.7));
dust *= 0.65 + 0.7 * run;
col = mix(col, vec3(0.52, 0.55, 0.60), dust * 0.55 * (1.0 - cake));
col = mix(col, vec3(0.86, 0.90, 0.95) * (0.86 + 0.2 * f2), cake);
vec3 bx = normalize(cross(nW, vec3(0.31, 0.90, 0.20))), by = cross(nW, bx);
float e = 0.004;
vec2 gr = vec2(fb((uu + vec2(e, 0.0)) * 26.0) - f2, fb((uu + vec2(0.0, e)) * 26.0) - f2) / e * 0.022;
nW = normalize(nW - (bx * gr.x + by * gr.y) * n[2] * (0.25 * dust + 1.0 * cake));
