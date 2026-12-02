import * as T from 'three';
import { teaDrain, upperLandingZ, waterBank } from './river-field.js';

const weatherTargets = {
  rain: { rain: .86, mist: .30, cloud: .91, moisture: .88 },
  mist: { rain: 0, mist: .91, cloud: .72, moisture: .58 },
  clear: { rain: 0, mist: .08, cloud: .12, moisture: .12 },
};
const periods = {
  morning: { ambient: 1.83, sun: 2.38, lamps: .03, sky: 0xd8e3df, zenith: 0x9bbdcb, sunColor: 0xffe4b5, position: [-26, 22, -14] },
  dusk: { ambient: 1.35, sun: 1.75, lamps: .90, sky: 0x9ca5aa, zenith: 0x43566d, sunColor: 0xffc888, position: [-19, 15, 3] },
  night: { ambient: .91, sun: .68, lamps: 1, sky: 0x55676f, zenith: 0x142230, sunColor: 0xb0c9f3, position: [-12, 25, -16] },
};
export const weatherLabels = { rain: 'Rain', mist: 'Mist', clear: 'Clear' };
export const periodLabels = { morning: 'Morning', dusk: 'Dusk', night: 'Night' };

const damp = T.MathUtils.damp;
const smoothstep = T.MathUtils.smoothstep;
const clamp = T.MathUtils.clamp;

export function weatherCycle(initialWeather, initialPeriod) {
  let weather = initialWeather;
  let period = initialPeriod;
  let clearing = Number.POSITIVE_INFINITY;
  const state = { ...weatherTargets[weather], lamps: periods[period].lamps, reveal: 0, sweep: 0 };
  const environment = {
    sky: new T.Color(periods[period].sky),
    zenith: new T.Color(periods[period].zenith),
    sunColor: new T.Color(periods[period].sunColor),
    position: new T.Vector3(...periods[period].position),
    ambient: periods[period].ambient,
    sun: periods[period].sun,
  };
  const overcast = new T.Color(0x8196a4);
  const color = new T.Color();
  const position = new T.Vector3();
  const outputSky = new T.Color();

  return {
    state, environment, outputSky,
    get weather() { return weather; },
    get period() { return period; },
    chooseWeather(next, instant = false) {
      if (weather === next) return;
      const wasRainy = state.rain > .14 || weather === 'rain';
      weather = next;
      clearing = next === 'clear' && wasRainy && !instant ? 0 : Number.POSITIVE_INFINITY;
      if (instant) Object.assign(state, weatherTargets[next], { reveal: 0, sweep: 0 });
    },
    choosePeriod(next) { period = next; },
    update(delta, immediate = false) {
      const dt = immediate ? 1000 : delta;
      const target = weatherTargets[weather];
      const lighting = periods[period];
      clearing += dt;
      // The sun comes through after the visible rain is already easing.
      const rainToClear = weather === 'clear' && clearing < 12;
      const rainTarget = rainToClear ? .18 * (1 - smoothstep(clearing, .2, 2.3)) : target.rain;
      const cloudTarget = rainToClear && clearing < 1.8 ? .78 : target.cloud;
      state.rain = damp(state.rain, rainTarget, 1.25, dt);
      state.mist = damp(state.mist, target.mist, .9, dt);
      state.cloud = damp(state.cloud, cloudTarget, rainToClear ? .66 : .88, dt);
      state.moisture = damp(state.moisture, target.moisture, rainToClear ? .145 : .40, dt);
      state.lamps = damp(state.lamps, lighting.lamps, 2.25, dt);
      state.sweep = clamp((clearing - 1.7) / 6.0, 0, 1);
      state.reveal = rainToClear
        ? smoothstep(clearing, 1.6, 3.6) * (1 - smoothstep(clearing, 6.2, 10.4))
        : 0;

      const mix = 1 - Math.exp(-2.05 * dt);
      environment.ambient = damp(environment.ambient, lighting.ambient, 2.05, dt);
      environment.sun = damp(environment.sun, lighting.sun, 2.05, dt);
      environment.sky.lerp(color.setHex(lighting.sky), mix);
      environment.zenith.lerp(color.setHex(lighting.zenith), mix);
      environment.sunColor.lerp(color.setHex(lighting.sunColor), mix);
      environment.position.lerp(position.fromArray(lighting.position), mix);
      outputSky.copy(environment.sky).lerp(overcast, state.cloud * .27 + state.mist * .16);
    },
  };
}

function makeRain(parent, count, roofCover) {
  const seed = new Float32Array(count * 8);
  const cover = new Float32Array(count * 4);
  const positions = new Float32Array(count * 6);
  let randomSeed = 31109;
  const random = () => {
    randomSeed = (Math.imul(randomSeed, 1664525) + 1013904223) >>> 0;
    return randomSeed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const x = -17 + random() * 34;
    const z = -19 + random() * 44;
    const phase = random();
    const density = random();
    const bottom = roofCover(x, z);
    for (const tip of [0, 1]) {
      seed.set([x, z, phase, density], i * 8 + tip * 4);
      cover.set([bottom, tip], i * 4 + tip * 2);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('drop', new T.BufferAttribute(seed, 4));
  geometry.setAttribute('tipAndCover', new T.BufferAttribute(cover, 2));
  const uniforms = { clock: { value: 0 }, amount: { value: 0 } };
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float clock, amount;
      attribute vec4 drop;
      attribute vec2 tipAndCover;
      varying float opacity;
      varying float warm;
      void main() {
        float y = 13. * (1. - fract(drop.z + clock * (.32 + .28 * drop.w))) - .18;
        float tip = tipAndCover.y;
        vec3 p = vec3(drop.x + .038 * (11. - y) + tip * .017,
          y + tip * (.19 + .25 * drop.w), drop.y + tip * .048);
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        opacity = smoothstep(drop.w-.024,drop.w+.020,amount) * step(tipAndCover.x, p.y) * (1. - smoothstep(19., 56., -eye.z))
          * smoothstep(.55, 2., -eye.z) * mix(.35, .92, tip);
        warm = 1. - smoothstep(.75, 5.9, length(p - vec3(-5.9, 2.8, 3.7)));
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      varying float opacity, warm;
      void main() {
        gl_FragColor = vec4(mix(vec3(.67, .78, .82), vec3(1., .81, .57), warm), opacity * (.16 + .37 * warm));
        #include <colorspace_fragment>
      }`,
  });
  const rain = new T.LineSegments(geometry, material);
  rain.frustumCulled = false;
  rain.renderOrder = 5;
  rain.layers.set(1); // Rain streaks sit in front of the canal's reflected scene.
  parent.add(rain);
  return (time, amount) => {
    rain.visible = amount > .012;
    uniforms.clock.value = time;
    uniforms.amount.value = amount;
  };
}

function makeDrips(parent, waterY, boat, emitRipple) {
  const sources = [
    [-5.40, 3.00, 4.82, .95], [-5.42, 3.00, 3.55, .95],
    [.42, .58, -.38, waterY], [-.42, .58, .38, waterY],
    [5.35, 2.86, 4.94, .98], [-5.11, 2.57, 5.38, 1.36],
    [teaDrain.head+.18,2.60,teaDrain.z,.98],
    [waterBank(-1,teaDrain.z)+.11,.87,teaDrain.z,waterY],
    [waterBank(-1,upperLandingZ-.36)+.34,.63,upperLandingZ-.36,waterY],
  ];
  const material = new T.MeshBasicMaterial({ color: 0xbed4cf, transparent: true, opacity: .45, depthWrite: false });
  const geometry = new T.SphereGeometry(.022, 6, 6);
  const drops = sources.map(() => {
    const mesh = new T.Mesh(geometry, material);
    mesh.scale.y = 2.4;
    mesh.layers.set(1);
    parent.add(mesh);
    return mesh;
  });
  const movingSource = new T.Vector3();
  const lastPhase = sources.map(()=>1);
  const rings = sources.slice(2, 4).map(([x, , z]) => {
    const ring = new T.Mesh(new T.RingGeometry(.96, 1, 32), material.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, waterY + .006, z);
    ring.renderOrder = 2;
    ring.layers.set(1);
    parent.add(ring);
    return ring;
  });
  return (time, moisture, rain) => {
    const degree = Math.max(rain, (moisture - .25) * .66);
    material.opacity = Math.min(.75, degree * .89);
    for (const [i, drop] of drops.entries()) {
      let [x, height, z, floor] = sources[i];
      if (i === 2 || i === 3) {
        boat.localToWorld(movingSource.set(x,height,z));
        x = movingSource.x;
        height = movingSource.y;
        z = movingSource.z;
      }
      const phase = (time * (.78 + i * .084) + i * .47) % 1;
      if (floor === waterY && degree>.14 && lastPhase[i]<.44 && phase>=.44 && phase<.63) {
        emitRipple(x,z,time,.33+.29*degree);
      }
      lastPhase[i]=phase;
      const visible = phase < .44 && degree > .07 + .04 * i;
      drop.visible = visible;
      drop.position.set(x, height - (height - floor) * (phase / .44) ** 2, z);
      const ring = rings[i - 2];
      if (ring) {
        const age = (phase - .44) / .55;
        ring.visible = age > 0 && degree > .10;
        ring.position.set(x,waterY+.006,z);
        ring.scale.setScalar(Math.max(.05, age * .56));
        ring.material.opacity = Math.max(0, (1 - age) * degree * .34);
      }
    }
  };
}

function sunlightSweep(scene) {
  const light = new T.SpotLight(0xffdf9c, 0, 68, .30, .83, 1.15);
  light.position.set(-12, 19, -13);
  light.target.position.set(-1.6, 1.3, -12.5);
  scene.add(light, light.target);

  const uniforms = { strength: { value: 0 }, tint: { value: new T.Color(0xffd499) } };
  const shaft = new T.Mesh(new T.PlaneGeometry(4.2, 1, 2, 2), new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, depthWrite: false, transparent: true, blending: T.AdditiveBlending,
    vertexShader: 'varying vec2 vBeam; void main(){vBeam=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
      uniform float strength; uniform vec3 tint; varying vec2 vBeam;
      void main(){
        float edges = 1. - smoothstep(.05,.5,abs(vBeam.x-.5));
        edges *= .56+.44*pow(.5+.5*cos(vBeam.x*24.0),2.);
        float ends = smoothstep(.02,.22,vBeam.y)*(1.-smoothstep(.60,.99,vBeam.y));
        gl_FragColor = vec4(tint, strength * edges * ends * .123);
        #include <colorspace_fragment>
      }`,
  }));
  shaft.renderOrder = 4;
  shaft.layers.set(1);
  scene.add(shaft);
  const direction = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  return (state, period) => {
    const night = period === 'night';
    const strength = state.reveal * (night ? .28 : 1);
    light.color.setHex(night ? 0xa8c9ed : 0xffdb9b);
    light.intensity = 136 * strength;
    light.target.position.set(-1.8 + state.sweep * 6.6, .95, -11.2 + state.sweep * 16.5);
    direction.subVectors(light.position, light.target.position);
    shaft.visible = strength > .02;
    shaft.position.copy(light.target.position).addScaledVector(direction, .51);
    shaft.scale.y = direction.length();
    shaft.quaternion.setFromUnitVectors(up, direction.normalize());
    shaft.rotateY(.55);
    uniforms.tint.value.copy(light.color);
    uniforms.strength.value = strength;
  };
}

export function createWeatherEffects(scene, compact, waterY, roofCover, boat, emitRipple) {
  const rain = makeRain(scene, compact ? 1350 : 3900, roofCover);
  const drips = makeDrips(scene, waterY, boat, emitRipple);
  const sunlight = sunlightSweep(scene);
  return (seconds, state, period) => {
    rain(seconds, state.rain);
    drips(seconds, state.moisture, state.rain);
    sunlight(state, period);
  };
}
