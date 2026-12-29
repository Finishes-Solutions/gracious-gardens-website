import { desktop, detailed, filtering, outdoorMaps, loadMap } from './quality.js';
import { makeMesh } from './mesh.js?v=5';
import { buildApartments } from './building.js?v=4';
import { bindWoodland, buildLandscape } from './landscape.js?v=5';
import { buildVehicles } from './vehicles.js?v=4';

// The sun stays fixed as we orbit. Bake one depth map for the assembled building.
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
  uniform float lift;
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
    vec3 q = (p+vec3(0.,lift,0.)-eye) * mat3(right,up,-back);
    // Near plane 0.4 m, far plane 300 m.
    gl_Position = vec4(lens*q.x/aspect, lens*q.y, 1.00267023*q.z-.80106809, q.z);
  }
`;

const fragment = `#version 300 es
  precision highp float;
  in vec3 p, n, albedo, shadowUV;
  flat in int material;
  uniform vec3 eye;
  uniform int slice;
  uniform sampler2D panorama, grove;
  uniform bool hasSky, hasGrove;
  uniform highp sampler2DShadow depthMap;
  uniform sampler2D detail, woodland;
  uniform sampler2D roof, roofRelief, brick, brickRelief, turf, asphalt, plaster, timber;
  uniform bool scans, coverage;
  out vec4 pixel;
  ${sunSpace}

  float hash(vec2 v) {
    vec3 f = fract(vec3(v.xyx)*vec3(.1031,.103,.0973));
    f += dot(f,f.yzx+33.33);
    return fract((f.x+f.y)*f.z);
  }
  float noise(vec2 v) { return texture(detail, v/256.).r; }

  float sat(float x) { return clamp(x,0.,1.); }
  // The panorama extends 5.625 degrees below the horizon. Align its sun
  // with the shadow camera and use the same bearing in all reflections.
  float longitude(vec3 ray) { return atan(ray.z,ray.x)/6.2831853+.233; }
  // One rounded crown per step, with whole steps around the horizon.
  float crownLine(float bearing, float count) {
    float x = bearing*count, i = mod(floor(x),count), t = 2.*fract(x)-1.;
    return (.42+.58*hash(vec2(i,count)))*sqrt(1.-.8*t*t);
  }
  vec3 environment(vec3 ray) {
    float y = max(.0,ray.y);
    vec3 haze = vec3(.86,.89,.91);
    vec3 color = mix(haze,vec3(.38,.64,.89),1.-exp(-5.4*y));
    if (hasSky) {
      float elevation = asin(min(1.,y));
      // Draw more of the high cloud layer into the low architectural view.
      float latitude=elevation+.19*sin(2.*elevation);
      vec2 uv = vec2(longitude(ray),(.03125+latitude/3.14159265)/.53125);
      vec3 photo = textureLod(panorama,uv,0.).rgb;
      float blue=smoothstep(.015,.15,photo.b-photo.r);
      photo*=mix(vec3(1.10,1.10,1.1),vec3(.86,1.08,1.25),blue);
      color = mix(haze,photo,smoothstep(-.055,.14,y));
    }
    // Dry pasture runs out to a hazy line of distant oaks.
    float bearing = longitude(ray);
    float crowns = max(crownLine(bearing,310.),.86*crownLine(bearing+.0013,190.));
    float mottle = textureLod(detail,vec2(bearing*5.,ray.y*1.7),1.).r;
    vec3 pasture = mix(vec3(.66,.67,.54),vec3(.45,.50,.35),smoothstep(.02,.30,-ray.y));
    pasture *= .93+.14*mottle;
    vec3 trees = mix(vec3(.50,.57,.55),vec3(.40,.47,.42),smoothstep(-.012,.02,-ray.y));
    color = mix(color,trees,smoothstep(-.0016,.0016,.013*crowns-.003-ray.y));
    return mix(color,pasture,smoothstep(.013,.024,-ray.y));
  }

  float exposure(vec3 normal) {
    if (any(greaterThan(abs(shadowUV-.5),vec3(.499)))) return 1.;
    // Offset each tap to the depth of its receiver plane. A fixed bias alone
    // leaves visible moiré on long, oblique surfaces such as the parking court.
    vec3 right = normalize(cross(vec3(0,1,0),sun));
    vec2 slope = vec2(dot(normal,right),dot(normal,cross(sun,right)));
    slope *= (32./56.)/max(.12,abs(dot(normal,sun)));
    vec3 uv = shadowUV;
    float texel = 1./float(textureSize(depthMap,0).x);
    uv.z -= .000055+texel*(abs(slope.x)+abs(slope.y));
    float v = 0.;
    for (int x=-1; x<=1; ++x) for (int y=-1; y<=1; ++y) {
      vec2 tap = vec2(x,y)*texel*1.24;
      v += texture(depthMap,uv+vec3(tap,dot(tap,slope)));
    }
    return v/9.;
  }

  // Scans are neutral so the elevation colours still come from the model.
  // Project the roof along the slope, keeping the courses parallel to the
  // eaves. Use the same tangent frame to light the ridges and mortar joints.
  vec3 surfaceDetail(inout vec3 normal) {
    vec3 tangent = normalize(cross(vec3(0.,1.,0.),normal));
    vec3 up = cross(normal,tangent);
    vec2 st = vec2(dot(p,tangent),dot(p,up));
    bool tiled = material==3;
    st /= tiled ? vec2(9.6,6.3) : vec2(1.55,1.50);
    // Filter relief a little more than colour. Tiny ridges otherwise
    // turn into moving highlights as a roof or wall becomes edge-on.
    vec3 bump = (tiled ? texture(roofRelief,st,.7) : texture(brickRelief,st,.45)).xyz*2.-1.;
    normal = normalize(normal+(tangent*bump.x+up*bump.y)*(tiled ? .46 : .64));
    float grain = tiled ? texture(roof,st,.35).r : texture(brick,st,.2).r;
    float patina = noise(st*1.15)-.5;
    return albedo*grain*(255./210.)*(1.+(tiled?.16:.09)*patina);
  }

  // Exterior materials use the same world coordinates on every elevation.
  vec3 paint(vec3 normal, vec2 uv) {
    vec3 c = albedo;
    float speck = noise(uv*33.)-.5;
    if (material==1) {
      float row = p.y*5.;
      float width = max(.035,fwidth(row)*.6);
      float edge = abs(fract(row+.5)-.5);
      float seam = 1.-smoothstep(.048-width,.048+width,edge);
      float grain = scans ? texture(plaster,uv/1.8).r-.824 : speck;
      c *= 1.+(scans?1.45:.07)*grain+(.046*sin(row*6.283)-.19*seam)*(1.-smoothstep(.3,.95,width));
    } else if (material==3) {
      vec2 tile = abs(normal.x) > abs(normal.z) ? p.zx : p.xz;
      tile *= vec2(3.4,6.);
      tile.x += .5*mod(floor(tile.y),2.);
      float lip = 1.-smoothstep(.0,.26,fract(tile.y));
      c *= .97+.18*speck+(.18*(hash(floor(tile))-.5)-.22*lip)*(1.-smoothstep(.45,1.,fwidth(tile.y)));
    } else if (material==4) {
      c *= scans ? .76+.31*noise(uv*.34)+.11*noise(uv*2.25)+1.45*(texture(turf,uv/3.7).r-.824)
                 : .74+.23*noise(uv*.33)+.22*noise(uv*11.)+.25*speck;
      // Mown stripes run along the parking edge. Softer at a distance.
      c *= vec3(1.04,1.,.95)*(.985+.031*sin(uv.x*3.65+.22*noise(uv*.53)));
      float treeShade = smoothstep(36.,49.,length(uv)+6.*noise(uv*.32));
      c *= 1.-.71*treeShade;
    } else if (material==5) {
      c *= .8+.33*noise((p.xz+p.y)*7.)+.21*speck;
    } else if (material==6 || material==10) {
      c *= scans ? .48+texture(timber,uv.yx/2.4).g
                 : .84+.26*noise(uv*vec2(38.,1.4))+.15*speck;
    } else if (material==7 || material==8) {
      float grit = material==7 ? .13 : .33;
      c *= .83+.16*noise(uv*.5)+.13*noise(uv*3.)+grit*speck;
      if (material==8) {
        if (scans) c *= 1.+1.25*(texture(asphalt,uv/3.15).r-.824);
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
      c *= scans ? 1.+1.7*(texture(plaster,uv/2.7).r-.824) : .99+.045*speck;
    }
    return c;
  }

  // Use the landscaped surroundings below the skyline and the actual
  // sky above it. Parallax shifts the tree line on the upper sashes.
  vec3 reflection(vec3 ray) {
    vec3 r = normalize(ray + p / 62.);
    vec3 color = environment(ray);
    if (hasGrove && r.y < .34) {
      vec2 uv = vec2(longitude(r),clamp(.425+r.y*.88,.04,.95));
      vec3 photo = textureLod(grove,uv,1.2).rgb;
      photo = mix(photo,vec3(dot(photo,vec3(.21,.72,.07))),.44);
      color = mix(photo*vec3(.76,.88,1.),color,smoothstep(.09,.30,r.y));
    } else if (!hasGrove) {
      color = mix(vec3(.19,.27,.23),color,smoothstep(.06,.14,r.y));
    }
    return mix(color,vec3(.31,.33,.35),smoothstep(.02,.28,-r.y));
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
    float shade = .39+.32*sin(57.*seed);
    float blinds = smoothstep(shade,shade+.015,height);
    float stripe = .5+.5*sin(p.y*98.)*(1.-smoothstep(.025,.065,fwidth(p.y)));
    float interior = .68+.45*noise(vec2(1.2*depth,seed*32.));
    vec3 room = albedo*(.38+.45*height)*interior+vec3(.36,.341,.31)*blinds*(.68+.32*stripe)*(.7+.30*lit);
    float curtain = .72+.26*noise(vec2(depth*5.,seed*32.))+.1*cos(depth*27.);
    float reveal=smoothstep(.225,.39,height)*(1.-smoothstep(.628,.803,height));
    room *= curtain*(.82+.18*reveal);
    room += vec3(.14,.115,.091)*smoothstep(.64,.91,seed)*(.5+.5*sin(depth*17.))*(1.-blinds);
    return mix(room,reflected,.42+.45*fresnel)+vec3(1.,.88,.72)*(.16*glint+lit*pow(sat(dot(ref,sun)),80.));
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
    // Tight contact around the casing, sills, inside corners and eaves.
    if (q.y<9.57 && q.x<11.23 && q.z<7.91) {
      float dy=abs(mod(q.y-.03,3.2)-1.6);
      bool side=q.x>11.05;
      bool smallPane=!side && q.x>4.7 && q.x<7.5 && q.y>3.2;
      float dx=side ? min(q.z,min(abs(q.z-6.13),abs(q.z-3.05))) :
               smallPane ? abs(q.x-5.94) : min(abs(q.x-3.09),abs(q.x-9.34));
      vec2 edge=vec2(dx,dy)-(smallPane?vec2(.445,.64):vec2(.813,.945));
      if ((side || q.z>6.98) && (material==0 || material==9 || material==1)) {
        ao *= 1.-.37*exp(-length(max(edge,vec2(0.)))*11.);
        if (q.x<7.55) ao *= 1.-.31*exp(-abs(q.x-7.52)*3.4-abs(q.z-7.)*3.);
      }
      ao *= 1.-.13*exp(-abs(q.y-3.17)*12.);
    }
    return ao;
  }

  void main() {
    // Clip the continuous stucco walls in building coordinates so a roof
    // or a floor can move as a rigid piece without stretching the texture.
    if (slice>=0 && int(clamp(floor((p.y+.06)/3.2),0.,3.))!=slice) discard;
    vec3 view = normalize(eye-p);
    if (material < 0) {
      pixel = vec4(environment(-view),1.);
      return;
    }

    vec3 haze = vec3(.76,.82,.87);
    if (material==13) {
      vec4 tree = texture(woodland, albedo.rg,.35);
      if (tree.a < (coverage ? .03 : .48)) discard;
      vec3 canopy = tree.rgb / max(tree.a,.14) * albedo.b;
      if (length(p.xz)<20.) {
        float lit=texture(depthMap,shadowUV-vec3(0.,0.,.0002));
        canopy *= .65+.35*lit;
      }
      pixel = vec4(mix(canopy,haze,.38*smoothstep(40.,118.,length(p-eye))),coverage ? smoothstep(.1,.88,tree.a) : 1.);
      return;
    }
    vec3 normal = normalize(faceforward(n,-view,n));
    float incidence = sat(dot(normal,sun));
    float visibility = incidence>0. ? exposure(normal) : 0.;
    vec2 uv = abs(normal.y)>.76 ? p.xz : abs(normal.x)>.7 ? p.zy : p.xy;
    vec3 q = vec3(abs(p.x),max(0.,p.y),abs(p.z));
    float ao = occlusion(q);
    vec3 diffuse;
    if (scans && ((material==3 && abs(normal.y)<.999) || (material==9 && abs(normal.y)<.1))) {
      diffuse = surfaceDetail(normal);
      incidence = sat(dot(normal,sun));
    } else diffuse = paint(normal,uv);
    float light = visibility*incidence;
    if (material==5) light = (.13+.87*visibility)*(.48+.52*abs(dot(sun,normal)));

    // Cool open shade above, soft warm bounce from the court below.
    vec3 fill = mix(vec3(.50,.45,.395),vec3(.62,.715,.832),normal.y*.5+.5);
    fill *= .94+.10*smoothstep(0.,9.,p.y);
    vec3 direct = vec3(.985,.805,.60);
    vec3 color = diffuse*(fill*ao+direct*light*(.45+.55*ao));
    if (material==2) color = windowLight(view,normal,uv,visibility)*ao;
    if (material==5) color += vec3(.16,.12,.026)*visibility*sat(dot(-view,sun));
    if (material==11) color += vec3(.35,.30,.27)*visibility*pow(sat(dot(reflect(-view,normal),sun)),28.);
    if (material==12) color = vec3(.91,.87,.73);
    if (material==14 || material==15) {
      vec3 ref = reflect(-view,normal);
      float rim = pow(1.-sat(dot(view,normal)),3.);
      float gloss = sat(dot(sun,ref));
      float coat = material==14 ? .31+.58*rim : .145+.44*rim;
      color = mix(material==14 ? color*.47 : color,reflection(ref),coat);
      color += vec3(1.,.88,.64)*visibility*(.65*pow(gloss,96.)+.83*pow(gloss,580.));
    }
    if (material==8) {
      // Scattered skylight on asphalt at grazing angles.
      float sheen = pow(1.-sat(view.y),3.)*(.64+.38*noise(uv*1.4));
      color += vec3(.145,.154,.18)*sheen;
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

export function renderer(canvas, redraw) {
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

  const mesh = makeMesh(buildApartments,buildLandscape,buildVehicles);
  const count = mesh.indices.length;
  const building = mesh.parts[0];
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 3 ? 1 : 3, gl.FLOAT, false, 40, i * 12);
  }
  gl.enable(gl.DEPTH_TEST);

  const maxDimension = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  const size = Math.min(desktop ? 4096 : 2048, maxDimension);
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
  gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(map);
  gl.deleteProgram(shadowPass);

  // A single seeded, mipmapped noise field keeps all detail stable during rotation.
  let seed = 271;
  const detail = Uint8Array.from({ length: 256*256 }, () => (seed = seed * 16807 % 2147483647) % 256);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, detail);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);

  const pass = program(vertex, fragment);
  bindWoodland(gl, pass, redraw);
  gl.uniform1i(gl.getUniformLocation(pass, 'detail'), 1);
  const coverage = gl.getParameter(gl.SAMPLES)>1;
  if (coverage) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  gl.uniform1i(gl.getUniformLocation(pass,'coverage'),coverage);
  const maps = ['roof','roofRelief','brick','brickRelief','turf','asphalt','plaster','timber'];
  // Until the first visible frame all colour samplers share the noise
  // texture. This also keeps the shadow sampler alone on texture unit zero.
  for (const name of maps) gl.uniform1i(gl.getUniformLocation(pass,name),1);
  async function applyScans() {
    const [images, timber] = await Promise.all([outdoorMaps(),loadMap('timber-hd')]);
    if (gl.isContextLost() || !timber || Object.values(images).some(img=>!img)) return;
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    const strength = ext && Math.min(filtering,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    for (const [i,name] of maps.entries()) {
      const image = name==='timber' ? timber : images[name.replace('Relief','-normal')];
      gl.activeTexture(gl.TEXTURE0+3+i);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      if (ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,strength);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(gl.getUniformLocation(pass,name),3+i);
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.uniform1i(gl.getUniformLocation(pass,'scans'),1);
    redraw();
  }
  async function background(name, unit, sampler, ready) {
    const image = await loadMap(name);
    if (!image || gl.isContextLost() || image.width>maxDimension) return;
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(gl.getUniformLocation(pass,sampler),unit);
    gl.uniform1i(gl.getUniformLocation(pass,ready),1);
    redraw();
  }
  for (const name of ['panorama','grove']) gl.uniform1i(gl.getUniformLocation(pass,name),1);
  let requested=false;
  const eye = gl.getUniformLocation(pass, 'eye');
  const sky = gl.getUniformLocation(pass, 'sky');
  const aspect = gl.getUniformLocation(pass, 'aspect');
  const slice = gl.getUniformLocation(pass, 'slice');
  const lift = gl.getUniformLocation(pass, 'lift');
  gl.depthFunc(gl.LEQUAL);
  function draw(angle, elevation, distance, separation = 0) {
    if (!requested) {
      requested=true;
      background(detailed && maxDimension>=4096?'skylight':'skylight-small',11,'panorama','hasSky');
      if (detailed) {
        background('outlook',12,'grove','hasGrove');
        applyScans();
      }
    }
    const orbit = distance * Math.cos(elevation);
    gl.uniform3f(eye, orbit*Math.sin(angle), 4.8+distance*Math.sin(elevation), orbit*Math.cos(angle));
    gl.uniform1f(aspect, canvas.width/canvas.height);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(sky, 0);
    if (separation>0) {
      for (let floor=0;floor<=3;floor++) {
        gl.uniform1i(slice,floor);
        gl.uniform1f(lift,separation*(floor===3 ? 15 : floor*2.5));
        gl.drawElements(gl.TRIANGLES,building.count,gl.UNSIGNED_INT,0);
      }
      gl.uniform1f(lift,0);
    }
    gl.uniform1i(slice,-1);
    const start=separation>0 ? building.count : 0;
    gl.drawElements(gl.TRIANGLES,count-start,gl.UNSIGNED_INT,start*Uint32Array.BYTES_PER_ELEMENT);
    gl.uniform1i(sky, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  draw.maxDimension=maxDimension;
  return draw;
}
