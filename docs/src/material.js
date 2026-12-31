// Materials: plain PBR MeshStandardMaterial, painted in code (no downloaded textures, same zero-asset
// policy as buildings/src/textures.js, just without the procedural pixel textures — v1 scope, see README).
import * as THREE from 'three';

/** One fresh material set per machine instance (cheap, lets each instance tint its own body colour). */
export function createMaterials({ body = 0xf2b705, accent = 0x1a1a1a } = {}) {
  return {
    body: new THREE.MeshStandardMaterial({ color: body, metalness: 0.55, roughness: 0.45 }),
    accent: new THREE.MeshStandardMaterial({ color: accent, metalness: 0.6, roughness: 0.4 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x3a3d40, metalness: 0.85, roughness: 0.3 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x1f2123, metalness: 0.8, roughness: 0.35 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1b2733, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.6 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x151515, metalness: 0.05, roughness: 0.9 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xcfd3d6, metalness: 1, roughness: 0.2 }),
    hazard: new THREE.MeshStandardMaterial({ color: 0xff8c00, metalness: 0.4, roughness: 0.5 }),
    hook: new THREE.MeshStandardMaterial({ color: 0x4a4a4a, metalness: 0.9, roughness: 0.25 }),
  };
}

export function disposeMaterials(mats) {
  for (const m of Object.values(mats)) m.dispose();
}
