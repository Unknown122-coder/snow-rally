// The mountains around the valley.
if (vW.x > landBox.x && vW.z > landBox.y && vW.x < landBox.z && vW.z < landBox.w) discard; // the stage has its own ground
vec4 t = texture2D(tMount, vM);
vec2 nt = (t.rg - 0.5) * 2.0;
float ny = sqrt(max(1.0 - dot(nt, nt), 0.01));
vec3 nn = normalize(vec3(nt.x * 0.55, ny, nt.y * 0.55));
float hi = smoothstep(80.0, 500.0, vW.y), sl = length(nt) / ny * 0.47,
  sn = 1.0 - smoothstep(0.78, 1.10, sl + 0.40 * (fb(vW.xz * 0.012) - 0.5) + 0.10 * (1.0 - t.b) - 0.10 * hi);
float wood = (1.0 - smoothstep(60.0, 220.0, vW.y + 160.0 * (fb(vW.xz * 0.004) - 0.5))) * (1.0 - smoothstep(0.75, 0.95, 1.0 - vNW.y + 0.3));
vec3 rock = mix(vec3(0.070, 0.082, 0.105), vec3(0.135, 0.150, 0.180), fb(vW.xz * 0.02 + vW.y * 0.03));
vec3 cc = mix(rock, vec3(0.86, 0.90, 0.95), sn);
cc *= mix(vec3(1.0), vec3(0.86, 0.97, 1.12), n[5]);
cc = mix(cc, mix(vec3(0.045, 0.06, 0.055), vec3(0.36, 0.41, 0.46), 0.65 * fb(vW.xz * 0.05)), wood * 0.85);
col = mix(vec3(0.80, 0.86, 0.93), cc, n[1]);
nn.xz = mat2(0.9394, -0.3429, 0.3429, 0.9394) * nn.xz;
nW = normalize(mix(vNW, normalize(mix(vNW, nn, 0.45)), n[2]));
rough = 0.9;
