import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh';
import { waterY as riverWaterY, waterBank, currentAt, landing } from './river-field.js';
import { createBird } from './bird.js';
import { createFish } from './fish.js';

T.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
T.Mesh.prototype.raycast = acceleratedRaycast;

// Preserve the town's movement speeds. Playback follows the stride speeds
// measured by the hand-keyed Blender export before the boatman's 0.9 scale.
const MODEL = 'models/player-blocky.glb';
const WALK_MPS = .93 * .9 * 1.9;
const RUN_MPS = 3.89 * .9 * 1.25;
const WALK_RATE = WALK_MPS / (1.271 * .9);
const RUN_RATE = RUN_MPS / (2.867 * .9);
const STEP_UP_M = .36;
const STEP_DOWN_M = .6;
const RADIUS_M = .28;
// Jumps: a standing hop clears about 0.7 m; a running jump covers about 4 m.
const GRAVITY_M = 15;
const JUMP_MPS = 4.6;
const LONG_JUMP_MPS = 6.2;
const LONG_JUMP_BOOST = 1.5;
// Air jumps: press Space again in the air for a second hop (+1.0 m) and a third (+1.6 m, with
// a somersault); v = sqrt(2 g h).
const AIR_JUMP_M = [1.0, 1.6];
const FLIP_S = .55;
// Swimming as a koi (needs world.bed): cruise, sprint, climb; a fast climb leaps out.
const SWIM_MPS = 2.5;
const SWIM_FAST_MPS = 6;
const SWIM_CLIMB_MPS = 2.2;
const LEAP_MPS = 3.2;
// Flight as a swallow.
const FLY_MPS = 7;
const FLY_FAST_MPS = 20;
const CLIMB_MPS = 4;
const FLY_CEILING_M = 120;
// Camera aim, above the big head so it doesn't fill the view from behind.
const HEAD_M = 2.05;
// Wupeng hull half-extents in boat space, for landing on the deck from a jump.
const HULL = { width: .55, length: 1.6, deck: .45 };
const keys = new Set();
const down = new T.Vector3(0, -1, 0);
const up = new T.Vector3(0, 1, 0);
const xAxis = new T.Vector3(1, 0, 0);
const tmp = new T.Vector3();
const tmp2 = new T.Vector3();
const tmp3 = new T.Vector3();
const flow = new T.Vector2();

/**
 * The original 雨后江南 river street, built at about 0.56 units per metre
 * (0.84 unit quay wall, 1.65 unit eaves). Banks come from river-field.js.
 */
export function riverStreetWorld() {
  return {
    scale: .56,
    waterY: riverWaterY,
    probeY: riverWaterY + 1.3,
    stern: new T.Vector3(.02, .5, 1.18),
    boatHalf: { width: .5, length: 1.55 },
    boatSpeed: .95,
    current: (x, z, out) => currentAt(x, z, out),
    // Bow and stern both inside the banks, with half a hull of clearance.
    water(x, z, margin) {
      if (z < -14.6 || z > 23.5) return false;
      return x > waterBank(-1, z) + margin && x < waterBank(1, z) - margin;
    },
    spawnSearch: { z: landing.z + .35, x: (dx) => waterBank(1, landing.z + .35) + dx, facing: -Math.PI / 2 },
  };
}

/**
 * @param oar optional { object, grip }: a boat-space group pivoting at the 橹 pin whose
 *   +X runs from the pin toward the blade; `grip` is how far the handle sits on -X.
 *   While rowing, the oar is aimed so its handle stays in the player's hands.
 */
export async function createPlayer({ scene, camera, dom, boat, exclude, status, world = riverStreetWorld(), oar = null }) {
  const S = world.scale;
  const WALK = WALK_MPS * S;
  const RUN = RUN_MPS * S;
  const STEP_UP = STEP_UP_M * S;
  const STEP_DOWN = STEP_DOWN_M * S;
  const RADIUS = RADIUS_M * S;
  const G = GRAVITY_M * S;
  const waterY = world.waterY;
  const initialView = world.initialView;
  const initialDistance = (initialView?.distance ?? 5) * S;
  const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}${MODEL}`);
  const model = gltf.scene;
  model.scale.setScalar(S);
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    node.frustumCulled = false;
  });
  const root = new T.Group();
  root.name = 'Player';
  root.add(model);
  root.visible = false;
  scene.add(root);
  const bird = createBird(S);
  bird.root.visible = false;
  root.add(bird.root);
  const fish = createFish(S);
  fish.root.visible = false;
  root.add(fish.root);
  // A puff of air under the feet for the second and third jumps.
  const puff = new T.Mesh(new T.RingGeometry(.12, .3, 20), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide }));
  puff.rotation.x = -Math.PI / 2;
  puff.visible = false;
  scene.add(puff);
  let puffAge = 9;
  const mixer = new T.AnimationMixer(model);
  const actions = {};
  for (const clip of gltf.animations) {
    // Keep the clips in place: horizontal hip travel would fight the controller.
    for (const track of clip.tracks) {
      if (!/Hips\.position$/.test(track.name)) continue;
      const v = track.values;
      for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
    }
    actions[clip.name] = mixer.clipAction(clip);
  }
  for (const name of ['idle', 'walk', 'run', 'row']) {
    if (!actions[name]) throw new Error(`Missing player clip: ${name}`);
  }
  const weights = {};
  for (const name of ['idle', 'walk', 'run', 'row', 'fall']) {
    if (!actions[name]) continue;
    actions[name].play();
    actions[name].setEffectiveWeight(0);
    weights[name] = name === 'idle' ? 1 : 0;
  }
  actions.walk.timeScale = WALK_RATE;
  actions.run.timeScale = RUN_RATE;
  const AIR_CLIP = actions.fall ? 'fall' : 'run';
  const hands = ['LeftHandMiddle1', 'RightHandMiddle1'].map((name) => {
    let found = null;
    model.traverse((node) => { if (!found && node.name.endsWith(name)) found = node; });
    return found;
  });
  const oarPin = oar ? oar.object.position.clone() : null;

  // Collision meshes, BVH-accelerated. Transparent and alpha-tested meshes
  // (rain, foliage cards, glass), the water and anything in `exclude` are skipped.
  const colliders = [];
  const boatMeshes = [];
  const skip = new Set(exclude);
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (skip.has(node) || node === root) return;
    if (!node.isMesh || node.isSkinnedMesh) return;
    const materials = [node.material].flat();
    if (materials.some((m) => m.transparent || m.alphaTest > 0 || m.depthWrite === false)) return;
    if (world.collides && !world.collides(node)) return;
    let hidden = false;
    for (let n = node; n; n = n.parent) {
      if (skip.has(n) || n === root) return;
      if (n === boat) { boatMeshes.push(node); return; }
      if (!n.visible) hidden = true;
    }
    if (hidden) return;
    if (!node.geometry.boundsTree) node.geometry.computeBoundsTree();
    colliders.push(node);
  });
  for (const mesh of boatMeshes) if (!mesh.geometry.boundsTree) mesh.geometry.computeBoundsTree();
  const ray = new T.Raycaster();
  ray.firstHitOnly = true;

  function cast(origin, direction, far, targets = colliders) {
    ray.set(origin, direction);
    ray.far = far;
    const hits = ray.intersectObjects(targets, false);
    for (const hit of hits) if (visibleChain(hit.object)) return hit;
    return null;
  }
  function visibleChain(object) {
    for (let n = object; n; n = n.parent) if (!n.visible) return false;
    return true;
  }
  // Ground height under (x, z) within a step of a body standing at y, or null.
  function groundAt(x, z, y) {
    const hit = cast(tmp.set(x, y + STEP_UP + .05 * S, z), down, STEP_UP + STEP_DOWN + .05 * S);
    if (!hit || hit.point.y < waterY + .2 * S) return null;
    return hit.point.y;
  }
  // Highest standable surface below a body at y, or null over water / nothing.
  function floorBelow(x, z, y) {
    const hit = cast(tmp.set(x, y + STEP_UP, z), down, y + STEP_UP - waterY + 50 * S);
    if (!hit || hit.point.y < waterY + .2 * S) return null;
    return hit.point.y;
  }
  // Street-level ground under (x, z): probes from below the eaves and needs
  // head room, so roofs, awnings and bridge decks overhead are not chosen.
  function streetAt(x, z) {
    const hit = cast(tmp.set(x, world.probeY, z), down, world.probeY - waterY);
    if (!hit || hit.point.y < waterY + .5 * S) return null;
    const h = hit.point.y;
    if (cast(tmp.set(x, h + .05, z), up, 1.6 * S)) return null;
    return h;
  }

  const state = {
    active: false,
    // 'ground' | 'air' (jumping or falling) | 'fly' (swallow) | 'boat'
    mode: 'ground',
    get aboard() { return this.mode === 'boat'; },
    position: new T.Vector3(),
    velocity: new T.Vector3(),
    lastSafe: new T.Vector3(),
    facing: 0,
    turnRate: 0,
    yaw: 2.6,
    pitch: initialView?.pitch ?? .36,
    distance: initialDistance,
    flyDistance: 6 * S,
    camDistance: initialDistance,
    boat: { x: 0, z: 0, yaw: 0, speed: 0, turn: 0 },
    // Counters for the sound: landings, falls into the water, boarding; and the swallow's effort.
    events: { land: 0, splash: 0, board: 0, jump: 0, airJump: 0, dive: 0, leap: 0, surface: 0 },
    flyEffort: 0,
    airJumps: 0,
    flip: 0,
    diving: false,
    leaping: false,
    swimDistance: 4 * S,
  };
  if (import.meta.env.DEV) { window.__playerState = state; window.__playerRoot = root; }

  function spawn() {
    if (world.spawn) {
      const p = world.spawn;
      const h = streetAt(p.x, p.z);
      state.position.set(p.x, h ?? p.y, p.z);
      state.facing = p.facing;
      state.yaw = initialView?.yaw ?? (p.facing + Math.PI);
    } else {
      const search = world.spawnSearch;
      for (let dx = .5; dx < 3; dx += .1) {
        const x = search.x(dx);
        const h = streetAt(x, search.z);
        if (h !== null && h > waterY + .66) {
          state.position.set(x, h, search.z);
          state.facing = search.facing;
          state.yaw = search.facing + Math.PI + .5;
          break;
        }
      }
    }
    state.lastSafe.copy(state.position);
  }

  const drag = { id: null, x: 0, y: 0 };
  dom.addEventListener('pointerdown', (event) => {
    if (!state.active) return;
    drag.id = event.pointerId; drag.x = event.clientX; drag.y = event.clientY;
  });
  addEventListener('pointermove', (event) => {
    if (!state.active || drag.id !== event.pointerId) return;
    state.yaw -= (event.clientX - drag.x) * .006;
    state.pitch = T.MathUtils.clamp(state.pitch + (event.clientY - drag.y) * .004, -.25, 1.35);
    drag.x = event.clientX; drag.y = event.clientY;
  });
  addEventListener('pointerup', () => { drag.id = null; });
  dom.addEventListener('wheel', (event) => {
    if (!state.active) return;
    event.preventDefault();
    const k = 1 + Math.sign(event.deltaY) * .1;
    if (state.mode === 'fly') state.flyDistance = T.MathUtils.clamp(state.flyDistance * k, 1.5 * S, 60 * S);
    else if (state.mode === 'swim') state.swimDistance = T.MathUtils.clamp(state.swimDistance * k, 1.5 * S, 12 * S);
    else state.distance = T.MathUtils.clamp(state.distance * k, 1.6 * S, 12 * S);
  }, { passive: false });
  addEventListener('keydown', (event) => {
    if (!state.active) return;
    keys.add(event.code);
    if (!event.repeat) {
      if (event.code === 'KeyE') toggleBoat();
      if (event.code === 'KeyF') toggleFlight();
      if (event.code === 'KeyG') toggleFish();
      if (event.code === 'Space' && state.mode === 'ground') jump();
      else if (event.code === 'Space' && state.mode === 'air' && state.airJumps < AIR_JUMP_M.length && !state.diving) airJump();
    }
    if (/^(Arrow|Space)/.test(event.code)) event.preventDefault();
  });
  addEventListener('keyup', (event) => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());

  function axis() {
    const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    return [f, s];
  }
  const boost = () => keys.has('ShiftLeft') || keys.has('ShiftRight');
  // Camera-relative input direction on the ground plane, or null with no input.
  function heading(out) {
    const [f, s] = axis();
    if (!f && !s) return null;
    const fx = -Math.sin(state.yaw), fz = -Math.cos(state.yaw);
    out.set(fx * f - fz * s, 0, fz * f + fx * s).normalize();
    return out;
  }
  function face(dir, dt, rate = 12) {
    const before = state.facing;
    state.facing += wrap(Math.atan2(dir.x, dir.z) - state.facing) * (1 - Math.exp(-rate * dt));
    state.turnRate = wrap(state.facing - before) / Math.max(dt, 1e-4);
  }

  // ------------------------------------------------------------ boat
  function toggleBoat() {
    if (state.mode === 'boat') return leaveBoat();
    if (state.mode !== 'ground') return;
    const near = Math.hypot(state.position.x - boat.position.x, state.position.z - boat.position.z);
    if (near > 4 * S) { status.textContent = 'Move closer to the boat, then press E.'; return; }
    board();
  }
  function board() {
    state.mode = 'boat';
    state.events.board++;
    state.velocity.set(0, 0, 0);
    Object.assign(state.boat, { x: boat.position.x, z: boat.position.z, yaw: boat.rotation.y, speed: 0, turn: 0 });
    boat.add(root);
    root.position.copy(world.stern);
    root.position.y = deckHeight();
    root.rotation.set(0, Math.PI, 0);
    root.scale.setScalar(1 / boat.scale.x);
    status.textContent = 'Aboard. W/S to row, A/D to steer, E to disembark by the bank.';
  }
  // Deck height under the stern standing spot, in boat space.
  function deckHeight() {
    boat.updateMatrixWorld(true);
    const origin = boat.localToWorld(tmp2.set(world.stern.x, world.stern.y + 1, world.stern.z));
    const hit = cast(origin, down, 3 * S, boatMeshes);
    return hit ? boat.worldToLocal(hit.point.clone()).y : world.stern.y;
  }
  function leaveBoat() {
    const half = world.boatHalf;
    let best = null;
    for (const side of [1, -1]) {
      for (const along of [0, -.4, .4, -.75, .75]) {
        for (const reach of [1.5, 2, 2.6, 3.2]) {
          const p = tmp3.copy(boat.position);
          const yaw = boat.rotation.y;
          const lx = side * half.width * reach, lz = along * half.length;
          p.x += Math.cos(yaw) * lx + Math.sin(yaw) * lz;
          p.z += -Math.sin(yaw) * lx + Math.cos(yaw) * lz;
          const h = streetAt(p.x, p.z);
          if (h === null) continue;
          const cost = reach + Math.abs(along);
          if (!best || cost < best.cost) best = { x: p.x, z: p.z, y: h, cost };
        }
      }
    }
    if (!best) { status.textContent = 'Row closer to the bank before disembarking.'; return; }
    putAshore(best.x, best.y, best.z);
    status.textContent = 'Back on shore.';
  }
  function putAshore(x, y, z) {
    if (state.mode === 'boat') {
      scene.add(root);
      root.rotation.set(0, 0, 0);
      root.scale.setScalar(1);
      state.boat.speed = 0;
      if (oar) oar.object.position.copy(oarPin);
    }
    state.mode = 'ground';
    state.velocity.set(0, 0, 0);
    state.position.set(x, y, z);
    state.lastSafe.copy(state.position);
  }

  // ------------------------------------------------------------ ground
  function walk(dt) {
    const dir = heading(tmp3);
    const running = dir && boost();
    if (dir) {
      face(dir, dt);
      const v = (running ? RUN : WALK) * dt;
      if (step(dir.x * v, dir.z * v) || step(dir.x * v, 0) || step(0, dir.z * v)) state.lastSafe.copy(state.position);
    } else state.turnRate = 0;
    setGait(dir ? (running ? 'run' : 'walk') : 'idle', dt);
  }
  // Horizontal move blocked by walls at knee and chest height.
  function blocked(mx, mz) {
    const len = Math.hypot(mx, mz);
    if (len < 1e-6) return false;
    const p = state.position;
    tmp2.set(mx / len, 0, mz / len);
    for (const lift of [.55, 1.1]) {
      if (cast(tmp.set(p.x, p.y + lift * S, p.z), tmp2, len + RADIUS)) return true;
    }
    return false;
  }
  function step(mx, mz) {
    if (Math.hypot(mx, mz) < 1e-6 || blocked(mx, mz)) return false;
    const p = state.position;
    const h = groundAt(p.x + mx, p.z + mz, p.y);
    if (h === null) return false;
    p.set(p.x + mx, h, p.z + mz);
    return true;
  }

  // ------------------------------------------------------------ jump and fall
  function jump() {
    const dir = heading(tmp3);
    const running = dir && boost();
    const speed = !dir ? 0 : running ? RUN * LONG_JUMP_BOOST : WALK * 1.2;
    state.velocity.set(dir ? dir.x * speed : 0, (running ? LONG_JUMP_MPS : JUMP_MPS) * S, dir ? dir.z * speed : 0);
    state.mode = 'air';
    state.airJumps = 0;
    state.events.jump++;
    if (running) status.textContent = 'Long jump!';
  }
  function airJump() {
    const v = state.velocity;
    const h = AIR_JUMP_M[state.airJumps++];
    v.y = Math.max(v.y, 0) * .3 + Math.sqrt(2 * G * h * S);
    // Re-aim toward the input, keeping the current horizontal speed (at least a walk).
    const dir = heading(tmp3);
    if (dir) {
      const speed = Math.max(Math.hypot(v.x, v.z), WALK * 1.2);
      v.x = dir.x * speed; v.z = dir.z * speed;
      face(dir, 1, 30);
    }
    if (state.airJumps === AIR_JUMP_M.length) state.flip = FLIP_S;
    puff.position.copy(state.position);
    puffAge = 0;
    state.events.airJump++;
    status.textContent = state.airJumps === 1 ? 'Double jump' : 'Triple jump!';
  }
  function air(dt) {
    const v = state.velocity;
    if (state.diving) {
      // A scripted arc into the canal: railings and steps don't stop it.
      v.y -= G * dt;
      state.position.addScaledVector(v, dt);
      const p = state.position;
      if (p.y <= waterY && v.y < 0) {
        if (!world.water(p.x, p.z, 0) && state.diveTarget) { p.x = state.diveTarget.x; p.z = state.diveTarget.z; }
        enterWater(p);
      }
      setGait(AIR_CLIP, dt);
      return;
    }
    const dir = heading(tmp3);
    if (dir) {
      // Light air control: steer toward the input, never faster than a run.
      const target = Math.max(Math.hypot(v.x, v.z), WALK);
      const k = 1 - Math.exp(-2 * dt);
      v.x += (dir.x * target - v.x) * k;
      v.z += (dir.z * target - v.z) * k;
      face(dir, dt, 6);
    }
    v.y -= G * dt;
    const p = state.position;
    const mx = v.x * dt, mz = v.z * dt;
    if (blocked(mx, mz)) { v.x *= -.2; v.z *= -.2; } else { p.x += mx; p.z += mz; }
    const floor = floorBelow(p.x, p.z, p.y);
    const ny = p.y + v.y * dt;
    if (floor !== null && ny <= floor && v.y <= 0) {
      p.y = floor;
      state.mode = 'ground';
      state.diving = false;
      state.events.land++;
      v.set(0, 0, 0);
      state.lastSafe.copy(p);
    } else if (floor === null && v.y <= 0 && landOnDeck(p, ny)) {
      return;
    } else if (floor === null && ny <= waterY && state.diving) {
      enterWater(p);
      return;
    } else if (floor === null && ny <= waterY) {
      state.events.splash++;
      putAshore(state.lastSafe.x, state.lastSafe.y, state.lastSafe.z);
      status.textContent = 'You fell in. Back on shore.';
    } else p.y = ny;
    setGait(AIR_CLIP, dt);
  }
  // A jump that comes down over the moored or drifting boat lands on its deck.
  function landOnDeck(p, ny) {
    boat.updateMatrixWorld(true);
    const local = boat.worldToLocal(tmp2.copy(p).setY(ny));
    if (Math.abs(local.x) > HULL.width || Math.abs(local.z) > HULL.length || local.y > HULL.deck) return false;
    board();
    return true;
  }

  // ------------------------------------------------------------ flight (swallow)
  function toggleFlight() {
    if (state.mode === 'boat') { status.textContent = 'Disembark before taking flight.'; return; }
    if (state.mode === 'swim') {
      if (!state.leaping) { status.textContent = 'Leap out with Shift + Space, then press F to fly.'; return; }
      state.leaping = false;
    }
    if (state.mode === 'fly') {
      const p = state.position;
      if (floorBelow(p.x, p.z, p.y) === null && !overDeck(p)) {
        status.textContent = 'Fly over land or the boat, then press F to land.';
        return;
      }
      state.mode = 'air';
      state.velocity.set(state.velocity.x * .3, 0, state.velocity.z * .3);
      setForm(false);
      status.textContent = 'Back as the boatman.';
      return;
    }
    state.mode = 'fly';
    state.velocity.set(0, 2 * S, 0);
    state.position.y += .6 * S;
    setForm(true);
    status.textContent = 'Swallow mode. WASD to fly, Space to rise, C to descend, Shift to sprint, F to land.';
  }
  function overDeck(p) {
    boat.updateMatrixWorld(true);
    const local = boat.worldToLocal(tmp2.copy(p));
    return Math.abs(local.x) < HULL.width && Math.abs(local.z) < HULL.length;
  }
  // 'man' | 'bird' | 'fish' (true / false are the old swallow / boatman flags).
  function setForm(form) {
    if (form === true) form = 'bird';
    if (form === false) form = 'man';
    model.visible = form === 'man';
    bird.root.visible = form === 'bird';
    fish.root.visible = form === 'fish';
    if (form !== 'man') { state.flip = 0; resetFlip(); }
  }
  function resetFlip() { model.rotation.x = 0; model.position.set(0, 0, 0); }

  // ------------------------------------------------------------ koi (锦鲤)
  function toggleFish() {
    if (!world.bed) return;
    const p = state.position;
    if (state.mode === 'boat') { status.textContent = 'Disembark, then press G to dive.'; return; }
    if (state.mode === 'swim') {
      // Climb out on the nearest street within 3 m, preferring the way the fish faces.
      let best = null;
      for (let k = 0; k < 16; k++) {
        const a = state.facing + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8;
        for (const r of [1, 1.6, 2.2, 3]) {
          const x = p.x + Math.sin(a) * r * S, z = p.z + Math.cos(a) * r * S;
          const h = streetAt(x, z);
          if (h !== null && h - waterY < 2.6 * S) { best = { x, z, h }; break; }
        }
        if (best) break;
      }
      if (!best) { status.textContent = 'Swim to the bank or steps and press G to exit.'; return; }
      state.leaping = false;
      setForm('man');
      putAshore(best.x, best.h, best.z);
      state.events.surface++;
      status.textContent = 'Back ashore as the boatman.';
      return;
    }
    if (state.mode === 'fly') {
      if (!world.water(p.x, p.z, 0) || floorBelow(p.x, p.z, p.y) !== null) { status.textContent = 'Fly over the canal, then press G to dive.'; return; }
      state.mode = 'air';
      state.diving = true;
      state.diveTarget = { x: p.x, z: p.z };
      setForm('man');
      state.velocity.set(state.velocity.x * .3, -2 * S, state.velocity.z * .3);
      return;
    }
    // On land: dive toward the nearest water within 3.5 m, preferring the way the player faces.
    let target = null;
    for (const r of [.6, 1.2, 1.8, 2.5, 3.5, 4.5]) {
      for (let k = 0; k < 16 && !target; k++) {
        const a = state.facing + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8;
        const x = p.x + Math.sin(a) * r * S, z = p.z + Math.cos(a) * r * S;
        // Open water: this spot and the next 1.6 m beyond it (not a speck under the steps).
        const ax = Math.sin(a) * S, az = Math.cos(a) * S;
        if (world.water(x, z, 0) && world.water(x + ax * .8, z + az * .8, 0) && world.water(x + ax * 1.6, z + az * 1.6, 0)) {
          target = { x: x + ax * .8, z: z + az * .8, a };
        }
      }
      if (target) break;
    }
    if (!target) { status.textContent = 'Walk to the canal and press G to dive.'; return; }
    // An arc from here to just below the surface over 0.7 s.
    const t = .7, entry = waterY - .3 * S;
    state.velocity.set((target.x - p.x) / t, (entry - p.y + .5 * G * t * t) / t, (target.z - p.z) / t);
    state.facing = target.a;
    state.mode = 'air';
    state.diving = true;
    state.diveTarget = target;
    state.airJumps = AIR_JUMP_M.length;
    status.textContent = 'Splash!';
  }
  function enterWater(p) {
    state.mode = 'swim';
    state.diving = false;
    state.leaping = false;
    p.y = waterY - .35 * S;
    state.velocity.multiplyScalar(.35);
    state.velocity.y = Math.min(state.velocity.y, -1 * S);
    setForm('fish');
    state.events.dive++;
    status.textContent = 'Koi mode. WASD to swim, Shift to sprint, Space to rise, C to dive. Shift + Space to leap. G to exit near shore.';
  }
  function swim(dt) {
    const v = state.velocity, p = state.position;
    const surface = waterY - .14 * S;
    if (state.leaping) {
      // Out of the water: a ballistic arc, nose following the path, back in with a splash.
      v.y -= G * dt;
      p.addScaledVector(v, dt);
      fish.setPitch(-Math.atan2(v.y, Math.hypot(v.x, v.z) + 1e-3));
      fish.update(dt, .6, state.turnRate, 0);
      fish.setPitch(-Math.atan2(v.y, Math.hypot(v.x, v.z) + 1e-3));
      if (!world.water(p.x, p.z, 0)) { v.x *= -.3; v.z *= -.3; }
      if (p.y < surface && v.y < 0) { state.leaping = false; p.y = surface; v.y *= .4; state.events.dive++; }
      return;
    }
    const dir = heading(tmp3);
    const fast = boost();
    const speed = (fast ? SWIM_FAST_MPS : SWIM_MPS) * S;
    const climb = ((keys.has('Space') ? 1 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 1 : 0)) * SWIM_CLIMB_MPS * S * (fast ? 1.8 : 1);
    const k = 1 - Math.exp(-2.2 * dt);
    v.x += ((dir ? dir.x * speed : 0) - v.x) * k;
    v.z += ((dir ? dir.z * speed : 0) - v.z) * k;
    v.y += (climb - v.y) * (1 - Math.exp(-3 * dt));
    if (dir) face(dir, dt, 5); else state.turnRate *= Math.exp(-4 * dt);
    // Stay in the canal: slide along the bank instead of passing it.
    const nx = p.x + v.x * dt, nz = p.z + v.z * dt;
    // Outside the mask (e.g. dropped in by the swallow beside a pier) the fish may swim free.
    if (world.water(nx, nz, 0) || !world.water(p.x, p.z, 0)) { p.x = nx; p.z = nz; }
    else if (world.water(nx, p.z, 0)) { p.x = nx; v.z *= .5; }
    else if (world.water(p.x, nz, 0)) { p.z = nz; v.x *= .5; }
    else { v.x *= .3; v.z *= .3; }
    p.y += v.y * dt;
    const bed = world.bed(p.x, p.z) + .22 * S;
    if (p.y < bed) { p.y = bed; v.y = Math.max(v.y, 0); }
    if (p.y > surface) {
      // A fast rise breaks the surface: leap.
      if (v.y > LEAP_MPS * S * .55 && fast) {
        state.leaping = true;
        v.y = LEAP_MPS * S * 1.6;
        state.events.leap++;
      } else { p.y = surface; v.y = Math.min(v.y, 0); }
    }
    const effort = T.MathUtils.clamp(Math.hypot(v.x, v.z) / (SWIM_FAST_MPS * S) * 1.2 + Math.abs(v.y) / (SWIM_CLIMB_MPS * S) * .2, 0, 1);
    state.flyEffort = effort;
    fish.update(dt, effort, state.turnRate, v.y / S);
  }
  function fly(dt) {
    const v = state.velocity;
    const dir = heading(tmp3);
    const fast = boost();
    const speed = (fast ? FLY_FAST_MPS : FLY_MPS) * S;
    const climb = ((keys.has('Space') ? 1 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 1 : 0)) * CLIMB_MPS * S * (fast ? 2 : 1);
    const k = 1 - Math.exp(-2.5 * dt);
    v.x += ((dir ? dir.x * speed : 0) - v.x) * k;
    v.z += ((dir ? dir.z * speed : 0) - v.z) * k;
    v.y += (climb - v.y) * k;
    if (dir) face(dir, dt, 4); else state.turnRate *= Math.exp(-4 * dt);
    const p = state.position;
    tmp2.copy(v).multiplyScalar(dt);
    const len = tmp2.length();
    if (len > 1e-6 && cast(tmp.copy(p).setY(p.y + .15 * S), tmp2.clone().normalize(), len + .35 * S)) {
      v.multiplyScalar(-.15);
    } else p.add(tmp2);
    // Stay above roofs, streets and the water, below the ceiling.
    const floor = floorBelow(p.x, p.z, p.y);
    const minY = Math.max(floor ?? waterY, waterY) + .35 * S;
    if (p.y < minY) { p.y = minY; v.y = Math.max(v.y, 0); }
    p.y = Math.min(p.y, waterY + FLY_CEILING_M * S);
    const effort = T.MathUtils.clamp(.25 + .5 * Math.hypot(v.x, v.z) / (FLY_FAST_MPS * S) + Math.max(0, v.y) / (CLIMB_MPS * S) * .6 - Math.max(0, -v.y) / (CLIMB_MPS * S) * .3, 0, 1);
    state.flyEffort = effort;
    bird.update(dt, effort, state.turnRate, v.y / S);
  }

  // ------------------------------------------------------------ rowing
  // Bow, stern and both beams must stay on navigable water.
  function hullFits(x, z, yaw) {
    const { width, length } = world.boatHalf;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.6, .8], [.6, -.8], [-.6, .8], [-.6, -.8]]) {
      const px = x + fx * a * length + fz * b * width;
      const pz = z + fz * a * length - fx * b * width;
      if (!world.water(px, pz, a === 0 ? 0 : width * .5)) return false;
    }
    return true;
  }
  function row(dt) {
    const [f, s] = axis();
    const b = state.boat;
    const top = world.boatSpeed;
    b.speed += (f * top * .58 - b.speed * .45) * dt;
    b.speed = T.MathUtils.clamp(b.speed, -top * .37, top);
    b.turn += (-s * (.35 + Math.abs(b.speed / top) * .48) - b.turn) * Math.min(1, 2.5 * dt);
    const yaw = b.yaw + b.turn * dt;
    if (world.current) world.current(b.x, b.z, flow); else flow.set(0, 0);
    const dx = (-Math.sin(yaw) * b.speed + flow.x * .55) * dt;
    const dz = (-Math.cos(yaw) * b.speed + flow.y * .55) * dt;
    // A boat moored against the bank starts outside the clearance; let it pull away.
    if (!hullFits(b.x, b.z, b.yaw) || hullFits(b.x + dx, b.z + dz, yaw)) { b.x += dx; b.z += dz; b.yaw = yaw; }
    else if (hullFits(b.x + dx, b.z, yaw)) { b.x += dx; b.yaw = yaw; b.speed *= .9; }
    else if (hullFits(b.x, b.z + dz, yaw)) { b.z += dz; b.yaw = yaw; b.speed *= .9; }
    else if (hullFits(b.x, b.z, yaw)) { b.yaw = yaw; b.speed *= .5; }
    else b.speed *= .5;
    setGait('row', dt, .45 + Math.abs(f) * .75 + Math.abs(s) * .3);
    return { x: b.x, z: b.z, yaw: b.yaw, speed: b.speed };
  }
  // Aim the 橹 so its handle sits between the hands (runs after the boat pose is set).
  function gripOar() {
    if (!oar || !hands[0] || !hands[1]) return;
    root.updateWorldMatrix(true, true);
    const grip = hands[0].getWorldPosition(tmp).add(hands[1].getWorldPosition(tmp2)).multiplyScalar(.5);
    boat.worldToLocal(grip);
    const parent = oar.object.parent;
    if (parent !== boat) { boat.localToWorld(grip); parent.worldToLocal(grip); }
    const axisToBlade = tmp2.copy(oarPin).sub(grip).normalize();
    oar.object.quaternion.setFromUnitVectors(xAxis, axisToBlade);
    oar.object.position.copy(grip).addScaledVector(axisToBlade, oar.grip);
  }

  function setGait(name, dt, rate = 1) {
    const k = 1 - Math.exp(-8 * dt);
    for (const key of Object.keys(weights)) {
      weights[key] += ((key === name ? 1 : 0) - weights[key]) * k;
      actions[key].setEffectiveWeight(weights[key]);
    }
    actions.row.timeScale = name === 'row' ? rate : 1;
  }

  // ------------------------------------------------------------ camera
  const aim = new T.Vector3();
  const eye = new T.Vector3();
  function frame(dt) {
    if (state.mode === 'boat') gripOar();
    const swimming = state.mode === 'swim';
    const flying = state.mode === 'fly' || swimming;
    // Somersault on the third jump: turn the model about its middle.
    if (state.flip > 0) {
      state.flip = Math.max(0, state.flip - dt);
      if (state.mode !== 'air') state.flip = 0;
      const t = 1 - state.flip / FLIP_S, a = -Math.PI * 2 * (t * t * (3 - 2 * t)), c = .95 * S;
      model.rotation.x = a;
      model.position.set(0, c - c * Math.cos(a), -c * Math.sin(a));
      if (state.flip === 0) resetFlip();
    }
    puffAge += dt;
    puff.visible = puffAge < .45;
    if (puff.visible) { puff.scale.setScalar((1 + puffAge * 5) * S); puff.material.opacity = .6 * (1 - puffAge / .45); }
    root.updateWorldMatrix(true, false);
    root.getWorldPosition(aim);
    aim.y += (flying ? .25 : HEAD_M) * S;
    const cp = Math.cos(state.pitch);
    tmp2.set(Math.sin(state.yaw) * cp, Math.sin(state.pitch), Math.cos(state.yaw) * cp);
    const distance = swimming ? state.swimDistance : flying ? state.flyDistance : state.distance;
    const hit = cast(aim, tmp2, distance + .1 * S);
    const want = hit ? Math.max(.6 * S, hit.distance - .2 * S) : distance;
    state.camDistance += (want - state.camDistance) * (want < state.camDistance ? 1 : 1 - Math.exp(-4 * dt));
    eye.copy(aim).addScaledVector(tmp2, state.camDistance);
    // Swimming: the camera stays over the canal (never inside the bank) and above the riverbed.
    if (swimming && world.bed) {
      let d = state.camDistance;
      while (d > .6 * S && !world.water(eye.x, eye.z, 0)) { d *= .8; eye.copy(aim).addScaledVector(tmp2, d); }
      if (d < state.camDistance) state.camDistance = d;
      const bedY = world.bed(eye.x, eye.z) + .3 * S;
      if (eye.y < bedY) eye.y = bedY;
    }
    camera.position.copy(eye);
    camera.fov += ((flying ? 58 : 50) - camera.fov) * (1 - Math.exp(-4 * dt));
    camera.far = Math.max(camera.far, 400 * S);
    camera.updateProjectionMatrix();
    // Look a little past the player so it sits in the lower part of the frame.
    const lift = flying ? .1 : (initialView?.lift ?? .35);
    camera.lookAt(aim.x - tmp2.x * .8 * S, aim.y + lift * S, aim.z - tmp2.z * .8 * S);
  }

  return {
    get active() { return state.active; },
    get aboard() { return state.mode === 'boat'; },
    get mode() { return state.mode; },
    get position() { return state.position; },
    // For the sound: gait weights, animation phases (0…1), speeds and event counters.
    get sound() {
      const phase = (a) => a.getClip().duration ? (a.time % a.getClip().duration) / a.getClip().duration : 0;
      return { mode: state.mode, walk: weights.walk, run: weights.run, row: weights.row,
        walkPhase: phase(actions.walk), runPhase: phase(actions.run), rowPhase: phase(actions.row),
        boatSpeed: state.boat.speed, flySpeed: Math.hypot(state.velocity.x, state.velocity.z) / S,
        flyEffort: state.flyEffort, events: state.events, leaping: state.leaping };
    },
    get moving() {
      return state.mode !== 'ground' || (weights.walk + weights.run > .1) || Math.abs(state.boat.speed) > .05;
    },
    start() {
      if (state.active) return;
      state.active = true;
      root.visible = true;
      if (state.mode !== 'boat') spawn();
      status.textContent = 'The boat is moored ahead. Walk closer and press E.';
    },
    stop() {
      state.active = false;
      root.visible = false;
      keys.clear();
      setForm(false);
      if (state.mode === 'boat' || state.mode === 'swim') putAshore(state.lastSafe.x, state.lastSafe.y, state.lastSafe.z);
      state.mode = 'ground';
    },
    // Runs before the boat update; returns the boat pose to drive, or null.
    update(dt) {
      if (!state.active) return null;
      mixer.update(dt);
      if (state.mode === 'boat') return row(dt);
      if (state.mode === 'fly') fly(dt);
      else if (state.mode === 'swim') swim(dt);
      else if (state.mode === 'air') air(dt);
      else walk(dt);
      if (state.mode !== 'boat') {
        root.position.copy(state.position);
        root.rotation.y = state.facing;
      }
      return null;
    },
    frame,
  };
}
function wrap(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
