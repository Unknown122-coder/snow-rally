// The frozen lake: cracks, blown snow and the mirror.
float s = vS, a = abs(vD);
vec2 q = vec2(vW.x, -vW.z);
vec4 t1 = texture2D(tIce, q / 7.0), t2 = texture2D(tIce, q.yx / 23.0 + 0.3);
float road = 1.0 - smoothstep(3.5, 4.8, a + 0.9 * (fb(q * 0.6) - 0.5)),
  scuff = road * fb(vec2(vD * 5.0, s * 0.35));
float drift = smoothstep(0.47, 0.62, fb(q * vec2(0.045, 0.10)) * 0.82 + 0.22 * t1.g + 0.10 * fb(q * 1.3)) * (1.0 - 0.96 * road),
  dust = 0.30 * t1.g * (1.0 - road);
float crack = clamp(max(t1.r * 1.5, 1.2 * t2.r) + 0.5 * texture2D(tIce, q / 2.6 + 0.6).r, 0.0, 1.0),
  frost = smoothstep(0.42, 0.70, fb(q * 0.55) * 0.7 + 0.3 * t1.g);
vec3 ic = mix(vec3(0.022, 0.060, 0.082), vec3(0.055, 0.125, 0.155), fb(q * 0.21));
ic = mix(ic, vec3(0.42, 0.56, 0.63), crack * 0.62);
ic = mix(ic, vec3(0.55, 0.64, 0.72), clamp(0.30 * scuff + 0.35 * dust + 0.24 * frost, 0.0, 1.0));
vec3 cc = mix(ic, vec3(0.80, 0.88, 0.95), drift);
col = mix(vec3(0.60, 0.79, 0.93), cc, n[1]);
float e = 0.03;
vec2 gr = vec2(texture2D(tIce, (q + vec2(e, 0.0)) / 7.0).b, texture2D(tIce, (q + vec2(0.0, e)) / 7.0).b) - t1.b;
vec2 sg = texture2D(tSnow, q / 2.5).rg - 0.5;
vec3 nn = normalize(vec3(-gr.x * 0.10, 1.0, gr.y * 0.10) + vec3(sg.x, 0.0, sg.y) * 0.7 * drift);
nW = mix(vec3(0.0, 1.0, 0.0), nn, n[2]);
nW = normalize(nW);
float r = mix(0.07 + 0.22 * scuff + 0.25 * crack + 0.25 * dust + 0.26 * frost, 0.85, drift);
rough = mix(0.55, r, n[3]);
vec4 rp = RM * vec4(vW, 1.0);
vec2 ru = rp.xy / rp.w + nW.xz * vec2(0.16, 0.10);
vec3 rf = vec3(0.0);
float rb = 0.0015 + 0.030 * r * r;
for (int i = 0; i < 6; i++) {
  float f = (float(i) + h21(gl_FragCoord.xy + float(i))) / 6.0 - 0.5;
  rf += min(texture2D(tRefl, ru + vec2(f * 0.25 * rb, f * 2.0 * rb)).rgb, vec3(20.0));
}
rf /= 6.0;
float F = 0.05 + 0.95 * pow(1.0 - max(toC.y, 0.0), 5.0);
F = min(F * 1.15 + 0.10, 0.96) * (1.0 - drift) * (1.0 - 0.60 * crack) * (1.0 - 0.35 * scuff) * (1.0 - 0.38 * frost) * (1.0 - 0.5 * dust);
glow += n[7] * rf * F;
col *= 1.0 - 0.6 * n[7] * F;
rough = mix(rough, max(rough, 0.75), n[7]);
occ = mix(1.0, under(vW), n[4]);
glow += n[8] * drift * vec3(0.012, 0.035, 0.055);
