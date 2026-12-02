import * as T from 'three';

export const waterY = .04;
export const landing = { z: 4.5, halfWidth: .985, inset: .88 };
export const teaDrain = { z:3.22, head:-6.44 };
export const upperLandingZ = -11.95;
export const riverExtent = [-5.3, -21.6, 22.5, 25.25];
export const westTail = [[8.03,-16.4],[13.0,-18.0],[18,-20.0],[22,-21.3]];
export const eastTail = [[13.24,-16.7],[18.2,-18.5],[22,-19.4]];
const clamp = T.MathUtils.clamp;
const smooth = T.MathUtils.smoothstep;

export function bankEdge(side, z) {
  const bend = smooth(-z, 6.3, 15);
  const tail = smooth(-z, 12, 15);
  const radius = 3.85 + .13 * Math.sin(z * .23) - .58 * bend - .24 * tail;
  return side * radius + .9 * (z / 15) ** 2 - .038 * z + 5.17*bend + 1.32*tail;
}

function tailBank(side, z) {
  const path = side === 1 ? eastTail : westTail;
  let [lastX, lastZ] = [bankEdge(side,-15),-15];
  for (const [x,nextZ] of path) {
    if (z >= nextZ) return T.MathUtils.lerp(lastX,x,(z-lastZ)/(nextZ-lastZ));
    [lastX,lastZ] = [x,nextZ];
  }
  return lastX;
}

export function waterBank(side, z) {
  if (z < -15) return tailBank(side,z);
  return bankEdge(side,z) + (side === 1 && Math.abs(z-landing.z)<landing.halfWidth ? landing.inset : 0);
}

export function waterDepth(x, z) {
  const west = waterBank(-1,z);
  const east = waterBank(1,z);
  const shore = Math.max(0, Math.min(x-west,east-x));
  const channel = Math.max(0, 1 - Math.abs(x - .49 * (east+west)) / Math.max(.32,(east-west)*.56));
  const rightShelf = Math.exp(-(((z-6.32)/3.35)**2+((x-1.72)/1.44)**2));
  return clamp(.12 + .52 * smooth(shore,.08,2.95) * (.73 + .27*channel)
    - .44*rightShelf + .019*Math.sin(x*2.23+z*1.77), .105,.636);
}

export function currentAt(x,z,out) {
  const lower = waterBank(-1,z);
  const upper = waterBank(1,z);
  const side = Math.min(x-lower, upper-x);
  const speed = .09 + .24*smooth(side,.15,2.55);
  const bendBefore = (waterBank(-1,z-.14)+waterBank(1,z-.14))*.5;
  const bendAfter = (waterBank(-1,z+.14)+waterBank(1,z+.14))*.5;
  const bend = (bendBefore-bendAfter)/.28;
  const swirl = Math.exp(-(((Math.abs(x)-3.05)/.72)**2+((z+2.17)/1.48)**2));
  return out.set(clamp(speed*bend,-.58,.58) + .085*swirl*Math.sin((z+2)*3.15+x),
    -speed + swirl*.26);
}

export function riverTexture() {
  const width=128, height=128;
  const bytes = new Uint8Array(width*height*4);
  const flow = new T.Vector2();
  const [x0,z0,x1,z1]=riverExtent;
  for(let j=0;j<height;j++) for(let i=0;i<width;i++) {
    const x=T.MathUtils.lerp(x0,x1,(i+.5)/width);
    const z=T.MathUtils.lerp(z0,z1,(j+.5)/height);
    currentAt(x,z,flow);
    const offset=(j*width+i)*4;
    bytes[offset] = Math.round(clamp(flow.x/.7+.5,0,1)*255);
    bytes[offset+1] = Math.round(clamp(flow.y/.7+.5,0,1)*255);
    bytes[offset+2] = Math.round(waterDepth(x,z)/.68*255);
    bytes[offset+3] = 255;
  }
  const texture = new T.DataTexture(bytes,width,height);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function makeRiverbed(parent, material, start=-15, end=15) {
  const sections=Math.ceil((end-start)*3.1), across=39;
  const vertices=[], colors=[], indices=[];
  const tint = new T.Color();
  const sand = new T.Color(0x606e55);
  const mud = new T.Color(0x425448);
  for(let j=0;j<=sections;j++){
    const z=T.MathUtils.lerp(start,end,j/sections);
    const west=waterBank(-1,z), east=waterBank(1,z);
    for(let i=0;i<=across;i++){
      const x=T.MathUtils.lerp(west,east,i/across);
      const depth=waterDepth(x,z);
      const r=(.6*Math.sin(x*8.7+z*4.3)+.4*Math.cos(z*10.5-x*7.1));
      vertices.push(x,waterY-depth,z);
      tint.copy(sand).lerp(mud,smooth(depth,.14,.55)).multiplyScalar(.90 + .11*r);
      colors.push(tint.r,tint.g,tint.b);
      if(i&&j){ const k=j*(across+1)+i;indices.push(k,k-across-2,k-across-1,k,k-1,k-across-2); }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const floor=new T.Mesh(geometry,material);
  floor.receiveShadow=true;
  parent.add(floor);
}
