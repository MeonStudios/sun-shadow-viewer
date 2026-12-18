import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { sunPosition, zonedToUtc, sunTimes } from './sun.js';
import { SITES } from 'virtual:sites';
const COLORS = { ground: new THREE.Color().setRGB(0.35, 0.62, 0.25, THREE.SRGBColorSpace).getHex(), // same green as the house model's ground
  building: 0x9a9a9a, sky: 0xbfd9ee, night: 0x1c2333 };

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
sun.shadow.normalBias = 0.08;
scene.add(sun, sun.target);


const groundMat = new THREE.MeshLambertMaterial({ color: COLORS.ground });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.03; // just below y=0 so a model's own ground surface wins
ground.receiveShadow = true;
scene.add(ground);

const compass = new THREE.Group();
scene.add(compass);

const buildingMat = new THREE.MeshLambertMaterial({ color: COLORS.building, side: THREE.DoubleSide });
let model = null;
let bounds = { center: new THREE.Vector3(), radius: 20 };

/** Flat-shaded material for a colour from the model's .mtl (or the default grey). */
const materialCache = new Map();
function flatMaterial(src) {
  if (!src) return buildingMat;
  const key = src.name || src.uuid;
  if (!materialCache.has(key)) {
    const opacity = src.opacity ?? 1;
    materialCache.set(key, new THREE.MeshLambertMaterial({
      color: src.color ? src.color.clone() : COLORS.building,
      side: THREE.DoubleSide,
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity >= 1,
    }));
  }
  return materialCache.get(key);
}

function setModel(text, name, mtlText) {
  let obj;
  try {
    const loader = new OBJLoader();
    if (mtlText) {
      const materials = new MTLLoader().parse(mtlText, '');
      materials.preload();
      loader.setMaterials(materials);
    }
    obj = loader.parse(text);
  } catch (e) {
    alertBox(`Could not read ${name}: ${e.message}`);
    return;
  }
  materialCache.clear();
  groundMat.color.set(COLORS.ground);
  let meshes = 0;
  obj.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const flat = mats.map((m) => (mtlText ? flatMaterial(m) : buildingMat));
      // Extend the model's own ground colour to the surrounding ground plane.
      mats.forEach((m) => { if (mtlText && /maaiveld|ground|terrain/i.test(m.name || '') && m.color) groundMat.color.copy(m.color); });
      o.material = Array.isArray(o.material) ? flat : flat[0];
      // See-through parts (glass) let the sun through, so they don't cast shadows.
      o.castShadow = flat.every((m) => !m.transparent);
      o.receiveShadow = true;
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
}

function applyRotation() {
  if (!model) return;
  model.rotation.y = -state.rotation * Math.PI / 180;
  model.updateMatrixWorld(true);
  // Size the view on the buildings; ignore flat ground surfaces the model may include.
  const box = new THREE.Box3();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.max.y - b.min.y > 0.2) box.union(b);
  });
  if (box.isEmpty()) box.setFromObject(model);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  bounds = { center: sphere.center.clone().setY(0), radius: Math.max(sphere.radius, 5) };
  const size = Math.max(bounds.radius * 60, 600);
  scene.fog = new THREE.Fog(scene.background.getHex(), bounds.radius * 6, bounds.radius * 25);
  ground.scale.set(size, size, 1);
  ground.position.set(bounds.center.x, ground.position.y, bounds.center.z);
  buildCompass();
  if (state.date) updateSun();
}

function frameModel() {
  // A site can set "focus" (x, z, radius in model metres) to open zoomed in on its main house.
  const f = state.site && state.site.focus;
  const c = f ? new THREE.Vector3(f.x ?? 0, 0, f.z ?? 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), model ? model.rotation.y : 0) : bounds.center;
  const r = f ? f.radius ?? 20 : bounds.radius;
  // "viewFrom": compass bearing (degrees) the camera looks from; default south-east.
  const from = ((f && f.viewFrom) ?? 144) * Math.PI / 180;
  const dist = r * Math.hypot(1.6, 2.2);
  camera.position.set(c.x + dist * Math.sin(from), r * 1.8, c.z - dist * Math.cos(from));
  controls.target.copy(c);
  camera.far = Math.max(r, bounds.radius) * 80;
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
  label.position.set(c.x, r * 0.25, c.z - r - r * 0.33);
  label.scale.setScalar(r * 0.18);
  compass.add(label);
}

function makeLabel(text) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  ctx.shadowColor = 'rgba(0,0,0,.35)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, 2 * Math.PI);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#c0392b';
  ctx.font = 'bold 96px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
}

// ---------- State & UI ----------
const state = {
  site: SITES[0], lat: SITES[0].lat, lon: SITES[0].lon, timeZone: SITES[0].timeZone,
  date: '',
  minutes: 12 * 60, // minutes after local midnight; fractional during playback for smooth motion
  rotation: 0,
  playing: false,
  speed: 60, // simulated minutes per real second
  rise: null, set: null,
};
const $ = (id) => document.getElementById(id);
const DIRECTIONS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

function pad(n) { return String(n).padStart(2, '0'); }
function fmtMin(m) {
  if (m === null || m === undefined) return '–';
  const t = Math.round(m);
  return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`;
}
function ymd() { return state.date.split('-').map(Number); }
function nowInZone() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: state.timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
}
function dayRange() {
  return { start: state.rise ?? 0, end: state.set ?? 1439 };
}

/** Recompute sunrise/sunset for the current date and site, and fit the slider to daylight. */
function updateDay() {
  const [y, mo, d] = ymd();
  const t = sunTimes(y, mo, d, state.lat, state.lon, state.timeZone);
  state.rise = t.rise; state.set = t.set;
  const { start, end } = dayRange();
  $('slider').min = Math.ceil(start);
  $('slider').max = Math.floor(end);
  state.minutes = THREE.MathUtils.clamp(state.minutes, Math.ceil(start), Math.floor(end));
  if (state.playing) state.playFrac = state.minutes;
  $('sunrise').textContent = fmtMin(t.rise === null ? null : Math.ceil(t.rise));
  $('sunset').textContent = fmtMin(t.set === null ? null : Math.floor(t.set));
  $('date').value = state.date;
  $('badgeDate').textContent = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(Date.UTC(y, mo - 1, d, 12)));
  const md = state.date.slice(5);
  const today = nowInZone().date;
  document.querySelectorAll('#seasons button').forEach((b) => b.classList.toggle('active', b.dataset.day === md));
  $('today').classList.toggle('active', state.date === today);
  updateSun();
}

function updateSun() {
  const [y, mo, d] = ymd();
  // Convert clock time (not time since midnight) so clock-change days are right.
  const h = Math.floor(state.minutes / 60);
  const utc = zonedToUtc(y, mo, d, h, 0, state.timeZone) + (state.minutes - h * 60) * 60000;
  const { altitude, azimuth } = sunPosition(utc, state.lat, state.lon);
  const alt = altitude * Math.PI / 180, az = azimuth * Math.PI / 180;
  const dir = new THREE.Vector3(Math.cos(alt) * Math.sin(az), Math.sin(alt), -Math.cos(alt) * Math.cos(az));
  const r = bounds.radius;
  const up = altitude > -1; // sunrise/sunset are defined at about -0.83°

  sun.position.copy(bounds.center).addScaledVector(dir, r * 3);
  sun.target.position.copy(bounds.center);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -r * 2.5;
  cam.right = cam.top = r * 2.5;
  cam.near = 0.5; cam.far = r * 6;
  cam.updateProjectionMatrix();

  // Fade light as the sun gets low so dawn/dusk look softer.
  const k = THREE.MathUtils.clamp((altitude + 1) / 11, 0, 1);
  sun.intensity = up ? 0.6 + 1.6 * k : 0;
  hemi.intensity = up ? 0.55 + 0.35 * k : 0.25;
  scene.background.set(COLORS.night).lerp(new THREE.Color(COLORS.sky), THREE.MathUtils.clamp((altitude + 6) / 12, 0, 1));
  if (scene.fog) scene.fog.color.copy(scene.background);

  $('info').innerHTML = !up ? 'Sun is down' : altitude < 1 ? 'Sun on the horizon'
    : `Sun <b>${altitude.toFixed(0)}°</b> high, in the ${DIRECTIONS[Math.round(azimuth / 45) % 8]}`

  $('info').title = `Sun height ${altitude.toFixed(1)}°, direction ${azimuth.toFixed(1)}° from north`;
  const label = fmtMin(state.minutes);
  $('timeLabel').textContent = label;
  if (document.activeElement !== $('time')) $('time').value = label;
  $('slider').value = Math.round(state.minutes);
}

function selectSite(site) {
  Object.assign(state, { site, lat: site.lat, lon: site.lon, timeZone: site.timeZone, rotation: site.rotation || 0 });
  $('site').value = site.id;
  $('site').title = `${site.lat.toFixed(5)}, ${site.lon.toFixed(5)} · ${site.timeZone}`;
  setModel(site.obj, site.model, site.mtl);
  updateDay();
}

function alertBox(msg) {
  const el = $('message');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(alertBox.t);
  alertBox.t = setTimeout(() => (el.hidden = true), 6000);
}

function setMinutes(m) {
  const { start, end } = dayRange();
  state.minutes = THREE.MathUtils.clamp(m, Math.ceil(start), Math.floor(end));
  if (state.playing) state.playFrac = state.minutes;
  updateSun();
}

function initUI() {
  const n = nowInZone();
  state.date = n.date;
  state.minutes = n.minutes; // clamped to daylight by updateDay
  $('site').innerHTML = SITES.map((x) => `<option value="${x.id}">${x.name}</option>`).join('');
  $('site').hidden = SITES.length < 2;
  $('site').addEventListener('change', () => selectSite(SITES.find((x) => x.id === $('site').value)));
  $('date').addEventListener('change', () => {
    if ($('date').value) { state.date = $('date').value; updateDay(); } else $('date').value = state.date;
  });

  document.querySelectorAll('#seasons button').forEach((b) =>
    b.addEventListener('click', () => { state.date = `${ymd()[0]}-${b.dataset.day}`; updateDay(); }));
  $('today').addEventListener('click', () => {
    const t = nowInZone();
    state.date = t.date;
    state.minutes = t.minutes;
    updateDay();
  });

  $('slider').addEventListener('input', () => setMinutes(+$('slider').value));
  $('slider').addEventListener('keydown', (e) => {
    const steps = { PageUp: 15, PageDown: -15, ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 };
    if (e.key in steps) {
      e.preventDefault();
      setMinutes(Math.round(state.minutes) + steps[e.key]);
    }
  });
  $('time').addEventListener('change', () => {
    const m = $('time').value.trim().match(/^(\d{1,2})(?:[:.h]?(\d{2}))?$/);
    if (m && +m[1] < 24 && +(m[2] || 0) < 60) {
      const v = +m[1] * 60 + +(m[2] || 0);
      const { start, end } = dayRange();
      if (v < Math.ceil(start) || v > Math.floor(end)) alertBox(`The sun is down at ${fmtMin(v)}, so this shows ${v < start ? 'sunrise' : 'sunset'}.`);
      setMinutes(v);
    } else alertBox('Type a time like 14:30');
    $('time').value = fmtMin(state.minutes);
  });
  $('time').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('time').blur(); });
  $('time').addEventListener('focus', () => $('time').select());
  $('toRise').addEventListener('click', () => setMinutes(Math.ceil(dayRange().start)));
  $('toSet').addEventListener('click', () => setMinutes(Math.floor(dayRange().end)));

  $('play').addEventListener('click', () => setPlaying(!state.playing));
  $('speed').addEventListener('change', () => (state.speed = +$('speed').value));
  $('frame').addEventListener('click', frameModel);

  // Draggable, collapsible panel; position and collapsed state are remembered.
  const panel = $('panel');
  const head = $('panelHead');
  const saved = JSON.parse(localStorage.getItem('sunPanel') || '{}');
  if (saved.left !== undefined) { panel.style.left = `${saved.left}px`; panel.style.top = `${saved.top}px`; }
  if (saved.collapsed) panel.classList.add('collapsed');
  const save = () => localStorage.setItem('sunPanel', JSON.stringify({
    left: panel.offsetLeft, top: panel.offsetTop, collapsed: panel.classList.contains('collapsed'),
  }));
  const clampPanel = () => {
    panel.style.left = `${THREE.MathUtils.clamp(panel.offsetLeft, 0, Math.max(0, innerWidth - 60))}px`;
    panel.style.top = `${THREE.MathUtils.clamp(panel.offsetTop, 0, Math.max(0, innerHeight - 40))}px`;
  };
  const toggle = () => {
    panel.classList.toggle('collapsed');
    $('collapse').title = panel.classList.contains('collapsed') ? 'Expand' : 'Collapse';
    save();
  };
  let drag = null;
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    drag = { x: e.clientX - panel.offsetLeft, y: e.clientY - panel.offsetTop, sx: e.clientX, sy: e.clientY, moved: false };
    head.setPointerCapture(e.pointerId);
    head.classList.add('dragging');
  });
  head.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 3) drag.moved = true;
    if (!drag.moved) return;
    panel.style.left = `${e.clientX - drag.x}px`;
    panel.style.top = `${e.clientY - drag.y}px`;
    clampPanel();
  });
  head.addEventListener('pointerup', () => {
    if (drag && !drag.moved) toggle();
    else if (drag) save();
    drag = null;
    head.classList.remove('dragging');
  });
  head.addEventListener('pointercancel', () => { drag = null; head.classList.remove('dragging'); });
  $('collapse').addEventListener('click', toggle);
  window.addEventListener('resize', clampPanel);
  clampPanel();
}

function setPlaying(on) {
  state.playing = on;
  $('icoPlay').toggleAttribute('hidden', on);
  $('icoPause').toggleAttribute('hidden', !on);
  $('play').title = on ? 'Pause' : 'Play the day';
  $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  $('play').classList.toggle('playing', on);
  if (on) {
    const { start, end } = dayRange();
    if (state.minutes >= Math.floor(end)) state.minutes = Math.ceil(start);
    state.playFrac = state.minutes;
  }
}

// ---------- Loop ----------
let last = performance.now();
function tick(t) {
  const dt = Math.min((t - last) / 1000, 0.1);
  last = t;
  if (state.playing) {
    const { start, end } = dayRange();
    state.playFrac += dt * state.speed;
    if (state.playFrac >= end) state.playFrac = start; // loop the day while playing
    state.minutes = state.playFrac;
    updateSun();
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
selectSite(SITES[0]);
requestAnimationFrame(tick);
window.__app = { state, updateSun, setModel };
