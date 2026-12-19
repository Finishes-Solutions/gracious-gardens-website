import * as T from './three.js';

// Contact shadows in the corners of rooms, under cabinets and at the edges
// of soft furnishings. Work in eye-space metres in both camera projections.
export function interiorLight(renderer) {
  const size = new T.Vector2();
  const buffer = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
    samples: 2,
    colorSpace: T.SRGBColorSpace,
  });
  const uniforms = {
    picture: {value:buffer.texture}, depthMap: {value:buffer.depthTexture},
    inverseCamera: {value:null}, scale: {value:null}, perspective: {value:false},
  };
  const material = new T.ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false, premultipliedAlpha:true,
    vertexShader:`
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D picture, depthMap;
      uniform mat4 inverseCamera;
      uniform vec2 scale;
      uniform bool perspective;
      varying vec2 coord;
      vec3 pos(vec2 uv) {
        vec4 p = inverseCamera * vec4(2.*vec3(uv,texture2D(depthMap,uv).r)-1.,1.);
        return p.xyz/p.w;
      }
      void main() {
        vec4 color=texture2D(picture,coord);
        vec3 origin=pos(coord);
        vec3 normal=normalize(cross(dFdx(origin),dFdy(origin)));
        if(color.a > .98) {
          vec2 radius = scale * (perspective ? .54 / max(.8,-origin.z) : .48);
          // Interleave sampling directions to soften bands around trim.
          float angle=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          vec2 axis = vec2(cos(angle),sin(angle));
          float dark=0.;
          for (int i=0;i<20;i++) {
            float f=(float(i)+.9)/20.;
            vec2 at=coord + radius * axis * (.1*f+.9*f*f);
            vec3 d=pos(at)-origin;
            float l=max(.001,length(d));
            dark+=max(0., (dot(normal,d)-.004)/l-.035)*(1.-smoothstep(.02,.62,l));
            axis = mat2(-.73737,.67549,-.67549,-.73737)*axis;
          }
          color.rgb *= max(.40,1.-dark*.096);
        }
        gl_FragColor=color;
        #include <colorspace_fragment>
      }`,
  });
  const screen = new T.Mesh(new T.PlaneGeometry(2,2),material);
  screen.frustumCulled=false;
  const scale=new T.Vector2();
  return (scene,camera) => {
    renderer.getDrawingBufferSize(size);
    buffer.setSize(size.x,size.y);
    uniforms.inverseCamera.value=camera.projectionMatrixInverse;
    const projection=camera.projectionMatrix.elements;
    uniforms.scale.value=scale.set(projection[0]*.5,projection[5]*.5);
    uniforms.perspective.value=!!camera.isPerspectiveCamera;
    renderer.setRenderTarget(buffer);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    renderer.render(screen,camera);
  };
}
