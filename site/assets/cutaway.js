// Loaded only when the visitor opens the building. The apartments, furniture
// and access stairs are the same cached geometry used in the floor explorer.
import * as T from './three.js';
import { floorDiameter, getFloor } from './apartment-scene.js?v=11';
import { floorUnits } from './housing.js';
import { desktop } from './quality.js';

const { clamp, lerp } = T.MathUtils;

export function createCutaway(links) {
  const renderer = new T.WebGLRenderer({alpha:true,antialias:true});
  const canvas = renderer.domElement;
  canvas.className = 'cutaway';
  canvas.setAttribute('aria-hidden','true');
  renderer.autoClear=false;
  renderer.setClearColor(0x000000,0);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  // The whole floor is only a few hundred pixels across here. Retain its
  // color maps and contact shadows but leave the close-up shaders and
  // normal maps to the room viewer. Never modify the cached originals.
  const finishes=new Map();
  function floorFinish(mesh) {
    if (!mesh.isMesh || !mesh.visible) return;
    const mat=mesh.material;
    if (!finishes.has(mat)) {
      const {map,side,opacity,transparent,depthWrite}=mat;
      finishes.set(mat,new T.MeshLambertMaterial({map,side,opacity,transparent,depthWrite,vertexColors:true}));
    }
    mesh.material=finishes.get(mat);
  }

  // Separate light spaces keep the upper stories from casting a roof-sized
  // shadow over the apartments below as they slide apart.
  const plates = Array.from(links.children, (link,i) => {
    const scene = new T.Scene();
    const sun = new T.DirectionalLight(0xfff2e0,1.98);
    sun.position.set(-21,40,17);
    sun.castShadow=true;
    const size=desktop ? 2048 : 1024;
    sun.shadow.mapSize.set(size,size);
    sun.shadow.normalBias=.018;
    sun.shadow.bias=-.00018;
    Object.assign(sun.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:1,far:90});
    sun.shadow.camera.updateProjectionMatrix();
    const model=getFloor(floorUnits(1,i+1)).clone();
    model.traverse(floorFinish);
    scene.add(model,sun,new T.HemisphereLight(0xfffffc,0xbdb7b1,1.72));
    return {scene,sun,link,camera:new T.OrthographicCamera(-1,1,1,-1,.1,150)};
  });

  function draw(base,angle,elevation,t) {
    if (canvas.width!==base.width || canvas.height!==base.height) renderer.setSize(base.width,base.height,false);
    const w=base.clientWidth, h=base.clientHeight;
    const wide=w/h>1.32 || h<325 && w>=510;
    const yaw=wide ? angle : angle-.42;
    const pitch=lerp(.24,clamp(elevation+(wide ? .53 : .22),wide ? .48 : .3,wide ? .93 : .62),t);
    const stepX=wide ? w*.301 : 0;
    const stepY=wide ? h*.17 : (h-100)/3;
    const center=wide ? w/2 : (w+Math.min(124,w*.29))/2;
    const mid=wide ? h/2-23 : h/2;
    // Reserve each plate's full sweep, keeping the plans and labels at a
    // fixed scale and position while rotating or tilting the cutaway.
    const height=2+Math.sin(wide ? .93 : .62)*floorDiameter;
    const fit=wide ? Math.min(stepX*.965/floorDiameter,(h*.61-52)/height) :
      Math.min((w*.67-4)/floorDiameter, stepY*.91/height);
    const scale=lerp(Math.min(w*.7,h*.98)/39,fit,t);
    renderer.clear();
    for (const [i,{scene,camera,sun,link}] of plates.entries()) {
      const x=lerp(w/2,center+(i-1)*stepX,t);
      const y=lerp(h/2,mid,t)+(1-i)*lerp(h*.128,stepY,t);
      camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(60);
      camera.lookAt(0,0,0);
      Object.assign(camera,{left:-x/scale,right:(w-x)/scale,top:y/scale,bottom:(y-h)/scale});
      camera.updateProjectionMatrix();
      renderer.clearDepth();
      renderer.shadowMap.needsUpdate=!sun.shadow.map;
      renderer.render(scene,camera);
      link.style.left=(wide ? x : Math.max(w*.15,54))+'px';
      link.style.top=(wide ? y+height*fit/2+30 : y)+'px';
    }
  }

  // Pick the slab plane, not individual furnishings. Gaps between tables or
  // stair treads must still open the floor beneath the pointer.
  const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0,1,0),0);
  const point = new T.Vector3();
  function pick(event) {
    const rect=canvas.getBoundingClientRect();
    const ndc={x:2*(event.clientX-rect.left)/rect.width-1,y:1-2*(event.clientY-rect.top)/rect.height};
    for(let i=plates.length-1;i>=0;i--) {
      const {camera,link}=plates[i];
      ray.setFromCamera(ndc,camera);
      if (!ray.ray.intersectPlane(plane,point)) continue;
      const x=Math.abs(point.x), z=Math.abs(point.z);
      if ((x<14.85 && z<12.85) || (x<17 && z<2)) return link;
    }
  }

  function idle() {
    if(canvas.width!==1) renderer.setSize(1,1,false);
  }
  function dispose() {
    for(const {sun} of plates) sun.shadow.dispose();
    for (const mat of finishes.values()) mat.dispose();
    renderer.dispose();
    canvas.remove();
  }
  return { canvas, draw, pick, idle, dispose };
}
