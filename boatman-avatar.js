import * as T from 'three';

const palette = {
  tunic: 0x465f79, trousers: 0x232c39, skin: 0xca926b,
  collar: 0xe5d8b7, sash: 0x818983, hair: 0x20211f, shoes: 0x553b30,
};

export function createBoatmanAvatar() {
  const model = new T.Group();
  const body = new T.Group();
  body.name = 'Body';
  model.add(body);

  const materials = Object.fromEntries(Object.entries(palette).map(([name, color]) =>
    [name, new T.MeshStandardMaterial({ color, roughness: .8 })]));
  function part(parent, color, size, position) {
    const mesh = new T.Mesh(new T.BoxGeometry(...size), materials[color]);
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
  }
  function joint(name, x, y, z = 0, parent = body) {
    const group = new T.Group();
    group.name = name;
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }

  part(body, 'tunic', [.45, .65, .29], [0, 1.22, 0]);
  part(body, 'sash', [.46, .065, .3], [0, 1.02, 0]);
  part(body, 'collar', [.066, .33, .025], [.045, 1.42, .155]).rotation.z = -.57;
  part(body, 'collar', [.062, .18, .025], [-.09, 1.47, .155]).rotation.z = .57;
  part(body, 'skin', [.15, .12, .14], [0, 1.57, 0]);
  part(body, 'skin', [.44, .36, .37], [0, 1.77, .025]);
  part(body, 'hair', [.46, .12, .39], [0, 1.92, .013]);
  part(body, 'hair', [.45, .24, .08], [0, 1.78, -.141]);
  part(body, 'hair', [.155, .12, .14], [0, 2.035, -.045]);

  for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
    part(body, 'hair', [.045, .034, .019], [sign * .102, 1.788, .217]);
    const arm = joint(`${side}Arm`, sign * .305, 1.495);
    part(arm, 'tunic', [.148, .405, .15], [0, -.204, 0]);
    const hand = joint(`${side}HandMiddle1`, 0, -.467, 0, arm);
    part(hand, 'skin', [.105, .13, .12], [0, 0, 0]);

    const leg = joint(`${side}Leg`, sign * .119, .93);
    part(leg, 'trousers', [.185, .78, .18], [0, -.39, 0]);
    part(leg, 'shoes', [.186, .125, .31], [0, -.86, .065]);
  }

  function clip(name, duration, tracks) {
    const times = [0, .25, .5, .75, 1].map((phase) => phase * duration);
    return new T.AnimationClip(name, duration, Object.entries(tracks).map(([target, values]) =>
      new T.NumberKeyframeTrack(target, times, values, T.InterpolateSmooth)));
  }
  function gait(name, duration, stride, arm, bob) {
    return clip(name, duration, {
      'LeftLeg.rotation[x]': [stride, 0, -stride, 0, stride],
      'RightLeg.rotation[x]': [-stride, 0, stride, 0, -stride],
      'LeftArm.rotation[x]': [-arm, 0, arm, 0, -arm],
      'RightArm.rotation[x]': [arm, 0, -arm, 0, arm],
      'Body.position[y]': [0, bob, 0, bob, 0],
    });
  }
  return {
    model,
    clips: [
      clip('idle', 2.4, { 'Body.position[y]': [0, .012, .02, .012, 0] }),
      gait('walk', .86, .38, .27, .045),
      gait('run', .55, .69, .58, .095),
      clip('row', 1.18, {
        'LeftArm.rotation[x]': [-.87, -.57, -.31, -.56, -.87],
        'RightArm.rotation[x]': [-.68, -.4, -.27, -.51, -.68],
        'LeftArm.rotation[z]': [-.35, -.37, -.32, -.36, -.35],
        'RightArm.rotation[z]': [.35, .37, .32, .36, .35],
        'Body.rotation[x]': [-.06, .06, .14, .01, -.06],
        'Body.rotation[y]': [-.08, -.015, .095, .01, -.08],
      }),
      clip('fall', .62, {
        'LeftArm.rotation[z]': [.48, .55, .48, .41, .48],
        'RightArm.rotation[z]': [-.48, -.55, -.48, -.41, -.48],
        'LeftLeg.rotation[x]': [.27, .33, .27, .2, .27],
        'RightLeg.rotation[x]': [-.2, -.27, -.2, -.15, -.2],
      }),
    ],
  };
}
