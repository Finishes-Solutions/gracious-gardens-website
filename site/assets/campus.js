// ADD-4 addressing plat, sheet 4. Read the 160 ft scale bar, not the paper size.
// Plan coordinates stay in points below. Local +X is right, +Z is down the sheet.
// Heights are metres relative to the ground floor. Landscaping and cars are staging.
import * as THREE from './three.js';
import { detailed, filtering, loadMap } from './quality.js';

const scale = 160 * .3048 / 146.64;
const X = x => (x - 790) * scale;
const Z = z => (z - 890) * scale;
const centers = [1396.58, 1272.38, 1148.06, 1023.74, 835.7, 714.86, 594.14, 430.46, 314.06, 197.78];
const row = i => i >= 4 && i <= 6 ? 841.08 : 780.24;
export const parcels = centers.map((x, i) => ({ id: i + 1, x: X(x), z: Z(row(i)), rotation: 0 }));

// Continuous curb from the west approach, through the offset middle court
// and out the east approach. The 27' fire lane runs between 19' parking bays.
function drive() {
  const s = new THREE.Shape();
  s.moveTo(90.5, 946);
  s.lineTo(90.5, 749).lineTo(115.16, 749).lineTo(115.16, 758.5);
  s.quadraticCurveTo(115.16, 763, 120, 763).lineTo(132.68, 763).lineTo(132.68, 812.64).lineTo(120, 812.64);
  s.quadraticCurveTo(115.16, 812.64, 115.16, 817.2);
  s.bezierCurveTo(115.16, 832, 126, 842.3, 141, 842.3).lineTo(147, 842.3);
  s.quadraticCurveTo(151.52, 842.3, 151.52, 838).lineTo(151.52, 824.88);
  function island(x, y, k) {
    s.lineTo(x - k * 4.13, y).lineTo(x - k * 4.13, y + k * 13.3);
    s.bezierCurveTo(x - k * 4.13, y + k * 18.85, x + k * 4.13, y + k * 18.85, x + k * 4.13, y + k * 13.3);
    s.lineTo(x + k * 4.13, y);
  }
  island(328.94, 824.88, 1);
  s.lineTo(481.64, 824.88).lineTo(481.64, 838).quadraticCurveTo(481.64, 842.3, 486.2, 842.3);
  s.bezierCurveTo(498.6, 842.3, 508.64, 832, 508.64, 819.36).lineTo(508.64, 817.2);
  s.quadraticCurveTo(508.64, 812.64, 504, 812.64).lineTo(491.24, 812.64).lineTo(491.24, 763).lineTo(505, 763);
  s.quadraticCurveTo(511, 763, 507.2, 757.2).lineTo(513.8, 750.6);
  s.quadraticCurveTo(526, 760, 529.28, 754.3).lineTo(529.28, 736.92).lineTo(917.12, 736.92).lineTo(917.12, 754.3);
  s.quadraticCurveTo(921, 760, 932.5, 750.6).lineTo(939, 757.2).quadraticCurveTo(935, 763, 941, 763);
  s.lineTo(956.24, 763).lineTo(956.24, 812.64).lineTo(943.4, 812.64);
  s.quadraticCurveTo(938.84, 812.64, 938.84, 817.2).lineTo(938.84, 819.36);
  s.bezierCurveTo(938.84, 832, 949.2, 842.3, 961.6, 842.3).quadraticCurveTo(965.84, 842.3, 965.84, 838).lineTo(965.84, 824.88);
  island(1118.54, 824.88, 1);
  island(1291.82, 824.88, 1);
  s.lineTo(1452.68, 824.88).lineTo(1452.68, 838).quadraticCurveTo(1452.68, 842.3, 1457.2, 842.3);
  s.bezierCurveTo(1470, 842.3, 1481.84, 832, 1481.84, 817.2);
  s.quadraticCurveTo(1481.84, 812.64, 1477.2, 812.64).lineTo(1464.44, 812.64).lineTo(1464.44, 763).lineTo(1477.2, 763);
  s.quadraticCurveTo(1481.84, 763, 1481.84, 758.5).lineTo(1481.84, 749).lineTo(1506.56, 749).lineTo(1506.56, 946);
  s.lineTo(1481.84, 946).lineTo(1481.84, 892).bezierCurveTo(1481.84, 878.2, 1470, 867, 1457.2, 867);
  s.quadraticCurveTo(1452.68, 867, 1452.68, 871.6).lineTo(1452.68, 884.52);
  island(1291.82, 884.52, -1);
  island(1118.54, 884.52, -1);
  island(961.78, 884.52, -1);
  s.lineTo(924.6, 884.52).lineTo(924.6, 871.6).quadraticCurveTo(924.6, 867, 920, 867);
  s.lineTo(896.72, 867).lineTo(896.72, 808.8).lineTo(909.6, 808.8).quadraticCurveTo(914.2, 808.8, 914.2, 804.2);
  s.bezierCurveTo(914.2, 790.4, 904.4, 779.16, 889.1, 779.16);
  s.quadraticCurveTo(884.6, 779.16, 884.6, 783.6).lineTo(884.6, 796.56).lineTo(562.28, 796.56).lineTo(562.28, 783.6);
  s.quadraticCurveTo(562.28, 779.16, 557.6, 779.16).bezierCurveTo(544.6, 779.16, 533.36, 789.4, 533.36, 802);
  s.lineTo(533.36, 884.52);
  island(485.76, 884.52, -1);
  island(328.94, 884.52, -1);
  s.lineTo(151.52, 884.52).lineTo(151.52, 871.6).quadraticCurveTo(151.52, 867, 147, 867);
  s.lineTo(141, 867).bezierCurveTo(126, 867, 115.16, 878.2, 115.16, 892);
  s.lineTo(115.16, 946);
  return s;
}

function rounded(x, z, w, d, r) {
  const p = new THREE.Shape();
  p.moveTo(x + r, z);
  p.lineTo(x + w - r, z).quadraticCurveTo(x + w, z, x + w, z + r);
  p.lineTo(x + w, z + d - r).quadraticCurveTo(x + w, z + d, x + w - r, z + d);
  p.lineTo(x + r, z + d).quadraticCurveTo(x, z + d, x, z + d - r);
  p.lineTo(x, z + r).quadraticCurveTo(x, z, x + r, z);
  return p;
}

// The near shore is the only part of the lake adjacent to the apartments.
// Section taken from C-1 (3:1 banks on either side of the 20 ft shelf).
function bankLine(offset) {
  const p = [];
  const r = 46 - offset;
  for (const side of [-1, 1]) {
    const x = side < 0 ? 197.8 : 1323.32;
    for (let j = 0; j <= 12; j++) {
      const a = (side < 0 ? j : 12 - j) * Math.PI / 24;
      p.push(new THREE.Vector2(x + side * r * Math.cos(a), 939.64 - r * Math.sin(a)));
    }
  }
  p.unshift(new THREE.Vector2(197.8 - r, 946.5));
  p.push(new THREE.Vector2(1323.32 + r, 946.5));
  return p;
}

// One shared repeatable high-frequency surface map. Use linear RGB so the
// tint of each vertex remains the source of the grass and pavement colour.
function grain(random) {
  const width = 256;
  const pixels = new Uint8Array(width * width * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const v = Math.round(182 + 64 * random() + 8 * Math.sin((i % 1024) * .006136));
    pixels.set([v, v, v, 255], i);
  }
  const tex = new THREE.DataTexture(pixels, width, width);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Each crown is assembled from several tilted sprays. The lower branches
// are shaded in the geometry so that the crowns keep their depth from above.
function foliageTile(tile) {
  const plane = new THREE.PlaneGeometry();
  const uv = plane.attributes.uv;
  for (let i=0; i<uv.count; i++) {
    uv.setXY(i, (tile%4 + uv.getX(i))/4, (3 - Math.floor(tile/4) + uv.getY(i))/4);
  }
  plane.setAttribute('color',new THREE.Float32BufferAttribute([
    1,1,1, 1,1,1, .44,.49,.36, .44,.49,.36
  ],3));
  return plane;
}

function leafSpray(random,update) {
  const width = 128, data = new Uint8Array(width * width * 4);
  for (let i = 0; i < data.length; i += 4) data.set([179, 179, 179, 0], i);
  for (let j = 0; j < 27; j++) {
    const a = j * 2.4;
    const r = Math.sqrt(random()) * 43;
    for (let k = 0; k < 95; k++) {
      const b = random() * 6.28;
      const d = Math.sqrt(random()) * 19;
      const x = Math.round(64 + Math.cos(a) * r + Math.cos(b) * d);
      const y = Math.round(64 + Math.sin(a) * r + Math.sin(b) * d);
      const t = Math.round(110 + .66 * y + random() * 61);
      const n = (x + y * width) * 4;
      const pair=[t*.12,t*.19,t*.05,255,t*.12,t*.19,t*.05,255];
      data.set(pair,n);
      data.set(pair,n-width*4);
    }
  }
  const tex = new THREE.DataTexture(data, width, width);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.repeat.set(4,4);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  const material=new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide,
    vertexColors:true,alphaTest:.06,alphaToCoverage:true});
  // Reuse the exterior tour's atlas; keep the procedural fallback if offline.
  if(typeof Image!=='undefined') loadMap(detailed?'woodland-hd':'woodland').then(image=>{
    if(!image) return;
    const map=new THREE.Texture(image);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=filtering;
    map.needsUpdate=true;
    material.map=map;
    material.needsUpdate=true;
    tex.dispose();
    update();
  });
  return material;
}

// Instanced site-scale vehicles. Share vertices between adjacent cross
// sections for continuous highlights over the fenders and the roof.
function vehicle(wagon) {
  const shell = [], glazing = [], trim = [];
  function quad(buffer, a, b, c, d) {
    buffer.push(a,b,c,a,c,d);
  }
  const lift=wagon ? .093 : 0;
  const belt=z=>.928+lift-.033*z-.124*Math.max(0,z-1.29)**2;
  const sections=[-2.26,-2.205,-2.09,-1.92];
  for(const axle of [-1.31,1.31]) {
    sections.push(axle-.395);
    for(let i=0;i<=8;i++) sections.push(axle-.366*Math.cos(i*Math.PI/8));
    sections.push(axle+.395);
    if(axle<0) sections.push(-.61,.62);
  }
  sections.push(1.92,2.09,2.205,2.26);
  for (const side of [-1, 1]) {
    let last;
    for (const z of sections) {
      const w=.922-.218*Math.max(0,(Math.abs(z)-1.71)/.55)**3;
      const h=belt(z), arch=Math.abs(z)-1.31;
      const low=Math.abs(arch)>.367 ? .19+lift*.42 : .325+Math.sqrt(Math.max(0,.366**2-arch**2));
      const row=[[side*(w-.029),low,z],[side*w,low+.038,z],[side*w,h-.121,z],
        [side*(w-.02),h-.046,z],[side*(w-.09),h,z],[0,h+.034,z]];
      if(last) for(let i=0;i<5;i++) quad(shell,last[i],last[i+1],row[i+1],row[i]);
      if(Math.abs(z)===2.26) {
        for(let i=0;i<4;i++) quad(shell,[0,row[i][1],z],[...row[i]],[...row[i+1]],[0,row[i+1][1],z]);
        shell.push([...row[4]],[...row[5]],[0,h,z]);
      }
      last=row;
    }
    last=null;
    const h=wagon?1.675:1.454, back=wagon?-2.07:-1.71;
    // Roof and belt stations differ so the pillars follow the sloping glass.
    for(const [roof,waist,top,sidePanel=glazing,glass] of [
      [back,back,belt(back)+.043],
      [wagon?-1.84:-1.31,back+.16,h-.193,shell,true],
      [wagon?-1.65:-1.02,back+.29,h-.061,shell,true],
      [wagon?-1.44:-.89,back+.46,h-.033,shell],
      [-.355,-.33,h],[-.262,-.22,h-.003,trim],
      [.311,.621,h-.049],[.449,.784,h-.107,shell],
      [.91,1.02,h-(wagon ? .349 : .241),shell,true],[1.31,1.31,belt(1.31)+.041,shell,true]
    ]) {
      const w=.818-(top-.9-lift)*.26;
      const row=[[side*.83,belt(waist)-.011,waist],[side*w,top-.04,roof],
        [side*(w-.052),top,roof],[0,top+.047,roof]];
      if(last) {
        quad(sidePanel,last[0],last[1],row[1],row[0]);
        quad(shell,last[1],last[2],row[2],row[1]);
        quad(glass?glazing:shell,last[2],last[3],row[3],row[2]);
      }
      last=row;
    }
  }
  function geometry(buffer) {
    const g=new THREE.BufferGeometry(), points=[...new Set(buffer)];
    const indices=new Map(points.map((p,i)=>[p,i]));
    g.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
    g.setIndex(buffer.map(p=>indices.get(p)));
    g.computeVertexNormals();
    if(buffer===glazing) {
      const tones=points.flatMap(([,y])=>new THREE.Color(0x202c34)
        .lerp(new THREE.Color(0x647d8d),THREE.MathUtils.smoothstep(y,.95+lift,1.56+lift)).toArray());
      g.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
    }
    return g;
  }
  return [geometry(shell),geometry(glazing),geometry(trim)];
}

function alloyWheel() {
  const rim=new THREE.Shape();
  for(let i=0;i<6;i++) {
    for(const [angle,radius] of [[-.08,.177],[.08,.177],[.3,.061],[.74,.061]]) {
      const a=i*Math.PI/3+angle;
      const x=radius*Math.sin(a), y=radius*Math.cos(a);
      if(!i && angle<0) rim.moveTo(x,y);
      else rim.lineTo(x,y);
    }
  }
  return new THREE.ShapeGeometry(rim).rotateY(Math.PI/2);
}

export function buildCampus(finishes={},update=()=>{}) {
  const result = new THREE.Group();
  result.name = 'Apartment grounds';
  let seed = 832;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const range = (lo, hi) => lo + random() * (hi - lo);
  const pick = array => array[Math.floor(random() * array.length)];
  const half = Math.PI / 2;
  const turf = 0x88a05d, granite = 0x676765, cement = 0xe1dbcc;
  const walk = 0xd1cabb, curb = 0xf0e7d2, soil = 0x755c45, trim = 0x353c3c;

  // Store one instance matrix and tint per repeated part, even for the
  // wheelchair symbols and expansion joints. Group by geometry for batching.
  const parts = new Map();
  const boxes = new THREE.BoxGeometry();
  const rods = new THREE.CylinderGeometry(.5, .5, 1, 5, 1, true);
  const limbs = new THREE.CylinderGeometry(.31,.59,1,detailed?7:5,1,true);
  const plants = Array.from({length:8},(_,i)=>foliageTile(i+8));
  const disk = new THREE.CircleGeometry(.5, 12).rotateX(-half);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  function add(geometry, tint, x, y, z, w, h, d, yaw = 0, pitch = 0, roll = 0) {
    if (!parts.has(geometry)) parts.set(geometry, []);
    const batch = parts.get(geometry);
    dummy.position.set(X(x), y, Z(z));
    dummy.scale.set(w, h, d);
    dummy.rotation.set(pitch, yaw, roll, 'YXZ');
    dummy.updateMatrix();
    batch.push([dummy.matrix.clone(), color.set(tint).clone()]);
  }
  function bar(tint, x, y, z, w, h, d, yaw) {
    add(boxes, tint, x, y, z, w, h, d, yaw);
  }

  const positions = [], colors = [], uv = [], groups=[];
  const road=0x585d62;
  function patch(shape, y, tint, depth = 0) {
    const geom = depth ? new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 })
      : new THREE.ShapeGeometry(shape, 8).toNonIndexed();
    const p = geom.getAttribute('position');
    const finish=tint===turf?1:tint===road?2:0;
    const repeat=finish===1?3.7:finish===2?3.15:12;
    if (finish) groups.push([positions.length/3,p.count,finish]);
    color.set(tint);
    for (let i = 0; i < p.count; i++) {
      const x = X(p.getX(i)), z = Z(p.getY(i));
      positions.push(x, y - p.getZ(i), z);
      colors.push(color.r, color.g, color.b);
      uv.push(x / repeat, z / repeat);
    }
    geom.dispose();
  }

  // A cut edge distinguishes the limit of the model from a property line.
  patch(rounded(68, 699, 1461, 247, 13), -2.75, 0x675e51, .47);
  patch(rounded(67, 698, 1463, 249, 14), -2.36, 0xe2d6bf, .39);
  const cut = rounded(67.5, 698.5, 1462, 248, 13.5).getPoints(8);
  const front = cut.findIndex(v => v.y === 946.5);
  cut.splice(front + 1, 0, ...bankLine(0).reverse());
  const plate = new THREE.Shape(cut);
  patch(plate, -.207, 0xb9a588, 2.153);
  patch(plate, -.195, turf);

  function strip(a, b, low, high, tintA, tintB, grass=false) {
    const start=positions.length/3;
    function point(p, y, tint) {
      color.set(tint);
      positions.push(X(p.x), y, Z(p.y));
      colors.push(color.r, color.g, color.b);
      uv.push(X(p.x) / (grass ? 3.7 : 16), Z(p.y) / (grass ? 3.7 : 6));
    }
    for (let i = 1; i < a.length; i++) {
      point(a[i - 1], low, tintA);
      point(b[i - 1], high, tintB);
      point(b[i], high, tintB);
      point(b[i], high, tintB);
      point(a[i], low, tintA);
      point(a[i - 1], low, tintA);
    }
    if(grass) groups.push([start,positions.length/3-start,1]);
  }
  strip(bankLine(0), bankLine(9.2), -.195, -1.21, turf, 0x8ca25f,true);
  strip(bankLine(9.2), bankLine(27.5), -1.21, -1.28, 0x8ca25f, 0x93a960,true);
  strip(bankLine(27.5), bankLine(36.6), -1.28, -2.29, 0x93a960, 0x82904f,true);
  strip(bankLine(36.6), bankLine(37.4), -2.29, -2.30, 0xc7be9a, 0xd8d3ae);
  strip(bankLine(37.4), bankLine(41.4), -2.30, -2.30, 0x89b8a2, 0x639f9c);
  patch(new THREE.Shape(bankLine(41.4)), -2.30, 0x639f9c);

  // Walks follow the offset rows. Leave planting beds along the front and
  // rear walls and cross to both ends of each ground floor breezeway.
  for (const [l, r, top, bottom, start, end] of [
    [132.8, 491.1, 736.44, 824.66, 7, 10],
    [533.55, 896.5, 796.8, 885.36, 4, 7],
    [956.5, 1464.2, 736.44, 824.66, 0, 4]
  ]) {
    const path = rounded(l, top, r - l, bottom - top, 14);
    for (let i = start; i < end; i++) {
      const x = centers[i], z = row(i);
      const left = i === end - 1 ? l + 4.6 : (x + centers[i + 1]) / 2 + 2.3;
      const right = i === start ? r - 4.6 : (x + centers[i - 1]) / 2 - 2.3;
      path.holes.push(rounded(left, top + 4.6, right - left, z - 4.2 - top - 4.6, 4.5));
      path.holes.push(rounded(left, z + 4.2, right - left, bottom - z - 8.8, 4.5));
      for (const s of [-1, 1]) {
        patch(rounded(x - 44.65, z + s * 34 - 5, 89.3, 10, 1), -.044, soil);
        patch(rounded(x + s * 46.3 - 2.7, z - 32, 5.4, 25, 2), -.065, soil);
        patch(rounded(x + s * 46.3 - 2.7, z + 7, 5.4, 25, 2), -.065, soil);
      }
      patch(rounded(x - 44.3, z - 38.2, 88.6, 76.4, 1), -.055, granite, .15);
      for (let along = left + 1; along < right; along += 5.4) {
        for (const edge of [top + 2.3, bottom - 2.3]) bar(0xb7b1a4, along, -.017, edge, .022, .006, 1.52);
      }
    }
    patch(path, -.02, walk, .19);
  }
  patch(rounded(132.8, 884.9, 1331.4, 4.5, 2), -.033, cement);
  patch(rounded(132.8, 890.2, 1331.4, 6.4, 2), -.068, turf);
  // Tactile corner returns connect the sidewalk to the adjacent curb ramp.
  for (const [x, z, direction, k] of [[122.2,835.1,1,-1], [502,835.1,-1,-1],
    [945.2,835.1,1,-1], [1474.6,835.1,-1,-1], [122.2,874.1,1,1], [1474.6,874.1,-1,1],
    [540.4,786.55,1,1], [906.75,786.55,-1,1]]) {
    const a = Math.atan2(direction, k);
    bar(walk, x + direction * 7.6, -.113, z + k * 7.6, 1.83, .151, 7.14, a);
    for (let i = .43; i < 2.91; i += .43)
      bar(0x9d8272, x + i * direction, -.031, z + k * i, 1.76, .013, .08, a);
  }

  const asphalt = drive();
  patch(asphalt, -.146, road);
  const edge = asphalt.getPoints(6);
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i], b = edge[i + 1];
    if (a.distanceTo(b) < .01 || (a.y === 946 && b.y === 946)) continue;
    bar(curb, (a.x + b.x) / 2, -.078, (a.y + b.y) / 2, a.distanceTo(b) * scale + .025, .14, .153, -Math.atan2(b.y - a.y, b.x - a.x));
  }

  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  base.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  base.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  base.computeVertexNormals();
  const material=new THREE.MeshLambertMaterial({ map:grain(random),vertexColors:true,side:THREE.DoubleSide });
  finishes.turf=material.clone();
  finishes.asphalt=material.clone();
  // The scans are centred on 82% linear grey. Mix fine grain with a much
  // broader, rotated sample of the same surface to break up repeating tiles.
  if(detailed) for(const ground of [finishes.asphalt,finishes.turf]) {
    const contrast=ground===finishes.asphalt ? '2.65' : '1.32';
    ground.customProgramCacheKey=()=>contrast;
    ground.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 fine=texture2D(map,vMapUv).rgb-0.82;
        vec2 across=mat2(0.16,0.12,-0.12,0.16)*vMapUv;
        vec3 broad=texture2D(map,across).rgb-0.82;
        diffuseColor.rgb*=clamp(0.82+${contrast}*fine+1.08*broad,0.38,1.08);`);
    };
  }
  // The compact noise map is shared by the three surfaces until the scans load.
  let start=0;
  for (const [offset,count,index] of groups) {
    if (offset>start) base.addGroup(start,offset-start,0);
    base.addGroup(offset,count,index);
    start=offset+count;
  }
  if (start<positions.length/3) base.addGroup(start,positions.length/3-start,0);
  const surface = new THREE.Mesh(base,[material,finishes.turf,finishes.asphalt]);
  surface.name = 'Paving, sidewalks and lawns';
  surface.receiveShadow = true;
  result.add(surface);
  // Cast only the solid plinth, not custom surface triangles nearly tangent
  // to the light. A shadow-only box also avoids self-shadowing the water.
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(481, 2, 79), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  plinth.position.set(3, -1.4, -22);
  plinth.castShadow = true;
  result.add(plinth);

  // Soft contact under vehicles and canopies remains visible when directional
  // shadows are switched off for slower hardware.
  const shade = new THREE.PlaneGeometry().rotateX(-half);
  function groundShade(x, z, y, w, d) {
    add(shade, 0xffffff, x, y, z, w, 1, d);
  }

  const tires = new THREE.CylinderGeometry(.5, .5, 1, detailed?16:10).rotateZ(half);
  const rims = alloyWheel();
  const sedan = vehicle(false), crossover = vehicle(true);
  const paint = [0xd7dbdc, 0x486075, 0x35383c, 0xacaeaf, 0xedece8, 0x8d3437, 0x6b655e, 0x273744, 0x788989];
  function car(x, z, angle) {
    const tint = pick(paint);
    const wagon = random() > .55, length = range(.92, 1.04);
    const lift = wagon ? .093 : 0;
    const [shell, glass, pillar] = wagon ? crossover : sedan;
    function part(shape, tint, u, y, v, width, height, depth, turn=0) {
      const sx = x + (u * Math.cos(angle) + v * length * Math.sin(angle)) / scale;
      const sz = z + (v * length * Math.cos(angle) - u * Math.sin(angle)) / scale;
      add(shape, tint, sx, y - .146, sz, width, height, depth * length, angle+turn);
    }
    part(shade, 0xffffff, 0, .015, 0, 3.5, 1, 7.1);
    part(shell, tint, 0, 0, 0, 1, 1, 1);
    part(glass, 0xffffff, 0, 0, 0, 1, 1, 1);
    part(pillar,0x171d22,0,0,0,1,1,1);
    part(boxes,0x171c20,0,.304+lift*.4,0,1.733,.19,4.06);
    for (const side of [-1, 1]) {
      part(boxes, tint, side * .941, .992+lift, .728, .252, .105, .14);
      part(boxes, 0x1d272f, side * .917, .943+lift, .73, .222, .058, .119);
      part(boxes, 0xe5ebec, side * .526, .626+lift, 2.26, .358, .087, .026);
      part(boxes, 0xb12125, side * .502, .84+lift, -2.26, .421, .113, .026);
      part(boxes, 0x24282b, side * .91, .213+lift*.42, 0, .035, .056, 1.805);
      if(wagon) part(boxes,0x29333b,side*.525,1.707,-.593,.047,.044,1.49);
      for(const v of [-.81,.06]) part(boxes,0xbcbebb,side*.928,.758+lift,v,.022,.037,.188);
      for (const v of [-1.31, 1.31]) {
        part(tires, 0x1c1e20, side * .792, .323, v, .254, .657, .657);
        part(tires, 0xbcc0c2, side * .918, .323, v, .018, .402, .402);
        if(detailed) {
          part(tires,0x363b3f,side*.929,.323,v,.01,.357,.357);
          part(rims,0xbfc5c8,side*.937,.323,v,1,1,1,side<0?Math.PI:0);
        }
      }
    }
    part(boxes, 0x1b2025, 0, .498+lift, 2.26, .793, .252, .028);
    part(boxes, 0xc9ced1, 0, .632+lift, 2.266, .856, .026, .028);
    part(boxes, 0x292b2f, 0, .284+lift*.42, -2.26, 1.29, .121, .028);
    part(boxes, 0xf4efd9, 0, .68+lift, -2.26, .336, .153, .032);
  }

  const white = 0xf3efe5;
  function accessible(x, z, sign) {
    const blue = 0x356a87;
    // Two bays share a diagonally striped access aisle.
    for (let i = -3; i < 17; i += 2) {
      const lo = Math.max(0, i), hi = Math.min(17, i + 7.7);
      const cx = x - 3.85 + (lo + hi) * .5 - i;
      bar(white, cx, -.129, z + sign * (lo + hi) * .5, (hi - lo) * scale * Math.SQRT2, .01, .104, -sign * Math.PI / 4);
    }
    for (const side of [-1, 1]) {
      const cx = x + side * 8.25;
      const cz = z + 13 * sign;
      bar(blue, cx, -.123, cz, 1.52, .016, 1.52);
      const ring = new THREE.Vector2();
      for (let j = 0; j < 10; j++) {
        const a = .12 + j * .46;
        ring.set(.37 * Math.cos(a), .37 * Math.sin(a));
        bar(white, cx + sign * (ring.x - .115) / scale, -.108,
          cz + sign * (ring.y + .172) / scale, .19, .01, .075, half - a);
      }
      add(disk, white, cx - sign * .41, -.106, cz - sign * 1.46, .29, .013, .29);
      bar(white, cx - sign * .43, -.104, cz - sign * .3, .104, .01, .54);
      bar(white, cx + sign * .39, -.104, cz + sign * .1, .62, .01, .105);
      bar(white, cx + sign * 1.43, -.104, cz + sign * .64, .11, .01, .55, .43);
      add(rods, trim, cx, .754, z - sign * .8, .045, 1.75, .045);
      bar(blue, cx, 1.62, z - sign * .8, .32, .46, .03);
      bar(white, cx, 1.48, z - sign * .8, .28, .075, .032);
    }
  }

  // Coordinates are the first stripe of each uninterrupted run. For an ADA
  // group the listed index locates the access aisle, with clear bays beside it.
  function bays(x, z, count, side, aisles = [], alongZ = false) {
    const pitch = 8.251;
    for (let i = 0; i <= count; i++) {
      const u = x + pitch * i;
      const v = z + side * 8.75;
      function at(tint, along, cross, elevation, width, h, d) {
        if (alongZ) bar(tint, cross, elevation, along, d, h, width);
        else bar(tint, along, elevation, cross, width, h, d);
      }
      at(white, u, v, -.136, .103, .012, 5.68);
      if (i === count) break;
      const mid = u + pitch / 2;
      if (aisles.includes(i)) {
        accessible(mid, z, side);
        continue;
      }
      at(0xcac8be, mid, z + side * 2.05, -.089, 1.54, .125, .154);
      if (aisles.some(n => Math.abs(n - i) === 1) || random() > .265) continue;
      const turn = Math.PI * Math.floor(random() * 2) + range(-.034, .034);
      const parked = v + side * .95;
      const shift = mid + range(-.33, .33);
      if (alongZ) car(parked, shift, turn + half);
      else car(shift, parked, turn);
    }
  }

  for (const [x, n, aisle] of [[151.52, 21, 10], [333.08, 18, 8], [965.84, 18, 11], [1122.68, 20, 6], [1295.96, 19, 6]]) {
    bays(x, 824.88, n, 1, [aisle]);
    bays(x, 884.52, n, -1);
  }
  bays(489.94, 884.52, 5, -1);
  bays(924.6, 884.52, 4, -1);
  bays(529.28, 736.92, 47, 1);
  bays(562.28, 796.56, 39, -1, [8, 31]);
  for (const [x, side] of [[132.68, -1], [491.24, 1], [956.24, -1], [1464.44, 1]]) {
    bays(763.08, x, 6, side, [], true);
  }
  bays(808.8, 896.72, 7, 1, [], true);

  // Low masonry enclosures at the head of the end courts and both turns.
  function service(x, z, yaw, count) {
    const w = count * 3.8;
    const part = (tint, u, y, v, a, b, c) =>
      bar(tint, x + (u * Math.cos(yaw) + v * Math.sin(yaw)) / scale, y,
        z + (v * Math.cos(yaw) - u * Math.sin(yaw)) / scale, a, b, c, yaw);
    part(cement, 0, -.15, 0, w, .12, 4.25);
    part(granite, 0, .86, -2, w, 1.98, .19);
    for (const k of [-1, 1]) part(granite, k * (w / 2 - .09), .86, 0, .18, 1.98, 4);
    part(trim, 0, .78, 1.9, w, 1.77, .08);
    for (let i = 0; i < count; i++) {
      const u = (i + .5) * 3.8 - w * .5;
      part(0x42544d, u, .56, -.17, 2.12, 1.22, 1.46);
      part(0x373c36, u, 1.19, -.17, 2.18, .105, 1.57);
    }
  }
  service(102.8, 743, 0, 2);
  service(504.6, 745.3, -Math.PI / 4, 1);
  service(945.1, 745.3, Math.PI / 4, 1);
  service(1494.2, 743, 0, 2);

  // Lamps on the planted islands. The dark metal fence follows the north
  // boundary with a return along the west edge of the apartment drives.
  function lamp(x, z, side) {
    add(rods, granite, x, .116, z, .37, .61, .37);
    add(rods, trim, x, 2.62, z, .102, 5.32, .102);
    bar(trim, x, 5.22, z + 1.23 * side, .08, .09, .89);
    bar(trim, x, 5.24, z + 2.88 * side, .34, .11, .58);
    bar(0xfff6d3, x, 5.17, z + 2.88 * side, .287, .03, .52);
  }
  for (const x of [328.94, 1118.54, 1291.82]) lamp(x, 836, 1);
  for (const x of [485.76, 961.78]) lamp(x, 873, -1);
  for (const x of [583, 723, 862]) lamp(x, 735.7, 1);
  for (const x of [161, 407, 1020, 1224, 1423]) lamp(x, 891.7, -1);

  for (let x = 82; x < 1516; x += 9) {
    bar(trim, x, .702, 727.5, .083, 1.83, .083);
    bar(trim, x + 4.5, 1.31, 727.5, scale * 9, .065, .07);
    bar(trim, x + 4.5, .366, 727.5, scale * 9, .065, .07);
  }
  for (let z = 727.5; z < 896; z += 9) {
    bar(trim, 82, .702, z + 9, .083, 1.83, .083);
    bar(trim, 82, 1.31, z + 4.5, .07, .065, scale * 9);
    bar(trim, 82, .366, z + 4.5, .07, .065, scale * 9);
  }

  const bark = 0x67594a;
  const foliage = [0xe7f4d3,0xfff4b9,0xddeace,0xcfded4,0xedf1b3];
  function spray(tile, tint, x, y, z, w, h, a, tilt, roll=0) {
    add(plants[tile-8], tint, x, y, z, w, h, 1, a, tilt, roll);
  }
  function tree(x, z, h) {
    const y = z > 901 && x > 197 && x < 1324 ? -1.231 : -.195;
    groundShade(x, z, y + .048, h * .94, h * .88);
    const lean = range(-.036,.036)*h;
    const twist = range(0,Math.PI*2);
    const tone = new THREE.Color(pick(foliage));
    const span = range(.83,1.21);
    // Trunk and boughs are tapered solids; only the leaf clusters use the atlas.
    add(limbs,bark,x+lean/(2*scale),y+h*.31,z,h*.041,h*.64,h*.041,0,0,-lean/(.62*h));
    const count = detailed ? 10 : 7;
    for(let i=0;i<count;i++) {
      const fraction=i/(count-1);
      const a=twist+i*2.4;
      const r=h*(.29-.27*fraction)*span*range(.81,1.1);
      const baseY=h*(.29+.29*fraction), rise=h*range(.19,.265);
      const bx=x+lean*baseY/(h*.62*scale);
      const dx=r*Math.sin(a)/scale, dz=r*Math.cos(a)/scale;
      const w=h*range(.36,.52)*span, height=h*range(.32,.48);
      const shade=tone.clone().multiplyScalar(range(.75,1.2)*(.87+.48*fraction));
      add(limbs,bark,bx+dx*.5,y+baseY+rise*.5,z+dz*.5,h*.019,
        Math.hypot(r,rise),h*.019,a,Math.atan2(r,rise));
      const cx=bx+dx, cy=y+baseY+rise, cz=z+dz;
      for(let k=0;k<3;k++) {
        // One near-horizontal spray closes the top on the site plan.
        const angle=a+k*2.094, offset=w*.11/scale;
        spray(8+(i+k)%2,shade,cx+offset*Math.sin(angle),cy+(k===2?.1:0)*height,
          cz+offset*Math.cos(angle),w,height,angle,k===2?-1.04:range(-.6,-.18),range(-.3,.3));
      }
    }
  }

  function border(x,z,h,tile) {
    const a=range(0,Math.PI);
    const tint=new THREE.Color(pick(foliage)).multiplyScalar(range(.9,1.28));
    for(let i=0;i<3;i++) {
      spray(tile,tint,x,h*.328-.041,z,h*(tile<12?1.56:1.13),h,
        a+i*2.094,range(-.82,-.36));
    }
  }

  // A loose windbreak beyond the fence frames the buildings without hiding
  // stair landings or the parking court. The foreground planting stays low.
  for (let x = 81; x < 1518; x += range(7, 15)) {
    tree(x, range(710, 719), range(4.2, 10.4));
    if (random() < .55) tree(x + 3, range(718, 724), range(2.6, 5.4));
  }
  for (const x of [76.6, 1518.5]) {
    for (let z = 734; z < 930; z += range(9, 19)) tree(x, z, range(3.7, 6.9));
  }
  for (const x of [143, 258, 337, 477, 557, 765, 905, 960, 1097, 1216, 1306, 1380, 1403, 1442]) {
    tree(x, range(907, 917), range(3.1, 6.7));
    if (random() > .5) tree(x + 9, 919, range(2.6, 4.9));
  }
  for(let x=205;x<1315;x+=range(13,37)) {
    const count=Math.floor(range(4,12));
    for(let j=0;j<count;j++) {
      const z=range(928,930), h=range(.37,.92), angle=range(0,Math.PI);
      const y=-1.28-(z-921.14)/9.1*1.01+h*.34;
      for(const turn of [0,half]) spray(14+j%2,0xd6d399,x+j,y,z,h*1.5,h,angle+turn,-.45);
    }
  }
  for (const [x, z] of [[139, 834], [483, 833], [963, 833], [1456, 834], [550, 789], [895, 789]]) tree(x, z, 4.05);
  for (let i = 0; i < centers.length; i++) {
    const x = centers[i], z = row(i);
    for (const side of [-1, 1]) {
      // Layer planting against the setbacks, leaving stair entrances clear.
      groundShade(x,z+side*36,-.031,6.1,2.6);
      for(let j=-5;j<=5;j++) {
        border(x+j, z+side*range(34.5,36.7),range(.85,1.49),8+Math.abs(j)%2);
      }
      for (const end of [-1, 1]) {
        groundShade(x+end*19,z+side*37,-.032,11.8,2.3);
        for(let j=0;j<12;j++) {
          const along=x+end*(7.5+j*2.12);
          border(along,z+side*range(36.8,37.6),range(.62,1.1),j%3===1?9:11);
          if(detailed || j%2===0) border(along+.53,z+side*38.7,range(.37,.63),
            j%5===2?12:14+j%2);
          if(j<6 || j>9) border(x+side*range(45.8,47.5),z+end*(8+j*2),
            range(.75,1.23),j%3===0?10:8);
        }
      }
      const outside = x + side * 50;
      if (i === 7 || i === 8 || i === 9) tree(outside, z + 31, 2.73);
      else tree(outside, z + side * 29.8, range(3.1, 4.1));
      // Mechanical pads set back from the central breezeway.
      const rear = z + (row(i) > 800 ? -1 : 1) * 16.1;
      bar(cement, outside, -.08, rear, 1.7, .19, 4.56);
      for (const n of [-1, 0, 1]) {
        bar(0x998f7e, outside, .461, rear + n * 4.2, 1.04, .919, 1.04);
        add(disk, trim, outside, .926, rear + n * 4.2, .716, .017, .716);
        add(disk, 0xbfb6a4, outside, .938, rear + n * 4.2, .204, .02, .204);
      }
    }
  }

  // Fade the perimeter of grounded shadows rather than baking them into an
  // image. This stays sharp in close-ups without a site-sized texture atlas.
  const alpha = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) {
    const r2 = ((i % 64 - 31.5) ** 2 + (Math.floor(i / 64) - 31.5) ** 2) / 1024;
    alpha.set([255, 255, 255, Math.round(155 * Math.max(0, 1 - r2) ** 2)], i * 4);
  }
  const shadow = new THREE.DataTexture(alpha, 64, 64);
  shadow.magFilter = THREE.LinearFilter;
  shadow.needsUpdate = true;
  const contact = new THREE.MeshBasicMaterial({ map: shadow, color: 0x252d1e, transparent: true, depthWrite: false });
  const leaves = leafSpray(random,update);
  const matte = new THREE.MeshLambertMaterial();
  const glossy = new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, shininess: 34, specular: 0x697579 });
  const windows = new THREE.MeshPhongMaterial({side:THREE.DoubleSide,vertexColors:true,shininess:34,specular:0x394553});
  for (const [geometry, instances] of parts) {
    const material = geometry === shade ? contact : plants.includes(geometry) ? leaves
      : geometry===sedan[0] || geometry===crossover[0] ? glossy
      : geometry===sedan[2] || geometry===crossover[2] ? glossy
      : geometry===sedan[1] || geometry===crossover[1] ? windows : matte;
    const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
    instances.forEach(([matrix, tint], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint);
    });
    mesh.castShadow = geometry !== shade;
    mesh.receiveShadow = geometry !== shade && material !== leaves;
    result.add(mesh);
  }
  return result;
}
