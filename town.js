import * as T from 'three';
import { canalSurface, stoneMaterial, surfaceMaterial } from './materials.js';
import { dressStreets } from './streets.js';
import { oldGrowth } from './moss.js';
import { bankCanopies } from './bank-trees.js';
import { bankEdge as edge, makeRiverbed, westTail, eastTail, landing, waterY } from './river-field.js';
import { populateTown, southEnd, townWidth } from './town-layout.js';

const waterHeight = waterY;
const bankHeight = 0.88;
const halfLength = 15;
const outerEdge = townWidth;
const { z: landingZ, halfWidth: landingHalfWidth, inset: landingNotch } = landing;
const unitBox = new T.BoxGeometry();
const clay = (color) => new T.MeshStandardMaterial({ color, roughness: 0.87 });
const palette = {
  base: clay(0x858078),
  bank: clay(0xa5a299),
  street: surfaceMaterial(0x827967,'stone'),
  stone: [0xa09b8f, 0xaaa596, 0x9d998f, 0x928f85, 0xb1ab9b].map(stoneMaterial),
  wood: surfaceMaterial(0x614532, 'wood'),
  trim: surfaceMaterial(0x493123, 'wood'),
  lattice: surfaceMaterial(0x795841, 'wood'),
  recess: clay(0x2d2521),
  canopy: clay(0x292f2c),
  canopyRib: clay(0x494839),
};

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function box(parent, material, width, height, depth, x, y, z) {
  const object = mesh(parent, unitBox, material, x, y, z);
  object.scale.set(width, height, depth);
  return object;
}

function prism(parent, points, depth, material, x = 0, y = 0, z = 0, bevel = 0) {
  const shape = new T.Shape(points.map(([a, b]) => new T.Vector2(a, b)));
  const geometry = new T.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
  });
  return mesh(parent, geometry, material, x, y, z);
}

function ground(parent, outline, depth, material, top) {
  const object = prism(parent, outline.map(([x, z]) => [x, -z]), depth, material, 0, top - depth);
  object.rotation.x = -Math.PI / 2;
  return object;
}

function makeRiver(parent) {
  const inLanding = (z) => Math.abs(z - landingZ) < landingHalfWidth;
  const samples = [
    ...Array.from({ length: (southEnd+halfLength)*2+1 }, (_, index) => -halfLength + index * 0.5),
    landingZ - landingHalfWidth - 0.001, landingZ - landingHalfWidth + 0.001,
    landingZ + landingHalfWidth - 0.001, landingZ + landingHalfWidth + 0.001,
  ].sort((a, b) => a - b);
  const cut = [1, -1].map((side) => samples.map((z) =>
    [edge(side, z) + (side === 1 && inLanding(z) ? landingNotch : 0), z]));

  ground(parent, [[-outerEdge, -15], [outerEdge, -15], [outerEdge, southEnd], [-outerEdge, southEnd]], 0.38, palette.base, -0.60);
  const riverOutline = [...cut[0], ...cut[1].toReversed()];
  const canalFloor = new T.MeshStandardMaterial({ vertexColors:true, roughness:.91, side:T.DoubleSide });
  makeRiverbed(parent,canalFloor,-halfLength,southEnd);
  const water = canalSurface([...eastTail.toReversed(), ...riverOutline, ...westTail], waterHeight);
  parent.add(water);

  for (const [index, side] of [1, -1].entries()) {
    const outline = [...cut[index], [side * outerEdge, southEnd], [side * outerEdge, -halfLength]];
    ground(parent, outline, bankHeight + 0.60, palette.bank, bankHeight);
    ground(parent, outline.map(([x, z], point) => [point < samples.length ? x + side * 0.24 : x, z]),
      0.08, palette.street, bankHeight + 0.035);

    for (let z = -halfLength + 0.25; z < southEnd; z += 0.5) {
      if (side === 1 && Math.abs(z - landingZ) < landingHalfWidth + 0.24) continue;
      const slope = edge(side, z + 0.25) - edge(side, z - 0.25);
      const cap = box(parent, palette.stone[Math.round((z + 15) * 2) % 5], 0.35, 0.15, 0.495,
        edge(side, z) + side * 0.15, bankHeight - 0.035, z);
      cap.rotation.y = Math.atan2(slope, 0.5);
    }

    for (let row = 0; row < 3; row++) {
      for (let z = -14.7 + (row % 2) * 0.27; z < southEnd-.1; z += 0.73) {
        if (side === 1 && Math.abs(z - landingZ) < landingHalfWidth + 0.35) continue;
        const slope = edge(side, z + 0.36) - edge(side, z - 0.36);
        const stone = box(parent, palette.stone[(Math.round(z * 4 + 64) + row) % 5],
          0.16, 0.24, Math.min(0.71, Math.min(z+15,southEnd-z)*2),
          edge(side, z) - side * 0.02, 0.13 + row * 0.238, z);
        stone.rotation.y = Math.atan2(slope, 0.72);
      }
    }
  }
  return water;
}

function makeLanding(parent) {
  const z = landingZ;
  for (let step = 0; step < 8; step++) {
    const top = bankHeight + 0.035 - step * 0.154;
    const x = edge(1, z) + 0.65 - step * 0.40;
    const width = 0.46;
    const nose = 0.023;
    const profile = [
      [x - width / 2, -0.38], [x + width / 2, -0.38], [x + width / 2, top],
      [x - width / 2 + nose, top], [x - width / 2, top - nose],
    ];
    prism(parent, profile, 1.956, palette.stone[(step + 1) % 5], 0, 0, z - 0.978, 0.006);
  }
  for (const side of [-1, 1]) {
    box(parent, palette.stone[3], 0.33, 0.83, 0.32, edge(1, z) + 0.33, 0.69, z + side * 1.17);
  }
}

function makeBoat(parent) {
  const boat = new T.Group();
  boat.position.set(2.89, 0.03, 7.48);
  boat.rotation.y = -0.14;
  parent.add(boat);
  const outline = [[0, -1.78], [0.35, -1.31], [0.49, -0.51], [0.49, 0.48], [0.36, 1.28], [0, 1.84],
    [-0.36, 1.28], [-0.49, 0.48], [-0.49, -0.51], [-0.35, -1.31]];
  const profile = new T.CatmullRomCurve3(outline.map(([x, z]) => new T.Vector3(x, 0, z)), true);
  const count = 52;
  const upper = Array.from({ length: count }, (_, i) => {
    const point = profile.getPoint(i / count);
    point.y = 0.224 + 0.152 * (Math.abs(point.z) / 1.84) ** 2.4;
    return point;
  });

  const plank = [
    { x: 0.50, z: 0.86, y: -0.19 },
    { x: 0.77, z: 0.92, y: -0.064 },
    { x: 0.92, z: 0.98, y: 0.061 },
    { x: 1.00, z: 1.00, y: 0.17 },
    { x: 1.00, z: 1.00, y: 0.224 },
  ];
  const hull = new T.BufferGeometry();
  const vertices = [];
  const faces = [];
  for (const [row, line] of plank.entries()) {
    for (const [i, point] of upper.entries()) {
      vertices.push(point.x * line.x, line.y + (point.y - 0.224) * (0.33 + row * 0.1675), point.z * line.z);
      if (row === plank.length - 1) continue;
      const a = row * count + i;
      const b = row * count + (i + 1) % count;
      faces.push(a, b, a + count, b, b + count, a + count);
    }
  }
  hull.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  hull.setIndex(faces);
  hull.computeVertexNormals();
  const hullMaterial = surfaceMaterial(0x614532, 'wood', { side: T.DoubleSide });
  mesh(boat, hull, hullMaterial);

  const rail = new T.CatmullRomCurve3(upper, true);
  mesh(boat, new T.TubeGeometry(rail, 82, 0.027, 6, true), palette.trim);
  const strake = new T.CatmullRomCurve3(upper.map((p) => new T.Vector3(p.x * 0.94, p.y - 0.116, p.z * 0.99)), true);
  mesh(boat, new T.TubeGeometry(strake, 72, 0.012, 5, true), palette.trim);
  ground(boat, upper.map(({ x, z }) => [x * 0.86, z * 0.91]), 0.07, palette.recess, 0.148);
  for (const z of [-1.24, -1.01, 0.96, 1.19, 1.39]) {
    box(boat, palette.lattice, 0.78 - 0.23 * Math.abs(z - 0.1), 0.042, 0.145, 0, 0.188, z);
  }

  const crown = Array.from({ length: 25 }, (_, n) => {
    const angle = n * Math.PI / 24;
    return [Math.cos(angle) * 0.435, Math.sin(angle) * 0.54];
  });
  prism(boat, [...crown, ...crown.toReversed().map(([x, y]) => [x, y - 0.041])],
    1.62, palette.canopy, 0, 0.246, -0.83);
  for (let rib = 0; rib < 9; rib++) {
    const z = -0.83 + rib * 0.2025;
    const curve = new T.CatmullRomCurve3(crown.map(([x, y]) => new T.Vector3(x * 1.01, y + 0.249, z)));
    mesh(boat, new T.TubeGeometry(curve, 22, rib % 8 === 0 ? 0.018 : 0.008, 5), palette.canopyRib);
  }
  for (const x of [-0.421, 0.421]) {
    box(boat, palette.canopyRib, 0.025, 0.028, 1.665, x, 0.253, -0.021);
  }

  return boat;
}

export function buildTown(scene) {
  const town = new T.Group();
  scene.add(town);
  const water = makeRiver(town);
  makeLanding(town);
  const boat = makeBoat(town);
  const assets = populateTown(town);
  const wetStreets = dressStreets(town, edge, bankHeight + 0.035, southEnd);
  const wetMoss = oldGrowth(town, edge);
  bankCanopies(town, bankHeight+.038);
  return { water, boat, wetStreets, wetMoss, ...assets };
}
