import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { sunPosition, zonedToUtc, sunTimes } from './sun.js';
import sampleObj from './sample-house.obj';

const DEFAULTS = { lat: 51.9914097, lon: 5.126387, timeZone: 'Europe/Amsterdam' };
const COLORS = { ground: 0x6fae4f, building: 0x9a9a9a, sky: 0xbfd9ee, night: 0x1c2333 };

// ---------- Scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById('view').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.sky);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.enableDamping = true;

const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const sunBall = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
scene.add(sunBall);

const groundMat = new THREE.MeshLambertMaterial({ color: COLORS.ground });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const compass = new THREE.Group();
scene.add(compass);

const buildingMat = new THREE.MeshLambertMaterial({ color: COLORS.building, side: THREE.DoubleSide });
let model = null;
let bounds = { center: new THREE.Vector3(), radius: 20 };

function setModel(text, name) {
  let obj;
  try {
    obj = new OBJLoader().parse(text);
  } catch (e) {
    alertBox(`Could not read ${name}: ${e.message}`);
    return;
  }
  let meshes = 0;
  obj.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      o.material = buildingMat;
      o.castShadow = o.receiveShadow = true;
    }
  });
  if (!meshes) { alertBox(`${name} contains no faces.`); return; }
  if (model) scene.remove(model);
  model = new THREE.Group();
  model.add(obj);
  scene.add(model);
  state.modelName = name;
  applyRotation();
  frameModel();
  document.getElementById('modelName').textContent = name;
}

function applyRotation() {
  if (!model) return;
  model.rotation.y = -state.rotation * Math.PI / 180;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  bounds = { center: sphere.center.clone().setY(0), radius: Math.max(sphere.radius, 5) };
  const size = Math.max(bounds.radius * 8, 100);
  ground.scale.set(size, size, 1);
  ground.position.set(bounds.center.x, 0, bounds.center.z);
  buildCompass();
  updateSun();
}

function frameModel() {
  const r = bounds.radius;
  camera.position.set(bounds.center.x + r * 1.6, r * 1.8, bounds.center.z + r * 2.2);
  controls.target.copy(bounds.center);
  camera.far = r * 40;
  camera.updateProjectionMatrix();
  controls.update();
}

function buildCompass() {
  compass.clear();
  const r = bounds.radius * 1.25;
  const c = bounds.center;
  const arrow = new THREE.Shape();
  const w = r * 0.06;
  arrow.moveTo(-w, 0); arrow.lineTo(0, r * 0.25); arrow.lineTo(w, 0); arrow.lineTo(0, r * 0.06); arrow.closePath();
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(arrow), new THREE.MeshBasicMaterial({ color: 0xc0392b }));
  mesh.rotation.x = -Math.PI / 2; // shape +y becomes world -z (north)
  mesh.position.set(c.x, 0.03, c.z - r);
  compass.add(mesh);
  const label = makeLabel('N');
  label.position.set(c.x, r * 0.12, c.z - r - r * 0.33);
  label.scale.setScalar(r * 0.18);
  compass.add(label);
}

function makeLabel(text) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#c0392b';
  ctx.font = 'bold 96px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(cv);
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
}

// ---------- State & UI ----------
const now = new Date();
const state = {
  lat: DEFAULTS.lat, lon: DEFAULTS.lon, timeZone: DEFAULTS.timeZone,
  date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
  minutes: 12 * 60,
  rotation: 0,
  playing: false,
  speed: 60, // simulated minutes per real second
  modelName: '',
};
const $ = (id) => document.getElementById(id);

function pad(n) { return String(n).padStart(2, '0'); }
function fmtMin(m) {
  if (m === null || m === undefined) return '–';
  const t = Math.round(m);
  return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`;
}
function ymd() { return state.date.split('-').map(Number); }

function updateSun() {
  const [y, mo, d] = ymd();
  const h = Math.floor(state.minutes / 60), mi = state.minutes % 60;
  const utc = zonedToUtc(y, mo, d, h, mi, state.timeZone);
  const { altitude, azimuth } = sunPosition(utc, state.lat, state.lon);
  const alt = altitude * Math.PI / 180, az = azimuth * Math.PI / 180;
  const dir = new THREE.Vector3(Math.cos(alt) * Math.sin(az), Math.sin(alt), -Math.cos(alt) * Math.cos(az));
  const r = bounds.radius;
  const up = altitude > 0;

  sun.position.copy(bounds.center).addScaledVector(dir, r * 3);
  sun.target.position.copy(bounds.center);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -r * 2.5;
  cam.right = cam.top = r * 2.5;
  cam.near = 0.5; cam.far = r * 6;
  cam.updateProjectionMatrix();

  // Fade light as the sun gets low so dawn/dusk look softer.
  const k = THREE.MathUtils.clamp(altitude / 10, 0, 1);
  sun.intensity = up ? 0.6 + 1.6 * k : 0;
  hemi.intensity = up ? 0.55 + 0.35 * k : 0.25;
  scene.background.set(COLORS.night).lerp(new THREE.Color(COLORS.sky), THREE.MathUtils.clamp((altitude + 6) / 12, 0, 1));
  sunBall.visible = up;
  sunBall.position.copy(bounds.center).addScaledVector(dir, r * 2.2);
  sunBall.scale.setScalar(r * 0.06);

  $('sunAlt').textContent = `${altitude.toFixed(1)}°`;
  $('sunAz').textContent = `${azimuth.toFixed(1)}° (${compassWord(azimuth)})`;
  $('night').hidden = up;
  const t = sunTimes(y, mo, d, state.lat, state.lon, state.timeZone);
  state.rise = t.rise; state.set = t.set;
  $('sunrise').textContent = fmtMin(t.rise);
  $('sunset').textContent = fmtMin(t.set);
  $('timeLabel').textContent = fmtMin(state.minutes);
  $('time').value = fmtMin(state.minutes);
  $('slider').value = state.minutes;
}

function compassWord(a) {
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(a / 45) % 8];
}

function parseCoords(text) {
  const nums = (text.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  if (nums.length < 2 || Math.abs(nums[0]) > 90 || Math.abs(nums[1]) > 180) return null;
  return { lat: nums[0], lon: nums[1] };
}

function alertBox(msg) {
  const el = $('message');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(alertBox.t);
  alertBox.t = setTimeout(() => (el.hidden = true), 6000);
}

function initUI() {
  $('coords').value = `${state.lat}, ${state.lon}`;
  $('date').value = state.date;
  $('tz').value = state.timeZone;
  $('rotation').value = state.rotation;

  $('coords').addEventListener('change', () => {
    const c = parseCoords($('coords').value);
    if (!c) { alertBox('Enter coordinates as "latitude, longitude", e.g. 51.99, 5.13'); return; }
    Object.assign(state, c);
    $('coords').value = `${c.lat}, ${c.lon}`;
    updateSun();
  });
  $('date').addEventListener('change', () => { if ($('date').value) { state.date = $('date').value; updateSun(); } });
  $('time').addEventListener('change', () => {
    const [h, m] = $('time').value.split(':').map(Number);
    if (!isNaN(h)) { state.minutes = h * 60 + (m || 0); updateSun(); }
  });
  $('tz').addEventListener('change', () => {
    try { new Intl.DateTimeFormat('en', { timeZone: $('tz').value }); state.timeZone = $('tz').value; updateSun(); }
    catch { alertBox('Unknown time zone. Use a name like Europe/Amsterdam.'); $('tz').value = state.timeZone; }
  });
  $('slider').addEventListener('input', () => { state.minutes = +$('slider').value; updateSun(); });
  $('rotation').addEventListener('change', () => { state.rotation = +$('rotation').value || 0; applyRotation(); });

  document.querySelectorAll('[data-preset]').forEach((b) =>
    b.addEventListener('click', () => {
      const y = ymd()[0];
      const p = b.dataset.preset;
      if (p === 'now') {
        const n = new Date();
        const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
          timeZone: state.timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        }).formatToParts(n).map((x) => [x.type, x.value]));
        state.date = `${parts.year}-${parts.month}-${parts.day}`;
        state.minutes = +parts.hour * 60 + +parts.minute;
      } else {
        state.date = `${y}-${p}`;
      }
      $('date').value = state.date;
      updateSun();
    }));
  document.querySelectorAll('[data-time]').forEach((b) =>
    b.addEventListener('click', () => {
      const t = b.dataset.time;
      if (t === 'rise' && state.rise !== null) state.minutes = Math.ceil(state.rise);
      else if (t === 'set' && state.set !== null) state.minutes = Math.floor(state.set);
      else if (t === 'noon') state.minutes = 12 * 60;
      else if (/^\d+$/.test(t)) state.minutes = +t * 60;
      updateSun();
    }));

  $('play').addEventListener('click', () => setPlaying(!state.playing));
  $('speed').addEventListener('change', () => (state.speed = +$('speed').value));

  $('file').addEventListener('change', (e) => loadFile(e.target.files[0]));
  $('sample').addEventListener('click', () => setModel(sampleObj, 'sample-house.obj'));
  $('frame').addEventListener('click', frameModel);
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => { e.preventDefault(); loadFile(e.dataTransfer.files[0]); });

  // Draggable, collapsible panel
  const panel = $('panel');
  const head = $('panelHead');
  let drag = null;
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    drag = { x: e.clientX - panel.offsetLeft, y: e.clientY - panel.offsetTop };
    head.setPointerCapture(e.pointerId);
  });
  head.addEventListener('pointermove', (e) => {
    if (!drag) return;
    panel.style.left = `${Math.max(0, Math.min(innerWidth - 60, e.clientX - drag.x))}px`;
    panel.style.top = `${Math.max(0, Math.min(innerHeight - 30, e.clientY - drag.y))}px`;
  });
  head.addEventListener('pointerup', () => (drag = null));
  $('collapse').addEventListener('click', () => {
    panel.classList.toggle('collapsed');
    $('collapse').textContent = panel.classList.contains('collapsed') ? '+' : '–';
  });
}

function loadFile(file) {
  if (!file) return;
  if (!/\.obj$/i.test(file.name)) { alertBox('Please choose an .obj file.'); return; }
  file.text().then((t) => setModel(t, file.name));
}

function setPlaying(on) {
  state.playing = on;
  $('play').textContent = on ? '❚❚ Pause' : '▶ Play day';
  if (on) {
    const start = state.rise !== null ? Math.ceil(state.rise) : 0;
    const end = state.set !== null ? Math.floor(state.set) : 1439;
    if (state.minutes < start || state.minutes >= end) state.minutes = start;
    state.playFrac = state.minutes;
  }
}

// ---------- Loop ----------
let last = performance.now();
function tick(t) {
  const dt = (t - last) / 1000;
  last = t;
  if (state.playing) {
    const start = state.rise !== null ? Math.ceil(state.rise) : 0;
    const end = state.set !== null ? Math.floor(state.set) : 1439;
    state.playFrac += dt * state.speed;
    if (state.playFrac >= end) {
      if ($('loop').checked) state.playFrac = start;
      else { state.playFrac = end; setPlaying(false); }
    }
    const m = Math.floor(state.playFrac);
    if (m !== state.minutes) { state.minutes = m; updateSun(); }
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

function resize() {
  const el = $('view');
  renderer.setSize(el.clientWidth, el.clientHeight);
  camera.aspect = el.clientWidth / el.clientHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

initUI();
resize();
setModel(sampleObj, 'sample-house.obj');
requestAnimationFrame(tick);
window.__app = { state, updateSun, setModel };
