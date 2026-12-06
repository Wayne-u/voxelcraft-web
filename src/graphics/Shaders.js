// Barrel re-export for modularized GLSL3 shaders (terrain, entities, water, volumetric clouds & sky)
export {
  createTerrainMaterial,
  createEntityMaterial,
  createShadowDepthMaterial,
  createEntityShadowMaterial,
} from './shaders/terrainShader.js';
export { createWaterMaterial } from './shaders/waterShader.js';
export { createVolumetricCloudMaterial, createSkyMaterial } from './shaders/cloudShader.js';
