import * as T from './three.js';
import { desktop } from './quality.js';

// Keep multisampled colour at display resolution. Only the soft contact
// shadows are evaluated at half width and height, then filtered by depth.
export function interiorLight(renderer) {
  const size=new T.Vector2(), scale=new T.Vector2();
  const buffer=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1),
    samples:Math.min(desktop?4:2,renderer.capabilities.maxSamples),
    colorSpace:T.SRGBColorSpace,
  });
  const shadows=new T.WebGLRenderTarget(1,1,{
    depthBuffer:false, minFilter:T.NearestFilter, magFilter:T.NearestFilter,
  });
  const uniforms={
    picture:{value:buffer.texture}, depthMap:{value:buffer.depthTexture},
    occlusion:{value:shadows.texture}, inverseCamera:{value:null},
    scale:{value:scale}, perspective:{value:false},
  };
  const vertexShader=`
    varying vec2 coord;
    void main() {
      coord = uv;
      gl_Position = vec4(position.xy,0.,1.);
    }`;
  const common=`
    uniform sampler2D picture, depthMap;
    uniform mat4 inverseCamera;
    uniform bool perspective;
    varying vec2 coord;
    vec3 pos(vec2 uv) {
      // The half-resolution shadow taps can land between depth samples.
      // Reconstruct rays through the exact pixel that supplied each depth.
      // Otherwise even a flat wall acquires a striped, sawtooth normal.
      ivec2 size = textureSize(depthMap,0);
      ivec2 pixel = clamp(ivec2(uv*vec2(size)),ivec2(0),size-1);
      vec2 center = (vec2(pixel)+.5)/vec2(size);
      float depth = texelFetch(depthMap,pixel,0).r;
      vec4 p = inverseCamera * vec4(2.*vec3(center,depth)-1.,1.);
      return p.xyz / p.w;
    }`;
  function pass(fragmentShader) {
    return new T.ShaderMaterial({
      uniforms,vertexShader,fragmentShader:common+fragmentShader,depthTest:false,depthWrite:false,
    });
  }
  const shade=pass(`
    uniform vec2 scale;
    // At a silhouette, differentiate on the side that stays on the same
    // surface. A depth jump into the background gives a false hard outline.
    vec3 slope(vec3 p, vec2 d) {
      vec3 a=pos(coord+d)-p, b=p-pos(coord-d);
      return abs(a.z)<abs(b.z) ? a : b;
    }
    void main() {
      vec3 origin=pos(coord);
      float dark=0.;
      if (texture2D(picture,coord).a>.98 && (!perspective || origin.z > -20.)) {
        vec2 delta=2./vec2(textureSize(depthMap,0));
        vec3 normal=normalize(cross(slope(origin,vec2(delta.x,0)),slope(origin,vec2(0,delta.y))));
        vec2 radius = scale * (perspective ? .54/max(.8,-origin.z) : .48);
        // For a plan, use one consistent spiral across the whole surface.
        // Per-pixel random orientations crawl over the model as it turns.
        float angle=perspective ? 6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) : 0.;
        vec2 axis=vec2(cos(angle),sin(angle));
        for (int i=0;i<24;i++) {
          float f=(float(i)+.9)/24.;
          vec2 at=coord + radius*axis*(.1*f+.9*f*f);
          vec3 d=pos(clamp(at,0.,1.))-origin;
          float l=max(.001,length(d));
          dark+=max(0.,(dot(normal,d)-.004)/l-.035)*(1.-smoothstep(.02,.62,l));
          axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
        }
      }
      gl_FragColor=vec4(max(.29,1.-dark*(perspective ? .128 : .096)),0.,0.,1.);
    }`);
  const composite=pass(`
    uniform sampler2D occlusion;
    void main() {
      vec4 color=texture2D(picture,coord);
      if (color.a>.98) {
        vec2 grid=vec2(textureSize(occlusion,0));
        vec2 center=floor(coord*grid)+.5;
        float depth=pos(coord).z;
        float tolerance=perspective ? max(.025,-depth*.014) : .045;
        float total=.001, weight=.001;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
          vec2 tap=center+vec2(x,y);
          vec2 d=tap-coord*grid;
          vec2 uv=tap/grid;
          float gap=(pos(uv).z-depth)/tolerance;
          float w=max(0.,1.-.32*dot(d,d))/(1.+gap*gap);
          total+=w*texture2D(occlusion,uv).r;
          weight+=w;
        }
        color.rgb*=total/weight;
        if (perspective) {
          vec2 lens = coord-.5;
          color.rgb *= 1.-.26*dot(lens,lens);
        }
      }
      gl_FragColor=color;
      #include <colorspace_fragment>
    }`);
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),shade);
  screen.frustumCulled=false;
  function draw(scene,camera) {
    renderer.getDrawingBufferSize(size);
    buffer.setSize(size.x,size.y);
    shadows.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2));
    uniforms.inverseCamera.value=camera.projectionMatrixInverse;
    const projection=camera.projectionMatrix.elements;
    scale.set(projection[0]*.5,projection[5]*.5);
    uniforms.perspective.value=!!camera.isPerspectiveCamera;
    renderer.setRenderTarget(buffer);
    renderer.render(scene,camera);
    renderer.setRenderTarget(shadows);
    screen.material=shade;
    renderer.render(screen,camera);
    renderer.setRenderTarget(null);
    screen.material=composite;
    renderer.render(screen,camera);
  }
  // A large multisample target can take hundreds of MB on a 4K display.
  // Keep the shaders but release the attachments when the tour closes.
  draw.release=()=>{
    buffer.setSize(1,1);
    shadows.setSize(1,1);
  };
  return draw;
}
