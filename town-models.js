import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const modelNames = [
  'arch', 'covered', 'flat', 'house01', 'house02', 'house03', 'house04', 'house05',
  'tea', 'banner', 'stall', 'rack', 'square', 'round', 'long', 'passenger', 'cargo',
  'skiff', 'willow', 'cherry', 'walker', 'bamboo', 'fern',
];

const models = new Map();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const base = `${import.meta.env.BASE_URL}models/town/`;
const foliage = /柳叶|柳条|樱花|枝端/;

export async function loadTownModels() {
  await Promise.all(modelNames.map(async (name) => {
    const { scene } = await loader.loadAsync(`${base}${name}.glb`);
    scene.traverse((part) => {
      if (!part.isMesh) return;
      part.receiveShadow = true;
      part.castShadow = !foliage.test(part.name);
    });
    models.set(name, scene);
  }));
}

export function townModel(parent, name, { x, y, z, scale = 1, rotation = 0 }) {
  const object = models.get(name).clone(true);
  object.name = name;
  object.position.set(x, y, z);
  if (Array.isArray(scale)) object.scale.set(...scale);
  else object.scale.setScalar(scale);
  object.rotation.y = rotation;
  parent.add(object);
  return object;
}

export function loadWupeng() {
  return loader.loadAsync(`${base}wupeng.glb`);
}

export function animateTextile(object, amplitude) {
  const mats = new Set();
  object.traverse((part) => {
    if (!part.isMesh || !/茶樓旗|遮阳布/.test(part.name)) return;
    for (const mat of [part.material].flat()) mats.add(mat);
  });
  const clock = { value: 0 };
  const wind = { value: 0 };
  for (const mat of mats) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.textileClock = clock;
      shader.uniforms.textileWind = wind;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float textileClock, textileWind;')
        .replace('#include <begin_vertex>', `
          #include <begin_vertex>
          transformed.z += (sin(textileClock * 2.1 + position.x * 6.9 - position.y * 3.2)
            + .33 * sin(textileClock * 4.2 + position.x * 11.4)) * textileWind;
        `);
    };
    mat.customProgramCacheKey = () => 'town-textile';
  }
  return (time, state) => {
    clock.value = time;
    wind.value = amplitude * (0.38 + .62 * state.rain);
  };
}
