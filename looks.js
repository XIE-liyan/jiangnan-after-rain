// Surface looks for the 环河街镇 whitebox, applied inside a circular test area that
// fades back to the grey whitebox. Whitebox meshes have no usable UVs, so every look
// is projected in world space (triplanar, 1 unit = 1 m).
//   real: the project's stone, plaster, tile and wood photos with normal maps
//   toon: flat colours, cel shading and simple drawn joints (tiles, ashlar, planks)
import * as T from 'three';

const base = `${import.meta.env.BASE_URL}textures/look/`;

// Average colour of each texture photo, so a recipe can ask for an exact mean colour.
const AVERAGE = {
  wood: 0x503c2f, plaster: 0xc7c2bd, limewash: 0xbfb9b0, tile: 0x33312f,
  ashlar: 0x8a8173, flagstone: 0x696863, cobble: 0x696863, moss: 0x383d20,
  // 素材库/生成材质参考/02 材质原图: 仿古红棕木板纹理, 风化石板广场地砖纹理
  redwood: 0x6d422a, slab: 0x948575,
  // 江南水乡静谧青灰水纹 (water colour)
  water: 0x4b685d,
};
// Realistic recipes: { tex, scale (m per repeat), colour (target mean), normal, rough, metal, glow,
// contrast (1 keeps the photo's light/dark spread, lower evens out stains and specks) }.
// bricks: [length, height, joint] in metres draws a staggered brick bond over the texture.
// Shared with sky.js: wetness (0 dry … 1 soaked), rain (0/1, eased), time (s), lamps (0 day … 1 night).
export const weather = { wet: { value: 0 }, rain: { value: 0 }, time: { value: 0 }, lamps: { value: 0 },
  // Glitter on the water from the sun by day, the moon by night (set by sky.js).
  lightDir: { value: new T.Vector3(0, 1, 0) }, lightColor: { value: new T.Color() }, glint: { value: 0 } };
// Boat wake for the water: WAKE points (x, z, age s, strength 0…1) dropped behind the bow by play.js.
export const WAKE = 48;
export const wake = { value: Array.from({ length: WAKE }, () => new T.Vector4(0, 0, 99, 0)) };
// Area the live rings can reach (min x, min z, max x, max z); empty when there is no wake.
export const wakeBox = { value: new T.Vector4(1, 1, -1, -1) };
const R = (tex, scale, colour, extra = {}) => ({ tex, scale, colour, normal: tex ? 1 : 0, rough: .82, metal: 0, contrast: 1, bricks: null, ...extra });
// Antique red-brown boards (仿古红棕木板), kept near the photo's own colour, three close shades.
const WOOD = [R('redwood', 1.4, 0x6d422a, { normal: .7, rough: .72 }), R('redwood', 1.4, 0x774a30, { normal: .7, rough: .72 }),
  R('redwood', 1.4, 0x653d27, { normal: .7, rough: .72 })];
const RECIPES = {
  // walls and plaster; 青砖 grey brick for the upper-storey wall panels
  brick: R('plaster', 1.6, 0x6e7476, { contrast: .5, normal: .4, rough: .88, bricks: [.24, .055, .008] }),
  limewash: R('limewash', 2.2, 0xe4e3de, { normal: .5, rough: .9 }), plaster: R('plaster', 2.2, 0xdcdbd5, { normal: .5, rough: .9 }),
  moss_wall: R('moss', 2.5, 0x76804f, { normal: .8, rough: .95 }),
  // timber
  wood_light: R('redwood', 1.4, 0x7e5236, { normal: .7, rough: .7 }), furniture: R('redwood', 1.0, 0x5f3825, { normal: .5, rough: .55 }),
  boat: R('redwood', 1.4, 0x6a4029, { normal: .7 }), hull: R('redwood', 1.4, 0x4a2e20, { normal: .7 }),
  bark: R('wood', .8, 0x5f4b3c, { normal: 1, rough: .95 }), sign: R('redwood', .8, 0x3d2619, { normal: .5, rough: .6 }),
  // roofs
  tile: R('tile', 1.6, 0x4c4d4f, { rough: .7 }), tile_a: R('tile', 1.6, 0x48494b, { rough: .7 }), tile_b: R('tile', 1.6, 0x525355, { rough: .7 }),
  tile_c: R('tile', 1.6, 0x434446, { rough: .7 }), tile_d: R('tile', 1.6, 0x58595b, { rough: .7 }), tile_trim: R('tile', 1.6, 0x3d3e40, { rough: .7 }),
  // stone
  ashlar: R('ashlar', 1.8, 0x939a99, { contrast: .7 }), stone_dark: R('ashlar', 1.8, 0x767d7c), flagstone: R('slab', 3.0, 0x9a8a76, { rough: .8 }), curb: R('ashlar', 1.4, 0x757d7d, { contrast: .6 }),
  // Bridges (青石桥): dark cool deck and steps, pale carved railings, warm weathered walls,
  // a darker arch ring (券石) and deep joints.
  bridge_deck: R('slab', 1.6, 0x5f686c, { contrast: .8, normal: .8, rough: .62 }),
  bridge_rail: R('plaster', 1.2, 0xc9c7bd, { contrast: .45, normal: .35, rough: .7 }),
  bridge_cap: R('plaster', 1.2, 0xa9a89f, { contrast: .5, normal: .35, rough: .7 }),
  bridge_wall: R('ashlar', 1.6, 0x9b9184, { contrast: .85, normal: 1, rough: .85 }),
  arch_ring: R('ashlar', 1.0, 0x6e7371, { contrast: .8, normal: 1, rough: .8 }),
  bridge_joint: R(null, 1, 0x3e4241, { rough: .9 }),
  step_light: R('slab', 1.4, 0x9aa1a0, { contrast: .7, normal: .7, rough: .7 }),
  joint: R('ashlar', 1.8, 0x7e8483, { contrast: .7 }), rock: R('ashlar', 2.4, 0x8a857c), cobble: R('slab', 3.0, 0x857869, { rough: .85 }),
  grass: R('moss', 2.5, 0x6f9446, { normal: .8, rough: .95 }),
  // wares, cloth and fittings
  clay: R(null, 1, 0x9c5d3e, { rough: .6 }), pot: R(null, 1, 0x7a4e33, { rough: .45 }), dark_glaze: R(null, 1, 0x4a3226, { rough: .3 }),
  brown_glaze: R(null, 1, 0x8c5c38, { rough: .3 }), celadon: R(null, 1, 0x86a592, { rough: .25 }), china: R(null, 1, 0xebe7dc, { rough: .2 }),
  cobalt: R(null, 1, 0x34528f, { rough: .3 }), glaze: R(null, 1, 0x6f8f7d, { rough: .25 }),
  metal: R(null, 1, 0x56524c, { rough: .5, metal: .7 }), cauldron: R(null, 1, 0x3b3a37, { rough: .55, metal: .6 }), gold: R(null, 1, 0xb8913a, { rough: .35, metal: .9 }),
  red: R(null, 1, 0xa9332b, { rough: .7 }), rib: R(null, 1, 0x7c5c3b, { rough: .7 }), rope: R(null, 1, 0xb49b70, { rough: .95 }),
  sack: R(null, 1, 0xc6b186, { rough: .95 }), woven: R('wood', .35, 0xb38c58, { normal: .6, rough: .9 }), bamboo_light: R(null, 1, 0xc8b077, { rough: .7 }),
  cloth: R(null, 1, 0x3e5a8c, { rough: .95 }), cloth_light: R(null, 1, 0xe5ddcb, { rough: .95 }), linen: R(null, 1, 0xd9cdb3, { rough: .95 }),
  paper: R(null, 1, 0xefe5cc, { rough: .9, lamp: [0xffc27a, .55] }), oiled_paper: R(null, 1, 0xd8b56f, { rough: .6 }), glass: R(null, 1, 0x9db3b4, { rough: .1 }),
  glow: R(null, 1, 0xffd08a, { glow: .8 }),
  // lamp: emissive colour × strength added at dusk and night (weather.lamps).
  lantern: R(null, 1, 0xb3362b, { rough: .7, lamp: [0xff5a2e, 2.2] }),
  flag_front: R(null, 1, 0xe6d9bb, { rough: .9 }), flag_red: R(null, 1, 0xb3352c, { rough: .9 }),
  shadow: R(null, 1, 0x25282b, { rough: .95 }),
  // plants
  leaf_light: R(null, 1, 0x86b24a, { rough: .8 }), leaf_mid: R(null, 1, 0x66984a, { rough: .8 }), leaf_dark: R(null, 1, 0x3e6c37, { rough: .8 }),
  leaf_stem: R(null, 1, 0x5d7a3b, { rough: .8 }), willow_leaf: R(null, 1, 0x8fb84e, { rough: .8 }), bamboo: R(null, 1, 0x8cab4e, { rough: .7 }),
  twig: R(null, 1, 0x4e3e30, { rough: .95 }), pink: R(null, 1, 0xf0b4c3, { rough: .8 }), pink_center: R(null, 1, 0xdd7c9d, { rough: .8 }),
  pink_light: R(null, 1, 0xf6cfd9, { rough: .8 }), pink_pale: R(null, 1, 0xfae5ea, { rough: .8 }),
};
// Object-name suffix (the source material) → recipe.
const SUFFIX = {
  limewash: 'limewash', plaster: 'plaster', 'moss-a': 'moss_wall', 'moss-b': 'moss_wall', wood_light: 'wood_light', furniture: 'furniture',
  'boat-wood': 'boat', dark_hull: 'hull', 'cherry-bark': 'bark', 'willow-bark': 'bark', tile: 'tile', 'tile-a': 'tile_a', 'tile-b': 'tile_b',
  'tile-c': 'tile_c', 'tile-d': 'tile_d', tile_trim: 'tile_trim', ashlar: 'ashlar', stone_dark: 'stone_dark', flagstone: 'flagstone',
  joint: 'joint', rock: 'rock', stone: 'ashlar', 'flag-front': 'flag_front', 'flag-red': 'flag_red',
};
// Chinese object names on decor without a suffix (wares and fittings from the asset sets).
const NAMED = [[/青釉/, 'celadon'], [/褐釉/, 'brown_glaze'], [/土釉|深色.*罐/, 'dark_glaze'], [/青花|钴/, 'cobalt'], [/瓷|白釉/, 'china'],
  [/陶|缸|瓮/, 'clay'], [/罐|壶|盏|碗/, 'pot'], [/朱红|红绳|红/, 'red'], [/描金|金/, 'gold'], [/铁|铜|锡/, 'metal'], [/靛|蓝布/, 'cloth'],
  [/白麻|白布/, 'cloth_light'], [/亚麻|麻/, 'linen'], [/竹编|竹/, 'woven'], [/绳/, 'rope'], [/题字|匾|招牌/, 'sign'], [/纸/, 'oiled_paper'],
  [/椅|凳|桌|案|柜|架|床/, 'furniture']];
// Whitebox material key → recipe when nothing more specific is known.
const DEFAULT = {
  mass: 'limewash', wall: 'limewash', gap: 'shadow', roof: 'tile', roof_mid: 'tile_trim', roof_edge: 'tile_c',
  stone: 'ashlar', stone_dark: 'stone_dark', edge: 'curb', curb: 'curb', joint: 'joint', flagstone: 'flagstone', lane: 'flagstone',
  ground: 'cobble', grass: 'grass', plant: 'leaf_mid', plant_light: 'leaf_light', plant_dark: 'leaf_dark',
};
// Recipe for the upper-storey wall boards: 'limewash' (white like the ground floor) or 'brick' (青砖).
const PANEL = 'limewash';
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
// Picks a recipe name (or a WOOD variant index as 'wood:n') for one whitebox mesh.
function recipeFor(key, objectName) {
  // GLTFLoader turns "货架 · clay.002" into "货架_·_clay002": spaces become "_", dots go.
  // Copies end in digits and sometimes a trailing "_" ("…_stone_dark003_").
  const name = objectName.replace(/[\d_]+$/, '');
  // 临水廊 "挑梁、坐栏和灯笼" bundles the gallery's beams and railings with its lanterns:
  // only the red silk is lantern; the wood stays wood.
  if (/灯笼_·_朱红绢|坐栏和灯笼_·_red/.test(name)) return 'lantern';
  // Bridges: each part its own stone so the deck, railings, walls and arch ring read apart.
  if (/桥面|桥身|拱券|台基/.test(name)) {
    const part = name.match(/·[_\s]*([A-Za-z_]+?)_*$/)?.[1];
    const deck = /桥面/.test(name);
    if (part === 'flagstone') return 'bridge_deck';
    if (part === 'stone_dark') return deck ? 'bridge_cap' : 'arch_ring';
    if (part === 'joint') return 'bridge_joint';
    if (part === 'ashlar') return deck ? 'bridge_rail' : 'bridge_wall';
    if (/台基/.test(name)) return 'bridge_wall';
  }
  if (/踏步_·_浅色青石/.test(name)) return 'step_light';
  const suffix = name.match(/·[_\s]*([A-Za-z][A-Za-z_\-]*?)_*$/)?.[1];
  if (suffix && RECIPES[suffix.replace(/-/g, '_')] && !SUFFIX[suffix]) return suffix.replace(/-/g, '_');
  if (suffix && SUFFIX[suffix]) return SUFFIX[suffix];
  if (key === 'decor' || key === 'timber') {
    for (const [re, recipe] of NAMED) if (re.test(name)) return recipe;
    if (key === 'timber' || suffix === 'wood') return `wood:${hash(name) % WOOD.length}`;
    return ['clay', 'pot', 'woven', 'furniture', 'linen'][hash(name) % 5];
  }
  return DEFAULT[key] ?? null;
}
const recipeOf = (id) => id.startsWith('wood:') ? WOOD[Number(id.slice(5))] : RECIPES[id];

// toon: [colour, pattern] — 0 plain, 1 ashlar, 2 flagstone, 3 roof tiles, 4 planks
const TOON = {
  mass: [0xf5efe2, 0], wall: [0xf5efe2, 0], timber: [0x93603f, 4], decor: [0xa8744c, 4], gap: [0x2c3038, 0],
  roof: [0x4d5866, 3], roof_mid: [0x48525f, 3], roof_edge: [0x3d4652, 3],
  stone: [0xbcc0c4, 1], stone_dark: [0x8f969d, 1], edge: [0xa9aeb3, 1], curb: [0xa9aeb3, 1], joint: [0x9aa0a6, 1],
  flagstone: [0xcfc8b9, 2], lane: [0xc4bba9, 2], ground: [0xcbc1a8, 0], grass: [0x8cc66b, 0],
  plant: [0x5fa452, 0], plant_light: [0x86c65f, 0], plant_dark: [0x3f8a45, 0],
};

const COMMON = /* glsl */ `
varying vec3 vLookPos;
varying vec3 vLookNormal;
uniform vec3 lookCenter;
uniform vec2 lookRadius;
uniform vec3 lookBase;
uniform float lookScale;
float lookMask() {
  return 1.0 - smoothstep(lookRadius.x, lookRadius.y, distance(vLookPos.xz, lookCenter.xz));
}
vec3 lookWeights(vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0));
  return w / (w.x + w.y + w.z);
}`;

function hook(material, variant, uniforms, fragmentDecl, colourCode, normalCode = '', real = false) {
  // three.js caches programs by onBeforeCompile's source, which is the same closure for
  // every look; without a key, flat-colour materials would reuse the textured shader.
  material.customProgramCacheKey = () => `look-${variant}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLookPos;\nvarying vec3 vLookNormal;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vLookPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vLookNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\n${fragmentDecl}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float lm = lookMask();
  vec3 lw = lookWeights(normalize(vLookNormal));
  vec3 lp = vLookPos / lookScale;
  ${colourCode}`);
    if (normalCode) shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normalCode}`);
    if (real) shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, .18 + .2 * (1.0 - lookUp), lookWet * .85);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += lookLamp * lookLamps;`);
  };
}

function realMaterial(id, baseColour, region, textures) {
  const { tex: name, scale, colour, normal: strength, rough, metal, glow, contrast, bricks, lamp } = recipeOf(id);
  // Double-sided like the whitebox: many faces in the town have flipped normals.
  const material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: metal, side: T.DoubleSide });
  if (glow) { material.emissive.setHex(colour); material.emissiveIntensity = glow; }
  material.name = `写实 · ${id}`;
  // Textured: scale the photo so its mean becomes `colour` (components may exceed 1).
  const tint = new T.Color(colour);
  if (name) {
    const mean = new T.Color(AVERAGE[name]);
    tint.setRGB(tint.r / mean.r, tint.g / mean.g, tint.b / mean.b);
  }
  const uniforms = {
    lookCenter: { value: region.center }, lookRadius: { value: region.radius }, lookBase: { value: baseColour },
    lookScale: { value: scale }, lookTint: { value: tint }, lookStrength: { value: strength },
    lookMap: { value: name ? textures(name) : null }, lookNormal: { value: name ? textures(`${name}-normal`, true) : null },
    lookMean: { value: new T.Color(name ? AVERAGE[name] : 0xffffff) }, lookContrast: { value: contrast },
    lookBrick: { value: new T.Vector3(...(bricks ?? [0, 0, 0])) },
    lookWet: weather.wet, lookLamps: weather.lamps,
    lookLamp: { value: new T.Color(lamp ? lamp[0] : 0).multiplyScalar(lamp ? lamp[1] : 0) },
  };
  const decl = `uniform float lookWet;\nuniform float lookLamps;\nuniform vec3 lookLamp;\nuniform vec3 lookTint;\nuniform vec3 lookMean;\nuniform float lookContrast;\nuniform vec3 lookBrick;
// Staggered brick bond on the dominant projection plane: x = joint mask, y = per-brick shade.
vec2 lookBricks(vec3 p, vec3 w) {
  if (lookBrick.x <= 0.0) return vec2(0.0, 1.0);
  vec2 uv = w.y > max(w.x, w.z) ? p.xz : (w.x > w.z ? p.zy : p.xy);
  vec2 g = uv / lookBrick.xy;
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 cell = floor(g);
  vec2 f = min(fract(g), 1.0 - fract(g)) * lookBrick.xy;
  float joint = 1.0 - step(lookBrick.z, min(f.x, f.y));
  float shade = 0.86 + 0.24 * fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  return vec2(joint, shade);
}\nuniform float lookStrength;\nuniform sampler2D lookMap;\nuniform sampler2D lookNormal;
vec4 lookTri(sampler2D t, vec3 p, vec3 w) {
  return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z;
}`;
  const colourCode = name
    ? 'vec3 lt = lookMean + (lookTri(lookMap, lp, lw).rgb - lookMean) * lookContrast;\n  vec2 bk = lookBricks(vLookPos, lw);\n  lt *= bk.y * (1.0 - 0.45 * bk.x);\n  diffuseColor.rgb = mix(lookBase, lt * lookTint, lm);'
    : 'diffuseColor.rgb = mix(lookBase, lookTint, lm);';
  // Whiteout-blended triplanar normal (world space), converted to view space.
  const normal = name ? `{
  vec3 n = normalize(vLookNormal) * faceDirection;
  vec3 tx = texture2D(lookNormal, lp.zy).xyz * 2.0 - 1.0;
  vec3 ty = texture2D(lookNormal, lp.xz).xyz * 2.0 - 1.0;
  vec3 tz = texture2D(lookNormal, lp.xy).xyz * 2.0 - 1.0;
  tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x);
  ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y);
  tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
  vec3 wn = normalize(tx.zyx * lw.x + ty.xzy * lw.y + tz.xyz * lw.z);
  wn = normalize(mix(n, wn, lookStrength * lm));
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}` : '';
  // Rain: surfaces darken and turn glossy, most on the ground and roofs that face the sky.
  const wetCode = `\n  float lookUp = smoothstep(.3, .9, normalize(vLookNormal).y);\n  diffuseColor.rgb *= 1.0 - lookWet * (.22 + .18 * lookUp);`;
  hook(material, name ? 'real-tex' : 'real-flat', uniforms, decl, colourCode + wetCode, normal, true);
  return material;
}

// Water from the user's references: colour from 江南水乡静谧青灰水纹, ripples (normal map) from
// 灰蓝绿色细腻水面纹理. Both are made tileable and projected in world xz (the river has no UVs);
// two ripple layers drift in different directions so the surface moves without a visible repeat.
const waterTime = { value: 0 };
function realWater(textures, mesh) {
  const material = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: .1, metalness: 0, transparent: true, opacity: .94,
    envMapIntensity: 1.6, specularIntensity: 1 });
  material.name = '写实 · water';
  mesh.onBeforeRender = () => { waterTime.value = performance.now() / 1000; };
  const uniforms = { waterTime, waterMap: { value: textures('water') }, waterNormal: { value: textures('water-normal', true) },
    waterTint: { value: new T.Color(0x3d5f56) }, waterMean: { value: new T.Color(AVERAGE.water) }, waterRain: weather.rain, waterWake: wake, waterWakeBox: wakeBox,
    waterLightDir: weather.lightDir, waterLightColor: weather.lightColor, waterGlint: weather.glint };
  material.customProgramCacheKey = () => 'look-water';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWaterPos;
uniform float waterTime;
uniform sampler2D waterMap;
uniform sampler2D waterNormal;
uniform vec3 waterTint;
uniform vec3 waterMean;
uniform float waterRain;
uniform vec3 waterLightDir, waterLightColor;
uniform float waterGlint;
uniform vec4 waterWake[${WAKE}];
uniform vec4 waterWakeBox;
// Each wake point is a ring spreading at 0.8 m/s and fading over ~7 s; rings dropped along the
// boat's path add up to the V of a wake. Returns the slope (xy) and foam (z) at p.
vec3 waterWakeAt(vec2 p) {
  vec3 w = vec3(0.0);
  if (any(lessThan(p, waterWakeBox.xy)) || any(greaterThan(p, waterWakeBox.zw))) return w;
  for (int i = 0; i < ${WAKE}; i++) {
    vec4 k = waterWake[i];
    if (k.z > 7.0 || k.w <= 0.0) continue;
    vec2 d = p - k.xy;
    float r = length(d);
    float front = .35 + k.z * .8;
    float x = r - front;
    if (abs(x) > .9) continue;
    float fade = k.w * exp(-k.z * .42) * smoothstep(7.0, 5.5, k.z);
    float wave = sin(x * 8.0) * exp(-x * x * 7.0) * fade * 1.3;
    w.xy += wave * d / max(r, 1e-3);
    w.z += smoothstep(.3, .0, abs(x)) * fade * exp(-k.z * .9);
  }
  return w;
}
float waterHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Raindrop rings: one drop per 0.7 m cell, each at its own phase; returns the ring's slope.
vec2 waterRings(vec2 p, float t) {
  vec2 slope = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p / .7 + float(k) * vec2(.37, .71);
    vec2 cell = floor(q);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = cell + vec2(i, j);
      float h = waterHash(c + float(k) * 17.0);
      vec2 centre = c + .5 + .4 * vec2(waterHash(c + 3.7), waterHash(c + 9.1)) - .2;
      float age = fract(t * .9 + h);
      vec2 d = q - centre;
      float r = length(d);
      float ring = sin((r - age * 1.1) * 40.0) * smoothstep(.12, 0.0, abs(r - age * 1.1)) * (1.0 - age);
      slope += ring * d / max(r, 1e-3);
    }
  }
  return slope;
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  // Broad colour drift at 14 m a tile, kept faint so the photo's own pattern never reads as a grid.
  vec3 wc = texture2D(waterMap, vWaterPos.xz / 14.0 + waterTime * vec2(.004, .002)).rgb / waterMean;
  diffuseColor.rgb = waterTint * mix(vec3(1.0), wc, .45);
  vec3 waterN = vec3(0.0, 1.0, 0.0);
  vec3 wakeHere = waterWakeAt(vWaterPos.xz);
  // Foam where the wake is young: pale, broken by the ripple texture.
  float foam = clamp(wakeHere.z * .9, 0.0, 1.0) * smoothstep(.35, .65, texture2D(waterMap, vWaterPos.xz / 1.3).g / waterMean.g * .5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .84, .82), foam * .55);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec2 p = vWaterPos.xz;
    vec3 a = texture2D(waterNormal, p / 3.1 + waterTime * vec2(.021, .013)).xyz * 2.0 - 1.0;
    vec3 b = texture2D(waterNormal, mat2(.8, -.6, .6, .8) * p / 7.3 + waterTime * vec2(-.012, .017)).xyz * 2.0 - 1.0;
    vec2 slope = (a.xy + b.xy) * .5;
    slope += wakeHere.xy * .55;
    if (waterRain > .01) slope += waterRings(p, waterTime) * .6 * waterRain * (1.0 - smoothstep(10.0, 35.0, distance(vWaterPos, cameraPosition)));
    // Calm canal: soften the ripples with distance so far water stays smooth instead of shimmering.
    slope *= .55 * (1.0 - smoothstep(25.0, 140.0, distance(vWaterPos, cameraPosition)) * .7);
    vec3 wn = normalize(vec3(slope.x, 1.0, slope.y));
    normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
    waterN = wn;
  }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  vec3 Vg = normalize(cameraPosition - vWaterPos);
  // Glints only appear near the reflection of the light; skip the rest of the river.
  if (waterGlint > .001 && dot(reflect(-Vg, waterN), waterLightDir) > .82) {
    // 波光粼粼: a fine, fast ripple layer only for glints, so the shading stays calm while
    // thousands of small facets flash toward the sun (or moon).
    vec2 p = vWaterPos.xz;
    vec3 f1 = texture2D(waterNormal, p / .9 + waterTime * vec2(.09, -.05)).xyz * 2.0 - 1.0;
    vec3 f2 = texture2D(waterNormal, mat2(.6, .8, -.8, .6) * p / 1.4 + waterTime * vec2(-.06, .08)).xyz * 2.0 - 1.0;
    float dist = distance(vWaterPos, cameraPosition);
    float fine = mix(.55, .22, smoothstep(15.0, 90.0, dist));
    vec3 gn = normalize(waterN + vec3(f1.x + f2.x, 0.0, f1.y + f2.y) * fine);
    vec3 V = normalize(cameraPosition - vWaterPos);
    float r = max(dot(reflect(-V, gn), waterLightDir), 0.0);
    // Sharp sparkles near, a wider shimmering path far off (where single glints are too small).
    float sparkle = pow(r, mix(1800.0, 380.0, smoothstep(10.0, 120.0, dist))) * mix(2.5, 1.2, smoothstep(10.0, 120.0, dist));
    float path = pow(max(dot(reflect(-V, waterN), waterLightDir), 0.0), 140.0) * .12;
    // Point glints: the surface split into small cells (larger further away), each a tiny facet
    // that re-tilts several times a second; a cell flashes when its facet mirrors the light.
    float size = .07 * exp2(floor(log2(max(1.0, dist / 10.0))));
    vec2 q = p / size + waterTime * vec2(.6, .35);
    vec2 cell = floor(q);
    float beat = floor(waterTime * 5.0 + waterHash(cell) * 5.0);
    vec2 tilt = vec2(waterHash(cell + beat * .37), waterHash(cell.yx + beat * .71)) - .5;
    vec3 facet = normalize(waterN + vec3(tilt.x, 0.0, tilt.y) * .34);
    float hit = smoothstep(.986, .998, dot(reflect(-V, facet), waterLightDir));
    float dot1 = smoothstep(.42, .1, length(fract(q) - .5));
    float glints = hit * dot1 * 2.2 * (1.0 - smoothstep(60.0, 160.0, dist));
    // Capped so the brightest glints stay a soft white instead of blowing out.
    totalEmissiveRadiance += waterLightColor * min(sparkle + path + glints, 1.4) * waterGlint;
  }`);
  };
  return material;
}
let toonRamp = null;
function toonMaterial(key, baseColour, region) {
  const [colour, pattern] = TOON[key];
  if (!toonRamp) {
    toonRamp = new T.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, T.RedFormat);
    toonRamp.minFilter = toonRamp.magFilter = T.NearestFilter;
    toonRamp.needsUpdate = true;
  }
  const material = new T.MeshToonMaterial({ color: 0xffffff, gradientMap: toonRamp, side: T.DoubleSide });
  material.name = `卡通 · ${key}`;
  const uniforms = {
    lookCenter: { value: region.center }, lookRadius: { value: region.radius }, lookBase: { value: baseColour },
    lookScale: { value: 1 }, lookColour: { value: new T.Color(colour) }, lookPattern: { value: pattern },
  };
  const decl = /* glsl */ `uniform vec3 lookColour;\nuniform int lookPattern;
// 1 where a drawn joint line is, on a staggered grid of cell (w, h) metres.
float lookJoints(vec2 uv, vec2 cell, float width) {
  vec2 g = uv / cell;
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 f = min(fract(g), 1.0 - fract(g)) * cell;
  return 1.0 - step(width, min(f.x, f.y));
}`;
  const code = /* glsl */ `
  vec2 uv = lw.y > max(lw.x, lw.z) ? lp.xz : (lw.x > lw.z ? lp.zy : lp.xy);
  float line = 0.0;
  if (lookPattern == 1) line = lookJoints(uv, vec2(0.62, 0.31), 0.022);
  if (lookPattern == 2) line = lookJoints(uv, vec2(0.9, 0.6), 0.03);
  if (lookPattern == 3) line = 1.0 - step(0.045, abs(fract(lp.x / 0.24) - 0.5) * 0.24);
  if (lookPattern == 4) line = 1.0 - step(0.012, min(fract(uv.x / 0.2), 1.0 - fract(uv.x / 0.2)) * 0.2);
  diffuseColor.rgb = mix(lookBase, lookColour * (1.0 - 0.22 * line), lm);`;
  hook(material, 'toon', uniforms, decl, code);
  return material;
}

/**
 * Splits a timber mesh into wall boards and frame by connected parts. The upper-storey walls
 * are built from separate boards, so a part is a board (板壁) when its box is flat (thinnest
 * side under 0.4× the middle side), at least `minWidth` m wide, and its biggest faces stand
 * upright. Posts, beams (square-ish sections) and lattice bars (narrow) stay wood.
 * Returns false if no board was found.
 */
function splitPanels(mesh, wood, brick, minWidth = .15) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const index = g.index ? g.index.array : Array.from({ length: pos.count }, (_, i) => i);
  // Weld by position so parts split along hard edges still count as one.
  const weld = new Map();
  const canon = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`;
    if (!weld.has(key)) weld.set(key, weld.size);
    canon[i] = weld.get(key);
  }
  const parent = new Uint32Array(weld.size).map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  const tris = index.length / 3;
  for (let t = 0; t < tris; t++) {
    const a = find(canon[index[t * 3]]), b = find(canon[index[t * 3 + 1]]), c = find(canon[index[t * 3 + 2]]);
    parent[b] = a; parent[find(c)] = a;
  }
  // Per part: area by face normal, bucketed so opposite faces share a bucket.
  const parts = new Map();
  const va = new T.Vector3(), vb = new T.Vector3(), vc = new T.Vector3(), n = new T.Vector3();
  const normalMatrix = new T.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const scale = mesh.matrixWorld.getMaxScaleOnAxis();
  for (let t = 0; t < tris; t++) {
    va.fromBufferAttribute(pos, index[t * 3]); vb.fromBufferAttribute(pos, index[t * 3 + 1]); vc.fromBufferAttribute(pos, index[t * 3 + 2]);
    n.crossVectors(vb.sub(va), vc.sub(va));
    const area = n.length() / 2 * scale * scale;
    if (!area) continue;
    n.applyMatrix3(normalMatrix).normalize();
    const root = find(canon[index[t * 3]]);
    const part = parts.get(root) ?? { area: 0, buckets: new Map(), tris: [], box: new T.Box3() };
    part.area += area;
    part.tris.push(t);
    part.box.expandByPoint(va.fromBufferAttribute(pos, index[t * 3]));
    part.box.expandByPoint(vb.fromBufferAttribute(pos, index[t * 3 + 1]));
    part.box.expandByPoint(vc.fromBufferAttribute(pos, index[t * 3 + 2]));
    // Opposite faces share a bucket: flip to a canonical hemisphere, quantise to ~20°.
    if (n.x < 0 || (n.x === 0 && n.z < 0)) n.negate();
    const key = `${Math.round(n.x * 3)},${Math.round(n.y * 3)},${Math.round(n.z * 3)}`;
    const bucket = part.buckets.get(key) ?? { area: 0, y: n.y };
    bucket.area += area;
    part.buckets.set(key, bucket);
    parts.set(root, part);
  }
  const woodTris = [], brickTris = [];
  if (import.meta.env.DEV) mesh.userData.panelStats = { parts: parts.size, tris, sample: [] };
  for (const part of parts.values()) {
    let top = { area: 0, y: 1 };
    for (const b of part.buckets.values()) if (b.area > top.area) top = b;
    if (import.meta.env.DEV && mesh.userData.panelStats.sample.length < 12 && part.area > .3)
      mesh.userData.panelStats.sample.push([+part.area.toFixed(2), part.box.getSize(new T.Vector3()).toArray().map((v) => +(v * scale).toFixed(2)), +top.y.toFixed(2)]);
    const d = part.box.getSize(va).multiplyScalar(scale).toArray().sort((a, b) => a - b);
    const panel = Math.abs(top.y) < .35 && d[0] < .4 * d[1] && d[1] >= minWidth;
    (panel ? brickTris : woodTris).push(...part.tris);
  }
  if (!brickTris.length) return false;
  const order = new Uint32Array(index.length);
  let k = 0;
  for (const t of [...woodTris, ...brickTris]) { order[k++] = index[t * 3]; order[k++] = index[t * 3 + 1]; order[k++] = index[t * 3 + 2]; }
  const split = g.clone();
  split.setIndex(new T.BufferAttribute(order, 1));
  split.clearGroups();
  split.addGroup(0, woodTris.length * 3, 0);
  split.addGroup(woodTris.length * 3, brickTris.length * 3, 1);
  mesh.geometry = split;
  mesh.material = [wood, brick];
  return true;
}

/**
 * Re-dress the whitebox. Meshes carry `userData.lookKey` (the whitebox material key);
 * water meshes are listed separately. Returns { sky, fog, water } colours for the page.
 */
export function dressTown({ root, water, look, center, radius = [1e5, 1.1e5], renderer, scene }) {
  if (look !== 'real' && look !== 'toon') return null;
  const region = { center: new T.Vector3(center.x, 0, center.z), radius: new T.Vector2(...radius) };
  const loader = new T.TextureLoader();
  const cache = new Map();
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const textures = (name, linear = false) => {
    if (!cache.has(name)) {
      const t = loader.load(`${base}${name}.jpg`);
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.colorSpace = linear ? T.NoColorSpace : T.SRGBColorSpace;
      t.anisotropy = anisotropy;
      cache.set(name, t);
    }
    return cache.get(name);
  };
  const made = new Map();
  root.updateMatrixWorld(true);
  root.traverse((mesh) => {
    const key = mesh.userData.lookKey;
    if (!mesh.isMesh || !key || !(key in TOON)) return;
    const baseColour = [mesh.material].flat()[0].color.clone();
    const recipe = look === 'real' ? recipeFor(key, mesh.name) : key;
    if (!recipe) return;
    const id = `${recipe}:${baseColour.getHexString()}`;
    if (!made.has(id)) made.set(id, look === 'real' ? realMaterial(recipe, baseColour, region, textures) : toonMaterial(key, baseColour, region));
    mesh.material = made.get(id);
    // Upper-storey wall boards take the PANEL recipe so the wood frame stands out against them.
    if (look === 'real' && key === 'timber' && /柱梁与隔扇|木榫与面板/.test(mesh.name)) {
      const near = mesh.getWorldPosition(new T.Vector3()).setY(0).distanceTo(region.center) < region.radius.y + 12;
      const brickId = `${PANEL}:${baseColour.getHexString()}`;
      if (near) {
        if (!made.has(brickId)) made.set(brickId, realMaterial(PANEL, baseColour, region, textures));
        splitPanels(mesh, mesh.material, made.get(brickId));
      }
    }
  });
  // Water: one colour everywhere so the river reads as a whole.
  for (const mesh of water) {
    mesh.material = look === 'real'
      ? realWater(textures, mesh)
      : new T.MeshToonMaterial({ color: 0x55c1c6, gradientMap: toonRamp, transparent: true, opacity: .92 });
  }
  if (look === 'real') {
    // Reflections come from the sky dome (sky.js bakes it into scene.environment).
    return { sky: 0xcfd5d2, fog: 0xcfd5d2, sun: 0xffe2b8, sunIntensity: 2.4, hemi: 1.15, exposure: .9 };
  }
  return { sky: 0xbfe4f2, fog: 0xcfeaf3, sun: 0xffffff, sunIntensity: 2.0, hemi: 2.1 };
}
