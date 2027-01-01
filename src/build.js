// Procedural geometry builders for AvioWeave Heavy Equipment.
//
// Convention: forward = +Z, up = +Y, width = X. Every sub-assembly's local origin sits at its mount
// point (ground for undercarriages, the hinge for an arm segment) so callers just position/rotate the
// returned THREE.Group. Pivot groups used for articulation (boom lift, blade tilt, bed tip, outrigger
// swing, boom rotate/telescope) are returned by name so the demo and tests can drive them directly.
import * as THREE from 'three';
import { createKinematicChain, setChainAngles, quatFromAxisAngle, quatMultiply } from '@avioweave/rigging';

// ---------------------------------------------------------------- shared undercarriage/cab/arm parts

/** A single track unit (belt + idlers + frame rail). Origin at ground, extends up. detail 0 = fewer tris. */
export function buildTrackUnit(len, h, w, mats, detail = 1) {
  const g = new THREE.Group();
  const beltH = h * 0.62;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(w, beltH, len), mats.rubber);
  belt.position.y = beltH / 2;
  g.add(belt);
  const idlerR = beltH / 2;
  const idlerSeg = detail >= 1 ? 16 : 8;
  for (const sgn of [-1, 1]) {
    const idler = new THREE.Mesh(new THREE.CylinderGeometry(idlerR, idlerR, w * 0.92, idlerSeg), mats.darkSteel);
    idler.rotation.z = Math.PI / 2;
    idler.position.set(0, idlerR, sgn * (len / 2 - idlerR * 0.5));
    g.add(idler);
  }
  const frameH = h * 0.3;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, frameH, len * 0.8), mats.steel);
  frame.position.y = beltH + frameH / 2 - 0.02;
  g.add(frame);
  if (detail >= 1) {
    const rollerCount = 5;
    for (let i = 0; i < rollerCount; i++) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(idlerR * 0.5, idlerR * 0.5, w * 0.78, 10), mats.darkSteel);
      roller.rotation.z = Math.PI / 2;
      roller.position.set(0, beltH * 0.55, (i - (rollerCount - 1) / 2) * (len * 0.7 / (rollerCount - 1)));
      g.add(roller);
    }
  }
  g.userData.topY = beltH + frameH;
  return g;
}

/** Left/right track pair under a chassis of the given footprint. Returns { group, topY }. */
export function buildTrackUndercarriage(length, width, height, mats, detail = 1) {
  const g = new THREE.Group();
  const trackW = width * 0.26;
  const trackLen = length * 0.86;
  const trackH = height * 0.36;
  let topY = 0;
  for (const side of [-1, 1]) {
    const unit = buildTrackUnit(trackLen, trackH, trackW, mats, detail);
    unit.position.x = side * (width / 2 - trackW / 2);
    g.add(unit);
    topY = unit.userData.topY;
  }
  return { group: g, topY };
}

/** A road wheel: tire + hub, origin at wheel centre, axle along X. */
export function buildWheel(radius, width, mats, detail = 1) {
  const g = new THREE.Group();
  const seg = detail >= 1 ? 22 : 10;
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, seg), mats.rubber);
  tire.rotation.z = Math.PI / 2;
  g.add(tire);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.42, radius * 0.42, width * 1.08, Math.max(6, seg / 2)), mats.chrome);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  return g;
}

/** Wheel axles under a chassis. axles: array of z offsets (front to rear); dual = rear duals (dump truck). */
export function buildWheelAxles(axles, trackWidth, radius, width, mats, detail = 1, dualRear = false) {
  const g = new THREE.Group();
  axles.forEach((z, i) => {
    const dual = dualRear && i === axles.length - 1;
    for (const side of [-1, 1]) {
      const x = side * trackWidth / 2;
      const w = buildWheel(radius, width, mats, detail);
      w.position.set(x, radius, z);
      g.add(w);
      if (dual) {
        const w2 = buildWheel(radius, width, mats, detail);
        w2.position.set(side * (trackWidth / 2 + width * 1.1), radius, z);
        g.add(w2);
      }
    }
  });
  g.userData.topY = radius * 2;
  return g;
}

/** A cab box with a glass band. Origin at base-centre-front-ish; call positions it. */
export function buildCab(w, h, d, mats) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.body);
  frame.position.y = h / 2;
  g.add(frame);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, h * 0.5, d * 0.92), mats.glass);
  glass.position.set(0, h * 0.66, 0);
  g.add(glass);
  return g;
}

/**
 * A chain of hinged arm segments (boom -> stick -> ... ), each lying along local +Z at rest.
 * Hinge state/limits are driven by @avioweave/rigging's KinematicChain primitive: each
 * segment becomes one `HingeJoint` (pivot offset from the previous link, X axis by default,
 * optional `seg.axis`/`seg.minAngle`/`seg.maxAngle`), and `setAngles(angles)` clamps+applies
 * them in one call, exactly like the acceptance primitive this chain is built from (see
 * `@avioweave/rigging`'s README and `avioweave/emergency-services`' migrated fifth-wheel hinge).
 *
 * A segment may also set `staticRotation: { axis, angle }` for a link that needs a FIXED
 * orientation on top of its hinge angle (e.g. the backhoe loader's boom mount, which stows
 * pointing backward). It's composed as `hinge ∘ static` via rigging's own `quatMultiply`,
 * which reproduces exactly what the old `object.rotation.set(hingeAngle, staticAngle, 0)`
 * (three.js default Euler order 'XYZ', z=0) used to produce — see
 * `arm chain: staticRotation composition matches the old Euler('XYZ') result bit-for-bit`
 * in the test suite for the derivation and a direct numeric check.
 *
 * Returns { root, tip, pivots, chain, setAngles(angles) }. `pivots[i]` is still the plain
 * THREE.Group each segment's mesh/children hang off of, so callers mount tools on `tip` or
 * read pivot world positions exactly as before.
 */
export function buildArmChain(segments, mats) {
  const pivots = [];
  const root = new THREE.Group();
  let parent = root;
  let offsetZ = 0;
  const linkOptions = [];
  for (const seg of segments) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(seg.width, seg.height, seg.length), seg.mat || mats.body);
    mesh.position.z = seg.length / 2;
    parent.add(mesh);
    pivots.push(parent);
    linkOptions.push({ pivot: [0, 0, offsetZ], axis: seg.axis ?? [1, 0, 0], minAngle: seg.minAngle, maxAngle: seg.maxAngle });
    offsetZ = seg.length;
    const next = new THREE.Group();
    next.position.z = seg.length;
    parent.add(next);
    parent = next;
  }
  const chain = createKinematicChain(linkOptions);

  /** Sets every link's angle (clamped) through rigging, and writes the resulting
   * quaternion onto each pivot group. Returns the resulting (clamped) angles. */
  function setAngles(angles) {
    setChainAngles(chain, angles);
    chain.links.forEach((link, i) => {
      const hingeQuat = quatFromAxisAngle(link.axis, link.angle);
      const staticRot = segments[i].staticRotation;
      const quat = staticRot ? quatMultiply(hingeQuat, quatFromAxisAngle(staticRot.axis, staticRot.angle)) : hingeQuat;
      pivots[i].quaternion.set(...quat);
    });
    return chain.links.map((l) => l.angle);
  }

  return { root, tip: parent, pivots, chain, setAngles };
}

/** Excavator/loader-style scoop bucket with teeth, opening facing +Z. */
export function buildBucket(width, depth, height, mats) {
  const g = new THREE.Group();
  const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth * 0.22), mats.darkSteel);
  back.position.set(0, height * 0.3, depth * 0.11);
  g.add(back);
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.2, depth), mats.darkSteel);
  bottom.position.set(0, -height * 0.05, depth * 0.5);
  bottom.rotation.x = -0.22;
  g.add(bottom);
  const side = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth * 0.08), mats.darkSteel);
  side.position.set(0, height * 0.3, depth * 0.96);
  g.add(side);
  const teethCount = 5;
  for (let i = 0; i < teethCount; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(width / (teethCount * 2.4), height * 0.4, 4), mats.darkSteel);
    t.rotation.x = Math.PI * 0.62;
    t.position.set((i - (teethCount - 1) / 2) * (width / teethCount), -height * 0.05, depth * 1.0);
    g.add(t);
  }
  return g;
}

/** A flat push/dozer blade, facing +Z, origin at its lift-arm mount (back-centre, ground height). */
export function buildBlade(width, height, mats) {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(width, height, height * 0.18), mats.body);
  panel.position.set(0, height / 2, 0);
  panel.rotation.x = -0.08;
  g.add(panel);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(width * 0.98, height * 0.12, height * 0.2), mats.darkSteel);
  edge.position.set(0, height * 0.06, height * 0.02);
  g.add(edge);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(width * 0.05, height * 0.9, height * 0.16), mats.darkSteel);
    wing.position.set(side * width * 0.49, height * 0.47, 0);
    g.add(wing);
  }
  return g;
}

/** Open-top rectangular dump bed, origin at the rear pivot (ground level, rear of bed). */
export function buildDumpBed(length, width, height, mats) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.16, length), mats.body);
  floor.position.set(0, height * 0.08, length / 2);
  g.add(floor);
  const front = new THREE.Mesh(new THREE.BoxGeometry(width, height, height * 0.14), mats.body);
  front.position.set(0, height / 2, length - height * 0.07);
  g.add(front);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(width * 0.06, height * 0.78, length * 0.98), mats.body);
    wall.position.set(side * width / 2, height * 0.42, length / 2);
    g.add(wall);
  }
  return g;
}

/** A box-truck style cab-forward cab for the dump truck / crane, origin at ground, front of cab. */
export function buildTruckCab(w, h, d, mats) {
  const g = buildCab(w, h, d, mats);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 0.16, d * 0.1), mats.darkSteel);
  bumper.position.set(0, h * 0.1, -d * 0.5);
  g.add(bumper);
  return g;
}

/** Extendable outrigger leg (base beam + vertical jack) for the crane. extend in [0,1]. */
export function buildOutrigger(length, mats, extend = 0) {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, Math.max(0.3, length * extend)), mats.steel);
  beam.position.z = Math.max(0.3, length * extend) / 2;
  g.add(beam);
  const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, extend > 0.05 ? 0.55 : 0.08, 10), mats.darkSteel);
  jack.position.set(0, -(extend > 0.05 ? 0.27 : 0.04), Math.max(0.3, length * extend));
  g.add(jack);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12), mats.darkSteel);
  pad.position.set(0, extend > 0.05 ? -0.55 : -0.08, Math.max(0.3, length * extend));
  g.add(pad);
  return g;
}

/** A plain conveyor trough + belt, origin at its low/base end, extends along local +Z. */
export function buildConveyor(length, width, height, mats) {
  const g = new THREE.Group();
  const trough = new THREE.Mesh(new THREE.BoxGeometry(width, height * 0.3, length), mats.darkSteel);
  trough.position.set(0, height * 0.15, length / 2);
  g.add(trough);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, height * 0.06, length * 0.98), mats.rubber);
  belt.position.set(0, height * 0.32, length / 2);
  g.add(belt);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width * 0.06, height * 0.34, length), mats.steel);
    rail.position.set(side * width * 0.47, height * 0.32, length / 2);
    g.add(rail);
  }
  return g;
}

/** A horizontal cutting/roller drum spanning local X, origin at its own axle centre. */
export function buildDrum(span, radius, mats, detail = 1, toothed = true) {
  const g = new THREE.Group();
  const seg = detail >= 1 ? 20 : 10;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, span, seg), mats.darkSteel);
  drum.rotation.z = Math.PI / 2;
  g.add(drum);
  if (toothed) {
    const toothCount = detail >= 1 ? 10 : 5;
    for (let i = 0; i < toothCount; i++) {
      const a = (i / toothCount) * Math.PI * 2;
      const t = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.14, radius * 0.5, 4), mats.steel);
      t.position.set((i % 2 === 0 ? -1 : 1) * span * 0.42, Math.sin(a) * radius, Math.cos(a) * radius);
      t.rotation.x = a;
      g.add(t);
    }
  }
  return g;
}

/** A short crawler track used as a fixed-height support leg (cold planer / slipform paver style). */
export function buildSupportTrack(len, w, h, mats, detail = 1) {
  return buildTrackUnit(len, h, w, mats, detail);
}

// ---------------------------------------------------------------- per-type builders
// Each returns { group, pivots: {...named THREE.Object3D for articulation...} }.

export function buildExcavator(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const houseYaw = p.houseYaw ?? 0;
  const boomAngle = p.boomAngle ?? 0.55;
  const stickAngle = p.stickAngle ?? -1.15;
  const bucketAngle = p.bucketAngle ?? -0.6;
  const detail = p.detail ?? 1;

  const group = new THREE.Group();
  const { group: under, topY } = buildTrackUndercarriage(L, W, H, mats, detail);
  group.add(under);

  const base = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, H * 0.1, L * 0.5), mats.steel);
  base.position.set(0, topY + H * 0.05, 0);
  group.add(base);

  const house = new THREE.Group();
  house.position.set(0, topY + H * 0.1, 0);
  house.rotation.y = houseYaw;
  group.add(house);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, H * 0.3, L * 0.46), mats.body);
  deck.position.set(0, H * 0.15, -L * 0.03);
  house.add(deck);
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, H * 0.26, L * 0.1), mats.accent);
  counterweight.position.set(0, H * 0.17, -L * 0.25);
  house.add(counterweight);

  const cab = buildCab(W * 0.34, H * 0.42, L * 0.2, mats);
  cab.position.set(-W * 0.26, H * 0.3, L * 0.08);
  house.add(cab);

  const boomLen = L * 0.52, stickLen = L * 0.38;
  const arm = buildArmChain([
    { length: boomLen, width: W * 0.16, height: H * 0.2, mat: mats.body },
    { length: stickLen, width: W * 0.11, height: H * 0.15, mat: mats.body },
  ], mats);
  arm.root.position.set(0, H * 0.26, L * 0.12);
  house.add(arm.root);
  arm.setAngles([-boomAngle, stickAngle]);

  const bucketW = W * 0.7, bucketD = L * 0.16, bucketH = H * 0.22;
  const bucket = buildBucket(bucketW, bucketD, bucketH, mats);
  bucket.rotation.x = bucketAngle;
  arm.tip.add(bucket);

  return { group, pivots: { house, boom: arm.pivots[0], stick: arm.pivots[1], bucket } };
}

export function buildBulldozer(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const bladeLift = p.bladeLift ?? 0.25; // 0 = ground, 1 = fully raised
  const bladeTilt = p.bladeTilt ?? 0;
  const detail = p.detail ?? 1;

  const group = new THREE.Group();
  const { group: under, topY } = buildTrackUndercarriage(L, W, H, mats, detail);
  group.add(under);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, H * 0.28, L * 0.62), mats.body);
  chassis.position.set(0, topY + H * 0.14, -L * 0.04);
  group.add(chassis);

  const cab = buildCab(W * 0.5, H * 0.46, L * 0.26, mats);
  cab.position.set(0, topY + H * 0.28, L * 0.02);
  group.add(cab);

  const engineHood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, H * 0.22, L * 0.22), mats.accent);
  engineHood.position.set(0, topY + H * 0.37, L * 0.26);
  group.add(engineHood);

  const armPivot = new THREE.Group();
  armPivot.position.set(0, topY + H * 0.08, L * 0.42);
  group.add(armPivot);
  for (const side of [-1, 1]) {
    const pushArm = new THREE.Mesh(new THREE.BoxGeometry(W * 0.08, H * 0.1, L * 0.28), mats.steel);
    pushArm.position.set(side * W * 0.42, 0, L * 0.12);
    armPivot.add(pushArm);
  }
  armPivot.rotation.x = -bladeLift * 0.35;

  const blade = buildBlade(W * 1.08, H * 0.62, mats);
  blade.rotation.z = bladeTilt;
  blade.position.z = L * 0.28;
  armPivot.add(blade);

  const ripper = new THREE.Group();
  ripper.position.set(0, topY + H * 0.06, -L * 0.34);
  group.add(ripper);
  const rshank = new THREE.Mesh(new THREE.BoxGeometry(W * 0.1, H * 0.5, H * 0.1), mats.darkSteel);
  rshank.position.set(0, H * 0.25, 0);
  rshank.rotation.x = 0.5;
  ripper.add(rshank);

  return { group, pivots: { blade: armPivot, bladeTiltMesh: blade } };
}

export function buildDumpTruck(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const bedTilt = p.bedTilt ?? 0; // radians, 0 = flat, up to ~0.9
  const detail = p.detail ?? 1;
  const wheelR = H * 0.19;

  const group = new THREE.Group();
  const axles = [-L * 0.33, L * 0.08, L * 0.2];
  const axleGroup = buildWheelAxles(axles, W * 0.92, wheelR, W * 0.16, mats, detail, true);
  group.add(axleGroup);
  const topY = wheelR * 2 * 0.52;

  const frame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.1, L * 0.86), mats.darkSteel);
  frame.position.set(0, topY, -L * 0.02);
  group.add(frame);

  const cab = buildTruckCab(W * 0.82, H * 0.46, L * 0.2, mats);
  cab.position.set(0, topY, -L * 0.36);
  group.add(cab);

  const bedPivot = new THREE.Group();
  bedPivot.position.set(0, topY + H * 0.12, -L * 0.02);
  group.add(bedPivot);
  const bed = buildDumpBed(L * 0.56, W * 0.94, H * 0.56, mats);
  bed.position.z = -L * 0.02;
  bedPivot.add(bed);
  bedPivot.rotation.x = bedTilt;

  return { group, pivots: { bed: bedPivot } };
}

export function buildWheelLoader(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const liftHeight = p.liftHeight ?? 0.2; // 0..1
  const bucketTilt = p.bucketTilt ?? -0.5;
  const steerYaw = p.steerYaw ?? 0;
  const detail = p.detail ?? 1;
  const wheelR = H * 0.22;

  const group = new THREE.Group();
  const front = new THREE.Group();
  group.add(front);
  const rear = new THREE.Group();
  group.add(rear);
  rear.rotation.y = steerYaw;

  const frontAxle = buildWheelAxles([0], W * 0.84, wheelR, W * 0.2, mats, detail);
  frontAxle.position.z = L * 0.22;
  front.add(frontAxle);
  const rearAxle = buildWheelAxles([0], W * 0.84, wheelR, W * 0.2, mats, detail);
  rearAxle.position.z = -L * 0.2;
  rear.add(rearAxle);

  const topY = wheelR * 1.86;
  const frontFrame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.16, L * 0.4), mats.steel);
  frontFrame.position.set(0, topY, L * 0.14);
  front.add(frontFrame);
  const rearFrame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, H * 0.22, L * 0.42), mats.body);
  rearFrame.position.set(0, topY + H * 0.03, -L * 0.18);
  rear.add(rearFrame);
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.3, L * 0.12), mats.accent);
  counterweight.position.set(0, topY + H * 0.18, -L * 0.42);
  rear.add(counterweight);
  const cab = buildCab(W * 0.46, H * 0.5, L * 0.22, mats);
  cab.position.set(0, topY + H * 0.1, -L * 0.04);
  rear.add(cab);

  // Z-bar lift arms: a parallelogram pair pivoting at the front frame, bucket hinged at the tip.
  const liftPivot = new THREE.Group();
  liftPivot.position.set(0, topY + H * 0.1, L * 0.3);
  front.add(liftPivot);
  const armLen = L * 0.56;
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(W * 0.1, H * 0.12, armLen), mats.body);
    arm.position.set(side * W * 0.3, H * 0.06, armLen / 2);
    liftPivot.add(arm);
  }
  liftPivot.rotation.x = -liftHeight * 0.7;

  const bucketPivot = new THREE.Group();
  bucketPivot.position.set(0, H * 0.1, armLen);
  liftPivot.add(bucketPivot);
  const bucket = buildBucket(W * 0.88, L * 0.18, H * 0.26, mats);
  bucketPivot.add(bucket);
  bucketPivot.rotation.x = bucketTilt;

  return { group, pivots: { steer: rear, lift: liftPivot, bucket: bucketPivot } };
}

export function buildBackhoeLoader(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const frontLift = p.frontLift ?? 0.15;
  const frontTilt = p.frontTilt ?? -0.4;
  const boomAngle = p.boomAngle ?? 0.9;
  const stickAngle = p.stickAngle ?? -1.0;
  const rearBucketAngle = p.rearBucketAngle ?? -0.5;
  const stabilizersDown = p.stabilizersDown ?? false;
  const detail = p.detail ?? 1;

  const group = new THREE.Group();
  const rearR = H * 0.26, frontR = H * 0.17;
  const rearAxle = buildWheelAxles([-L * 0.26], W * 0.8, rearR, W * 0.2, mats, detail);
  group.add(rearAxle);
  const frontAxle = buildWheelAxles([L * 0.3], W * 0.62, frontR, W * 0.15, mats, detail);
  group.add(frontAxle);
  const topY = rearR * 1.9;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.18, L * 0.72), mats.body);
  chassis.position.set(0, topY, 0);
  group.add(chassis);
  const cab = buildCab(W * 0.52, H * 0.5, L * 0.26, mats);
  cab.position.set(0, topY + H * 0.08, L * 0.02);
  group.add(cab);

  // front loader bucket (small Z-bar, same pattern as the wheel loader)
  const liftPivot = new THREE.Group();
  liftPivot.position.set(0, topY + H * 0.12, L * 0.3);
  group.add(liftPivot);
  const armLen = L * 0.3;
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(W * 0.08, H * 0.1, armLen), mats.body);
    arm.position.set(side * W * 0.26, H * 0.05, armLen / 2);
    liftPivot.add(arm);
  }
  liftPivot.rotation.x = -frontLift * 0.6;
  const frontBucket = buildBucket(W * 0.74, L * 0.14, H * 0.2, mats);
  frontBucket.position.z = armLen;
  frontBucket.rotation.x = frontTilt;
  liftPivot.add(frontBucket);

  // rear backhoe boom/stick/bucket, mounted on a swing turret at the back
  const swing = new THREE.Group();
  swing.position.set(0, topY + H * 0.14, -L * 0.38);
  group.add(swing);
  const boomLen = L * 0.34, stickLen = L * 0.26;
  const arm = buildArmChain([
    { length: boomLen, width: W * 0.12, height: H * 0.14, mat: mats.body, staticRotation: { axis: [0, 1, 0], angle: Math.PI } },
    { length: stickLen, width: W * 0.09, height: H * 0.1, mat: mats.body },
  ], mats);
  swing.add(arm.root);
  arm.setAngles([Math.PI - boomAngle, stickAngle]); // boom stows pointing backward/up at rest
  const rearBucket = buildBucket(W * 0.46, L * 0.11, H * 0.16, mats);
  rearBucket.rotation.x = rearBucketAngle;
  arm.tip.add(rearBucket);

  // stabilizer legs either side of the rear axle
  const stabY = stabilizersDown ? -H * 0.42 : -0.04;
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(W * 0.1, H * 0.46, W * 0.1), mats.darkSteel);
    leg.position.set(side * W * 0.42, topY + stabY / 2, -L * 0.3);
    leg.scale.y = stabilizersDown ? 1 : 0.15;
    group.add(leg);
  }

  return { group, pivots: { frontLift: liftPivot, frontBucket, swing, boom: arm.pivots[0], stick: arm.pivots[1], rearBucket } };
}

export function buildMobileCrane(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const boomElevation = p.boomElevation ?? 0.5;
  const boomExtend = p.boomExtend ?? 0.3; // 0..1
  const outriggerExtend = p.outriggerExtend ?? 0;
  const houseYaw = p.houseYaw ?? 0;
  const detail = p.detail ?? 1;
  const wheelR = H * 0.17;

  const group = new THREE.Group();
  const axles = [-L * 0.34, -L * 0.2, L * 0.05, L * 0.2];
  const axleGroup = buildWheelAxles(axles, W * 0.9, wheelR, W * 0.14, mats, detail);
  group.add(axleGroup);
  const topY = wheelR * 1.9;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(W * 0.74, H * 0.2, L * 0.9), mats.steel);
  chassis.position.set(0, topY, 0);
  group.add(chassis);

  const cab = buildTruckCab(W * 0.64, H * 0.4, L * 0.16, mats);
  cab.position.set(0, topY, -L * 0.42);
  group.add(cab);

  // telescoping boom + superstructure on a turntable roughly mid-chassis
  const house = new THREE.Group();
  house.position.set(0, topY + H * 0.12, L * 0.02);
  house.rotation.y = houseYaw;
  group.add(house);
  const turret = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, H * 0.2, L * 0.3), mats.body);
  turret.position.set(0, H * 0.1, 0);
  house.add(turret);
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.26, L * 0.1), mats.accent);
  counterweight.position.set(0, H * 0.2, -L * 0.2);
  house.add(counterweight);
  const craneCab = buildCab(W * 0.26, H * 0.32, L * 0.14, mats);
  craneCab.position.set(-W * 0.2, H * 0.1, L * 0.1);
  house.add(craneCab);

  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, H * 0.26, L * 0.1);
  house.add(boomPivot);
  const boomBaseLen = L * 0.5;
  const boomBase = new THREE.Mesh(new THREE.BoxGeometry(W * 0.2, H * 0.18, boomBaseLen), mats.hazard);
  boomBase.position.z = boomBaseLen / 2;
  boomPivot.add(boomBase);
  const boomTipGroup = new THREE.Group();
  boomTipGroup.position.z = boomBaseLen;
  boomPivot.add(boomTipGroup);
  const telescopeLen = L * 0.7 * boomExtend;
  const telescope = new THREE.Mesh(new THREE.BoxGeometry(W * 0.14, H * 0.13, Math.max(0.4, telescopeLen)), mats.hazard);
  telescope.position.z = Math.max(0.4, telescopeLen) / 2;
  boomTipGroup.add(telescope);
  boomPivot.rotation.x = -boomElevation;

  const hookGroup = new THREE.Group();
  hookGroup.position.z = Math.max(0.4, telescopeLen);
  boomTipGroup.add(hookGroup);
  const cableLen = Math.max(0.6, 2.4 - boomElevation * 1.8);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, cableLen, 6), mats.darkSteel);
  cable.position.y = -cableLen / 2;
  hookGroup.add(cable);
  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.24), mats.hook);
  hookBlock.position.y = -cableLen;
  hookGroup.add(hookBlock);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 6, 10, Math.PI * 1.3), mats.hook);
  hook.position.y = -cableLen - 0.2;
  hook.rotation.z = Math.PI;
  hookGroup.add(hook);

  const outGroup = new THREE.Group();
  group.add(outGroup);
  const outPairs = [L * 0.3, -L * 0.3];
  for (const z of outPairs) {
    for (const side of [-1, 1]) {
      const og = buildOutrigger(W * 0.7, mats, outriggerExtend);
      og.position.set(side * W * 0.37, topY - H * 0.02, z);
      og.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      outGroup.add(og);
    }
  }

  return { group, pivots: { house, boom: boomPivot, hook: hookGroup, outriggers: outGroup } };
}

export function buildColdPlaner(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const frameLift = p.frameLift ?? 0.4; // 0..1: milling-depth frame height over the tracks
  const conveyorSwing = p.conveyorSwing ?? 0.3; // yaw
  const conveyorElevation = p.conveyorElevation ?? 0.4; // pitch
  const detail = p.detail ?? 1;

  const group = new THREE.Group();
  const legLen = L * 0.22, legW = W * 0.24, legH = H * 0.22;
  const legTopY = legH * 0.62;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = buildSupportTrack(legLen, legW, legH, mats, detail);
      leg.position.set(sx * (W / 2 - legW / 2), 0, sz * (L / 2 - legLen * 0.7));
      group.add(leg);
    }
  }

  const frameLiftGroup = new THREE.Group();
  frameLiftGroup.position.y = legTopY + H * 0.08 + frameLift * H * 0.32;
  group.add(frameLiftGroup);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, H * 0.22, L * 0.74), mats.body);
  chassis.position.set(0, H * 0.11, 0);
  frameLiftGroup.add(chassis);

  const drumHousing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, H * 0.3, L * 0.22), mats.accent);
  drumHousing.position.set(0, -H * 0.06, -L * 0.04);
  frameLiftGroup.add(drumHousing);
  const drum = buildDrum(W * 0.82, H * 0.12, mats, detail, true);
  drum.position.set(0, -H * 0.2, -L * 0.04);
  frameLiftGroup.add(drum);

  const console_ = new THREE.Mesh(new THREE.BoxGeometry(W * 0.2, H * 0.34, L * 0.18), mats.body);
  console_.position.set(-W * 0.32, H * 0.34, L * 0.22);
  frameLiftGroup.add(console_);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.17, H * 0.14, L * 0.15), mats.glass);
  glass.position.set(-W * 0.32, H * 0.48, L * 0.22);
  frameLiftGroup.add(glass);

  const engineHood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.26, L * 0.28), mats.accent);
  engineHood.position.set(0.05 * W, H * 0.33, -L * 0.24);
  frameLiftGroup.add(engineHood);

  const conveyorBase = new THREE.Group();
  conveyorBase.position.set(0.1 * W, H * 0.28, L * 0.3);
  frameLiftGroup.add(conveyorBase);
  const conveyorSwingGroup = new THREE.Group();
  conveyorSwingGroup.rotation.y = conveyorSwing;
  conveyorBase.add(conveyorSwingGroup);
  const conveyorElevGroup = new THREE.Group();
  conveyorElevGroup.rotation.x = -conveyorElevation;
  conveyorSwingGroup.add(conveyorElevGroup);
  const conveyor = buildConveyor(L * 0.5, W * 0.18, H * 0.22, mats);
  conveyorElevGroup.add(conveyor);

  return { group, pivots: { frameLift: frameLiftGroup, conveyorSwing: conveyorSwingGroup, conveyorElevation: conveyorElevGroup } };
}

export function buildSlipformPaver(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const frameLift = p.frameLift ?? 0.5;
  const moldWidth = p.moldWidth ?? 0.3; // 0..1: side-form outward extend
  const screedHeight = p.screedHeight ?? 0.3; // 0..1: trailing pan float height
  const detail = p.detail ?? 1;
  const armSpan = W * 1.5;

  const group = new THREE.Group();
  const legLen = L * 0.2, legW = W * 0.16, legH = H * 0.2;
  const legTopY = legH * 0.62;
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry((armSpan - W) / 2, H * 0.08, legLen * 1.2), mats.steel);
    arm.position.set(sx * (W / 2 + (armSpan - W) / 4), legTopY + H * 0.04, 0);
    group.add(arm);
    for (const sz of [-1, 1]) {
      const leg = buildSupportTrack(legLen, legW, legH, mats, detail);
      leg.position.set(sx * (armSpan / 2 - legW / 2), 0, sz * (L / 2 - legLen * 0.7));
      group.add(leg);
    }
  }

  const frameLiftGroup = new THREE.Group();
  frameLiftGroup.position.y = legTopY + H * 0.1 + frameLift * H * 0.3;
  group.add(frameLiftGroup);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.18, L * 0.9), mats.body);
  spine.position.set(0, H * 0.1, 0);
  frameLiftGroup.add(spine);

  const hopper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, H * 0.28, L * 0.16), mats.accent);
  hopper.position.set(0, H * 0.2, L * 0.36);
  frameLiftGroup.add(hopper);

  for (const side of [-1, 1]) {
    const platform = new THREE.Mesh(new THREE.BoxGeometry(W * 0.36, H * 0.06, L * 0.3), mats.steel);
    platform.position.set(side * W * 0.42, H * 0.05, -L * 0.05);
    frameLiftGroup.add(platform);
  }

  const auger = buildDrum(W * 0.88, H * 0.06, mats, detail, false);
  auger.position.set(0, -H * 0.02, -L * 0.18);
  frameLiftGroup.add(auger);

  const moldPivots = {};
  for (const [name, side] of [['moldLeft', -1], ['moldRight', 1]]) {
    const moldPivot = new THREE.Group();
    moldPivot.position.set(side * (W / 2), 0, -L * 0.3);
    frameLiftGroup.add(moldPivot);
    moldPivot.position.x += side * moldWidth * W * 0.25;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(W * 0.06, H * 0.5, L * 0.5), mats.darkSteel);
    plate.position.set(0, -H * 0.1, 0);
    moldPivot.add(plate);
    moldPivots[name] = moldPivot;
  }

  const screedPivot = new THREE.Group();
  screedPivot.position.set(0, legTopY - H * 0.1 + screedHeight * H * 0.2, -L * 0.52);
  group.add(screedPivot);
  const pan = new THREE.Mesh(new THREE.BoxGeometry(W * 1.3, H * 0.08, L * 0.2), mats.steel);
  pan.position.set(0, 0, -L * 0.08);
  screedPivot.add(pan);

  return { group, pivots: { frameLift: frameLiftGroup, ...moldPivots, screed: screedPivot } };
}

export function buildChipSpreader(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const gateOpen = p.gateOpen ?? 0.3; // 0..1
  const spreaderExtend = p.spreaderExtend ?? 0.5; // 0..1
  const detail = p.detail ?? 1;
  const wheelR = H * 0.2;

  const group = new THREE.Group();
  const axles = [L * 0.26, -L * 0.18, -L * 0.34];
  const axleGroup = buildWheelAxles(axles, W * 0.86, wheelR, W * 0.16, mats, detail);
  group.add(axleGroup);
  const topY = wheelR * 1.9;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.14, L * 0.86), mats.steel);
  chassis.position.set(0, topY, 0);
  group.add(chassis);

  const cab = buildCab(W * 0.44, H * 0.44, L * 0.18, mats);
  cab.position.set(0, topY, L * 0.36);
  group.add(cab);

  const hopper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, H * 0.4, L * 0.32), mats.body);
  hopper.position.set(0, topY + H * 0.24, -L * 0.02);
  group.add(hopper);
  const hopperFront = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, H * 0.38, H * 0.06), mats.body);
  hopperFront.position.set(0, topY + H * 0.22, L * 0.12);
  hopperFront.rotation.x = 0.5;
  group.add(hopperFront);

  const spreaderExtendGroup = new THREE.Group();
  spreaderExtendGroup.position.set(0, topY - H * 0.05, -L * 0.44);
  group.add(spreaderExtendGroup);
  const barLen = Math.max(0.4, W * (0.7 + spreaderExtend * 0.7));
  const bar = new THREE.Mesh(new THREE.BoxGeometry(barLen, H * 0.14, H * 0.14), mats.darkSteel);
  spreaderExtendGroup.add(bar);

  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, -H * 0.06, 0);
  spreaderExtendGroup.add(gateGroup);
  const chuteCount = 5;
  for (let i = 0; i < chuteCount; i++) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(barLen / chuteCount * 0.8, H * 0.02, H * 0.16), mats.hazard);
    flap.position.set((i - (chuteCount - 1) / 2) * (barLen / chuteCount), 0, H * 0.08);
    flap.rotation.x = -gateOpen * 0.9;
    gateGroup.add(flap);
  }

  return { group, pivots: { spreaderExtend: spreaderExtendGroup, gate: gateGroup } };
}

export function buildRemixingTransferVehicle(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const pickupLift = p.pickupLift ?? 0.3; // 0..1
  const dischargeSwing = p.dischargeSwing ?? 0.2; // yaw
  const dischargeElevation = p.dischargeElevation ?? 0.35; // pitch
  const detail = p.detail ?? 1;

  const group = new THREE.Group();
  const { group: under, topY } = buildTrackUndercarriage(L, W, H, mats, detail);
  group.add(under);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, H * 0.16, L * 0.8), mats.steel);
  chassis.position.set(0, topY + H * 0.08, 0);
  group.add(chassis);

  const hopper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, H * 0.5, L * 0.5), mats.body);
  hopper.position.set(0, topY + H * 0.42, -L * 0.04);
  group.add(hopper);
  const internalAuger = buildDrum(L * 0.42, H * 0.07, mats, detail, false);
  internalAuger.rotation.y = Math.PI / 2;
  internalAuger.position.set(0, topY + H * 0.2, -L * 0.04);
  group.add(internalAuger);

  const cab = buildCab(W * 0.3, H * 0.4, L * 0.18, mats);
  cab.position.set(W * 0.3, topY + H * 0.2, L * 0.34);
  group.add(cab);

  const pickupPivot = new THREE.Group();
  pickupPivot.position.set(0, topY + H * 0.04, L * 0.4);
  group.add(pickupPivot);
  pickupPivot.rotation.x = -(pickupLift * 0.5 - 0.2);
  const pickupLen = L * 0.34;
  const pickupBox = new THREE.Mesh(new THREE.BoxGeometry(W * 0.72, H * 0.14, pickupLen), mats.darkSteel);
  pickupBox.position.z = pickupLen / 2;
  pickupPivot.add(pickupBox);
  const pickupHead = buildDrum(W * 0.7, H * 0.1, mats, detail, true);
  pickupHead.position.z = pickupLen;
  pickupPivot.add(pickupHead);

  const dischargeBase = new THREE.Group();
  dischargeBase.position.set(0, topY + H * 0.62, -L * 0.3);
  group.add(dischargeBase);
  const dischargeSwingGroup = new THREE.Group();
  dischargeSwingGroup.rotation.y = dischargeSwing;
  dischargeBase.add(dischargeSwingGroup);
  const dischargeElevGroup = new THREE.Group();
  dischargeElevGroup.rotation.x = -dischargeElevation;
  dischargeSwingGroup.add(dischargeElevGroup);
  const dischargeConveyor = buildConveyor(L * 0.46, W * 0.18, H * 0.18, mats);
  dischargeElevGroup.add(dischargeConveyor);

  return { group, pivots: { pickup: pickupPivot, dischargeSwing: dischargeSwingGroup, dischargeElevation: dischargeElevGroup } };
}

export function buildSoilCompactor(dims, mats, p = {}) {
  const [L, W, H] = dims;
  const articulation = p.articulation ?? 0; // radians, steer joint between front drum half and rear wheel half
  const detail = p.detail ?? 1;
  const drumR = H * 0.3;
  const wheelR = H * 0.22;

  const group = new THREE.Group();

  const hinge = new THREE.Group();
  hinge.position.set(0, drumR, 0);
  group.add(hinge);
  const hingePost = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.08, H * 0.08, H * 0.3, 10), mats.darkSteel);
  hinge.add(hingePost);

  const frontPivot = new THREE.Group();
  frontPivot.rotation.y = articulation;
  hinge.add(frontPivot);
  const drumArm = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.12, L * 0.3), mats.steel);
  drumArm.position.z = L * 0.15;
  frontPivot.add(drumArm);
  const drum = buildDrum(W * 0.94, drumR, mats, detail, false);
  drum.position.set(0, -drumR * 0.12, L * 0.3);
  frontPivot.add(drum);
  const frontWeight = new THREE.Mesh(new THREE.BoxGeometry(W * 0.4, H * 0.18, L * 0.12), mats.accent);
  frontWeight.position.set(0, H * 0.16, L * 0.4);
  frontPivot.add(frontWeight);

  const rearPivot = new THREE.Group();
  rearPivot.rotation.y = -articulation;
  hinge.add(rearPivot);
  const rearArm = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.12, L * 0.26), mats.steel);
  rearArm.position.z = -L * 0.13;
  rearPivot.add(rearArm);
  const rearAxle = buildWheelAxles([-L * 0.3], W * 0.8, wheelR, W * 0.2, mats, detail);
  rearAxle.position.y = -drumR + wheelR;
  rearPivot.add(rearAxle);
  const rearChassis = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, H * 0.22, L * 0.34), mats.body);
  rearChassis.position.set(0, H * 0.14, -L * 0.28);
  rearPivot.add(rearChassis);
  const cab = buildCab(W * 0.42, H * 0.4, L * 0.16, mats);
  cab.position.set(0, H * 0.25, -L * 0.2);
  rearPivot.add(cab);
  const engineHood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, H * 0.2, L * 0.16), mats.accent);
  engineHood.position.set(0, H * 0.24, -L * 0.42);
  rearPivot.add(engineHood);

  return { group, pivots: { articulation: frontPivot, articulationRear: rearPivot } };
}
