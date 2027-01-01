// AvioWeave Heavy Equipment: procedural three.js construction/paving machines.
export const VERSION = '0.2.0';

export { generateMachine, disposeMachine, resolveSpec } from './mesh.js';
export { CATALOG, TYPE_KEYS, normalizeType } from './catalog.js';
export { createMaterials, disposeMaterials } from './material.js';
export {
  buildExcavator, buildBulldozer, buildDumpTruck, buildWheelLoader, buildBackhoeLoader, buildMobileCrane,
  buildColdPlaner, buildSlipformPaver, buildChipSpreader, buildRemixingTransferVehicle, buildSoilCompactor,
  buildTrackUnit, buildTrackUndercarriage, buildWheel, buildWheelAxles, buildCab, buildArmChain,
  buildBucket, buildBlade, buildDumpBed, buildTruckCab, buildOutrigger,
  buildConveyor, buildDrum, buildSupportTrack,
} from './build.js';
export { makeRng, mixSeed, hashString } from './rng.js';
