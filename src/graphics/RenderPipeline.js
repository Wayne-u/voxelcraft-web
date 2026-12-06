import * as THREE from 'three';
import { WATER_LEVEL } from '../core/constants.js';
import { createVolumetricCloudMaterial } from './shaders/cloudShader.js';
import {
  createCloudResolveMaterial,
  createCopyDepthMaterial,
  createSsaoMaterial,
  createBilateralBlurMaterial,
  createVolumetricLightMaterial,
  createBloomExtractMaterial,
  createGaussianBlurMaterial,
  createCompositeMaterial,
} from './post/PostMaterials.js';

function makeHDRTarget(w, h, withDepth = false, withDepthTex = false) {
  const opts = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.HalfFloatType,
    depthBuffer: withDepth,
  };
  if (withDepthTex) {
    opts.depthTexture = new THREE.DepthTexture(w, h);
    opts.depthTexture.type = THREE.UnsignedIntType;
  }
  return new THREE.WebGLRenderTarget(w, h, opts);
}

function makeShadowTarget(size) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    depthTexture: new THREE.DepthTexture(size, size),
  });
  rt.depthTexture.type = THREE.UnsignedIntType;
  return rt;
}

export class RenderPipeline {
  constructor(renderer, sharedUniforms) {
    this.renderer = renderer;
    this.sharedUniforms = sharedUniforms;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const rw = Math.floor(this.width * this.dpr);
    const rh = Math.floor(this.height * this.dpr);
    const hw = Math.max(256, Math.floor(rw * 0.5));
    const hh = Math.max(256, Math.floor(rh * 0.5));
    const vw = Math.max(128, Math.floor(rw * 0.375));
    const vh = Math.max(128, Math.floor(rh * 0.375));
    const qw = Math.max(128, Math.floor(rw * 0.25));
    const qh = Math.max(128, Math.floor(rh * 0.25));

    // 1. Dual-Cascade Directional Shadow Maps (Near 1536 ±26m + Far 1536 ±112m)
    this.shadowSize = 1536;
    this.shadowSizeFar = 1536;
    this.shadowRT = makeShadowTarget(this.shadowSize);
    this.shadowRTFar = makeShadowTarget(this.shadowSizeFar);
    this.shadowCamera = new THREE.OrthographicCamera(-26, 26, 26, -26, 1, 190);
    this.shadowCameraFar = new THREE.OrthographicCamera(-112, 112, 112, -112, 1, 320);

    // Scratch math objects & cache state (zero per-frame heap allocations)
    this._tmpVec3 = new THREE.Vector3();
    this._tmpVec3B = new THREE.Vector3();
    this._tmpCamFwd = new THREE.Vector3();
    this._tmpFarTarget = new THREE.Vector3();
    this._tmpMat4 = new THREE.Matrix4();
    this._frustum = new THREE.Frustum();
    this._projScreenMat = new THREE.Matrix4();
    this._farShadowFrame = 0;
    this._lastFarPos = new THREE.Vector3(99999, 99999, 99999);
    this._lastFarDir = new THREE.Vector3(0, 1, 0);
    this._lastShadowScene = null;
    this.farShadowDirty = true;

    // 2. Render Targets
    this.reflectionRT = makeHDRTarget(Math.max(256, Math.floor(rw * 0.5)), Math.max(192, Math.floor(rh * 0.5)), true);
    this.reflectionCamera = new THREE.PerspectiveCamera();
    this.sceneRT = makeHDRTarget(rw, rh, true, true);
    this.composedRT = makeHDRTarget(rw, rh, true);

    this.ssaoRT = makeHDRTarget(hw, hh);
    this.ssaoBlurRT = makeHDRTarget(hw, hh);

    this.cloudRT = makeHDRTarget(hw, hh);
    this.cloudHistA = makeHDRTarget(hw, hh);
    this.cloudHistB = makeHDRTarget(hw, hh);
    this._cloudHistIdx = 0;
    this._cloudFrameIndex = 0;
    this._cloudHistoryValid = false;
    this._prevViewProj = new THREE.Matrix4();
    this._currViewProj = new THREE.Matrix4();
    this._lastCloudCamPos = new THREE.Vector3(99999, 99999, 99999);
    this._lastCloudSunDir = new THREE.Vector3(0, 1, 0);
    this._lastCloudScene = null;

    this.volLightRT = makeHDRTarget(vw, vh);
    this.volLightBlurRT = makeHDRTarget(vw, vh);
    this.bloomRT1 = makeHDRTarget(qw, qh);
    this.bloomRT2 = makeHDRTarget(qw, qh);

    // Bind render target textures into shared uniforms
    sharedUniforms.uShadowMap.value = this.shadowRT.depthTexture;
    sharedUniforms.uShadowMapFar.value = this.shadowRTFar.depthTexture;
    sharedUniforms.uReflectionMap.value = this.reflectionRT.texture;
    sharedUniforms.uSceneColorMap.value = this.sceneRT.texture;
    sharedUniforms.uSceneDepthMap.value = this.sceneRT.depthTexture;
    sharedUniforms.uResolution.value.set(rw, rh);

    // Fullscreen quad for post-processing passes
    this.fsCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fsGeo = new THREE.PlaneGeometry(2, 2);
    this.fsScene = new THREE.Scene();
    this.fsQuad = new THREE.Mesh(this.fsGeo);
    this.fsScene.add(this.fsQuad);

    this.initPostMaterials();
  }

  initPostMaterials() {
    this.cloudMat = createVolumetricCloudMaterial(this.sharedUniforms, this.sceneRT.depthTexture);
    this.cloudResolveMat = createCloudResolveMaterial(this.cloudRT, this.cloudHistA, this.sceneRT, this.sharedUniforms);
    this.copyDepthMat = createCopyDepthMaterial(this.sceneRT, this.cloudHistA, this.sharedUniforms);
    this.ssaoMat = createSsaoMaterial(this.sceneRT, this.ssaoRT);
    this.ssaoBlurMat = createBilateralBlurMaterial(
      this.ssaoRT.texture, this.sceneRT.depthTexture, this.ssaoRT.width, this.ssaoRT.height, 450.0, 1.25, true
    );
    this.volLightMat = createVolumetricLightMaterial(this.sceneRT, this.sharedUniforms);
    this.volLightBlurMat = createBilateralBlurMaterial(
      this.volLightRT.texture, this.sceneRT.depthTexture, this.volLightRT.width, this.volLightRT.height, 260.0, 1.35, false
    );
    this.bloomExtractMat = createBloomExtractMaterial(this.composedRT, this.sceneRT, this.sharedUniforms);
    this.blurMat = createGaussianBlurMaterial();
    this.compositeMat = createCompositeMaterial(
      this.composedRT, this.sceneRT, this.ssaoBlurRT, this.volLightBlurRT, this.bloomRT1, this.sharedUniforms
    );
  }

  resize(width, height, dprOverride = null) {
    this.width = width;
    this.height = height;
    this.dpr = dprOverride !== null ? dprOverride : Math.min(window.devicePixelRatio || 1, 1.5);
    const rw = Math.max(256, Math.floor(width * this.dpr));
    const rh = Math.max(256, Math.floor(height * this.dpr));
    const hw = Math.max(128, Math.floor(rw * 0.5));
    const hh = Math.max(128, Math.floor(rh * 0.5));
    const vw = Math.max(128, Math.floor(rw * 0.375));
    const vh = Math.max(128, Math.floor(rh * 0.375));
    const qw = Math.max(64, Math.floor(rw * 0.25));
    const qh = Math.max(64, Math.floor(rh * 0.25));

    this.sceneRT.setSize(rw, rh);
    this.composedRT.setSize(rw, rh);
    this.reflectionRT.setSize(Math.max(256, Math.floor(rw * 0.5)), Math.max(192, Math.floor(rh * 0.5)));

    this.ssaoRT.setSize(hw, hh);
    this.ssaoBlurRT.setSize(hw, hh);
    this.ssaoMat.uniforms.uResolution.value.set(hw, hh);
    this.ssaoBlurMat.uniforms.uTexelSize.value.set(1 / hw, 1 / hh);

    this.cloudRT.setSize(hw, hh);
    this.cloudHistA.setSize(hw, hh);
    this.cloudHistB.setSize(hw, hh);
    this.cloudResolveMat.uniforms.uTexelSize.value.set(1 / hw, 1 / hh);
    this._cloudHistoryValid = false;

    this.volLightRT.setSize(vw, vh);
    this.volLightBlurRT.setSize(vw, vh);
    this.volLightBlurMat.uniforms.uTexelSize.value.set(1 / vw, 1 / vh);

    this.bloomRT1.setSize(qw, qh);
    this.bloomRT2.setSize(qw, qh);
    this.sharedUniforms.uResolution.value.set(rw, rh);
  }

  runFullscreenPass(target, material) {
    this.renderer.setRenderTarget(target);
    this.fsQuad.material = material;
    this.renderer.render(this.fsScene, this.fsCamera);
  }

  updateCascadeCamera(cam, outMatrix, playerPos, lightDir, halfFrustum, distBack, mapSize) {
    const texelWorld = (halfFrustum * 2) / mapSize;
    cam.position.copy(lightDir).multiplyScalar(distBack);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);

    const lightSpacePos = this._tmpVec3.copy(playerPos).applyMatrix4(cam.matrixWorldInverse);
    lightSpacePos.x = Math.floor(lightSpacePos.x / texelWorld) * texelWorld;
    lightSpacePos.y = Math.floor(lightSpacePos.y / texelWorld) * texelWorld;
    lightSpacePos.z = Math.floor(lightSpacePos.z / texelWorld) * texelWorld;

    const snappedTarget = lightSpacePos.applyMatrix4(cam.matrixWorld);
    cam.position.copy(snappedTarget).addScaledVector(lightDir, distBack);
    cam.lookAt(snappedTarget);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    outMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }

  hasVisibleWater(waterScene, camera) {
    if (!waterScene || waterScene.children.length === 0) return false;
    this._projScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreenMat);
    for (let i = 0; i < waterScene.children.length; i++) {
      const obj = waterScene.children[i];
      if (obj.visible && this._frustum.intersectsObject(obj)) return true;
    }
    return false;
  }

  render(scenes, camera, playerPos, skyInfo, settings, hurtFlash, hooks = null) {
    const { opaqueScene, waterScene, overlayScene, shadowScene, skyMesh, viewmodelScene, viewmodelCamera } = scenes;
    const renderer = this.renderer;

    this.sharedUniforms.uCameraNear.value = camera.near;
    this.sharedUniforms.uCameraFar.value = camera.far;
    this.sharedUniforms.uWorldCameraPos.value.copy(camera.position);
    const waterSurfaceY = WATER_LEVEL + 0.88;
    const isUnderwater = (typeof hooks?.isCameraUnderwater === 'boolean'
      ? hooks.isCameraUnderwater
      : camera.position.y < waterSurfaceY) ? 1.0 : 0.0;
    this.sharedUniforms.uCameraUnderwater.value = isUnderwater;

    // PASS 1: DUAL-CASCADE SHADOW MAPS (Near every frame + Far smart-throttled)
    this.sharedUniforms.uShadowEnabled.value = settings.shadows ? 1.0 : 0.0;
    if (settings.shadows) {
      const shDir = skyInfo.shadowLightDir || skyInfo.activeLightDir;
      this.updateCascadeCamera(this.shadowCamera, this.sharedUniforms.uShadowMatrix.value, playerPos, shDir, 26, 85, this.shadowSize);
      renderer.setRenderTarget(this.shadowRT);
      renderer.clear(true, true, false);
      renderer.render(shadowScene, this.shadowCamera);

      camera.getWorldDirection(this._tmpCamFwd);
      this._tmpCamFwd.y = 0;
      const fwdLen = this._tmpCamFwd.length();
      this._tmpFarTarget.copy(playerPos);
      if (fwdLen > 0.01) this._tmpFarTarget.addScaledVector(this._tmpCamFwd, 42.0 / fwdLen);

      this._farShadowFrame++;
      const needFarUpdate =
        this.farShadowDirty ||
        this._lastShadowScene !== shadowScene ||
        this._lastFarDir.dot(shDir) < 0.99998 ||
        this._lastFarPos.distanceToSquared(this._tmpFarTarget) > 1.0 ||
        (this._farShadowFrame & 1) === 0;

      if (needFarUpdate) {
        this.updateCascadeCamera(this.shadowCameraFar, this.sharedUniforms.uShadowMatrixFar.value, this._tmpFarTarget, shDir, 112, 155, this.shadowSizeFar);
        renderer.setRenderTarget(this.shadowRTFar);
        renderer.clear(true, true, false);
        renderer.render(shadowScene, this.shadowCameraFar);
        this.farShadowDirty = false;
        this._lastShadowScene = shadowScene;
        this._lastFarDir.copy(shDir);
        this._lastFarPos.copy(this._tmpFarTarget);
      }
    }

    // PASS 2: PLANAR WATER REFLECTION (Frustum-culled when no water is visible)
    const runWaterReflection = settings.waterReflection && isUnderwater < 0.5 && this.hasVisibleWater(waterScene, camera);
    this.sharedUniforms.uPlanarReflectionEnabled.value = runWaterReflection ? 1.0 : 0.0;
    if (runWaterReflection) {
      hooks?.onBeforeReflection?.();
      const rc = this.reflectionCamera;
      rc.fov = camera.fov;
      rc.aspect = camera.aspect;
      rc.near = camera.near;
      rc.far = camera.far;
      rc.updateProjectionMatrix();

      rc.position.set(camera.position.x, 2 * waterSurfaceY - camera.position.y, camera.position.z);
      rc.rotation.order = 'YXZ';
      rc.rotation.set(-camera.rotation.x, camera.rotation.y, 0, 'YXZ');
      rc.updateMatrixWorld();

      if (skyMesh) skyMesh.position.copy(rc.position);
      this.sharedUniforms.uClipPlane.value.set(0, 1, 0, -(waterSurfaceY - 0.15));
      const savedSteps = this.sharedUniforms.uCloudSteps.value;
      this.sharedUniforms.uCloudSteps.value = Math.min(savedSteps, 20);
      this.sharedUniforms.uIsReflectionPass.value = 1.0;

      renderer.setRenderTarget(this.reflectionRT);
      renderer.clear(true, true, false);
      renderer.render(opaqueScene, rc);

      if (skyMesh) skyMesh.position.copy(camera.position);
      this.sharedUniforms.uIsReflectionPass.value = 0.0;
      this.sharedUniforms.uCloudSteps.value = savedSteps;
      this.sharedUniforms.uClipPlane.value.set(0, 1, 0, 100000);
      hooks?.onAfterReflection?.();
    }

    // PASS 3: MAIN OPAQUE + CUTOUT + ANALYTICAL SKY + MOBS
    renderer.setRenderTarget(this.sceneRT);
    renderer.clear(true, true, false);
    renderer.render(opaqueScene, camera);
    let totalTris = renderer.info.render.triangles;

    // PASS 3b & 3c: HALF-RES EARLY-Z VOLUMETRIC CLOUDS + TEMPORAL RESOLVE
    const runClouds = settings.volumetricClouds && isUnderwater < 0.5;
    let resolvedCloudTex = this.cloudHistA.texture;
    if (runClouds) {
      this._currViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this._tmpMat4.copy(this._currViewProj).invert();

      const camJumpSq = this._lastCloudCamPos.distanceToSquared(camera.position);
      if (this._lastCloudScene !== opaqueScene || camJumpSq > 400.0 || this._lastCloudSunDir.dot(skyInfo.sunDir) < 0.996) {
        this._cloudHistoryValid = false;
      }

      this._cloudFrameIndex = (this._cloudFrameIndex + 1) & 1023;
      this.cloudMat.uniforms.uInvViewProj.value.copy(this._tmpMat4);
      this.cloudMat.uniforms.uFrameIndex.value = this._cloudFrameIndex;
      this.runFullscreenPass(this.cloudRT, this.cloudMat);

      const prevHist = this._cloudHistIdx === 0 ? this.cloudHistA : this.cloudHistB;
      const nextHist = this._cloudHistIdx === 0 ? this.cloudHistB : this.cloudHistA;
      this.cloudResolveMat.uniforms.uPrevCloud.value = prevHist.texture;
      this.cloudResolveMat.uniforms.uInvViewProj.value.copy(this._tmpMat4);
      this.cloudResolveMat.uniforms.uPrevViewProj.value.copy(this._prevViewProj);
      this.cloudResolveMat.uniforms.uHistoryValid.value = this._cloudHistoryValid ? 1.0 : 0.0;
      this.runFullscreenPass(nextHist, this.cloudResolveMat);

      resolvedCloudTex = nextHist.texture;
      this._cloudHistIdx ^= 1;
      this._prevViewProj.copy(this._currViewProj);
      this._lastCloudCamPos.copy(camera.position);
      this._lastCloudSunDir.copy(skyInfo.sunDir);
      this._lastCloudScene = opaqueScene;
      this._cloudHistoryValid = true;
    } else {
      this._cloudHistoryValid = false;
    }

    // PASS 4: COPY OPAQUE COLOR & DEPTH + COMPOSITE CLOUDS -> COMPOSED RT, THEN WATER + OVERLAYS
    this.copyDepthMat.uniforms.uCloudTex.value = resolvedCloudTex;
    this.copyDepthMat.uniforms.uCloudsEnabled.value = runClouds ? 1.0 : 0.0;
    renderer.setRenderTarget(this.composedRT);
    renderer.clear(true, true, false);
    this.fsQuad.material = this.copyDepthMat;
    renderer.render(this.fsScene, this.fsCamera);

    renderer.autoClear = false;
    renderer.render(waterScene, camera);
    totalTris += renderer.info.render.triangles;
    renderer.render(overlayScene, camera);
    totalTris += renderer.info.render.triangles;
    this.lastSceneTriangles = totalTris;
    if (viewmodelScene && viewmodelCamera) {
      renderer.clearDepth();
      renderer.render(viewmodelScene, viewmodelCamera);
    }
    renderer.autoClear = true;

    // PASS 5: SSAO + MICRO CONTACT SHADOWS
    if (settings.ssao || (settings.contactShadows && settings.shadows)) {
      this.ssaoMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      this.ssaoMat.uniforms.uProj.value.copy(camera.projectionMatrix);
      this.ssaoMat.uniforms.uStrength.value = settings.ssaoStrength ?? 1.0;
      this.ssaoMat.uniforms.uSsaoEnabled.value = settings.ssao ? 1.0 : 0.0;
      this.ssaoMat.uniforms.uContactEnabled.value = (settings.contactShadows && settings.shadows) ? 1.0 : 0.0;
      this.ssaoMat.uniforms.uSunViewDir.value.copy(skyInfo.activeLightDir).transformDirection(camera.matrixWorldInverse);
      this.ssaoMat.uniforms.uSunAbove.value = THREE.MathUtils.smoothstep(skyInfo.activeLightDir.y, 0.05, 0.22);
      this.runFullscreenPass(this.ssaoRT, this.ssaoMat);
      this.runFullscreenPass(this.ssaoBlurRT, this.ssaoBlurMat);
    }

    // PASS 5b: TRUE 3D VOLUMETRIC LIGHT SHAFTS (Above-water godrays + Underwater Tyndall sunbeams!)
    const runVolLight = settings.volumetricLight && settings.shadows && skyInfo.activeLightDir.y > 0.04;
    if (runVolLight) {
      this._tmpMat4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.volLightMat.uniforms.uInvViewProj.value.copy(this._tmpMat4).invert();
      this.runFullscreenPass(this.volLightRT, this.volLightMat);
      this.runFullscreenPass(this.volLightBlurRT, this.volLightBlurMat);
    }

    // PASS 6: SELECTIVE HDR BLOOM + SCREEN-SPACE SUN SHAFTS
    const runBloomOrShafts = settings.bloom || settings.sunShafts;
    if (runBloomOrShafts) {
      const sunNDC = this._tmpVec3B.copy(camera.position).addScaledVector(skyInfo.sunDir, 200).project(camera);
      const sunVis = (sunNDC.z < 1.0 && skyInfo.sunDir.y > -0.05 && settings.sunShafts)
        ? Math.max(0, 1.0 - this.sharedUniforms.uRainFactor.value) * THREE.MathUtils.smoothstep(skyInfo.sunDir.y, -0.05, 0.2) * (isUnderwater > 0.5 ? 0.55 : 1.0)
        : 0.0;
      this.bloomExtractMat.uniforms.uSunScreenPos.value.set(sunNDC.x * 0.5 + 0.5, sunNDC.y * 0.5 + 0.5);
      this.bloomExtractMat.uniforms.uSunVis.value = sunVis;
      this.bloomExtractMat.uniforms.uExtractBloom.value = settings.bloom ? 1.0 : 0.0;
      this.runFullscreenPass(this.bloomRT1, this.bloomExtractMat);

      this.blurMat.uniforms.uTex.value = this.bloomRT1.texture;
      this.blurMat.uniforms.uDirection.value.set(1.5 / this.bloomRT1.width, 0);
      this.runFullscreenPass(this.bloomRT2, this.blurMat);

      this.blurMat.uniforms.uTex.value = this.bloomRT2.texture;
      this.blurMat.uniforms.uDirection.value.set(0, 1.5 / this.bloomRT1.height);
      this.runFullscreenPass(this.bloomRT1, this.blurMat);
    }

    // PASS 7: FINAL COMPOSITE + ACES FITTED FILMIC TONE MAPPING -> SCREEN
    this.compositeMat.uniforms.uSsaoEnabled.value = settings.ssao ? 1.0 : 0.0;
    this.compositeMat.uniforms.uContactEnabled.value = (settings.contactShadows && settings.shadows) ? 1.0 : 0.0;
    this.compositeMat.uniforms.uVolLightEnabled.value = runVolLight ? 1.0 : 0.0;
    this.compositeMat.uniforms.uBloomEnabled.value = runBloomOrShafts ? 1.0 : 0.0;
    this.compositeMat.uniforms.uBloomIntensity.value = settings.bloom
      ? ((settings.bloomIntensity || 0) > 0.01 ? settings.bloomIntensity : 0.22)
      : 0.35;
    this.compositeMat.uniforms.uHurtFlash.value = hurtFlash;
    this.runFullscreenPass(null, this.compositeMat);
  }
}
