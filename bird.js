import * as T from 'three';

// A blocky swallow (燕子) for the boatman's flight form, in the same toy style as the
// blocky boatman: navy back, white belly, rust throat, forked tail. Faces +Z.
// Sizes are metres; `scale` is the world's units per metre.
const colour = (hex) => new T.MeshStandardMaterial({ color: hex, roughness: .7 });
const BACK = colour(0x1f2a4d);
const BELLY = colour(0xf1ead9);
const THROAT = colour(0xb0532f);
const BEAK = colour(0x2a2420);
const EYE = colour(0x0d0d0d);

function box(parent, material, size, at, rotation = [0, 0, 0]) {
  const mesh = new T.Mesh(new T.BoxGeometry(...size), material);
  mesh.position.set(...at);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createBird(scale) {
  const root = new T.Group();
  root.name = 'PlayerBird';
  // Body is tilted and banked inside `pose`; `root` only carries position and heading.
  const pose = new T.Group();
  pose.scale.setScalar(scale * 1.6);
  root.add(pose);
  box(pose, BACK, [.13, .1, .26], [0, .02, 0]);
  box(pose, BELLY, [.115, .06, .22], [0, -.035, .01]);
  box(pose, BACK, [.11, .1, .1], [0, .045, .15]);
  box(pose, THROAT, [.09, .05, .03], [0, .005, .19]);
  box(pose, BEAK, [.035, .025, .05], [0, .035, .215]);
  for (const s of [1, -1]) box(pose, EYE, [.012, .02, .02], [s * .056, .06, .175]);
  // Forked tail: two long feathers splayed outward.
  for (const s of [1, -1]) box(pose, BACK, [.025, .012, .2], [s * .04, .015, -.2], [0, s * .28, 0]);
  const wings = [];
  for (const s of [1, -1]) {
    const shoulder = new T.Group();
    shoulder.position.set(s * .06, .05, .03);
    pose.add(shoulder);
    // Inner and outer wing, swept back, so the outer half can trail the flap.
    box(shoulder, BACK, [.16, .018, .12], [s * .08, 0, -.01]);
    const elbow = new T.Group();
    elbow.position.set(s * .16, 0, -.01);
    shoulder.add(elbow);
    box(elbow, BACK, [.18, .014, .08], [s * .085, 0, -.04], [0, s * .35, 0]);
    wings.push({ s, shoulder, elbow });
  }
  let phase = 0;
  let bank = 0;
  let pitch = 0;
  return {
    root,
    /**
     * @param dt seconds
     * @param effort 0 glide … 1 hard climb; sets flap speed and depth
     * @param turn signed turn rate (rad/s) for banking
     * @param climb vertical speed in m/s for nose pitch
     */
    update(dt, effort, turn, climb) {
      phase += dt * (5 + 9 * effort);
      const depth = .25 + .6 * effort;
      const flap = Math.sin(phase);
      for (const { s, shoulder, elbow } of wings) {
        shoulder.rotation.z = s * (.15 + depth * flap);
        elbow.rotation.z = s * depth * .6 * Math.sin(phase - .8);
      }
      bank += (T.MathUtils.clamp(-turn * .45, -.8, .8) - bank) * (1 - Math.exp(-5 * dt));
      pitch += (T.MathUtils.clamp(-climb * .09, -.5, .5) - pitch) * (1 - Math.exp(-4 * dt));
      pose.rotation.set(pitch, 0, bank);
      pose.position.y = .02 * scale * Math.sin(phase);
    },
  };
}
