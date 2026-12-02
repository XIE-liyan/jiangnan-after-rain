import * as T from 'three';
import { craft } from './craft-assets.js';
import { currentAt, waterBank, waterDepth } from './river-field.js';

const sphere = new T.SphereGeometry(1,14,9);
const scales = [.91,.68,.80,.72,.64,.70,.89];
const clamp = T.MathUtils.clamp;
const fishSpace = new T.Vector2();

function makeFish(parent, index) {
  const root = craft.fish ? craft.fish.clone(true) : new T.Group();
  if (!craft.fish) {
    const body = new T.Mesh(sphere,new T.MeshStandardMaterial({color:0x958465,roughness:.54}));
    body.scale.set(.049,.042,.20);
    root.add(body);
  }
  root.scale.setScalar(scales[index]);
  const bend = [];
  root.traverse((mesh) => {
    if (mesh.morphTargetInfluences) bend.push(mesh);
    if (!mesh.isMesh) return;
    mesh.receiveShadow = true;
    if (Array.isArray(mesh.material)) return;
    const mat = mesh.material.clone();
    const hue = [.016,-.045,.03,-.025,.014,.031,-.032][index];
    mat.color.offsetHSL(hue,-.027,Math.sin(index*1.9)*.031);
    mesh.material=mat;
  });
  parent.add(root);
  const phase=index*.91;
  root.position.set(1.55+Math.sin(phase)*.86,-.12,6.10+Math.cos(phase)*1.47);
  return {
    root,bend,velocity:new T.Vector2(Math.sin(phase)*.35,-.39+Math.cos(phase)*.13),
    disturbance:new T.Vector2(),since:-12,stillSeed:phase,
  };
}

function animateFish(flock,time,state,dt,waterHeight) {
  const centerX=1.33 + Math.sin(time*.185)*.72 + Math.sin(time*.36)*.29;
  const centerZ=6.33+Math.sin(time*.258+.6)*1.55+Math.sin(time*.134)*.66;
  const easing=1-Math.exp(-dt*2.85);
  for (const [index,fish] of flock.entries()) {
    const position=fish.root.position;
    const phase=fish.stillSeed + time*(.43+index*.013);
    const age=Math.max(0,time-fish.since);
    const flee=clamp((1-Math.exp(-11*age))*Math.exp(-1.54*age),0,1);
    const goalX=centerX+Math.cos(phase*.99)*(.40+index*.043)-.17*state.rain;
    const goalZ=centerZ+Math.sin(phase*1.23)*(.60+index*.079);
    currentAt(position.x,position.z,fishSpace);
    const vx=clamp((goalX-position.x)*.82,-.62,.62)+fishSpace.x*.63+fish.disturbance.x*flee;
    const vz=clamp((goalZ-position.z)*.77,-.73,.73)+fishSpace.y*.46+fish.disturbance.y*flee;
    let separationX=0,separationZ=0;
    for(const neighbour of flock){
      if(neighbour===fish)continue;
      const dx=position.x-neighbour.root.position.x;
      const dz=position.z-neighbour.root.position.z;
      const distance=dx*dx+dz*dz;
      if(distance>.001&&distance<.115){
        const correction=.032/distance;
        separationX+=correction*dx; separationZ+=correction*dz;
      }
    }
    fish.velocity.x=T.MathUtils.lerp(fish.velocity.x,vx+separationX,easing);
    fish.velocity.y=T.MathUtils.lerp(fish.velocity.y,vz+separationZ,easing);
    const pace=fish.velocity.length();
    position.z=clamp(position.z+fish.velocity.y*dt,3.55,9.28);
    const safeRight = position.z < 5.59 ? 1.41 : 2.79;
    position.x=clamp(position.x+fish.velocity.x*dt,-1.07,safeRight);
    const depth = waterDepth(position.x,position.z);
    const under = Math.min(depth-.06,.082+state.rain*.062+state.mist*.022+index*.006+flee*.049);
    const targetY=waterHeight-clamp(under,.045,.29)+Math.sin(phase*2)*.013;
    position.y=T.MathUtils.lerp(position.y,targetY,Math.min(1,2.4*dt));
    if(pace>.059) {
      const heading=Math.atan2(fish.velocity.x,fish.velocity.y);
      const turn=Math.atan2(Math.sin(heading-fish.root.rotation.y),Math.cos(heading-fish.root.rotation.y));
      fish.root.rotation.y+=turn*Math.min(1,3.1*dt);
      fish.root.rotation.z=T.MathUtils.lerp(fish.root.rotation.z,-turn*.095,easing);
    }
    const tail=Math.sin(time*(7.8+pace*3.9)+fish.stillSeed*1.1)*(.39+.24*pace);
    for(const mesh of fish.bend){
      mesh.morphTargetInfluences[mesh.morphTargetDictionary.TailLeft]=Math.max(0,-tail);
      mesh.morphTargetInfluences[mesh.morphTargetDictionary.TailRight]=Math.max(0,tail);
    }
  }
}

function makeLeafGeometry() {
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    0,-.098,.012, -.021,-.053,.005, -.027,.003,0, -.013,.064,.014, 0,.093,.021,
    .018,.048,.005, .025,-.007,-.001, .015,-.060,.009, -.006,-.004,.02,
  ],3));
  geometry.setIndex(Array.from({length:8},(_,i)=>[i,(i+1)%8,8]).flat());
  geometry.computeVertexNormals();
  return geometry;
}

function leafFall(scene,waterHeight,willow,emitRipple) {
  const geo=makeLeafGeometry();
  const palette=[0x7e8848,0x6e783f,0x93914e,0x7d693b,0x9c814e];
  const leaves=Array.from({length:12},(_,i)=>{
    const material=new T.MeshStandardMaterial({
      color:palette[i%palette.length],side:T.DoubleSide,roughness:.72,transparent:true,depthWrite:false,
    });
    const leaf=new T.Mesh(geo,material);
    leaf.visible=false;
    leaf.scale.setScalar(.56+(i%5)*.112);
    leaf.renderOrder=2;
    scene.add(leaf);
    return { leaf,stage:0,seed:i*1.371,age:0,heading:0,riverTarget:false };
  });
  const start=new T.Vector3();
  const flow=new T.Vector2();
  let elapsed=0;
  let next=.91;
  let cursor=0;
  for(const [index,entry] of leaves.slice(0,4).entries()){
    entry.stage=2;
    entry.leaf.visible=true;
    entry.leaf.position.set(index%2?.37:-.83,waterHeight+.011,1.54+index*2.12);
    entry.leaf.rotation.set(-Math.PI/2,0,index*1.17);
  }
  return (time,state,dt)=>{
    if(dt===0)return;
    elapsed+=dt;
    if(elapsed>=next){
      const entry=leaves.find((leaf)=>leaf.stage===0);
      next=elapsed+2.6+(1-state.rain)*1.04+.58*Math.sin(cursor*2.41);
      if(entry){
        const anchors=willow.userData.leafSources;
        start.copy(anchors[cursor%anchors.length]);
        willow.localToWorld(start);
        entry.riverTarget=cursor%3!==2;
        entry.heading=(entry.riverTarget?.645:.20)+.12*Math.sin(cursor*1.56);
        entry.stage=1;entry.age=0;entry.leaf.visible=true;
        entry.leaf.position.copy(start);
        entry.leaf.material.opacity=.93;
        cursor++;
      }
    }
    for(const entry of leaves){
      if(!entry.stage)continue;
      const {leaf}=entry;
      const p=leaf.position;
      entry.age+=dt;
      if(entry.stage===1){
        const twist=time*2.6+entry.seed;
        p.x+=(entry.heading+.17*Math.sin(twist)+.12*state.rain)*dt;
        p.z+=(.11*Math.cos(twist*.91)+.17+entry.seed*.012)*dt;
        p.y-=(.69+.16*Math.cos(twist*1.31))*dt;
        leaf.rotation.set(twist*1.2,twist*.61,Math.sin(twist)*1.06);
        const west=waterBank(-1,p.z)+.13;
        const onWater=p.x>west&&p.x<waterBank(1,p.z)-.16;
        if(p.y<=(onWater?waterHeight+.012:.964)){
          entry.stage=onWater?2:3;
          entry.age=0;
          p.y=onWater?waterHeight+.012:.968;
          if(onWater)emitRipple(p.x,p.z,time,.29);
        }
      } else if(entry.stage===2){
        currentAt(p.x,p.z,flow);
        p.x+=flow.x*dt;
        p.z+=flow.y*dt;
        p.y=waterHeight+.012+.004*Math.sin(time*4.3+entry.seed);
        leaf.rotation.set(-Math.PI*.49+Math.sin(time*3.1+entry.seed)*.052,0,time*.31+entry.seed);
        if(p.x<=waterBank(-1,p.z)+.069 || p.x>=waterBank(1,p.z)-.069){
          p.x=clamp(p.x,waterBank(-1,p.z)+.072,waterBank(1,p.z)-.072);
          entry.stage=3;entry.age=4;
        }
        leaf.material.opacity=Math.min(.93,Math.max(0,(40-entry.age)*.31));
      } else {
        leaf.rotation.x=-Math.PI/2;
        leaf.material.opacity=Math.min(.93,Math.max(0,(17-entry.age)*.45));
      }
      if((entry.stage===2&&entry.age>40)||(entry.stage===3&&entry.age>17)||p.z<-14){
        entry.stage=0;leaf.visible=false;
      }
    }
  };
}

export function animateCanalLife(scene, waterHeight, willow, emitRipple) {
  const flock=Array.from({length:7},(_,i)=>makeFish(scene,i));
  const fall=leafFall(scene,waterHeight,willow,emitRipple);
  return {
    update(time,state,dt) {
      animateFish(flock,time,state,dt,waterHeight);
      fall(time,state,dt);
    },
    disturb(point,time) {
      let reacting=0;
      for (const fish of flock){
        const dx=fish.root.position.x-point.x;
        const dz=fish.root.position.z-point.z;
        const distance=Math.hypot(dx,dz);
        if(distance>2.7)continue;
        const direction=distance>.025?Math.atan2(dz,dx):fish.stillSeed;
        const force=1.73-.34*distance;
        fish.disturbance.set(Math.cos(direction)*force,Math.sin(direction)*force);
        fish.since=time;
        reacting++;
      }
      return reacting;
    },
  };
}
