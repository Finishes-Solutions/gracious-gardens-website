// Furnished plans share their cached geometry with the building cutaway.
// Import this module only for views that actually show an interior.
import * as T from './three.js';
import { lightField, indoorBounce, scan } from './materials.js?v=3';
import { buildApartment } from './apartments.js?v=3';
import { circulation } from './residences.js';
import { woodlandSheet } from './landscape.js?v=5';
export { environment, relief } from './materials.js?v=3';

const pi = Math.PI;
const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
// The wings reach the outer corners. Only the narrow landing extends
// beyond them, so the wings' diagonal bounds a complete turn.
export const floorDiameter = Math.hypot(29.4,25.5);

// The same six apartments recur throughout the drawings. Combine static
// furniture by finish, then reuse the baked geometry for mirrored units.
function batch(root) {
  const chunks = new Map(), result = new T.Group();
  root.updateMatrixWorld(true);
  root.traverse(node => {
    if (!node.isMesh) return;
    let top = false;
    for (let parent=node; parent; parent=parent.parent) {
      if (parent.userData.wall || parent.userData.ceiling) top = true;
    }
    const mat = node.material;
    const key = [top,mat.type,mat.map?.id,mat.normalMap?.id,mat.normalScale?.x,mat.roughnessMap?.id,mat.roughness,mat.metalness,mat.opacity,
      mat.transparent,mat.side,mat.depthWrite,mat.emissive?.getHex(),mat.emissiveIntensity,
      node.userData.noShadow].join('/');
    if (!chunks.has(key)) chunks.set(key, { top,mat,objects:[],size:0,indices:0 });
    const chunk = chunks.get(key);
    const geo = node.geometry;
    chunk.objects.push(node);
    chunk.size += geo.attributes.position.count;
    chunk.indices += geo.index?.count || geo.attributes.position.count;
  });
  const point = v(), direction = v(), normal = new T.Matrix3();
  for (const { top,mat,objects,size,indices } of chunks.values()) {
    const pos = new Float32Array(size*3), normals = new Float32Array(size*3);
    const uv = new Float32Array(size*2), rgb = new Float32Array(size*3);
    const faces = size>65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    const tile = mat.map?.name==='backsplash';
    const continuous = tile || mat.map?.name==='plaster' || mat.map?.name==='marble';
    let cursor=0, j=0;
    for (const node of objects) {
      const { attributes, index } = node.geometry;
      const matrix = node.matrixWorld;
      normal.getNormalMatrix(matrix);
      const flip = matrix.determinant() < 0;
      const count = index?.count || attributes.position.count;
      for(let i=0;i<count;i++) {
        const k = flip && i%3!==2 ? i + (i%3===0 ? 1 : -1) : i;
        faces[j++] = cursor + (index ? index.getX(k) : k);
      }
      for (let i=0;i<attributes.position.count;i++,cursor++) {
        point.fromBufferAttribute(attributes.position,i).applyMatrix4(matrix).toArray(pos,cursor*3);
        if (attributes.normal) direction.fromBufferAttribute(attributes.normal,i).applyNormalMatrix(normal).toArray(normals,cursor*3);
        if (continuous) {
          // One metre-based projection across the pieces of a counter or
          // wall keeps veins and plaster grain aligned through each joint.
          uv[cursor*2]=Math.abs(direction.x)>.7 ? point.z : point.x;
          uv[cursor*2+1]=Math.abs(direction.y)>.7 ? -point.z : point.y;
          if (tile) {
            // Maintain a single grout grid across the range and sink runs.
            uv[cursor*2]/=.8;
            uv[cursor*2+1]=(point.y-.91)/.8;
          }
        } else if (attributes.uv) {
          uv[cursor*2]=attributes.uv.getX(i);
          uv[cursor*2+1]=attributes.uv.getY(i);
        }
        node.material.color.toArray(rgb,cursor*3);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setIndex(new T.BufferAttribute(faces,1));
    for (const [key,arr,n] of [['position',pos,3],['normal',normals,3],['color',rgb,3],['uv',uv,2]]) {
      geo.setAttribute(key,new T.BufferAttribute(arr,n));
    }
    const finish = mat.clone();
    finish.color.set(0xffffff);
    finish.vertexColors = true;
    const mesh = new T.Mesh(geo,finish);
    mesh.castShadow = mesh.receiveShadow = !mat.transparent && !objects[0].userData.noShadow;
    mesh.userData.top = top;
    result.add(mesh);
  }
  return result;
}

export function apartmentEnvironment() {
  // Soft daylight and a tree line beyond the windows. No view is marketed
  // as the actual outlook of a particular apartment.
  const view=scan('outlook');
  if(view) {
    const dome=new T.Mesh(new T.SphereGeometry(48,64,32),new T.MeshBasicMaterial({
      map:view,side:T.BackSide,color:new T.Color(1.9,2.2,2.8)
    }));
    dome.rotation.y=-1.83;
    return dome;
  }
  const atlas = document.createElement('canvas');
  atlas.width=4096; atlas.height=1024;
  const ctx=atlas.getContext('2d');
  const sky=ctx.createLinearGradient(0,0,0,1024);
  for(const [n,c] of [[0,'#90c2f3'],[.42,'#f6f8f1'],[.57,'#fcf6dc'],[.58,'#8d9c72'],[1,'#c6cdaa']]) sky.addColorStop(n,c);
  ctx.fillStyle=sky; ctx.fillRect(0,0,4096,1024);
  let seed=163;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const forest=woodlandSheet();
  const cell=forest.width/8;
  for(let row=0;row<3;row++) {
    ctx.globalAlpha=.32+.26*row;
    for(let i=0;i<148;i++) {
      const x=rand()*4096, h=60+row*31+rand()*154+28*Math.sin(x*.024);
      ctx.drawImage(forest,cell*Math.floor(rand()*8),0,cell,forest.height,x-h/4,565-h+row*17,h*.5,h);
    }
  }
  ctx.globalAlpha=1;
  // A bright outlook, softened by the glazing.
  ctx.fillStyle='#ffffed50'; ctx.fillRect(0,0,4096,1024);
  const map = new T.CanvasTexture(atlas);
  map.colorSpace=T.SRGBColorSpace;
  const skybox=new T.Mesh(new T.CylinderGeometry(37,37,54,64,1,true),
    new T.MeshBasicMaterial({map,side:T.BackSide}));
  return skybox;
}

const unitCache=new Map(), floorCache=new Map();
export function getApartment(code) {
  if (!unitCache.has(code)) {
    const unit = buildApartment(code);
    unit.group = batch(unit.group);
    const field=lightField(unit);
    for(const mesh of unit.group.children) indoorBounce(mesh,field);
    unitCache.set(code,unit);
  }
  return unitCache.get(code);
}

export function getFloor(units) {
  const key=units.map(unit=>unit.code).join('.') + units[0].level;
  if (!floorCache.has(key)) {
    const group = batch(circulation(units[0].level));
    for (const unit of units) {
      const copy=getApartment(unit.code).group.clone();
      for(const part of copy.children) part.visible=!part.userData.top;
      const sign = unit.letter === 'C' ? -1 : 1;
      copy.rotation.y=-pi/2;
      copy.scale.set(-unit.row*sign,1,unit.col*sign);
      copy.position.set(unit.x,0,unit.z);
      group.add(copy);
    }
    floorCache.set(key,group);
  }
  return floorCache.get(key);
}
