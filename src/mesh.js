// Top-level machine generator: resolves a spec against the catalog, builds the right type, counts
// triangles, and (optionally) adds a ground shadow plane. Mirrors buildings/src/mesh.js's role.
import * as THREE from 'three';
import { CATALOG, normalizeType } from './catalog.js';
import { createMaterials } from './material.js';
import {
  buildExcavator, buildBulldozer, buildDumpTruck, buildWheelLoader, buildBackhoeLoader, buildMobileCrane,
  buildColdPlaner, buildSlipformPaver, buildChipSpreader, buildRemixingTransferVehicle, buildSoilCompactor,
} from './build.js';

const BUILDERS = {
  excavator: buildExcavator,
  bulldozer: buildBulldozer,
  dump_truck: buildDumpTruck,
  wheel_loader: buildWheelLoader,
  backhoe_loader: buildBackhoeLoader,
  mobile_crane: buildMobileCrane,
  cold_planer: buildColdPlaner,
  slipform_paver: buildSlipformPaver,
  chip_spreader: buildChipSpreader,
  remixing_transfer_vehicle: buildRemixingTransferVehicle,
  soil_compactor: buildSoilCompactor,
};

/** Fill in catalog defaults + sane articulation defaults for a (possibly partial) input. */
export function resolveSpec(input = {}) {
  const type = normalizeType(input.type);
  const cat = CATALOG[type];
  return {
    type,
    label: cat.label,
    locomotion: cat.locomotion,
    size: input.size || cat.size,
    body: input.body ?? cat.body,
    accent: input.accent ?? cat.accent,
    detail: input.detail ?? 1,
    params: input.params || {},
  };
}

function countTriangles(group) {
  let tris = 0;
  group.traverse((o) => {
    if (o.isMesh && o.geometry) {
      const g = o.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    }
  });
  return tris;
}

/**
 * Build one machine. Returns a THREE.Group with userData { type, label, triangles, pivots } and the
 * pivot objects used for articulation (boom, bucket, blade, bed, outriggers, ...) by name, per type.
 */
export function generateMachine(input = {}) {
  const spec = resolveSpec(input);
  const mats = createMaterials({ body: spec.body, accent: spec.accent });
  const build = BUILDERS[spec.type];
  const { group, pivots } = build(spec.size, mats, { ...spec.params, detail: spec.detail });
  group.userData.type = spec.type;
  group.userData.label = spec.label;
  group.userData.locomotion = spec.locomotion;
  group.userData.pivots = pivots;
  group.userData.materials = mats;
  group.userData.triangles = countTriangles(group);
  group.userData.spec = spec;
  return group;
}

export function disposeMachine(group) {
  if (group.userData.materials) for (const m of Object.values(group.userData.materials)) m.dispose();
  group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
}
