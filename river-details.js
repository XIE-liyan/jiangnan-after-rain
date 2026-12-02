import * as T from 'three';
import { plasterMaterial, stoneMaterial, surfaceMaterial } from './materials.js';
import { chimneySmoke } from './smoke.js';
import { makeRiverbed, upperLandingZ, waterBank } from './river-field.js';
import { distantCanopies } from './bank-trees.js';

const wood = surfaceMaterial(0x593b27, 'wood');
const plank = surfaceMaterial(0x7a5030, 'wood');
const dark = surfaceMaterial(0x323934, 'tile');
const limestone = stoneMaterial(0x929181);
const plaster = plasterMaterial(0xd2c3a5);
const brass = new T.MeshStandardMaterial({ color: 0x917551, roughness: .47, metalness: .35 });
const black = new T.MeshStandardMaterial({ color: 0x37302a, roughness: .78 });
const cloth = new T.MeshStandardMaterial({ color: 0x61717a, roughness: .93, side: T.DoubleSide });
const terracotta = new T.MeshStandardMaterial({ color: 0x875d42, roughness: .85 });
const green = new T.MeshStandardMaterial({ color: 0x63725b, roughness: .51 });
const boxGeometry = new T.BoxGeometry();
const up = new T.Vector3(0, 1, 0);

function mesh(parent, geometry, material, x = 0, y = 0, z = 0, shadows = true) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = shadows;
  object.receiveShadow = shadows;
  parent.add(object);
  return object;
}
function box(parent, material, x, y, z, w, h, d) {
  const object = mesh(parent, boxGeometry, material, x, y, z);
  object.scale.set(w, h, d);
  return object;
}
function beam(parent, material, a, b, radius) {
  const object = mesh(parent, new T.CylinderGeometry(radius, radius, 1, 6), material);
  const from = new T.Vector3(...a);
  const to = new T.Vector3(...b);
  const axis = to.clone().sub(from);
  object.position.copy(from).lerp(to, .5);
  object.scale.y = axis.length();
  object.quaternion.setFromUnitVectors(up, axis.normalize());
  return object;
}
function tray(parent, x, y, z, material, width, depth) {
  box(parent, material, x, y, z, width, .045, depth);
  for (const side of [-1, 1]) {
    box(parent, material, x + side * width / 2, y + .025, z, .027, .05, depth);
  }
}
function pottery(parent, x, y, z, radius, height, material) {
  const points = [[0,0],[.66,0],[.88,.14],[1,.70],[.87,.92],[1,.98],[1,1],[.81,1],[.80,.91],[.64,.13]]
    .map(([a,b]) => new T.Vector2(a * radius, b * height));
  return mesh(parent, new T.LatheGeometry(points, 18), material, x, y, z);
}

export function lamp(parent, name, x, y, z, { scale = 1, power = 9, reach = 5.5 } = {}) {
  const housing = new T.Group();
  housing.position.set(x, y, z);
  housing.scale.setScalar(scale);
  parent.add(housing);
  const material = new T.MeshStandardMaterial({ color: 0xc5ae83, emissive: 0xffac52, emissiveIntensity: 0, roughness: .56 });
  const bulb = mesh(housing, new T.CylinderGeometry(.091, .102, .215, 10), material, 0, .146, 0, false);
  mesh(housing, new T.CylinderGeometry(.119,.128,.037,10), black, 0,.028,0);
  mesh(housing, new T.CylinderGeometry(.068,.116,.060,10), brass, 0,.28,0);
  mesh(housing, new T.TorusGeometry(.07,.009,7,20,Math.PI), brass, 0,.318,0);
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    beam(housing, brass, [.100*Math.cos(a),.047,.100*Math.sin(a)],
      [.093*Math.cos(a),.278,.093*Math.sin(a)], .0058);
  }
  const light = new T.PointLight(0xffad5d, 0, reach, 2);
  light.position.set(.02,.20,.105);
  housing.add(light);
  housing.traverse((object) => { if (object.isMesh) object.userData.lamp = name; });
  const at = new T.Vector3();
  let level = name === 'boat' ? 0 : .89;
  const shell = housing.children.filter((object) => object.isMesh);
  return {
    housing,
    get emissive() { return bulb.material.emissiveIntensity; },
    showShell(visible) { for (const mesh of shell) mesh.visible = visible; },
    point: () => housing.getWorldPosition(at),
    update(target, seconds, dt) {
      level = T.MathUtils.damp(level, target, 6, dt);
      bulb.material.emissiveIntensity = level * (2.03 + .07 * Math.sin(seconds * 6.21));
      bulb.material.color.setHex(level > .05 ? 0xd5af75 : 0x7f7767);
      light.intensity = level * power * (1 + .042 * Math.sin(seconds * 4.1 + x));
    },
  };
}

export function dressQuay(scene, boat) {
  const terrace = new T.Group();
  scene.add(terrace);
  terrace.position.set(-6.14, .946, 4.71);
  terrace.rotation.y = Math.PI / 2;
  const steam = chimneySmoke(scene, { x:-5.15, y:2.00, z:5.84, size:.18 }, .96);
  const teaLamp = lamp(terrace,'tea',-.48,.70,.21,{scale:.98,power:10,reach:5.4});
  const shade = new T.Group();
  shade.position.set(-6.10,2.67,4.51);
  shade.rotation.y=Math.PI/2;
  scene.add(shade);
  const slats = new T.Group();
  shade.add(slats);
  const reed = surfaceMaterial(0xa68b5a,'wood');
  const slat = new T.InstancedMesh(boxGeometry,reed,25);
  const slatPose = new T.Object3D();
  const tint = new T.Color();
  slat.castShadow=true;
  slat.receiveShadow=true;
  for(let i=0;i<25;i++){
    slatPose.position.set(0,-i*.039-.013,.007*Math.sin(i*2.5));
    slatPose.scale.set(1.53,.031,.024);
    slatPose.updateMatrix();
    slat.setMatrixAt(i,slatPose.matrix);
    slat.setColorAt(i,tint.setScalar(.81+.19*Math.sin(i*5.2)**2));
  }
  slats.add(slat);
  box(shade,wood,0,.047,0,1.63,.068,.078);
  for(const x of [-.57,.57]) box(slats,plank,x,-.48,.015,.021,.99,.016);
  const roll=mesh(shade,new T.CylinderGeometry(.046,.046,1.56,12),reed,0,-.98,.024);
  roll.rotation.z=Math.PI/2;
  let lift=0;
  const shadePoint=new T.Vector3(-6.08,2.45,4.51);

  const bridgeLamp = lamp(scene,'bridge',-4.57,2.89,1.56,{scale:.93,power:17,reach:8});
  beam(scene,wood,[-4.62,1.85,1.56],[-4.62,2.94,1.56],.049);
  box(scene,limestone,-4.62,1.85,1.56,.22,.15,.26);

  const boatLamp = lamp(boat,'boat',-.12,.21,.62,{scale:.63,power:3.2,reach:2.4});
  tray(boat,.055,.196,.56,plank,.37,.22);
  pottery(boat,.18,.226,.57,.046,.050,green);
  pottery(boat,.04,.23,.50,.034,.051,terracotta);
  box(boat,wood,0,.21,1.047,.48,.08,.164);
  const basket = pottery(boat,-.09,.151,1.36,.138,.19,plank);
  for(let i=0;i<5;i++){
    const band = mesh(boat,new T.TorusGeometry(.124+i*.002,.0065,5,18),wood,-.09,.197+i*.025,1.36);
    band.rotation.x=Math.PI/2;
  }
  const cover = box(boat,cloth,-.08,.345,1.36,.25,.025,.22);
  cover.rotation.y = .16;
  basket.rotation.y=.36;
  const hat = mesh(boat,new T.ConeGeometry(.178,.10,24,1,true),plank,.04,.275,-1.13);
  hat.rotation.z=.15;
  for(const [x,y,z] of [[4.83,.952,5.81],[5.11,.952,5.88],[-6.1,.953,6.91]]) {
    pottery(scene,x,y,z,.185,.305,terracotta);
    const rim=mesh(scene,new T.TorusGeometry(.181,.014,7,22),wood,x,y+.291,z);
    rim.rotation.x=Math.PI/2;
  }
  // Reed screen and a covered side yard break up the vessel-side bank.
  for (let i=0;i<19;i++) {
    const z=6.29+i*.139;
    beam(scene, i%3===0?plank:wood,[7.1,.96,z],[7.1,1.74+(i%4)*.039,z],.028);
  }
  for(const y of [1.16,1.62]) beam(scene,wood,[7.1,y,6.27],[7.1,y,8.81],.04);

  // A smaller, timber landing marks the bend beyond the stone bridge.
  const landing = new T.Group();
  const z=upperLandingZ;
  landing.position.set(waterBank(-1,z),0,z);
  landing.rotation.y=-.55;
  scene.add(landing);
  for(let i=0;i<5;i++){
    const treadY=.90-i*.108;
    box(landing,limestone,.025+i*.152,treadY-.07,0,.185,.15,1.40);
  }
  for(let i=0;i<8;i++){
    box(landing,i%3?wood:plank,.84+i*.088,.428,0,.083,.072,1.43);
  }
  for(const [x,dz] of [[.78,-.62],[.78,.62],[1.43,-.62],[1.43,.62]]){
    box(landing,wood,x,.35,dz,.092,.85,.094);
  }
  box(landing,wood,1.17,.727,.62,.68,.065,.057);
  pottery(landing,.33,.74,-.50,.094,.14,terracotta);

  return { lamps: { tea: teaLamp, bridge: bridgeLamp, boat: boatLamp }, steam, shadePoint,
    updateShade(amount,dt,time,instant) {
      lift=instant?amount:T.MathUtils.damp(lift,amount,6.4,dt);
      slats.scale.y=1-.94*lift;
      roll.position.y=-.976*slats.scale.y;
      roll.scale.setScalar(1+.32*lift);
      slats.rotation.x=.024*Math.sin(time*2.4)*(1-lift);
    },
  };
}

export function distantStreet(scene) {
  const background = new T.Group();
  scene.add(background);
  makeRiverbed(background,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.91,side:T.DoubleSide,
  }),-21.28,-15);
  function bank(points) {
    const shape = new T.Shape(points.map(([x,z]) => new T.Vector2(x,-z)));
    const geometry = new T.ExtrudeGeometry(shape,{depth:2.785,bevelEnabled:false});
    const terrain = mesh(background,geometry,limestone,0,-1.92,0);
    terrain.rotation.x = -Math.PI/2;
  }
  bank([[-32,25],[-17.03,25],[-17.03,-15],[waterBank(-1,-15),-15],[8.03,-16.4],[13,-18],[18,-20],[22,-21.3],[27,-22],[-32,-30]]);
  bank([[17.03,25],[29,25],[33,-29],[22,-19.4],[18.2,-18.5],[13.24,-16.7],[waterBank(1,-15),-15],[17.03,-15]]);
  const distantGround = new T.Mesh(new T.PlaneGeometry(162,148),
    new T.MeshStandardMaterial({color:0x4f5b51,roughness:.94}));
  distantGround.rotation.x = -Math.PI/2;
  distantGround.position.set(0,-1.91,-12);
  background.add(distantGround);
  distantCanopies(background);
  const walls = [
    [-5.9,-18.0,3.7,1.45,2.8], [-2.0,-18.7,3.3,1.68,3.9],
    [2.9,-19.3,3.8,1.8,3.1], [8.6,-20.5,4.1,1.9,3.4],
    [13.1,-16.0,2.7,2.8,3.7], [-12.4,-16.5,3.8,3.1,3.5],
    [7.35,-21.9,4.7,3.0,3.35], [10.4,-24,3.9,2.5,4.1],
    [16.6,-15.55,3.9,2.95,3.24], [20.12,-17.32,3.6,3.2,4.27],
  ];
  const glow = new T.MeshStandardMaterial({color:0xb5a07a,emissive:0xffba64,emissiveIntensity:0,roughness:.88});
  for (const [index,[x,z,w,d,h]] of walls.entries()) {
    const building=new T.Group();
    building.rotation.y=Math.sin(index*2.11)*.27;
    building.position.set(x,.865,z);
    background.add(building);
    box(building,plaster,0,h/2,0,w,h,d);
    box(building,limestone,0,.12,0,w+.12,.25,d+.12);
    for(const sign of [-1,1]){
      const tile=box(building,dark,0,h+d*.13,sign*d*.29,w+.48,.15,d*.79);
      tile.rotation.x=sign*.45;
    }
    const gable=new T.Shape([new T.Vector2(-d*.54,0),new T.Vector2(d*.54,0),new T.Vector2(0,d*.26)]);
    const wallTop=mesh(building,new T.ExtrudeGeometry(gable,{depth:w,bevelEnabled:false}),plaster,-w*.5,h,0);
    wallTop.rotation.y=Math.PI/2;
    box(building,dark,0,h+d*.29,0,w+.58,.122,.16);
    for(const offset of [-.26,.24]){
      box(building,wood,w*offset,h*.59,d/2+.02,.43,.72,.13);
      box(building,index%3===0?glow:dark,w*offset,h*.59,d/2+.09,.32,.59,.044);
      box(building,wood,w*offset,h*.59,d/2+.12,.045,.59,.048);
    }
    if (index===2 || index===5) {
      for(let i=0;i<9;i++){
        const a=i*1.91;
        const dx=.76*Math.cos(a);
        const dz=.83*Math.sin(a);
        const bamboo=new T.MeshStandardMaterial({color:i%3===0?0x52613f:0x61724c,roughness:.88});
        beam(background,bamboo,[x+dx,0,z+1.6+dz],[x+dx+.31,3.7+i*.165,z+1.6+dz],.034);
        for(const height of [2.5,3.2,3.8]){
          const leaf=mesh(background,new T.SphereGeometry(.56,8,6),bamboo,x+dx+.19,height,z+1.6+dz);
          leaf.scale.set(1.16,.25,.85);
        }
      }
    }
  }
  return { group: background, setLight: (level) => { glow.emissiveIntensity = level*.67; } };
}
