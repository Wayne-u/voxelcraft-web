import * as THREE from 'three';
import { WATER_LEVEL } from '../../core/constants.js';

const FS_VERT_GLSL3 = /* glsl */ `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FS_VERT_GLSL1 = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// 1. Temporal Reprojection + Sky-Aware 3x3 Neighborhood Clamp for Half-Res Volumetric Clouds
export function createCloudResolveMaterial(cloudRT, cloudHistA, sceneRT, sharedUniforms) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uCurrCloud: { value: cloudRT.texture },
      uPrevCloud: { value: cloudHistA.texture },
      uDepthMap: { value: sceneRT.depthTexture },
      uInvViewProj: { value: new THREE.Matrix4() },
      uPrevViewProj: { value: new THREE.Matrix4() },
      uCameraPos: sharedUniforms.uWorldCameraPos,
      uTexelSize: { value: new THREE.Vector2(1 / cloudRT.width, 1 / cloudRT.height) },
      uHistoryValid: { value: 0.0 },
    },
    vertexShader: FS_VERT_GLSL3,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uCurrCloud;
      uniform sampler2D uPrevCloud;
      uniform sampler2D uDepthMap;
      uniform mat4 uInvViewProj;
      uniform mat4 uPrevViewProj;
      uniform vec3 uCameraPos;
      uniform vec2 uTexelSize;
      uniform float uHistoryValid;

      in vec2 vUv;
      out vec4 fragColor;

      void main() {
        vec4 curr = texture(uCurrCloud, vUv);
        vec4 cMin = curr;
        vec4 cMax = curr;
        vec4 softSum = curr * 2.0;
        float softW = 2.0;

        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            if (x == 0 && y == 0) continue;
            vec2 nUV = clamp(vUv + vec2(float(x), float(y)) * uTexelSize, vec2(0.001), vec2(0.999));
            float nd = texture(uDepthMap, nUV).r;
            vec4 nc = texture(uCurrCloud, nUV);
            if (nd >= 0.999992 || nc.a > 0.001) {
              cMin = min(cMin, nc);
              cMax = max(cMax, nc);
              float w = (x == 0 || y == 0) ? 1.0 : 0.5;
              softSum += nc * w;
              softW += w;
            }
          }
        }
        vec4 cSoft = softSum / max(softW, 1.0);

        if (uHistoryValid < 0.5) {
          fragColor = cSoft;
          return;
        }

        vec4 farClip = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 farWorld = farClip.xyz / max(abs(farClip.w), 1e-5) * sign(farClip.w);
        vec3 rayDir = normalize(farWorld - uCameraPos);
        float tProj = abs(rayDir.y) > 0.03 ? clamp((440.0 - uCameraPos.y) / rayDir.y, 40.0, 3200.0) : 950.0;
        vec4 prevClip = uPrevViewProj * vec4(uCameraPos + rayDir * tProj, 1.0);
        vec2 prevUV = (prevClip.xy / max(abs(prevClip.w), 1e-5)) * 0.5 + 0.5;

        if (prevClip.w <= 0.0 || prevUV.x < 0.002 || prevUV.x > 0.998 || prevUV.y < 0.002 || prevUV.y > 0.998) {
          fragColor = cSoft;
          return;
        }

        vec4 prev = texture(uPrevCloud, prevUV);
        float vel = length(prevUV - vUv);
        // Gentle static hysteresis keeps converged noise-free history from re-locking onto single-frame diagonal IGN!
        float margin = mix(0.018, 0.0, smoothstep(0.0005, 0.012, vel));
        prev = clamp(prev, max(vec4(0.0), cMin - vec4(margin)), cMax + vec4(margin));
        float blend = mix(0.08, 0.44, smoothstep(0.0008, 0.028, vel));
        float softAmt = mix(0.42, 0.58, smoothstep(0.001, 0.028, vel));
        fragColor = mix(prev, mix(curr, cSoft, softAmt), blend);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

// 2. Copy Opaque Color + Exact Depth -> Composed RT + Composite Half-Res Clouds
export function createCopyDepthMaterial(sceneRT, cloudHistA, sharedUniforms) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uColor: { value: sceneRT.texture },
      uDepth: { value: sceneRT.depthTexture },
      uCloudTex: { value: cloudHistA.texture },
      uCloudsEnabled: { value: 1.0 },
      uCameraPos: sharedUniforms.uWorldCameraPos,
    },
    vertexShader: FS_VERT_GLSL3,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uColor;
      uniform sampler2D uDepth;
      uniform sampler2D uCloudTex;
      uniform float uCloudsEnabled;
      uniform vec3 uCameraPos;
      in vec2 vUv;
      out vec4 fragColor;
      void main() {
        vec4 col = texture(uColor, vUv);
        float depth = texture(uDepth, vUv).r;
        bool allowCloud = (uCameraPos.y >= 298.0) || (depth >= 0.999992);
        if (uCloudsEnabled > 0.5 && allowCloud) {
          vec4 cl = texture(uCloudTex, vUv);
          col.rgb = col.rgb * (1.0 - cl.a) + cl.rgb;
        }
        fragColor = col;
        gl_FragDepth = depth;
      }
    `,
    depthTest: true,
    depthWrite: true,
    depthFunc: THREE.AlwaysDepth,
  });
}

// 3. Half-Res SSAO + Short-Range Screen-Space Micro Contact Shadows (RG channels)
export function createSsaoMaterial(sceneRT, ssaoRT) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDepthMap: { value: sceneRT.depthTexture },
      uInvProj: { value: new THREE.Matrix4() },
      uProj: { value: new THREE.Matrix4() },
      uResolution: { value: new THREE.Vector2(ssaoRT.width, ssaoRT.height) },
      uRadius: { value: 0.72 },
      uStrength: { value: 1.0 },
      uSsaoEnabled: { value: 1.0 },
      uContactEnabled: { value: 1.0 },
      uSunViewDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunAbove: { value: 1.0 },
    },
    vertexShader: FS_VERT_GLSL1,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uDepthMap;
      uniform mat4 uInvProj;
      uniform mat4 uProj;
      uniform vec2 uResolution;
      uniform float uRadius;
      uniform float uStrength;
      uniform float uSsaoEnabled;
      uniform float uContactEnabled;
      uniform vec3 uSunViewDir;
      uniform float uSunAbove;
      varying vec2 vUv;

      vec3 getViewPos(vec2 uv) {
        float d = texture2D(uDepthMap, uv).r;
        vec4 vp = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        return vp.xyz / vp.w;
      }

      float hash12(vec2 p) {
        vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
        return fract(magic.z * fract(dot(p, magic.xy)));
      }

      void main() {
        float centerDepth = texture2D(uDepthMap, vUv).r;
        if (centerDepth > 0.9992) {
          gl_FragColor = vec4(1.0);
          return;
        }

        vec3 P = getViewPos(vUv);
        vec2 texel = 1.0 / uResolution;
        vec3 Pr = getViewPos(vUv + vec2(texel.x, 0.0));
        vec3 Pl = getViewPos(vUv - vec2(texel.x, 0.0));
        vec3 Pu = getViewPos(vUv + vec2(0.0, texel.y));
        vec3 Pd = getViewPos(vUv - vec2(0.0, texel.y));
        vec3 dPdx = abs(Pr.z - P.z) < abs(Pl.z - P.z) ? (Pr - P) : (P - Pl);
        vec3 dPdy = abs(Pu.z - P.z) < abs(Pd.z - P.z) ? (Pu - P) : (P - Pd);
        vec3 crossN = cross(dPdx, dPdy);
        vec3 N = normalize(length(crossN) > 1e-7 ? crossN : vec3(0.0, 0.0, 1.0));

        float ao = 1.0;
        float distFade = 1.0 - smoothstep(42.0, 78.0, -P.z);
        if (uSsaoEnabled > 0.5 && distFade > 0.01) {
          float angle = hash12(gl_FragCoord.xy) * 6.2831853;
          float ca = cos(angle), sa = sin(angle);
          mat2 rot = mat2(ca, -sa, sa, ca);
          vec3 up = abs(N.z) < 0.95 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
          vec3 T = normalize(cross(up, N));
          vec3 B = cross(N, T);

          float occ = 0.0;
          const int SAMPLES = 8;
          for (int i = 0; i < SAMPLES; i++) {
            float fi = float(i) + 0.5;
            float r = sqrt(fi / float(SAMPLES));
            float theta = fi * 2.3999632;
            vec2 disk = rot * (vec2(cos(theta), sin(theta)) * r);
            float zOff = 0.18 + 0.82 * hash12(gl_FragCoord.xy + fi * 13.7);
            vec3 sampleDir = normalize(T * disk.x + B * disk.y + N * zOff);

            vec3 samplePos = P + sampleDir * (uRadius * (0.25 + 0.75 * r));
            vec4 offset = uProj * vec4(samplePos, 1.0);
            vec2 sampleUV = (offset.xy / offset.w) * 0.5 + 0.5;
            if (sampleUV.x < 0.0 || sampleUV.x > 1.0 || sampleUV.y < 0.0 || sampleUV.y > 1.0) continue;

            vec3 actualPos = getViewPos(sampleUV);
            float rangeCheck = smoothstep(0.0, 1.0, uRadius / (abs(P.z - actualPos.z) + 0.001));
            occ += (actualPos.z >= samplePos.z + 0.035 ? 1.0 : 0.0) * rangeCheck;
          }
          ao = clamp(1.0 - (occ / float(SAMPLES)) * 0.72 * uStrength * distFade, 0.28, 1.0);
        }

        float contact = 1.0;
        float cDistFade = 1.0 - smoothstep(14.0, 30.0, -P.z);
        if (uContactEnabled > 0.5 && uSunAbove > 0.05 && cDistFade > 0.01) {
          vec3 rayDir = normalize(uSunViewDir);
          float jitter = hash12(gl_FragCoord.xy + 19.3);
          float hitAmt = 0.0;
          for (int s = 0; s < 5; s++) {
            float dist = (float(s) + 0.45 + jitter * 0.4) * 0.11;
            vec3 sp = P + rayDir * dist;
            vec4 proj = uProj * vec4(sp, 1.0);
            vec2 suv = (proj.xy / proj.w) * 0.5 + 0.5;
            if (suv.x < 0.01 || suv.x > 0.99 || suv.y < 0.01 || suv.y > 0.99) break;
            float dz = getViewPos(suv).z - sp.z;
            if (dz > 0.025 && dz < 0.28) hitAmt = max(hitAmt, 1.0 - float(s) * 0.14);
          }
          contact = mix(1.0, 0.62, hitAmt * cDistFade * uSunAbove);
        }

        gl_FragColor = vec4(ao, contact, 1.0, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

// 4. Depth-Aware Bilateral Blur (used for both SSAO/Contact RG and Volumetric Light RGB)
export function createBilateralBlurMaterial(srcTex, depthTex, width, height, depthWeight, stepScale, isRG = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSrcMap: { value: srcTex },
      uDepthMap: { value: depthTex },
      uTexelSize: { value: new THREE.Vector2(1 / width, 1 / height) },
    },
    vertexShader: FS_VERT_GLSL1,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uSrcMap;
      uniform sampler2D uDepthMap;
      uniform vec2 uTexelSize;
      varying vec2 vUv;
      void main() {
        float centerD = texture2D(uDepthMap, vUv).r;
        vec3 sum = vec3(0.0);
        float wSum = 0.0;
        for (int x = -1; x <= 1; x++) {
          for (int y = -1; y <= 1; y++) {
            vec2 uv = vUv + vec2(float(x), float(y)) * uTexelSize * ${stepScale.toFixed(2)};
            float d = texture2D(uDepthMap, uv).r;
            float w = exp(-abs(d - centerD) * ${depthWeight.toFixed(1)}) * exp(-float(x * x + y * y) * 0.32);
            sum += texture2D(uSrcMap, uv).rgb * w;
            wSum += w;
          }
        }
        vec3 res = sum / max(wSum, 0.001);
        gl_FragColor = ${isRG ? 'vec4(res.r, res.g, 1.0, 1.0)' : 'vec4(res, 1.0)'};
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

// 5. True 3D Shadow-Map Raymarched Volumetric Sunlight Shafts
export function createVolumetricLightMaterial(sceneRT, sharedUniforms) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uDepthMap: { value: sceneRT.depthTexture },
      uShadowMap: sharedUniforms.uShadowMap,
      uShadowMapFar: sharedUniforms.uShadowMapFar,
      uShadowMatrix: sharedUniforms.uShadowMatrix,
      uShadowMatrixFar: sharedUniforms.uShadowMatrixFar,
      uWeatherMap: sharedUniforms.uWeatherMap,
      uInvViewProj: { value: new THREE.Matrix4() },
      uCameraPos: sharedUniforms.uWorldCameraPos,
      uLightDir: sharedUniforms.uLightDir,
      uSunColor: sharedUniforms.uSunColor,
      uDayFactor: sharedUniforms.uDayFactor,
      uSunsetFactor: sharedUniforms.uSunsetFactor,
      uRainFactor: sharedUniforms.uRainFactor,
      uCloudCoverage: sharedUniforms.uCloudCoverage,
      uCloudShadowsEnabled: sharedUniforms.uCloudShadowsEnabled,
      uUnderwater: sharedUniforms.uCameraUnderwater,
      uTime: sharedUniforms.uTime,
    },
    vertexShader: FS_VERT_GLSL3,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uDepthMap;
      uniform sampler2D uShadowMap;
      uniform sampler2D uShadowMapFar;
      uniform mat4 uShadowMatrix;
      uniform mat4 uShadowMatrixFar;
      uniform sampler2D uWeatherMap;
      uniform mat4 uInvViewProj;
      uniform vec3 uCameraPos;
      uniform vec3 uLightDir;
      uniform vec3 uSunColor;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform float uRainFactor;
      uniform float uCloudCoverage;
      uniform float uCloudShadowsEnabled;
      uniform float uUnderwater;
      uniform float uTime;

      in vec2 vUv;
      out vec4 fragColor;

      float ign(vec2 p) {
        vec3 m = vec3(0.06711056, 0.00583715, 52.9829189);
        return fract(m.z * fract(dot(p, m.xy)));
      }

      float hgPhase(float cosTheta, float g) {
        float g2 = g * g;
        return (1.0 - g2) / (4.0 * 3.14159 * pow(max(1.0 + g2 - 2.0 * g * cosTheta, 0.001), 1.5));
      }

      float sampleShadowVisibility(vec3 wp) {
        vec4 scN = uShadowMatrix * vec4(wp, 1.0);
        vec3 pN = (scN.xyz / scN.w) * 0.5 + 0.5;
        if (max(abs(pN.x - 0.5), abs(pN.y - 0.5)) < 0.46 && pN.z > 0.001 && pN.z < 0.998) {
          return (pN.z - 0.0018 > texture(uShadowMap, pN.xy).r) ? 0.0 : 1.0;
        }
        vec4 scF = uShadowMatrixFar * vec4(wp, 1.0);
        vec3 pF = (scF.xyz / scF.w) * 0.5 + 0.5;
        if (max(abs(pF.x - 0.5), abs(pF.y - 0.5)) < 0.48 && pF.z > 0.001 && pF.z < 0.998) {
          return (pF.z - 0.0028 > texture(uShadowMapFar, pF.xy).r) ? 0.0 : 1.0;
        }
        return 1.0;
      }

      void main() {
        vec3 L = normalize(uLightDir);
        float lightAbove = smoothstep(0.02, 0.20, L.y);
        if (lightAbove < 0.01) {
          fragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }

        float depth = texture(uDepthMap, vUv).r;
        vec4 worldH = uInvViewProj * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        vec3 worldPos = worldH.xyz / max(abs(worldH.w), 0.0001) * sign(worldH.w);

        vec3 rayVec = worldPos - uCameraPos;
        float totalDist = length(rayVec);
        vec3 rayDir = rayVec / max(totalDist, 0.001);

        // True 3D Underwater Volumetric Tyndall Sunbeams (real CSM shadows + Snell-refracted wave caustic curtains!)
        if (uUnderwater > 0.5) {
          float waterSurfY = ${(WATER_LEVEL + 0.88).toFixed(2)};
          bool isSky = depth > 0.999992;
          float tToSurface = rayDir.y > 0.01 ? max((waterSurfY - uCameraPos.y) / rayDir.y, 0.0) : 44.0;
          float marchDist = min(isSky ? tToSurface : min(totalDist, tToSurface), 36.0);
          if (marchDist < 0.25) {
            fragColor = vec4(0.0, 0.0, 0.0, 1.0);
            return;
          }

          const int USTEPS = 16;
          float stepLen = marchDist / float(USTEPS);
          float jitter = ign(gl_FragCoord.xy);
          vec3 sunRefr = normalize(vec3(L.x * 0.75, max(L.y, 0.28), L.z * 0.75));
          float uPhase = mix(0.32, hgPhase(dot(rayDir, sunRefr), 0.68) * 2.4, 0.82);

          float uAccum = 0.0;
          for (int i = 0; i < USTEPS; i++) {
            float t = (float(i) + jitter) * stepLen;
            vec3 p = uCameraPos + rayDir * t;
            float depthBelow = max(waterSurfY - p.y, 0.0);
            vec2 surfXZ = p.xz + sunRefr.xz * (depthBelow / max(sunRefr.y, 0.25));

            // Distinct animated wave-focused caustic light curtains pouring down through the water!
            float c1 = sin(surfXZ.x * 0.92 + uTime * 0.95 + cos(surfXZ.y * 0.78 - uTime * 0.62));
            float c2 = cos(surfXZ.y * 0.98 - uTime * 0.82 + sin(surfXZ.x * 0.84 + uTime * 0.55));
            float curtain = pow(clamp(0.5 + 0.5 * (c1 * 0.55 + c2 * 0.45), 0.0, 1.0), 2.8);

            float vis = sampleShadowVisibility(p);
            float atten = exp(-depthBelow * 0.16) * exp(-t * 0.055);
            uAccum += vis * (0.22 + 1.85 * curtain) * atten * stepLen;
          }

          float uBeam = uAccum * 0.095 * uPhase * lightAbove * (1.0 - uRainFactor * 0.65) * (0.35 + 0.65 * uDayFactor);
          vec3 uShaftCol = mix(vec3(0.42, 0.92, 0.82), vec3(1.25, 0.86, 0.44), uSunsetFactor) * uSunColor;
          fragColor = vec4(clamp(uShaftCol * uBeam, vec3(0.0), vec3(1.65)), 1.0);
          return;
        }

        float marchDist = min(totalDist, 88.0);

        const int STEPS = 16;
        float stepLen = marchDist / float(STEPS);
        float jitter = ign(gl_FragCoord.xy);
        float phase = mix(0.24, hgPhase(dot(rayDir, L), 0.76) * 2.15, 0.84);
        float timeBoost = mix(mix(0.18, 0.72, uDayFactor), 2.25, uSunsetFactor) * (1.0 - uRainFactor * 0.50);

        float accumSun = 0.0;
        float accumAmb = 0.0;
        for (int i = 0; i < STEPS; i++) {
          float t = (float(i) + jitter) * stepLen;
          vec3 p = uCameraPos + rayDir * t;

          vec3 mistP = p * vec3(0.065, 0.11, 0.065) + vec3(uTime * 0.20, -uTime * 0.04, uTime * 0.12);
          float wisp = 0.62 + 0.38 * sin(mistP.x + sin(mistP.z * 1.25 + mistP.y)) * cos(mistP.z * 0.90 - cos(mistP.x * 1.10));
          float valleyDensity = exp(-max(p.y - ${WATER_LEVEL.toFixed(1)}, 0.0) * 0.042);
          float density = (0.36 + 0.96 * valleyDensity) * wisp;

          float vis = sampleShadowVisibility(p);
          if (vis > 0.5 && uCloudShadowsEnabled > 0.5 && p.y < 630.0) {
            float cT = max(300.0 - p.y, 0.0) / max(L.y, 0.24);
            vec2 cUV = (p.xz + L.xz * min(cT, 1600.0) + vec2(uTime * 1.6, uTime * 0.62)) * 0.00041;
            float cov = clamp(texture(uWeatherMap, cUV).r + (uCloudCoverage - 0.48) * 1.18, 0.0, 1.0);
            vis *= mix(1.0, 0.35, smoothstep(0.32, 0.75, cov));
          }
          accumSun += vis * density * stepLen;
          accumAmb += density * stepLen;
        }

        bool isSky = depth > 0.999992;
        float avgSun = accumSun / max(marchDist, 1.0);
        float avgAmb = accumAmb / max(marchDist, 1.0);
        float distFactor = 1.0 - exp(-marchDist * 0.036);
        float beamScatter = avgSun * distFactor * phase * timeBoost * lightAbove * 0.44 * (isSky ? 0.35 : 1.0);
        float mistScatter = isSky ? 0.0 : (avgAmb * distFactor * (0.042 * uSunsetFactor + 0.035 * uRainFactor) * lightAbove);

        vec3 dayMoonHue = mix(vec3(0.58, 0.74, 0.96), vec3(1.06, 0.95, 0.76), uDayFactor);
        vec3 shaftCol = mix(dayMoonHue, vec3(1.62, 0.72, 0.26), uSunsetFactor) * uSunColor;
        vec3 mistCol = mix(mix(vec3(0.24, 0.32, 0.48), vec3(0.72, 0.78, 0.88), uDayFactor), vec3(1.12, 0.66, 0.34), uSunsetFactor);
        fragColor = vec4(clamp(shaftCol * beamScatter + mistCol * mistScatter, vec3(0.0), vec3(1.35)), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

// 6. Selective HDR Bloom Bright-Pass + Radial Sun Shafts
export function createBloomExtractMaterial(composedRT, sceneRT, sharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uScene: { value: composedRT.texture },
      uDepth: { value: sceneRT.depthTexture },
      uSunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
      uSunVis: { value: 0.0 },
      uExtractBloom: { value: 1.0 },
      uSunColor: sharedUniforms.uSunColor,
    },
    vertexShader: FS_VERT_GLSL1,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uScene;
      uniform sampler2D uDepth;
      uniform vec2 uSunScreenPos;
      uniform float uSunVis;
      uniform float uExtractBloom;
      uniform vec3 uSunColor;
      varying vec2 vUv;

      vec3 sanitize(vec3 c) {
        return vec3(
          (c.r >= 0.0 && c.r < 64.0) ? c.r : 0.0,
          (c.g >= 0.0 && c.g < 64.0) ? c.g : 0.0,
          (c.b >= 0.0 && c.b < 64.0) ? c.b : 0.0
        );
      }

      void main() {
        vec3 col = sanitize(texture2D(uScene, vUv).rgb);
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 bright = col * smoothstep(1.58, 2.75, lum) * uExtractBloom;

        vec3 shafts = vec3(0.0);
        if (uSunVis > 0.01) {
          vec2 delta = (vUv - uSunScreenPos) * (1.0 / 16.0);
          vec2 sampleUV = vUv;
          float illum = 0.0;
          float decay = 1.0;
          for (int i = 0; i < 14; i++) {
            sampleUV -= delta;
            if (sampleUV.x < 0.0 || sampleUV.x > 1.0 || sampleUV.y < 0.0 || sampleUV.y > 1.0) break;
            illum += step(0.999992, texture2D(uDepth, sampleUV).r) * decay * 0.064;
            decay *= 0.90;
          }
          shafts = uSunColor * illum * smoothstep(0.75, 0.0, length(vUv - uSunScreenPos)) * uSunVis * 0.62;
        }

        gl_FragColor = vec4(clamp(bright + shafts, vec3(0.0), vec3(12.0)), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

// 7. Separable 5-Tap Gaussian Blur for Bloom
export function createGaussianBlurMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: null },
      uDirection: { value: new THREE.Vector2(1, 0) },
    },
    vertexShader: FS_VERT_GLSL1,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uTex;
      uniform vec2 uDirection;
      varying vec2 vUv;
      void main() {
        vec3 sum = texture2D(uTex, vUv).rgb * 0.227027;
        sum += texture2D(uTex, vUv + uDirection * 1.3846).rgb * 0.316216;
        sum += texture2D(uTex, vUv - uDirection * 1.3846).rgb * 0.316216;
        sum += texture2D(uTex, vUv + uDirection * 3.2307).rgb * 0.070270;
        sum += texture2D(uTex, vUv - uDirection * 3.2307).rgb * 0.070270;
        gl_FragColor = vec4(sum, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

// 8. Final Composite: SSAO + Contact Shadows + Volumetric Shafts + Bloom + Underwater + ACES Fitted Filmic
export function createCompositeMaterial(composedRT, sceneRT, ssaoBlurRT, volLightBlurRT, bloomRT1, sharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uScene: { value: composedRT.texture },
      uDepth: { value: sceneRT.depthTexture },
      uSsao: { value: ssaoBlurRT.texture },
      uVolLight: { value: volLightBlurRT.texture },
      uBloom: { value: bloomRT1.texture },
      uTime: sharedUniforms.uTime,
      uCameraNear: sharedUniforms.uCameraNear,
      uCameraFar: sharedUniforms.uCameraFar,
      uCameraPos: sharedUniforms.uWorldCameraPos,
      uDayFactor: sharedUniforms.uDayFactor,
      uSsaoEnabled: { value: 1.0 },
      uContactEnabled: { value: 1.0 },
      uVolLightEnabled: { value: 1.0 },
      uBloomEnabled: { value: 1.0 },
      uBloomIntensity: { value: 0.25 },
      uUnderwater: sharedUniforms.uCameraUnderwater,
      uHurtFlash: { value: 0.0 },
      uExposure: { value: 1.02 },
      uSunsetFactor: sharedUniforms.uSunsetFactor,
    },
    vertexShader: FS_VERT_GLSL1,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uScene;
      uniform sampler2D uDepth;
      uniform sampler2D uSsao;
      uniform sampler2D uVolLight;
      uniform sampler2D uBloom;
      uniform float uTime;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform vec3 uCameraPos;
      uniform float uDayFactor;
      uniform float uSsaoEnabled;
      uniform float uContactEnabled;
      uniform float uVolLightEnabled;
      uniform float uBloomEnabled;
      uniform float uBloomIntensity;
      uniform float uUnderwater;
      uniform float uHurtFlash;
      uniform float uExposure;
      uniform float uSunsetFactor;
      varying vec2 vUv;

      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uCameraNear * uCameraFar) / max(uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear), 0.0001);
      }

      vec3 sanitize(vec3 c) {
        return vec3(
          (c.r >= 0.0 && c.r < 64.0) ? c.r : 0.0,
          (c.g >= 0.0 && c.g < 64.0) ? c.g : 0.0,
          (c.b >= 0.0 && c.b < 64.0) ? c.b : 0.0
        );
      }

      // Stephen Hill Fitted ACES RRT+ODT (zero black lift, deep crisp shadows, warm highlight rolloff)
      vec3 acesFitted(vec3 color) {
        mat3 acesIn = mat3(
          0.59719, 0.07600, 0.02840,
          0.35458, 0.90834, 0.13383,
          0.04823, 0.01566, 0.83777
        );
        mat3 acesOut = mat3(
           1.60475, -0.10208, -0.00327,
          -0.53108,  1.10813, -0.07276,
          -0.07367, -0.00605,  1.07602
        );
        vec3 v = acesIn * color;
        vec3 a = v * (v + 0.0245786) - 0.000090537;
        vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
        return clamp(acesOut * (a / b), 0.0, 1.0);
      }

      void main() {
        vec2 uv = vUv;
        if (uUnderwater > 0.5) {
          // Subtle, comfortable underwater liquid sway (much gentler than before!)
          uv.x += sin(uv.y * 10.5 + uTime * 1.7) * 0.0011;
          uv.y += cos(uv.x * 9.0 + uTime * 1.4) * 0.0009;
          uv = clamp(uv, vec2(0.002), vec2(0.998));
        }

        vec3 col = sanitize(texture2D(uScene, uv).rgb);

        if (uSsaoEnabled > 0.5 || uContactEnabled > 0.5) {
          vec2 aoContact = texture2D(uSsao, uv).rg;
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float protectBright = smoothstep(0.95, 1.85, lum);
          if (uSsaoEnabled > 0.5) {
            col *= mix(clamp(aoContact.r, 0.25, 1.0), 1.0, protectBright * 0.78);
          }
          if (uContactEnabled > 0.5) {
            col *= mix(clamp(aoContact.g, 0.55, 1.0), 1.0, protectBright * 0.85);
          }
        }

        if (uUnderwater > 0.5) {
          // Depth-dependent underwater optics: matches luminous clear water seen from above when shallow,
          // and progressively lowers visibility & deepens color the deeper you dive!
          float subDepth = max(${(WATER_LEVEL + 0.88).toFixed(2)} - uCameraPos.y, 0.0);
          float depthLight = exp(-subDepth * 0.085);
          float rawD = texture2D(uDepth, uv).r;
          bool lookingUpAtSurface = rawD >= 0.99999;

          if (lookingUpAtSurface) {
            // Looking up through Snell's Window: keep sky & sun radiant and clear!
            vec3 upAbsorb = exp(-vec3(0.045, 0.018, 0.026) * min(subDepth, 16.0));
            float upFog = clamp(1.0 - exp(-subDepth * 0.045), 0.0, 0.52);
            vec3 upFogCol = mix(vec3(0.015, 0.038, 0.046), vec3(0.16, 0.34, 0.32), uDayFactor) * depthLight;
            col = mix(col * upAbsorb, upFogCol, upFog);
          } else {
            float linD = linearizeDepth(rawD);
            // Deeper water => higher fog density => progressively lower visibility!
            float uwFogDensity = 0.038 + subDepth * 0.012;
            float fogAmt = 1.0 - exp(-linD * uwFogDensity);
            vec3 depthAbsorb = exp(-vec3(0.055, 0.022, 0.030) * min(linD, 28.0));

            vec3 shallowFog = mix(vec3(0.018, 0.042, 0.048), vec3(0.17, 0.34, 0.31), uDayFactor);
            vec3 deepFog = mix(vec3(0.008, 0.020, 0.028), vec3(0.035, 0.095, 0.105), uDayFactor);
            vec3 uwFogCol = mix(shallowFog, deepFog, smoothstep(1.0, 12.0, subDepth));
            uwFogCol = mix(uwFogCol, vec3(0.22, 0.21, 0.14) * depthLight, uSunsetFactor * 0.42);
            col = mix(col * depthAbsorb, uwFogCol, clamp(fogAmt, 0.0, 0.92));
          }
        }

        if (uVolLightEnabled > 0.5) {
          col += sanitize(texture2D(uVolLight, uv).rgb);
        }
        if (uBloomEnabled > 0.5) {
          col += sanitize(texture2D(uBloom, uv).rgb) * uBloomIntensity;
        }

        col = acesFitted(col * uExposure);
        col = pow(max(col, vec3(0.0001)), vec3(1.0 / 2.2));
        col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);

        float luma = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 warmHigh = mix(vec3(1.02, 1.00, 0.97), vec3(1.06, 0.99, 0.91), uSunsetFactor);
        col *= mix(vec3(0.97, 0.99, 1.03), warmHigh, smoothstep(0.18, 0.78, luma));

        float luma2 = dot(col, vec3(0.299, 0.587, 0.114));
        float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
        col = clamp(mix(vec3(luma2), col, 1.08 + (1.0 - sat) * 0.08), 0.0, 1.0);

        float vig = 1.0 - dot(vUv - 0.5, vUv - 0.5) * (uUnderwater > 0.5 ? 0.58 : 0.22);
        col *= clamp(vig, 0.60, 1.0);

        if (uHurtFlash > 0.01) {
          float edge = smoothstep(0.18, 0.75, length(vUv - 0.5));
          col = mix(col, vec3(0.88, 0.08, 0.08), uHurtFlash * (0.28 + 0.55 * edge));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}
