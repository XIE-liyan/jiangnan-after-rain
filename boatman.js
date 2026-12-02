import * as T from 'three';
const garment = new T.MeshStandardMaterial({color:0x5b7477,roughness:.92});
const sleeves = new T.MeshStandardMaterial({color:0x495e62,roughness:.93});
const pants = new T.MeshStandardMaterial({color:0x3d4342,roughness:.84});
const straw = new T.MeshStandardMaterial({color:0x9a804c,roughness:.87,side:T.DoubleSide});
const rush = new T.MeshStandardMaterial({color:0x645439,roughness:.82});
const skin = new T.MeshStandardMaterial({color:0xb08766,roughness:.86});
const shoe = new T.MeshStandardMaterial({color:0x3e342e,roughness:.86});
const globe = new T.SphereGeometry(1,16,10);
const limbGeo = new T.CylinderGeometry(1,1,1,9);
const up = new T.Vector3(0,1,0);

export function seatedBoatman(boat, oar) {
  const figure = new T.Group();
  boat.add(figure);
  function shape(geometry, material, at, scale) {
    const result = new T.Mesh(geometry,material);
    result.position.set(...at);
    result.scale.set(...scale);
    result.castShadow = true;
    figure.add(result);
    return result;
  }
  shape(globe, pants,[-.14,.277,1.19],[.151,.071,.133]);
  shape(globe, garment,[-.15,.468,1.31],[.134,.194,.093]).rotation.x = -.18;
  shape(globe,sleeves,[-.14,.581,1.286],[.156,.049,.088]);
  shape(globe,skin,[-.143,.663,1.26],[.042,.067,.042]);
  shape(globe,skin,[-.142,.731,1.239],[.070,.090,.067]);
  shape(globe,skin,[-.141,.729,1.177],[.028,.029,.018]);
  shape(globe,shoe,[-.14,.768,1.267],[.074,.056,.053]);
  const hat = shape(new T.ConeGeometry(.161,.101,29,1,true),straw,
    [-.149,.811,1.238],[1,1,1]);
  hat.rotation.x = -.07;
  for (let i=0;i<5;i++){
    const h = .768+i*.012;
    const band = shape(new T.TorusGeometry(.154-i*.019,.0025,5,26),rush,
      [-.149,h,1.24],[1,1,1]);
    band.rotation.set(Math.PI/2-.07,0,0);
  }
  const leftFoot = [-.218,.209,.94];
  const rightFoot = [-.070,.209,.91];
  shape(globe,shoe,leftFoot,[.046,.035,.085]);
  shape(globe,shoe,rightFoot,[.048,.036,.088]);
  for (const side of [-1,1]) {
    shape(globe,pants,[-.145+side*.073,.294,1.069],[.068,.065,.170]).rotation.x=.23;
    shape(globe,pants,[-.145+side*.073,.248,.976],[.046,.070,.056]);
  }

  const arm = shape(limbGeo,garment,[0,0,0],[.041,1,.038]);
  const forearm = shape(limbGeo,sleeves,[0,0,0],[.030,1,.030]);
  const hand = shape(globe,skin,[0,0,0],[.035,.025,.029]);
  const restingArm = shape(limbGeo,garment,[0,0,0],[.043,1,.039]);
  const restingForearm = shape(limbGeo,sleeves,[0,0,0],[.031,1,.032]);
  shape(globe,skin,[-.242,.324,1.068],[.035,.023,.037]);
  const delta = new T.Vector3();
  const joint = (item,a,b) => {
    delta.subVectors(b,a);
    item.position.copy(a).lerp(b,.5);
    item.scale.y = delta.length() + .021;
    item.quaternion.setFromUnitVectors(up,delta.normalize());
  };
  joint(restingArm,new T.Vector3(-.253,.582,1.281),new T.Vector3(-.298,.414,1.209));
  joint(restingForearm,new T.Vector3(-.298,.414,1.209),new T.Vector3(-.241,.326,1.068));
  const shoulder = new T.Vector3(-.015,.58,1.265);
  const elbow = new T.Vector3();
  const grip = new T.Vector3();

  function update(seconds, moving) {
    oar.localToWorld(grip.set(-.26,.011,.003));
    figure.worldToLocal(grip);
    elbow.set(.074,.427,1.286 + (moving ? Math.sin(seconds*4.3)*.045 : 0));
    joint(arm,shoulder,elbow);
    joint(forearm,elbow,grip);
    hand.position.copy(grip);
  }
  return { update, figure, arm, forearm, hand };
}
