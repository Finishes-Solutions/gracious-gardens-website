import { desktop, renderSize, detailed, outdoorMaps, filtering } from './quality.js';
import { environment, lightField, indoorBounce, relief, scan } from './materials.js?v=2';
import { walkingControls } from './walk.js';
import { interiorLight } from './interior-light.js?v=3';
import { woodlandSheet } from './landscape.js?v=5';
import * as T from './three.js';
import { buildApartment } from './apartments.js?v=2';
import { buildCampus, parcels } from './campus.js?v=2';
import { buildResidence, circulation } from './residences.js';
import { floorUnits } from './housing.js';

const clamp = T.MathUtils.clamp;
const pi = Math.PI;
const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
// The wings reach the outer corners. Only the narrow landing extends
// beyond them, so the wings' diagonal bounds a complete turn.
export const floorDiameter = Math.hypot(29.4,25.5);
const stackPitchLimit = .65;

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

function apartmentEnvironment() {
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
function getApartment(code) {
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

function campus(update) {
  const finishes={};
  const model=buildCampus(finishes,update);
  const residence=buildResidence(finishes);
  // Keep a usable first frame while the larger desktop maps decode.
  if (detailed) outdoorMaps().then(images=>{
    for (const [name,material] of Object.entries(finishes)) {
      if (!images[name]) continue;
      function texture(image) {
        const t=new T.Texture(image);
        t.wrapS=t.wrapT=T.RepeatWrapping;
        t.anisotropy=filtering;
        t.needsUpdate=true;
        return t;
      }
      if (name==='roof') {
        material.map.dispose();
        material.color.set(0x817770);
      } else if (name==='plaster' || name==='brick') {
        material.color.multiplyScalar(255/210);
      }
      material.map=texture(images[name]);
      if (images[name+'-normal']) {
        material.normalMap=texture(images[name+'-normal']);
        material.normalScale.setScalar(name==='roof' ? .46 : .62);
      }
      material.needsUpdate=true;
    }
    update();
  });
  for (const {id,x,z,rotation} of parcels) {
    const building=residence.clone();
    building.rotation.y=rotation;
    building.position.set(x,0,z);
    building.userData.building=id;
    model.add(building);
  }
  return model;
}

// Rendering runs on demand. With no gesture, flight or held key, the GPU idles.
export function createWorld(stage, onSelect, onLoss) {
  const canvas=stage.querySelector('canvas');
  const pins=stage.querySelector('.apt-pins');
  const marker=stage.querySelector('.apt-compass');
  const mapGoal=stage.querySelector('.apt-map-goal');
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const scene=new T.Scene();
  const litView=interiorLight(renderer);
  const studio=environment();
  const orbitCamera = new T.OrthographicCamera();
  let orbitDistance;
  const walkCamera = new T.PerspectiveCamera(72,1,.035,130);
  walkCamera.rotation.order='YXZ';
  const hemisphere=new T.HemisphereLight(0xfffcf4,0xe9e4de,1.8);
  const sun=new T.DirectionalLight(0xffefdc,2.04);
  sun.castShadow=true;
  const shadowSize=Math.min(desktop ? 4096 : 2048,renderer.capabilities.maxTextureSize);
  sun.shadow.mapSize.set(shadowSize,shadowSize);
  sun.shadow.bias=-.00015;
  sun.shadow.normalBias=desktop ? .007 : .014;
  scene.add(hemisphere,sun,sun.target);
  const base=new T.Mesh(new T.PlaneGeometry(1600,1600),
    new T.ShadowMaterial({opacity:.145,color:0x29342b}));
  base.rotation.x=-pi/2; base.receiveShadow=true;
  const ceiling=new T.Mesh(new T.PlaneGeometry(12,16),
    new T.MeshStandardMaterial({color:0xfdfaf2,side:T.DoubleSide,...relief('plaster',.13,6)}));
  ceiling.castShadow=true;
  ceiling.receiveShadow=true;
  ceiling.rotation.x=pi/2;
  ceiling.position.y=2.745;
  const outdoors=apartmentEnvironment();
  const fill=new T.PointLight(0xffedcf,.38,4,1.65);
  scene.add(base,ceiling,outdoors,fill);
  let state, object, neighborhood, unit, frame=0, last=0, active=false, walk=false;
  let handedness=1, liftStarted=0, gliding=false;
  const siteAngle=()=> height>width*1.38 ? 1.49 : width<500 ? Math.atan(height/width) : .47;
  let yaw=0, pitch=0, width=1, height=1, frameSpan=1, labels=[], home, current, goal;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const fingers=new Map(), ray=new T.Raycaster();
  const walker=walkingControls(update);
  const destination=new T.Mesh(new T.RingGeometry(.134,.18,40),
    new T.MeshBasicMaterial({color:0xfff9df,transparent:true,opacity:.96,depthWrite:false}));
  destination.rotation.x=-pi/2;
  destination.visible=false;
  scene.add(destination);
  let moved=false, down, pinch;
  const camKeys=['yaw','pitch','zoom','x','z','y'];
  const point=v();
  function update() { if (!frame && active && !document.hidden) frame=requestAnimationFrame(paint); }
  function resize() {
    width=Math.max(1,stage.clientWidth); height=Math.max(1,stage.clientHeight);
    if(!active) return;
    const [w,h]=renderSize(width,height,renderer.capabilities.maxTextureSize);
    if (w!==canvas.width || h!==canvas.height) renderer.setSize(w,h,false);
    walkCamera.aspect=width/height;
    walkCamera.fov=width<height?82:70;
    walkCamera.updateProjectionMatrix();
    if(state?.mode==='site' && home) {
      if (home.yaw!==siteAngle()) {
        home.yaw=siteAngle();
        goal={...home}; current={...home};
      }
    }
    if(!walk) frameSpan=frameHeight();
    update();
  }
  new ResizeObserver(resize).observe(stage);
  canvas.addEventListener('webglcontextlost', () => { stop(); onLoss(); });
  function centerRoom(index) {
    walker.stop();
    const r=unit.rooms[index] || unit.rooms[0];
    walkCamera.position.set(r.x*handedness,1.54,r.z);
    yaw=Math.atan2((r.x-r.lookX)*handedness,r.z-r.lookZ); pitch=r.pitch ?? -.16;
    update();
  }
  function show(next, {still=false}={}) {
    const prev=state;
    width=stage.clientWidth; height=stage.clientHeight;
    state=next;
    active=true;
    walk=state.mode==='walk';
    fingers.clear(); walker.stop(); destination.visible=false;
    scene.remove(object);
    object=null;
    pins.replaceChildren();
    labels=[];
    let span, lightRadius=10;
    let positions=[];
    liftStarted=0;
    if (state.mode==='site') {
      neighborhood ||= campus(update);
      object=neighborhood;
      lightRadius=260;
      span=[483,100];
      home={yaw:siteAngle(),pitch:.91,x:3.5,y:1,z:-22.5,zoom:1};
      positions=parcels.map(p=>[p.id,p.x,13,p.z]);
    } else if(state.mode==='exterior') {
      neighborhood ||= campus(update);
      object=neighborhood;
      const parcel=parcels.find(p=>p.id===state.building);
      span=[40,29];
      lightRadius=39;
      home={yaw:.64,pitch:.46,x:parcel.x,y:5.8,z:parcel.z,zoom:1};
    } else if(state.mode==='building') {
      // Lift each furnished floor out of the same structural footprint.
      object=new T.Group();
      for(let level=1;level<=3;level++) {
        const plate=getFloor(floorUnits(state.building,level)).clone();
        plate.position.y=(level-1)*15;
        plate.traverse(part=>{part.castShadow=false;});
        object.add(plate);
        positions.push([level,-12,(level-1)*15,0]);
      }
      liftStarted=motion.matches ? 0 : performance.now();
      span=[34,25.5];
      lightRadius=36;
      home={yaw:-.115,pitch:.385,x:0,y:15.55,z:0,zoom:1};
    } else if(state.mode==='floor') {
      const units=floorUnits(state.building,state.floor);
      object=getFloor(units);
      lightRadius=23;
      span=[34.1,25.4];
      home={yaw:.08,pitch:1.15,x:0,y:.5,z:0,zoom:1};
      positions=units.map(u=>[u.number,u.x,1,u.z]);
    } else {
      unit=getApartment(state.unit.code);
      object=unit.group;
      // Preserve the apartment's handedness after rotating its plan upright.
      handedness=-state.unit.row*state.unit.col;
      object.scale.x=handedness;
      for (const part of object.children) part.visible=walk || !part.userData.top;
      const c=state.unit.letter==='C';
      span=[unit.width+(c?1.2:0),unit.depth];
      home={yaw:c && stage.clientWidth>stage.clientHeight*1.2 ? -1.36 : -.32,
        pitch:.967,x:c?.45*handedness:0,y:.57,z:0,zoom:1};
      if(walk) { walker.enter(unit,handedness); centerRoom(state.room || 0); }
    }
    home.span=span;
    home.still=still;
    goal={...home};
    current={...home};
    if (!motion.matches && !walk) {
      current.yaw -= .17;
      current.pitch += state.mode==='building' ? .025 : .14;
      if(state.mode==='floor' && prev?.mode==='building') current.pitch=.46;
    }
    for (const [id,x,y,z] of positions) {
      const pin=document.createElement('button');
      pin.type='button'; pin.className='apt-pin';
      pin.textContent=state.mode==='building'?'Floor '+id:id;
      pin.setAttribute('aria-label',(state.mode==='site'?'Building ':state.mode==='building'?'Floor ':'Apartment ')+id);
      pin.addEventListener('click',()=>onSelect(id));
      pins.append(pin);
      labels.push({pin,position:v(x,y,z)});
    }
    const site=state.mode==='site'||state.mode==='exterior';
    // Reserve the full neighbourhood depth only for outdoor views. A tight
    // fixed range resolves millimetre-scale floor layers during an orbit.
    orbitDistance=site ? 610 : state.mode==='unit' ? 24 : 60;
    orbitCamera.near=1;
    orbitCamera.far=orbitDistance*2;
    ceiling.visible=outdoors.visible=fill.visible=walk;
    base.visible=!walk && state.mode!=='building'; base.position.y=site?-3.235:state.mode==='floor'?-.95:-.21;
    scene.environment=site?null:studio;
    scene.environmentIntensity=walk?.52:.32;
    hemisphere.intensity=walk ? .52 : site?1.52:1.08;
    sun.intensity=walk ? 4.5 : site ? 2.22 : 1.82;
    sun.target.position.set(home.x,0,home.z);
    // Follow the side with the main windows even in a mirrored apartment.
    if(walk) sun.position.set(handedness*(state.unit.letter==='C'?1:-1),.68,-.41);
    else sun.position.set(-.52,1,.49);
    sun.position.multiplyScalar(lightRadius*2.2).add(sun.target.position);
    const sc = sun.shadow.camera;
    Object.assign(sc,{left:-lightRadius,right:lightRadius,top:lightRadius,bottom:-lightRadius,near:.1,far:lightRadius*5});
    sc.updateProjectionMatrix();
    scene.add(object);
    renderer.shadowMap.needsUpdate=true;
    resize();
    if (!motion.matches) canvas.animate([{opacity:.28},{opacity:1}],{duration:260,easing:'ease-out'});
    return unit?.rooms || [];
  }

  // The exported plan is a square orthographic view with 7.5% padding.
  function mapSpan() { return Math.max(home.span[0],home.span[1]+.0023)*1.075; }
  // Fit the orbit once per viewport. Never derive the scale from the
  // current heading or tilt, including while the entry motion is playing.
  function frameHeight() {
    if (home.still && state.mode==='unit') return mapSpan();
    const [w,d]=home.span;
    const aspect=height/width;
    if (state.mode==='site' || home.still) {
      // Fit the long site to its initial bearing. Static fallback images
      // can also fill their frame without reserving room to rotate.
      const site=state.mode==='site';
      const tall=site?16:state.mode==='building'?32:2.3;
      const c=Math.abs(Math.cos(home.yaw)), s=Math.abs(Math.sin(home.yaw));
      return (site?1.1:1.075)*Math.max((w*c+d*s)*aspect,(w*s+d*c)*Math.sin(home.pitch)+tall*Math.cos(home.pitch));
    }
    if (state.mode==='exterior') {
      const diameter=Math.hypot(w,d);
      return 1.075*Math.max(diameter*aspect,diameter*Math.sin(home.pitch)+14*Math.cos(home.pitch));
    }
    if (state.mode==='building') {
      const tall=floorDiameter*Math.sin(stackPitchLimit)+32*Math.cos(stackPitchLimit);
      return 1.04*Math.max(floorDiameter*aspect,tall);
    }
    const diameter=state.mode==='floor' ? floorDiameter : Math.hypot(w,d);
    return 1.035*Math.max(diameter*aspect,Math.hypot(diameter,2.3));
  }
  function walkTo(target) {
    const moved=target && walker.aim(walkCamera.position,target,motion.matches);
    const hint=stage.querySelector('.apt-tools > span');
    if(hint) {
      hint.hidden=!!moved || !!walker.target;
      if(!hint.hidden) hint.textContent='Choose open floor · Drag to look around';
    }
  }
  function walkToMap(x,z) {
    if (!walk || !active) return;
    const edge=mapSpan();
    walkTo({x:home.x+(x-.5)*edge,z:home.z+(z-.5)*edge});
  }
  function paint(time) {
    frame=0;
    if (!active) return;
    const dt=clamp((time-last)/1000,1/120,.05);
    // Finish a camera move on time when its frames are slow. Walking keeps
    // the short step so it never skips past a wall.
    const glide=gliding && time-last>400 ? (time-last)/1000 : dt;
    gliding=false;
    last=time;
    if (walk) {
      yaw=walker.advance(walkCamera.position,yaw,dt);
      destination.visible=!!walker.target;
      if(walker.target) destination.position.set(walker.target.x,.038,walker.target.z);
      walkCamera.rotation.set(pitch,yaw,0,'YXZ');
      fill.position.copy(walkCamera.position); fill.position.y=2.34;
      if (marker) {
        const edge=mapSpan();
        marker.style.left=(50+100*(walkCamera.position.x-home.x)/edge)+'%';
        marker.style.top=(50+100*walkCamera.position.z/edge)+'%';
        marker.style.transform='translate(-50%,-50%) rotate('+(-yaw)+'rad)';
        mapGoal.hidden=!walker.target;
        if(walker.target) {
          mapGoal.style.left=(50+100*(walker.target.x-home.x)/edge)+'%';
          mapGoal.style.top=(50+100*walker.target.z/edge)+'%';
        }
      }
      litView(scene,walkCamera);

      return;
    }
    for(const name of camKeys) {
      const diff=goal[name]-current[name];
      if(motion.matches || Math.abs(diff)<.0001) current[name]=goal[name];
      else {current[name]+=diff*(1-Math.exp(-glide*(fingers.size?30:9))); update(); gliding=true;}
    }
    const {yaw:a,pitch:b,zoom,x,z,y}=current;
    const sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b);
    const site=state.mode==='site';
    if (liftStarted) {
      const t=clamp((time-liftStarted)/870,0,1);
      const spacing=15-11.8*(1-t)**3;
      object.children.forEach((plate,i)=>{
        plate.position.y=labels[i].position.y=15+(i-1)*spacing;
      });
      if(t<1) update(); else liftStarted=0;
    }
    const size=frameSpan/zoom;
    const halfX=size*width/height/2;
    Object.assign(orbitCamera,{left:-halfX,right:halfX,bottom:-size/2,top:size/2});
    orbitCamera.position.set(x+sa*cb*orbitDistance,y+sb*orbitDistance,z+ca*cb*orbitDistance);
    orbitCamera.lookAt(x,y,z); orbitCamera.updateProjectionMatrix();
    if (state.mode==='unit') litView(scene,orbitCamera);
    else renderer.render(scene,orbitCamera);
    const visible=[];
    for (const {pin,position} of labels) {
      point.copy(position).project(orbitCamera);
      let u=(point.x+1)*width/2, t=(1-point.y)*height/2;
      // Stagger adjacent labels on narrow screens. Each leader terminates
      // at the actual projected roof centre and follows camera rotation.
      if(site) {
        const spacing = 38*height/size*Math.hypot(ca,sa*sb);
        const offset = (Number(pin.textContent)%2?1:-1)*clamp((39-spacing)*1.9,0,19);
        const angle = Math.atan2(sa*sb,ca);
        u-=Math.sin(angle)*offset;
        t+=Math.cos(angle)*offset;
        pin.style.setProperty('--leader',Math.abs(offset)+'px');
        pin.style.setProperty('--direction',(angle+(offset>0?0:pi))+'rad');
      }
      const overlap=visible.some(([x,y])=>site?Math.hypot(x-u,y-t)<(width<500?27:34):
        Math.abs(x-u)<(state.mode==='building'?65:48)&&Math.abs(y-t)<35);
      pin.hidden=overlap || u<15 || u>width-15 || t<12 || t>height-12;
      if (!pin.hidden) visible.push([u,t]);
      pin.style.transform='translate('+u+'px,'+t+'px) translate(-50%,-50%)';
    }
  }

  function pan(dx,dy,magnification=goal.zoom) {
    const f=frameSpan/magnification/height, a=goal.yaw;
    const side=-dx*f, forward=-dy*f/Math.sin(goal.pitch);
    const [w,d]=home.span;
    goal.x=clamp(goal.x+Math.cos(a)*side+Math.sin(a)*forward,home.x-w*.58,home.x+w*.58);
    goal.z=clamp(goal.z-Math.sin(a)*side+Math.cos(a)*forward,home.z-d*.58,home.z+d*.58);
    update();
  }
  function zoom(factor,x=0,y=0) {
    const before=goal.zoom;
    goal.zoom=clamp(before*factor,.72,state.mode==='site'?12:3.8);
    pan(x*(before/goal.zoom-1),y*(before/goal.zoom-1),before);
  }
  function tool(name) {
    if(walk) {
      if (name==='reset') centerRoom(state.room||0);
      if (name==='left') yaw+=pi/5;
      if (name==='right') yaw-=pi/5;
    } else {
      if (name==='reset') goal={...home};
      if (name==='top') Object.assign(goal,{yaw:0,pitch:pi/2-.001});
      if (name==='up' || name==='down') tilt(name==='up'?.12:-.12);
      if (name==='left') goal.yaw+=pi/6;
      if (name==='right') goal.yaw-=pi/6;
      if (name==='in' || name==='out') zoom(name==='in'?1.24:1/1.24);
    }
    update();
  }
  function tilt(delta) {
    goal.pitch=clamp(goal.pitch+delta,.18,state.mode==='building'?stackPitchLimit:pi/2-.001);
  }
  function hit(e) {
    const r=canvas.getBoundingClientRect();
    if(walk) {
      walkCamera.rotation.set(pitch,yaw,0,'YXZ');
      walkCamera.updateMatrixWorld();
    }
    ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},walk?walkCamera:orbitCamera);
    if (walk) {
      // Include glazing. Leave viewing space in front of windows, walls and
      // furniture, but allow exact clicks on flooring and low rugs.
      const target=ray.intersectObjects(object.children.filter(c=>c.visible),false)[0]?.point;
      if(target?.y>.06) {
        const eye=walkCamera.position;
        const distance=Math.hypot(target.x-eye.x,target.z-eye.z);
        target.lerp(eye,Math.min(1,.5/distance));
      }
      walkTo(target);
      return;
    }
    if (state.mode==='site') {
      const hits=ray.intersectObjects(object.children.filter(c=>c.userData.building),true);
      if(hits.length) {
        let child=hits[0].object;
        while(child&&!child.userData.building) child=child.parent;
        if(child) onSelect(child.userData.building);
      }
    } else if(state.mode==='building') {
      for (let i=2;i>=0;i--) {
        const plane=new T.Plane(v(0,1,0),-object.children[i].position.y);
        ray.ray.intersectPlane(plane,point);
        if(Math.abs(point.x)<16.8 && Math.abs(point.z)<12.7) {onSelect(i+1);break;}
      }
    } else if(state.mode==='floor') {
      ray.ray.intersectPlane(new T.Plane(v(0,1,0),0),point);
      const units=floorUnits(state.building,state.floor);
      const match=units.find(u=>Math.abs(point.x-u.x)<({A:3.27,B:3.94,C:7.1})[u.letter] &&
        Math.abs(point.z-u.z)<getApartment(u.code).width/2);
      if(match) onSelect(match.number);
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!active) return;
    canvas.setPointerCapture(e.pointerId);
    down=[e.clientX,e.clientY]; fingers.set(e.pointerId,down);
    moved=fingers.size>1;
    pinch=0;
  });
  canvas.addEventListener('pointermove',e=>{
    const from=fingers.get(e.pointerId);
    if(!from) return;
    const here=[e.clientX,e.clientY];
    // A little motion during a click or a fingertip lift isn't a turn.
    const threshold=walk ? (e.pointerType==='touch'?10:8) : 4;
    if(!moved && Math.hypot(here[0]-down[0],here[1]-down[1])<threshold) return;
    moved=true;
    const dx=here[0]-from[0], dy=here[1]-from[1];
    fingers.set(e.pointerId,here);
    if (fingers.size>1) {
      const [a,b]=fingers.values();
      const distance=Math.hypot(a[0]-b[0],a[1]-b[1]);
      if (!walk) { if(pinch) zoom(distance/pinch); pan(dx/2,dy/2); }
      pinch=distance;
    } else if (walk) {
      yaw+=dx*.005; pitch=clamp(pitch+dy*.004,-1.24,1.24);
    } else if (e.shiftKey||e.buttons===2||stage.classList.contains('is-panning')) pan(dx,dy);
    else {
      goal.yaw-=dx*4/width;
      tilt(dy*2/height);
    }
    update();
  });
  canvas.addEventListener('pointerup',e=>{
    if(!moved && e.button===0 && fingers.has(e.pointerId)) hit(e);
    fingers.delete(e.pointerId);
  });
  canvas.addEventListener('lostpointercapture',e=>fingers.delete(e.pointerId));
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  stage.addEventListener('wheel',e=>{
    if (!active || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1);
    if (walk || !pixels) return;
    // Unit pins sit over the plan. Use canvas coordinates even over a pin.
    const rect=canvas.getBoundingClientRect();
    zoom(Math.exp(-clamp(pixels,-120,120)*.0025),e.clientX-rect.left-width/2,e.clientY-rect.top-height/2);
  },{passive:false});

  window.addEventListener('keydown',e=>{
    if(!active || e.altKey || e.metaKey || e.ctrlKey || e.target.closest('select, input, .apt-notes, .apt-ar-sheet')) return;
    const key=e.key.length===1?e.key.toLowerCase():e.key;
    if(walk && ['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(key)) {
      e.preventDefault(); walker.hold(key,true);
    } else if (!walk && e.target===canvas && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home'].includes(key)) {
      e.preventDefault();
      tool(({ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Home:'reset'})[key]);
    }
  });
  window.addEventListener('keyup',e=>walker.hold(e.key.length===1?e.key.toLowerCase():e.key,false));
  window.addEventListener('blur',()=>walker.stop());
  document.addEventListener('visibilitychange',()=>{walker.stop(); update();});
  function stop(){
    active=false; walker.stop(); fingers.clear();
    cancelAnimationFrame(frame); frame=0;
    if (!renderer.getContext().isContextLost()) {
      litView.release();
      renderer.setSize(1,1,false);
    }
  }
  return {show,tool,walkToMap,stick:walker.stick,arrow:walker.arrow,pause(){walker.stop();update();},stop};
}
