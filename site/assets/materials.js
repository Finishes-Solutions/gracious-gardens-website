import * as T from './three.js';
import { detailed, filtering, loadMap } from './quality.js';

// The desktop scans replace their compact counterparts. Only fetch both if
// a higher-resolution image fails, and keep the procedural finish as backup.
// Self-hosted WebP versions of Poly Haven CC0 scans. The window view
// (outlook, both resolutions) is a generated Texas pasture panorama.
// https://polyhaven.com/a/qwantani_sunrise (landscape print)
// https://polyhaven.com/a/brown_leather (saddle, diffuse and GL normal)
// https://polyhaven.com/a/poly_wool_herringbone (herringbone, diffuse and GL normal)
const sources=new Map();
const maps=['oak','oak-normal','oak-rough','timber','timber-normal','stone','stone-normal','linen-normal','plaster-normal','outlook'];
if (typeof Image !== 'undefined') {
  const extras=detailed ? ['linen','veneer','marble','plaster','herringbone','herringbone-normal','saddle','saddle-normal','landscape'] : [];
  await Promise.all([...maps,...extras,'daylight'].map(async key=>{
    let source;
    if (detailed && maps.includes(key)) source=await loadMap(key+'-hd');
    source ||= await loadMap(key);
    if (source) sources.set(key,new T.Source(source));
  }));
}

const textures=new Map();
export function scan(key,repeat=1,vertical=false) {
  if (!sources.has(key)) return null;
  const id=key+'/'+repeat+'/'+vertical;
  if(!textures.has(id)) {
    // Repeat and grain direction need independent UV transforms, but Three
    // can reuse one GPU allocation for all variants of the same scan.
    const t=new T.Texture();
    t.source=sources.get(key);
    t.name=key;
    if(!key.includes('-')) t.colorSpace=T.SRGBColorSpace;
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.repeat.setScalar(repeat);
    if(vertical) { t.center.set(.5,.5); t.rotation=Math.PI/2; }
    t.anisotropy=filtering;
    t.needsUpdate=true;
    textures.set(id,t);
  }
  return textures.get(id);
}

// White Home Studio radiance, downsampled in linear light and packed with
// a fifth-root curve. Restore HDR energy before filtering glossy reflections.
export function environment() {
  const image=sources.get('daylight')?.data;
  if(!image) return null;
  const canvas=document.createElement('canvas');
  canvas.width=image.width; canvas.height=image.height;
  const c=canvas.getContext('2d');
  c.drawImage(image,0,0);
  const pixels=c.getImageData(0,0,image.width,image.height).data;
  const linear=Uint16Array.from({length:256},(_,n)=>T.DataUtils.toHalfFloat(64*(n/255)**5));
  const hdr=new Uint16Array(pixels.length);
  const opaque=T.DataUtils.toHalfFloat(1);
  for(let i=0;i<pixels.length;i++) hdr[i]=i%4===3?opaque:linear[pixels[i]];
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
  for (const lamp of unit.fixtures) pool(lamp,2.72,'#990000');
  for (const pane of unit.windows) pool(pane,5.9,'#00bf00');
  for (const lamp of unit.taskLights) pool(lamp,lamp.counter ? .81 : 1.58,lamp.counter ? '#000091' : '#0000d8');
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const blur=canvas.getContext('2d');
  blur.filter='blur(3px)';
  blur.drawImage(plane,0,0);
  const texture=new T.CanvasTexture(canvas);
  texture.flipY=false;
  // Plan coordinates stay local to the apartment, including mirrored copies.
  // The largest layout (C) has six openings. Pad the remaining slots at
  // negligible intensity so every unit shares the same shader programs.
  const panes=unit.windows.map(({x,z})=>new T.Vector3(x,1.48,z));
  while(panes.length<6) panes.push(new T.Vector3(0,-10000,0));
  return {texture, panes};
}

export function indoorBounce(mesh,field) {
  const mat=mesh.material;
  if(!mat.isMeshStandardMaterial || mat.transparent) return;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.irradianceMap={value:field.texture};
    shader.uniforms.panes={value:field.panes};
    const varying='varying vec3 apartmentPoint, surfaceNormal;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n apartmentPoint=position; surfaceNormal=normal;');
    shader.fragmentShader=varying+'uniform sampler2D irradianceMap; uniform vec3 panes[6];\n'+
      shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
          // Fine wood and fabric relief cannot resolve from the plan camera.
          // Suppress sparkling highlights as more texels share one pixel,
          // retaining the full grain on close inspection in the walk.
          vec2 footprint=fwidth(vNormalMapUv)*vec2(textureSize(normalMap,0));
          float coarse=smoothstep(2.,14.,max(footprint.x,footprint.y));
          normal=normalize(mix(normal,nonPerturbedNormal,.65*coarse));
        #endif
      `).replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec3 pools = texture2D(irradianceMap,apartmentPoint.xz/16.+.5).rgb;
        vec3 n = normalize(surfaceNormal);
        // The visibility texture keeps daylight behind closed walls. Resolve
        // the incoming direction in 3D to give each cushion and reveal form.
        vec3 daylight = vec3(0.);
        if (!isOrthographic) for(int i=0;i<6;i++) {
          vec3 ray = panes[i] - apartmentPoint;
          float inv = inversesqrt(.32 + dot(ray,ray));
          daylight += ray * inv * inv * inv;
        }
        float across = dot(n,daylight) * inversesqrt(.0001+dot(daylight,daylight));
        float y = clamp(apartmentPoint.y/2.74,0.,1.);
        float up = max(n.y,0.);
        float horizon = 1.-abs(n.y);
        vec3 lamp = vec3(.61,.48,.34)*pools.r*(.41+.53*y+.52*up);
        vec3 sky = vec3(.61,.71,.88)*pools.g*max(.12,.54+.67*across+.16*horizon);
        float taskHeight = apartmentPoint.y - 1.14;
        vec3 task = vec3(1.,.65,.31)*pools.b*(.9+.4*horizon)/(1.+10.*taskHeight*taskHeight);
        reflectedLight.indirectDiffuse += material.diffuseColor*(lamp+sky+task)*(isOrthographic ? .46 : 1.);
      `).replace('#include <opaque_fragment>',`
        // Ease into white so daylight keeps the detail in light plaster.
        vec3 highLight = max(outgoingLight - .62, vec3(0.));
        outgoingLight = min(outgoingLight, vec3(.62)) + .38*(1.-exp(-highLight/.38));
        #include <opaque_fragment>
      `);
  };
}
