import * as THREE from 'three';
import { buildChunkRawBuffers } from './ChunkMesherCore.js';

export function buffersToGeometry(buf) {
  if (!buf) return null;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(buf.positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(buf.normals, 3));
  geom.setAttribute('aTangent', new THREE.BufferAttribute(buf.tangents, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(buf.uvs, 2));
  geom.setAttribute('aTileUV', new THREE.BufferAttribute(buf.tileBounds, 4));
  geom.setAttribute('color', new THREE.BufferAttribute(buf.colors, 3));
  geom.setAttribute('aLightAO', new THREE.BufferAttribute(buf.aoLight, 4));
  geom.setIndex(new THREE.BufferAttribute(buf.indices, 1));
  geom.computeBoundingSphere();
  return geom;
}

export function buildChunkMeshes(world, chunk) {
  const raw = buildChunkRawBuffers(world, chunk, (id) => world.getBiomeById(id));
  return {
    solid: buffersToGeometry(raw.solid),
    cutout: buffersToGeometry(raw.cutout),
    glass: buffersToGeometry(raw.glass),
    water: buffersToGeometry(raw.water),
  };
}
