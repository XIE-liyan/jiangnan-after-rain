// Play test of the young boatman in the 环河街镇 whitebox (real metres, water at y = 0).
// The town, boat and blocky boatman are Blender exports.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createPlayer } from './player.js';
import { dressTown, wake as boatWake, wakeBox, WAKE, weather } from './looks.js';
import { createSky, PERIODS } from './sky.js';
import { createAmbience } from './ambience.js';

const base = import.meta.env.BASE_URL;
const viewport = document.querySelector('#viewport');
const loading = document.querySelector('#loading');
const message = document.querySelector('#msg');
const status = { set textContent(text) { message.textContent = text; } };
// ?look=real | toon dresses the town; anything else is the whitebox.
// ?time=dawn | day | dusk | night and ?rain=1 pick the sky; the buttons change them live.
const params = new URLSearchParams(location.search);
const look = params.get('look') ?? 'real';
const sky0 = { period: PERIODS[params.get('time')] ? params.get('time') : 'day', rain: params.get('rain') === '1' };
for (const link of document.querySelectorAll('[data-look]')) link.setAttribute('aria-current', String(link.dataset.look === look));
// The wupeng model is authored for the 0.56-units-per-metre river street.
const BOAT_SCALE = 1 / .56;

async function start() {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  viewport.append(renderer.domElement);

  const scene = new T.Scene();
  scene.background = new T.Color(0xb9c3c7);
  scene.fog = new T.Fog(0xb9c3c7, 60, 220);
  const hemi = new T.HemisphereLight(0xe8f0f4, 0x7a7468, 1.6);
  const sun = new T.DirectionalLight(0xfff1dc, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 140 });
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .04;
  scene.add(hemi, sun, sun.target);

  const loader = new GLTFLoader()
    .setDRACOLoader(new DRACOLoader().setDecoderPath(`${base}draco/`))
    .setMeshoptDecoder(MeshoptDecoder);
  const [town, wupeng, mask] = await Promise.all([
    loader.loadAsync(`${base}models/whitebox/town-white.glb`),
    loader.loadAsync(`${base}models/town/wupeng.glb`),
    fetch(`${base}models/whitebox/water-mask.json`).then((r) => r.json()),
  ]);

  const water = [];
  town.scene.traverse((node) => {
    if (!node.isMesh) return;
    const name = [node.material].flat()[0]?.name ?? '';
    node.userData.lookKey = name.replace(/^白模 · /, '');
    if (/water/i.test(name)) {
      node.material = new T.MeshStandardMaterial({ color: 0x6f8f92, roughness: .25, transparent: true, opacity: .82 });
      water.push(node);
      return;
    }
    node.castShadow = true;
    node.receiveShadow = true;
  });
  scene.add(town.scene);
  // The map-edge skirt (地图裁切 · 侧裙) has a flat stone plate at -0.8 m under the whole map; it
  // would hide the riverbed and roof over the swimming koi. Keep its side walls, drop the plate.
  town.scene.updateMatrixWorld(true);
  town.scene.traverse((node) => {
    if (!node.isMesh || !/地图裁切/.test(node.name)) return;
    const g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    const pos = g.attributes.position, keep = [];
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
      b.fromBufferAttribute(pos, i + 1).applyMatrix4(node.matrixWorld);
      c.fromBufferAttribute(pos, i + 2).applyMatrix4(node.matrixWorld);
      n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
      if (Math.abs(n.y) > .9 && Math.max(a.y, b.y, c.y) < -.3) continue;
      keep.push(i);
    }
    const out = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const arr = new attr.array.constructor(keep.length * 3 * attr.itemSize);
      keep.forEach((i, k) => { for (let v = 0; v < 3; v++) for (let e = 0; e < attr.itemSize; e++) arr[(k * 3 + v) * attr.itemSize + e] = attr.array[(i + v) * attr.itemSize + e]; });
      out.setAttribute(name, new T.BufferAttribute(arr, attr.itemSize, attr.normalized));
    }
    node.geometry = out;
  });

  // Navigable water: 0.5 m cells, rows along +z.
  const bits = Uint8Array.from(atob(mask.bits), (c) => c.charCodeAt(0));
  function isWater(x, z) {
    const i = Math.floor((x - mask.x0) / mask.cell);
    const j = Math.floor((z - mask.z0) / mask.cell);
    return i >= 0 && j >= 0 && i < mask.nx && j < mask.ny && bits[j * mask.nx + i] === 1;
  }

  // Riverbed (the town model has only the water surface): depth grows with the distance to the
  // bank, 0.4 m at the edge to 2.6 m mid-canal. Mud and pebbles with drifting caustics.
  const dist = new Float32Array(mask.nx * mask.ny).fill(1e9);
  const queue = [];
  for (let j = 0; j < mask.ny; j++) for (let i = 0; i < mask.nx; i++) {
    const k = j * mask.nx + i;
    if (bits[k] !== 1) { dist[k] = 0; queue.push(k); }
  }
  // Two-pass chamfer distance (cells), cheap and close enough for a slope.
  for (let pass = 0; pass < 2; pass++) {
    const fwd = pass === 0;
    for (let jj = 0; jj < mask.ny; jj++) for (let ii = 0; ii < mask.nx; ii++) {
      const j = fwd ? jj : mask.ny - 1 - jj, i = fwd ? ii : mask.nx - 1 - ii, k = j * mask.nx + i;
      const s = fwd ? -1 : 1;
      let d = dist[k];
      if (i + s >= 0 && i + s < mask.nx) d = Math.min(d, dist[k + s] + 1);
      if (j + s >= 0 && j + s < mask.ny) {
        d = Math.min(d, dist[k + s * mask.nx] + 1);
        if (i + s >= 0 && i + s < mask.nx) d = Math.min(d, dist[k + s * mask.nx + s] + 1.414);
        if (i - s >= 0 && i - s < mask.nx) d = Math.min(d, dist[k + s * mask.nx - s] + 1.414);
      }
      dist[k] = d;
    }
  }
  // Blur the distance field (three 5×5 box passes) so the bed slopes smoothly instead of in steps.
  {
    const tmpD = new Float32Array(dist.length);
    for (let pass = 0; pass < 3; pass++) {
      for (let j = 0; j < mask.ny; j++) for (let i = 0; i < mask.nx; i++) {
        let sum = 0, n = 0;
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= mask.nx || jj >= mask.ny) continue;
          sum += Math.min(dist[jj * mask.nx + ii], 40); n++;
        }
        tmpD[j * mask.nx + i] = sum / n;
      }
      dist.set(tmpD);
    }
  }
  function bedAt(x, z) {
    const fi = (x - mask.x0) / mask.cell - .5, fj = (z - mask.z0) / mask.cell - .5;
    const i = Math.max(0, Math.min(mask.nx - 2, Math.floor(fi))), j = Math.max(0, Math.min(mask.ny - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i)), v = Math.min(1, Math.max(0, fj - j));
    const k = j * mask.nx + i;
    const d = (dist[k] * (1 - u) + dist[k + 1] * u) * (1 - v) + (dist[k + mask.nx] * (1 - u) + dist[k + mask.nx + 1] * u) * v;
    const t = Math.min(1, d * mask.cell / 3.5);
    return mask.waterY - .4 - 2.2 * Math.pow(t, .8);
  }
  const bed = (() => {
    const step = 2, cols = Math.floor(mask.nx / step) + 1, rows = Math.floor(mask.ny / step) + 1;
    const pos = [], index = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = mask.x0 + c * step * mask.cell, z = mask.z0 + r * step * mask.cell;
      pos.push(x, bedAt(x, z), z);
    }
    const wet = (c, r) => isWater(mask.x0 + (c + .5) * step * mask.cell, mask.z0 + (r + .5) * step * mask.cell)
      || isWater(mask.x0 + c * step * mask.cell, mask.z0 + r * step * mask.cell);
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      if (!wet(c, r)) continue;
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      index.push(a, d, b, b, d, e);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const tex = new T.TextureLoader().load(`${base}textures/look/cobble.jpg`);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    const m = new T.MeshStandardMaterial({ color: 0x8a8466, roughness: .95 });
    m.name = '河床 · 淤泥卵石';
    m.customProgramCacheKey = () => 'riverbed';
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { bedMap: { value: tex }, bedTime: weather.time, bedLight: weather.lightColor, bedGlint: weather.glint });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBedPos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n  vBedPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vBedPos;
uniform sampler2D bedMap; uniform float bedTime, bedGlint; uniform vec3 bedLight;
// Water caustics (after Dave Hoskins' tileable caustic).
float caustic(vec2 uv, float t) {
  vec2 p = mod(uv * 6.2831, 6.2831) - 250.0, i = p;
  float c = 1.0, inten = .005;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return pow(abs(c), 8.0);
}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb *= texture2D(bedMap, vBedPos.xz / 2.2).rgb * 1.6;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float depth = clamp(-vBedPos.y / 2.6, 0.0, 1.0);
  totalEmissiveRadiance += bedLight * caustic(vBedPos.xz / 3.5, bedTime * .45) * (.15 + .5 * bedGlint) * (1.0 - .5 * depth);`);
    };
    const mesh = new T.Mesh(g, m);
    mesh.name = '河床';
    mesh.receiveShadow = true;
    return mesh;
  })();
  scene.add(bed);

  const boat = new T.Group();
  boat.name = 'PlayerBoat';
  boat.scale.setScalar(BOAT_SCALE);
  boat.add(wupeng.scene);
  // The 橹 pivots on a pin at the stern; the river street uses the same pin (sailing.js).
  const oarPin = new T.Group();
  oarPin.position.set(.29, .31, 1.07);
  boat.add(oarPin);
  oarPin.add(wupeng.scene.getObjectByName('PilotOar'));
  for (const name of ['PilotBoatman', 'PilotUpperSleeve', 'PilotForeSleeve', 'PilotHand', "Boatman's woven straw hat", 'PilotRope']) {
    const node = wupeng.scene.getObjectByName(name);
    if (node) node.visible = false;
  }
  wupeng.scene.traverse((node) => { if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; } });
  scene.add(boat);

  const half = { width: .5 * BOAT_SCALE, length: 1.55 * BOAT_SCALE };
  function hullOnWater(x, z, yaw) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.6, .8], [.6, -.8], [-.6, .8], [-.6, -.8]]) {
      if (!isWater(x + fx * a * half.length + fz * b * half.width, z + fz * a * half.length - fx * b * half.width)) return false;
    }
    return true;
  }
  // Moor the boat at the landing steps nearest the town centre, broadside to the
  // water's edge, and stand the player on the street behind the steps.
  const landing = [...mask.landings].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  let mooring = null;
  for (let r = 1; r < 14 && !mooring; r += .5) {
    for (let k = 0; k < 32; k++) {
      const a = k / 32 * Math.PI * 2;
      const x = landing.x + Math.cos(a) * r, z = landing.z + Math.sin(a) * r;
      if (!isWater(x, z)) continue;
      // Boat axis perpendicular to the direction from the landing to the water.
      const yaw = Math.atan2(Math.sin(a), -Math.cos(a));
      const bx = x + Math.cos(a) * (half.width + .6), bz = z + Math.sin(a) * (half.width + .6);
      for (const y of [yaw, yaw + Math.PI / 2]) {
        if (hullOnWater(bx, bz, y)) { mooring = { x: bx, z: bz, yaw: y, a }; break; }
      }
      if (mooring) break;
    }
  }
  if (!mooring) throw new Error('No water found near the landing');
  boat.position.set(mooring.x, 0, mooring.z);
  boat.rotation.y = mooring.yaw;
  const tone = dressTown({ root: town.scene, water, look, center: landing, renderer, scene });
  if (tone) {
    scene.background.setHex(tone.sky);
    scene.fog.color.setHex(tone.fog);
    sun.color.setHex(tone.sun);
    sun.intensity = tone.sunIntensity;
    hemi.intensity = tone.hemi;
    if (tone.exposure) renderer.toneMappingExposure = tone.exposure;
  }
  // Lantern positions for the few warm lights the sky moves around the player at night.
  const lanterns = [];
  town.scene.traverse((node) => {
    if (node.isMesh && /灯笼_·_朱红绢/.test(node.name)) {
      node.geometry.computeBoundingBox();
      lanterns.push(node.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(node.matrixWorld));
    }
  });
  const sky = createSky({ scene, renderer, sun, hemi, lanterns, ...sky0,
    gain: look === 'real' ? 1 : look === 'toon' ? 1.9 : 1.45 });
  const buttons = document.querySelectorAll('[data-time], [data-rain]');
  function showSky() {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.time ? b.dataset.time === sky.period : sky.raining));
    const q = new URLSearchParams(location.search);
    q.set('time', sky.period);
    if (sky.raining) q.set('rain', '1'); else q.delete('rain');
    history.replaceState(null, '', `?${q}`);
    for (const link of document.querySelectorAll('[data-look]')) {
      const l = new URLSearchParams(q);
      l.set('look', link.dataset.look);
      link.href = `?${l}`;
    }
  }
  for (const b of buttons) b.addEventListener('click', () => { sky.set(b.dataset.time, b.dataset.rain ? !sky.raining : undefined); showSky(); b.blur(); });
  showSky();

  // Sound starts with the first key or click (browsers block it before that); M or the button mutes.
  const RING = Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * Math.PI * 2), Math.sin(i / 16 * Math.PI * 2)]);
  const temple = new T.Vector3(28, 8, -21);
  town.scene.getObjectByName('天王殿_·_寺院主殿')?.getWorldPosition(temple);
  const ambience = createAmbience({
    // Share of water within 3 and 7 m of the player.
    waterNear: (x, z) => RING.reduce((n, [c, s]) => n + (isWater(x + c * 3, z + s * 3) ? 1 : 0) + (isWater(x + c * 7, z + s * 7) ? 1 : 0), 0) / 32,
    temple,
  });
  sky.onStrike = (delay, near) => ambience.thunder(delay, near);
  if (import.meta.env.DEV) { window.__ambience = ambience; window.__sky = sky; }
  const soundButton = document.querySelector('[data-sound]');
  const showSound = () => soundButton.setAttribute('aria-pressed', String(ambience.enabled));
  let soundWanted = true;
  const wake = () => { if (soundWanted && !ambience.enabled) ambience.setEnabled(true).then(showSound); };
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !e.repeat) { soundWanted = !ambience.enabled; ambience.setEnabled(soundWanted).then(showSound); return; }
    wake();
  });
  addEventListener('pointerdown', (e) => { if (e.target !== soundButton) wake(); });
  soundButton.addEventListener('click', () => { soundWanted = !ambience.enabled; ambience.setEnabled(soundWanted).then(showSound); soundButton.blur(); });
  const back = { x: landing.x - Math.cos(mooring.a) * 1.8, z: landing.z - Math.sin(mooring.a) * 1.8 };

  const camera = new T.PerspectiveCamera(50, 1, .08, 400);
  if (import.meta.env.DEV) window.__camera = camera;
  if (import.meta.env.DEV) {
    // Dev helper: what is under a screen pixel (for material checks in headless tests).
    window.__pick = (x, y) => {
      const rc = new T.Raycaster();
      rc.setFromCamera(new T.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
      const hit = rc.intersectObject(scene, true).find((h) => h.object.isMesh && h.object.visible && h.object !== water[0]);
      if (!hit) return null;
      const mats = [hit.object.material].flat();
      const m = mats[hit.face?.materialIndex ?? 0] ?? mats[0];
      return { name: hit.object.name, parent: hit.object.parent?.name, key: hit.object.userData.lookKey, material: m.name, type: m.type,
        color: m.color?.getHexString(), groups: hit.object.geometry.groups.map((g) => g.count / 3), faceMaterial: hit.face?.materialIndex,
        normal: hit.face && hit.face.normal.clone().transformDirection(hit.object.matrixWorld).toArray().map((v) => +v.toFixed(2)),
        point: hit.point.toArray().map((v) => +v.toFixed(2)), stats: hit.object.userData.panelStats };
    };
  }
  const world = {
    scale: 1,
    waterY: mask.waterY,
    probeY: 4.0,
    stern: new T.Vector3(.02, .5, 1.18),
    boatHalf: half,
    boatSpeed: 2.6,
    water: (x, z) => isWater(x, z),
    bed: (x, z) => bedAt(x, z),
    spawn: { x: back.x, y: mask.street, z: back.z, facing: Math.atan2(Math.cos(mooring.a), Math.sin(mooring.a)) },
    // Frame the riverside lodge and the canal together at the landing.
    initialView: { yaw: 4.70, pitch: .439, distance: 10.67, lift: .81 },
    // Plants would trap the player in hedges; walk through them in the whitebox.
    collides: (mesh) => !/plant|grass/i.test([mesh.material].flat()[0]?.name ?? ''),
  };
  // Seen from below too (swimming).
  for (const mesh of water) for (const m of [mesh.material].flat()) m.side = T.DoubleSide;
  const player = await createPlayer({ scene, camera, dom: renderer.domElement, boat, exclude: [...water, bed], status, world,
    oar: { object: oarPin, grip: .235 } });
  player.start();
  loading.remove();

  function resize() {
    camera.aspect = viewport.clientWidth / Math.max(1, viewport.clientHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(viewport.clientWidth, viewport.clientHeight, false);
  }
  new ResizeObserver(resize).observe(viewport);
  resize();

  // Bubbles trailing the koi, rising to the surface.
  const BUBBLES = 48;
  const bubbleGeo = new T.BufferGeometry();
  bubbleGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(BUBBLES * 3).fill(-99), 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const dc = dot.getContext('2d'), grad = dc.createRadialGradient(16, 16, 4, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255,255,255,.15)'); grad.addColorStop(.75, 'rgba(255,255,255,.9)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  dc.fillStyle = grad; dc.fillRect(0, 0, 32, 32);
  const bubbles = new T.Points(bubbleGeo, new T.PointsMaterial({ color: 0xe8fbff, size: .07, map: new T.CanvasTexture(dot), transparent: true, opacity: .8, depthWrite: false }));
  bubbles.frustumCulled = false;
  scene.add(bubbles);
  const bubbleLife = new Float32Array(BUBBLES);
  let bubbleNext = 0, bubbleSlot = 0;
  const veil = document.querySelector('#underwater');
  const focus = new T.Vector3();
  let prev = 0, lastShadow = -1e9;
  const bob = { t: 0, speed: 0 };
  // Wake: every 0.1 s while the boat moves, a ring is dropped at the bow (oldest slot reused).
  let wakeNext = 0, wakeSlot = 0;
  if (import.meta.env.DEV) window.__wake = boatWake;
  boat.rotation.order = 'YXZ';
  renderer.setAnimationLoop((time) => {
    const dt = prev ? Math.min(.1, (time - prev) / 1000) : .016;
    prev = time;
    bob.t += dt;
    const pose = player.update(dt);
    if (pose) { boat.position.x = pose.x; boat.position.z = pose.z; boat.rotation.y = pose.yaw; }
    bob.speed += ((pose ? pose.speed : 0) - bob.speed) * Math.min(1, dt * 3);
    const going = Math.min(1, Math.abs(bob.speed) / world.boatSpeed);
    for (const w of boatWake.value) w.z += dt;
    wakeNext -= dt;
    if (going > .06 && wakeNext <= 0) {
      wakeNext = .15;
      const ahead = Math.sign(bob.speed) * half.length * .9;
      boatWake.value[wakeSlot].set(boat.position.x - Math.sin(boat.rotation.y) * ahead, boat.position.z - Math.cos(boat.rotation.y) * ahead, 0, going);
      wakeSlot = (wakeSlot + 1) % WAKE;
    }
    // Bounding box of live rings, padded by the widest ring (0.35 + 7 s × 0.8 m/s + 0.9 m).
    const box = wakeBox.value.set(1e9, 1e9, -1e9, -1e9);
    for (const w of boatWake.value) {
      if (w.z > 7 || w.w <= 0) continue;
      const r = .35 + w.z * .8 + .9;
      box.set(Math.min(box.x, w.x - r), Math.min(box.y, w.y - r), Math.max(box.z, w.x + r), Math.max(box.w, w.y + r));
    }
    // Under way the bow lifts a little and the hull rocks more.
    boat.position.y = .02 + Math.sin(bob.t * 1.4) * (.025 + .02 * going);
    boat.rotation.x = .03 * going * Math.sign(bob.speed) + Math.sin(bob.t * 2.1) * .008 * going;
    boat.rotation.z = Math.sin(bob.t * 1.5) * (.025 + .015 * going);
    player.frame(dt);
    const under = camera.position.y < mask.waterY - .03 && isWater(camera.position.x, camera.position.z);
    sky.underwater(under);
    veil.classList.toggle('on', under);
    sky.update(dt, camera, player.aboard ? boat.position : player.position);
    // Bubbles: a few a second while swimming, more when sprinting.
    const bp = bubbleGeo.attributes.position;
    bubbleNext -= dt;
    if (player.mode === 'swim' && !player.sound.leaping && bubbleNext <= 0) {
      bubbleNext = .35 - .25 * player.sound.flyEffort;
      const q = player.position;
      bp.setXYZ(bubbleSlot, q.x + (Math.random() - .5) * .2, q.y + .1, q.z + (Math.random() - .5) * .2);
      bubbleLife[bubbleSlot] = 1;
      bubbleSlot = (bubbleSlot + 1) % BUBBLES;
    }
    for (let i = 0; i < BUBBLES; i++) {
      if (bubbleLife[i] <= 0) continue;
      const y = bp.getY(i) + dt * .7;
      if (y > mask.waterY - .03) { bubbleLife[i] = 0; bp.setY(i, -99); continue; }
      bp.setXYZ(i, bp.getX(i) + Math.sin(y * 9 + i) * dt * .1, y, bp.getZ(i));
    }
    bp.needsUpdate = true;
    ambience.update(dt, { camera, focus: player.aboard ? boat.position : player.position, sound: player.sound,
      period: sky.period, rain: sky.rain, wet: sky.wet, underwater: under });
    // The shadow frustum follows the player; refresh it a few times a second.
    camera.getWorldPosition(focus);
    if (time - lastShadow > 150) {
      const p = player.aboard ? boat.position : player.position;
      sun.target.position.set(p.x, 0, p.z);
      renderer.shadowMap.needsUpdate = true;
      lastShadow = time;
    }
    renderer.render(scene, camera);
  });
}
start().catch((error) => {
  console.error(error);
  loading.textContent = `Could not load the town: ${error.message}`;
});
