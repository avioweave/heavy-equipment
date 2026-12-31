// Procedural geometry builders for AvioWeave Heavy Equipment.
//
// Convention: forward = +Z, up = +Y, width = X. Every sub-assembly's local origin sits at its mount
// point (ground for undercarriages, the hinge for an arm segment) so callers just position/rotate the
// returned THREE.Group. Pivot groups used for articulation (boom lift, blade tilt, bed tip, outrigger
// swing, boom rotate/telescope) are returned by name so the demo and tests can drive them directly.
import * as THREE from 'three';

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
 * Returns { root, tip, pivots } — pivots[i].rotation.x is that segment's hinge angle.
 */
export function buildArmChain(segments, mats) {
  const pivots = [];
  const root = new THREE.Group();
  let parent = root;
  for (const seg of segments) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(seg.width, seg.height, seg.length), seg.mat || mats.body);
    mesh.position.z = seg.length / 2;
    parent.add(mesh);
    pivots.push(parent);
    const next = new THREE.Group();
    next.position.z = seg.length;
    parent.add(next);
    parent = next;
  }
  return { root, tip: parent, pivots };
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
  arm.pivots[0].rotation.x = -boomAngle;
  arm.pivots[1].rotation.x = stickAngle;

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
    { length: boomLen, width: W * 0.12, height: H * 0.14, mat: mats.body },
    { length: stickLen, width: W * 0.09, height: H * 0.1, mat: mats.body },
  ], mats);
  swing.add(arm.root);
  arm.pivots[0].rotation.x = Math.PI - boomAngle; // boom stows pointing backward/up at rest
  arm.pivots[0].rotation.y = Math.PI;
  arm.pivots[1].rotation.x = stickAngle;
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
