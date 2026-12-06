import * as THREE from 'three';
import { WATER_LEVEL } from '../../core/constants.js';
import { GLSL3_COMMON } from './common.js';

// ============================================================
// 1. HD ANTI-SHIMMER GLSL3 TERRAIN / CUTOUT / GLASS SHADER
// ============================================================
export function createTerrainMaterial(atlas, sharedUniforms, options = {}) {
  const { alphaTest = 0.0, transparent = false, doubleSided = false } = options;

  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uAlbedoArray: { value: atlas.albedoArray },
      uNormalArray: { value: atlas.normalArray },
      uPbrArray: { value: atlas.pbrArray },
      uShadowMap: sharedUniforms.uShadowMap,
      uShadowMatrix: sharedUniforms.uShadowMatrix,
      uShadowMapFar: sharedUniforms.uShadowMapFar,
      uShadowMatrixFar: sharedUniforms.uShadowMatrixFar,
      uShadowEnabled: sharedUniforms.uShadowEnabled,
      uShadowBias: sharedUniforms.uShadowBias,
      uWeatherMap: sharedUniforms.uWeatherMap,
      uCloudCoverage: sharedUniforms.uCloudCoverage,
      uCloudShadowsEnabled: sharedUniforms.uCloudShadowsEnabled,
      uBounceGIEnabled: sharedUniforms.uBounceGIEnabled,
      uRainPuddlesEnabled: sharedUniforms.uRainPuddlesEnabled,
      uHeldLightEnabled: sharedUniforms.uHeldLightEnabled,
      uHeldLightPos: sharedUniforms.uHeldLightPos,
      uHeldLightColor: sharedUniforms.uHeldLightColor,
      uPointShadowsEnabled: sharedUniforms.uPointShadowsEnabled,
      uVoxelGrid3D: sharedUniforms.uVoxelGrid3D,
      uVoxelGridOrigin: sharedUniforms.uVoxelGridOrigin,
      uPointLightsPos: sharedUniforms.uPointLightsPos,
      uPointLightsCol: sharedUniforms.uPointLightsCol,
      uPointLightsWeight: sharedUniforms.uPointLightsWeight,
      uPointLightCount: sharedUniforms.uPointLightCount,
      uIsReflectionPass: sharedUniforms.uIsReflectionPass,
      uLightDir: sharedUniforms.uLightDir,
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uFogNear: sharedUniforms.uFogNear,
      uFogFar: sharedUniforms.uFogFar,
      uDayFactor: sharedUniforms.uDayFactor,
      uSunsetFactor: sharedUniforms.uSunsetFactor,
      uRainFactor: sharedUniforms.uRainFactor,
      uVoxelAOStrength: sharedUniforms.uVoxelAOStrength,
      uCausticsEnabled: sharedUniforms.uCausticsEnabled,
      uClipPlane: sharedUniforms.uClipPlane,
      uPlayerPos: sharedUniforms.uPlayerPos,
      uAlphaTest: { value: alphaTest },
      uIsGlass: { value: transparent ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      in vec3 aTangent;
      in vec4 aTileUV;
      in vec4 aLightAO;
      in vec3 color;

      uniform float uTime;
      uniform float uRainFactor;
      uniform vec3 uPlayerPos;
      uniform vec3 uLightDir;
      uniform mat4 uShadowMatrix;
      uniform mat4 uShadowMatrixFar;

      out vec2 vUv;
      flat out float vTileLayer;
      out vec3 vColor;
      out vec3 vNormal;
      out vec3 vTangent;
      out vec3 vWorldPos;
      out vec4 vLightAO;
      out vec4 vShadowCoord;
      out vec4 vShadowCoordFar;
      out float vFogDepth;

      void main() {
        vec3 pos = position;
        if (mod(aLightAO.w, 2.0) > 0.5) {
          float gust = sin(pos.x * 0.12 + pos.z * 0.08 - uTime * 1.65) * 0.5 + 0.5;
          float amp = (0.042 + gust * 0.062) * (1.0 + uRainFactor * 1.45);
          float phase = pos.x * 1.15 + pos.z * 0.95 + pos.y * 0.6;
          pos.x += (sin(uTime * 2.2 + phase) * 0.7 + sin(uTime * 4.5 + phase * 1.7) * 0.3) * amp;
          pos.z += (cos(uTime * 1.85 + phase * 1.15) * 0.7 + cos(uTime * 3.9 + phase * 1.5) * 0.3) * amp * 0.85;
          pos.y += sin(uTime * 2.6 + pos.x * 1.4 - pos.z * 1.2) * amp * 0.25;

          vec3 toVert = pos - (uPlayerPos + vec3(0.0, 0.55, 0.0));
          float horizDist = length(toVert.xz);
          float vertDist = abs(toVert.y);
          if (horizDist < 1.45 && vertDist < 1.35) {
            float push = (1.0 - horizDist / 1.45) * (1.0 - vertDist / 1.35);
            push *= push;
            vec2 away = horizDist > 0.02 ? (toVert.xz / horizDist) : vec2(1.0, 0.0);
            pos.xz += away * push * 0.48;
            pos.y -= push * 0.26;
          }
        }

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vUv = uv;
        vec2 tc = aTileUV.xy + aTileUV.zw * 0.5;
        vTileLayer = clamp(floor((1.0 - tc.y) * 16.0) * 16.0 + floor(tc.x * 16.0), 0.0, 127.0);
        vColor = color;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vTangent = normalize(mat3(modelMatrix) * aTangent);
        vLightAO = aLightAO;

        float ndlRaw = clamp(dot(vNormal, normalize(uLightDir)), 0.0, 1.0);
        float sinTheta = sqrt(max(0.0, 1.0 - ndlRaw * ndlRaw));
        vShadowCoord = uShadowMatrix * (worldPos + vec4(vNormal * (0.032 + 0.048 * sinTheta), 0.0));
        vShadowCoordFar = uShadowMatrixFar * (worldPos + vec4(vNormal * (0.12 + 0.22 * sinTheta), 0.0));

        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler3D;
      precision highp sampler2DArray;

      uniform sampler2DArray uAlbedoArray;
      uniform sampler2DArray uNormalArray;
      uniform sampler2DArray uPbrArray;
      uniform sampler2D uShadowMap;
      uniform sampler2D uShadowMapFar;
      uniform float uShadowEnabled;
      uniform float uShadowBias;
      uniform sampler2D uWeatherMap;
      uniform float uCloudCoverage;
      uniform float uCloudShadowsEnabled;
      uniform float uBounceGIEnabled;
      uniform float uRainPuddlesEnabled;
      uniform float uHeldLightEnabled;
      uniform vec3 uHeldLightPos;
      uniform vec3 uHeldLightColor;
      uniform float uPointShadowsEnabled;
      uniform sampler3D uVoxelGrid3D;
      uniform vec3 uVoxelGridOrigin;
      uniform vec4 uPointLightsPos[8];
      uniform vec4 uPointLightsCol[8];
      uniform float uPointLightsWeight[8];
      uniform int uPointLightCount;
      uniform float uIsReflectionPass;
      uniform vec3 uLightDir;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uAmbientColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform float uRainFactor;
      uniform float uVoxelAOStrength;
      uniform float uCausticsEnabled;
      uniform vec4 uClipPlane;
      uniform float uAlphaTest;
      uniform float uIsGlass;

      in vec2 vUv;
      flat in float vTileLayer;
      in vec3 vColor;
      in vec3 vNormal;
      in vec3 vTangent;
      in vec3 vWorldPos;
      in vec4 vLightAO;
      in vec4 vShadowCoord;
      in vec4 vShadowCoordFar;
      in float vFogDepth;

      out vec4 fragColor;

      ${GLSL3_COMMON}

      float causticLayer(vec2 p, float t) {
        vec2 a = p * 0.68 + vec2(t * 0.36, t * 0.24);
        vec2 b = p * 0.94 - vec2(t * 0.28, -t * 0.38);
        float w1 = sin(a.x * 3.1 + cos(a.y * 2.8 + t * 1.1)) * cos(a.y * 3.2 + sin(a.x * 2.6 - t * 0.95));
        float w2 = sin(b.x * 3.5 - sin(b.y * 2.9 - t * 1.25)) * cos(b.y * 3.0 + cos(b.x * 2.7 + t * 1.1));
        return safePow(clamp(1.0 - abs(w1 + w2) * 0.72, 0.0, 1.0), 3.4);
      }

      void main() {
        if (dot(vWorldPos, uClipPlane.xyz) + uClipPlane.w < 0.0) discard;

        vec3 uvl = vec3(vUv, vTileLayer);
        vec4 texColor = texture(uAlbedoArray, uvl);
        if (uAlphaTest > 0.0) {
          float cutoff = mix(uAlphaTest, uAlphaTest * 0.58, smoothstep(18.0, 95.0, vFogDepth));
          if (texColor.a < cutoff) discard;
        }

        vec3 albedo = texColor.rgb * vColor;
        vec4 pbr = texture(uPbrArray, uvl);
        float roughness = pbr.r;
        float metallic = pbr.g;
        float emissive = pbr.b;
        float wetMask = pbr.a;

        bool isRefl = uIsReflectionPass > 0.5;
        vec3 Ngeo = normalize(vNormal + vec3(0.0, 1e-6, 0.0));
        vec3 N = Ngeo;
        if (!isRefl) {
          vec3 T = normalize(vTangent + vec3(1e-6, 0.0, 0.0));
          vec3 B = normalize(cross(Ngeo, T) + vec3(0.0, 0.0, 1e-6));
          vec3 mapN = texture(uNormalArray, uvl).xyz * 2.0 - 1.0;
          float normalStrength = mix(0.68, 0.08, smoothstep(20.0, 95.0, vFogDepth));
          N = normalize(T * mapN.x * normalStrength + B * mapN.y * normalStrength + Ngeo);

          float puddleNoise = sin(vWorldPos.x * 0.65 + cos(vWorldPos.z * 0.72)) * 0.5 + 0.5;
          float puddleMask = smoothstep(0.28, 0.76, puddleNoise);
          float exposedRain = uRainFactor * smoothstep(0.62, 0.95, vLightAO.y) * max(Ngeo.y, 0.0) * wetMask * uRainPuddlesEnabled;
          float puddle = exposedRain * puddleMask;
          float shoreDamp = (1.0 - smoothstep(0.0, 1.35, abs(vWorldPos.y - ${(WATER_LEVEL + 0.88).toFixed(2)}))) * max(Ngeo.y, 0.0) * wetMask * 0.48 * uRainPuddlesEnabled;
          float totalWet = clamp(exposedRain + shoreDamp, 0.0, 1.0);
          albedo *= mix(1.0, 0.64, totalWet * 0.85);
          roughness = mix(roughness, 0.045, clamp(puddle * 0.96 + exposedRain * 0.48 + shoreDamp * 0.55, 0.0, 0.96));
          if (puddle > 0.12 && vFogDepth < 42.0) {
            vec2 rp = vWorldPos.xz * 1.8;
            vec2 cell = floor(rp);
            vec2 f = fract(rp) - 0.5;
            float rnd = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
            float ph = fract(uTime * 1.85 + rnd);
            float distR = length(f);
            float ring = cos((distR - ph * 0.44) * 34.0) * exp(-abs(distR - ph * 0.44) * 16.0) * (1.0 - ph);
            vec2 rDir = f / max(distR, 0.04);
            N = normalize(mix(N, normalize(vec3(rDir.x * ring * 0.24, 1.0, rDir.y * ring * 0.24)), puddle * 0.88));
          }
        }

        float voxelAO = mix(1.0, vLightAO.x, uVoxelAOStrength);
        float skyLight = safePow(clamp(vLightAO.y, 0.0, 1.0), 1.35);
        float blockLight = safePow(clamp(vLightAO.z, 0.0, 1.0), 1.45);

        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-6));
        vec3 H = normalize(L + V);

        float isFoliage = mod(vLightAO.w, 2.0);
        float ndotl = max(dot(N, L), 0.0);
        float ndotv = max(dot(N, V), 0.001);
        float ndoth = max(dot(N, H), 0.0);
        float shadow = 1.0;
        if (!isRefl) {
          float folBias = isFoliage > 0.5 ? uShadowBias * 1.55 : uShadowBias;
          shadow = sampleDualCascadeShadow(
            uShadowMap, vShadowCoord, uShadowMapFar, vShadowCoordFar,
            max(dot(Ngeo, L), 0.0), uShadowEnabled, folBias
          );
        }
        float cloudShadow = sampleCloudShadow(
          uWeatherMap, vWorldPos, L, uTime, uCloudCoverage, uRainFactor, uCloudShadowsEnabled
        );

        float sunVis = smoothstep(0.05, 0.42, vLightAO.y) * shadow * cloudShadow;
        vec3 directLight = uSunColor * ndotl * sunVis * (1.0 - uRainFactor * 0.58);

        vec3 sssGlow = vec3(0.0);
        if (!isRefl && isFoliage > 0.5) {
          float backLight = safePow(max(dot(-V, L), 0.0), 2.8);
          float wrapLight = max(0.0, (dot(Ngeo, L) + 0.58) / 1.58);
          sssGlow = albedo * uSunColor * (backLight * 0.52 + wrapLight * 0.24) * sunVis * (1.0 - uRainFactor * 0.6);
        }

        vec3 groundBounce = uAmbientColor * vec3(0.48, 0.42, 0.36) * 0.28;
        vec3 hemiSky = mix(groundBounce, uAmbientColor * 0.98, N.y * 0.5 + 0.5);
        vec3 hemiLight = hemiSky * (0.06 + 0.94 * skyLight) * voxelAO;
        if (!isRefl && uBounceGIEnabled > 0.5) {
          float bounceDir = clamp(0.64 - N.y * 0.40, 0.14, 1.0);
          vec3 warmBounceTint = mix(vec3(0.32, 0.38, 0.24), vec3(0.62, 0.38, 0.20), uSunsetFactor);
          float inSunRegion = smoothstep(0.18, 0.88, vLightAO.y) * cloudShadow;
          vec3 bounceGI = uSunColor * warmBounceTint * 0.18 * bounceDir * inSunRegion * (0.40 + 0.60 * voxelAO) * (1.0 - uRainFactor * 0.70) * uDayFactor;
          hemiLight += bounceGI;
        }

        float flicker = 0.97 + 0.03 * sin(uTime * 7.2 + vWorldPos.x * 1.9 + vWorldPos.z * 2.1);
        vec3 bakedWarm = vec3(1.26, 0.90, 0.52) * blockLight * 1.18 * flicker * (0.50 + 0.50 * voxelAO);
        vec3 warmBlockLight = bakedWarm;
        vec3 ptSpec = vec3(0.0);
        if (!isRefl && uPointLightCount > 0 && vFogDepth < 52.0) {
          float covMask = 0.0;
          vec3 ptDiff = evalShadowedPointLights(
            uVoxelGrid3D, uVoxelGridOrigin,
            uPointLightsPos, uPointLightsCol, uPointLightsWeight, uPointLightCount,
            vWorldPos, N, Ngeo, V, roughness,
            uTime, uPointShadowsEnabled, vFogDepth, covMask, ptSpec
          );
          float bounceKeep = uPointShadowsEnabled > 0.5 ? mix(1.0, 0.44, covMask) : mix(1.0, 0.60, covMask);
          warmBlockLight = bakedWarm * bounceKeep + ptDiff * (0.60 + 0.40 * voxelAO);
        } else if (!isRefl) {
          warmBlockLight += evalHeldDynamicLight(vWorldPos, N, uHeldLightPos, uHeldLightColor, uTime, uHeldLightEnabled);
        }

        float faceShade = Ngeo.y > 0.5 ? 1.04 : (Ngeo.y < -0.5 ? 0.64 : (abs(Ngeo.x) > 0.5 ? 0.88 : 0.94));
        if (isFoliage > 0.5) faceShade = mix(faceShade, 0.96, 0.58);

        float distSpecDamp = mix(1.0, 0.35, smoothstep(25.0, 110.0, vFogDepth));
        float a2 = max(0.02, roughness * roughness);
        float denom = ndoth * ndoth * (a2 - 1.0) + 1.0;
        float D = a2 / (3.14159 * denom * denom + 0.0001);
        vec3 F0 = mix(vec3(0.04), albedo, metallic);
        vec3 F = F0 + (1.0 - F0) * safePow(1.0 - max(dot(H, V), 0.0), 5.0);
        vec3 specDirect = F * D * 0.24 * ndotl * sunVis * uSunColor * distSpecDamp;

        vec3 R = reflect(-V, N);
        vec3 envColor = computeSkyColor(R, uSunDir, uDayFactor, uSunsetFactor, uRainFactor);
        float fresnelView = safePow(1.0 - ndotv, 5.0);
        vec3 Fenv = F0 + (max(vec3(1.0 - roughness), F0) - F0) * fresnelView;
        float glossyMask = (1.0 - roughness) * (1.0 - roughness);
        float reflStrength = mix(glossyMask * 0.82, 0.94, metallic);
        vec3 envReflect = envColor * Fenv * reflStrength * (0.12 + 0.88 * skyLight) * voxelAO;

        vec3 caustics = vec3(0.0);
        float waterSurface = ${(WATER_LEVEL + 0.88).toFixed(2)};
        if (!isRefl && uCausticsEnabled > 0.5 && vWorldPos.y < waterSurface && Ngeo.y > -0.15) {
          float depthBelow = waterSurface - vWorldPos.y;
          vec2 cp = vWorldPos.xz + N.xz * 0.16;
          float cR = causticLayer(cp + vec2(0.028, 0.012), uTime);
          float cG = causticLayer(cp, uTime);
          float cB = causticLayer(cp - vec2(0.028, 0.012), uTime);
          float atten = exp(-depthBelow * 0.22) * smoothstep(0.0, 0.24, depthBelow) * uDayFactor * (0.28 + 0.72 * shadow);
          caustics = vec3(cR * 1.02, cG * 0.98, cB * 0.88) * uSunColor * atten * 0.26 * max(N.y * 0.75 + 0.25, 0.0);
        }

        vec3 diffuseAlbedo = albedo * (1.0 - metallic * 0.74);
        vec3 colorOut = diffuseAlbedo * (directLight + hemiLight + warmBlockLight) * faceShade;
        colorOut += sssGlow + specDirect + ptSpec + envReflect + caustics;

        float totalEmit = max(emissive, step(1.5, vLightAO.w) * 0.8);
        colorOut += albedo * totalEmit * 1.65;

        vec3 viewDir = normalize(vWorldPos - cameraPosition + vec3(1e-6));
        float mistDrift = 0.80 + 0.20 * sin(vWorldPos.x * 0.048 + uTime * 0.20) * cos(vWorldPos.z * 0.048 - uTime * 0.15);
        float valleyH = exp(-max(0.0, vWorldPos.y - ${WATER_LEVEL.toFixed(1)}) * 0.11);
        float valleyMist = (1.0 - exp(-max(0.0, vFogDepth - 48.0) * 0.0028)) * valleyH * mistDrift * (0.04 + uSunsetFactor * 0.22 + uRainFactor * 0.22);

        float fogT = smoothstep(uFogNear, uFogFar, vFogDepth);
        fogT = clamp(fogT * fogT * (0.35 + 0.65 * fogT) + valleyMist, 0.0, 1.0);
        vec3 aerialFog = computeSkyColor(vec3(viewDir.x, max(viewDir.y, 0.004), viewDir.z), uSunDir, uDayFactor, uSunsetFactor, uRainFactor);
        float sunForward = safePow(max(dot(viewDir, normalize(uSunDir)), 0.0), 5.0) * smoothstep(-0.08, 0.14, uSunDir.y) * (1.0 - uRainFactor * 0.78);
        aerialFog += mix(vec3(0.95, 0.82, 0.58), vec3(1.42, 0.64, 0.22), uSunsetFactor) * sunForward * (0.12 + 0.30 * valleyMist);
        colorOut = mix(colorOut, aerialFog, fogT);

        float alpha = uIsGlass > 0.5 ? clamp(texColor.a + fresnelView * 0.45, 0.14, 0.96) : texColor.a;
        fragColor = vec4(clamp(colorOut, vec3(0.0), vec3(24.0)), alpha);
      }
    `,
    transparent,
    depthWrite: !transparent,
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
}

// ============================================================
// 2. ENTITY SHADOW-RECEIVING SHADER (Mobs & 3D Player Character)
// ============================================================
export function createEntityMaterial(colorHex, sharedUniforms) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uEmissive: { value: new THREE.Color(0x000000) },
      uShadowMap: sharedUniforms.uShadowMap,
      uShadowMatrix: sharedUniforms.uShadowMatrix,
      uShadowMapFar: sharedUniforms.uShadowMapFar,
      uShadowMatrixFar: sharedUniforms.uShadowMatrixFar,
      uShadowEnabled: sharedUniforms.uShadowEnabled,
      uShadowBias: sharedUniforms.uShadowBias,
      uWeatherMap: sharedUniforms.uWeatherMap,
      uCloudCoverage: sharedUniforms.uCloudCoverage,
      uCloudShadowsEnabled: sharedUniforms.uCloudShadowsEnabled,
      uHeldLightEnabled: sharedUniforms.uHeldLightEnabled,
      uHeldLightPos: sharedUniforms.uHeldLightPos,
      uHeldLightColor: sharedUniforms.uHeldLightColor,
      uPointShadowsEnabled: sharedUniforms.uPointShadowsEnabled,
      uVoxelGrid3D: sharedUniforms.uVoxelGrid3D,
      uVoxelGridOrigin: sharedUniforms.uVoxelGridOrigin,
      uPointLightsPos: sharedUniforms.uPointLightsPos,
      uPointLightsCol: sharedUniforms.uPointLightsCol,
      uPointLightsWeight: sharedUniforms.uPointLightsWeight,
      uPointLightCount: sharedUniforms.uPointLightCount,
      uLightDir: sharedUniforms.uLightDir,
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uFogNear: sharedUniforms.uFogNear,
      uFogFar: sharedUniforms.uFogFar,
      uDayFactor: sharedUniforms.uDayFactor,
      uSunsetFactor: sharedUniforms.uSunsetFactor,
      uRainFactor: sharedUniforms.uRainFactor,
      uClipPlane: sharedUniforms.uClipPlane,
      uLocalLight: { value: new THREE.Vector2(1.0, 0.0) },
    },
    vertexShader: /* glsl */ `
      uniform mat4 uShadowMatrix;
      uniform mat4 uShadowMatrixFar;
      out vec3 vNormal;
      out vec3 vWorldPos;
      out vec4 vShadowCoord;
      out vec4 vShadowCoordFar;
      out float vFogDepth;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vShadowCoord = uShadowMatrix * (worldPos + vec4(vNormal * 0.04, 0.0));
        vShadowCoordFar = uShadowMatrixFar * (worldPos + vec4(vNormal * 0.09, 0.0));
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler3D;
      uniform vec3 uColor;
      uniform vec3 uEmissive;
      uniform sampler2D uShadowMap;
      uniform sampler2D uShadowMapFar;
      uniform float uShadowEnabled;
      uniform float uShadowBias;
      uniform sampler2D uWeatherMap;
      uniform float uCloudCoverage;
      uniform float uCloudShadowsEnabled;
      uniform float uHeldLightEnabled;
      uniform vec3 uHeldLightPos;
      uniform vec3 uHeldLightColor;
      uniform float uPointShadowsEnabled;
      uniform sampler3D uVoxelGrid3D;
      uniform vec3 uVoxelGridOrigin;
      uniform vec4 uPointLightsPos[8];
      uniform vec4 uPointLightsCol[8];
      uniform float uPointLightsWeight[8];
      uniform int uPointLightCount;
      uniform vec3 uLightDir;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uAmbientColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform float uRainFactor;
      uniform vec4 uClipPlane;
      uniform vec2 uLocalLight;

      in vec3 vNormal;
      in vec3 vWorldPos;
      in vec4 vShadowCoord;
      in vec4 vShadowCoordFar;
      in float vFogDepth;

      out vec4 fragColor;

      ${GLSL3_COMMON}

      void main() {
        if (dot(vWorldPos, uClipPlane.xyz) + uClipPlane.w < 0.0) discard;

        vec3 N = normalize(vNormal + vec3(0.0, 1e-6, 0.0));
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-6));
        float ndotl = max(dot(N, L), 0.0);
        float shadow = sampleDualCascadeShadow(
          uShadowMap, vShadowCoord, uShadowMapFar, vShadowCoordFar,
          ndotl, uShadowEnabled, uShadowBias
        );
        float cloudShadow = sampleCloudShadow(
          uWeatherMap, vWorldPos, L, uTime, uCloudCoverage, uRainFactor, uCloudShadowsEnabled
        );

        float skyL = clamp(uLocalLight.x, 0.1, 1.0);
        float blkL = clamp(uLocalLight.y, 0.0, 1.0);

        vec3 direct = uSunColor * ndotl * shadow * cloudShadow * smoothstep(0.05, 0.4, skyL) * (1.0 - uRainFactor * 0.55);
        vec3 hemi = uAmbientColor * (0.55 + 0.45 * N.y) * (0.12 + 0.88 * skyL);
        vec3 bakedBlk = vec3(1.26, 0.90, 0.52) * blkL * 1.15;
        vec3 blockLight = bakedBlk;
        vec3 ptSpec = vec3(0.0);
        if (uPointLightCount > 0 && vFogDepth < 52.0) {
          float covMask = 0.0;
          vec3 ptDiff = evalShadowedPointLights(
            uVoxelGrid3D, uVoxelGridOrigin,
            uPointLightsPos, uPointLightsCol, uPointLightsWeight, uPointLightCount,
            vWorldPos, N, N, V, 0.72,
            uTime, uPointShadowsEnabled, vFogDepth, covMask, ptSpec
          );
          float keepB = uPointShadowsEnabled > 0.5 ? mix(1.0, 0.44, covMask) : mix(1.0, 0.60, covMask);
          blockLight = bakedBlk * keepB + ptDiff;
        } else {
          blockLight += evalHeldDynamicLight(vWorldPos, N, uHeldLightPos, uHeldLightColor, uTime, uHeldLightEnabled);
        }

        vec3 col = uColor * (direct + hemi + blockLight) + ptSpec + uEmissive;

        float fogT = smoothstep(uFogNear, uFogFar, vFogDepth);
        vec3 viewDir = normalize(vWorldPos - cameraPosition + vec3(1e-6));
        vec3 aerial = computeSkyColor(vec3(viewDir.x, max(viewDir.y, 0.03), viewDir.z), uSunDir, uDayFactor, uSunsetFactor, uRainFactor);
        col = mix(col, aerial, fogT * fogT);

        fragColor = vec4(clamp(col, vec3(0.0), vec3(24.0)), 1.0);
      }
    `,
  });
}

// ============================================================
// 3. SHADOW DEPTH MATERIALS
// ============================================================
export function createShadowDepthMaterial(atlas, sharedUniforms, isCutout = false) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uAlbedoArray: { value: atlas.albedoArray },
      uTime: sharedUniforms.uTime,
      uRainFactor: sharedUniforms.uRainFactor,
      uAlphaTest: { value: isCutout ? 0.45 : 0.0 },
    },
    vertexShader: /* glsl */ `
      in vec4 aTileUV;
      in vec4 aLightAO;
      uniform float uTime;
      uniform float uRainFactor;
      out vec2 vUv;
      flat out float vTileLayer;
      void main() {
        if (aLightAO.w >= 3.5) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec3 pos = position;
        if (mod(aLightAO.w, 2.0) > 0.5) {
          float gust = sin(pos.x * 0.12 + pos.z * 0.08 - uTime * 1.65) * 0.5 + 0.5;
          float amp = (0.042 + gust * 0.062) * (1.0 + uRainFactor * 1.45);
          float phase = pos.x * 1.15 + pos.z * 0.95 + pos.y * 0.6;
          pos.x += (sin(uTime * 2.2 + phase) * 0.7 + sin(uTime * 4.5 + phase * 1.7) * 0.3) * amp;
          pos.z += (cos(uTime * 1.85 + phase * 1.15) * 0.7 + cos(uTime * 3.9 + phase * 1.5) * 0.3) * amp * 0.85;
          pos.y += sin(uTime * 2.6 + pos.x * 1.4 - pos.z * 1.2) * amp * 0.25;
        }
        vUv = uv;
        vec2 tc = aTileUV.xy + aTileUV.zw * 0.5;
        vTileLayer = clamp(floor((1.0 - tc.y) * 16.0) * 16.0 + floor(tc.x * 16.0), 0.0, 127.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler2DArray;
      uniform sampler2DArray uAlbedoArray;
      uniform float uAlphaTest;
      in vec2 vUv;
      flat in float vTileLayer;
      out vec4 fragColor;
      void main() {
        if (uAlphaTest > 0.0 && texture(uAlbedoArray, vec3(vUv, vTileLayer)).a < uAlphaTest) discard;
        fragColor = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0);
      }
    `,
    side: isCutout ? THREE.DoubleSide : THREE.FrontSide,
  });
}

export function createEntityShadowMaterial() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: /* glsl */ `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      out vec4 fragColor;
      void main() {
        fragColor = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0);
      }
    `,
  });
}
