import { loadWupeng } from './town-models.js';

export async function boatPilot(boat, lamp, rig, shadowMap) {
  const { scene: asset } = await loadWupeng();
  function named(name) {
    const node = asset.getObjectByName(name);
    if (!node) throw new Error(`Missing boat component: ${name}`);
    return node;
  }
  const oar = named('PilotOar');
  const hemp = named('PilotRope');
  const wick = named('PilotWickFlame');
  const glass = named('PilotLampGlow');
  const sleeves = [
    [named('PilotUpperSleeve'), rig.boatman.arm],
    [named('PilotForeSleeve'), rig.boatman.forearm],
  ];
  const hand = named('PilotHand');
  const crew = ['PilotBoatman', 'PilotUpperSleeve', 'PilotForeSleeve', 'PilotHand', "Boatman's woven straw hat"]
    .map((name) => asset.getObjectByName(name)).filter(Boolean);
  const sourceOar = [...rig.oar.children];
  const sourceBoat = boat.children.filter((node) => node !== lamp.housing && node !== rig.oar);
  const materials = new Map();
  asset.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    for (const material of [object.material].flat()) {
      if (/(hull|deck|edges|canopy|linen|cotton|boatman|木石更新)/i.test(material.name)) {
        materials.set(material, material.roughness);
      }
    }
  });
  glass.castShadow = false;
  wick.castShadow = false;
  rig.oar.add(oar);
  hemp.removeFromParent();
  const cords = rig.rope.map((segment) => {
    const copy = hemp.clone(true);
    segment.add(copy);
    return copy;
  });
  boat.add(asset);
  let enabled = false;

  return {
    setEnabled(next) {
      enabled = next;
      asset.visible = next;
      oar.visible = next;
      for (const item of cords) item.visible = next;
      for (const item of sourceBoat) item.visible = !next;
      for (const item of sourceOar) item.visible = !next;
      for (const segment of rig.rope) segment.material.visible = !next;
      lamp.showShell(!next);
      shadowMap.needsUpdate = true;
    },
    // Hides the built-in seated boatman while the player character takes his place.
    setCrew(visible) {
      for (const node of crew) node.visible = visible;
      rig.boatman.figure.visible = visible;
      shadowMap.needsUpdate = true;
    },
    update(moisture) {
      if (!enabled) return;
      for (const [mesh, source] of sleeves) {
        mesh.position.copy(source.position);
        mesh.quaternion.copy(source.quaternion);
        mesh.scale.y = source.scale.y;
      }
      hand.position.copy(rig.boatman.hand.position);
      hand.quaternion.copy(rig.boatman.hand.quaternion);
      glass.material.emissiveIntensity = lamp.emissive * .91;
      wick.material.emissiveIntensity = lamp.emissive * 1.32;
      wick.visible = lamp.emissive > .03;
      for (const [material, base] of materials) material.roughness = base * (1 - .30 * moisture);
    },
  };
}
