// AvioWeave Heavy Equipment demo. window.demo exposes a small API for the headless tests/screenshots.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { VERSION, CATALOG, TYPE_KEYS, generateMachine, disposeMachine, makeRng } from './src/index.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
} catch (e) { $('scene').hidden = true; document.querySelector('.nogl').hidden = false; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 4000);
camera.position.set(14, 9, 16);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 1.5, 0);
controls.enableDamping = false;
controls.maxPolarAngle = Math.PI * 0.495;

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
sun.position.set(30, 40, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.12;
const camS = sun.shadow.camera; camS.left = -30; camS.right = 30; camS.top = 30; camS.bottom = -30; camS.near = 1; camS.far = 200;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xbcd6ff, 0x5a5040, 0.9));
const groundMat = new THREE.MeshStandardMaterial({ color: 0x615948, roughness: 0.95 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), groundMat);
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true;
scene.add(ground);
scene.background = new THREE.Color(0x87a4c2);
scene.fog = new THREE.Fog(0x87a4c2, 80, 700);

const content = new THREE.Group();
scene.add(content);
const labels = [];

for (const k of TYPE_KEYS) { const o = document.createElement('option'); o.value = k; o.textContent = CATALOG[k].label; $('type').append(o); }
$('type').value = 'excavator';

const PARAM_GROUPS = {
  excavator: 'grp-excavator', bulldozer: 'grp-bulldozer', dump_truck: 'grp-dump_truck',
  wheel_loader: 'grp-wheel_loader', backhoe_loader: 'grp-backhoe_loader', mobile_crane: 'grp-mobile_crane',
  cold_planer: 'grp-cold_planer', slipform_paver: 'grp-slipform_paver', chip_spreader: 'grp-chip_spreader',
  remixing_transfer_vehicle: 'grp-remixing_transfer_vehicle', soil_compactor: 'grp-soil_compactor',
};
function showParamGroup(type) {
  for (const id of Object.values(PARAM_GROUPS)) $(id).style.display = 'none';
  $(PARAM_GROUPS[type]).style.display = '';
}

const state = { view: 'single', type: 'excavator', seed: 7 };

function paramsFromUI(type) {
  switch (type) {
    case 'excavator': return { houseYaw: Number($('exHouseYaw').value), boomAngle: Number($('exBoom').value), stickAngle: Number($('exStick').value), bucketAngle: Number($('exBucket').value) };
    case 'bulldozer': return { bladeLift: Number($('bzLift').value), bladeTilt: Number($('bzTilt').value) };
    case 'dump_truck': return { bedTilt: Number($('dtTilt').value) };
    case 'wheel_loader': return { liftHeight: Number($('wlLift').value), bucketTilt: Number($('wlCurl').value), steerYaw: Number($('wlSteer').value) };
    case 'backhoe_loader': return { frontLift: Number($('bhFrontLift').value), boomAngle: Number($('bhBoom').value), stickAngle: Number($('bhStick').value), stabilizersDown: $('bhStab').checked };
    case 'mobile_crane': return { boomElevation: Number($('crElev').value), boomExtend: Number($('crExtend').value), houseYaw: Number($('crYaw').value), outriggerExtend: $('crOut').checked ? 1 : 0 };
    case 'cold_planer': return { frameLift: Number($('cpLift').value), conveyorSwing: Number($('cpSwing').value), conveyorElevation: Number($('cpElev').value) };
    case 'slipform_paver': return { frameLift: Number($('spLift').value), moldWidth: Number($('spMold').value), screedHeight: Number($('spScreed').value) };
    case 'chip_spreader': return { spreaderExtend: Number($('csExtend').value), gateOpen: Number($('csGate').value) };
    case 'remixing_transfer_vehicle': return { pickupLift: Number($('rtLift').value), dischargeSwing: Number($('rtSwing').value), dischargeElevation: Number($('rtElev').value) };
    case 'soil_compactor': return { articulation: Number($('scArt').value) };
    default: return {};
  }
}
function labelsUI() {
  for (const [id, suffix] of [['exHouseYaw', ' rad'], ['exBoom', ' rad'], ['exStick', ' rad'], ['exBucket', ' rad'], ['bzLift', ''], ['bzTilt', ' rad'], ['dtTilt', ' rad'], ['wlLift', ''], ['wlCurl', ' rad'], ['wlSteer', ' rad'], ['bhFrontLift', ''], ['bhBoom', ' rad'], ['bhStick', ' rad'], ['crElev', ' rad'], ['crExtend', ''], ['crYaw', ' rad'], ['cpLift', ''], ['cpSwing', ' rad'], ['cpElev', ' rad'], ['spLift', ''], ['spMold', ''], ['spScreed', ''], ['csExtend', ''], ['csGate', ''], ['rtLift', ''], ['rtSwing', ' rad'], ['rtElev', ' rad'], ['scArt', ' rad']]) {
    const out = $(id + 'Out'); if (out) out.textContent = Number($(id).value).toFixed(2) + suffix;
  }
}

let activeGroups = [];
function clear() {
  for (const g of activeGroups) disposeMachine(g);
  activeGroups = [];
  content.clear();
  labels.length = 0;
  $('labels').innerHTML = '';
}
function addLabel(text, pos) {
  const el = document.createElement('span'); el.textContent = text; $('labels').append(el);
  labels.push({ el, pos: pos.clone() });
}
function shadowsOn(obj) { obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); }

let lastSpec = null;
let stats = {};
function build() {
  clear();
  if (state.view === 'single') {
    const type = state.type;
    const cat = CATALOG[type];
    const g = generateMachine({ type, body: state.seed % 2 === 0 ? cat.body : 0x2a7fd6 >>> 0, params: paramsFromUI(type) });
    shadowsOn(g);
    content.add(g);
    activeGroups.push(g);
    lastSpec = g.userData.spec;
    stats.machine = `${g.userData.label} · ${g.userData.locomotion} · ${g.userData.triangles} tris`;
    frame(g);
  } else {
    const keys = TYPE_KEYS;
    const gap = 10;
    keys.forEach((type, i) => {
      const g = generateMachine({ type, params: {} });
      shadowsOn(g);
      const x = (i - (keys.length - 1) / 2) * gap;
      g.position.x = x;
      content.add(g);
      activeGroups.push(g);
      addLabel(CATALOG[type].label, new THREE.Vector3(x, CATALOG[type].size[2] + 0.6, 0));
    });
    lastSpec = null;
    stats.machine = `${keys.length} machine types`;
    frameBox(new THREE.Box3(new THREE.Vector3(-keys.length * gap / 2, 0, -6), new THREE.Vector3(keys.length * gap / 2, 6, 6)), 0.78);
  }
  $('specOut').textContent = lastSpec ? JSON.stringify({ type: lastSpec.type, locomotion: lastSpec.locomotion, size: lastSpec.size, params: lastSpec.params }, null, 1) : '';
}

function frame(obj, k = 1) { frameBox(new THREE.Box3().setFromObject(obj), k); }
function frameBox(box, k = 1) {
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.y * 1.4, s.z) * 0.5 + 1.5;
  const d = r / Math.tan(camera.fov * Math.PI / 360) * 1.1 * k;
  const dir = new THREE.Vector3(0.8, 0.55, 0.95).normalize();
  controls.target.copy(c).setY(Math.max(1, c.y * 0.7));
  camera.position.copy(controls.target).addScaledVector(dir, d);
  camera.near = Math.max(0.1, d / 300); camera.far = Math.max(800, d * 10); camera.updateProjectionMatrix();
  sun.target.position.copy(controls.target);
  controls.update();
}

const v3 = new THREE.Vector3();
function updateLabels() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  for (const l of labels) {
    v3.copy(l.pos).project(camera);
    const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
    l.el.style.display = vis ? '' : 'none';
    l.el.style.left = ((v3.x + 1) / 2 * w) + 'px'; l.el.style.top = ((1 - v3.y) / 2 * h) + 'px';
  }
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
}
function render() {
  resize();
  renderer.info.reset();
  renderer.render(scene, camera);
  updateLabels();
  const i = renderer.info;
  $('stats').textContent = `${stats.machine || ''}\ndraw calls ${i.render.calls} · triangles ${i.render.triangles.toLocaleString()}`;
}
let running = true;
function loop() { if (running) render(); requestAnimationFrame(loop); }

for (const id of ['viewSel', 'type', 'seed']) $(id).addEventListener('input', () => { readTop(); showParamGroup(state.type); labelsUI(); build(); });
for (const id of ['exHouseYaw', 'exBoom', 'exStick', 'exBucket', 'bzLift', 'bzTilt', 'dtTilt', 'wlLift', 'wlCurl', 'wlSteer', 'bhFrontLift', 'bhBoom', 'bhStick', 'bhStab', 'crElev', 'crExtend', 'crYaw', 'crOut', 'cpLift', 'cpSwing', 'cpElev', 'spLift', 'spMold', 'spScreed', 'csExtend', 'csGate', 'rtLift', 'rtSwing', 'rtElev', 'scArt']) {
  $(id).addEventListener('input', () => { labelsUI(); build(); });
}
$('randomize').addEventListener('click', () => { state.seed = Math.floor(Math.random() * 1e6); $('seed').value = state.seed; build(); });
window.addEventListener('resize', resize);
function readTop() { state.view = $('viewSel').value; state.type = $('type').value; state.seed = Number($('seed').value) || 0; }

// ---------------------------------------------------------------- test API
window.demo = {
  VERSION, THREE, scene, camera, controls, renderer, types: TYPE_KEYS,
  set(patch = {}) {
    if (patch.view !== undefined) { state.view = patch.view; $('viewSel').value = patch.view; }
    if (patch.type !== undefined) { state.type = patch.type; $('type').value = patch.type; showParamGroup(patch.type); }
    if (patch.params) {
      const p = patch.params;
      const setv = (id, v) => { if (v !== undefined && $(id)) $(id).value = v; };
      setv('exHouseYaw', p.houseYaw); setv('exBoom', p.boomAngle); setv('exStick', p.stickAngle); setv('exBucket', p.bucketAngle);
      setv('bzLift', p.bladeLift); setv('bzTilt', p.bladeTilt);
      setv('dtTilt', p.bedTilt);
      setv('wlLift', p.liftHeight); setv('wlCurl', p.bucketTilt); setv('wlSteer', p.steerYaw);
      setv('bhFrontLift', p.frontLift); setv('bhBoom', p.boomAngle); setv('bhStick', p.stickAngle);
      if (p.stabilizersDown !== undefined) $('bhStab').checked = p.stabilizersDown;
      setv('crElev', p.boomElevation); setv('crExtend', p.boomExtend); setv('crYaw', p.houseYaw);
      if (p.outriggerExtend !== undefined) $('crOut').checked = !!p.outriggerExtend;
      setv('cpLift', p.frameLift); setv('cpSwing', p.conveyorSwing); setv('cpElev', p.conveyorElevation);
      setv('spLift', p.frameLift); setv('spMold', p.moldWidth); setv('spScreed', p.screedHeight);
      setv('csExtend', p.spreaderExtend); setv('csGate', p.gateOpen);
      setv('rtLift', p.pickupLift); setv('rtSwing', p.dischargeSwing); setv('rtElev', p.dischargeElevation);
      setv('scArt', p.articulation);
    }
    labelsUI();
    build();
    render();
    return this.info();
  },
  pause() { running = false; }, resume() { running = true; },
  render,
  look(pos, target) { camera.position.set(...pos); controls.target.set(...target); controls.update(); render(); },
  info() { return { state: { ...state }, stats: { ...stats }, spec: lastSpec, info: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } }; },
  gpu() { const gl = renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); },
};

showParamGroup(state.type);
labelsUI();
build();
requestAnimationFrame(loop);
