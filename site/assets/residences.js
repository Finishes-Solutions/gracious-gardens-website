import * as T from './three.js';

// In the addressing plat the stairs face east and west. The architect's
// upper-left bay (C) is at the east end of the north wing. Dimensions in m.
const height = 3.20;
const signs = [-1, 1];
export function buildResidence(finishes={}) {
  const group = new T.Group();
  const cube = new T.BoxGeometry();
  const m = new T.MeshStandardMaterial({ roughness: .81 });
  const glazing = new T.MeshStandardMaterial({ roughness: .18, metalness: .24 });
  // Project the same brick courses across differently sized, instanced
  // walls. Default box UVs would stretch each scan to fill a whole wing.
  function wallFinish(repeat) {
    const material=new T.MeshStandardMaterial({roughness:.86});
    material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        #ifdef USE_MAP
          vec3 wall=(instanceMatrix*vec4(position,1.)).xyz;
          vMapUv=vec2(abs(normal.x)>.5 ? wall.z : wall.x,wall.y)/${repeat};
          #ifdef USE_NORMALMAP
            vNormalMapUv=vMapUv;
          #endif
        #endif`);
    };
    material.customProgramCacheKey=()=>repeat;
    return material;
  }
  finishes.brick=wallFinish('vec2(1.55,1.5)');
  finishes.plaster=wallFinish('vec2(2.7)');
  const batches = new Map([[m, []], [glazing, []], [finishes.brick,[]], [finishes.plaster,[]]]);
  const temp = new T.Object3D();
  const cast = 0xb9b4a9, brick = 0x786f6a, siding = 0x676567, cream = 0xe2dacc;
  const white = 0xfbf7ec, cedar = 0xb27347, rail = 0x323631, frame = 0x4f5052;
  function box(color, x, y, z, w, h, d, rotation = 0, mat = m) {
    temp.position.set(x, y, z);
    temp.scale.set(w, h, d);
    temp.rotation.z = rotation;
    temp.updateMatrix();
    if (color===brick) mat=finishes.brick;
    else if (color===siding || color===cream) mat=finishes.plaster;
    batches.get(mat).push([temp.matrix.clone(),color]);
  }
  // Direction of the wall normal, distance outwards, position along the wall.
  function windowAt(axis, offset, pos, level, small = false) {
    const w = small ? .87 : 1.56, y = 1.58 + level * height;
    const place = (color, u, v, depth, a, b, c, mat) => {
      const out = offset + Math.sign(offset) * depth;
      if (axis === 'x') box(color, out,y+v,pos+u,c,b,a,0,mat);
      else box(color,pos+u,y+v,out,a,b,c,0,mat);
    };
    const shade = Math.floor(Math.abs(offset*13.4+pos*71.3+level*17.4))%4;
    place(frame,0,0,.025,w+.24,1.89,.13);
    place(white,0,0,.095,w+.075,1.72,.035);
    place([0x46616a,0x627575,0x485659,0x879392][shade],0,0,.117,w-.07,1.59,.022,glazing);
    place(white,0,.04,.14,w-.04,.054,.035);
    if (!small) place(white,0,0,.14,.068,1.61,.04);
    place(cast,0,-.94,.115,w+.28,.09,.23);
  }
  for (const a of signs) for (const b of signs) {
    // Stepped façade, with a central recess and a projected corner bedroom.
    for (const [start,end,out,tone] of [[0,2.01,7.92,cream],[2.01,6.54,11.35,siding],
      [6.54,10.74,11.64,cream],[10.74,14.64,12.65,siding]]) {
      const x = a*(start+end)/2, z = b*(out+1.51)/2;
      box(brick,x,1.59,z,end-start,3.18,out-1.51);
      box(tone,x,6.4,z,end-start,6.4,out-1.51);
      box(cast,x,3.19,z,end-start+.1,.105,out-1.42);
      if (tone === siding) {
        for (let j=0;j<24;j++) box(0x5c5958,x,3.3+j*.26,b*(out+.008),end-start,.028,.018);
      } else {
        box(cast,x,6.4,b*(out+.008),end-start,.03,.024);
      }
      for (let f=0;f<3;f++) windowAt('z', b*out, x, f, start===0);
    }
    for (let f=0;f<3;f++) {
      for (const v of [3.12,6.15,10.65]) windowAt('x',a*14.64,b*v,f,v===6.15);
      box(rail,a*16.63,1.6+height*f,b*1.64,.13,3.2,.13);
      box(f===2?cedar:brick,a*16.63,1.6+height*f,b*1.64,.36,3.2,.36);
      box(cream,a*16.63,3.2+height*f,b*1.64,.4,.09,.4);
    }
    box(frame,a*14.64,4.8,b*12.65,.095,9.65,.095);
    box(frame,a*2.03,4.8,b*11.36,.11,9.65,.11);
    box(brick,a*15.52,1.55,b*8.15,1.76,3.1,2.32);
    box(frame,a*15.52,3.18,b*8.15,1.97,.18,2.53);
    box(rail,a*16.42,1.2,b*8.15,.065,2.32,1.06);
  }
  for (const s of signs) {
    // Exposed landings and paired flights behind the cedar portal.
    for (let f=0;f<3;f++) {
      const y = f*height;
      box(cast,s*8.43,y+.015,0,16.86,.16,3.22);
      if (!f) continue;
      for (const offset of [.18,1.1]) box(rail,s*16.73,y+offset,0,.06,.075,3.04);
      for (let j=-9;j<=9;j++) box(rail,s*16.73,y+.6,j*.15,.035,1,.035);
      for (const b of signs) {
        const run=2.52;
        for (let j=0;j<9;j++) {
          const x=s*(13.55+(j-4)*run/9*b);
          box(cast,x,y-(b===1?1.6:3.2)+(j+1)*1.6/9,b*.65,.3,.12,1.18);
        }
      }
    }
    box(cedar,s*16.68,9.33,0,.28,.24,3.46);
    for (const b of signs) {
      box(cedar,s*16.7,9.75,b*.88,.21,.2,1.98);
      const beam=batches.get(m).at(-1);
      temp.rotation.x=b*.44;
      temp.updateMatrix();
      beam[0].copy(temp.matrix);
    }
  }
  for (const [material,boxes] of batches) {
    const mesh = new T.InstancedMesh(cube,material,boxes.length);
    boxes.forEach(([matrix,color],i)=>{ mesh.setMatrixAt(i,matrix); mesh.setColorAt(i,new T.Color(color)); });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Hip and valley topology traced from roof plan A1-002. Build each
  // quadrant separately, preserving the breezeway gables at either end.
  const vertices=[], uvs=[];
  for (const a of signs) for (const b of signs) {
    const p=(x,z,y=0)=>[a*x,9.7+y,b*z];
    function poly(...points) {
      const normal = new T.Triangle(...points.slice(0,3).map(v=>new T.Vector3(...v))).getNormal(new T.Vector3());
      const alongX=Math.abs(normal.z)>Math.abs(normal.x);
      const rise=Math.max(.15,Math.hypot(normal.x,normal.z));
      for(let i=2;i<points.length;i++) for(const v of [points[0],points[i-1],points[i]]) {
        vertices.push(...v);
        uvs.push((alongX?v[0]:v[2])/8,v[1]/(rise*5.25));
      }
    }
    const outer = p(15.28,13.38), shoulder=p(9.95,13.38), step=p(9.95,12.52);
    const notch=p(1.35,12.52), inner=p(1.35,8.59);
    const hip = p(8.31,5.57,2.91), join=p(8.31,1.75,2.91), apex=p(6.57,0,3.6);
    const upper=p(15.28,0), ridge=p(0,0,3.6);
    poly(outer,hip,join,apex,upper);
    poly(outer,shoulder,step,hip);
    poly(step,notch,hip);
    poly(notch,inner,join,hip);
    poly(inner,p(0,8.59),ridge,apex,join);
    poly(p(18.05,2.46),p(15.25,2.46),p(12.8,0,1.04),p(18.05,0,1.04));
    poly(p(18.05,0),p(18.05,2.46),p(18.05,0,1.04));
    const rim=[upper,outer,shoulder,step,notch,inner,p(0,8.59)];
    for (let i=1;i<rim.length;i++) {
      const lower=([x,y,z])=>[x,y-.2,z];
      poly(rim[i-1],rim[i],lower(rim[i]),lower(rim[i-1]));
    }
  }
  const roof = new T.BufferGeometry();
  roof.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  roof.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  roof.computeVertexNormals();
  const tile = document.createElement('canvas');
  tile.width=tile.height=128;
  const ctx=tile.getContext('2d');
  ctx.fillStyle='#534e4a'; ctx.fillRect(0,0,128,128);
  for (let j=0;j<16;j++) for(let i=-1;i<8;i++) {
    ctx.fillStyle=['#847c74','#736b65','#786f69','#82786f','#7e756f'][(i*59+34*j+j*i*i+60)%5];
    ctx.fillRect(i*16+j%2*8,j*8,15.6,7.5);
  }
  const map=new T.CanvasTexture(tile);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  map.repeat.set(3.36,2.21);
  const top=new T.Mesh(roof,new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.92}));
  finishes.roof=top.material;
  top.receiveShadow=top.castShadow=true;
  group.add(top);
  return group;
}

// Concrete breezeway, stair cores and landings on the isolated floor.
export function circulation(level) {
  const group=new T.Group(), cube=new T.BoxGeometry();
  const concrete=new T.MeshStandardMaterial({color:0xc5bdae});
  const steel=new T.MeshStandardMaterial({color:0x3e4946});
  function box(x,y,z,w,h,d,material=concrete) {
    const mesh=new T.Mesh(cube,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  box(0,-.17,0,23.85,.32,3.13);
  for(const s of signs) {
    box(15.82*s,-.17,0,2.37,.32,3.64);
    for(const side of signs) {
      box(s*16.5,.55,side*1.64,.36,1.1,.36);
      if(level>1) {
        box(s*15.82,.91,side*1.65,2.18,.06,.06,steel);
        for(let j=0;j<9;j++) box((14.7+j*.24)*s,.45,1.65*side,.035,.91,.035,steel);
      }
      for(let i=0;i<10;i++) {
        const dy=(level===1 ? .078 : -.078)*(side===1?i:9-i);
        box(s*(12.03+i*.28),dy-.1,.72*side,.286,.18,1.39);
      }
      if(level===1) {
        box(15.44*s,.52,8.12*side,1.95,1.04,2.48);
        box(15.44*s,1.06,8.12*side,2.02,.08,2.56,steel);
      }
    }
    box(s*13.3,.68,0,2.8,.056,.049,steel);
    for(let i=0;i<10;i++) box(s*(12.04+i*.28),.19,0,.033,.98,.035,steel);
    if (level>1) {
      box(s*16.72,.91,0,.06,.06,3.23,steel);
      for(let j=-8;j<=8;j++) box(s*16.72,.45,j*.18,.035,.91,.035,steel);
    }
  }
  return group;
}
