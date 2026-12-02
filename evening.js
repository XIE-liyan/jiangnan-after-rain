import * as T from 'three';
import { chimneySmoke } from './smoke.js';

const ink = new T.MeshStandardMaterial({ color: 0x1c282d, roughness: 0.42, metalness: 0.19 });
const brass = new T.MeshStandardMaterial({ color: 0x856744, roughness: 0.34, metalness: 0.58 });
const clay = new T.MeshStandardMaterial({ color: 0x8e8270, roughness: 0.83 });
const cap = new T.MeshStandardMaterial({ color: 0x364446, roughness: 0.78 });

function block(parent, width, height, depth, x, y, z, material) {
  const mesh = new T.Mesh(new T.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function tray(parent, width, depth, height, y, material) {
  const r = 0.73;
  const x = width / 2;
  const z = depth / 2;
  const outline = new T.Shape();
  outline.moveTo(-x + r, -z);
  outline.lineTo(x - r, -z);
  outline.quadraticCurveTo(x, -z, x, -z + r);
  outline.lineTo(x, z - r);
  outline.quadraticCurveTo(x, z, x - r, z);
  outline.lineTo(-x + r, z);
  outline.quadraticCurveTo(-x, z, -x, z - r);
  outline.lineTo(-x, -z + r);
  outline.quadraticCurveTo(-x, -z, -x + r, -z);
  const base = new T.Mesh(new T.ExtrudeGeometry(outline, {
    depth: height, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.075, bevelSegments: 2,
  }), material);
  base.rotation.x = -Math.PI / 2;
  base.position.y = y;
  base.castShadow = true;
  base.receiveShadow = true;
  parent.add(base);
}

function texture(size, field) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4;
      image.data[index] = image.data[index + 1] = image.data[index + 2] = 255;
      image.data[index + 3] = 255 * field((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1);
    }
  }
  context.putImageData(image, 0, 0);
  return new T.CanvasTexture(canvas);
}

function particle(parent, map, color, blend = T.NormalBlending) {
  const sprite = new T.Sprite(new T.SpriteMaterial({
    map, color, transparent: true, depthWrite: false, blending: blend,
  }));
  parent.add(sprite);
  return sprite;
}

export function exhibitFloor() {
  const material = new T.ShaderMaterial({
    uniforms: {
      center: { value: new T.Color(0x2a414d) },
      edge: { value: new T.Color(0x0a1018) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vGround;
      void main() {
        vGround = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vGround;
      uniform vec3 center;
      uniform vec3 edge;
      void main() {
        float radius = length(vGround.xz * vec2(.88, .64) - vec2(-2.5, -2.));
        float pool = exp(-pow(radius / 23., 2.));
        float contact = smoothstep(12., 13.4, abs(vGround.x))
          + smoothstep(15., 16.4, abs(vGround.z));
        vec3 tone = mix(edge, center, pool) * mix(.46, 1., clamp(contact, 0., 1.));
        gl_FragColor = vec4(tone, 1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const floor = new T.Mesh(new T.PlaneGeometry(230, 230), material);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.97;
  return floor;
}

export function dressEvening(scene) {
  const props = new T.Group();
  scene.add(props);
  const plinth=new T.Group();
  plinth.position.z=5;
  props.add(plinth);
  tray(plinth, 35.8, 41.8, 0.25, -1.85, ink);
  tray(plinth, 35.38, 41.38, 0.055, -1.57, brass);
  tray(plinth, 35.25, 41.25, 0.47, -1.47, ink);
  for (const x of [-15.2, 15.2]) {
    for (const z of [-17.2, 17.2]) {
      block(plinth, 1.64, 0.17, 1.61, x, -1.875, z, ink);
    }
  }

  const chimneys = [
    { x: -7.49, y: 5.17, z: 5.90, size: .89 },
    { x: 12.84, y: 4.74, z: 1.43, size: .70 },
  ];
  for (const chimney of chimneys) {
    const { x, y, z } = chimney;
    block(props, .32, .84, .31, x, y - .43, z, clay);
    block(props, .43, .099, .41, x, y, z, cap);
  }

  const puff = texture(128, (x, y) => {
    const r = Math.hypot(x, y * 1.15);
    const clouds = .64 + .16 * Math.sin(x * 13.1 + y * 4.2)
      + .13 * Math.sin(y * 17.1 - x * 11.5) + .07 * Math.cos(y * 29.4 + x * 19.2);
    return Math.max(0, 1 - r) ** 1.6 * clouds;
  });
  const haloMap = texture(64, (x, y) => Math.max(0, Math.exp(-9.5 * (x * x + y * y)) - 0.008));
  const smoke = chimneys.map((source, i) => chimneySmoke(props, source, i * 3.77));
  const mist = Array.from({ length: 15 }, (_, i) => {
    const sprite = particle(props, puff, 0xadc4c8);
    sprite.renderOrder = 2;
    return { offset: i / 15, sprite };
  });

  const lamps = [
    { x: -5.78, y: 2.69, z: -1.85, power: 13, reach: 7.4, radius: 1.2 },
    { x: 5.47, y: 2.64, z: -1.97, power: 16, reach: 7.8, radius: 1.32 },
    { x: -5.95, y: 2.05, z: 8.95, power: 8, reach: 5.5, radius: 0.82 },
    { x: 7.09, y: 2.35, z: 9.31, power: 8, reach: 5.5, radius: 0.84 },
    { x: -1.26, y: 2.28, z: -12.68, power: 6, reach: 5.2, radius: 0.8 },
  ].map(({x, y, z, power, reach, radius}, i) => {
    const light = new T.PointLight(0xffae5d, power, reach, 2);
    light.position.set(x, y, z);
    props.add(light);
    const halo = particle(props, haloMap, 0xffa459, T.AdditiveBlending);
    halo.position.copy(light.position);
    halo.scale.set(radius, radius, 1);
    return { light, halo, power, phase: i * 2.21 };
  });

  const bridge = new T.PointLight(0xffbc7e, 10, 7.2, 2);
  bridge.position.set(-2.9, 1.72, 2.35);
  props.add(bridge);
  return (seconds, state) => {
    bridge.intensity = 0;
    for (const plume of smoke) plume(seconds);
    for (const { offset, sprite } of mist) {
      const t = seconds * .039 + offset;
      const cycle = t % 1;
      sprite.position.set(.85 * Math.sin(t * 8.4), .23 + .10 * Math.sin(t * 6.283),
        13.3 - cycle * 25.2);
      sprite.scale.set(5.8 + Math.sin(offset * 19.2) * 1.1, .49 + offset * .31, 1);
      sprite.material.opacity = state.mist * (.37 + .075 * Math.sin(offset * 8.3)) * Math.sin(Math.PI * cycle);
    }
    for (const { light, halo, power, phase } of lamps) {
      const ember = 1 + .035 * Math.sin(seconds * 2.8 + phase) + .025 * Math.sin(seconds * 5.2 - phase);
      light.intensity = power * ember * state.lamps * .72;
      halo.material.opacity = .17 * ember * state.lamps;
    }
  };
}
