import * as T from './three.js';

// Poly Haven scans, self-hosted and loaded only with the explorer.
// Keep the drawings usable on a failed image request.
const images=new Map();
const maps=['oak','oak-normal','oak-rough','timber','timber-normal','stone','stone-normal','linen-normal','plaster-normal','daylight'];
if (typeof Image !== 'undefined') await Promise.all(maps.map(async key=>{
  const source=new Image();
  source.src='/assets/materials/'+key+(key==='daylight'?'.png':'.webp');
  try { await source.decode(); images.set(key,source); } catch { /* Procedural finishes remain available. */ }
}));

const textures=new Map();
export function scan(key,repeat=1,vertical=false) {
  if (!images.has(key)) return null;
  const id=key+'/'+repeat+'/'+vertical;
  if(!textures.has(id)) {
    const t=new T.Texture(images.get(key));
    t.name=key;
    if(!key.includes('-')) t.colorSpace=T.SRGBColorSpace;
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.repeat.setScalar(repeat);
    if(vertical) { t.center.set(.5,.5); t.rotation=Math.PI/2; }
    t.anisotropy=4;
    t.needsUpdate=true;
    textures.set(id,t);
  }
  return textures.get(id);
}

// White Home Studio radiance, downsampled in linear light and packed with
// a fifth-root curve. Restore HDR energy before filtering glossy reflections.
export function environment() {
  const image=images.get('daylight');
  if(!image) return null;
  const canvas=document.createElement('canvas');
  canvas.width=image.width; canvas.height=image.height;
  const c=canvas.getContext('2d');
  c.drawImage(image,0,0);
  const pixels=c.getImageData(0,0,image.width,image.height).data;
  const hdr=Uint16Array.from(pixels,(n,i)=>T.DataUtils.toHalfFloat(i%4===3?1:64*(n/255)**5));
  const map=new T.DataTexture(hdr,image.width,image.height,T.RGBAFormat,T.HalfFloatType);
  map.mapping=T.EquirectangularReflectionMapping;
  map.flipY=true;
  map.needsUpdate=true;
  return map;
}

export function relief(key, strength, repeat=1, vertical=false) {
  const normalMap=scan(key+'-normal',repeat,vertical);
  return normalMap?{normalMap,normalScale:new T.Vector2(strength,strength)}:{};
}

// Soft bounced window and fixture light. Bake visibility against the plan's
// walls once per apartment, then reuse it across the walking camera's path.
export function lightField(unit) {
  const size=256;
  const plane=document.createElement('canvas');
  plane.width=plane.height=size;
  const ctx=plane.getContext('2d');
  const walls=unit.colliders.filter(o=>!o.furniture);
  ctx.fillStyle='black';
  ctx.fillRect(0,0,size,size);
  ctx.globalCompositeOperation='lighter';
  ctx.translate(size/2,size/2);
  ctx.scale(size/16,size/16);
  function pool(light,radius,tint) {
    const {x,z}=light;
    ctx.beginPath();
    for(let n=0;n<144;n++) {
      const dx=Math.cos(n*Math.PI/72)||1e-6, dz=Math.sin(n*Math.PI/72)||1e-6;
      let distance=radius;
      for(const w of walls) {
        const nearX=(w.x-x)/dx, nearZ=(w.z-z)/dz;
        const halfX=w.w*.5/Math.abs(dx), halfZ=w.d*.5/Math.abs(dz);
        const start=Math.max(nearX-halfX,nearZ-halfZ);
        if(start>.025 && start<distance && start<Math.min(nearX+halfX,nearZ+halfZ)) distance=start+.09;
      }
      ctx.lineTo(x+dx*distance,z+dz*distance);
    }
    ctx.closePath();
    const fade=ctx.createRadialGradient(x,z,.1,x,z,radius);
    fade.addColorStop(0,tint);fade.addColorStop(1,'#00000000');
    ctx.fillStyle=fade;ctx.fill();
  }
  for (const lamp of unit.fixtures) pool(lamp,2.36,'#880000');
  for (const pane of unit.windows) pool(pane,4.25,'#00b300');
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const blur=canvas.getContext('2d');
  blur.filter='blur(3px)';
  blur.drawImage(plane,0,0);
  const texture=new T.CanvasTexture(canvas);
  texture.flipY=false;
  return texture;
}

export function indoorBounce(mesh,field) {
  const mat=mesh.material;
  if(!mat.isMeshStandardMaterial || mat.transparent) return;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.irradianceMap={value:field};
    shader.vertexShader='varying vec3 apartmentPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n apartmentPoint=position;');
    shader.fragmentShader='uniform sampler2D irradianceMap; varying vec3 apartmentPoint;\n'+
      shader.fragmentShader.replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec2 pools = texture2D(irradianceMap,apartmentPoint.xz/16.+.5).rg;
        float y = clamp(apartmentPoint.y/2.74,0.,1.);
        vec3 lamp = vec3(.59,.43,.245)*pools.r*(.52+.66*y);
        vec3 sky = vec3(.47,.56,.65)*pools.g*(.8+.2*sin(3.14*y));
        reflectedLight.indirectDiffuse += material.diffuseColor*(lamp+sky);
      `).replace('#include <opaque_fragment>',`
        // Ease into white so daylight keeps the detail in light plaster.
        vec3 highLight = max(outgoingLight - .62, vec3(0.));
        outgoingLight = min(outgoingLight, vec3(.62)) + .38*(1.-exp(-highLight/.38));
        #include <opaque_fragment>
      `);
  };
}
