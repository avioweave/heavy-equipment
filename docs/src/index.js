// AvioWeave Heavy Equipment: procedural three.js construction/paving machines.
export const VERSION = '0.1.0';

export { generateMachine, disposeMachine, resolveSpec } from './mesh.js';
export { CATALOG, TYPE_KEYS, normalizeType } from './catalog.js';
export { createMaterials, disposeMaterials } from './material.js';
export {
  buildExcavator, buildBulldozer, buildDumpTruck, buildWheelLoader, buildBackhoeLoader, buildMobileCrane,
  buildTrackUnit, buildTrackUndercarriage, buildWheel, buildWheelAxles, buildCab, buildArmChain,
  buildBucket, buildBlade, buildDumpBed, buildTruckCab, buildOutrigger,
} from './build.js';
export { makeRng, mixSeed, hashString } from './rng.js';
