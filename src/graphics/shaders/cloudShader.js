import * as THREE from 'three';
import { GLSL3_COMMON } from './common.js';

// ============================================================
// RDR2 (SIGGRAPH 2019 Fabian Bauer) VOLUMETRIC CLOUDS & SKY
// - True fixed world altitude slab [210, 450]: fly up to, through, and above the clouds!
// - Zero horizontal slicing bands: exact float32 planar slab + full-step dual-decorrelated jitter + smooth extinction
// - Rich RDR2 color & 3D volume: warm sunlit ivory/champagne rims vs sculpted cool silver-blue / smoky taupe bases
// - Dedicated 64^3 shape3D + 32^3 detail3D + 256^2 weather map
// ============================================================
const RDR2_CLOUD_CORE_GLSL = /* glsl */ `
const float CLOUD_BOT = 300.0;
const float CLOUD_TOP = 640.0;
const float CIRRUS_Y = 980.0;

float remap(float v, float lo1, float hi1, float lo2, float hi2) {
  return lo2 + clamp((v - lo1) / max(hi1 - lo1, 0.0001), 0.0, 1.0) * (hi2 - lo2);
}

float cloudHeightGradient(float h, float cloudType) {
  float stratus = smoothstep(0.0, 0.055, h) * smoothstep(0.42, 0.22, h);
  float cumulus = smoothstep(0.0, 0.068, h) * smoothstep(0.84, 0.44, h);
  float anvilStem = smoothstep(0.0, 0.075, h) * smoothstep(0.97, 0.68, h);
  float anvilCap = smoothstep(0.60, 0.78, h) * smoothstep(0.99, 0.86, h) * 0.45;
  float anvil = clamp(anvilStem + anvilCap, 0.0, 1.0);

  float t1 = smoothstep(0.0, 0.46, cloudType);
  float t2 = smoothstep(0.46, 1.0, cloudType);
  return mix(mix(stratus, cumulus, t1), anvil, t2);
}

// Fast 2-Volume Hardware Trilinear RDR2 Cloud Density (64^3 shape + 32^3 detail) in fixed world coordinates
float sampleRDR2CloudDensity(vec3 p, float hFrac, bool detailPass, out float localDensityMult) {
  vec2 windXZ = vec2(uTime * 1.6, uTime * 0.62);
  vec2 weatherUV = (p.xz + windXZ) * 0.00041;
  vec4 weather = texture(uWeatherMap, weatherUV);

  float cov = clamp(weather.r + (uCloudCoverage - 0.48) * 1.18 + uRainFactor * 0.36, 0.0, 1.0);
  float cloudType = clamp(weather.g + uRainFactor * 0.24, 0.0, 1.0);
  localDensityMult = mix(0.72, 1.42, weather.b);

  float hGrad = cloudHeightGradient(hFrac, cloudType);
  float baseCov = cov * hGrad;
  if (baseCov <= 0.025) return 0.0;

  // Exact aspect-ratio match to RDR2 cumulus billows (shapeFreq / weatherFreq = 4.29)
  vec3 uvw = (p + vec3(windXZ.x * 1.35 + hFrac * 33.0, 0.0, windXZ.y * 1.35 + hFrac * 12.2)) * 0.00176;
  vec4 shape = texture(uCloudShape3D, uvw);
  float macroShape = remap(shape.r, 1.0 - baseCov, 1.0, 0.0, 1.0);
  if (macroShape <= 0.004) return 0.0;

  // Carve multi-tiered sculptural cumulus billow lobes using shape3D G/B channels
  float billowSculpt = mix(shape.g, shape.b, smoothstep(0.32, 0.85, hFrac));
  float baseShape = remap(macroShape, (1.0 - billowSculpt) * 0.21 * smoothstep(0.04, 0.68, hFrac), 1.0, 0.0, 1.0);
  if (baseShape <= 0.004) return 0.0;

  float dens = baseShape;
  if (detailPass) {
    float cAmt = (shape.a - 0.5) * 0.20 * mix(0.60, 1.35, hFrac);
    vec3 detUVW = uvw * 4.15 + vec3(cAmt, -cAmt * 0.52, cAmt * 0.82);
    vec4 det = texture(uCloudDetail3D, detUVW);
    float worleyFbm = det.r * 0.55 + det.g * 0.30 + det.b * 0.15;
    float detailMod = mix(worleyFbm, 1.0 - worleyFbm, clamp(hFrac * 1.48, 0.0, 1.0));
    dens = remap(baseShape, detailMod * 0.42 * mix(0.76, 1.04, 1.0 - hFrac * 0.35), 1.0, 0.0, 1.0);
  }

  float shaped = smoothstep(0.03, 0.54, dens);
  return max(shaped * localDensityMult * mix(0.82, 1.56, hFrac), 0.0);
}

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * 3.14159265 * safePow(max(1.0 + g2 - 2.0 * g * cosTheta, 0.001), 1.5));
}

// RDR2 Sculptural High-Contrast 4-Octave Multi-Scattering + Luminous Silver Lining + Beer-Powder:
// Blazing backlit champagne-gold/ivory rims around thick, richly shaded cumulus cores!
float rdr2MultiScatter(float opticalDepth, float cosTheta, float dens) {
  float total = 0.0;
  float a = 1.0;
  float b = 1.0;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float fwd = hgPhase(cosTheta, 0.82 * c);
    float bck = hgPhase(cosTheta, -0.28 * c);
    float phase = mix(bck, fwd, 0.76);
    float atten = exp(-opticalDepth * b);
    total += a * atten * (0.18 + phase * 1.42);
    a *= 0.42;
    b *= 0.45;
    c *= 0.46;
  }
  // Tight single-scatter Mie silver lining: blazes along thin sunlit cloud rims, stays dark inside thick cores!
  float rimPeak = (hgPhase(cosTheta, 0.91) * 0.56 + hgPhase(cosTheta, 0.74) * 0.32) * exp(-opticalDepth * 1.18);
  // Subtle deep droplet bounce keeps interiors painterly & volumetric (never dead black)
  float deepBounce = exp(-opticalDepth * 0.25) * 0.09;
  // Beer-Powder relief: accentuates 3D cauliflower billows away from sun, preserves bright backlit edges
  float powder = 1.0 - exp(-dens * 4.0);
  float edgeOpen = exp(-opticalDepth * 0.85);
  float powderTerm = mix(mix(0.60, 1.22, powder), 1.04, smoothstep(0.15, 0.85, cosTheta) * edgeOpen);
  return (total + rimPeak + deepBounce) * powderTerm;
}

vec4 raymarchRDR2Atmosphere(vec3 rayDir, vec3 sunDir, float jitterVal, float jitter2, float maxDist, bool isRefl) {
  // Reflection rays originate at lake surface level so water always reflects the cloud layer from below
  vec3 ro = isRefl ? vec3(uWorldCameraPos.x, 43.0, uWorldCameraPos.z) : uWorldCameraPos;

  // Exact float32-clean intersection with fixed world altitude slab [CLOUD_BOT, CLOUD_TOP]
  // Works seamlessly when camera is BELOW, INSIDE, or ABOVE the clouds!
  float t0 = 0.0;
  float t1 = 0.0;
  bool hitSlab = true;
  if (abs(rayDir.y) < 1e-4) {
    if (ro.y < CLOUD_BOT || ro.y > CLOUD_TOP) {
      hitSlab = false;
    } else {
      t0 = 0.0;
      t1 = 2200.0;
    }
  } else {
    float tA = (CLOUD_BOT - ro.y) / rayDir.y;
    float tB = (CLOUD_TOP - ro.y) / rayDir.y;
    t0 = max(0.0, min(tA, tB));
    t1 = max(tA, tB);
    if (t1 <= 0.0) hitSlab = false;
  }

  float cosTheta = dot(rayDir, sunDir);
  float sunAbove = smoothstep(-0.10, 0.14, sunDir.y);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;
  float tWeighted = 0.0;
  float weightSum = 0.0;

  // Cap effective slab march span to keep step density ultra-fine even near the horizon (ZERO horizontal bands!)
  float maxSpan = isRefl ? 1850.0 : 2650.0;
  float tEnd = min(min(t1, min(t0 + maxSpan, 4600.0)), maxDist);

  if (hitSlab && tEnd > t0 + 0.5) {
    int maxSteps = isRefl ? min(int(clamp(uCloudSteps, 14.0, 52.0)), 20) : int(clamp(uCloudSteps, 20.0, 52.0));
    int sunShadowTaps = isRefl ? 3 : 6;
    float baseStep = (tEnd - t0) / float(maxSteps);
    // FULL-STEP start jitter guarantees every raymarch slice boundary is 100% dithered (eliminates horizontal stripes!)
    float t = t0 + baseStep * jitterVal;

    // Authentic RDR2 Painterly Cloud Palette:
    // Day: bright warm-ivory sunlit cumulus domes vs clean airy silver-blue shaded bases (zero muddy grey!)
    // Golden Hour / Sunset (Flat Iron Lake): glowing champagne-gold rims vs rich smoky warm taupe-umber cores!
    vec3 sunLightCol = mix(vec3(0.14, 0.22, 0.40), vec3(2.38, 2.24, 2.02), uDayFactor);
    sunLightCol = mix(sunLightCol, vec3(2.85, 1.94, 0.96), uSunsetFactor * 0.96);
    sunLightCol = mix(sunLightCol, vec3(0.32, 0.37, 0.44) * (0.24 + 0.76 * uDayFactor), uRainFactor * 0.80);

    vec3 skyAmbTop = mix(vec3(0.018, 0.036, 0.078), vec3(0.31, 0.48, 0.75), uDayFactor);
    skyAmbTop = mix(skyAmbTop, vec3(0.40, 0.34, 0.28), uSunsetFactor * 0.90);
    skyAmbTop = mix(skyAmbTop, vec3(0.17, 0.21, 0.28) * (0.28 + 0.72 * uDayFactor), uRainFactor * 0.72);

    vec3 groundAmbBot = mix(vec3(0.008, 0.015, 0.032), vec3(0.14, 0.22, 0.35), uDayFactor);
    groundAmbBot = mix(groundAmbBot, vec3(0.115, 0.100, 0.088), uSunsetFactor * 0.94);
    groundAmbBot = mix(groundAmbBot, vec3(0.085, 0.105, 0.142) * (0.30 + 0.70 * uDayFactor), uRainFactor * 0.82);

    vec3 deepScatterTint = mix(vec3(0.78, 0.88, 1.06), vec3(0.85, 0.75, 0.65), uSunsetFactor);
    deepScatterTint = mix(vec3(0.84, 0.90, 1.0), deepScatterTint, uDayFactor);

    vec3 sunRight = normalize(cross(abs(sunDir.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), sunDir));
    vec3 sunUp = cross(sunDir, sunRight);

    bool wasEmpty = true;

    for (int i = 0; i < 52; i++) {
      if (i >= maxSteps || t > tEnd || transmittance < 0.015) break;
      float fracI = float(i) / float(maxSteps);
      // Gentle near-uniform step ramp avoids un-jittered slice gaps in mid-cloud!
      float stepLen = baseStep * mix(0.86, 1.18, fracI);

      vec3 p = ro + rayDir * t;
      float hFrac = clamp((p.y - CLOUD_BOT) / (CLOUD_TOP - CLOUD_BOT), 0.0, 1.0);

      float localMult = 1.0;
      float dens = sampleRDR2CloudDensity(p, hFrac, !wasEmpty && !isRefl, localMult);

      if (dens > 0.004) {
        // Decorrelated stochastic backtrack on cloud entry eliminates slice boundaries completely!
        if (wasEmpty && !isRefl && i > 0) {
          t = max(t0, t - stepLen * (0.35 + 0.55 * jitter2));
          p = ro + rayDir * t;
          hFrac = clamp((p.y - CLOUD_BOT) / (CLOUD_TOP - CLOUD_BOT), 0.0, 1.0);
          dens = sampleRDR2CloudDensity(p, hFrac, true, localMult);
        } else if (wasEmpty && !isRefl) {
          dens = sampleRDR2CloudDensity(p, hFrac, true, localMult);
        }
        wasEmpty = false;

        if (dens > 0.004) {
          // 6-tap Exponential Sun Shadow Cone using decorrelated jitter2 (never phase-locks with primary ray!)
          float optDepth = 0.0;
          float nearOcc = dens;
          float prevS = 0.0;
          float sDist = 4.9 * (0.82 + 0.36 * jitter2);
          for (int j = 0; j < 6; j++) {
            if (j >= sunShadowTaps) break;
            float deltaS = sDist - prevS;
            prevS = sDist;
            float ang = float(j) * 2.3999632 + jitter2 * 6.28318;
            vec3 coneOff = (sunRight * cos(ang) + sunUp * sin(ang)) * (sDist * 0.15);
            vec3 sp = p + sunDir * sDist + coneOff;
            if (sp.y >= CLOUD_BOT && sp.y <= CLOUD_TOP) {
              float sh = clamp((sp.y - CLOUD_BOT) / (CLOUD_TOP - CLOUD_BOT), 0.0, 1.0);
              float dummyM = 1.0;
              float sDens = sampleRDR2CloudDensity(sp, sh, j < 2 && !isRefl, dummyM);
              if (j == 0) nearOcc = sDens;
              optDepth += sDens * (deltaS * 0.047);
            }
            sDist *= 1.88;
          }

          // Sculptural local billow micro-relief from first shadow tap (decorrelated jitter2 prevents banding!)
          float billowRelief = clamp((dens - nearOcc) * 1.15, -0.25, 0.34);
          float scatter = rdr2MultiScatter(optDepth, cosTheta, dens) * (1.0 + billowRelief * 0.44);
          float shadowTintT = 1.0 - exp(-optDepth * 0.50);
          vec3 directCol = sunLightCol * scatter * mix(vec3(1.0), deepScatterTint, shadowTintT * 0.52) * (0.12 + 0.88 * sunAbove);

          // Sculptural vertical + internal AO on airy silver-blue (day) / smoky taupe (sunset) ambient bounce
          float heightGrad = safePow(hFrac, 0.78);
          float ambOcc = mix(0.40, 1.0, exp(-optDepth * 0.34)) * mix(0.56, 1.0, heightGrad);
          vec3 ambCol = mix(groundAmbBot, skyAmbTop, heightGrad) * ambOcc;
          vec3 stepCol = directCol + ambCol;

          // Exact scale-matched optical extinction: lush crisp 3D cumulus volumes with ZERO horizontal stripes!
          float effStep = min(stepLen, max(tEnd - t, 0.0));
          float sigma = dens * min(effStep, 76.0) * 0.0215;
          float stepTrans = exp(-sigma);
          float contrib = transmittance * (1.0 - stepTrans);
          accumLight += contrib * stepCol;
          tWeighted += t * contrib;
          weightSum += contrib;
          transmittance *= stepTrans;
        }
        t += stepLen;
      } else {
        wasEmpty = true;
        t += stepLen * 1.32;
      }
    }
  }

  // Dual-Layer Delicate High-Altitude Cirrus Wisps at fixed world altitude CIRRUS_Y
  float cirrusMask = 0.0;
  if (abs(rayDir.y) > 0.03) {
    float tCirrus = (CIRRUS_Y - ro.y) / rayDir.y;
    if (tCirrus > 0.0 && tCirrus < min(maxDist, 6400.0)) {
      vec2 cPos = ro.xz + rayDir.xz * tCirrus;
      vec2 cUV1 = (cPos + vec2(uTime * 2.2, uTime * 0.8)) * 0.00030;
      vec2 cUV2 = (cPos * 1.42 + vec2(-uTime * 1.1, uTime * 1.6)) * 0.00030;
      cirrusMask = clamp(texture(uWeatherMap, cUV1).a * 0.72 + texture(uWeatherMap, cUV2).a * 0.36, 0.0, 1.0)
        * smoothstep(0.04, 0.22, abs(rayDir.y)) * smoothstep(6400.0, 2600.0, tCirrus) * (1.0 - uRainFactor * 0.82);
      float cirrusRim = 1.0 + safePow(max(cosTheta, 0.0), 10.0) * (0.45 + 0.95 * uSunsetFactor);
      vec3 cirrusCol = mix(vec3(0.14, 0.22, 0.38), vec3(1.22, 1.24, 1.28), uDayFactor);
      cirrusCol = mix(cirrusCol, vec3(1.85, 0.92, 0.38), uSunsetFactor * 0.95) * cirrusRim;
      accumLight += transmittance * cirrusCol * cirrusMask * 0.24;
    }
  }

  // Physical Atmospheric Aerial Perspective & clean distant horizon melt
  float cloudAlpha = clamp((1.0 - transmittance) + cirrusMask * 0.20, 0.0, 1.0);
  if (cloudAlpha > 0.001) {
    float avgDist = weightSum > 0.001 ? (tWeighted / weightSum) : t0;
    float aerialExt = mix(0.00022, 0.00040, uSunsetFactor) * (1.0 + uRainFactor * 0.65);
    float aerialBlend = clamp(1.0 - exp(-max(avgDist - 580.0, 0.0) * aerialExt), 0.0, 0.84);
    vec3 horizonSky = computeSkyColor(vec3(rayDir.x, max(rayDir.y, 0.008), rayDir.z), sunDir, uDayFactor, uSunsetFactor, uRainFactor);
    accumLight = mix(accumLight, horizonSky * cloudAlpha, aerialBlend);
    // Smooth distance fade near slab horizon limit so clouds melt seamlessly into sky
    float distFade = smoothstep(4500.0, 2300.0, avgDist);
    accumLight *= distFade;
    cloudAlpha *= distFade;
  }

  return vec4(clamp(accumLight, vec3(0.0), vec3(18.0)), cloudAlpha);
}
`;

// Dedicated Half-Res Early-Z Volumetric Cloud Pass Material
export function createVolumetricCloudMaterial(sharedUniforms, depthTexture) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uDepthMap: { value: depthTexture },
      uInvViewProj: { value: new THREE.Matrix4() },
      uFullResolution: sharedUniforms.uResolution,
      uFrameIndex: { value: 0 },
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uDayFactor: sharedUniforms.uDayFactor,
      uSunsetFactor: sharedUniforms.uSunsetFactor,
      uRainFactor: sharedUniforms.uRainFactor,
      uCloudCoverage: sharedUniforms.uCloudCoverage,
      uCloudSteps: sharedUniforms.uCloudSteps,
      uWorldCameraPos: sharedUniforms.uWorldCameraPos,
      uCloudShape3D: sharedUniforms.uCloudShape3D,
      uCloudDetail3D: sharedUniforms.uCloudDetail3D,
      uWeatherMap: sharedUniforms.uWeatherMap,
    },
    vertexShader: /* glsl */ `
      out vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler3D;

      uniform sampler2D uDepthMap;
      uniform mat4 uInvViewProj;
      uniform vec2 uFullResolution;
      uniform float uFrameIndex;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform float uRainFactor;
      uniform float uCloudCoverage;
      uniform float uCloudSteps;
      uniform vec3 uWorldCameraPos;
      uniform sampler3D uCloudShape3D;
      uniform sampler3D uCloudDetail3D;
      uniform sampler2D uWeatherMap;

      in vec2 vUv;
      out vec4 fragColor;

      ${GLSL3_COMMON}
      ${RDR2_CLOUD_CORE_GLSL}

      void main() {
        float maxDist = 1e6;
        if (uWorldCameraPos.y < CLOUD_BOT - 2.0) {
          // Below cloud base: fast Early-Z skip on all opaque terrain/building pixels
          vec2 fullTexel = 1.0 / max(uFullResolution, vec2(1.0));
          vec2 o = fullTexel * 1.35;
          float dMax = texture(uDepthMap, vUv).r;
          dMax = max(dMax, texture(uDepthMap, clamp(vUv + vec2( o.x,  o.y), vec2(0.001), vec2(0.999))).r);
          dMax = max(dMax, texture(uDepthMap, clamp(vUv + vec2(-o.x,  o.y), vec2(0.001), vec2(0.999))).r);
          dMax = max(dMax, texture(uDepthMap, clamp(vUv + vec2( o.x, -o.y), vec2(0.001), vec2(0.999))).r);
          dMax = max(dMax, texture(uDepthMap, clamp(vUv + vec2(-o.x, -o.y), vec2(0.001), vec2(0.999))).r);
          if (dMax < 0.999992) {
            fragColor = vec4(0.0);
            return;
          }
        } else {
          // Inside or above cloud layer: exact world-space depth clipping against terrain below
          float d = texture(uDepthMap, vUv).r;
          if (d < 0.999992) {
            vec4 hitClip = uInvViewProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
            vec3 hitWorld = hitClip.xyz / max(abs(hitClip.w), 1e-5) * sign(hitClip.w);
            maxDist = length(hitWorld - uWorldCameraPos);
          }
        }

        vec4 farClip = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 farWorld = farClip.xyz / max(abs(farClip.w), 1e-5) * sign(farClip.w);
        vec3 rayDir = normalize(farWorld - uWorldCameraPos);

        float jitter1 = fract(interleavedGradientNoise(gl_FragCoord.xy) + fract(uFrameIndex * 0.61803398875));
        // Orthogonalized transposed IGN + plastic constant eliminates diagonal IGN lattice correlation!
        float jitter2 = fract(interleavedGradientNoise(gl_FragCoord.yx + vec2(17.0, 37.0)) + fract(uFrameIndex * 0.75487766625));
        fragColor = raymarchRDR2Atmosphere(rayDir, normalize(uSunDir), jitter1, jitter2, maxDist, false);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}

// Analytical Sky Dome (Sun, Moon, Milky Way, Starfield + Lightweight Reflection-Pass Clouds)
export function createSkyMaterial(sharedUniforms, cloudTextures) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: sharedUniforms.uSunColor,
      uDayFactor: sharedUniforms.uDayFactor,
      uSunsetFactor: sharedUniforms.uSunsetFactor,
      uRainFactor: sharedUniforms.uRainFactor,
      uVolumetricClouds: sharedUniforms.uVolumetricClouds,
      uCloudCoverage: sharedUniforms.uCloudCoverage,
      uCloudSteps: sharedUniforms.uCloudSteps,
      uIsReflectionPass: sharedUniforms.uIsReflectionPass,
      uWorldCameraPos: sharedUniforms.uWorldCameraPos,
      uCloudShape3D: { value: cloudTextures.shape3D },
      uCloudDetail3D: { value: cloudTextures.detail3D },
      uWeatherMap: { value: cloudTextures.weatherMap },
    },
    vertexShader: /* glsl */ `
      out vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler3D;

      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uDayFactor;
      uniform float uSunsetFactor;
      uniform float uRainFactor;
      uniform float uVolumetricClouds;
      uniform float uCloudCoverage;
      uniform float uCloudSteps;
      uniform float uIsReflectionPass;
      uniform vec3 uWorldCameraPos;
      uniform sampler3D uCloudShape3D;
      uniform sampler3D uCloudDetail3D;
      uniform sampler2D uWeatherMap;

      in vec3 vDir;
      out vec4 fragColor;

      ${GLSL3_COMMON}
      ${RDR2_CLOUD_CORE_GLSL}

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float vnoise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        vec3 u = f * f * (3.0 - 2.0 * f);
        float nx00 = mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), u.x);
        float nx10 = mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), u.x);
        float nx01 = mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), u.x);
        float nx11 = mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), u.x);
        return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
      }

      float fbm3(vec3 p) {
        float sum = 0.0, amp = 0.55;
        for (int i = 0; i < 3; i++) {
          sum += vnoise3(p) * amp;
          p = p * 2.15 + vec3(13.7, -7.3, 5.1);
          amp *= 0.48;
        }
        return sum;
      }

      void main() {
        vec3 d = normalize(vDir + vec3(0.0, 1e-6, 0.0));
        vec3 sun = normalize(uSunDir);
        vec3 moon = -sun;

        vec3 col = computeSkyColor(d, sun, uDayFactor, uSunsetFactor, uRainFactor);

        // Sun Disc & tight golden corona
        float sunDot = dot(d, sun);
        float sunDisc = smoothstep(0.9985, 0.9994, sunDot);
        float sunCorona = safePow(max(sunDot, 0.0), 120.0) * 0.85;
        vec3 sunHue = mix(vec3(1.85, 1.65, 1.32), vec3(2.35, 1.05, 0.36), clamp(uSunsetFactor, 0.0, 1.0));
        col += sunHue * (sunDisc * 3.0 + sunCorona) * (1.0 - uRainFactor * 0.85) * smoothstep(-0.1, 0.08, sun.y);

        // Moon Disc with lunar maria
        float moonDot = dot(d, moon);
        float moonDisc = smoothstep(0.9985, 0.9993, moonDot);
        float moonHalo = safePow(max(moonDot, 0.0), 64.0) * 0.22;
        float maria = 0.74 + 0.26 * vnoise3(d * 68.0 + vec3(2.4, 1.1, -3.7));
        col += vec3(0.76, 0.84, 0.96) * (moonDisc * 1.40 * maria + moonHalo * 0.72) * (1.0 - uRainFactor * 0.8) * smoothstep(-0.1, 0.1, moon.y);

        // Nighttime Milky Way + Great Rift Dust Lane + Dual-Scale Starfield
        float nightVis = smoothstep(0.32, 0.0, uDayFactor) * (1.0 - uRainFactor * 0.92) * smoothstep(0.015, 0.26, d.y);
        if (nightVis > 0.01) {
          float galVis = nightVis * (1.0 - smoothstep(0.84, 0.98, moonDot) * 0.65);
          vec3 galUp = normalize(vec3(0.42, 0.58, -0.70));
          vec3 galRight = normalize(cross(vec3(0.0, 1.0, 0.0), galUp));
          vec3 galFwd = cross(galUp, galRight);
          float galLat = dot(d, galUp);
          float galCore = smoothstep(-0.35, 0.88, dot(d, galFwd));

          float outerBand = exp(-galLat * galLat * 14.0);
          float innerBand = exp(-galLat * galLat * 54.0);
          float nMacro = fbm3(d * 3.6 + vec3(1.7, 0.4, -2.3));
          float nDetail = fbm3(d * 10.5 - vec3(4.1, 2.2, 1.3));
          float cloudsWisp = smoothstep(0.24, 0.82, nMacro * 0.62 + nDetail * 0.38);
          float dustRift = smoothstep(0.36, 0.70, fbm3(d * 6.8 + vec3(-3.2, 5.4, 2.1))) * exp(-galLat * galLat * 130.0);

          vec3 milkyWay = vec3(0.14, 0.22, 0.44) * outerBand * (0.45 + 0.55 * nMacro) * 0.48;
          milkyWay += mix(vec3(0.48, 0.56, 0.76), vec3(0.68, 0.50, 0.36), galCore * 0.62) * innerBand * cloudsWisp * (0.65 + 0.55 * galCore) * 0.78;
          col += milkyWay * (1.0 - dustRift * 0.74) * galVis;

          float h1 = hash31(floor(d * 240.0));
          if (h1 > 0.9935) {
            float twinkle = 0.68 + 0.32 * sin(uTime * 2.8 + h1 * 180.0);
            float spec = fract(h1 * 73.1);
            vec3 st1 = spec < 0.35 ? vec3(0.72, 0.86, 1.0) : (spec < 0.75 ? vec3(0.96, 0.96, 1.0) : vec3(1.0, 0.86, 0.66));
            col += st1 * smoothstep(0.9935, 1.0, h1) * twinkle * nightVis * 1.85;
          }
          if (outerBand > 0.12) {
            float h2 = hash31(floor(d * 520.0));
            float thresh = mix(0.996, 0.976, innerBand * (1.0 - dustRift * 0.65));
            if (h2 > thresh) {
              vec3 st2 = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.92, 0.78), fract(h2 * 51.7));
              col += st2 * smoothstep(thresh, 1.0, h2) * outerBand * galVis * 0.95;
            }
          }
        }

        // Reflection-pass clouds (smooth 20-step low-variance march -> velvety water reflections with zero dot grain!)
        if (uIsReflectionPass > 0.5 && uVolumetricClouds > 0.5 && d.y > 0.012) {
          float reflJ1 = 0.42 + interleavedGradientNoise(gl_FragCoord.xy) * 0.16;
          vec4 clouds = raymarchRDR2Atmosphere(d, sun, reflJ1, 0.50, 1e6, true);
          col = col * (1.0 - clouds.a) + clouds.rgb;
        }

        fragColor = vec4(clamp(col, vec3(0.0), vec3(24.0)), 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
  });
}
