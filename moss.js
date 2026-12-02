import * as T from 'three';

const tones=[0x526044,0x5e6d4c,0x5a6545,0x6a7551,0x465640,0x76805b];
function contour() {
  const vertices=[0,.28,0];
  const faces=[];
  const count=10;
  for(let row=0;row<2;row++){
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count;
      const margin=(row===0?.51:1)*(.83+.17*Math.sin(a*3.09)+.11*Math.cos(a*4.19));
      vertices.push(Math.cos(a)*margin,row===0?.30+.15*Math.sin(i*2.83):-.035,Math.sin(a)*margin);
    }
  }
  for(let i=0;i<count;i++){
    const next=(i+1)%count;
    faces.push(0,next+1,i+1,i+1,next+1,count+next+1,i+1,count+next+1,count+i+1);
  }
  const data=new T.BufferGeometry();
  data.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  data.setIndex(faces);
  data.computeVertexNormals();
  return data;
}

export function oldGrowth(scene, edge) {
  let seed=703967;
  const rnd=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const spots=[];
  function stonePatch(x,y,z,side,width,height,count,toneBias=0) {
    const lean = (rnd()-.5)*.09;
    for(let i=0;i<count;i++){
      const a=rnd()*Math.PI*2, r=Math.sqrt(rnd());
      const dy=Math.sin(a)*r*height;
      const dz=Math.cos(a)*r*width;
      const size=.008+rnd()**1.68*.034;
      spots.push({ x:x+side*.0015+i*.00006*side, y:y+dy+lean*dz,z:z+dz,
        width:size*(.54+rnd()*.55),height:.0028+rnd()*.0049,length:size*(1.11+rnd()*1.17),
        tilt:side*-Math.PI/2,phase:(rnd()-.5)*.95,tone:(Math.floor(rnd()*5)+toneBias)%tones.length });
    }
  }
  for(let i=0;i<237;i++){
    const z=-12.8+rnd()*25.7;
    const side=i%2===0?1:-1;
    if(Math.abs(z)<1.52||(side===1&&Math.abs(z-4.50)<1.30))continue;
    const edgeX=edge(side,z);
    const y=.092+(rnd()**2)*.35;
    stonePatch(edgeX-side*(.090+rnd()*.014),y,z,-side,.064+rnd()*.139,.010+rnd()*.051,4+i%5);
  }
  // Clusters use the exposed wall plane at the chalk line and broken stone joins.
  for (const [wallX,z0,z1,normal] of [[-6.66,2.22,6.64,1],[6.902,2.82,6.13,-1],[-5.846,-5.82,-2.03,1],[5.797,-5.79,-2.19,-1]]) {
    for(let i=0;i<25;i++){
      const z=z0+rnd()*(z1-z0);
      const offsetY=.16+rnd()**2*.21;
      stonePatch(wallX+normal*.009,.915+offsetY,z,normal,.047+rnd()*.095,.019+rnd()*.040,3+i%4,1);
    }
  }
  for(let row=0;row<7;row++){
    const z=3.57+row*.265;
    const lip=edge(1,4.5)+.65-.4*(row%4)-.238;
    stonePatch(lip,.78-.154*(row%4),z,-1,.068,.024,6,1);
  }
  for (const side of [-1,1]) {
    for(let i=0;i<141;i++){
      const z=-13.3+rnd()*26.4;
      if(Math.abs(z)<1.54||(side===1&&Math.abs(z-4.5)<1.29))continue;
      const line=Math.round((z+14.79)/.474)*.474-14.79+.231;
      const x=edge(side,line)+side*(.39+rnd()**2*.56);
      spots.push({x,y:.927+rnd()*.016,z:line+(rnd()-.5)*.017,
        width:.028+rnd()*.065,height:.004+rnd()*.008,length:.009+rnd()*.013,
        tilt:0,phase:(rnd()-.5)*.58,tone:i%5});
    }
  }

  const material = new T.MeshStandardMaterial({color:0xffffff,roughness:.89,side:T.DoubleSide});
  const growth = new T.InstancedMesh(contour(),material,spots.length);
  const item = new T.Object3D();
  const tint = new T.Color();
  for(const [i,spot] of spots.entries()){
    item.position.set(spot.x,spot.y,spot.z);
    item.rotation.set(0,spot.phase,spot.tilt,'ZXY');
    item.scale.set(spot.width,spot.height,spot.length);
    item.updateMatrix();
    growth.setMatrixAt(i,item.matrix);
    growth.setColorAt(i,tint.setHex(tones[spot.tone]).multiplyScalar(.88+.17*rnd()));
  }
  growth.receiveShadow=true;
  scene.add(growth);
  return (moisture)=>{
    material.color.setScalar(1-.13*moisture);
    material.roughness=.91-.19*moisture;
  };
}
