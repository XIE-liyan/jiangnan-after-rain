import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const craft = { tiles: [], stones: [], fish: null, watersideHouse: null };

export async function loadWatersideHouse() {
  const { scene } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/waterside-house.glb`);
  craft.watersideHouse = scene;
}

export async function loadCraft() {
  const { scene } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/river-craft.glb`);
  craft.tiles = ['KilnTile','EaveTile','MendedTile'].map((name) => scene.getObjectByName(name)?.geometry);
  craft.stones = [0,1,2].map((index) => scene.getObjectByName(`OldPaving${index}`)?.geometry);
  craft.fish = scene.getObjectByName('CanalFish');
  if (!craft.fish || craft.tiles.some((tile) => !tile) || craft.stones.some((stone) => !stone)) {
    throw new Error('River street asset kit is incomplete');
  }
}
