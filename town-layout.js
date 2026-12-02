import * as T from 'three';
import { animateTextile, townModel } from './town-models.js';
import { bankEdge, waterY } from './river-field.js';

export const bankTop = .915;
export const southEnd = 25;
export const townWidth = 17;
export const teaPlace = { x:-5.13, z:5.25, scale:.85 };
const facing = Math.PI / 2;

const homes = [
  ['house02', -7.34, 4.67, .49, facing, .60, 10.6, 6.9, 6.4, 8.24],
  ['house01', -7.71, 11.13, .48, facing+.06, .83, 10.8, 7.3, 3.2, 4.87],
  ['house03', -8.13, -7.48, .46, facing-.04, .60, 20.4, 15.6, 4.2, 6.83],
  ['house04',  5.89, 12.92, .56, -facing+.08, 1.50, 12, 7.2, 3.42, 5.0],
  ['house01',  7.81, 4.83, .50, -facing, .83, 10.8, 7.3, 3.2, 4.87],
  ['house05',  8.75, -5.28, .47, -facing-.07, .80, 16.2, 12.6, 4.0, 7.6],
  ['house02', 12.15, 1.28, .43, -.23, .60, 10.6, 6.9, 6.4, 8.24],
  ['house01',  9.31, 20.07, .48, -facing+.13, .83, 10.8, 7.3, 3.2, 4.87],
  ['house04', -4.45, 21.56, .50, facing-.05, 1.50, 12, 7.2, 3.42, 5.0],
  ['house02', -12.75, -1.0, .43, .44, .60, 10.6, 6.9, 6.4, 8.24],
  ['house01', -12.44, 14.56, .42, .27, .83, 10.8, 7.3, 3.2, 4.87],
  ['house01',  13.94, 15.29, .42, -.63, .83, 10.8, 7.3, 3.2, 4.87],
];

const stalls = [
  ['tea', teaPlace.x, teaPlace.z, teaPlace.scale, facing],
  ['banner', -5.84, 3.19, .85, facing+.12],
  ['rack', -6.38, 6.74, .77, facing],
  ['square', -5.48, 7.55, .77, facing+.06],
  ['round', -5.72, 9.01, .84, -.14],
  ['stall', -5.42, 14.20, .91, facing+.08],
  ['long', -6.26, 15.41, .80, facing-.05],
  ['stall', 6.77, 17.54, .83, -facing],
  ['rack', 7.62, 17.08, .76, -facing+.11],
  ['banner', 7.44, 19.2, .72, -facing-.2],
  ['round', 7.45, 15.92, .77, .06],
  ['long', 8.67, 18.38, .74, -facing+.25],
  ['square', 10.28, -2.56, .71, -.33],
];

function bridge(parent, key, z, scale, bottom = .03) {
  const x=(bankEdge(-1,z)+bankEdge(1,z))/2;
  return townModel(parent,key,{ x,y:bottom,z,scale });
}

export function populateTown(parent) {
  const bridgeArch=bridge(parent,'arch',0,[1.04,.91,.92],-.15);
  const bridgeCovered=bridge(parent,'covered',-12.73,[.84,.92,.75],-.02);
  const bridgeFlat=bridge(parent,'flat',17.25,[.94,.57,.84],-.018);
  const surfaces=new Map();
  const windows=new Set();
  const lanterns=new Set();
  const roofs=[];
  function register(obj) {
    obj.traverse((item) => {
      if (!item.isMesh) return;
      for (const material of [item.material].flat()) {
        if (material.name.includes('窗纸')) windows.add(material);
        if (material.name === 'amber') lanterns.add(material);
        if (material.map && /木|石|瓦|hull/i.test(material.name)) {
          surfaces.set(material, material.roughness);
        }
      }
    });
  }
  for (const [key,x,z,scale,rotation,foot,w,d,eave,ridge] of homes) {
    const y=bankTop-foot*scale;
    register(townModel(parent,key,{x,y,z,scale,rotation}));
    roofs.push({ x,y,z,rotation,halfWidth:w*scale/2,halfDepth:d*scale/2,eave:eave*scale,ridge:ridge*scale });
  }
  for (const crossing of [bridgeArch,bridgeCovered,bridgeFlat]) register(crossing);
  roofs.push({x:bridgeCovered.position.x,y:-.02,z:-12.73,rotation:0,halfWidth:5.76,halfDepth:1.71,eave:3.8,ridge:5.08});

  const animated=[];
  for (const [key,x,z,scale,rotation] of stalls) {
    const item=townModel(parent,key,{x,y:bankTop+.065,z,scale,rotation});
    register(item);
    if (key==='banner' || key==='stall') animated.push(animateTextile(item,key==='banner'?.035:.011));
    if (key==='tea' || key==='stall') {
      const radius=(key==='tea'?1.35:.71)*scale;
      roofs.push({x,y:item.position.y,z,rotation,halfWidth:radius,
        halfDepth:(key==='tea'?1.35:.49)*scale,eave:(key==='tea'?2.05:1.65)*scale,
        ridge:(key==='tea'?2.55:2.0)*scale});
    }
  }

  const willows=[
    [-4.86, 1.97,.68,.34], [6.85,-9.63,.62,-.90], [-10.83, 12.52,.53,-.67],
    [5.16, 19.58,.66,1.1],
  ].map(([x,z,scale,rotation]) => townModel(parent,'willow',{x,y:bankTop+.04,z,scale,rotation}));
  const anchors=[];
  for (let n=0;n<24;n++) {
    const a=n*2.399;
    anchors.push(new T.Vector3(.92+Math.cos(a)*.96,3.0+(n%7)*.32,Math.sin(a)*1.58));
  }
  willows[0].userData.leafSources=anchors;
  for (const [x,z,scale,rotation] of [[-5.91,-2.66,.58,.65],[8.13,-9.54,.59,-.4],[-7.71,16.28,.63,.14],[13.18,8.37,.57,.8]]) {
    townModel(parent,'cherry',{x,y:bankTop+.04,z,scale,rotation});
  }
  townModel(parent,'walker',{x:-4.92,y:bankTop+.065,z:8.1,scale:.69,rotation:1.02});
  for (const [x,z,scale,rotation] of [
    [-12.2,-10.0,.71,.4], [-10.75,3.08,.57,.4], [-10.55,18.5,.67,-.78],
    [11.91,5.05,.60,.8], [11.62,-8.06,.71,1.91], [12.49,20.79,.82,1.71],
    [-14.5,22.14,.76,-2.11], [15.05,23.24,.79,.21],
  ]) townModel(parent,'bamboo',{x,y:bankTop+.04,z,scale,rotation});
  for (const [x,z,scale,rotation] of [
    [-5.1,2.85,.62,.73], [-4.80,-3.27,.72,.4], [-4.33,13.53,.61,-.56],
    [5.52,-7.20,.84,.31], [9.10,-2.06,.78,.4], [5.59,17.95,.75,.74],
    [-4.53,15.15,.74,-.93], [-6.76,23.19,.75,.83],
  ]) townModel(parent,'fern',{x,y:bankTop+.035,z,scale,rotation});
  const moored=[
    ['passenger', bankEdge(-1,12.94)+.76,12.94,.57,1.75,.16],
    ['skiff', bankEdge(1,-9.31)-1.0,-9.31,.54,1.22,.15],
    ['cargo', bankEdge(1,21.25)-1.72,21.25,.40,1.43,.28],
  ].map(([key,x,z,scale,rotation,draft]) => {
    const y=waterY-draft;
    const object=townModel(parent,key,{x,y,z,scale,rotation});
    register(object);
    return { object,y };
  });

  return {
    willows,
    roofCover(x,z) {
      let height=0;
      for (const roof of roofs) {
        const dx=x-roof.x,dz=z-roof.z;
        const lx=dx*Math.cos(roof.rotation)-dz*Math.sin(roof.rotation);
        const lz=dx*Math.sin(roof.rotation)+dz*Math.cos(roof.rotation);
        if (Math.abs(lx)<=roof.halfWidth && Math.abs(lz)<=roof.halfDepth) {
          height=Math.max(height,roof.y+T.MathUtils.lerp(roof.ridge,roof.eave,Math.abs(lz)/roof.halfDepth));
        }
      }
      return height;
    },
    wetWatersideHouse(amount) {
      for (const [material,dry] of surfaces) material.roughness=dry*(1-.29*amount);
    },
    setWindowLight(amount) {
      for (const material of windows) material.emissiveIntensity=.12+.82*amount;
      for (const material of lanterns) material.emissiveIntensity=.14+.83*amount;
    },
    updateAssets(time,state) {
      for (const [i,{object,y}] of moored.entries()) {
        object.position.y=y+.016*Math.sin(time*1.29+i*1.9);
        object.rotation.z=.013*Math.sin(time*1.1+i*2);
      }
      for (const update of animated) update(time,state);
    },
  };
}
