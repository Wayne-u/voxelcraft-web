// Shared GLSL3 math, RDR2 atmospheric sky, IGN noise, Dual-Cascade CSM shadows,
// moving cloud shadows, and 3D voxel DDA raytraced soft point-light shadows.
export const GLSL3_COMMON = /* glsl */ `
float safePow(float x, float y) {
  return pow(max(x, 0.0001), y);
}

float interleavedGradientNoise(vec2 p) {
  vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
  return fract(magic.z * fract(dot(p, magic.xy)));
}

// Photorealistic RDR2 Rayleigh + Ozone + Mie + Belt-of-Venus Atmospheric Sky
vec3 computeSkyColor(vec3 dir, vec3 sunDir, float dayFactor, float sunsetFactor, float rainFactor) {
  vec3 d = normalize(dir + vec3(0.0, 1e-6, 0.0));
  vec3 sDir = normalize(sunDir + vec3(0.0, 1e-6, 0.0));
  float y = clamp(d.y, -0.25, 1.0);
  float horizonT = safePow(1.0 - max(y, 0.0), 5.0);

  vec3 dayZenith = vec3(0.026, 0.138, 0.56);
  vec3 dayMid = vec3(0.112, 0.355, 0.77);
  vec3 dayHorizon = vec3(0.38, 0.61, 0.86);

  vec3 sunsetZenith = vec3(0.048, 0.088, 0.195);
  vec3 sunsetMid = vec3(0.36, 0.275, 0.235);
  vec3 sunsetHorizon = vec3(1.38, 0.68, 0.24);

  vec3 nightZenith = vec3(0.0025, 0.006, 0.016);
  vec3 nightMid = vec3(0.007, 0.014, 0.032);
  vec3 nightHorizon = vec3(0.014, 0.025, 0.048);

  vec3 zenith = mix(nightZenith, dayZenith, dayFactor);
  zenith = mix(zenith, sunsetZenith, sunsetFactor * 0.94);
  vec3 midSky = mix(nightMid, dayMid, dayFactor);
  midSky = mix(midSky, sunsetMid, sunsetFactor * 0.90);
  vec3 horizon = mix(nightHorizon, dayHorizon, dayFactor);
  horizon = mix(horizon, sunsetHorizon, sunsetFactor);

  vec3 rainSky = mix(vec3(0.032, 0.044, 0.068), vec3(0.24, 0.29, 0.35), dayFactor);
  zenith = mix(zenith, rainSky * 0.72, rainFactor * 0.78);
  midSky = mix(midSky, rainSky * 0.88, rainFactor * 0.78);
  horizon = mix(horizon, rainSky * 1.02, rainFactor * 0.78);

  float midT = safePow(1.0 - max(y, 0.0), 1.68);
  vec3 sky = mix(zenith, midSky, midT);
  sky = mix(sky, horizon, horizonT);

  float sunCos = max(dot(d, sDir), 0.0);
  float antiSun = max(dot(d, -sDir), 0.0);
  float beltMask = exp(-abs(y - 0.07) * 10.5) * safePow(antiSun, 1.8) * sunsetFactor * (1.0 - rainFactor * 0.85);
  sky += vec3(0.34, 0.22, 0.22) * beltMask * 0.42;

  vec3 sunGlowColor = mix(vec3(1.06, 0.92, 0.70), vec3(1.75, 0.96, 0.38), sunsetFactor);
  float sunAbove = smoothstep(-0.12, 0.14, sDir.y);
  float mie = safePow(sunCos, 5.5) * 0.11 + safePow(sunCos, 28.0) * 0.26 + safePow(sunCos, 190.0) * 0.52;
  sky += sunGlowColor * mie * (0.95 + sunsetFactor * 1.45) * (1.0 - rainFactor * 0.80) * sunAbove;

  // Smooth C1-continuous lower hemisphere below y = 0 (eliminates sharp horizon cut when flying high!)
  float belowT = smoothstep(0.0, -0.48, y);
  sky = mix(sky, horizon * 0.64, belowT * belowT);
  return max(sky, vec3(0.0));
}

// Temporally Rock-Solid 3x3 C1-Continuous Tent-Filtered PCF Soft Shadows (9 taps, zero flicker)
float sampleCascadePCF(sampler2D shadowMap, vec3 proj, float ndotl, float baseBias, float mapSize) {
  float invSize = 1.0 / mapSize;
  float slopeBias = max(baseBias * (1.0 - ndotl) * 1.55, baseBias * 0.50);
  float cmpDepth = proj.z - slopeBias;

  vec2 tc = proj.xy * mapSize - 0.5;
  vec2 base = floor(tc);
  vec2 f = fract(tc);

  float wx[3];
  wx[0] = (1.0 - f.x) * 0.5;
  wx[1] = 0.5 + 0.5 * (1.0 - abs(f.x - 0.5) * 2.0);
  wx[2] = f.x * 0.5;

  float wy[3];
  wy[0] = (1.0 - f.y) * 0.5;
  wy[1] = 0.5 + 0.5 * (1.0 - abs(f.y - 0.5) * 2.0);
  wy[2] = f.y * 0.5;

  float wNorm = (wx[0] + wx[1] + wx[2]) * (wy[0] + wy[1] + wy[2]);
  float shadow = 0.0;
  for (int j = 0; j < 3; j++) {
    float ty = (base.y + float(j - 1) + 0.5) * invSize;
    float rowSum = 0.0;
    for (int i = 0; i < 3; i++) {
      float tx = (base.x + float(i - 1) + 0.5) * invSize;
      float d = texture(shadowMap, vec2(tx, ty)).r;
      rowSum += ((cmpDepth > d) ? 0.0 : 1.0) * wx[i];
    }
    shadow += rowSum * wy[j];
  }
  return shadow / max(wNorm, 0.0001);
}

// Dual-Cascade CSM Sampler: Near 26m crisp (1536) blended into Far 112m look-ahead (1536)
float sampleDualCascadeShadow(
  sampler2D mapNear, vec4 scNear,
  sampler2D mapFar, vec4 scFar,
  float ndotl, float enabled, float baseBias
) {
  if (enabled < 0.5) return 1.0;

  vec3 projN = (scNear.xyz / scNear.w) * 0.5 + 0.5;
  float edgeN = max(abs(projN.x - 0.5), abs(projN.y - 0.5));
  bool inNear = edgeN < 0.47 && projN.z < 0.998 && projN.z > 0.001;

  vec3 projF = (scFar.xyz / scFar.w) * 0.5 + 0.5;
  float edgeF = max(abs(projF.x - 0.5), abs(projF.y - 0.5));
  bool inFar = edgeF < 0.49 && projF.z < 0.998 && projF.z > 0.001;

  float shFar = 1.0;
  if (inFar && (!inNear || edgeN > 0.36)) {
    float sF = sampleCascadePCF(mapFar, projF, ndotl, baseBias * 0.95, 1536.0);
    float fadeF = 1.0 - smoothstep(0.41, 0.49, edgeF);
    shFar = mix(1.0, sF, fadeF);
  }

  if (inNear) {
    float sN = sampleCascadePCF(mapNear, projN, ndotl, baseBias * 0.58, 1536.0);
    float blendToFar = smoothstep(0.36, 0.47, edgeN);
    return mix(sN, shFar, blendToFar);
  }
  return shFar;
}

// Real-Time Moving Cloud Shadows synced 1-to-1 with fixed-altitude Volumetric Clouds (CLOUD_BOT = 300)
float sampleCloudShadow(
  sampler2D weatherMap, vec3 worldPos, vec3 sunDir,
  float time, float coverage, float rainFactor, float enabled
) {
  if (enabled < 0.5 || sunDir.y < 0.04 || worldPos.y > 630.0) return 1.0;
  float rayT = max(300.0 - worldPos.y, 0.0) / max(sunDir.y, 0.24);
  vec2 projXZ = worldPos.xz + sunDir.xz * min(rayT, 1600.0);
  vec2 windXZ = vec2(time * 1.6, time * 0.62);
  vec2 uv = (projXZ + windXZ) * 0.00041;
  float cov = clamp(texture(weatherMap, uv).r + (coverage - 0.48) * 1.18 + rainFactor * 0.36, 0.0, 1.0);
  float shadowAmt = smoothstep(0.32, 0.78, cov) * (1.0 - rainFactor * 0.65);
  return mix(1.0, 0.46, shadowAmt * 0.88);
}

// Live Handheld Dynamic Point Light (fallback when 3D point lights are inactive)
vec3 evalHeldDynamicLight(vec3 worldPos, vec3 N, vec3 heldPos, vec3 heldColor, float time, float enabled) {
  if (enabled < 0.5 || dot(heldColor, heldColor) < 0.001) return vec3(0.0);
  vec3 toL = heldPos - worldPos;
  float d = length(toL);
  if (d > 14.0) return vec3(0.0);
  float atten = smoothstep(14.0, 0.0, d);
  atten = (atten * atten) / (1.0 + d * d * 0.13);
  float wrap = max(dot(N, toL / max(d, 0.02)) * 0.60 + 0.40, 0.22);
  float pulse = 0.94 + 0.06 * sin(time * 9.2 + sin(time * 4.1));
  return heldColor * atten * wrap * pulse;
}

// 3D Voxel DDA Raytraced Soft Shadows for Artificial Point Lights (64x48x64 Data3DTexture)
float traceVoxelShadowRay(sampler3D grid, vec3 gridOrigin, vec3 startW, vec3 endW) {
  vec3 p0 = startW - gridOrigin;
  vec3 p1 = endW - gridOrigin;
  if (any(lessThan(p0, vec3(0.0))) || any(greaterThanEqual(p0, vec3(64.0, 48.0, 64.0)))) {
    return 1.0;
  }

  ivec3 cell = ivec3(floor(p0));
  ivec3 target = ivec3(floor(p1));
  if (cell == target) return 1.0;

  vec3 dir = p1 - p0;
  ivec3 stepD = ivec3(dir.x >= 0.0 ? 1 : -1, dir.y >= 0.0 ? 1 : -1, dir.z >= 0.0 ? 1 : -1);
  vec3 invD = 1.0 / max(abs(dir), vec3(1e-5));
  vec3 nextB = vec3(cell) + vec3(stepD.x > 0 ? 1.0 : 0.0, stepD.y > 0 ? 1.0 : 0.0, stepD.z > 0 ? 1.0 : 0.0);
  vec3 tMax = abs(nextB - p0) * invD;

  float trans = 1.0;
  for (int i = 0; i < 16; i++) {
    if (tMax.x < tMax.y) {
      if (tMax.x < tMax.z) { cell.x += stepD.x; tMax.x += invD.x; }
      else { cell.z += stepD.z; tMax.z += invD.z; }
    } else {
      if (tMax.y < tMax.z) { cell.y += stepD.y; tMax.y += invD.y; }
      else { cell.z += stepD.z; tMax.z += invD.z; }
    }

    if (cell == target) break;
    if (any(lessThan(cell, ivec3(0))) || any(greaterThanEqual(cell, ivec3(64, 48, 64)))) break;

    float occ = texelFetch(grid, cell, 0).r;
    if (occ > 0.85) return 0.0;
    if (occ > 0.15) {
      trans *= 0.56;
      if (trans < 0.05) return 0.0;
    }
  }
  return trans;
}

vec3 evalShadowedPointLights(
  sampler3D grid, vec3 gridOrigin,
  vec4 lightsPos[8], vec4 lightsCol[8], float lightsWeight[8], int lightCount,
  vec3 worldPos, vec3 N, vec3 Ngeo, vec3 V, float roughness,
  float time, float shadowsEnabled, float fragDist, out float coverageMask, out vec3 specAccum
) {
  vec3 diffAccum = vec3(0.0);
  specAccum = vec3(0.0);
  coverageMask = 0.0;

  for (int i = 0; i < 8; i++) {
    if (i >= lightCount) break;
    float w = lightsWeight[i];
    if (w <= 0.005) continue;

    vec4 lp = lightsPos[i];
    float rad = lp.w;
    if (rad <= 0.1) continue;

    vec3 toL = lp.xyz - worldPos;
    float d2 = dot(toL, toL);
    if (d2 >= rad * rad) continue;
    float d = sqrt(d2);

    vec3 L = toL / max(d, 0.02);
    float ndotlGeo = dot(Ngeo, L);
    if (ndotlGeo <= -0.08) continue;

    float radWeight = smoothstep(rad, rad * 0.20, d);
    coverageMask = max(coverageMask, radWeight * w * smoothstep(-0.08, 0.18, ndotlGeo));

    float vis = 1.0;
    if (shadowsEnabled > 0.5 && d > 0.35) {
      vec3 startW = worldPos + Ngeo * 0.065;
      if (fragDist < 14.0) {
        float bulbR = min(0.15, d * 0.12);
        vec3 off = vec3(0.57735) * bulbR;
        vis = 0.5 * (
          traceVoxelShadowRay(grid, gridOrigin, startW, lp.xyz + off) +
          traceVoxelShadowRay(grid, gridOrigin, startW, lp.xyz - off)
        );
      } else {
        vis = traceVoxelShadowRay(grid, gridOrigin, startW, lp.xyz);
      }
      if (vis < 0.01) continue;
    }

    vec4 lc = lightsCol[i];
    float falloff = smoothstep(rad, 0.0, d);
    falloff = (falloff * falloff) / (1.0 + d2 * 0.10);
    float ndotl = max(dot(N, L), 0.0);
    float wrap = max(ndotl * 0.80 + 0.20 * smoothstep(-0.08, 0.25, ndotlGeo), 0.0);
    float flick = 1.0 + lc.w * sin(time * 8.6 + lp.x * 2.3 + lp.z * 1.7 + sin(time * 4.2 + lp.y));
    vec3 radLight = lc.rgb * falloff * vis * flick * w;

    diffAccum += radLight * wrap;

    vec3 H = normalize(L + V);
    float specPow = mix(96.0, 14.0, roughness);
    float sp = safePow(max(dot(N, H), 0.0), specPow) * (1.0 - roughness) * 0.50;
    specAccum += radLight * sp * ndotl;
  }

  return diffAccum;
}
`;
