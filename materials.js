import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { riverTexture, riverExtent } from './river-field.js';

const stoneNoise = /* glsl */ `
  float grainHash(vec3 p) {
    p = fract(p * .3183099 + vec3(.13, .32, .74)) * 17.;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float stoneGrain(vec3 p) {
    vec3 cell = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(grainHash(cell), grainHash(cell + vec3(1,0,0)), f.x),
          mix(grainHash(cell + vec3(0,1,0)), grainHash(cell + vec3(1,1,0)), f.x), f.y),
      mix(mix(grainHash(cell + vec3(0,0,1)), grainHash(cell + vec3(1,0,1)), f.x),
          mix(grainHash(cell + vec3(0,1,1)), grainHash(cell + vec3(1,1,1)), f.x), f.y),
      f.z);
  }
`;

const neutral = new T.DataTexture(new Uint8Array([128, 128, 178, 255]), 1, 1);
neutral.needsUpdate = true;
const surfaceMaps = { stone: neutral, plaster: neutral, wood: neutral };
const useSurfaceMaps = { value: 0 };
const rainWetness = { value: 0 };
export function setSurfaceMoisture(amount) { rainWetness.value = amount; }

export async function loadSurfaceDetails(anisotropy) {
  const loader = new T.TextureLoader();
  await Promise.all(Object.keys(surfaceMaps).map(async (name) => {
    const map = await loader.loadAsync(`${import.meta.env.BASE_URL}materials/${name}.jpg`);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = Math.min(8, anisotropy);
    surfaceMaps[name] = map;
  }));
  useSurfaceMaps.value = 1;
}

const surfaceProfiles = {
  stone: { id: 0, map: 'stone', scale: [0.82, 0.9, 0.82], depth: .006, contrast: .43, roughness: .84 },
  plaster: { id: 1, map: 'plaster', scale: [.57, .67, .57], depth: .008, contrast: .32, roughness: .94 },
  wood: { id: 2, map: 'wood', scale: [1.9, .66, 1.9], depth: .0026, contrast: .50, roughness: .81 },
  tile: { id: 3, map: 'stone', scale: [2.2, 2.2, 2.2], depth: .003, contrast: .27, roughness: .73 },
};

export function surfaceMaterial(color, type, options = {}) {
  const profile = surfaceProfiles[type];
  const material = new T.MeshStandardMaterial({ color, roughness: profile.roughness, ...options });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detailMap = { value: surfaceMaps[profile.map] };
    shader.uniforms.detailScale = { value: new T.Vector3(...profile.scale) };
    shader.uniforms.detailDepth = { value: profile.depth };
    shader.uniforms.detailContrast = { value: profile.contrast };
    shader.uniforms.surfaceType = { value: profile.id };
    shader.uniforms.detailEnabled = useSurfaceMaps;
    shader.uniforms.rainWetness = rainWetness;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurfacePoint;')
      .replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 surfacePoint = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          surfacePoint = instanceMatrix * surfacePoint;
        #endif
        vSurfacePoint = (modelMatrix * surfacePoint).xyz;
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        varying vec3 vSurfacePoint;
        uniform sampler2D detailMap;
        uniform vec3 detailScale;
        uniform float detailDepth;
        uniform float detailContrast;
        uniform float surfaceType;
        uniform float detailEnabled;
        uniform float rainWetness;
        ${stoneNoise}

        vec3 surfaceDetail(vec3 point) {
          vec3 n = abs(normalize(cross(dFdx(point), dFdy(point))));
          vec3 w = pow(max(n, vec3(.0001)), vec3(6.));
          w /= w.x + w.y + w.z;
          vec3 p = point * detailScale;
          return texture2D(detailMap, p.zy + vec2(.29, .47)).rgb * w.x
            + texture2D(detailMap, p.xz + vec2(.13, .09)).rgb * w.y
            + texture2D(detailMap, p.xy).rgb * w.z;
        }
      `)
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 p = vSurfacePoint;
        float mottling = stoneGrain(p * 3.1);
        float fleck = stoneGrain(p * 43.);
        float streak = stoneGrain(p * vec3(6.2, .57, 6.2));
        vec3 finish = surfaceDetail(p);
        float wetness = 0.;
        float ageing = 1.;
        float moss = 0.;
        float topFacing = abs(normalize(cross(dFdx(p), dFdy(p))).y);
        vec3 weatherColor = vec3(1.);
        if (surfaceType < .5) {
          wetness = 1. - smoothstep(.055, .38, p.y + .18 * (mottling - .5));
          float micro = stoneGrain(p * 23. + vec3(8.2,3.7,0.));
          float colony = stoneGrain(p * vec3(3.9,8.8,3.9) + .46*micro);
          float splashLine = 1. - smoothstep(.39,.88,p.y+.42*(mottling-.5));
          float sheltered = splashLine * (1. - smoothstep(.36,.85,topFacing));
          moss = smoothstep(.49,.79,colony*.75+micro*.25) * max(wetness*.83,sheltered*.83);
          float lichens = smoothstep(.69,.87,micro*.73 + colony*.27);
          weatherColor = mix(vec3(1.),vec3(.41,.50,.30),(.16+.28*sheltered)*lichens*detailEnabled);
          ageing = .90 + .17 * mottling + .07 * fleck;
        } else if (surfaceType < 1.5) {
          wetness = 1. - smoothstep(1.10, 1.93, p.y + .33 * (mottling - .5) - .44 * streak);
          ageing = .93 + mottling * .12 + fleck * .052;
          float tideMark = 1. - smoothstep(1.09,1.42,p.y+.34*(streak-.5));
          float scrim = smoothstep(.47,.80,stoneGrain(p*vec3(4.8,10.5,4.8)+.38*fleck)*.76+fleck*.24);
          moss = tideMark*scrim*(.45+.47*streak);
          weatherColor = mix(vec3(1.),vec3(.67,.70,.58),wetness*(.26+.34*streak));
        } else if (surfaceType > 2.5) {
          wetness = smoothstep(.35, .82, mottling) * .52;
          weatherColor = mix(vec3(1.), vec3(.77, .87, .89), wetness);
        }
        float mossWet = max(rainWetness*.79,wetness*.46);
        vec3 mossTint = mix(vec3(.42,.58,.29),vec3(.21,.34,.16),mossWet);
        weatherColor *= mix(vec3(1.),mossTint,moss*detailEnabled);
        float rainPatch = smoothstep(.29, .73, stoneGrain(p * vec3(2.8,.61,2.8)));
        float exposed = mix(.30, 1., smoothstep(.28, .84, topFacing));
        float rainWet = rainWetness * exposed * (.54 + .46 * rainPatch);
        diffuseColor.rgb *= ageing * weatherColor * (1. - rainWet * (surfaceType < .5 ? .30 : .21))
          * mix(vec3(1.), vec3(.61, .70, .64), wetness * (surfaceType < .5 ? 1. : .18))
          * (1. + (finish.r - .45) * detailContrast * detailEnabled);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(roughnessFactor, finish.b, .44 * detailEnabled), .30, .98);
        roughnessFactor = mix(roughnessFactor, .37, wetness * .76);
        roughnessFactor = mix(roughnessFactor, .34, rainWet * (surfaceType < .5 ? .80 : .52));
        roughnessFactor = mix(roughnessFactor,.96-.25*mossWet,moss);
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        float grainRelief = surfaceType < .5 ? (.8 * fleck + .2 * mottling) * .0025 : 0.;
        float relief = grainRelief + ((finish.g - .5) * detailDepth + moss*(.0014+.0017*fleck))*detailEnabled;
        vec3 surfaceX = dFdx(-vViewPosition);
        vec3 surfaceY = dFdy(-vViewPosition);
        vec3 crossX = cross(surfaceY, normal);
        vec3 crossY = cross(normal, surfaceX);
        float determinant = dot(surfaceX, crossX);
        vec3 gradient = sign(determinant) * (dFdx(relief) * crossX + dFdy(relief) * crossY);
        normal = normalize(max(abs(determinant), 1e-7) * normal - gradient);
      `);
  };
  return material;
}

export const stoneMaterial = (color) => surfaceMaterial(color, 'stone');
export const plasterMaterial = (color) => surfaceMaterial(color, 'plaster');

const waterShader = {
  name: 'CanalSurface',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    riverField: { value: null },
    fieldBounds: { value: new T.Vector4(...riverExtent) },
    textureMatrix: { value: null },
    time: { value: 0 },
    wildlife: { value: 0 },
    exhibit: { value: 0 },
    rain: { value: 0 },
    haze: { value: 0 },
    glint: { value: 0 },
    sunPoint: { value: new T.Vector3() },
    sunTint: { value: new T.Color(0xffdda4) },
    disturbances: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, -30, 0)) },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vReflection;
    varying vec3 vWaterPoint;

    void main() {
      vec4 point = vec4(position, 1.);
      vReflection = textureMatrix * point;
      vWaterPoint = (modelMatrix * point).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * point;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse, riverField;
    uniform vec4 fieldBounds;
    uniform float time;
    uniform float wildlife, rain, haze, glint, exhibit;
    uniform vec3 sunPoint, sunTint;
    uniform vec4 disturbances[6];
    varying vec4 vReflection;
    varying vec3 vWaterPoint;

    float ring(vec2 p, vec2 center, float age, float maxAge) {
      float r = length(p - center);
      float edge = abs(r - age * .66);
      return exp(-edge * edge * 1800.) * (1. - smoothstep(.0, maxAge, age));
    }

    float rainySurface(vec2 p) {
      vec2 grid = floor(p * 3.05);
      float sum = 0.;
      for (int i = 0; i < 4; i++) {
        vec2 c = grid + vec2(float(i - (i/2)*2), float(i/2)) - .5;
        vec2 random = fract(sin(vec2(dot(c, vec2(11.41, 37.51)), dot(c, vec2(23.37, 17.11)))) * 25311.31);
        float age = fract(time * (.79 + .31 * random.y) + random.x) * 1.12;
        vec2 center = (c + random) / 3.05;
        sum += ring(p, center, age, .42) * smoothstep(random.x - .16, random.x + .10, rain * 1.4);
      }
      return sum;
    }

    void main() {
      vec2 p = vWaterPoint.xz;
      if (exhibit > .5 && p.y < -15.015) discard;
      vec3 channel = texture2D(riverField, clamp((p-fieldBounds.xy)/(fieldBounds.zw-fieldBounds.xy),0.,1.)).rgb;
      vec2 flow = (channel.rg - .5) * .7;
      float depth = channel.b * .68;
      float t = time;
      vec2 q = p - flow * (.26 * t);
      float warp = sin(q.x*.74 + q.y*.52 + .24*t)*.68 + cos(q.x*1.92-q.y*.29)*.27;
      vec2 waves = vec2(
        sin(q.y*8.8 + q.x*2.79 + warp*2.2 + .82*t) + .46*sin(dot(q,vec2(-4.2,16.5))+.74*warp+.91*t),
        cos(q.y*13.7 - q.x*4.1 - warp + .61*t) + .31*sin(dot(q,vec2(3.1,23.2))+warp*4.+.63*t)
      );
      waves *= .65 + .34*rain;
      float rainRings = rain > .02 ? rainySurface(p) : 0.;
      float handRings = 0.;
      for (int i = 0; i < 6; i++) {
        float age = time - disturbances[i].z;
        if(age >= 0. && age < 2.6) handRings += ring(p, disturbances[i].xy, age, 2.6) * disturbances[i].w;
      }
      waves += vec2(rainRings * .34, rainRings * -.36) + vec2(handRings * .67, -handRings * .66);
      vec3 view = normalize(cameraPosition - vWaterPoint);
      vec3 normal = normalize(vec3(waves.x * .016, 1., waves.y * .030));
      float grazing = pow(1. - clamp(dot(view, normal), 0., 1.), 3.2);
      vec2 uv = vReflection.xy / vReflection.w;
      vec2 ripple = vec2(waves.x * .00165, waves.y * .0034) * (.45 + .55 * grazing);
      uv = clamp(uv + ripple, .004, .996);
      vec3 reflected = (
        texture2D(tDiffuse, uv).rgb * 2. +
        texture2D(tDiffuse, uv + vec2(.0015, .001)).rgb +
        texture2D(tDiffuse, uv - vec2(.0015, .001)).rgb
      ) * .25;

      float shoal = wildlife * (1.-smoothstep(.20,.43,depth));
      float shoreDetail = 1.-smoothstep(.12,.26,depth);
      float clearWater = max(shoreDetail*.81, shoal * (.91 - .20*rain - .10*haze));
      float opacity = mix(mix(.89,.96,grazing), mix(.16,.56,grazing), clearWater);
      float reflection = mix(.10, .72, grazing) * (1. - .57 * clearWater) * (1. - .28 * haze);
      vec3 body = mix(color * .77, color * 1.18, clearWater) * (1. + .021 * waves.x + .014 * waves.y);
      vec3 sunRay = normalize(sunPoint - vWaterPoint);
      float shimmer = pow(max(dot(normalize(sunRay + view), normal), 0.), 58.);
      float fragments = smoothstep(.15,.82,abs(waves.x + .41 * waves.y));
      vec3 surface = mix(body, reflected * vec3(.76, .86, .89), reflection);
      surface += sunTint * glint * shimmer * (.08 + .34 * fragments) * mix(1.,.40,exhibit);
      surface += vec3(.22,.34,.34) * (rainRings * .055 + handRings * .27);
      gl_FragColor = vec4(surface, opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export function canalSurface(outline, height) {
  const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z)));
  const surface = new Reflector(new T.ShapeGeometry(shape), {
    color: 0x526d68,
    shader: waterShader,
    clipBias: 0.001,
    textureWidth: 1024,
    textureHeight: 768,
    multisample: 0,
  });
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = height;
  surface.material.uniforms.riverField.value = riverTexture();
  surface.material.transparent = true;
  surface.material.depthWrite = false;
  return surface;
}

export function overcastSky(evening) {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      horizon: { value: new T.Color(evening ? 0x4f656b : 0xdce3de) },
      blue: { value: new T.Color(evening ? 0x172330 : 0x91abb6) },
      clock: { value: 0 },
      cloudCover: { value: .55 },
      clearing: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDirection;
      uniform vec3 horizon;
      uniform vec3 blue;
      uniform float clock, cloudCover, clearing;
      void main() {
        vec3 direction = normalize(vDirection);
        float rise = smoothstep(-.035, .47, direction.y);
        float cloud = sin(direction.x * 9. + direction.y * 23. + clock * .083)
          * sin(direction.x * 6. - direction.y * 31. + direction.z * 11. - clock * .069);
        float pocket = smoothstep(.48,.95,1. - length(direction.xy - vec2(-.46 + clearing * .22,.36)));
        vec3 sky = mix(horizon, blue, clamp(rise + .14 * cloud * cloudCover * rise, 0., 1.));
        sky = mix(sky, horizon, cloudCover * (.23 + .24 * cloud) * rise);
        sky += vec3(.21,.15,.078) * pocket * clearing * .5;
        float bearing = atan(direction.x, -direction.z);
        float farRidge = .023 + .011 * sin(bearing * 4.7 + .8) + .007 * sin(bearing * 13. + 2.1);
        float nearRidge = .014 + .010 * sin(bearing * 5.6 - .3) + .007 * sin(bearing * 10.7 + .2);
        float distanceMask = smoothstep(.25, .84, -direction.z);
        sky = mix(sky, blue, distanceMask * .24 * (1. - smoothstep(farRidge - .001, farRidge + .002, direction.y)));
        sky = mix(sky, blue * vec3(.65, .79, .72), distanceMask * .17 * (1. - smoothstep(nearRidge - .001, nearRidge + .002, direction.y)));
        gl_FragColor = vec4(sky, 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  return new T.Mesh(new T.SphereGeometry(112, 32, 16), material);
}
