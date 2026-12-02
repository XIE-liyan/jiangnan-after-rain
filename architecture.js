import * as T from 'three';
import { surfaceMaterial } from './materials.js';
import { craft } from './craft-assets.js';

const tileMaterial = surfaceMaterial(0xffffff, 'tile', { side: T.DoubleSide });
const rafterMaterial = surfaceMaterial(0x493526, 'wood');

function tileProfile() {
  const positions = [];
  const indices = [];
  const segments = 6;
  for (const z of [-0.5, 0.5]) {
    for (let index = 0; index <= segments; index++) {
      const angle = -Math.PI / 2 + index * Math.PI / segments;
      positions.push(Math.sin(angle) * 0.5, Math.cos(angle), z);
    }
  }
  for (let index = 0; index < segments; index++) {
    const a = index;
    const b = index + segments + 1;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const tileGeometry = tileProfile();
const timberGeometry = new T.BoxGeometry();

export function tileRoof(house, width, eaveHeight, profile, detailed) {
  const edge = profile.at(-1)[0];
  const columns = Math.ceil((width + 0.42) / 0.19);
  const columnWidth = (width + 0.42) / columns;
  const rows = Math.ceil(edge / 0.245);
  const rowWidth = edge / rows;
  const groups = (detailed && craft.tiles.length === 3 ? craft.tiles : [tileGeometry])
    .map((geometry) => ({ mesh: new T.InstancedMesh(geometry,tileMaterial,columns*(rows*2+1)), count:0 }));
  const rafters = new T.InstancedMesh(timberGeometry, rafterMaterial, columns * 2);
  const item = new T.Object3D();
  const color = new T.Color();
  let rafter = 0;

  function heightAt(z) {
    for (let n = 1; n < profile.length; n++) {
      const [end, endHeight] = profile[n];
      if (z <= end) {
        const [start, startHeight] = profile[n - 1];
        return T.MathUtils.lerp(startHeight, endHeight, (z - start) / (end - start));
      }
    }
    return profile.at(-1)[1];
  }

  function stampTile(x, y, z, rotationX, rotationY, w, h, length, tint, variant = 0) {
    item.position.set(x, y, z);
    item.rotation.set(rotationX, rotationY, 0);
    item.scale.set(w, h, length);
    item.updateMatrix();
    const group = groups[variant % groups.length];
    group.mesh.setMatrixAt(group.count,item.matrix);
    group.mesh.setColorAt(group.count++,color.setHex(tint));
  }

  const slate = [0x3e454a,0x41494a,0x485255,0x3b4347,0x4d5251,0x373e44,0x574a47];
  for (let column = 0; column < columns; column++) {
    const x = (column + 0.5 - columns / 2) * columnWidth;
    for (const side of [-1, 1]) {
      for (let row = 0; row < rows; row++) {
        const z = (row + 0.5) * rowWidth;
        const rise = heightAt(z - rowWidth * 0.5) - heightAt(z + rowWidth * 0.5);
        const tilt = Math.atan2(rise, rowWidth);
        const variation = Math.abs((column * 29 ^ row * 13 ^ side * 83) % slate.length);
        const irregular = Math.sin(column*5.1+row*6.9)*.008;
        const edgeTile = row === rows - 1;
        const repair = ((column*17+row*31+side*5)%79===0);
        const kind = edgeTile ? 1 : repair ? 2 : 0;
        stampTile(x + irregular, eaveHeight + heightAt(z) + 0.018 + irregular * .35,
          side*(z+irregular*1.3), side*tilt+(edgeTile?.05:0), irregular,
          columnWidth*(edgeTile?.992:.969), .058+irregular*.46,
          Math.hypot(rowWidth,rise)*(edgeTile?1.03:1.13), slate[repair ? 6 : variation],kind);
      }
      item.position.set(x, eaveHeight - 0.115, side * (edge - 0.19));
      item.rotation.set(side * 0.19, 0, 0);
      item.scale.set(0.075, 0.115, 0.45);
      item.updateMatrix();
      rafters.setMatrixAt(rafter++, item.matrix);
    }
    stampTile(x, eaveHeight + profile[0][1] + 0.079, 0, 0, Math.PI / 2,
      0.255, 0.13, columnWidth * 1.065, slate[(column * 5) % slate.length]);
  }
  for (const {mesh,count} of groups) {
    mesh.count = count;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    house.add(mesh);
  }
  rafters.castShadow = true;
  rafters.receiveShadow = true;
  house.add(rafters);
}

export function addWindowFrame(frame, { width, height, door }) {
  const edge = door ? 0.078 : 0.054;
  frame(width + edge * 2, edge, 0, height + edge / 2);
  frame(edge, height, -(width + edge) / 2, height / 2);
  frame(edge, height, (width + edge) / 2, height / 2);
  if (door) {
    frame(0.038, height, 0, height / 2);
    for (const x of [-width * 0.22, width * 0.22]) {
      frame(0.028, height * 0.86, x, height * 0.50);
    }
  } else {
    frame(width + edge * 2, edge, 0, -edge / 2);
    frame(width, 0.034, 0, height * 0.27);
    frame(width, 0.034, 0, height * 0.65);
    for (const x of [-width * 0.28, 0, width * 0.28]) frame(0.027, height, x, height / 2);
  }
}
