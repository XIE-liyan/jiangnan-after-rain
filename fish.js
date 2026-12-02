import * as T from 'three';
// A blocky red-and-white koi (锦鲤) for the boatman's swimming form, in the same toy style as
// the blocky boatman and the swallow. Faces +Z. Sizes are metres; `scale` is units per metre.
// The body is a chain of four segments so it can swing like a fish: each segment follows the
// one in front with a delay, the tail swinging most.
const colour = (hex, rough = .45) => new T.MeshStandardMaterial({ color: hex, roughness: rough });
const WHITE = colour(0xf4efe6);
const RED = colour(0xd8452b);
const ORANGE = colour(0xe8743a);
const FIN = new T.MeshStandardMaterial({ color: 0xf6e6d8, roughness: .5, transparent: true, opacity: .85 });
const EYE = colour(0x111111, .2);
function box(parent, material, size, at, rotation = [0, 0, 0]) {
  const mesh = new T.Mesh(new T.BoxGeometry(...size), material);
  mesh.position.set(...at);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
export function createFish(scale) {
  const root = new T.Group();
  root.name = 'PlayerFish';
  // `pose` carries pitch and roll; `root` only position and heading.
  const pose = new T.Group();
  pose.scale.setScalar(scale * 1.25);
  root.add(pose);
  // Head: white with a red crown (丹顶), eyes, small barbels.
  const head = new T.Group();
  head.position.z = .16;
  pose.add(head);
  box(head, WHITE, [.15, .14, .14], [0, 0, .05]);
  box(head, RED, [.1, .025, .08], [0, .075, .05]);
  box(head, WHITE, [.1, .08, .05], [0, -.015, .14]);
  for (const s of [1, -1]) {
    box(head, EYE, [.012, .03, .03], [s * .076, .02, .09]);
    box(head, ORANGE, [.008, .008, .05], [s * .035, -.045, .17], [0, s * .4, 0]);
  }
  // Pectoral fins behind the head, flapping slowly.
  const pecs = [];
  for (const s of [1, -1]) {
    const hinge = new T.Group();
    hinge.position.set(s * .075, -.05, 0);
    head.add(hinge);
    box(hinge, FIN, [.09, .008, .06], [s * .045, 0, -.02]);
    pecs.push(hinge);
  }
  // Body segments from the head back: [length, width, height, red patch?]
  const dims = [[.14, .16, .15, true], [.13, .14, .13, false], [.11, .1, .1, true], [.08, .06, .07, false]];
  const segments = [];
  let parent = pose, z = .1;
  for (const [len, w, h, patch] of dims) {
    const joint = new T.Group();
    joint.position.z = parent === pose ? z : -segments.at(-1).len;
    parent.add(joint);
    box(joint, WHITE, [w, h, len], [0, 0, -len / 2]);
    if (patch) {
      box(joint, RED, [w * .9, h * .35, len * .75], [0, h * .35, -len / 2]);
      box(joint, RED, [w * .4, h * .3, len * .5], [w * .3, -h * .1, -len * .55]);
    }
    segments.push({ joint, len });
    parent = joint;
  }
  // Dorsal fin along the first two segments.
  box(segments[0].joint, RED, [.012, .06, .12], [0, .1, -.07]);
  box(segments[1].joint, FIN, [.012, .05, .1], [0, .085, -.05]);
  // Tail: two lobes splayed up and down, the koi's flowing fan.
  const tail = new T.Group();
  tail.position.z = -segments.at(-1).len;
  segments.at(-1).joint.add(tail);
  box(tail, FIN, [.01, .09, .14], [0, .045, -.06], [.45, 0, 0]);
  box(tail, FIN, [.01, .09, .14], [0, -.045, -.06], [-.45, 0, 0]);
  box(tail, RED, [.012, .05, .04], [0, 0, -.015]);

  let phase = 0, bank = 0, pitch = 0;
  return {
    root,
    /** effort 0 (gliding) … 1 (sprint), turn rad/s, climb m/s (+up). */
    update(dt, effort, turn, climb) {
      const rate = 4 + 9 * effort;
      phase += dt * rate;
      const amp = .12 + .22 * effort;
      // Each segment swings later and further than the one in front; turning bends the whole body.
      segments.forEach(({ joint }, i) => {
        joint.rotation.y = Math.sin(phase - i * .9) * amp * (.35 + i * .35) - T.MathUtils.clamp(turn, -3, 3) * .07 * (i + 1);
      });
      tail.rotation.y = Math.sin(phase - 3.6) * amp * 1.6;
      head.rotation.y = -Math.sin(phase + .6) * amp * .25;
      for (const [i, hinge] of pecs.entries()) hinge.rotation.z = (i ? -1 : 1) * (.25 + Math.sin(phase * .5) * .35 * (1 - effort));
      const k = 1 - Math.exp(-5 * dt);
      bank += (T.MathUtils.clamp(-turn * .18, -.6, .6) - bank) * k;
      pitch += (T.MathUtils.clamp(-climb * .22, -.9, .9) - pitch) * k;
      pose.rotation.set(pitch, 0, bank);
    },
    /** Pitch straight from the velocity (for leaps out of the water). */
    setPitch(value) { pitch = value; },
  };
}
