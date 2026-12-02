import * as T from 'three';

const orbit = (min, max, low, high, bearing, arc) => ({
  minDistance: min, maxDistance: max, minPolarAngle: low, maxPolarAngle: high,
  minAzimuthAngle: bearing - arc, maxAzimuthAngle: bearing + arc,
});

export const viewpoints = {
  bridge: { eye: [3.17, 3.36, 11.95], aim: [-1.30, 2.16, .56], fov: 52, width: .50, limits: orbit(7.8, 19, 1.21, 1.58, .36, .14) },
  water: { eye: [-1.35, 1.22, 11.8], aim: [.25, 1.54, .36], fov: 44, width: .44, limits: orbit(6.2, 17, 1.23, 1.605, -.13, .065) },
  tea: { eye: [-2.88, 2.69, 7.25], aim: [-6.73, 1.92, 4.57], fov: 45, width: .48, limits: orbit(2.9, 7.3, 1.15, 1.59, .97, .24) },
  court: { eye: [-4.42, 7.6, -3.47], aim: [-8.14, 1.47, -7.49], fov: 51, width: .54, limits: orbit(6.4, 12, .62, 1.25, .75, .27) },
  river: { eye: [-1.46, 3.15, -2.56], aim: [2.17, 1.64, -12.32], fov: 57, width: .55, limits: orbit(6.4, 13, 1.11, 1.52, -.36, .16) },
  boat: { eye: [.18, 1.56, 9.36], aim: [2.73, .49, 7.21], fov: 45, width: .53, limits: orbit(2.55, 7.1, 1.03, 1.40, -.87, .16) },
  covered: { eye: [3.75, 5.85, -3.73], aim: [5.63, 2.55, -12.76], fov: 60, width: .61, limits: orbit(6.9, 16, .87, 1.52, -.22, .39) },
  harbor: { eye: [1.26, 5.25, 25.10], aim: [.47, 1.44, 19.25], fov: 69, width: .62, limits: orbit(4.8, 14, .80, 1.54, .13, .55) },
  overview: { eye: [24.15, 27.6, 44.8], aim: [.80, -1.85, 6.4], fov: 46, width: .52, limits: orbit(26, 74, .60, 1.16, .54, .57) },
};

export function viewFrame(name, aspect) {
  const frame = viewpoints[name];
  const portrait = aspect < .86;
  const position = new T.Vector3(...frame.eye);
  const target = new T.Vector3(...frame.aim);
  if (portrait && name === 'overview') {
    position.set(10.6, 32.0, 52.0);
    target.set(.44, .55, 5.3);
  } else if (portrait && name === 'water') {
    position.z = 13.9;
    target.x = .4;
  } else if (portrait && name === 'bridge') {
    position.set(2.38, 3.6, 11.2);
    target.set(-.85, 1.99, -.25);
  }
  return {
    position, target, limits: frame.limits,
    fov: portrait ? T.MathUtils.radToDeg(2 * Math.atan(frame.width / aspect)) : frame.fov,
  };
}
