import * as T from 'three';
import { craft } from './craft-assets.js';
import { stoneMaterial, surfaceMaterial } from './materials.js';
import { teaDrain } from './river-field.js';

const boxGeometry = new T.BoxGeometry();
const stone = stoneMaterial(0x989587);
const coping = stoneMaterial(0x777a70);
const clay = new T.MeshStandardMaterial({ color: 0x745342, roughness: 0.91 });
const glaze = new T.MeshStandardMaterial({ color: 0x56645b, roughness: 0.46 });
const groundShade = new T.MeshStandardMaterial({ color: 0x62513d, roughness: 1 });
const wood = new T.MeshStandardMaterial({ color: 0x674b36, roughness: 0.85 });
const laneMaterial = new T.MeshStandardMaterial({roughness:.86, normalScale:new T.Vector2(.52,.52), color:0xd7d3bf});
const pavingMaterial = new T.MeshStandardMaterial({ roughness:.79, normalScale:new T.Vector2(.58,.58) });
export async function loadTownPaving(anisotropy) {
  const loader = new T.TextureLoader();
  const root = `${import.meta.env.BASE_URL}materials/`;
  const [color,normal,lane,laneNormal] = await Promise.all(['tread.jpg','tread-normal.jpg','lane.jpg','lane-normal.jpg'].map(file=>loader.loadAsync(root+file)));
  color.colorSpace=lane.colorSpace=T.SRGBColorSpace;
  for (const texture of [color,normal,lane,laneNormal]) {
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=Math.min(8,anisotropy);
  }
  pavingMaterial.map=color;
  pavingMaterial.normalMap=normal;
  laneMaterial.map=lane;
  laneMaterial.normalMap=laneNormal;
}

const lanternPaper = new T.MeshStandardMaterial({
  color: 0xa85939, roughness: 0.8, emissive: 0xa34924, emissiveIntensity: 0.12,
});
const greens = [0x697a40, 0x536a3d, 0x788545, 0x495e3b, 0x84834a];

function mesh(group, geometry, material, x, y, z) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  group.add(object);
  return object;
}

function box(group, material, x, y, z, w, h, d) {
  const piece = mesh(group, boxGeometry, material, x, y, z);
  piece.scale.set(w, h, d);
  return piece;
}

function slabs(group, edge, bankTop, southEnd) {
  const list = [];
  const bounds = (side, z) => {
    const first = Math.max(0.32, side === 1 && Math.abs(z - 4.5) < 1.27 ? 1.04 : 0.32);
    const last = Math.min(11.87 - side * edge(side, z), 3.15 + 0.32 * Math.sin(z * 0.32));
    return [first, last];
  };
  for (const side of [-1, 1]) {
    for (let row = 0; row < Math.floor((southEnd+15)/.474); row++) {
      const z = -14.79 + row * 0.474;
      const shore = edge(side, z);
      const z0 = z - 0.216;
      const z1 = z + 0.216;
      const [a, b] = bounds(side, z);
      const inside = Math.max(a, ...[z0, z1].map((end) =>
        bounds(side, end)[0] + side * (edge(side, end) - shore)));
      const outside = Math.min(b, ...[z0, z1].map((end) =>
        bounds(side, end)[1] + side * (edge(side, end) - shore)));
      const expansion = Math.abs(z) < 1.76 ? 0.96 : 0;
      const end = Math.min(11.87 - Math.abs(shore), outside + expansion);
      let start = inside;
      let col = 0;
      while (start < end - 0.18) {
        const width = Math.min(end - start, col === 0 && row % 2 ? 0.35 : 0.68 + 0.17 * Math.sin(col * 8.1 + row * 2.13));
        if (width > 0.16) {
          list.push({
            x: shore + side * (start + width / 2), z, width: width - 0.018,
            height: 0.047 + 0.006 * Math.sin(row * 13.1 + col * 7.9),
            index: (row * 31 + col * 17 + Number(side === 1) * 7) % 9,
          });
        }
        col++;
        start += width;
      }
    }
  }
  const mortar = [0x989690,0x918f86,0x8b8c83,0xa8a39a,0x97968b,0x959286,0xa4a194,0x8a8e85,0x9b978b];
  const shapes = craft.stones.length === 3 ? craft.stones : [boxGeometry];
  const groups = shapes.map((shape) => {
    const slab = shape.clone();
    const positions = slab.getAttribute('position');
    const uv = new Float32Array(positions.count*2);
    for (let i=0;i<positions.count;i++) {
      uv[i*2]=positions.getX(i)+.52;
      uv[i*2+1]=positions.getZ(i)+.57;
    }
    slab.setAttribute('uv',new T.BufferAttribute(uv,2));
    return { mesh:new T.InstancedMesh(slab,pavingMaterial,list.length), count:0 };
  });
  const puddleMaterial = new T.MeshStandardMaterial({
    color:0x5c6964,roughness:.15,metalness:.18,transparent:true,opacity:0,depthWrite:false,
  });
  const puddles = new T.Group();
  const puddle = new T.CircleGeometry(1,18);
  const item = new T.Object3D();
  const tint = new T.Color();
  const white = new T.Color(0xffffff);
  for (const [i, slab] of list.entries()) {
    const settled = Math.sin(i*1.727)*.009+.012*Math.sin(slab.z*2.83+slab.x);
    const laid = slab.height * (1.15+.31*Math.sin(i*2.863));
    item.position.set(slab.x,bankTop+.022+settled,slab.z);
    item.rotation.set(.027*Math.sin(i*5.86),.014*Math.sin(i*7.91),.023*Math.cos(i*7.26));
    item.scale.set(slab.width,laid,.451);
    item.updateMatrix();
    const group = groups[(i*7+Math.floor(i/9))%groups.length];
    group.mesh.setMatrixAt(group.count,item.matrix);
    group.mesh.setColorAt(group.count++,tint.setHex(mortar[slab.index]).lerp(white,.72).multiplyScalar(.85+.16*Math.sin(i*1.19)**2));
    if (settled < -.015 && i % 5 === 0 && Math.abs(slab.z)<11.0 && slab.width>.32) {
      const wet = new T.Mesh(puddle,puddleMaterial);
      wet.rotation.x = -Math.PI/2;
      wet.position.set(slab.x,bankTop+.023+settled+laid*.40,slab.z);
      wet.scale.set(slab.width*.23,.095+.024*Math.sin(i),1);
      wet.receiveShadow = true;
      wet.renderOrder = 1;
      puddles.add(wet);
    }
  }
  for (const {mesh,count} of groups) {
    mesh.count=count;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  group.add(puddles);
  return (moisture) => {
    pavingMaterial.roughness=.79-.39*moisture;
    laneMaterial.roughness=.86-.32*moisture;
    puddles.visible = moisture > .28;
    puddleMaterial.opacity = T.MathUtils.smoothstep(moisture,.28,.86)*.30;
  };
}

function leaves(group, plantings) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([
    0, 0, 0, -0.32, 0.40, 0.13, -0.29, 0.69, 0.16, 0, 1, 0.42,
    0.29, 0.67, 0.16, 0.33, 0.40, 0.13, 0, 0.49, 0.04,
  ], 3));
  geo.setIndex([0,1,6, 1,2,6, 2,3,6, 3,4,6, 4,5,6, 5,0,6]);
  geo.computeVertexNormals();
  const material = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.81 });
  const count = plantings.reduce((total, plant) => total + plant.count, 0);
  const foliage = new T.InstancedMesh(geo, material, count);
  const item = new T.Object3D();
  const tint = new T.Color();
  let instance = 0;
  for (const [index, plant] of plantings.entries()) {
    for (let leaf = 0; leaf < plant.count; leaf++) {
      const angle = leaf * 2.39996 + index * 1.4;
      const radial = (0.5 + 0.5 * Math.sin(leaf * 7.877)) * plant.spread;
      const height = (0.56 + 0.44 * Math.sin(leaf * leaf * 3.28) ** 2) * plant.height;
      item.position.set(plant.x + radial * Math.sin(angle), plant.y, plant.z + radial * Math.cos(angle));
      item.rotation.set(0.53 + 0.30 * Math.sin(leaf * 3.1), angle, 0, 'YXZ');
      item.scale.set(height * 0.33, height, height);
      item.updateMatrix();
      foliage.setMatrixAt(instance, item.matrix);
      foliage.setColorAt(instance++, tint.setHex(greens[(index * 3 + leaf * 7) % greens.length]));
    }
  }
  foliage.castShadow = true;
  foliage.receiveShadow = true;
  group.add(foliage);
}

function pot(group, planting) {
  const { x, y, z, radius } = planting;
  const shape = [
    [0, 0], [radius * 0.62, 0], [radius * 0.88, radius * 0.28],
    [radius * 1.01, radius * 1.41], [radius * 1.13, radius * 1.43],
    [radius * 1.14, radius * 1.60], [radius * 0.94, radius * 1.60], [radius * 0.92, radius * 1.45],
  ].map(([a,b]) => new T.Vector2(a,b));
  mesh(group, new T.LatheGeometry(shape, 18), planting.glazed ? glaze : clay, x, y, z);
  mesh(group, new T.CylinderGeometry(radius * 0.92, radius * 0.92, 0.028, 16),
    groundShade, x, y + radius * 1.49, z);
}

function lantern(group, x, y, z) {
  const rib = new T.CylinderGeometry(0.111, 0.119, 0.22, 8);
  mesh(group, rib, lanternPaper, x, y, z);
  const rim = new T.CylinderGeometry(0.134, 0.134, 0.029, 8);
  mesh(group, rim, wood, x, y - 0.115, z);
  mesh(group, rim, wood, x, y + 0.115, z);
  box(group, wood, x, y + 0.23, z, 0.016, 0.22, 0.017);
  box(group, wood, x, y + 0.34, z + 0.13, 0.056, 0.065, 0.32);
}

export function dressStreets(town, edge, bankTop, southEnd) {
  const group = new T.Group();
  group.name = 'Paving, courtyards and planting';
  town.add(group);
  const moisture = slabs(group, edge, bankTop, southEnd);

  for (const [x,z,w,l,angle] of [
    [-9.9,7.78,7.5,1.12,.01], [-10.50,1.68,8.8,1.12,-.03],
    [9.32,1.45,5.15,1.14,.015], [9.15,15.94,7.18,1.18,.01],
    [-8.28,16.9,9.45,1.32,-.04], [9.55,22.84,6.62,1.29,.04],
  ]) {
    const geometry=new T.PlaneGeometry(w,l);
    const uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*w/1.77,uv.getY(i)*l/1.18);
    const lane=mesh(group,geometry,laneMaterial,x,bankTop+.013,z);
    lane.rotation.order='YXZ';
    lane.rotation.set(-Math.PI/2,angle,0);
    lane.castShadow=false;
  }
  const pots = [
    { x: -5.6, z: 7.70, radius: 0.22, height: 0.50 },
    { x: -5.89, z: 7.48, radius: 0.13, height: 0.32, glazed: true },
    { x: -6.17, z: -2.02, radius: 0.23, height: 0.65, glazed: true },
    { x: 6.53, z: -2.15, radius: 0.23, height: 0.61 },
    { x: 6.21, z: -2.02, radius: 0.14, height: 0.38, glazed: true },
    { x: 6.83, z: 5.83, radius: 0.19, height: 0.53 },
    { x: 7.61, z: 12.52, radius: 0.25, height: 0.64 },
    { x: 8.02, z: 12.48, radius: 0.16, height: 0.42, glazed: true },
    { x: 0.26, z: -13.68, radius: 0.18, height: 0.48 },
  ].map((item) => ({ ...item, y: bankTop + 0.04 }));
  for (const planting of pots) pot(group, planting);

  const beds = [
    [-10.85, 12.15, 1.35, 0.54], [-9.86, 12.13, 0.72, 0.66], [-8.9, 12.07, 0.62, 0.54],
    [10.8, 12.34, 0.64, 0.64], [10.95, 11.83, 0.55, 0.57], [10.01, 12.47, 0.65, 0.48],
    [-10.1, -12.38, 0.88, 0.58], [-5.04, -12.26, 0.67, 0.61],
    [10.68, 0.2, 0.38, 0.38], [-5.31, 2.6, 0.52, 0.30],
  ];
  const plantings = pots.map(({ x, y, z, radius, height }) =>
    ({ x, y: y + radius * 1.48, z, height, spread: radius * 0.63, count: 32 }));
  for (const [x, z, width, height] of beds) {
    box(group, groundShade, x, bankTop + 0.025, z, width, 0.065, 0.56);
    plantings.push({ x, y: bankTop + 0.058, z, height, spread: 0.28, count: 43 });
  }

  for (let i = 0; i < 39; i++) {
    const side = i % 2 ? -1 : 1;
    const z = -14.5 + 28.8 * ((i * 0.6180339) % 1);
    if (Math.abs(z) <= 1.42 || (side === 1 && Math.abs(z - 4.5) <= 1.28)) continue;
    plantings.push({
      x: edge(side, z) + side * (0.30 + 0.05 * Math.sin(i)), y: bankTop - 0.02,
      z, height: 0.11 + 0.16 * Math.sin(i * 12.7) ** 2, spread: 0.085, count: 12,
    });
  }
  leaves(group, plantings);

  lantern(group, -5.65, 2.72, -1.94);
  lantern(group, 5.38, 2.65, -2.08);

  return moisture;
}

export function dressNeighborhood(town, edge, bankTop) {
  const group = new T.Group();
  group.name = 'Workyards and lanes';
  town.add(group);
  const textile = [0xb4ad91,0x626f65,0x8d5d48].map(color =>
    new T.MeshStandardMaterial({color,roughness:.96,side:T.DoubleSide}));
  const bamboo = surfaceMaterial(0x8b764c,'wood');
  const cloths = [];
  const routeStone = craft.stones.length === 3 ? craft.stones : [boxGeometry];

  // Paths turn away from the main quay between the workroom and the back sheds.
  for (const [x0,z0,length,direction] of [[-7.0,7.76,2.24,-1],[-4.79,-11.75,3.35,-1],[7.33,11.96,3.02,1]]) {
    for (let row=0; row<Math.floor(length/.33); row++) {
      for (let col=0; col<2; col++) {
        const tile=mesh(group,routeStone[(row*2+col)%routeStone.length],row%3===0?coping:stone,
          x0+direction*(row+.5)*.33,bankTop+.046+.006*Math.sin(row*4.9+col),z0+(col-.5)*.535);
        tile.scale.set(.323,.079,.512);
        tile.rotation.y=.035*Math.sin(row*3.2+col);
      }
    }
  }

  // Washing area outside the house, set back from the landing tread.
  const washX=6.25, washZ=6.08;
  const bath = [
    [0,0],[.29,0],[.31,.05],[.355,.30],[.348,.318],[.319,.318],[.29,.044],[0,.044],
  ].map(([radius,height])=>new T.Vector2(radius,height));
  mesh(group,new T.LatheGeometry(bath,24),wood,washX,bankTop+.034,washZ);
  for(const y of [.09,.26]) {
    const hoop=mesh(group,new T.TorusGeometry(.305+y*.15,.012,6,24),coping,washX,bankTop+y+.034,washZ);
    hoop.rotation.x=Math.PI/2;
  }
  const washboard=box(group,bamboo,6.58,bankTop+.25,5.94,.36,.55,.038);
  washboard.rotation.z=-.33;
  for(let i=0;i<10;i++) {
    const bar=box(washboard,wood,0,(i-4.5)*.060/.55,.63,.87,.024/.55,.19);
    bar.castShadow=false;
  }

  function dryingLine(x,z) {
    for(const end of [-1,1]) {
      box(group,bamboo,x,bankTop+.89,z+end*.94,.069,1.78,.067);
    }
    const bow=new T.CatmullRomCurve3([new T.Vector3(x,bankTop+1.68,z-.94),
      new T.Vector3(x,bankTop+1.59,z),new T.Vector3(x,bankTop+1.68,z+.94)]);
    mesh(group,new T.TubeGeometry(bow,9,.013,4,false),wood,0,0,0);
    for(let i=0;i<3;i++) {
      const width=[.39,.47,.31][i],height=[.50,.64,.44][i];
      const geometry=new T.PlaneGeometry(width,height,8,6);
      geometry.rotateY(Math.PI/2);
      const fabric=mesh(group,geometry,textile[i],x,bankTop+1.60-height/2,z+(i-1)*.48);
      cloths.push({fabric,base:geometry.attributes.position.array.slice(),height});
    }
  }
  dryingLine(7.90,7.55);
  dryingLine(-5.91,-13.52);

  for(const [x,z] of [[-8.33,1.76],[-7.52,7.10],[6.30,5.39],[6.05,-7.35],[2.13,-11.21]]) {
    const radius=.125+.07*Math.sin(z*13)**2;
    pot(group,{x,y:bankTop+.038,z,radius,glazed:z<0});
  }
  for (const [x,z] of [[-8.15,.93],[8.08,7.53],[4.42,-7.55]]) {
    const table=box(group,wood,x,bankTop+.26,z,.37,.46,.73);
    table.rotation.y=.08*Math.sin(z*4.5);
    for(let i=0;i<5;i++)box(group,bamboo,x-.193,bankTop+.11+i*.075,z,.026,.025,.68);
  }

  // Recessed channel runs out of the tea porch towards the canal.
  const {z:outletZ,head}=teaDrain;
  const outlet=edge(-1,outletZ)-.07;
  const run=outlet-head;
  for (const side of [-1,1]) {
    for(let i=0;i<8;i++) {
      box(group,coping,head+(i+.5)*run/8,bankTop+.046,outletZ+side*.087,run/8-.009,.07,.052);
    }
  }
  const streamMaterial=new T.MeshStandardMaterial({color:0x53736c,roughness:.24,metalness:.22,transparent:true,depthWrite:false});
  const stream=box(group,streamMaterial,(head+outlet)*.5,bankTop+.065,outletZ,run,.006,.122);
  stream.castShadow=false;
  stream.renderOrder=1;
  const runnels=Array.from({length:4},()=> {
    const bit=box(group,streamMaterial,head,bankTop+.070,outletZ,.25,.005,.024);
    bit.castShadow=false;
    return bit;
  });
  const walker=new T.Group();
  group.add(walker);
  const jacket=new T.MeshStandardMaterial({color:0x495450,roughness:.91});
  const paper=new T.MeshStandardMaterial({color:0x9b8059,roughness:.89,side:T.DoubleSide});
  const skin=new T.MeshStandardMaterial({color:0x94785f,roughness:.86});
  const coat=mesh(walker,new T.CylinderGeometry(.194,.227,.53,10),jacket,0,1.04,0);
  coat.scale.z=.63;
  mesh(walker,new T.SphereGeometry(.115,12,8),skin,0,1.48,.025).scale.y=1.14;
  mesh(walker,new T.SphereGeometry(.116,12,7,0,Math.PI*2,0,Math.PI*.49),wood,0,1.52,.025);
  const legs=[];
  for(const side of [-1,1]){
    const leg=new T.Group();
    leg.position.set(side*.097,.80,0);
    walker.add(leg);
    box(leg,jacket,0,-.37,0,.113,.74,.122);
    box(leg,wood,0,-.756,.054,.126,.087,.225);
    legs.push(leg);
    const arm=box(walker,jacket,side*.181,1.055,.074,.092,.43,.093);
    arm.rotation.x=side*.35;
    arm.rotation.z=side*-.12;
  }
  const umbrella=new T.Group();
  umbrella.position.set(.11,1.68,.16);
  walker.add(umbrella);
  mesh(umbrella,new T.ConeGeometry(.58,.235,12,1,true),paper,0,.067,0);
  box(umbrella,wood,0,-.296,0,.028,.74,.028);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const rib=box(umbrella,wood,Math.sin(a)*.284,.066,Math.cos(a)*.284,.012,.009,.607);
    rib.rotation.set(.39,a,0,'YXZ');
  }
  mesh(umbrella,new T.SphereGeometry(.034,8,6),wood,0,.191,0);
  let walking=false;
  return (time,state,dt) => {
    for(const [index,{fabric,base,height}] of cloths.entries()) {
      const p=fabric.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const amount=.5-base[i*3+1]/height;
        p.setX(i,amount*amount*(.04+.025*state.rain)*Math.sin(time*(1.9+state.rain)+index+base[i*3+2]*12+amount*2.4));
      }
      p.needsUpdate=true;
      fabric.geometry.computeVertexNormals();
    }
    streamMaterial.opacity=T.MathUtils.smoothstep(state.moisture,.27,.80)*.39;
    stream.visible=streamMaterial.opacity>.015;
    for(const [i,bit] of runnels.entries()){
      bit.visible=stream.visible;
      bit.position.x=head+run*((time*.45+i*.25)%1);
      bit.position.z=outletZ+Math.sin(time*2.3+i)*.025;
    }
    const stroll=time*.40+.88;
    const walkZ=-11.96+Math.sin(stroll)*.96;
    walker.position.set(edge(-1,walkZ)-.88,bankTop+.042,walkZ);
    const trailX=edge(-1,walkZ+.1)-edge(-1,walkZ-.1);
    const heading=Math.atan2(trailX,.20)+(Math.cos(stroll)>=0?0:Math.PI);
    const turn=heading-walker.rotation.y;
    walker.rotation.y=walking?walker.rotation.y+Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-6*dt)):heading;
    walking=true;
    const stride=.35*Math.sin(time*6.73)*Math.abs(Math.cos(stroll));
    legs[0].rotation.x=stride;
    legs[1].rotation.x=-stride;
    umbrella.visible=state.rain>.16;
    umbrella.rotation.z=.10+.032*Math.sin(time*2.18);
  };
}
