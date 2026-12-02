import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaceMaterial } from './materials.js';
import { bendLeaves } from './foliage-motion.js';

const bark = surfaceMaterial(0x3e3d2c,'wood');
const palette=[0x526a36,0x59753d,0x73854a,0x627a41,0x3b5536,0x7d9052];
const leaf = new T.BufferGeometry();
leaf.setAttribute('position', new T.Float32BufferAttribute([
  0,-.50,0,-.28,-.31,0,-.49,-.02,-.01,-.32,.286,0,
  0,.52,.085,.31,.299,.012,.49,-.012,-.005,.30,-.30,0,0,.011,.087,
],3));
leaf.setIndex(Array.from({length:8},(_,i)=>[i,(i+1)%8,8]).flat());
leaf.computeVertexNormals();
const leafMaterial=bendLeaves(new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.77}));
const vector=(x,y,z)=>new T.Vector3(x,y,z);

function makeCanopy(parent,x,y,z,size,lean,seed,leafPerCrown){
  const tree=new T.Group();
  tree.position.set(x,y,z);
  tree.scale.setScalar(size);
  parent.add(tree);
  const rnd=()=> {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const branches=[];
  const stem=(points,radius,segments=10,sides=7)=>{
    branches.push(new T.TubeGeometry(new T.CatmullRomCurve3(points),segments,radius,sides));
  };
  const trunk=vector(0,.03,0), joint=vector(lean*.46,2.6,.08), tip=vector(lean*1.23,4.62,-.61);
  stem([trunk,vector(-.032,.77,.061),vector(lean*.20,1.67,.019),joint],.195,20,11);
  stem([joint,vector(lean*.66,3.74,-.19),tip],.136,11,9);
  for(let i=0;i<5;i++){
    const a=i*2.39;
    stem([vector(0,.17,0),vector(Math.cos(a)*.25,.085,Math.sin(a)*.25),
      vector(Math.cos(a)*(.29+rnd()*.19),.012,Math.sin(a)*(.30+rnd()*.24))],.063+i*.004,7,6);
  }
  const clusters=[];
  for(let i=0;i<8;i++){
    const a=i*2.399;
    const spread=.76+rnd()*.86;
    const outward=vector(Math.cos(a),0,Math.sin(a));
    const root=joint.clone().lerp(tip,.16+rnd()*.66);
    const shoulder=root.clone().addScaledVector(outward,.45+.18*rnd());
    shoulder.y+=.35+rnd()*.23;
    const crown=root.clone().addScaledVector(outward,spread);
    crown.y+=.52+rnd()*.57;
    crown.x+=lean*.36;
    stem([root,shoulder,crown],.050+rnd()*.023,10,6);
    for(let j=0;j<4;j++){
      const sign=j%2?1:-1;
      const a2=a+sign*(.45+rnd()*.39);
      const center=crown.clone().add(vector(Math.cos(a2)*(.32+rnd()*.65),
        -.10+rnd()*.50,Math.sin(a2)*(.39+rnd()*.64)));
      const pivot=shoulder.clone().lerp(crown,.46+j*.16);
      const spoke=pivot.clone().lerp(center,.69);
      spoke.y+=.19;
      stem([pivot,spoke,center],.012+rnd()*.012,6,4);
      clusters.push(center);
    }
  }
  const woodMesh=new T.Mesh(mergeGeometries(branches),bark);
  woodMesh.castShadow=true;
  woodMesh.receiveShadow=true;
  tree.add(woodMesh);
  for(const mesh of branches)mesh.dispose();
  const bunch=new T.InstancedMesh(leaf,leafMaterial,clusters.length*leafPerCrown);
  const item=new T.Object3D(),color=new T.Color();
  let id=0;
  for(const center of clusters){
    for(let i=0;i<leafPerCrown;i++){
      const theta=rnd()*Math.PI*2;
      const height=rnd()*2-1;
      const r=.16+.59*Math.cbrt(rnd());
      const horizontal=Math.sqrt(1-height*height);
      item.position.copy(center).add(vector(Math.cos(theta)*r*horizontal,
        r*height*.65,Math.sin(theta)*r*horizontal));
      item.rotation.set((rnd()-.5)*1.68,rnd()*Math.PI*2,(rnd()-.5)*.91);
      item.scale.set(.074+rnd()*.074,.102+rnd()*.125,.65);
      item.updateMatrix();
      bunch.setMatrixAt(id,item.matrix);
      bunch.setColorAt(id++,color.setHex(palette[Math.floor(rnd()*palette.length)]).multiplyScalar(.88+.17*rnd()));
    }
  }
  bunch.castShadow=true;
  bunch.receiveShadow=true;
  tree.add(bunch);
  return tree;
}

export function bankCanopies(town,bankHeight) {
  makeCanopy(town,5.35,bankHeight,8.42,1.19,-.71,3817,43);
  makeCanopy(town,-5.74,bankHeight,8.70,1.13,.74,2509,42);
  makeCanopy(town,-12.63,bankHeight,-7.06,.92,.33,5873,36);
  makeCanopy(town,1.12,bankHeight,-14.19,.89,.44,2699,36);
  makeCanopy(town,12.5,bankHeight,-9.94,1.07,.41,1987,33);
}

export function distantCanopies(group) {
  makeCanopy(group,13.9,.865,-22.7,1.47,-.36,4613,19);
  makeCanopy(group,18.6,.865,-16.2,1.22,.30,7199,23);
  makeCanopy(group,4.58,.865,-19.0,1.29,.54,2837,22);
}
