import { bindWoodland } from './landscape.js?v=4';

// The sun and building stay put as we orbit. Only the viewer and balance of
// direct, sky and interior light change, so the depth map can be baked once.
const sunSpace = `
  const vec3 sun = normalize(vec3(-.62,.66,.84));
  const vec3 center = vec3(0.,4.8,0.);
  vec3 projectSun(vec3 p) {
    vec3 right = normalize(cross(vec3(0,1,0), sun));
    return (p - center) * mat3(right, cross(sun,right), -sun) / vec3(32.,32.,56.);
  }
`;

const shadowVertex = `#version 300 es
  layout(location=0) in vec3 position;
  ${sunSpace}
  layout(location=3) in float surface;
  void main() {
    gl_Position = surface==13. ? vec4(3.,3.,3.,1.) : vec4(projectSun(position), 1.);
  }
`;

const vertex = `#version 300 es
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec3 color;
  layout(location=3) in float surface;
  uniform vec3 eye;
  uniform float aspect;
  uniform bool sky;
  out vec3 p, n, albedo, shadowUV;
  flat out int material;
  ${sunSpace}
  void main() {
    vec3 back = normalize(eye-center);
    vec3 right = normalize(cross(vec3(0,1,0),back));
    vec3 up = cross(back,right);
    float lens = 2.41421356 * min(1., aspect); // 45 degrees along the short side
    if (sky) {
      // Full screen triangle at the far plane. Only gaps in the scene need sky shading.
      vec2 corner = gl_VertexID == 0 ? vec2(-1,-1) : gl_VertexID == 1 ? vec2(3,-1) : vec2(-1,3);
      p = eye + right * corner.x * aspect + up * corner.y - back * lens;
      material = -1;
      gl_Position = vec4(corner, 1., 1.);
      return;
    }
    p = position;
    n = normal;
    albedo = color / 255.;
    material = int(surface);
    shadowUV = projectSun(p)*.5+.5;
    vec3 q = (p-eye) * mat3(right,up,-back);
    // Near plane 0.4 m, far plane 300 m.
    gl_Position = vec4(lens*q.x/aspect, lens*q.y, 1.00267023*q.z-.80106809, q.z);
  }
`;

const fragment = `#version 300 es
  precision highp float;
  in vec3 p, n, albedo, shadowUV;
  flat in int material;
  uniform vec3 eye;
  uniform float dusk;
  uniform highp sampler2DShadow depthMap;
  uniform sampler2D detail, woodland;
  out vec4 pixel;
  ${sunSpace}

  float hash(vec2 v) {
    vec3 f = fract(vec3(v.xyx)*vec3(.1031,.103,.0973));
    f += dot(f,f.yzx+33.33);
    return fract((f.x+f.y)*f.z);
  }
  float noise(vec2 v) { return texture(detail, v/256.).r; }

  float sat(float x) { return clamp(x,0.,1.); }
  vec3 horizon() { return mix(vec3(.94,.93,.87),vec3(1.,.56,.34),dusk); }
  vec3 zenith() { return mix(vec3(.35,.59,.86),vec3(.075,.14,.29),dusk); }

  // A distant second layer of pines carries the treeline past the geometry.
  vec3 environment(vec3 ray) {
    float y = max(.0,ray.y);
    float towardSun = sat(dot(ray, normalize(vec3(sun.x,.07,sun.z))));
    vec3 c = mix(horizon(),zenith(),1.-exp(-(7.6-.9*dusk)*y));
    vec2 uv = ray.xz / (y+.09) * vec2(1.7,2.65);
    uv += vec2(.5*noise(uv*1.6),.35*noise(uv*2.1));
    float cloud = .41*noise(uv)+.25*noise(uv*2.2)+.16*noise(uv*5.)+.1*noise(uv*11.)+.08*noise(uv*25.);
    c = mix(c,mix(vec3(1.,.98,.95),vec3(.90,.59,.51),dusk),
            smoothstep(.45,.76,cloud)*smoothstep(.015,.26,y)*.87);
    c += vec3(1.,.72,.36)*(.115*pow(towardSun,12.)+.85*pow(towardSun,530.));
    if (ray.y < .24) {
      float az = atan(ray.z,ray.x)/6.2831853+.5;
      float rough = noise(vec2(az*2200.,ray.y*290.));
      float h = .067+.044*noise(ray.xz*14.)+.025*noise(ray.xz*103.)+.019*rough;
      // Correct for eye elevation so the ridge descends in overhead views.
      float height = ray.y + eye.y/104.;
      float crown = az*471.+noise(ray.xz*108.)*.64;
      float tier = hash(vec2(floor(crown),12.));
      h += .026*tier * (1.-smoothstep(.16,.5,abs(fract(crown)-.5)));
      float treeline = 1.-smoothstep(h-.007,h+.007,height);
      vec3 forest = mix(vec3(.13,.20,.18),vec3(.045,.077,.115),dusk);
      forest += (.09*rough+.06*noise(ray.xz*208.))*(1.-.8*dusk);
      c = mix(c,mix(forest,c,.68*smoothstep(-.03,.21,height)),treeline);
    }
    return c;
  }

  float exposure(vec3 normal) {
    if (any(greaterThan(abs(shadowUV-.5),vec3(.499)))) return 1.;
    // Offset each tap to the depth of its receiver plane. A fixed bias alone
    // leaves visible moiré on long, oblique surfaces such as the parking court.
    vec3 right = normalize(cross(vec3(0,1,0),sun));
    vec2 slope = vec2(dot(normal,right),dot(normal,cross(sun,right)));
    slope *= (32./56.)/max(.12,abs(dot(normal,sun)));
    vec3 uv = shadowUV;
    uv.z -= .00008+.00048*(abs(slope.x)+abs(slope.y));
    float v = 0.;
    for (int x=-1; x<=1; ++x) for (int y=-1; y<=1; ++y) {
      vec2 tap = vec2(x,y)*.0006;
      v += texture(depthMap,uv+vec3(tap,dot(tap,slope)));
    }
    return v/9.;
  }

  // Exterior materials use the same world coordinates on every elevation.
  vec3 paint(vec3 normal, vec2 uv) {
    vec3 c = albedo;
    float speck = noise(uv*33.)-.5;
    if (material==1) {
      float row = p.y*5.;
      float seam = 1.-smoothstep(0.,.21,fract(row));
      c *= 1.+.07*speck+(.06*fract(row)-.23*seam)*(1.-smoothstep(.3,.95,fwidth(row)));
    } else if (material==3) {
      vec2 tile = abs(normal.x) > abs(normal.z) ? p.zx : p.xz;
      tile *= vec2(3.4,6.);
      tile.x += .5*mod(floor(tile.y),2.);
      float lip = 1.-smoothstep(.0,.26,fract(tile.y));
      c *= .97+.18*speck+(.18*(hash(floor(tile))-.5)-.22*lip)*(1.-smoothstep(.45,1.,fwidth(tile.y)));
    } else if (material==4) {
      c *= .74+.23*noise(uv*.33)+.22*noise(uv*11.)+.25*speck;
      float treeShade = smoothstep(36.,49.,length(uv)+6.*noise(uv*.32));
      c *= 1.-.71*treeShade;
    } else if (material==5) {
      c *= .8+.33*noise((p.xz+p.y)*7.)+.21*speck;
    } else if (material==6 || material==10) {
      c *= .84+.26*noise(uv*vec2(38.,1.4))+.15*speck;
    } else if (material==7 || material==8) {
      float grit = material==7 ? .13 : .33;
      c *= .83+.16*noise(uv*.5)+.13*noise(uv*3.)+grit*speck;
      if (material==8) {
        float stain = noise(uv*vec2(.3,.17));
        c *= .95+.14*stain+.09*(noise(uv*15.)-.5);
      }
    } else if (material==9) {
      vec2 brick = uv*vec2(2.5,5.);
      brick.x += .5*mod(floor(brick.y),2.);
      vec2 edge = min(fract(brick),1.-fract(brick));
      float mortar = 1.-smoothstep(.01,.043,min(2.*edge.x,edge.y));
      c *= .96+.09*speck+(.1*(hash(floor(brick))-.5)+.19*mortar)*(1.-smoothstep(.4,1.,fwidth(brick.y)));
    } else {
      c *= .99+.045*speck;
    }
    return c;
  }

  // Approximate the sky, trees and paving in glazing without rendering a
  // cubemap each frame. Reflections follow the moving eye in world space.
  vec3 reflection(vec3 ray) {
    // Intersect the reflected ray with a distant stand of trees. The top
    // storey sees over more of the crowns than a ground-floor window.
    vec2 grove = ray.xz+p.xz/54.;
    float trees = .072+.06*noise(grove*24.)+.075*noise(grove*142.)-p.y/54.;
    vec2 leaves = grove*187.+ray.y*vec2(66.,81.);
    float dappling = .68*noise(leaves)+.32*noise(leaves*3.);
    vec3 sky = mix(horizon(),zenith(),sat(ray.y*1.65));
    vec3 woods = vec3(.16,.24,.22)*(.28+1.24*dappling)*(1.-.70*dusk);
    vec3 base = mix(woods,sky,smoothstep(trees-.03,trees+.02,ray.y+.035*(dappling-.5)));
    if (ray.y < 0.) {
      vec2 ground = p.xz + ray.xz * (p.y/max(.05,-ray.y));
      float lawn = smoothstep(25.,29.,length(ground));
      vec3 reflected = mix(vec3(.31,.315,.33),vec3(.24,.32,.18),lawn);
      base = mix(base,reflected*(1.-.74*dusk),smoothstep(.01,.21,-ray.y-p.y/54.));
    }
    return base;
  }

  vec3 windowLight(vec3 view, vec3 normal, vec2 uv, float lit) {
    vec3 ref = reflect(-view,normal);
    float fresnel = pow(1.-sat(dot(normal,view)),3.);
    float seed = hash(floor(albedo.rb*512.));
    float height = fract((p.y-.03)/3.2);
    vec3 reflected = reflection(ref);
    float glint = pow(sat(dot(ref,normalize(vec3(sun.x,.13,sun.z)))),14.);
    // Parallax across the interior and a different blind height in each opening.
    float depth = uv.x + .72*dot(view.xz,normal.zx)/max(.25,dot(normal,view));
    float shade = .43+.31*sin(57.*seed);
    float blinds = smoothstep(shade,shade+.015,height);
    float stripe = .5+.5*sin(p.y*98.)*(1.-smoothstep(.025,.065,fwidth(p.y)));
    float interior = .68+.45*noise(vec2(1.2*depth,seed*32.));
    vec3 room = albedo*(.38+.45*height)*interior+vec3(.28,.26,.21)*blinds*(.56+.44*stripe)*(.55+.45*lit);
    float warm = smoothstep(.30,.42,seed);
    float curtain = .55+.36*noise(vec2(depth*5.,seed*32.))+.09*cos(depth*27.);
    vec3 bulb = mix(vec3(1.16,.66,.27),vec3(1.28,1.06,.75),fract(seed*17.3));
    vec3 glow = bulb*warm*curtain*(.76+.46*height)*(1.-.2*blinds*(1.-stripe));
    room = mix(room*(.29+curtain),room*.25+glow,dusk);
    return mix(room,reflected,.33-.14*warm*dusk+.52*fresnel)+vec3(1.,.83,.55)*(.37*glint+lit*pow(sat(dot(ref,sun)),80.));
  }

  // Ambient contact at foundations and foliage. Deepen the stairwell and the
  // strip under the fascia so the underside of each overhang stays shaded.
  float occlusion(vec3 q) {
    vec2 wall = max(q.xz-vec2(11.1,7.75),vec2(0));
    float ao = 1.-.48*exp(-length(wall)*1.8-q.y*2.3);
    float tree = length(q.xz-vec2(14.7,8.4));
    float shrubs = length(max(q.xz-vec2(12.3,9.4),vec2(0)));
    ao *= 1.-exp(-q.y*3.)*(.53*exp(-tree*1.4)+.34*exp(-shrubs*2.)*smoothstep(1.,2.4,q.x));
    ao *= .55+.45*smoothstep(0.,1.4,max(max(q.x-1.65,q.z-6.6),q.y-8.2));
    if (q.y < 9.6 && q.x < 11.5 && q.z < 8.4) ao *= 1.-.31*exp((q.y-9.6)*3.);
    return ao;
  }

  // Local pools of amber light at the breezeway sconces and timber truss.
  vec3 lamps(vec3 q) {
    vec3 offset = q-vec3(1.5,2.32,8.43);
    offset.y -= 3.2*step(3.92,q.y);
    vec3 peak = q-vec3(0.,9.12,8.16);
    float falloff = .85/(.19+dot(offset,offset))+1.35/(.38+dot(peak,peak));
    return vec3(1.,.61,.28)*dusk*falloff*.57;
  }

  void main() {
    vec3 view = normalize(eye-p);
    if (material < 0) {
      pixel = vec4(environment(-view),1.);
      return;
    }

    vec3 haze = mix(vec3(.74,.81,.86),vec3(.38,.42,.56),dusk);
    if (material==13) {
      vec4 tree = texture(woodland, albedo.rg);
      if (tree.a<.48) discard;
      vec3 canopy = tree.rgb*albedo.b*mix(vec3(1.),vec3(.30,.35,.49),dusk);
      pixel = vec4(mix(canopy,haze,.38*smoothstep(40.,118.,length(p-eye))),1.);
      return;
    }
    vec3 normal = faceforward(n,-view,n);
    float incidence = sat(dot(normal,sun));
    float visibility = incidence>0. ? exposure(normal) : 0.;
    vec2 uv = abs(normal.y)>.76 ? p.xz : abs(normal.x)>.7 ? p.zy : p.xy;
    vec3 q = vec3(abs(p.x),max(0.,p.y),abs(p.z));
    float ao = occlusion(q);
    float light = visibility*incidence;
    if (material==5) light = (.13+.87*visibility)*(.48+.52*abs(dot(sun,normal)));

    vec3 fill = mix(vec3(.56,.61,.71),vec3(.245,.31,.44),dusk);
    fill *= .96+.17*normal.y;
    vec3 direct = mix(vec3(.96,.765,.5),vec3(.30,.13,.065),dusk);
    vec3 color = paint(normal,uv)*(fill*ao+direct*light+lamps(q));
    if (material==2) color = windowLight(view,normal,uv,visibility*(1.-dusk))*ao;
    if (material==5) color += vec3(.16,.12,.026)*visibility*sat(dot(-view,sun))*(1.-dusk);
    if (material==11) color += vec3(.35,.30,.27)*visibility*(1.-dusk)*pow(sat(dot(reflect(-view,normal),sun)),28.);
    if (material==12) color = mix(vec3(.91,.87,.73),vec3(1.,.91,.59),dusk);
    if (material==14 || material==15) {
      vec3 ref = reflect(-view,normal);
      float rim = pow(1.-sat(dot(view,normal)),3.);
      float gloss = sat(dot(sun,ref));
      float coat = (material==14 ? .48 : .10)+.47*rim;
      color = mix(material==14 ? color*.47 : color,reflection(ref),coat);
      color += vec3(1.,.88,.64)*visibility*pow(gloss,74.)*(1.-dusk);
    }
    if (material==8) {
      // Scattered skylight on asphalt at grazing angles.
      float sheen = pow(1.-sat(view.y),3.)*(.64+.38*noise(uv*1.4));
      color += mix(vec3(.145,.154,.18),vec3(.06,.08,.13),dusk)*sheen;
    }
    // A gentle shoulder retains detail in light trim in the midday sun.
    vec3 highlights = max(vec3(.0),color-.82);
    color = min(color,vec3(.82))+.18*(1.-exp(-highlights/.18));

    float depth = length(p-eye);
    color = mix(color,haze,.39*smoothstep(34.,118.,depth));
    float edge = length(p.xz);
    if (edge > 57.) color = mix(color,environment(-view),smoothstep(57.,88.,edge));
    pixel = vec4(color,1.);
  }
`;

export function renderer(canvas, mesh) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return null;

  function program(vert, frag) {
    const result = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(result, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(result);
    if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
      throw Error(gl.getAttachedShaders(result).map(shader => gl.getShaderInfoLog(shader)).join(' ') +
        gl.getProgramInfoLog(result));
    }
    gl.useProgram(result);
    return result;
  }

  const count = mesh.length / 10;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 3 ? 1 : 3, gl.FLOAT, false, 40, i * 12);
  }
  gl.enable(gl.DEPTH_TEST);

  const size = 2048;
  const depth = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const map = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, map);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
  const shadowPass = program(shadowVertex, '#version 300 es\nvoid main() {}');
  gl.viewport(0, 0, size, size);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, count);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(map);
  gl.deleteProgram(shadowPass);

  // A single seeded, mipmapped noise field keeps all detail stable during rotation.
  let seed = 271;
  const detail = Uint8Array.from({ length: 256*256 }, () => (seed = seed * 16807 % 2147483647) % 256);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, detail);
  gl.generateMipmap(gl.TEXTURE_2D);

  const pass = program(vertex, fragment);
  bindWoodland(gl, pass);
  gl.uniform1i(gl.getUniformLocation(pass, 'detail'), 1);
  const eye = gl.getUniformLocation(pass, 'eye');
  const sky = gl.getUniformLocation(pass, 'sky');
  const aspect = gl.getUniformLocation(pass, 'aspect');
  const light = gl.getUniformLocation(pass, 'dusk');
  gl.depthFunc(gl.LEQUAL);
  return (angle, elevation, distance, dusk = 0) => {
    const orbit = distance * Math.cos(elevation);
    gl.uniform3f(eye, orbit*Math.sin(angle), 4.8+distance*Math.sin(elevation), orbit*Math.cos(angle));
    gl.uniform1f(light, dusk);
    gl.uniform1f(aspect, canvas.width/canvas.height);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(sky, 0);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.uniform1i(sky, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
