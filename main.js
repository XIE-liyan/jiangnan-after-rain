import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildTown } from './town.js';
import { loadSurfaceDetails, overcastSky, setSurfaceMoisture } from './materials.js';
import { animateCanalLife } from './canal-life.js';
import { dressNeighborhood, loadTownPaving } from './streets.js';
import { dressEvening, exhibitFloor } from './evening.js';
import { dressQuay, distantStreet } from './river-details.js';
import { createWeatherEffects, weatherCycle, weatherLabels, periodLabels } from './weather.js';
import { viewpoints, viewFrame } from './viewpoints.js';
import { sailing } from './sailing.js';
import { riverAudio } from './audio.js';
import { loadCraft } from './craft-assets.js';
import { loadTownModels, modelNames } from './town-models.js';
import { setWind } from './foliage-motion.js';
import { bankEdge, teaDrain } from './river-field.js';
import './style.css';

const viewport = document.querySelector('#viewport');
const notice = document.querySelector('#notice');
const status = document.querySelector('#interaction-status');
const label = document.querySelector('#scene-label');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const query = new URLSearchParams(location.search);
const clean = query.has('clean');
const still = clean && !query.has('motion');
const comparingBoat = query.get('boat') === 'compare';
const viewButtons = [...document.querySelectorAll('[data-view]')];
const weatherButtons = [...document.querySelectorAll('[data-weather]')];
const periodButtons = [...document.querySelectorAll('[data-period]')];
const lampButtons = [...document.querySelectorAll('[data-lamp]')];
const shadeButton = document.querySelector('#tea-shade');
const soundButton = document.querySelector('#sound');
const uiButton = document.querySelector('#toggle-ui');
const sailButton = document.querySelector('#sail');
const splashButton = document.querySelector('#touch-water');
const playButton = document.querySelector('#play');
const playHint = document.querySelector('#play-hint');
const playMessage = document.querySelector('#play-msg');

const initialWeather = Object.hasOwn(weatherLabels, query.get('weather')) ? query.get('weather')
  : query.get('light') === 'evening' ? 'clear' : 'rain';
const initialPeriod = Object.hasOwn(periodLabels, query.get('period')) ? query.get('period')
  : query.get('light') === 'evening' ? 'night' : 'dusk';
const initialView = Object.hasOwn(viewpoints, query.get('view')) ? query.get('view') : 'bridge';

viewport.classList.toggle('clean', clean);

function pressed(buttons, key, active) {
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset[key] === active));
}

async function start() {
  const compact = matchMedia('(max-width: 670px)').matches;
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.28 : 1.55));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.domElement.setAttribute('aria-label', 'Jiangnan canal street. Drag to look around and click water to make a ripple.');
  viewport.prepend(renderer.domElement);
  await Promise.all([
    loadSurfaceDetails(renderer.capabilities.getMaxAnisotropy()),
    loadCraft(),
    loadTownModels(),
    loadTownPaving(renderer.capabilities.getMaxAnisotropy()),
  ]);

  const scene = new T.Scene();
  scene.background = new T.Color(0x44515d);
  scene.fog = new T.Fog(0x86939a, 14, 61);
  const sky = new T.HemisphereLight(0xbacdda, 0x9a7764, 1.3);
  const sun = new T.DirectionalLight(0xffdfab, 1.45);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(compact ? 1024 : 2048);
  sun.shadow.radius = 2.2;
  Object.assign(sun.shadow.camera, { left:-25, right:25, top:25, bottom:-25, near:1, far:79 });
  sun.shadow.normalBias = .051;
  sun.shadow.bias = -.00038;
  const rim = new T.DirectionalLight(0x9fbedf, .67);
  rim.position.set(10, 10, -12);
  scene.add(sky, sun, rim, exhibitFloor());
  const town = buildTown(scene);
  viewport.dataset.watersideHouse = 'ready';
  viewport.dataset.townModels = String(modelNames.length);
  const canal = town.water;
  const waterUniforms = canal.material.uniforms;
  waterUniforms.wildlife.value = 1;
  canal.getRenderTarget().setSize(compact ? 560 : 896, compact ? 420 : 672);

  const animateEvening = dressEvening(scene);
  let rippleCursor=0;
  function emitRipple(x,z,time,strength) {
    const ripple = waterUniforms.disturbances.value[rippleCursor++%waterUniforms.disturbances.value.length];
    ripple.set(x,z,time,strength);
  }
  const canalLife = animateCanalLife(scene,canal.position.y,town.willows[0],emitRipple);
  const animateNeighborhood = dressNeighborhood(scene,bankEdge,.915);
  const { lamps, steam, shadePoint, updateShade } = dressQuay(scene, town.boat);
  const background = distantStreet(scene);
  const voyage = sailing(scene, town.boat, canal.position.y);
  let pilot = null;
  {
    const panel = document.querySelector('#boat-comparison');
    const variants = [...panel.querySelectorAll('[data-boat-model]')];
    try {
      const { boatPilot } = await import('./boat-pilot.js');
      pilot = await boatPilot(town.boat, lamps.boat, voyage.visualRig, renderer.shadowMap);
      function selectBoat(name) {
        pilot.setEnabled(name === 'blender');
        pressed(variants,'boatModel',name);
        viewport.dataset.boatModel = name;
      }
      for (const button of variants) button.addEventListener('click', () => selectBoat(button.dataset.boatModel));
      viewport.dataset.townModels = String(modelNames.length+1);
      selectBoat(comparingBoat && query.get('variant') === 'original' ? 'original' : 'blender');
      panel.hidden = !comparingBoat;
    } catch (error) {
      console.error(error);
      viewport.dataset.boatModel = 'unavailable';
      status.textContent = 'Could not load the detailed boat. Showing the original.';
    }
  }
  const atmosphere = overcastSky(true);
  scene.add(atmosphere);
  const animateWeather = createWeatherEffects(scene, compact, canal.position.y, town.roofCover, town.boat, emitRipple);
  const weather = weatherCycle(initialWeather, initialPeriod);
  const audio = riverAudio();

  const camera = new T.PerspectiveCamera(44, 1, .045, 180);
  camera.layers.enable(1);
  canal.getReflectionCamera(camera).layers.disable(1);
  const renderReflection = canal.onBeforeRender;
  const reflectedView = new T.Matrix4();
  const reflectedProjection = new T.Matrix4();
  let skipReflection = false;
  canal.onBeforeRender = function (renderer, scene, view) {
    const moved = !reflectedView.equals(view.matrixWorld) || !reflectedProjection.equals(view.projectionMatrix);
    if (!still && !moved && skipReflection) {
      skipReflection = false;
      return;
    }
    renderReflection.call(this, renderer, scene, view);
    reflectedView.copy(view.matrixWorld);
    reflectedProjection.copy(view.projectionMatrix);
    skipReflection = true;
  };
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.rotateSpeed = .52;
  controls.zoomSpeed = .70;

  let currentView = initialView;
  let flight = null;
  let interacted = false;
  let following = false;
  let returnView = initialView;
  let index = 0;
  let seconds = 0;
  let prev = 0;
  let first = true;
  let lastShadow = 0;
  const lastSun = new T.Vector3(100,0,0);
  const sailEye = new T.Vector3();
  const sailAim = new T.Vector3();
  const shot = new T.Vector3();
  const behind = new T.Vector3();
  const foreground = new T.Color();
  const riverDay = new T.Color(0x506d5e);
  const riverNight = new T.Color(0x244249);
  const riverRain = new T.Color(0x2d4e47);
  const river = new T.Color();
  const lampOverrides = { tea:null, bridge:null, boat:null };
  let shadeOverride = null;
  const lampMeshes = [];
  scene.traverse((object) => { if (object.userData.lamp) lampMeshes.push(object); });

  function lampLevel(name) {
    const override = lampOverrides[name];
    if (override !== null) return Number(override);
    if (name === 'boat') return weather.state.lamps * (following ? .86 : .40);
    return weather.state.lamps;
  }
  function refreshLamps() {
    for (const button of lampButtons) {
      button.setAttribute('aria-pressed', String(lampLevel(button.dataset.lamp) > .52));
    }
  }
  function toggleLamp(name) {
    lampOverrides[name] = !(lampLevel(name) > .52);
    refreshLamps();
    status.textContent = `${lampButtons.find((button) => button.dataset.lamp === name).textContent}${lampOverrides[name] ? ' on' : ' off'}`;
  }
  function refreshEnvironmentUI() {
    pressed(weatherButtons, 'weather', weather.weather);
    pressed(periodButtons, 'period', weather.period);
    viewport.dataset.weather = weather.weather;
    viewport.dataset.period = weather.period;
    label.textContent = `${periodLabels[weather.period]} · ${weatherLabels[weather.weather]}`;
  }

  function settle(frame) {
    Object.assign(controls, frame.limits);
    controls.target.copy(frame.target);
    camera.position.copy(frame.position);
    camera.fov = frame.fov;
    camera.updateProjectionMatrix();
    controls.enabled = true;
    controls.update();
    viewport.dataset.camera = 'ready';
  }
  function selectView(view, animate = true) {
    currentView = view;
    viewport.dataset.view = view;
    pressed(viewButtons, 'view', view);
    const end = viewFrame(view, camera.aspect);
    if (comparingBoat && view === 'boat') {
      end.position.sub(end.target).multiplyScalar(camera.aspect < .86 ? 1.29 : 1.15).add(end.target);
    }
    interacted = false;
    flight = null;
    if (!animate || reducedMotion.matches) {
      settle(end);
      return;
    }
    controls.enabled = false;
    viewport.dataset.camera = 'moving';
    flight = {
      eye: camera.position.clone(), aim: controls.target.clone(),
      fromFov: camera.fov, end, started: performance.now(),
    };
  }
  function setFollowing(active) {
    following = active;
    sailButton.textContent = active ? 'Return to shore' : 'Ride the boat';
    sailButton.setAttribute('aria-pressed', String(active));
    viewport.dataset.sailing = active ? 'aboard' : 'ashore';
  }
  let player = null;
  let loadingPlayer = false;
  async function togglePlayer() {
    if (player?.active) {
      player.stop();
      voyage.drive(null);
      pilot?.setCrew(true);
      viewport.dataset.player = 'off';
      playButton.setAttribute('aria-pressed','false');
      playHint.hidden = true;
      selectView(returnView);
      return;
    }
    if (loadingPlayer) return;
    loadingPlayer = true;
    try {
      if (!player) {
        status.textContent = 'Loading the boatman…';
        const { createPlayer } = await import('./player.js');
        player = await createPlayer({ scene, camera, dom: renderer.domElement, boat: town.boat,
          exclude: [canal, atmosphere, background.group], oar: { object: voyage.visualRig.oar, grip: .25 }, status: {
            set textContent(text) { status.textContent = text; playMessage.textContent = text; } } });
      }
    } catch (error) {
      console.error(error);
      status.textContent = 'Could not load the boatman.';
      return;
    } finally {
      loadingPlayer = false;
    }
    if (following) setFollowing(false);
    returnView = currentView;
    flight = null;
    controls.enabled = false;
    pilot?.setCrew(false);
    player.start();
    viewport.dataset.player = 'on';
    viewport.dataset.view = 'player';
    pressed(viewButtons, 'view', null);
    playButton.setAttribute('aria-pressed','true');
    playHint.hidden = false;
  }
  function board() {
    if (player?.active) return;
    if (following) {
      setFollowing(false);
      selectView(returnView);
      return;
    }
    returnView = currentView;
    voyage.depart(seconds);
    setFollowing(true);
    viewport.dataset.view = 'sailing';
    pressed(viewButtons, 'view', null);
    controls.enabled = false;
    flight = null;
    status.textContent = 'The boat is casting off.';
  }

  function resize() {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (!following && !interacted && !player?.active) selectView(currentView, false);
  }
  function syncHotspots() {
    if (clean) return;
    const eligible = {
      tea: currentView === 'bridge' || currentView === 'tea',
      bridge: currentView === 'bridge' || currentView === 'water',
      boat: currentView === 'boat' || following,
    };
    function place(button, point, available) {
      behind.copy(point).applyMatrix4(camera.matrixWorldInverse);
      shot.copy(point).project(camera);
      const visible = available && behind.z < -.16 && shot.z > -1 && shot.z < 1
        && Math.abs(shot.x) < .89 && shot.y > -.63 && shot.y < .73;
      button.hidden = !visible;
      if (!visible) return;
      button.style.left = `${(shot.x * .5 + .5) * 100}%`;
      button.style.top = `${(1 - (shot.y * .5 + .5)) * 100 - 1.3}%`;
    }
    for (const button of lampButtons) {
      const name = button.dataset.lamp;
      place(button,lamps[name].point(),eligible[name]);
    }
    place(shadeButton,shadePoint,currentView==='tea'&&!following);
  }

  function shadeAmount() {
    return shadeOverride ?? T.MathUtils.clamp(.83-.82*weather.state.rain-.43*weather.state.mist,0,1);
  }

  function syncShadeButton(open) {
    const state = String(open);
    if(shadeButton.getAttribute('aria-pressed')===state) return;
    shadeButton.setAttribute('aria-pressed',state);
    shadeButton.textContent=open?'Lower the blind':'Raise the blind';
  }

  function applySplash(point) {
    if (still) return;
    emitRipple(point.x,point.z,seconds,1.35);
    index++;
    const reacted = canalLife.disturb(point, seconds);
    viewport.dataset.splash = String(index);
    viewport.dataset.fishReaction = String(reacted);
    audio.splash();
    const drainNearby=weather.state.moisture>.38 && Math.hypot(
      point.x-bankEdge(-1,teaDrain.z),point.z-teaDrain.z)<.96;
    status.textContent = reacted > 0 ? 'A ripple scatters the fish.'
      : drainNearby ? 'Ripples meet the runoff.' : 'A ripple spreads.';
  }

  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (event) => {
    down = event.isPrimary && event.button === 0 ? { x:event.clientX, y:event.clientY } : null;
  });
  renderer.domElement.addEventListener('pointercancel', () => { down = null; });
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (!down || Math.hypot(event.clientX-down.x,event.clientY-down.y) > 7 || flight) {
      down = null;
      return;
    }
    down = null;
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX-bounds.left)/bounds.width*2-1, 1-(event.clientY-bounds.top)/bounds.height*2);
    ray.setFromCamera(pointer,camera);
    const waterHit = ray.intersectObject(canal,false)[0];
    const lampHit = ray.intersectObjects(lampMeshes,false)[0];
    if (lampHit && (!waterHit || lampHit.distance < waterHit.distance)) {
      toggleLamp(lampHit.object.userData.lamp);
      return;
    }
    const boatHit = !following ? ray.intersectObject(town.boat,true)[0] : null;
    if (boatHit && (!waterHit || boatHit.distance < waterHit.distance)) {
      board();
      return;
    }
    if (!waterHit || currentView === 'overview') return;
    // A bank or masonry hit closer than the water blocks the click.
    const blocker = ray.intersectObjects(scene.children,true).find((hit) =>
      hit.distance < waterHit.distance - .04 && hit.object.isMesh && hit.object.visible
      && !hit.object.material?.transparent && hit.object !== atmosphere);
    if (!blocker) applySplash(waterHit.point);
  });

  for (const button of viewButtons) button.addEventListener('click', () => {
    if (player?.active) togglePlayer();
    setFollowing(false);
    selectView(button.dataset.view);
  });
  for (const button of weatherButtons) button.addEventListener('click', () => {
    weather.chooseWeather(button.dataset.weather, reducedMotion.matches);
    refreshEnvironmentUI();
  });
  for (const button of periodButtons) button.addEventListener('click', () => {
    weather.choosePeriod(button.dataset.period);
    refreshEnvironmentUI();
  });
  for (const button of lampButtons) button.addEventListener('click', () => toggleLamp(button.dataset.lamp));
  shadeButton.addEventListener('click', () => {
    shadeOverride = Number(shadeAmount() <= .5);
    status.textContent = shadeOverride ? 'The teahouse blind is raised.' : 'The teahouse blind is lowered.';
  });
  sailButton.addEventListener('click', board);
  playButton.addEventListener('click', () => { playButton.blur(); togglePlayer(); });
  addEventListener('keydown', (event) => { if (event.code === 'Escape' && player?.active) togglePlayer(); });
  if (query.has('play')) togglePlayer();
  splashButton.addEventListener('click', () => {
    if (currentView !== 'water' && currentView !== 'boat' && !following) {
      selectView('water');
      window.setTimeout(() => {
        if (currentView === 'water' && !following) applySplash({ x:1.26,z:6.29 });
      }, reducedMotion.matches ? 0 : 980);
      return;
    }
    applySplash({ x:1.26, z:6.29 });
  });
  uiButton.addEventListener('click', () => {
    const immersive = viewport.classList.toggle('immersive');
    uiButton.setAttribute('aria-pressed', String(immersive));
    uiButton.textContent = immersive ? 'Show controls' : 'Hide controls';
  });
  soundButton.addEventListener('click', async () => {
    try {
      const enabled = await audio.toggle();
      soundButton.setAttribute('aria-pressed', String(enabled));
      soundButton.textContent = enabled ? 'Mute' : 'Sound';
    } catch {
      status.textContent = 'This browser could not start ambient sound.';
    }
  });
  controls.addEventListener('start', () => { interacted = true; });
  new ResizeObserver(resize).observe(viewport);
  refreshEnvironmentUI();
  resize();

  renderer.setAnimationLoop((time) => {
    const elapsed = prev ? Math.min(.5, (time - prev) / 1000) : .016;
    const delta = Math.min(.15, elapsed);
    prev = time;
    if (!still) seconds += elapsed;
    weather.update(elapsed, first || reducedMotion.matches);
    const state = weather.state;
    const light = weather.environment;
    const visibleView = following ? 'sailing' : currentView;
    const overhead = visibleView === 'overview';
    viewport.dataset.weatherMotion = state.reveal > .04 ? 'clearing'
      : state.rain > .06 ? 'raining' : state.mist > .60 ? 'foggy' : 'clear';
    atmosphere.visible = !overhead;
    background.group.visible = !overhead;
    background.setLight(state.lamps);
    scene.background.copy(overhead ? foreground.setHex(0x0a1018) : weather.outputSky);
    scene.fog.color.copy(weather.outputSky);
    scene.fog.near = overhead ? 41 : 9.5 - state.mist * 6.9;
    scene.fog.far = overhead ? 104 : 69 - 37*state.mist - 8*state.rain;
    const skyUniforms = atmosphere.material.uniforms;
    skyUniforms.horizon.value.copy(weather.outputSky);
    skyUniforms.blue.value.copy(light.zenith);
    skyUniforms.cloudCover.value = state.cloud;
    skyUniforms.clock.value = seconds;
    skyUniforms.clearing.value = state.reveal;
    sky.intensity = light.ambient * (.98 - state.cloud*.19) + state.reveal*.11;
    sky.color.copy(foreground.setHex(0xd6e9f4).lerp(light.zenith,.23));
    sun.color.copy(light.sunColor);
    sun.intensity = light.sun * (.97 - state.cloud*.60) + state.reveal*.22;
    sun.position.copy(light.position);
    if (first || ((time-lastShadow) > 180 && sun.position.distanceToSquared(lastSun) > .22)
      || ((voyage.active || player?.moving) && time-lastShadow>(player?.active ? 160 : 520))) {
      renderer.shadowMap.needsUpdate = true;
      lastShadow = time;
      lastSun.copy(sun.position);
    }
    rim.intensity = .53 + .34*state.lamps;
    setSurfaceMoisture(state.moisture);
    town.wetStreets(state.moisture);
    town.wetMoss(state.moisture);
    setWind(seconds,state);
    waterUniforms.time.value = seconds;
    waterUniforms.exhibit.value = Number(overhead);
    waterUniforms.rain.value = state.rain;
    waterUniforms.haze.value = state.mist;
    waterUniforms.glint.value = (1 - state.cloud)*(.94-.70*state.lamps) + state.reveal*.73;
    waterUniforms.sunPoint.value.copy(sun.position);
    waterUniforms.sunTint.value.copy(sun.color);
    river.copy(riverDay).lerp(riverNight,state.lamps*.74).lerp(riverRain,state.rain*.23);
    waterUniforms.color.value.copy(river);
    town.setWindowLight(state.lamps);
    town.wetWatersideHouse(state.moisture);
    for (const [name,lamp] of Object.entries(lamps)) lamp.update(lampLevel(name),seconds,first ? 10 : delta);
    refreshLamps();

    if (player?.active) voyage.drive(player.update(delta));
    voyage.update(seconds);
    pilot?.update(state.moisture);
    if (following && !voyage.active) {
      setFollowing(false);
      selectView(returnView);
    }
    if (player?.active) {
      player.frame(delta);
    } else if (following) {
      voyage.frame(sailEye,sailAim);
      const a = 1 - Math.exp(-3.8 * delta);
      camera.position.lerp(sailEye,a);
      controls.target.lerp(sailAim,a);
      camera.fov = T.MathUtils.damp(camera.fov, camera.aspect < .86 ? 68 : 47, 3.8, delta);
      camera.updateProjectionMatrix();
      camera.lookAt(controls.target);
    } else if (flight) {
      const t = Math.min(1,(time-flight.started)/940);
      const ease = t*t*(3-2*t);
      camera.position.lerpVectors(flight.eye,flight.end.position,ease);
      camera.position.y += Math.sin(t * Math.PI) * 1.17;
      controls.target.lerpVectors(flight.aim,flight.end.target,ease);
      camera.fov = T.MathUtils.lerp(flight.fromFov,flight.end.fov,ease);
      camera.updateProjectionMatrix();
      camera.lookAt(controls.target);
      if (t >= 1) {
        settle(flight.end);
        flight = null;
      }
    } else {
      controls.update();
    }

    animateEvening(seconds,state);
    canalLife.update(seconds,state,still ? 0 : delta);
    town.updateAssets(seconds,state);
    animateNeighborhood(seconds,state,delta);
    const shade = shadeAmount();
    updateShade(shade,delta,seconds,first||reducedMotion.matches);
    syncShadeButton(shade>.5);
    steam(seconds);
    animateWeather(seconds,state,weather.period);
    town.willows.forEach((willow,i) => {
      willow.rotation.z = Math.sin(seconds*1.13+i*.71) * (.0026+state.rain*.0038);
    });
    audio.update(state,camera.position,voyage.active && voyage.progress>.03,seconds);
    renderer.render(scene,camera);
    syncHotspots();
    first = false;
  });
}

start().catch((error) => {
  console.error(error);
  notice.textContent = 'The 3D scene could not start. Reload or use a browser with WebGL 2.';
  notice.hidden = false;
});
