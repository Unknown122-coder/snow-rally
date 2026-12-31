// Puts our own lines into a three.js material.
// A fragment file can read and change: col (colour), rough, nW (normal in the world), glow (light added at the end), occ (shade).
import { ZONES } from '../core/road.js';
import { uniforms } from './uniforms.js';
import common from './glsl/common.glsl?raw';

const metres = (x) => x.toFixed(1);
const DEFINES = `
#define DARKA ${metres(ZONES.dark[0])}
#define DARKB ${metres(ZONES.dark[1])}
#define PINA ${metres(ZONES.pines[0])}
#define PINB ${metres(ZONES.pines[1])}
`;

const insert = (source, marker, code) => source.replace(marker, () => `${marker}\n${code}`);

// key: a name per different shader, varyings: declared in both shaders,
// vertexHead / fragmentHead: extra declarations, vertex / fragment: the code, patch: a last change to the shader
export function dress(material, { key, varyings = '', vertexHead = '', vertex = '', fragmentHead = '', fragment = '', patch }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, material.userData.uniforms);

    let v = shader.vertexShader;
    v = insert(v, '#include <common>', `varying vec3 vW; varying vec3 vNW; uniform float n[13]; uniform float time;\n${varyings}\n${vertexHead}`);
    v = insert(v, '#include <begin_vertex>', vertex);
    v = v.replace('#include <fog_vertex>', `
      vec4 w_ = vec4(transformed, 1.0);
      vec3 nw_ = objectNormal;
      #ifdef USE_INSTANCING
        w_ = instanceMatrix * w_;
        nw_ = mat3(instanceMatrix) * nw_;
      #endif
      vW = (modelMatrix * w_).xyz;
      vNW = normalize(mat3(modelMatrix) * nw_);`);

    let f = shader.fragmentShader;
    f = insert(f, '#include <common>', `${DEFINES}\n${common}\n${varyings}\n${fragmentHead}`);
    f = insert(f, '#include <roughnessmap_fragment>', `
      float rough = roughnessFactor;
      vec3 col = diffuseColor.rgb;
      vec3 glow = vec3(0.0);
      float occ = 1.0;`);
    f = insert(f, '#include <normal_fragment_maps>', `
      vec3 nW = normalize(inverseTransformDirection(normal, viewMatrix));
      vec3 toC = normalize(cameraPosition - vW);
      ${fragment}
      normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
      roughnessFactor = clamp(rough, 0.04, 1.0);
      diffuseColor.rgb = col;`);
    // shade, the dark forest, glow and haze come after the lamps
    f = f.replace('#include <opaque_fragment>', `
      float dk = darkK(-vW.z) * (1.0 - smoothstep(5.0, 22.0, vW.y + 0.006 * vW.z));
      vec3 night_ = mix(vec3(1.0), vec3(0.150, 0.190, 0.270), dk * n[5]);
      outgoingLight = air(outgoingLight * occ * night_ + glow * (1.0 - 0.6 * dk), vW);
      #include <opaque_fragment>`);

    shader.vertexShader = v;
    shader.fragmentShader = f;
    patch?.(shader);
  };
  material.customProgramCacheKey = () => key;
  return material;
}
