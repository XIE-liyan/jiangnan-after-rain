// Sky, time of day and rain for the 环河街镇 play test (metres, water at y = 0).
// One dome shader draws the gradient, sun, moon, stars and clouds; the same dome is rendered
// into a PMREM so water and wet stone reflect the current sky. Rain is a box of streaks that
// follows the camera; wet surfaces and rain rings on the canal read `weather` from looks.js.
import * as T from 'three';
import { weather } from './looks.js';

// sun: [elevation°, azimuth°] — azimuth 0 = +x (east), 90 = -z (north)
export const PERIODS = {
  dawn: { label: '清晨', sun: [7, 20], sunColor: 0xffc496, sunI: 1.9, sky: 0xc7d3dc, ground: 0x6b6458, hemi: .85,
    horizon: 0xf0c7a0, zenith: 0x7d9cbc, fog: 0xd8cbbd, exposure: .88, stars: 0, moon: 0, lamps: .25, cloud: .3 },
  day: { label: '白天', sun: [52, 140], sunColor: 0xfff0da, sunI: 2.5, sky: 0xdde7ee, ground: 0x7a7468, hemi: 1.1,
    horizon: 0xd3dde0, zenith: 0x7aa2c6, fog: 0xcdd6d8, exposure: .9, stars: 0, moon: 0, lamps: 0, cloud: .25 },
  dusk: { label: '傍晚', sun: [5, 200], sunColor: 0xff9455, sunI: 1.7, sky: 0xb5a6b6, ground: 0x5a4c44, hemi: .75,
    horizon: 0xeea06a, zenith: 0x3b5680, fog: 0xc3a48c, exposure: .92, stars: .15, moon: 0, lamps: .75, cloud: .35 },
  night: { label: '夜晚', sun: [38, 300], sunColor: 0xa9c0e6, sunI: .6, sky: 0x4a5f80, ground: 0x222326, hemi: .75,
    horizon: 0x263650, zenith: 0x070d1c, fog: 0x1f2b3d, exposure: 1.2, stars: 1, moon: 1, lamps: 1, cloud: .2 },
};
// Rain greys everything out and pulls the fog in.
const RAIN = { horizon: 0x9aa4a7, zenith: 0x6f7b82, fog: 0x9ba5a8, sky: 0xb4bec3, ground: 0x5e5f5c };

const dome = /* glsl */ {
  vertex: `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`,
  fragment: `
varying vec3 vDir;
uniform vec3 horizon, zenith, sunDir, sunColor, moonDir;
uniform float sunDisc, moon, stars, cloud, rain, time, galaxy;
uniform mat3 worldToGalactic;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = hash(vec3(i, 0.0)), b = hash(vec3(i + vec2(1, 0), 0.0)), c = hash(vec3(i + vec2(0, 1), 0.0)), d = hash(vec3(i + vec2(1, 1), 0.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0, a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= .5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(horizon, zenith, pow(h, .55));
  // Below the horizon: the haze colour, so the edge of the map never shows a hard line.
  col = d.y < 0.0 ? horizon : col;
  // Sun: glow around it always, the disc only when it is above the horizon and not rained out.
  float s = max(dot(d, sunDir), 0.0);
  col += sunColor * (pow(s, 8.0) * .35 + pow(s, 64.0) * .5) * sunDisc;
  col += sunColor * smoothstep(.9994, .9997, s) * 6.0 * sunDisc * step(-.02, sunDir.y);
  // Moon: a soft disc with a faint halo.
  float m = max(dot(d, moonDir), 0.0);
  col += vec3(.85, .9, 1.0) * (smoothstep(.99955, .9998, m) * 2.2 + pow(m, 200.0) * .25) * moon;
  // Milky Way, kept faint (淡雅): a soft band along the galactic plane, brighter and wider toward
  // the centre in Sagittarius, broken into clouds by noise and split by a dark dust lane.
  if (galaxy > .001 && d.y > -.05) {
    vec3 g = worldToGalactic * d;
    float b = asin(clamp(g.z, -1.0, 1.0));            // galactic latitude
    float l = atan(g.y, g.x);                           // longitude, 0 = centre
    float core = exp(-l * l * 1.6);                     // bulge around l = 0
    float width = .13 + .1 * core;
    float band = exp(-b * b / (width * width));
    if (band > .01) {
    vec2 q = vec2(l * 3.2, b * 9.0);
    float clumps = fbm(q * 1.7 + 3.0) * .75 + fbm(q * 4.1) * .45;
    float dust = smoothstep(.25, .0, abs(b + .02 * sin(l * 5.0))) * smoothstep(.35, .75, fbm(q * 2.6 + 9.0));
    float glow = band * (.35 + .65 * core) * clamp(clumps, 0.0, 1.0) * (1.0 - .75 * dust);
    vec3 tint = mix(vec3(.62, .70, .86), vec3(.92, .84, .72), core);
    col += tint * glow * .16 * galaxy * smoothstep(.04, .35, h) * (1.0 - cloud);
    }
  }
  // Clouds: fbm on a plane above the town, drifting; thicker and darker with rain.
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + .12) * 1.6 + vec2(time * .006, time * .003);
    float c = smoothstep(1.0 - cloud * 1.15, 1.25 - cloud * .6, fbm(uv));
    vec3 lit = mix(horizon, vec3(1.0), .35) * (1.0 - rain * .35) + sunColor * pow(s, 6.0) * .3 * sunDisc;
    col = mix(col, lit * mix(1.0, .7, rain), c * smoothstep(0.0, .12, d.y) * .9);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
};

function makeRain(count) {
  // Streaks live in a 44 × 24 × 44 m box that wraps around the camera.
  const seeds = new Float32Array(count * 2 * 4);
  let r = 7331;
  const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    const s = [rnd(), rnd(), rnd(), rnd()];
    seeds.set(s, i * 8); seeds.set(s, i * 8 + 4);
  }
  const tips = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) tips[i * 2 + 1] = 1;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 6), 3));
  g.setAttribute('seed', new T.BufferAttribute(seeds, 4));
  g.setAttribute('tip', new T.BufferAttribute(tips, 1));
  const uniforms = { time: { value: 0 }, amount: { value: 0 }, eye: { value: new T.Vector3() }, tint: { value: new T.Color() } };
  const m = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, fog: false,
    vertexShader: `
uniform float time, amount; uniform vec3 eye;
attribute vec4 seed; attribute float tip;
varying float a;
void main() {
  vec3 box = vec3(44.0, 24.0, 44.0);
  float fall = time * (9.5 + 3.5 * seed.w);
  vec3 p = vec3(seed.x * box.x, seed.y * box.y - fall, seed.z * box.z);
  p.x += fall * .06;
  p = mod(p - eye + box * .5, box) - box * .5 + eye;
  p.y = max(p.y, 0.0);
  p += vec3(.05, .85, 0.0) * tip;
  vec4 e = modelViewMatrix * vec4(p, 1.0);
  a = step(seed.w, amount) * (1.0 - smoothstep(14.0, 22.0, -e.z)) * smoothstep(.3, 1.2, -e.z) * mix(.2, 1.0, tip);
  gl_Position = projectionMatrix * e;
}`,
    fragmentShader: `
uniform vec3 tint; varying float a;
void main() { gl_FragColor = vec4(tint, a * .55); }`,
  });
  const lines = new T.LineSegments(g, m);
  lines.frustumCulled = false;
  lines.renderOrder = 10;
  return { lines, uniforms };
}

// A jagged bolt with a couple of side branches, as one tube mesh (rebuilt per strike).
function boltGeometry() {
  const path = new T.CurvePath();
  const branch = (from, steps, drop, spread) => {
    let p = from.clone();
    for (let i = 0; i < steps; i++) {
      const q = p.clone().add(new T.Vector3((Math.random() - .5) * spread, -drop * (.6 + Math.random() * .8), (Math.random() - .5) * spread));
      path.add(new T.LineCurve3(p, q));
      p = q;
    }
    return p;
  };
  const top = new T.Vector3(0, 75, 0);
  const points = [];
  let p = top.clone();
  for (let i = 0; i < 12; i++) {
    const q = p.clone().add(new T.Vector3((Math.random() - .5) * 14, -6.2 * (.6 + Math.random() * .8), (Math.random() - .5) * 6));
    path.add(new T.LineCurve3(p, q));
    points.push(q);
    p = q;
  }
  for (const k of [2, 6]) branch(points[k], 4, 5, 16);
  return new T.TubeGeometry(path, path.curves.length * 2, .7, 4, false);
}
// Equatorial (J2000) → galactic rotation.
const EQ_TO_GAL = new T.Matrix3().set(
  -0.0548755604, -0.8734370902, -0.4838350155,
  0.4941094279, -0.4448296300, 0.7469822445,
  -0.8676661490, -0.1980763734, 0.4559837762);
// Jiangnan latitude; sidereal time at the start of the night puts the galactic centre low in the
// south with the band arching up through Cygnus (a summer night).
const LATITUDE = 31.3, LST0 = 266, SIDEREAL_DEG_PER_S = 360 / 86164 * 10; // ten times real speed
// Equatorial unit vector → world (x east, y up, z south) for a given sidereal angle.
function equatorialToWorld(lst, out) {
  const f = T.MathUtils.degToRad(LATITUDE), t = T.MathUtils.degToRad(lst);
  const rz = new T.Matrix3().set(Math.cos(t), Math.sin(t), 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 1);
  // rows: east, up, south from (meridian, east, pole)
  const tilt = new T.Matrix3().set(0, 1, 0, Math.cos(f), 0, Math.sin(f), Math.sin(f), 0, -Math.cos(f));
  return out.multiplyMatrices(tilt, rz);
}
// Stars from the Yale Bright Star Catalog plus faint filler stars crowded toward the galactic plane.
function makeStars(data) {
  const n = data.length / 4, extra = 9000;
  const pos = new Float32Array((n + extra) * 3), mag = new Float32Array(n + extra), col = new Float32Array((n + extra) * 3);
  const c = new T.Color();
  const kelvin = (k) => k < 4000 ? c.setRGB(1, .72, .5) : k < 5500 ? c.setRGB(1, .88, .72) : k < 7500 ? c.setRGB(1, .97, .92) : k < 10000 ? c.setRGB(.88, .92, 1) : c.setRGB(.75, .83, 1);
  for (let i = 0; i < n; i++) {
    const ra = T.MathUtils.degToRad(data[i * 4] / 100), de = T.MathUtils.degToRad(data[i * 4 + 1] / 100);
    pos.set([Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)], i * 3);
    mag[i] = data[i * 4 + 2] / 100;
    kelvin(data[i * 4 + 3] * 100); col.set([c.r, c.g, c.b], i * 3);
  }
  const galToEq = EQ_TO_GAL.clone().transpose(), v = new T.Vector3();
  let r = 99991;
  const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = n; i < n + extra; i++) {
    const l = (rnd() - .5) * 2 * Math.PI;
    const spread = .07 + .12 * Math.exp(-l * l * 1.6);
    const b = (rnd() + rnd() + rnd() - 1.5) * spread * 1.4;
    v.set(Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)).applyMatrix3(galToEq);
    pos.set([v.x, v.y, v.z], i * 3);
    mag[i] = 6.3 + rnd() * 1.7;
    kelvin(4000 + rnd() * 7000); col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('mag', new T.BufferAttribute(mag, 1));
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  const uniforms = { amount: { value: 0 }, time: { value: 0 }, eqToWorld: { value: new T.Matrix3() }, scale: { value: 1 } };
  const m = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending,
    vertexShader: `
uniform float amount, time, scale; uniform mat3 eqToWorld;
attribute float mag; attribute vec3 color;
varying vec3 vColor; varying float vA;
void main() {
  vec3 d = eqToWorld * position;
  vec4 e = modelViewMatrix * vec4(d * 300.0, 1.0);
  gl_Position = projectionMatrix * e;
  // Brightness from magnitude, softened so the sky stays calm; a slow, slight twinkle.
  float flux = pow(10.0, -.4 * (mag - 1.0));
  float tw = 1.0 + .25 * sin(time * (1.3 + fract(position.x * 91.7) * 2.5) + position.y * 400.0);
  vA = clamp(.15 + flux * .55, 0.0, 1.0) * tw * amount * smoothstep(-.02, .25, d.y);
  vColor = color;
  gl_PointSize = clamp(1.4 + 2.2 * sqrt(flux), 1.4, 4.2) * scale;
}`,
    fragmentShader: `
varying vec3 vColor; varying float vA;
void main() {
  vec2 p = gl_PointCoord - .5;
  float a = smoothstep(.5, .1, length(p));
  gl_FragColor = vec4(vColor * vA * a, 1.0);
}`,
  });
  const points = new T.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = -9;
  return { points, uniforms };
}
const deg = T.MathUtils.degToRad;
function direction(elev, azim, out) {
  return out.set(Math.cos(deg(elev)) * Math.cos(deg(azim)), Math.sin(deg(elev)), -Math.cos(deg(elev)) * Math.sin(deg(azim)));
}

/**
 * createSky({ scene, renderer, sun, hemi, gain, lanterns }) → { set(period, rain), update(dt, camera, focus) }
 * `gain` scales the hemisphere light for looks that want it brighter (toon, whitebox).
 * `lanterns` are world positions that get one of a few warm point lights at dusk and night.
 */
export function createSky({ scene, renderer, sun, hemi, gain = 1, lanterns = [], period = 'day', rain = false, onStrike = null }) {
  const uniforms = {
    horizon: { value: new T.Color() }, zenith: { value: new T.Color() }, sunColor: { value: new T.Color() },
    sunDir: { value: new T.Vector3() }, moonDir: { value: new T.Vector3() },
    sunDisc: { value: 1 }, moon: { value: 0 }, stars: { value: 0 }, cloud: { value: .25 }, rain: { value: 0 }, time: { value: 0 },
    galaxy: { value: 0 }, worldToGalactic: { value: new T.Matrix3() },
  };
  const material = new T.ShaderMaterial({ uniforms, vertexShader: dome.vertex, fragmentShader: dome.fragment,
    side: T.BackSide, depthTest: false, depthWrite: false, fog: false });
  const sky = new T.Mesh(new T.SphereGeometry(350, 48, 24), material);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  scene.background = null;
  let starfield = null;
  fetch(`${import.meta.env.BASE_URL}data/stars.json`).then((r) => r.json()).then(({ stars }) => {
    starfield = makeStars(stars);
    starfield.uniforms.scale.value = renderer.getPixelRatio();
    scene.add(starfield.points);
  });
  const eqToWorld = new T.Matrix3(), worldToEq = new T.Matrix3();

  // The same dome, alone in its own scene, baked into an environment map for reflections.
  const envScene = new T.Scene();
  envScene.add(new T.Mesh(new T.SphereGeometry(100, 32, 16), material));
  const pmrem = new T.PMREMGenerator(renderer);
  let envTarget = null, envAge = 1e9;
  function bakeEnvironment() {
    const old = envTarget;
    envTarget = pmrem.fromScene(envScene, 0, .1, 200);
    scene.environment = envTarget.texture;
    old?.dispose();
    envAge = 0;
  }

  const bolt = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xf1f5ff, fog: false, transparent: true, depthWrite: false }));
  bolt.visible = false;
  bolt.frustumCulled = false;
  scene.add(bolt);
  const rainFx = makeRain(16000);
  scene.add(rainFx.lines);

  const lamps = Array.from({ length: 4 }, () => {
    const light = new T.PointLight(0xffa860, 0, 10, 2);
    scene.add(light);
    return light;
  });
  let lampAge = 1e9;

  // Current (blended) values; `target` is what the chosen period and rain call for.
  const now = {
    horizon: new T.Color(), zenith: new T.Color(), fog: new T.Color(), sky: new T.Color(), ground: new T.Color(), sunColor: new T.Color(),
    sunDir: new T.Vector3(), sunI: 0, hemi: 0, exposure: .9, stars: 0, moon: 0, lamps: 0, cloud: .25, rain: 0,
  };
  const target = { ...now, horizon: new T.Color(), zenith: new T.Color(), fog: new T.Color(), sky: new T.Color(),
    ground: new T.Color(), sunColor: new T.Color(), sunDir: new T.Vector3() };
  const grey = new T.Color(), tmpColor = new T.Color();
  let state = { period, rain };
  function aim() {
    const p = PERIODS[state.period];
    const wet = state.rain ? 1 : 0;
    const mixTo = (key, hex, rainHex, k = .85) => target[key].setHex(hex).lerp(grey.setHex(rainHex).multiplyScalar(lum(p)), wet * k);
    mixTo('horizon', p.horizon, RAIN.horizon);
    mixTo('zenith', p.zenith, RAIN.zenith);
    mixTo('fog', p.fog, RAIN.fog);
    mixTo('sky', p.sky, RAIN.sky, .6);
    mixTo('ground', p.ground, RAIN.ground, .4);
    target.sunColor.setHex(p.sunColor);
    direction(p.sun[0], p.sun[1], target.sunDir);
    target.sunI = p.sunI * (1 - .7 * wet);
    target.hemi = p.hemi * (1 - .1 * wet);
    target.exposure = p.exposure;
    target.stars = p.stars * (1 - wet);
    target.moon = p.moon * (1 - wet);
    target.lamps = p.lamps;
    target.cloud = state.rain ? .95 : p.cloud;
    target.rain = wet;
  }
  // Rain clouds are as bright as the time of day allows.
  const lum = (p) => ({ dawn: .85, day: 1, dusk: .6, night: .2 })[Object.keys(PERIODS).find((k) => PERIODS[k] === p)];

  function snap() {
    for (const k of Object.keys(now)) {
      if (now[k]?.copy) now[k].copy(target[k]); else now[k] = target[k];
    }
  }
  aim(); snap();

  const moonDir = new T.Vector3();
  const tmp = new T.Vector3();
  let clock = 0, flashAge = 9, nextStrike = 4, under = false;
  const waterFog = new T.Color();
  // Brightness of a strike over time: two or three quick flickers in half a second.
  let pulses = [];
  function strike(camera) {
    flashAge = 0;
    pulses = [[0, 1], [.12 + Math.random() * .05, .55], ...(Math.random() < .6 ? [[.3, .8]] : [])];
    // Mostly in front of the camera (within ±25°) so the bolt is seen.
    const look = camera.getWorldDirection(tmp);
    const a = Math.atan2(look.z, look.x) + (Math.random() - .5) * .9, far = 150 + Math.random() * 80;
    bolt.geometry.dispose();
    bolt.geometry = boltGeometry();
    bolt.position.set(camera.position.x + Math.cos(a) * far, 0, camera.position.z + Math.sin(a) * far);
    // Thunder follows after the light; the nearer the strike, the shorter the gap.
    const delay = .4 + Math.random() * 2.2;
    onStrike?.(delay, 1 - delay / 2.8);
  }
  const flashLevel = () => pulses.reduce((m, [at, k]) => Math.max(m, flashAge >= at ? k * Math.exp(-(flashAge - at) * 14) : 0), 0);
  return {
    // A strike now (also for tests).
    strike: (camera) => strike(camera),
    set onStrike(fn) { onStrike = fn; },
    // Under the water: clear jade haze instead of the sky (applied at the end of update).
    underwater(on) { under = on; },
    get rain() { return now.rain; },
    get wet() { return weather.wet.value; },
    get period() { return state.period; },
    get raining() { return state.rain; },
    set(next, wet) {
      state = { period: next ?? state.period, rain: wet ?? state.rain };
      aim();
    },
    update(dt, camera, focus) {
      clock += dt;
      const k = 1 - Math.exp(-dt * 1.6);
      let moving = 0;
      for (const key of Object.keys(now)) {
        if (now[key]?.lerp) {
          if (now[key].isVector3) now[key].lerp(target[key], k).normalize(); else now[key].lerp(target[key], k);
        } else {
          moving = Math.max(moving, Math.abs(now[key] - target[key]));
          now[key] += (target[key] - now[key]) * k;
        }
      }
      // Sky dome.
      sky.position.copy(camera.position);
      uniforms.horizon.value.copy(now.horizon);
      uniforms.zenith.value.copy(now.zenith);
      uniforms.sunColor.value.copy(now.sunColor);
      uniforms.sunDir.value.copy(now.sunDir);
      uniforms.sunDisc.value = (1 - now.moon) * (1 - now.rain * .9);
      moonDir.copy(now.sunDir);
      uniforms.moonDir.value.copy(moonDir);
      uniforms.moon.value = now.moon;
      uniforms.stars.value = now.stars;
      // The sky turns slowly about the pole; stars and the Milky Way share one rotation.
      equatorialToWorld(LST0 + clock * SIDEREAL_DEG_PER_S, eqToWorld);
      worldToEq.copy(eqToWorld).transpose();
      uniforms.worldToGalactic.value.multiplyMatrices(EQ_TO_GAL, worldToEq);
      uniforms.galaxy.value = now.stars;
      if (starfield) {
        const st = starfield.uniforms;
        st.eqToWorld.value.copy(eqToWorld);
        st.amount.value = now.stars * (1 - now.cloud * .9);
        st.time.value = clock;
        starfield.points.position.copy(camera.position);
        starfield.points.visible = st.amount.value > .01;
      }
      uniforms.cloud.value = now.cloud;
      uniforms.rain.value = now.rain;
      uniforms.time.value = clock;
      // Lights and fog. At night the directional light is the moon.
      sun.color.copy(now.sunColor);
      sun.intensity = now.sunI;
      tmp.copy(now.sunDir).multiplyScalar(70);
      sun.position.copy(sun.target.position).add(tmp);
      hemi.color.copy(now.sky);
      hemi.groundColor.copy(now.ground);
      // Lightning while it rains: the first strike a few seconds in, then every 10–25 s.
      flashAge += dt;
      if (now.rain > .6) { nextStrike -= dt; if (nextStrike <= 0) { nextStrike = 10 + Math.random() * 15; strike(camera); } }
      else nextStrike = 3 + Math.random() * 3;
      const lit = flashAge < 1 ? flashLevel() : 0;
      bolt.visible = lit > .05;
      bolt.material.opacity = Math.min(1, lit * 1.4);
      // By day a strike can light everything up; at night it only reveals the outlines
      // (about 2.3× the ambient) and the sky flashes a blue-violet grey instead of white.
      const dark = Math.max(0, (now.lamps - .5) / .5);   // dusk 0.5 … night 1 (rain hides the moon)
      hemi.intensity = now.hemi * gain * (1 + lit * (7 - 5.7 * dark));
      const flashSky = grey.setHex(0xe8eef8).lerp(tmpColor.setHex(0x5d6684), dark);
      uniforms.horizon.value.lerp(flashSky, lit * (.8 - .3 * dark));
      uniforms.zenith.value.lerp(grey.setHex(0xd5ddeb).lerp(tmpColor.setHex(0x434a66), dark), lit * (.8 - .3 * dark));
      scene.fog.color.copy(now.fog);
      scene.fog.near = 60 - 52 * now.rain;
      scene.fog.far = 230 - 150 * now.rain;
      renderer.toneMappingExposure = now.exposure;
      scene.environmentIntensity = .35 + .25 * (1 - now.moon);
      // Wet surfaces and rain rings (read by the realistic materials and water).
      weather.wet.value = Math.min(1, weather.wet.value + (now.rain > .5 ? dt / 6 : -dt / 25));
      weather.rain.value = now.rain;
      weather.time.value = clock;
      weather.lamps.value = now.lamps;
      // Water glitter: from the sun or moon, gone under rain clouds and once the light sets.
      weather.lightDir.value.copy(now.sunDir);
      weather.lightColor.value.copy(now.sunColor);
      weather.glint.value = Math.min(1, now.sunI / 2.5) * (1 - now.rain * .95) * Math.min(1, Math.max(0, now.sunDir.y) * 8) * (1 + now.moon * .6);
      // Rain streaks.
      rainFx.lines.visible = now.rain > .02;
      rainFx.uniforms.time.value = clock;
      rainFx.uniforms.amount.value = now.rain;
      rainFx.uniforms.eye.value.copy(camera.position);
      // Streaks catch the light: pale grey by day, still visible against a dark night.
      rainFx.uniforms.tint.value.copy(now.fog).lerp(grey.setHex(0xe6eef2), .6 - .2 * now.moon);
      // Lantern lights: the few nearest the player.
      lampAge += dt;
      if (lampAge > .5 && lanterns.length) {
        lampAge = 0;
        const near = lanterns.map((p) => [p.distanceToSquared(focus), p]).sort((a, b) => a[0] - b[0]);
        lamps.forEach((light, i) => near[i] && light.position.copy(near[i][1]).add(tmp.set(0, -.25, 0)));
      }
      for (const light of lamps) light.intensity = now.lamps * 9;
      if (under) {
        // 清: about 40 m of visibility, the colour following the daylight above.
        const light = Math.min(1, .2 + now.hemi * .75) * (1 - .35 * now.rain);
        waterFog.setHex(0x4f9e93).multiplyScalar(light);
        scene.fog.color.copy(waterFog);
        scene.fog.near = 1;
        scene.fog.far = 42;
        scene.background = waterFog;
        rainFx.lines.visible = false;
        bolt.visible = false;
        if (starfield) starfield.points.visible = false;
      } else scene.background = null;
      sky.visible = !under;
      // Re-bake reflections while the sky is changing, then leave them.
      envAge += dt;
      if (!envTarget || (moving > .002 && envAge > .4)) bakeEnvironment();
    },
  };
}
