// Runs in the offline export page. Convert the browser's furnished cutaway
// to a single textured, indexed mesh, suitable for native mobile AR viewers.
import * as T from '/assets/three.js';
import { buildApartment } from '/assets/apartments.js';
import { MeshoptSimplifier as simplify } from '/simplifier.js';

function textureAtlas(meshes) {
  const width=1024;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=width;
  const ctx=canvas.getContext('2d');
  const slots=new Map();
  for (const { material:m, geometry:g } of meshes) {
    if(!slots.has(m)) {
      const size=m.map?.name==='oak'?512:m.map?.name==='stone'?256:
        m.map?.name==='timber'?128:m.map?96:16;
      slots.set(m,{size,min:new T.Vector2(Infinity,Infinity),max:new T.Vector2(-Infinity,-Infinity)});
    }
    if(!m.map) continue;
    const {min,max}=slots.get(m);
    const uv=new T.Vector2();
    m.map.updateMatrix();
    for(let i=0;i<g.attributes.uv.count;i++) {
      uv.fromBufferAttribute(g.attributes.uv,i).applyMatrix3(m.map.matrix);
      min.min(uv);max.max(uv);
    }
  }
  // Keep a border around every swatch to avoid cross-material bleed.
  let x=0,y=0,row=0;
  for(const [m,slot] of [...slots].sort((a,b)=>b[1].size-a[1].size)) {
    const {min,max,size}=slot;
    if(x+size>width) {x=0;y+=row;row=0;}
    if(y+size>width) throw Error('AR texture atlas is full');
    const color=m.color.clone().convertLinearToSRGB();
    ctx.fillStyle='#'+m.color.getHexString();ctx.fillRect(x,y,size,size);
    if(m.map) {
      const image=m.map.image;
      const sx=size/Math.max(.001,max.x-min.x),sy=size/Math.max(.001,max.y-min.y);
      ctx.save();
      ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
      for(let a=Math.floor(min.x);a<max.x;a++) for(let b=Math.floor(min.y);b<max.y;b++) {
        ctx.drawImage(image,x+(a-min.x)*sx,y+(max.y-b-1)*sy,sx+.5,sy+.5);
      }
      ctx.restore();
      const pixels=ctx.getImageData(x,y,size,size);
      for(let k=0;k<pixels.data.length;k+=4) {
        pixels.data[k]*=color.r;pixels.data[k+1]*=color.g;pixels.data[k+2]*=color.b;
      }
      ctx.putImageData(pixels,x,y);
    }
    slot.x=x;slot.y=y;
    x+=size;row=Math.max(row,size);
  }
  const p=new T.Vector2();
  return {
    image:canvas.toDataURL('image/jpeg',.92).split(',')[1],
    coord(mesh,i,out) {
      const m=mesh.material, slot=slots.get(m);
      const {x,y,size,min,max}=slot;
      if(m.map) {
        p.fromBufferAttribute(mesh.geometry.attributes.uv,i).applyMatrix3(m.map.matrix);
        p.set((p.x-min.x)/Math.max(.001,max.x-min.x),1-(p.y-min.y)/Math.max(.001,max.y-min.y));
      } else p.set(.5,.5);
      out.push((x+2+p.x*(size-4))/width,(y+2+p.y*(size-4))/width);
    }
  };
}

export async function buildModel(code) {
  await simplify.ready;
  const unit=buildApartment(code);
  const meshes=[];
  unit.group.updateMatrixWorld(true);
  unit.group.traverse(node=>{
    if(!node.isMesh || node.material.transparent) return;
    for(let p=node;p;p=p.parent) if(p.userData.wall || p.userData.ceiling) return;
    meshes.push(node);
  });
  const atlas=textureAtlas(meshes);
  const p=new T.Vector3(), n=new T.Matrix3();
  const pos=[],norm=[],uv=[],faces=[];
  const reduced=new Map();
  for (const mesh of meshes) {
    const g=mesh.geometry, a=g.attributes;
    n.getNormalMatrix(mesh.matrixWorld);
    if (!reduced.has(g)) {
      let idx=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:a.position.count},(_,i)=>i);
      if (idx.length>=96) {
        const target=3*Math.max(10,Math.floor(idx.length*.105));
        [idx]=simplify.simplify(idx,a.position.array,3,target,.048,['Permissive']);
      }
      reduced.set(g,idx);
    }
    const idx=reduced.get(g);
    const remap=new Map();
    const vertex=i=>{
      if(!remap.has(i)) {
        remap.set(i,pos.length/3);
        p.fromBufferAttribute(a.position,i).applyMatrix4(mesh.matrixWorld);
        // Tabletop scale 1:20. The underside of the slab rests on the surface.
        pos.push((p.x-(code[0]==='C'?.45:0))*.05,(p.y+.16)*.05,p.z*.05);
        p.fromBufferAttribute(a.normal,i).applyNormalMatrix(n);
        if(p.lengthSq()<.5) p.set(0,1,0);
        norm.push(p.x,p.y,p.z);
        atlas.coord(mesh,i,uv);
      }
      return remap.get(i);
    };
    const reverse=mesh.matrixWorld.determinant()<0;
    for(let i=0;i<idx.length;i+=3) {
      const tri=[vertex(idx[i]),vertex(idx[i+1]),vertex(idx[i+2])];
      if(reverse) tri.reverse();
      faces.push(...tri);
      if(mesh.material.side===T.DoubleSide) faces.push(...tri.reverse());
    }
  }
  // Transfer packed bytes rather than millions of JSON numbers.
  function pack(values,Type=Float32Array) {
    const bytes=new Uint8Array(new Type(values).buffer);
    let raw='';
    for(let i=0;i<bytes.length;i+=16384) raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(raw);
  }
  return {pos:pack(pos),norm:pack(norm),uv:pack(uv),faces:pack(faces,Uint32Array),image:atlas.image};
}
