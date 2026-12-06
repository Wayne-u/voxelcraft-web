import * as THREE from 'three';
import { GLSL3_COMMON } from './common.js';

// ============================================================
// RDR2 DYNAMIC TURBID LAKE WATER SHADER
// - Gentle real-time vertex swell undulation (lapping shorelines without block clipping)
// - Single-pass analytical 6-octave domain-warped exponential wave spectrum + wind-gust patches
// - Natural turbid freshwater optics (soft shallow riverbed -> rich opaque dark lake body)
// - High-contrast Schlick Fresnel, 3-tap planar reflection, GGX sun glints & 16 interactive ripples
// ============================================================
export function createWaterMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uAmbientColor: sharedUniforms.uAmbientColor,
      uFogNear: sharedUniforms.uFogNear,
      uFogFar: sharedUniforms.uFogFar,
      uDayFactor: sharedUniforms.uDayFactor,
      uSunsetFactor: sharedUniforms.uSunsetFactor,
      uRainFactor: sharedUniforms.uRainFactor,
      uReflectionMap: sharedUniforms.uReflectionMap,
      uSceneColorMap: sharedUniforms.uSceneColorMap,
      uSceneDepthMap: sharedUniforms.uSceneDepthMap,
      uResolution: sharedUniforms.uResolution,
      uCameraNear: sharedUniforms.uCameraNear,
      uCameraFar: sharedUniforms.uCameraFar,
      uPlanarReflectionEnabled: sharedUniforms.uPlanarReflectionEnabled,
      uCameraUnderwater: sharedUniforms.uCameraUnderwater,
      uWeatherMap: sharedUniforms.uWeatherMap,
      uCloudCoverage: sharedUniforms.uCloudCoverage,
      uCloudShadowsEnabled: sharedUniforms.uCloudShadowsEnabled,
      uPointShadowsEnabled: sharedUniforms.uPointShadowsEnabled,
      uVoxelGrid3D: sharedUniforms.uVoxelGrid3D,
      uVoxelGridOrigin: sharedUniforms.uVoxelGridOrigin,
      uPointLightsPos: sharedUniforms.uPointLightsPos,
      uPointLightsCol: sharedUniforms.uPointLightsCol,
      uPointLightsWeight: sharedUniforms.uPointLightsWeight,
      uPointLightCount: sharedUniforms.uPointLightCount,
      uLightDir: sharedUniforms.uLightDir,
      uShadowMap: sharedUniforms.uShadowMap,
      uShadowMatrix: sharedUniforms.uShadowMatrix,
      uShadowEnabled: sharedUniforms.uShadowEnabled,
      uRipples: sharedUniforms.uRipples,
    },
    vertexShader: /* glsl */ `
      in vec4 aLightAO;

      out vec3 vWorldPos;
      out vec3 vNormal;
      out vec4 vLightAO;
      out float vFogDepth;

      void main() {
        // Keep greedy-merged water mesh strictly watertight (zero T-junction chunk-border cracks!);
        // all dynamic wave swells, wind gusts & lapping shorelines are driven analytically per-pixel.
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vLightAO = aLightAO;

        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler3D;

      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uLightDir;
      uniform vec3 uSunColor;
      uniform vec3 uAmbientColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform float uRainFactor;
      uniform sampler2D uReflectionMap;
      uniform sampler2D uSceneColorMap;
      uniform sampler2D uSceneDepthMap;
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform float uPlanarReflectionEnabled;
      uniform float uCameraUnderwater;
      uniform sampler2D uWeatherMap;
      uniform float uCloudCoverage;
      uniform float uCloudShadowsEnabled;
      uniform float uPointShadowsEnabled;
      uniform sampler3D uVoxelGrid3D;
      uniform vec3 uVoxelGridOrigin;
      uniform vec4 uPointLightsPos[8];
      uniform vec4 uPointLightsCol[8];
      uniform float uPointLightsWeight[8];
      uniform int uPointLightCount;
      uniform sampler2D uShadowMap;
      uniform mat4 uShadowMatrix;
      uniform float uShadowEnabled;
      uniform vec4 uRipples[16];

      in vec3 vWorldPos;
      in vec3 vNormal;
      in vec4 vLightAO;
      in float vFogDepth;

      out vec4 fragColor;

      ${GLSL3_COMMON}

      float linearizeDepth(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uCameraNear * uCameraFar) / max(uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear), 0.0001);
      }

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      // C2-continuous analytical 2D value noise returning vec3(value, dVal/dx, dVal/dy)
      // Drives organic curved liquid ripples & meandering swells with ZERO straight-line stripes!
      vec3 noised2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);

        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));

        float k0 = a;
        float k1 = b - a;
        float k2 = c - a;
        float k3 = a - b - c + d;

        float val = k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y;
        vec2 grad = du * vec2(k1 + k3 * u.y, k2 + k3 * u.x);
        return vec3(val, grad);
      }

      // RDR2 Flat Iron Lake Serene Dynamic Liquid Swells:
      // Bold, smooth, unhurried low-to-mid-frequency rolling swells + clean subtle breeze sheen (ZERO high-freq clutter or linear stripes!)
      vec4 evalRDR2Waves(vec2 p, float t, float medFade, float fineFade) {
        vec2 slope = vec2(0.0);
        float hSum = 0.0;

        // Soft drifting 2D breeze patches
        float gustN = vnoise(p * 0.052 + vec2(-t * 0.11, -t * 0.07));
        float gust = 0.58 + 0.66 * smoothstep(0.20, 0.85, gustN);

        // Octave 0: Broad, fluid, rolling lake swells (wavelength ~6-9m) + smooth domain-warp basis
        vec3 n0 = noised2D(p * 0.16 + vec2(t * 0.24, t * 0.16));
        hSum += (n0.x - 0.5) * 0.36;
        slope += n0.yz * 0.135;

        // Long meandering liquid swell curved strongly by 2D noise (graceful rolling motion, never straight!)
        {
          vec2 sd = vec2(0.81, 0.58);
          float ph = dot(p, sd) * 0.30 + (n0.x - 0.5) * 3.8 - t * 1.38;
          float sw = sin(ph) * 0.5;
          float dsw = cos(ph) * 0.5;
          vec2 dph = sd * 0.30 + n0.yz * (0.16 * 3.8);
          hSum += sw * 0.20;
          slope += dph * (dsw * 0.215);
        }

        // Octave 1: Strong, smooth counter-flowing curved cross-swells warped by Octave 0
        const mat2 R1 = mat2(0.80, -0.60, 0.60, 0.80);
        const mat2 R1T = mat2(0.80, 0.60, -0.60, 0.80);
        vec2 q1 = R1 * p * 0.32 + vec2(-t * 0.34, t * 0.25) + n0.yz * 0.72;
        vec3 n1 = noised2D(q1);
        vec2 g1 = R1T * n1.yz;
        hSum += (n1.x - 0.5) * 0.25;
        slope += g1 * 0.170;

        // Octave 2: Clean sinuous medium liquid wavelets (curves reflections smoothly without busy choppiness)
        vec2 warpMed = (n0.yz * 0.52 + g1 * 0.48);
        {
          float mW = (0.34 + 0.66 * medFade) * gust;
          const mat2 R2 = mat2(-0.54, 0.84, -0.84, -0.54);
          const mat2 R2T = mat2(-0.54, -0.84, 0.84, -0.54);
          vec2 q2 = R2 * p * 0.62 + vec2(t * 0.48, -t * 0.34) + warpMed * 0.68;
          vec3 n2 = noised2D(q2);
          vec2 g2 = R2T * n2.yz;
          hSum += (n2.x - 0.5) * 0.115 * mW;
          slope += g2 * (0.118 * mW);
          warpMed = warpMed * 0.55 + g2 * 0.40;
        }

        // Octave 3: Restrained gentle breeze ripples (keeps surface glossy & legible, never cluttered)
        if (medFade > 0.01) {
          float mW = medFade * gust;
          const mat2 R3 = mat2(0.32, 0.95, -0.95, 0.32);
          const mat2 R3T = mat2(0.32, -0.95, 0.95, 0.32);
          vec2 q3 = R3 * p * 1.28 + vec2(-t * 0.62, -t * 0.44) + warpMed * 0.44;
          vec3 n3 = noised2D(q3);
          vec2 g3 = R3T * n3.yz;
          hSum += (n3.x - 0.5) * 0.036 * mW;
          slope += g3 * (0.052 * mW);
        }

        // Octave 4: Whisper-fine silk micro-sheen up close (zero noisy high-freq buzz!)
        if (fineFade > 0.01) {
          float fW = fineFade * gust;
          const mat2 R4 = mat2(-0.88, -0.47, 0.47, -0.88);
          const mat2 R4T = mat2(-0.88, 0.47, -0.47, -0.88);
          vec2 q4 = R4 * p * 2.55 + vec2(t * 0.78, t * 0.52) + warpMed * 0.28;
          vec3 n4 = noised2D(q4);
          hSum += (n4.x - 0.5) * 0.012 * fW;
          slope += (R4T * n4.yz) * (0.022 * fW);
        }

        // Analytical raindrop impact rings during rain
        if (uRainFactor > 0.05 && fineFade > 0.02) {
          vec2 rp = p * 1.55;
          vec2 cell = floor(rp);
          vec2 f = fract(rp) - 0.5;
          float rnd = hash21(cell);
          float phase = fract(t * 1.65 + rnd);
          float dist = length(f);
          float delta = dist - phase * 0.45;
          float ringSlope = cos(delta * 38.0) * exp(-abs(delta) * 18.0) * (1.0 - phase);
          vec2 rDir = f / max(dist, 0.04);
          slope += rDir * ringSlope * 0.46 * uRainFactor * fineFade;
        }

        float crest = smoothstep(0.14, 0.34, hSum) * (0.18 + uRainFactor * 0.48) * medFade;
        return vec4(slope, hSum, crest);
      }

      // Live expanding double-wavefront physical ripples from Player footsteps, jumps, wake & Mobs
      vec3 evalInteractiveRipples(vec2 wp, float t) {
        vec2 slope = vec2(0.0);
        float foam = 0.0;
        for (int i = 0; i < 16; i++) {
          vec4 rip = uRipples[i];
          if (rip.w <= 0.001) continue;
          float age = t - rip.z;
          if (age < 0.0 || age > 3.2) continue;

          vec2 diff = wp - rip.xy;
          float dist = length(diff);
          float radius = age * 2.85 + 0.18;
          float delta = dist - radius;
          if (abs(delta) > 2.0) continue;

          float env1 = exp(-delta * delta * 4.2) * exp(-age * 1.05) * rip.w;
          float delta2 = delta + 0.52;
          float env2 = exp(-delta2 * delta2 * 5.0) * exp(-age * 1.25) * rip.w * 0.55;
          float phase1 = delta * 14.5 - age * 4.5;
          float phase2 = delta2 * 16.0 - age * 5.0;

          float dR = cos(phase1) * env1 * 0.72 + cos(phase2) * env2 * 0.52;
          vec2 dir = diff / max(dist, 0.04);
          slope += dir * dR;

          float ringCrest = max(0.0, sin(phase1 + 0.5)) * env1 + max(0.0, sin(phase2 + 0.5)) * env2 * 0.55;
          foam += ringCrest * smoothstep(1.9, 0.0, age) * 0.46;
        }
        return vec3(slope, clamp(foam, 0.0, 0.50));
      }

      vec3 computeWaterNormal(vec2 p, float t, float dist, float footprint, out float rippleFoam, out float whitecap, out float waveH) {
        float fineFade = 1.0 - smoothstep(14.0, 56.0, footprint);
        float medFade = 1.0 - smoothstep(34.0, 136.0, footprint);
        float distDamp = mix(1.0, 0.26, smoothstep(26.0, 190.0, footprint));

        vec4 w = evalRDR2Waves(p, t, medFade, fineFade);
        float slopeScale = (0.48 + uRainFactor * 0.22) * distDamp;
        vec2 baseSlope = -w.xy * slopeScale;

        vec3 inter = dist < 56.0 ? evalInteractiveRipples(p, t) : vec3(0.0);
        rippleFoam = inter.z;
        whitecap = w.w * distDamp;
        waveH = w.z;
        return normalize(vec3(baseSlope.x + inter.x, 1.0, baseSlope.y + inter.y));
      }

      // Smooth Continuous Sunlight Penetration Glow inside Water Volume (zero shadow-slice mosaic, zero milky haze!)
      vec3 evalWaterTyndallShafts(vec3 entryPos, vec3 V, vec3 L, float waterDepth, float cloudShadow, float sunAbove, float skyLight) {
        if (sunAbove < 0.04 || waterDepth < 0.25) return vec3(0.0);
        vec3 viewRefr = normalize(vec3(-V.x * 0.75, -max(abs(V.y), 0.28), -V.z * 0.75));
        vec3 sunRefr = normalize(vec3(L.x * 0.75, max(L.y, 0.28), L.z * 0.75));

        // Sample smooth wave-focused sunbeam curtains at two clean depths along the refracted ray
        float d1 = min(waterDepth * 0.35, 1.4);
        float d2 = min(waterDepth * 0.72, 3.2);
        vec3 p1 = entryPos + viewRefr * d1;
        vec3 p2 = entryPos + viewRefr * d2;
        vec2 s1 = p1.xz + sunRefr.xz * (max(entryPos.y - p1.y, 0.0) / max(sunRefr.y, 0.26));
        vec2 s2 = p2.xz + sunRefr.xz * (max(entryPos.y - p2.y, 0.0) / max(sunRefr.y, 0.26));

        float beam1 = vnoise(s1 * 0.55 + vec2(uTime * 0.24, uTime * 0.16));
        float beam2 = vnoise(s2 * 0.72 + vec2(-uTime * 0.18, uTime * 0.26));
        float curtain = smoothstep(0.32, 0.86, beam1 * 0.55 + beam2 * 0.45);
        float depthWeight = (1.0 - exp(-waterDepth * 0.55)) * exp(-waterDepth * 0.10);

        float cosAng = dot(viewRefr, -sunRefr);
        float phase = 0.45 + 0.95 * safePow(max(cosAng * 0.5 + 0.5, 0.0), 3.0);

        float shaftStr = curtain * curtain * depthWeight * phase * sunAbove * cloudShadow * (1.0 - uRainFactor * 0.78) * smoothstep(0.12, 0.65, skyLight);
        vec3 shaftTint = mix(vec3(0.10, 0.24, 0.22), vec3(0.32, 0.24, 0.12), uSunsetFactor);
        return uSunColor * shaftTint * clamp(shaftStr * 0.22, 0.0, 0.16);
      }

      void main() {
        vec2 screenUV = clamp(gl_FragCoord.xy / max(uResolution, vec2(1.0)), vec2(0.001), vec2(0.999));
        vec3 V = normalize(cameraPosition - vWorldPos + vec3(1e-6));
        vec3 L = normalize(uLightDir);

        float grazing = max(abs(V.y), 0.14);
        float footprint = clamp(vFogDepth / (grazing * 0.82 + 0.18), 1.0, 420.0);

        float rippleFoam = 0.0;
        float whitecap = 0.0;
        float waveH = 0.0;
        vec3 N = vNormal.y > 0.5 ? computeWaterNormal(vWorldPos.xz, uTime, vFogDepth, footprint, rippleFoam, whitecap, waveH) : normalize(vNormal);
        if (!gl_FrontFacing) N = -N;

        float sceneDepthRaw = texture(uSceneDepthMap, screenUV).r;
        float sceneLinDepth = linearizeDepth(sceneDepthRaw);
        float waterLinDepth = linearizeDepth(gl_FragCoord.z);
        float waterDepth = max(sceneLinDepth - waterLinDepth, 0.0);

        // Clean gentle wave-rippled underwater refraction (zero blocky mosaic smearing!)
        float refrScale = clamp(waterDepth * 0.0085, 0.0, 0.013) * mix(1.0, 0.22, smoothstep(16.0, 96.0, footprint));
        vec2 refractUV = clamp(screenUV + N.xz * refrScale, vec2(0.002), vec2(0.998));
        float refrLinDepth = linearizeDepth(texture(uSceneDepthMap, refractUV).r);
        if (refrLinDepth < waterLinDepth + 0.02) {
          refractUV = screenUV;
          refrLinDepth = sceneLinDepth;
        }
        float cleanDepth = max(refrLinDepth - waterLinDepth, 0.0);
        vec3 refractedScene = texture(uSceneColorMap, refractUV).rgb;

        float cloudShadow = sampleCloudShadow(
          uWeatherMap, vWorldPos, L, uTime, uCloudCoverage, uRainFactor, uCloudShadowsEnabled
        );
        float sunAbove = smoothstep(-0.08, 0.14, L.y);
        // Desaturate sky ambient moderately inside water body (natural freshwater: neither neon blue nor black!)
        float ambLuma = dot(uAmbientColor, vec3(0.2126, 0.7152, 0.0722));
        vec3 neutralAmb = mix(vec3(ambLuma), uAmbientColor, 0.50);
        vec3 waterIrrad = (neutralAmb * 0.96 + uSunColor * 0.46 * sunAbove * cloudShadow * (1.0 - uRainFactor * 0.54)) * (0.34 + 0.66 * vLightAO.y);

        // Authentic Underwater Looking-Up Optics (Bright Snell's Window + Radiant Sun + Luminous Silver-Teal TIR!)
        if (uCameraUnderwater > 0.5) {
          vec2 upRefrUV = clamp(screenUV + N.xz * 0.024, vec2(0.002), vec2(0.998));
          vec3 skyAbove = texture(uSceneColorMap, upRefrUV).rgb;
          float cosUp = max(dot(N, V), 0.0);
          // Wide, smooth Snell's Window so sky & sun shine clearly from underwater!
          float snellWindow = smoothstep(0.22, 0.60, cosUp);
          // Gentle short-path optical filter from water surface down to camera (keeps sky bright & sun dazzling!)
          vec3 waterFilter = exp(-vec3(0.075, 0.032, 0.046) * min(vFogDepth, 14.0));
          vec3 refractedSky = skyAbove * waterFilter * 1.18;

          // Crisp rippled sun disc & luminous golden-aqua refraction halo piercing the wavy surface!
          vec3 sunDirN = normalize(uSunDir);
          vec3 viewOut = normalize(vec3(-V.x * 1.08, max(-V.y, 0.10), -V.z * 1.08) - N * 0.18);
          float sunAlign = max(dot(viewOut, sunDirN), 0.0);
          float sunDiscRefr = smoothstep(0.992, 0.9985, sunAlign) * 3.8;
          float sunWindowGlow = safePow(sunAlign, 8.0) * 0.65 + safePow(sunAlign, 48.0) * 2.2 + sunDiscRefr;
          refractedSky += uSunColor * sunWindowGlow * sunAbove * (1.0 - uRainFactor * 0.72) * waterFilter;

          // Outside Snell's Window: luminous sunlit turquoise-jade Total Internal Reflection (never dark gloomy mud!)
          float subD = max(vWorldPos.y - cameraPosition.y, 0.0);
          float depthBright = exp(-subD * 0.085);
          vec3 tirCol = mix(vec3(0.05, 0.14, 0.14), vec3(0.18, 0.36, 0.34), uDayFactor) * depthBright * (0.55 + 0.85 * waterIrrad);
          tirCol += uSunColor * safePow(max(dot(reflect(-V, N), L), 0.0), 10.0) * 0.30 * sunAbove * depthBright;
          vec3 underSurface = mix(tirCol, refractedSky, snellWindow);
          fragColor = vec4(clamp(underSurface, vec3(0.0), vec3(24.0)), 1.0);
          return;
        }

        // Realistic Progressive-Depth Freshwater Optics (crystal-clear shallows -> progressively lower visibility in deep water!):
        vec3 absorbCoeff = vec3(0.72, 0.50, 0.66);
        vec3 transmittance = exp(-absorbCoeff * cleanDepth * 1.24);
        float turbidity = 1.0 - exp(-cleanDepth * 0.76);
        vec3 shallowTint = vec3(0.085, 0.132, 0.114);
        vec3 deepTint = vec3(0.026, 0.054, 0.056);
        vec3 scatterBody = mix(shallowTint, deepTint, turbidity) * (0.42 + 1.32 * waterIrrad);
        vec3 underwaterCol = refractedScene * transmittance * (1.0 - turbidity * 0.36) + scatterBody * (1.0 - transmittance * 0.82);

        // Subtle sunlit volumetric penetration glow inside water volume (clean, no mosaic!)
        if (vFogDepth < 72.0) {
          float distFade = 1.0 - smoothstep(42.0, 72.0, vFogDepth);
          underwaterCol += evalWaterTyndallShafts(vWorldPos, V, L, cleanDepth, cloudShadow, sunAbove, vLightAO.y) * distFade;
        }
        float sssWave = safePow(max(dot(-V, L), 0.0), 3.0) * max(0.0, waveH + 0.18) * 2.8 * uDayFactor * cloudShadow * (1.0 - uRainFactor * 0.70);
        underwaterCol += vec3(0.068, 0.135, 0.092) * clamp(sssWave, 0.0, 0.24) * vLightAO.y;

        // Silky 5-Tap Diamond-Filtered Planar Reflection (eliminates half-res cloud reflection grain!)
        vec3 R = reflect(-V, N);
        vec3 skyRefl = computeSkyColor(vec3(R.x, abs(R.y), R.z), uSunDir, uDayFactor, uSunsetFactor, uRainFactor);
        vec3 reflection = skyRefl;
        if (uPlanarReflectionEnabled > 0.5 && vNormal.y > 0.5 && uCameraUnderwater < 0.5) {
          vec2 reflUV = vec2(screenUV.x, 1.0 - screenUV.y);
          float grazingGuard = smoothstep(0.02, 0.24, abs(V.y));
          float reflWarp = mix(0.060, 0.013, smoothstep(10.0, 130.0, vFogDepth)) * (0.48 + 0.52 * grazingGuard);
          vec2 distortedUV = clamp(reflUV + vec2(N.x * 1.08, N.z * 0.90) * reflWarp, vec2(0.003), vec2(0.997));
          vec2 rTexel = 1.0 / max(uResolution * 0.5, vec2(256.0));
          vec2 dOff = rTexel * 1.25;
          vec3 planarRefl = (
            texture(uReflectionMap, distortedUV).rgb * 0.36 +
            texture(uReflectionMap, clamp(distortedUV + vec2( dOff.x,  dOff.y), vec2(0.003), vec2(0.997))).rgb * 0.16 +
            texture(uReflectionMap, clamp(distortedUV + vec2(-dOff.x,  dOff.y), vec2(0.003), vec2(0.997))).rgb * 0.16 +
            texture(uReflectionMap, clamp(distortedUV + vec2( dOff.x, -dOff.y), vec2(0.003), vec2(0.997))).rgb * 0.16 +
            texture(uReflectionMap, clamp(distortedUV + vec2(-dOff.x, -dOff.y), vec2(0.003), vec2(0.997))).rgb * 0.16
          ) * 0.95;
          float farReflFade = smoothstep(160.0, 320.0, vFogDepth);
          reflection = mix(planarRefl, skyRefl * 0.94, farReflFade * 0.50);
        }
        // Natural freshwater reflection temper: softens hyper-saturated cobalt blue while keeping reflections bright & clean!
        float reflLuma = dot(reflection, vec3(0.2126, 0.7152, 0.0722));
        reflection = mix(vec3(reflLuma), reflection, mix(0.74, 0.90, uSunsetFactor)) * vec3(0.98, 0.99, 0.94);

        // Gentle wave-trough shading (preserves glossy wave relief without crushing water to black)
        float troughShade = mix(0.84, 1.12, clamp(waveH * 2.0 + 0.52, 0.0, 1.0));
        reflection *= troughShade;

        // Balanced Lake Fresnel (F0=0.036, pow 4.2): clear natural water depth at steep angles, bright silky mirror at grazing angles!
        float cosTheta = max(dot(N, V), 0.0);
        float fresnel = 0.036 + 0.964 * safePow(1.0 - cosTheta, 4.2);
        fresnel = clamp(fresnel, 0.04, 0.96);

        vec3 color = mix(underwaterCol, reflection, uCameraUnderwater > 0.5 ? fresnel * 0.26 : fresnel);

        // Physically-Based GGX Sun/Moon Glint Trail (silky liquid-mercury ribbon on broad swells!)
        vec3 H = normalize(L + V);
        float ndoth = max(dot(N, H), 0.0);
        float specAA = smoothstep(16.0, 140.0, footprint);
        float waterRough = mix(0.025, 0.17, specAA) + uRainFactor * 0.08;
        float a = waterRough * waterRough;
        float a2 = max(a * a, 1e-6);
        float denom = ndoth * ndoth * (a2 - 1.0) + 1.0;
        float ggxD = a2 / (3.14159265 * denom * denom + 1e-6);
        float Fspec = 0.03 + 0.97 * safePow(1.0 - max(dot(H, V), 0.0), 5.0);
        float glintCore = min(ggxD * 0.020, 8.2) * Fspec * mix(0.32, 1.0, uDayFactor);
        float glintRibbon = safePow(ndoth, mix(48.0, 20.0, specAA)) * mix(0.26, 0.12, specAA) * (0.48 + 0.95 * uSunsetFactor) * mix(0.45, 1.0, uDayFactor);
        color *= mix(0.76, 1.0, cloudShadow);
        color += uSunColor * (glintCore + glintRibbon) * sunAbove * cloudShadow * (1.0 - uRainFactor * 0.78) * vLightAO.y;

        // Rhythmic Lapping Shoreline Foam Lace + Interactive Wake Foam
        if (vNormal.y > 0.5 && uCameraUnderwater < 0.5) {
          float fn = vnoise(vWorldPos.xz * 2.8 + vec2(uTime * 0.85, -uTime * 0.62));
          float surge = sin(waterDepth * 12.0 - uTime * 3.8 + fn * 3.8) * 0.5 + 0.5;
          float foamMask = (1.0 - smoothstep(0.02, 0.42 + fn * 0.22, waterDepth)) * smoothstep(0.01, 0.06, waterDepth);
          float shoreFoam = clamp(foamMask * (0.24 + 0.36 * surge * fn), 0.0, 0.50);
          float totalFoam = clamp(max(max(shoreFoam, rippleFoam * 0.56), whitecap * 0.34), 0.0, 0.58);
          vec3 foamCol = vec3(0.86, 0.90, 0.89) * (0.30 + 0.82 * waterIrrad);
          color = mix(color, foamCol, totalFoam);

          float edgeFeather = smoothstep(0.0, 0.16, waterDepth);
          color = mix(refractedScene, color, edgeFeather);
        }

        // Artificial Point Light Reflections on Water
        float wBlk = safePow(clamp(vLightAO.z, 0.0, 1.0), 1.38);
        float waveGlint = 0.78 + 0.52 * clamp(length(N.xz) * 4.2, 0.0, 1.0);
        vec3 bakedWaterGlow = vec3(1.18, 0.84, 0.48) * wBlk * 0.48 * waveGlint;
        if (uPointLightCount > 0 && vFogDepth < 52.0) {
          float wCov = 0.0;
          vec3 wPtSpec = vec3(0.0);
          vec3 wPtDiff = evalShadowedPointLights(
            uVoxelGrid3D, uVoxelGridOrigin,
            uPointLightsPos, uPointLightsCol, uPointLightsWeight, uPointLightCount,
            vWorldPos, N, vec3(0.0, 1.0, 0.0), V, 0.14,
            uTime, uPointShadowsEnabled, vFogDepth, wCov, wPtSpec
          );
          float keepW = uPointShadowsEnabled > 0.5 ? mix(1.0, 0.42, wCov) : mix(1.0, 0.58, wCov);
          color += bakedWaterGlow * keepW + wPtDiff * 0.28 + wPtSpec * 1.40;
        } else {
          color += bakedWaterGlow;
        }

        float fogT = smoothstep(uFogNear, uFogFar, vFogDepth);
        fogT *= fogT;
        vec3 viewDir = normalize(vWorldPos - cameraPosition + vec3(1e-6));
        vec3 aerial = computeSkyColor(vec3(viewDir.x, max(viewDir.y, 0.004), viewDir.z), uSunDir, uDayFactor, uSunsetFactor, uRainFactor);
        color = mix(color, aerial, fogT);

        fragColor = vec4(clamp(color, vec3(0.0), vec3(24.0)), 1.0);
      }
    `,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
}
