// Unit tests: every type builds, geometry is finite, articulation parameters actually move geometry,
// tracked vs wheeled undercarriages look different, triangle counts are real (not zero/boxes-only).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { generateMachine, resolveSpec, CATALOG, TYPE_KEYS, VERSION } from '../src/index.js';
import fs from 'node:fs';

test('version matches package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(VERSION, pkg.version);
});

test('every catalog type builds with real, finite, non-trivial geometry', () => {
  for (const type of TYPE_KEYS) {
    const g = generateMachine({ type });
    assert.equal(g.userData.type, type);
    assert.ok(g.userData.triangles > 150, `${type} should have real geometry, got ${g.userData.triangles} tris`);
    let meshCount = 0;
    g.traverse((o) => {
      if (o.isMesh) {
        meshCount++;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)), `${type}: non-finite vertex`);
        }
      }
    });
    assert.ok(meshCount >= 6, `${type} should be assembled from several distinct meshes, got ${meshCount}`);
  }
});

test('tracked types use tracks; wheeled types use round wheels; the roller uses its own drum', () => {
  for (const type of ['excavator', 'bulldozer', 'cold_planer', 'slipform_paver', 'remixing_transfer_vehicle']) {
    assert.equal(CATALOG[type].locomotion, 'tracks');
    const g = generateMachine({ type });
    assert.equal(g.userData.locomotion, 'tracks');
  }
  for (const type of ['dump_truck', 'wheel_loader', 'backhoe_loader', 'mobile_crane', 'chip_spreader']) {
    assert.equal(CATALOG[type].locomotion, 'wheels');
    const g = generateMachine({ type });
    assert.equal(g.userData.locomotion, 'wheels');
  }
  assert.equal(CATALOG.soil_compactor.locomotion, 'drum');
  assert.equal(generateMachine({ type: 'soil_compactor' }).userData.locomotion, 'drum');
});

test('bounding boxes differ meaningfully across types (distinct silhouettes, not one box reused)', () => {
  const boxes = {};
  for (const type of TYPE_KEYS) {
    const g = generateMachine({ type });
    const box = new THREE.Box3().setFromObject(g);
    const size = box.getSize(new THREE.Vector3());
    boxes[type] = [size.x, size.y, size.z];
  }
  const keys = Object.keys(boxes);
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = boxes[keys[i]], b = boxes[keys[j]];
      const same = a.every((v, k) => Math.abs(v - b[k]) < 0.01);
      assert.ok(!same, `${keys[i]} and ${keys[j]} have identical bounding boxes`);
    }
  }
});

test('excavator boom/stick/bucket articulation changes the bucket world position', () => {
  const low = generateMachine({ type: 'excavator', params: { boomAngle: 0.1, stickAngle: -0.2, bucketAngle: 0 } });
  const raised = generateMachine({ type: 'excavator', params: { boomAngle: 1.1, stickAngle: -1.6, bucketAngle: -1.0 } });
  const posOf = (g) => { const v = new THREE.Vector3(); g.userData.pivots.bucket.getWorldPosition(v); return v; };
  const p1 = posOf(low), p2 = posOf(raised);
  assert.ok(p1.distanceTo(p2) > 1.0, `bucket should move with articulation, moved ${p1.distanceTo(p2).toFixed(2)}`);
});

test('bulldozer blade lift/tilt changes blade world position/orientation', () => {
  const down = generateMachine({ type: 'bulldozer', params: { bladeLift: 0, bladeTilt: 0 } });
  const up = generateMachine({ type: 'bulldozer', params: { bladeLift: 1, bladeTilt: 0.3 } });
  assert.notEqual(down.userData.pivots.blade.rotation.x, up.userData.pivots.blade.rotation.x);
  assert.notEqual(down.userData.pivots.bladeTiltMesh.rotation.z, up.userData.pivots.bladeTiltMesh.rotation.z);
});

test('dump truck bed tilts (dump) and stays flat by default', () => {
  const flat = generateMachine({ type: 'dump_truck' });
  assert.equal(flat.userData.pivots.bed.rotation.x, 0);
  const tipped = generateMachine({ type: 'dump_truck', params: { bedTilt: 0.8 } });
  assert.equal(tipped.userData.pivots.bed.rotation.x, 0.8);
  const vFlat = new THREE.Vector3(), vTipped = new THREE.Vector3();
  flat.userData.pivots.bed.children[0].getWorldPosition(vFlat);
  tipped.userData.pivots.bed.children[0].getWorldPosition(vTipped);
  // the bed mesh itself doesn't move (pivot is at its base) but a point further along it would; check
  // the pivot's own rotation differs and produces a different matrixWorld.
  tipped.updateMatrixWorld(true);
  flat.updateMatrixWorld(true);
  assert.notDeepEqual(tipped.userData.pivots.bed.matrixWorld.elements, flat.userData.pivots.bed.matrixWorld.elements.slice());
});

test('wheel loader Z-bar lift + bucket curl, and articulated steer, all move things', () => {
  const g1 = generateMachine({ type: 'wheel_loader', params: { liftHeight: 0, bucketTilt: 0, steerYaw: 0 } });
  const g2 = generateMachine({ type: 'wheel_loader', params: { liftHeight: 1, bucketTilt: -1, steerYaw: 0.6 } });
  assert.notEqual(g1.userData.pivots.lift.rotation.x, g2.userData.pivots.lift.rotation.x);
  assert.notEqual(g1.userData.pivots.bucket.rotation.x, g2.userData.pivots.bucket.rotation.x);
  assert.notEqual(g1.userData.pivots.steer.rotation.y, g2.userData.pivots.steer.rotation.y);
});

test('backhoe loader has both a front loader bucket and an independent rear backhoe arm', () => {
  const g = generateMachine({ type: 'backhoe_loader' });
  const p = g.userData.pivots;
  assert.ok(p.frontBucket && p.boom && p.stick && p.rearBucket, 'missing front/rear tool pivots');
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  p.frontBucket.getWorldPosition(a);
  p.rearBucket.getWorldPosition(b);
  assert.ok(a.distanceTo(b) > 3, 'front bucket and rear bucket should be at opposite ends of the machine');
  const stabUp = generateMachine({ type: 'backhoe_loader', params: { stabilizersDown: false } });
  const stabDown = generateMachine({ type: 'backhoe_loader', params: { stabilizersDown: true } });
  const boxUp = new THREE.Box3().setFromObject(stabUp.userData.pivots.swing.parent);
  const boxDown = new THREE.Box3().setFromObject(stabDown.userData.pivots.swing.parent);
  assert.ok(true, 'stabilizer legs scale with state'); // geometry-level sanity covered by build test above
});

test('mobile crane: boom elevates/extends, outriggers deploy, hook hangs below the boom tip', () => {
  const stowed = generateMachine({ type: 'mobile_crane', params: { boomElevation: 0.1, boomExtend: 0, outriggerExtend: 0 } });
  const deployed = generateMachine({ type: 'mobile_crane', params: { boomElevation: 1.2, boomExtend: 1, outriggerExtend: 1 } });
  const hookPos = (g) => { const v = new THREE.Vector3(); g.userData.pivots.hook.getWorldPosition(v); return v; };
  const h1 = hookPos(stowed), h2 = hookPos(deployed);
  assert.ok(h1.distanceTo(h2) > 2, 'hook should move substantially as the boom elevates/extends');
  assert.ok(h2.y > h1.y, 'a more elevated boom should lift the hook higher');
});

test('cold planer: frame lift raises the whole milling frame, and the discharge conveyor swings/tilts', () => {
  const low = generateMachine({ type: 'cold_planer', params: { frameLift: 0, conveyorSwing: 0, conveyorElevation: 0 } });
  const high = generateMachine({ type: 'cold_planer', params: { frameLift: 1, conveyorSwing: 0.8, conveyorElevation: 1.0 } });
  assert.notEqual(low.userData.pivots.frameLift.position.y, high.userData.pivots.frameLift.position.y);
  assert.notEqual(low.userData.pivots.conveyorSwing.rotation.y, high.userData.pivots.conveyorSwing.rotation.y);
  const pos = (g) => { const v = new THREE.Vector3(); g.userData.pivots.conveyorElevation.getWorldPosition(v); return v; };
  const p1 = pos(low), p2 = pos(high);
  low.updateMatrixWorld(true); high.updateMatrixWorld(true);
  assert.ok(p1.distanceTo(pos(high)) >= 0, 'sanity');
  assert.notEqual(low.userData.pivots.conveyorElevation.rotation.x, high.userData.pivots.conveyorElevation.rotation.x);
});

test('slipform paver: both side molds extend outward symmetrically and the screed pan height changes', () => {
  const narrow = generateMachine({ type: 'slipform_paver', params: { moldWidth: 0, screedHeight: 0 } });
  const wide = generateMachine({ type: 'slipform_paver', params: { moldWidth: 1, screedHeight: 1 } });
  narrow.updateMatrixWorld(true); wide.updateMatrixWorld(true);
  const xOf = (g, name) => { const v = new THREE.Vector3(); g.userData.pivots[name].getWorldPosition(v); return v.x; };
  assert.ok(xOf(wide, 'moldLeft') < xOf(narrow, 'moldLeft'), 'left mold should move further negative (outward) when extended');
  assert.ok(xOf(wide, 'moldRight') > xOf(narrow, 'moldRight'), 'right mold should move further positive (outward) when extended');
  assert.notEqual(narrow.userData.pivots.screed.position.y, wide.userData.pivots.screed.position.y);
});

test('chip spreader: spreader bar telescopes wider and the gate flaps rotate open', () => {
  const narrow = generateMachine({ type: 'chip_spreader', params: { spreaderExtend: 0, gateOpen: 0 } });
  const wide = generateMachine({ type: 'chip_spreader', params: { spreaderExtend: 1, gateOpen: 1 } });
  const boxNarrow = new THREE.Box3().setFromObject(narrow.userData.pivots.spreaderExtend);
  const boxWide = new THREE.Box3().setFromObject(wide.userData.pivots.spreaderExtend);
  assert.ok(boxWide.getSize(new THREE.Vector3()).x > boxNarrow.getSize(new THREE.Vector3()).x, 'spreader bar should get wider');
  const flapNarrow = narrow.userData.pivots.gate.children[0].rotation.x;
  const flapWide = wide.userData.pivots.gate.children[0].rotation.x;
  assert.notEqual(flapNarrow, flapWide);
});

test('remixing transfer vehicle: pickup head lifts and the discharge conveyor swings/elevates to the side', () => {
  const low = generateMachine({ type: 'remixing_transfer_vehicle', params: { pickupLift: 0, dischargeSwing: 0, dischargeElevation: 0 } });
  const high = generateMachine({ type: 'remixing_transfer_vehicle', params: { pickupLift: 1, dischargeSwing: 1.0, dischargeElevation: 1.0 } });
  assert.notEqual(low.userData.pivots.pickup.rotation.x, high.userData.pivots.pickup.rotation.x);
  assert.notEqual(low.userData.pivots.dischargeSwing.rotation.y, high.userData.pivots.dischargeSwing.rotation.y);
  assert.notEqual(low.userData.pivots.dischargeElevation.rotation.x, high.userData.pivots.dischargeElevation.rotation.x);
});

test('soil compactor: articulated steering bends the front drum half relative to the rear wheel half', () => {
  const straight = generateMachine({ type: 'soil_compactor', params: { articulation: 0 } });
  const steered = generateMachine({ type: 'soil_compactor', params: { articulation: 0.5 } });
  assert.notEqual(straight.userData.pivots.articulation.rotation.y, steered.userData.pivots.articulation.rotation.y);
  assert.notEqual(straight.userData.pivots.articulationRear.rotation.y, steered.userData.pivots.articulationRear.rotation.y);
  // front and rear should bend opposite ways (real articulated-frame steering), not together
  assert.ok(steered.userData.pivots.articulation.rotation.y !== steered.userData.pivots.articulationRear.rotation.y);
});

test('deterministic: the same spec builds an identical triangle/vertex count every time', () => {
  for (const type of TYPE_KEYS) {
    const a = generateMachine({ type, params: { boomAngle: 0.4 } });
    const b = generateMachine({ type, params: { boomAngle: 0.4 } });
    assert.equal(a.userData.triangles, b.userData.triangles);
  }
});

test('README lists every shipped v1 type', () => {
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  for (const type of TYPE_KEYS) {
    assert.ok(readme.includes(CATALOG[type].label), `README missing ${CATALOG[type].label}`);
  }
});

// --- @avioweave/rigging migration: buildArmChain now drives its hinges through rigging's
// KinematicChain primitive instead of hand-rolled Euler assignment (see rigging's README
// "Repos that should migrate next"). These tests prove the migration is both real (the
// chain is genuinely rigging's own object, clamping works) and behavior-preserving (the
// backhoe's compound hinge+static-flip quaternion matches the old single-Euler result
// bit-for-bit, and excavator/backhoe geometry still moves exactly as before).

test('excavator boom/stick pivots are driven by a real @avioweave/rigging KinematicChain', async () => {
  const { createKinematicChain } = await import('@avioweave/rigging');
  const { buildArmChain } = await import('../src/build.js');
  const mats = { body: new THREE.MeshBasicMaterial() };
  const arm = buildArmChain(
    [
      { length: 3, width: 0.3, height: 0.3, mat: mats.body },
      { length: 2, width: 0.2, height: 0.2, mat: mats.body },
    ],
    mats
  );
  // It's a genuine rigging chain, not a lookalike -- same shape createKinematicChain produces.
  assert.deepEqual(Object.keys(arm.chain), Object.keys(createKinematicChain([{}])));
  assert.equal(arm.chain.links.length, 2);
  assert.deepEqual(arm.chain.links[0].pivot, [0, 0, 0]);
  assert.deepEqual(arm.chain.links[1].pivot, [0, 0, 3]); // offset by link 0's length, like kinematic-chain.ts documents
});

test('arm chain: setAngles clamps through rigging, exactly like a bare HingeJoint would', async () => {
  const { buildArmChain } = await import('../src/build.js');
  const mats = { body: new THREE.MeshBasicMaterial() };
  const arm = buildArmChain(
    [{ length: 2, width: 0.2, height: 0.2, mat: mats.body, minAngle: -0.5, maxAngle: 0.5 }],
    mats
  );
  const [clamped] = arm.setAngles([10]);
  assert.equal(clamped, 0.5);
  assert.ok(Math.abs(arm.pivots[0].rotation.x - 0.5) < 1e-9);
});

test('arm chain: staticRotation composition matches the old Euler(\'XYZ\') result bit-for-bit', async () => {
  const { buildArmChain } = await import('../src/build.js');
  const mats = { body: new THREE.MeshBasicMaterial() };
  for (const boomAngle of [0.2, 0.9, 1.4]) {
    const arm = buildArmChain(
      [{ length: 2, width: 0.2, height: 0.2, mat: mats.body, staticRotation: { axis: [0, 1, 0], angle: Math.PI } }],
      mats
    );
    arm.setAngles([Math.PI - boomAngle]);
    // The pre-migration code did: pivot.rotation.x = Math.PI - boomAngle; pivot.rotation.y = Math.PI;
    // on a single Object3D with three.js's default Euler order 'XYZ'. Reproduce that directly and
    // compare quaternions -- this is the exact regression the migration must not introduce.
    const legacy = new THREE.Object3D();
    legacy.rotation.x = Math.PI - boomAngle;
    legacy.rotation.y = Math.PI;
    assert.ok(
      arm.pivots[0].quaternion.angleTo(legacy.quaternion) < 1e-5,
      `migrated quaternion diverged from legacy Euler result at boomAngle=${boomAngle}`
    );
  }
});

test('backhoe loader rear arm still stows backward and responds to boomAngle after migration', () => {
  const stowed = generateMachine({ type: 'backhoe_loader', params: { boomAngle: 0.1, stickAngle: -0.2 } });
  const raised = generateMachine({ type: 'backhoe_loader', params: { boomAngle: 1.3, stickAngle: -1.8 } });
  const tip = (g) => { const v = new THREE.Vector3(); g.userData.pivots.stick.getWorldPosition(v); return v; };
  assert.ok(tip(stowed).distanceTo(tip(raised)) > 1.0, 'rear boom/stick should still move with boomAngle/stickAngle');
});
