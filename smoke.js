import * as T from 'three';

const volume = new T.BoxGeometry(5.35, 3.55, 2.95);
const minimum = new T.Vector3(-0.56, -0.10, -1.50);
const maximum = new T.Vector3(4.79, 3.45, 1.45);

export function chimneySmoke(parent, { x, y, z, size }, phase) {
  const origin = new T.Vector3(x, y + 0.046, z);
  const uniforms = {
    source: { value: origin },
    size: { value: size },
    clock: { value: phase },
    minBound: { value: minimum },
    maxBound: { value: maximum },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: /* glsl */ `
      varying vec3 worldPoint;
      void main() {
        worldPoint = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 source, minBound, maxBound;
      uniform float size, clock;
      varying vec3 worldPoint;

      float hash(vec3 p) {
        p = fract(p * .3183099 + vec3(.12, .33, .43)) * 17.;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                       mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                       mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
      }

      float plume(vec3 p) {
        float age = clamp(p.x * .195 + p.y * .139, 0., 1.);
        float gust = sin(clock * .39 - age * 4.1);
        vec3 center = vec3(4.2 * pow(age, 1.55), .105 + 2.35 * age,
                           -.28 * age + .24 * gust * age);
        vec3 delta = p - center;
        float radius = .115 + age * .57;
        float envelope = 1. - smoothstep(.30, 1.23, length(delta / (radius * vec3(1.38, .81, 1.))));
        if (envelope <= .0) return .0;
        vec3 flow = p * vec3(2.95, 2.4, 2.9) - vec3(clock * .82, clock * .55, clock * .16);
        vec3 curl = vec3(sin(p.y * 3.2 - clock * .61), cos(p.x * 2.4 - clock * .57), sin(p.x * 2.9 + clock * .4));
        float texture = noise3(flow + curl * (.30 + age * .43)) * .66
          + noise3(flow * 2.29 - curl * .63) * .24
          + noise3(flow * 4.63) * .10;
        float fade = smoothstep(-.02, .2, p.y) * (1. - smoothstep(.54, 1.04, age));
        return envelope * fade * smoothstep(.21, .78, texture) * (1.22 - age * .38);
      }

      void main() {
        if (!gl_FrontFacing) discard;
        vec3 eye = (cameraPosition - source) / size;
        vec3 ray = normalize(worldPoint - cameraPosition);
        vec3 inverse = 1. / (ray + vec3(1e-6));
        vec3 enter = min((minBound-eye)*inverse, (maxBound-eye)*inverse);
        vec3 exit = max((minBound-eye)*inverse, (maxBound-eye)*inverse);
        float start = max(max(max(enter.x, enter.y), enter.z), 0.);
        float stop = min(min(exit.x, exit.y), exit.z);
        if (stop <= start) discard;
        float stepSize = (stop - start) / 25.;
        float optical = 0.;
        float light = 0.;
        for (int i = 0; i < 25; ++i) {
          vec3 p = eye + ray * (start + (float(i) + .5) * stepSize);
          float density = plume(p);
          optical += density * stepSize;
          light += density * stepSize * clamp(.45 + .2 * p.y - .12 * p.z, .2, 1.);
        }
        float alpha = 1. - exp(-optical * 1.63);
        if (alpha < .003) discard;
        vec3 smoke = mix(vec3(.31, .37, .40), vec3(.65, .68, .64), light / max(optical, .0001));
        gl_FragColor = vec4(smoke, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  // Match the shader's bounds to the visible shell in local plume coordinates.
  const mesh = new T.Mesh(volume, material);
  mesh.scale.setScalar(size);
  mesh.position.copy(origin).addScaledVector(minimum.clone().add(maximum).multiplyScalar(.5), size);
  mesh.renderOrder = 3;
  parent.add(mesh);
  return (time) => { uniforms.clock.value = time + phase; };
}
