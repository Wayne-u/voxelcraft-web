import * as THREE from 'three';
import { createSkyMaterial } from './Shaders.js';
import { CloudTextures } from './CloudTextures.js';
import { mulberry32 } from '../core/noise.js';

export class SkyAndWeather {
  constructor(sharedUniforms) {
    this.sharedUniforms = sharedUniforms;

    this.timeOfDay = 0.34;
    this.baseDaySpeed = 1 / 420;
    this.timeSpeedMultiplier = 1.0;
    this.daySpeed = this.baseDaySpeed;
    this.freezeTime = false;
    this.weather = 'clear';
    this.rainIntensity = 0.0;

    // Precompute RDR2 3D Perlin-Worley Data3DTexture & 2D Weather Map once!
    this.cloudTextures = new CloudTextures();

    // Large atmospheric Sky Dome (radius 1050 so 32-chunk render distance NEVER clips!)
    const skyGeo = new THREE.SphereGeometry(1050, 36, 24);
    this.skyMat = createSkyMaterial(sharedUniforms, this.cloudTextures);
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -10;

    // Rain particle streaks
    this.rainCount = 1500;
    this.buildRain();

    // Reusable per-frame math & color buffers (zero GC churn!)
    this._sunDir = new THREE.Vector3();
    this._activeLightDir = new THREE.Vector3();
    this._shadowLightDir = new THREE.Vector3();
    this._sunColor = new THREE.Color();
    this._ambientColor = new THREE.Color();
    this._fogColor = new THREE.Color();
    this._rainFog = new THREE.Color();
    this._noonSun = new THREE.Color(2.10, 1.94, 1.66);
    this._sunsetSun = new THREE.Color(2.35, 0.88, 0.30);
    this._moonLight = new THREE.Color(0.18, 0.24, 0.36);
    this._dayAmb = new THREE.Color(0.16, 0.28, 0.48);
    this._sunsetAmb = new THREE.Color(0.24, 0.19, 0.18);
    this._nightAmb = new THREE.Color(0.020, 0.034, 0.064);
    this._rainAmb = new THREE.Color(0.19, 0.23, 0.29);
    this._dayFog = new THREE.Color(0.42, 0.64, 0.88);
    this._sunsetFog = new THREE.Color(0.92, 0.46, 0.20);
    this._nightFog = new THREE.Color(0.015, 0.026, 0.050);
    this._rainFogNight = new THREE.Color(0.04, 0.06, 0.09);
    this._rainFogDay = new THREE.Color(0.28, 0.33, 0.39);
    this._skyInfo = {
      sunDir: this._sunDir,
      activeLightDir: this._activeLightDir,
      shadowLightDir: this._shadowLightDir,
      dayFactor: 1,
      sunsetFactor: 0,
    };
  }

  buildRain() {
    const positions = new Float32Array(this.rainCount * 6);
    const rng = mulberry32(991122);
    this.rainOffsets = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainOffsets[i * 3] = (rng() - 0.5) * 44;
      this.rainOffsets[i * 3 + 1] = rng() * 32;
      this.rainOffsets[i * 3 + 2] = (rng() - 0.5) * 44;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xb8d4f2,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
  }

  setWeather(w) {
    this.weather = w;
  }

  setTimePreset(preset) {
    if (preset === 'dawn' || preset === 'sunrise') this.timeOfDay = 0.255;
    else if (preset === 'day' || preset === 'noon') this.timeOfDay = 0.42;
    else if (preset === 'sunset') this.timeOfDay = 0.742;
    else if (preset === 'night' || preset === 'midnight') this.timeOfDay = 0.02;
  }

  setTimeSpeed(mult) {
    const clamped = Math.max(0, Math.min(30, Number(mult) || 0));
    this.timeSpeedMultiplier = Math.round(clamped * 100) / 100;
    this.daySpeed = this.baseDaySpeed * this.timeSpeedMultiplier;
  }

  update(dt, elapsed, playerPos, pauseTime = false) {
    if (!this.freezeTime && !pauseTime && this.timeSpeedMultiplier > 0.0001) {
      this.timeOfDay = (this.timeOfDay + dt * this.baseDaySpeed * this.timeSpeedMultiplier) % 1.0;
    }

    const targetRain = this.weather === 'rain' ? 1.0 : 0.0;
    this.rainIntensity += (targetRain - this.rainIntensity) * Math.min(1, dt * 1.6);

    const angle = (this.timeOfDay - 0.25) * Math.PI * 2.0;
    const sunX = Math.cos(angle);
    const sunY = Math.sin(angle);
    const sunDir = this._sunDir.set(sunX, sunY, 0.34).normalize();

    const isDay = sunY > -0.06;
    const activeLightDir = this._activeLightDir.copy(sunDir);
    if (!isDay) activeLightDir.negate();
    if (activeLightDir.y < 0.22) {
      activeLightDir.y = 0.22;
      activeLightDir.normalize();
    }

    // Fine 0.48° shadow-map light quantization aligned with activeLightDir min-Y (zero shadow/shading mismatch!)
    const qAngle = Math.round(angle * 120) / 120;
    const shadowLightDir = this._shadowLightDir.set(Math.cos(qAngle), Math.sin(qAngle), 0.34).normalize();
    if (Math.sin(qAngle) <= -0.06) shadowLightDir.negate();
    if (shadowLightDir.y < 0.22) {
      shadowLightDir.y = 0.22;
      shadowLightDir.normalize();
    }

    const dayFactor = THREE.MathUtils.smoothstep(sunY, -0.14, 0.22);
    const sunsetFactor = Math.exp(-Math.pow((sunY - 0.04) / 0.16, 2.0));

    // Crisp RDR2 high-contrast sunlit highlights vs rich deep sky-cooled shadows (zero GC allocs!)
    const sunColor = this._sunColor.lerpColors(this._moonLight, this._noonSun, dayFactor);
    sunColor.lerp(this._sunsetSun, sunsetFactor * 0.92);
    const twilightDip = 0.34 + 0.66 * Math.min(1.0, Math.abs(sunY + 0.06) / 0.10);
    sunColor.multiplyScalar(twilightDip * (1.0 - this.rainIntensity * 0.54));

    const ambientColor = this._ambientColor.lerpColors(this._nightAmb, this._dayAmb, dayFactor);
    ambientColor.lerp(this._sunsetAmb, sunsetFactor * 0.72);
    ambientColor.lerp(this._rainAmb, this.rainIntensity * 0.60);

    const fogColor = this._fogColor.lerpColors(this._nightFog, this._dayFog, dayFactor);
    fogColor.lerp(this._sunsetFog, sunsetFactor * 0.90);
    this._rainFog.lerpColors(this._rainFogNight, this._rainFogDay, dayFactor);
    fogColor.lerp(this._rainFog, this.rainIntensity * 0.76);

    this.sharedUniforms.uSunDir.value.copy(sunDir);
    if (this.sharedUniforms.uLightDir) this.sharedUniforms.uLightDir.value.copy(activeLightDir);
    this.sharedUniforms.uSunColor.value.copy(sunColor);
    this.sharedUniforms.uAmbientColor.value.copy(ambientColor);
    this.sharedUniforms.uFogColor.value.copy(fogColor);
    this.sharedUniforms.uDayFactor.value = dayFactor;
    this.sharedUniforms.uSunsetFactor.value = sunsetFactor;
    this.sharedUniforms.uRainFactor.value = this.rainIntensity;
    this.sharedUniforms.uWorldCameraPos.value.copy(playerPos);

    this.skyMesh.position.copy(playerPos);

    if (this.rainIntensity > 0.02) {
      this.rainLines.visible = true;
      this.rainLines.material.opacity = this.rainIntensity * 0.42;
      const posAttr = this.rainLines.geometry.attributes.position;
      const arr = posAttr.array;
      const fallSpeed = 28.0;
      for (let i = 0; i < this.rainCount; i++) {
        this.rainOffsets[i * 3 + 1] -= fallSpeed * dt;
        if (this.rainOffsets[i * 3 + 1] < -6) this.rainOffsets[i * 3 + 1] += 32;
        const rx = playerPos.x + this.rainOffsets[i * 3];
        const ry = playerPos.y + this.rainOffsets[i * 3 + 1];
        const rz = playerPos.z + this.rainOffsets[i * 3 + 2];
        const base = i * 6;
        arr[base] = rx; arr[base + 1] = ry; arr[base + 2] = rz;
        arr[base + 3] = rx - 0.14; arr[base + 4] = ry - 0.85; arr[base + 5] = rz - 0.08;
      }
      posAttr.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    this._skyInfo.dayFactor = dayFactor;
    this._skyInfo.sunsetFactor = sunsetFactor;
    return this._skyInfo;
  }
}
