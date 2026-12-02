import * as T from 'three';
import { seatedBoatman } from './boatman.js';

const vector = (x, y, z) => new T.Vector3(x, y, z);
const dock = vector(2.89, .03, 7.48);
const bollard = vector(4.33, 1.01, 5.67);
const waypoints = [
  dock, vector(2.25,.03,6.1), vector(.77,.03,3.0), vector(.30,.03,-1.2),
  vector(1.07,.03,-5.28), vector(1.79,.03,-8.28), vector(.94,.03,-9.09),
  vector(-.70,.03,-7.06), vector(-1.47,.03,-4.47),
  vector(-1.33,.03,-1.24), vector(-.67,.03,4.4), vector(.65,.03,9.83),
  vector(1.91,.03,10.31), vector(2.89,.03,8.95), dock,
];
const route = new T.CatmullRomCurve3(waypoints);
const up = vector(0, 1, 0);
const duration = 33;

export function sailing(scene, boat, waterY) {
  const ropeMat = new T.MeshStandardMaterial({ color: 0x84694e, roughness: .82 });
  const ropeGeo = new T.CylinderGeometry(.013, .013, 1, 6);
  const rope = Array.from({ length: 5 }, () => {
    const piece = new T.Mesh(ropeGeo, ropeMat);
    scene.add(piece);
    return piece;
  });
  const wake = new T.Group();
  scene.add(wake);
  const wakeGeometry = new T.RingGeometry(.967,1,42,1,Math.PI*.06,Math.PI*.88);
  const trails = Array.from({ length: 5 }, () => {
    const material = new T.MeshBasicMaterial({color:0xb0c5b8,transparent:true,depthWrite:false,opacity:0,side:T.DoubleSide});
    const mesh = new T.Mesh(wakeGeometry,material);
    mesh.rotation.x = -Math.PI/2;
    mesh.renderOrder = 2;
    wake.add(mesh);
    return mesh;
  });
  const oar = new T.Group();
  oar.position.set(.29,.31,1.07);
  boat.add(oar);
  const paddleMat = new T.MeshStandardMaterial({ color: 0x765438, roughness: .86 });
  const stick = new T.Mesh(new T.CylinderGeometry(.018,.019,1.34,8),paddleMat);
  stick.rotation.z = Math.PI / 2;
  stick.position.x = .34;
  const blade = new T.Mesh(new T.SphereGeometry(1,12,7),paddleMat);
  blade.position.set(1.10,-.018,0);
  blade.scale.set(.20,.024,.098);
  oar.add(stick,blade);
  const boatman = seatedBoatman(boat,oar);

  let started = null;
  const point = new T.Vector3();
  const aim = new T.Vector3();
  const axis = new T.Vector3();
  const bow = new T.Vector3();
  const wakePoint = new T.Vector3();
  const ropeStart = new T.Vector3();
  const ropeEnd = new T.Vector3();
  let active = false;
  let progress = 0;
  // Player steering: { x, z, yaw, speed } replaces the scripted route while set.
  let manual = null;

  function ropePosition(start, end, fraction, out) {
    return out.copy(start).lerp(end, fraction).addScaledVector(up, -.36 * fraction * (1 - fraction));
  }

  return {
    visualRig: { oar, boatman, rope },
    get active() { return active; },
    get progress() { return progress; },
    get manual() { return manual !== null; },
    drive(pose) { manual = pose; if (pose) { started = null; active = false; } },
    depart(seconds) {
      if (started === null) {
        started = seconds;
        active = true;
        progress = 0;
      }
    },
    update(seconds) {
      const elapsed = started === null ? 0 : seconds - started;
      if (started !== null && elapsed >= duration + 1.7) {
        started = null;
        active = false;
        progress = 1;
      }
      const moving = manual ? Math.abs(manual.speed) > .06 : active && elapsed >= 1.15;
      const net = manual ? .5 : T.MathUtils.clamp((elapsed - 1.15) / duration, 0, 1);
      const pos = T.MathUtils.smootherstep(net, 0, 1);
      if (active) progress = net;
      if (manual) {
        boat.position.set(manual.x, 0, manual.z);
        boat.rotation.y = manual.yaw;
      } else if (moving) {
        route.getPointAt(pos, point);
        route.getTangentAt(pos, aim);
        boat.position.copy(point);
        boat.rotation.y = Math.atan2(-aim.x, -aim.z);
      } else {
        boat.position.copy(dock);
        boat.rotation.y = -.14;
      }
      boat.rotation.z = Math.sin(seconds * 1.5) * .031;
      boat.rotation.x = Math.sin(seconds * 1.03) * .010;
      boat.position.y = .032 + Math.sin(seconds * 1.4) * .016;
      oar.rotation.y = moving ? Math.sin(seconds * 4.3) * .29 : -.31;
      oar.rotation.z = moving ? -.18 + Math.sin(seconds * 4.3 - .8) * .13 : .13;
      boatman.update(seconds,moving);

      boat.localToWorld(bow.set(.08,.255,-1.61));
      const slack = active ? Math.min(1, elapsed / 1.15) : 0;
      const end = wakePoint.copy(bollard).lerp(bow, slack);
      for (const [i, piece] of rope.entries()) {
        piece.visible = !moving && !manual;
        if (moving || manual) continue;
        ropePosition(bow, end, i / rope.length, ropeStart);
        ropePosition(bow, end, (i+1) / rope.length, ropeEnd);
        axis.subVectors(ropeEnd, ropeStart);
        const length = axis.length();
        piece.visible = length > .005;
        if (!piece.visible) continue;
        piece.position.copy(ropeStart).lerp(ropeEnd,.5);
        piece.quaternion.setFromUnitVectors(up, axis.normalize());
        piece.scale.y = length;
      }
      for (const [i, trail] of trails.entries()) {
        trail.visible = moving && net > .015 && net < .985;
        if (!trail.visible) continue;
        const localZ = 1.5 + i * .29 + .17 * Math.sin(seconds * 4.3 - i * .85);
        boat.localToWorld(trail.position.set(0, 0, localZ));
        trail.position.y = waterY + .011 + i * .0007;
        trail.rotation.set(-Math.PI/2, 0, boat.rotation.y);
        trail.scale.set(.27 + i * .23, .29 + i * .13, 1);
        trail.material.opacity = (.23 - i * .033) * (.65 + .35 * Math.sin(seconds * 4.3 - i));
      }
    },
    frame(outEye, outAim) {
      boat.localToWorld(outEye.set(.06, .96, .92));
      boat.localToWorld(outAim.set(.08, .99, -3.7));
    },
  };
}
