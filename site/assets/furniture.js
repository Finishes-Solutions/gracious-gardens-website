import { relief, scan } from './materials.js';
// Original furnishings for sheets A-101A through A-106C. The apartment
// layouts supply the footprints. Finishes, loose decor and fixture details
// are design illustrations. Each piece faces +Z, with its rear edge toward
// -Z. All dimensions are in metres and the floor is Y = 0.
import * as THREE from './three.js';

const pi = Math.PI;
const signs = [-1, 1];
const cube = new THREE.BoxGeometry();
const square = new THREE.PlaneGeometry();
const ball = new THREE.SphereGeometry(1, 12, 7);
const disc = new THREE.CylinderGeometry(1, 1, 1, 20);
const rod = new THREE.CylinderGeometry(1, 1, 1, 8);
const up = new THREE.Vector3(0, 1, 0);
const swatches = new Map();
const finishes = new Map();

// Stable procedural surfaces, generated once regardless of the number of rooms.
function texture(pattern) {
  if (!pattern || typeof document === 'undefined') return null;
  if (swatches.has(pattern)) return swatches.get(pattern);
  const canvas = document.createElement('canvas');
  const n = canvas.width = canvas.height = 384;
  const ctx = canvas.getContext('2d');
  let seed = 101;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, n, n);

  if (pattern === 'wood' || pattern === 'veneer') {
    if (pattern === 'veneer') { ctx.translate(n, 0); ctx.rotate(pi / 2); }
    for (let i = 0; i < 600; i++) {
      const y = random() * n;
      ctx.strokeStyle = 'rgba(83,42,9,' + (.05 + random() * .17) + ')';
      ctx.lineWidth = .15 + random() * 1.8;
      ctx.beginPath();
      for (let x = 0; x <= n; x += 8) {
        const wave = Math.sin(y * .06 + x * 2 * pi / n) * 5 + Math.sin(x * .022 + y * .03) * 1.8;
        ctx.lineTo(x, y + wave + random() * .5);
      }
      ctx.stroke();
    }
  } else if (pattern === 'subway' || pattern === 'backsplash') {
    ctx.fillStyle = '#b2b4ad';
    ctx.fillRect(0, 0, n, n);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 4; col++) {
      const x = 96 * col + (row % 2 ? 48 : 0), y = row * 48;
      ctx.fillStyle = 'hsl(43,13%,' + (91 + random() * 8) + '%)';
      ctx.fillRect(x, y, 94, 46);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, y, 94, 2);
    }
    if (pattern === 'backsplash') {
      const shade = ctx.createLinearGradient(0, 0, 0, n);
      shade.addColorStop(0, '#43372b64');
      shade.addColorStop(.35, '#43372b12');
      shade.addColorStop(.89, '#43372b00');
      shade.addColorStop(1, '#43372b30');
      ctx.fillStyle = shade;
      ctx.fillRect(0,0,n,n);
    }
  } else if (pattern.startsWith('print')) {
    const variant = Number(pattern.slice(-1)) % 3;
    const palette = [
      ['#ddd8c8','#c67852','#d2b38a','#859883','#445b4d','#253e36'],
      ['#e5d1b8','#f9eed6','#d8985e','#c46640','#794939','#392b29'],
      ['#d2ded9','#f7cb88','#8eaaa6','#4d7c7c','#365558','#20383e']
    ][variant];
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = palette[1];
    ctx.beginPath();
    ctx.arc(n * [.34, .68, .5][variant], n * .34, 67, 0, 2 * pi);
    ctx.fill();
    for (let j = 2; j < 6; j++) {
      ctx.fillStyle = palette[j];
      ctx.beginPath();
      ctx.moveTo(0, n);
      for (let x = 0; x <= n; x += 2) {
        const ridge = 41 * Math.sin(variant + x * .012 + j * 2.6) + 17 * Math.sin(x * .021 - j * 2);
        ctx.lineTo(x, j * 47 + 62 + ridge + random() * 5);
      }
      ctx.lineTo(n, n);
      ctx.fill();
    }
  } else if (pattern === 'rug') {
    ctx.fillStyle = '#e9ddc5';
    ctx.fillRect(0, 0, n, n);
    ctx.strokeStyle = '#877c61';
    for (const inset of [8, 12, 25, 31]) ctx.strokeRect(inset, inset, n - 2 * inset, n - 2 * inset);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) {
      const x = 54 + i * 46, y = 64 + j * 64;
      ctx.beginPath();
      ctx.moveTo(x - 20, y); ctx.lineTo(x, y - 28);
      ctx.lineTo(x + 20, y); ctx.lineTo(x, y + 28);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#b1a487';
      ctx.fillRect(x - 3, y - 3, 6, 6);
    }
  } else if (pattern === 'throw') {
    ctx.fillStyle = '#c6b6a0';
    for (const y of [44, 52, 58, 320, 326, 334]) ctx.fillRect(0, y, n, 3);
  } else if (pattern === 'contact') {
    const fade = ctx.createRadialGradient(n/2, n/2, 2, n/2, n/2, n/2);
    fade.addColorStop(0, '#0008');
    fade.addColorStop(.56, '#100a0355');
    fade.addColorStop(1, '#100a0300');
    ctx.clearRect(0, 0, n, n);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, n, n);
  } else if (pattern === 'reflection') {
    const sheen = ctx.createLinearGradient(0, n, n * .8, 0);
    for (const [p, c] of [[0,'#1e2c32'],[.52,'#385055'],[.53,'#527078'],[.7,'#476268'],[.71,'#3a5159'],[1,'#94aaad']]) sheen.addColorStop(p,c);
    ctx.fillStyle = sheen; ctx.fillRect(0, 0, n, n);
  }
  const img = ctx.getImageData(0, 0, n, n);
  const fabric = ['linen', 'throw', 'rug'].includes(pattern);
  for (let i = 0; i < n * n; i++) {
    const weave = fabric && (i % 2 || Math.floor(i / n) % 2) ? -.055 : 0;
    const light = 1 + weave + (random() - .61) * (fabric ? .146 : .058);
    for (let k = 0; k < 3; k++) img.data[4 * i + k] *= light;
  }
  ctx.putImageData(img, 0, 0);
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  result.anisotropy = 4;
  swatches.set(pattern, result);
  return result;
}

function finish(color, pattern = '', props = {}) {
  const key = color + pattern + JSON.stringify(props);
  if (!finishes.has(key)) {
    const mat = new THREE.MeshStandardMaterial({
      color, map: texture(pattern), roughness: .76, ...props,
    });
    if (pattern==='linen'||pattern==='throw'||pattern==='rug') {
      Object.assign(mat,relief('linen',pattern==='rug'?.5:.32,pattern==='rug'?5:2));
    }
    if ((pattern==='wood'||pattern==='veneer') && scan('timber')) {
      const vertical=pattern==='veneer';
      mat.map=scan('timber',1,vertical);
      mat.color.multiply(new THREE.Color(1.74,2.5,3.12));
      mat.roughness=.51;
      Object.assign(mat,relief('timber',.6,1,vertical));
    }
    if (pattern==='stone') {
      mat.roughness=.31;
      Object.assign(mat,relief('plaster',.06));
    }
    finishes.set(key, mat);
  }
  return finishes.get(key);
}

const linen = color => finish(color, 'linen', { roughness: .97 });
const oak = finish(0xd5a979, 'wood');
const walnut = finish(0x9a6c4b, 'wood');
const veneer = finish(0xae8058, 'veneer');
const wood = finish(0x704937, 'wood');
const brass = finish(0xc69c5c, '', { roughness: .34, metalness: .32 });
const nickel = finish(0xbfc7c9, '', { roughness: .27, metalness: .28 });
const metal = finish(0x878c8d, '', { roughness: .42, metalness: .23 });
const iron = finish(0x353331);
const china = finish(0xfaf7ed, '', { roughness: .23 });
const quartz = finish(0xf7f2e7, 'stone');
const glass = finish(0x373e45, 'reflection', { roughness: .17 });
const glowing = finish(0xffedbf, 'linen', { emissive: 0xffbc60, emissiveIntensity: .36 });
const cream = linen(0xfff7ea);
const olive = linen(0x687656);
const clay = linen(0xc06b48);
const accents = [olive, clay, linen(0x4e7572)];
const shadow = finish(0x221811, 'contact', { transparent: true, depthWrite: false, opacity: .79 });

function part(group, geometry, material, x, y, z, w = 1, h = 1, d = 1) {
  const m = new THREE.Mesh(geometry, material.isMaterial ? material : finish(material));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = m.receiveShadow = !m.material.transparent;
  if (!m.castShadow) m.userData.noShadow = true;
  group.add(m);
  return m;
}
const box = (g, m, ...args) => part(g, cube, m, ...args);
const oval = (g, m, ...args) => part(g, ball, m, ...args);
const drum = (g, m, x, y, z, r, h, rz = r) => part(g, disc, m, x, y, z, r, h, rz);
function line(g, m, from, to, r) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const center = a.clone().lerp(b, .5);
  const stick = part(g, rod, m, center.x, center.y, center.z, r, a.distanceTo(b), r);
  stick.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
  return stick;
}
function taper(g, m, x, y, z, r1, r2, h) {
  return part(g, new THREE.CylinderGeometry(r1, r2, h, 18), m, x, y, z);
}
function profile(g, m, x, y, z, points) {
  const curve = points.map(([r, h]) => new THREE.Vector2(r, h));
  return part(g, new THREE.LatheGeometry(curve, 24), m, x, y, z);
}
function ring(g, m, x, y, z, radius, gauge) {
  return part(g, new THREE.TorusGeometry(radius, gauge, 6, 28), m, x, y, z);
}
function contact(g, w, d, x = 0, y = .022, z = 0) {
  part(g,square,shadow,x,y,z,w*1.52,d*1.52).rotation.x = -pi/2;
}

// Move the outer vertices of a segmented box onto quarter-circle edges. The
// softer version adds loft, border pinches and deliberately uneven corners.
function soft(g, m, x, y, z, w, h, d, r = .04, puff = false) {
  const segments = puff ? 9 : 5;
  const shape = new THREE.BoxGeometry(w, h, d, segments, segments, segments);
  const p = shape.attributes.position;
  r = Math.min(w * .48, h * .48, d * .48, r);
  const radius = new THREE.Vector3(w/2, h/2, d/2);
  const max = radius.clone().addScalar(-r), min = max.clone().negate();
  const v = new THREE.Vector3(), closest = new THREE.Vector3(), normal = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Concentrate the grid at the edges before rounding.
    for (const axis of ['x','y','z']) {
      const s = v[axis] / radius[axis];
      if (Math.abs(s) > .99) v[axis] = Math.sign(s) * radius[axis];
      else if (Math.abs(s) > 1 - 3 / segments) v[axis] = Math.sign(s) * (radius[axis] - .3 * r);
      else v[axis] *= (radius[axis] - r) / (radius[axis] * (1 - 4 / segments));
    }
    closest.copy(v).clamp(min,max);
    normal.subVectors(v,closest).normalize();
    v.copy(closest).addScaledVector(normal, r);
    if (puff) {
      const u = v.x / radius.x, t = v.y / radius.y;
      const loft = 1 + .61 * (1 - u*u) * (1 - t*t);
      v.z *= loft;
      v.y += .008 * u * t + .004 * Math.sin(5 * u) * t - .024 * t * u*u;
      v.x += .004 * Math.sin(4 * t) * u - .013 * u * t*t;
    }
    const face = Math.floor(i / ((segments+1) ** 2));
    shape.attributes.uv.setXY(i, .5 + (face < 2 ? v.z / d : v.x / w),
      .5 + (face === 2 || face === 3 ? v.z / d : v.y / h));
    p.setXYZ(i,v.x,v.y,v.z);
    shape.attributes.normal.setXYZ(i,normal.x,normal.y,normal.z);
  }
  if (puff) shape.computeVertexNormals();
  return part(g, shape, m, x, y, z);
}

function lamp(g, x, y, z, scale = 1) {
  const assembly = new THREE.Group();
  assembly.position.set(x, y, z);
  assembly.scale.setScalar(scale);
  g.add(assembly);
  contact(assembly,.26,.26,0,.004,0);
  drum(assembly, brass, 0, .015, 0, .093, .03);
  profile(assembly, china, 0, .02, 0, [[.075,0],[.115,.07],[.12,.14],[.085,.20],[.034,.24],[.032,.29]]);
  drum(assembly, brass, 0, .34, 0, .018, .09);
  taper(assembly, glowing, 0, .43, 0, .14, .184, .215);
  drum(assembly, linen(0xe1c394), 0, .323, 0, .185, .007);
  drum(assembly, linen(0xe1c394), 0, .537, 0, .141, .005);
  drum(assembly, brass, 0, .54, 0, .014, .012);
}

function books(g, x, y, z) {
  contact(g,.26,.162,x,y+.003,z);
  for (let i = 0; i < 2; i++) {
    const angle = i ? .14 : -.05;
    box(g, i ? 0x6e4435 : 0x30483d, x, y + .018 + .034*i, z, .22, .034, .155).rotation.y = angle;
    box(g, 0xe3d9c4, x, y + .018 + .034*i, z + .001, .221, .023, .155).rotation.y = angle;
  }
}

function plant(g, x, y, z, size) {
  if (y) contact(g,.422*size,.422*size,x,y+.002,z);
  const assembly = new THREE.Group();
  assembly.position.set(x,y,z);
  assembly.scale.setScalar(size);
  g.add(assembly);
  taper(assembly, 0xe4d4bc, 0, .14, 0, .17, .131, .28);
  drum(assembly, 0x594232, 0, .281, 0, .16, .007);
  drum(assembly, 0xb7a584, 0, .262, 0, .171, .016);
  const count = size < .7 ? 10 : 20;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, u = Math.cos(a), v = Math.sin(a);
    const h = .38 + .55 * (i / count), r = .18 - .125 * (i / count);
    line(assembly, 0x557347, [0,.26,0],[u*r,h,v*r], .006);
    const leaf = oval(assembly, [0x416248,0x789157,0x4e763e,0x254d34][i % 4],
      u*(r+.063), h + .055, v*(r+.063), .068, .138, .018);
    leaf.rotation.order = 'YXZ';
    leaf.rotation.set(.55 + .85 * (1 - i / count), pi/2 - a, -.12 * Math.sin(i));
  }
}

function mounted(g) {
  const upper = new THREE.Group();
  upper.userData.wall = true;
  g.add(upper);
  return upper;
}

const pieces = {};
export function furnish(kind, width, depth, options = {}) {
  const assembly = new THREE.Group();
  assembly.name = kind;
  pieces[kind]?.(assembly, width, depth, options);
  return assembly;
}

// The bedding curves over both sides of the mattress, including the narrow
// runner. Shared folds keep the throw in contact with the underlying duvet.
function bedding(g, w, d, variant) {
  function drape(material, near, far, lift) {
    const surface = new THREE.PlaneGeometry(1, 1, 30, 18);
    const p = surface.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2;
      const v = .5 - p.getY(i);
      const t = near + v * (far - near);
      const drop = Math.max(0, (Math.abs(u) - .78) / .22);
      const bend = Math.max(0, (t - .88) / .12);
      const edge = .485 * w;
      const fold = .009 * Math.sin(18 * t + u * 5) + .005 * Math.cos(17 * u - t * 8) +
        .004 * Math.cos(31 * u + t * 5);
      const side = Math.abs(u) < .78 ? edge * u / .78 :
        Math.sign(u) * (edge + (.046 + lift) * Math.sin(drop * 1.8) + .012 * Math.sin(28 * t) * drop);
      const height = .582 + lift + fold - .235 * drop ** 1.55 - .166 * bend ** 1.5;
      const z = d * (Math.min(t, .88) + .13 * Math.sin(bend * 2.08) - .5);
      p.setXYZ(i, side, height, z);
    }
    surface.computeVertexNormals();
    part(g, surface, material, 0, 0, 0);
  }
  drape(finish(0xfff8ec, 'linen', { side: THREE.DoubleSide }), .29, 1, 0);
  drape(finish([0x859276,0xc37959,0x6b8d8c][variant], 'throw', { side: THREE.DoubleSide }), .665, .882, .016);
  soft(g,cream,0,.598,-d*.172,w * 1.005,.073,.158,.035);
}

pieces.bed = (g, w, d, { variant = 0 }) => {
  contact(g,w,d);
  box(g, wood, 0, .12, 0, w*.87, .18, d*.86);
  soft(g, walnut, 0, .242, 0, w, .166, d, .025);
  soft(g, linen(0xd3c0a5), 0, .69, -d*.5+.056, w, .95, .118, .058);
  for (let i = 0; i < 6; i++) {
    soft(g, linen(0xd9cbb6), (i - 2.5) * (w-.04)/6, .777, -d*.5+.104,
      (w-.04)/6-.005, .723, .059, .028);
  }
  soft(g, cream, 0, .428, -.012, w*.96, .235, d-.18, .075);
  contact(g,w*.82,.394,0,.55,-d*.314);
  bedding(g, w, d, variant);
  for (const side of signs) {
    const pillow = soft(g, cream, side*w*.236, .746, -d*.345, .446*w,.403,.167,.083,true);
    pillow.rotation.x = -.27;
    pillow.rotation.z = .043 * side;
    const cushion = soft(g, accents[variant], side*w*.184, .712, -d*.253, .341*w,.326,.126,.062,true);
    cushion.rotation.x = -.315;
    cushion.rotation.z = -.049 * side;
  }
  soft(g, linen(0xe1b98e), 0, .659, -d*.165, .372*w,.184,.102,.047,true).rotation.x = -.15;
};

pieces.nightstand = (g,w,d) => {
  contact(g,w,d);
  box(g, wood, 0,.137,0,w*.87,.23,d*.84);
  box(g, walnut, 0,.348,0,w,.398,d-.02);
  for (const y of [.254,.445]) {
    box(g, veneer,0,y,d*.5-.01,w-.02,.18,.023);
    drum(g, brass, 0,y,d*.5+.016,.019,.03).rotation.x = pi/2;
  }
  box(g, oak,0,.564,0,w+.01,.035,d+.01);
  lamp(g,0,.582,-d*.11,.89);
  if (d > .475 && w > .39) books(g,w*.16,.584,d*.31);
};

pieces.side = (g,w,d) => {
  contact(g,w,d);
  const r = Math.min(w,d) * .486;
  taper(g,veneer,0,.28,0,r*.39,r*.78,.532);
  drum(g,quartz,0,.551,0,r,.05);
  lamp(g,0,.578,0,.895);
};

pieces.sofa = pieces.armchair = (g,w,d) => {
  const chair = w < 1.25;
  const fabric = linen(chair ? 0xab7151 : 0xd6c6ad);
  const n = chair ? 1 : w > 2 ? 3 : 2;
  const arm = Math.min(.147,w*.145);
  contact(g,w,d);
  for (const a of signs) for (const b of signs) {
    taper(g,wood,a*w*.416,.092,b*d*.378,.039,.023,.184);
  }
  soft(g, walnut, 0,.18,0,w-.042,.067,d-.06,.022);
  soft(g, fabric, 0,.26,0,w,.131,d,.049);
  soft(g, fabric, 0,.525,-d*.412,w,.596,d*.18,.058);
  for (const side of signs) {
    soft(g, fabric, side*(w-arm)*.5,.458,.05,arm,.383,d-.104,.05);
  }
  const pitch = (w-2*arm)/n;
  for (let i=0; i<n; i++) {
    const x = pitch * (i - (n-1)/2);
    soft(g,fabric,x,.396,d*.096,pitch-.008,.172,d*.821,.071);
    soft(g,fabric,x,.68,-d*.269,pitch-.005,.459,.18,.079).rotation.x = -.147;
  }
  for (const s of signs) {
    if (chair && s > 0) continue;
    const material = chair ? cream : s < 0 ? olive : clay;
    contact(g,.46,.34,s*(w*.5-arm-.18),.485,-d*.084);
    const cushion = soft(g,material,s*(w*.5-arm-.182),.637,-d*.084,.358,.363,.113,.05,true);
    cushion.rotation.set(-.243,-s*.38,-s*.167);
  }
  if (!chair) soft(g,cream,w*.5-arm-.423,.582,-d*.016,.42,.218,.117,.054,true).rotation.y = -.177;
};

pieces.coffee = (g,w,d) => {
  contact(g,w,d);
  for (const s of signs) {
    soft(g,walnut,w*.305*s,.208,0,.116,.345,d*.71,.034);
  }
  soft(g,oak,0,.406,0,w,.077,d,.037);
  books(g,-w*.214,.445,d*.074);
  plant(g,w*.245,.445,-d*.084,.35);
  drum(g,brass,w*.047,.45,d*.151,.059,.009);
  drum(g,china,w*.047,.487,d*.151,.041,.07);
};

pieces.tv = (g,w,d) => {
  contact(g,w,d);
  const tv = Math.min(w*.75,1.485);
  for (const a of signs) for (const b of signs) {
    box(g,iron,a*w*.419,.072,b*d*.35,.026,.144,.03);
  }
  box(g,wood,0,.288,0,w,.322,d-.03);
  for (const side of signs) {
    const span = .347*w;
    box(g,veneer,side*w*.323,.288,d*.5-.01,span-.008,.302,.03);
    for (let i=1;i<13;i++) {
      box(g,walnut,side*w*.323+(i/13-.5)*span,.287,d*.5+.006,.013,.296,.01);
    }
    line(g, iron, [side*tv*.31,.464,.083], [side*tv*.252,.561,-.028], .013);
  }
  box(g,iron,0,.293,d*.5-.046,w*.258,.107,.102);
  box(g,oak,0,.453,0,w+.012,.025,d+.007);
  soft(g,iron,0,.529+tv*.286,-.04,tv,tv*.571,.043,.016);
  box(g,glass,0,.529+tv*.286,-.017,tv-.021,tv*.571-.022,.007);
  if ((w-tv) > .299) {
    plant(g,-w*.425,.466,0,.423);
    books(g,w*.399,.466,0);
  }
};

pieces.dining = (g,w,d) => {
  const r = Math.min(w,d)/2;
  contact(g,w+.57,d+.57);
  drum(g,wood,0,.042,0,r*.58,.048);
  taper(g,veneer,0,.376,0,r*.20,r*.386,.648);
  drum(g,oak,0,.724,0,r,.064);
  plant(g,0,.757,0,.38);
  for (let i=0; i<4; i++) {
    const seat = new THREE.Group();
    g.add(seat);
    seat.rotation.y = i*pi/2;
    const z = r+.143;
    for (const a of signs) for (const b of signs) {
      line(seat,walnut,[a*.206,.024,z+b*.208],[a*.158,.445,z+b*.146],.021);
    }
    for (const s of signs) {
      line(seat,walnut,[s*.16,.39,z+.142],[s*.191,.851,z+.213],.019);
    }
    soft(seat, walnut,0,.416,z,.442,.046,.42,.02);
    soft(seat, linen(0xd6bfa0),0,.467,z,.44,.078,.418,.034);
    soft(seat, veneer,0,.764,z+.201,.441,.194,.049,.021).rotation.x = .116;
    const setting = r*.638;
    drum(seat,linen(0xbea486),0,.76,setting,.146,.006);
    profile(seat,china,0,.764,setting,[[0,.001],[.07,.001],[.112,.019],[.119,.024],[.103,.023],[.077,.006],[0,.006]]);
    line(seat,nickel,[.132,.768,setting-.056],[.132,.768,setting+.088],.005);
    line(seat,nickel,[-.132,.768,setting-.056],[-.132,.768,setting+.088],.005);
    drum(seat,0x809d96,.142,.813,setting-.119,.032,.112);
  }
};

pieces.rug = (g,w,d) => box(g,finish(0xffffff,'rug'),0,.012,0,w,.014,d);
pieces.plant = (g,w,d) => {
  contact(g,w,d);
  plant(g,0,0,0,Math.min(w,d)*1.49);
};

pieces.art = (g,w,d,{variant=0}) => {
  const h = Math.min(.76,w*.79), back = -d*.5;
  box(g,wood,0,1.55,back+.021,w,h,.04);
  box(g,china,0,1.55,back+.043,w-.034,h-.034,.009);
  box(g,finish(0xffffff,'print'+variant),0,1.55,back+.049,w-.117,h-.117,.005);
};

function tap(g, x, y, z, high = true) {
  const h = high ? .3 : .166, d = high ? .201 : .122;
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,0,0), new THREE.Vector3(0,h*.753,0),
    new THREE.Vector3(0,h,d*.43), new THREE.Vector3(0,h*.89,d*.84),
    new THREE.Vector3(0,h*.636,d)
  ]);
  part(g,new THREE.TubeGeometry(path,14,.014,8,false),nickel,x,y,z);
  drum(g,nickel,x,y+.026,z,.025,.052);
  line(g,nickel,[x,y+.042,z],[x+.075,y+.087,z],.011);
}
function pull(g,x,y,z,width,mat=iron) {
  box(g,mat,x,y,z+.035,width,.015,.014);
  for (const s of signs) box(g,mat,x+s*(width/2-.013),y,z+.016,.015,.015,.034);
}

function cabinet(g, w, d, height, drawers = false, basin = false) {
  box(g,wood,0,.082,0,w-.021,.16,d-.084);
  const panelHeight = basin ? height-.082 : height;
  box(g,walnut,0,(panelHeight+.087)/2,-.013,w-.004,panelHeight-.089,d-.026);
  if (basin) {
    for (const side of signs) box(g,walnut,side*(w-.022)/2,height-.042,-.013,.018,.084,d-.026);
  }
  const n = drawers ? 3 : w > .65 ? 2 : 1;
  const dw = drawers ? w : w/n;
  const dh = (height-.11)/(drawers ? n : 1);
  for (let i = 0; i < n; i++) {
    const x = drawers ? 0 : dw*(i-(n-1)/2);
    const y = .103 + dh * (drawers ? i+.5 : .5);
    box(g,veneer,x,y,d/2-.012,dw-.008,dh-.008,.025);
    pull(g,x,y+dh*.294,d/2,Math.min(dw*.61,.21));
  }
}

function top(g, w, d, y, sink = false) {
  if (!sink) return box(g,quartz,0,y-.022,0,w,.044,d+.023);
  const depth = d*.648, width = Math.min(.661,w*.783);
  const edge = (w-width)*.5, rim = (d+.023-depth)*.5;
  for (const s of signs) {
    box(g,quartz,s*(width+edge)*.5,y-.022,0,edge,.044,d+.023);
    box(g,quartz,0,y-.022,s*(depth+rim)*.5,width,.044,rim);
    box(g,nickel,s*(width-.016)*.5,y-.046,0,.018,.095,depth);
    box(g,nickel,0,y-.046,s*(depth-.016)*.5,width,.095,.018);
    drum(g,iron,s*width*.25,y-.086,0,.03,.007);
  }
  box(g,metal,0,y-.1,0,width,.026,depth);
  box(g,nickel,0,y-.046,0,.022,.097,depth);
  tap(g,0,y,-d*.39);
}

function kitchenWall(g, w, d, y, hood = false) {
  const wall = mounted(g);
  const cabinetBottom = hood ? 1.708 : 1.408;
  const cabinetHeight = 2.233 - cabinetBottom;
  const z = -d/2;
  const tile = finish(0xe1e6de,'backsplash');
  box(wall,tile,0,(cabinetBottom+y)*.5,z+.007,w,cabinetBottom-y,.014);
  const depth = Math.min(d*.55,.335);
  // The wide end modules on the L-shaped runs turn back around the corner.
  if (w > .85) {
    const turn = d-depth;
    box(wall,tile,w/2-.007,(cabinetBottom+y)*.5,0,.014,cabinetBottom-y,d);
    box(wall,0xe1dbce,(w-depth)/2,cabinetBottom+cabinetHeight/2,depth/2,depth-.016,cabinetHeight,turn);
    box(wall,0xf9f4e9,w/2-depth,cabinetBottom+cabinetHeight/2,depth/2,.021,cabinetHeight-.01,turn-.017);
    box(wall,brass,w/2-depth-.02,cabinetBottom+.116,d/2-.055,.019,.14,.012);
  }
  box(wall,0xe1dbce,0,cabinetBottom+cabinetHeight/2,z+depth/2,w-.004,cabinetHeight,depth-.016);
  const panels = w > .55 ? 2 : 1;
  for(let i=0;i<panels;i++) {
    const x = (i-(panels-1)/2)*w/panels;
    box(wall,0xf9f4e9,x,cabinetBottom+cabinetHeight/2,z+depth,w/panels-.008,cabinetHeight-.01,.021);
    box(wall,brass,x+(i? -1:1)*(w/panels/2-.047),cabinetBottom+.116,z+depth+.023,.012,.14,.019);
  }
  if (hood) {
    box(wall,nickel,0,cabinetBottom-.074,z+.231,w-.019,.138,.472);
    box(wall,iron,0,cabinetBottom-.144,z+.238,w*.725,.017,.315);
    box(wall,metal,0,cabinetBottom-.123,z+.473,w-.019,.038,.021);
    for(let i=0;i<3;i++) drum(wall,iron,.19+i*.032,cabinetBottom-.061,z+.471,.008,.012).rotation.x=pi/2;
  } else {
    box(wall,glowing,0,cabinetBottom-.004,z+depth*.81,w*.86,.014,.036);
  }
}

function kitchen(g, w, d, { accessible, uppers=true, bare, variant }, type) {
  const h = accessible ? .865 : .91;
  if (uppers) kitchenWall(g,w,d,h,type==='range');
  if (type==='range') {
    box(g,metal,0,h*.489,0,w-.012,h*.978,d);
    box(g,iron,0,h*.46,d/2+.01,w-.02,h*.77,.04);
    box(g,glass,0,h*.43,d/2+.031,w-.126,h*.446,.007);
    box(g,nickel,0,h*.876,d/2+.025,w-.02,.143,.055);
    box(g,iron,0,h*.879,d/2+.055,.193,.084,.009);
    pull(g,0,h*.751,d/2+.046,w*.77,nickel);
    for (const a of signs) for (const b of signs) {
      const x = a*w*.227, z = b*d*.243;
      const radius = a===b ? .121 : .091;
      ring(g,metal,x,h+.004,z,radius,.004).rotation.x = -pi/2;
      ring(g,0xadb2ab,x,h+.004,z,radius-.013,.002).rotation.x = -pi/2;
      drum(g,iron,a*w*(b===1 ? .223 : .364),h*.88,d/2+.077,.031,.051).rotation.x=pi/2;
    }
    box(g,glass,0,h-.014,0,w-.018,.03,d+.007);
    return;
  }
  if (type==='dishwasher') {
    box(g,iron,0,h*.467,0,w-.016,h*.927,d-.02);
    box(g,nickel,0,h*.511,d/2,w-.018,h*.814,.035);
    box(g,iron,0,h-.087,d/2+.014,w-.018,.055,.022);
    pull(g,0,h-.162,d/2+.017,w*.764,nickel);
    for (let i=0;i<4;i++) box(g,metal,-.221+.039*i,h-.087,d/2+.026,.023,.009,.012);
  } else if (accessible && type==='sink') {
    for (const s of signs) box(g,veneer,s*(w-.025)*.5,h*.498,0,.022,h*.996,d);
    box(g,veneer,0,h-.086,d/2-.013,w,.104,.026);
    box(g,0xe4e0d8,0,h*.44,-d*.46,w,h*.869,.038);
    line(g,metal,[0,h-.097,0],[0,h-.183,0],.026);
    line(g,metal,[0,h-.183,0],[0,h-.183,-d*.45],.026);
  } else cabinet(g,w,d,h-.044,type==='counter',type==='sink');
  top(g,w,d,h,type==='sink');
  if (type==='counter' && w>.387 && w<.74 && !bare) {
    if (w < .61 && !variant) {
      soft(g,oak,0,h+.013,-d*.039,.337,.026,.235,.012).rotation.y=.138;
      for(let i=0;i<3;i++) oval(g,i ? 0xd79631 : 0x8eae54,(i-1)*.086,h+.07,-.058+.036*(i%2),.047,.046,.044);
      plant(g,-w*.27,h,-d*.323,.316);
    } else {
      plant(g,-w*.224,h,-d*.194,.41);
      for(let i=0;i<2;i++) {
        const x=.036+i*.138, height=.18-.037*i;
        drum(g,china,x,h+height/2,-.139,.061,height);
        drum(g,oak,x,h+height+.005,-.139,.063,.014);
      }
    }
  }
}
for (const name of ['counter','sink','range','dishwasher']) {
  pieces[name] = (g,w,d,opts) => kitchen(g,w,d,opts,name);
}

pieces.fridge = (g,w,d,{uppers=true}) => {
  const z = d/2;
  if (uppers) {
    const upper = mounted(g);
    box(upper,0xe1dbce,0,2.063,-.049,w-.006,.341,d-.104);
    for (const s of signs) {
      box(upper,0xf9f4e9,s*w*.25,2.063,z-.093,w*.5-.008,.336,.023);
      box(upper,brass,s*.056,1.997,z-.065,.012,.14,.019);
    }
  }
  box(g,metal,0,.93,-.047,w-.014,1.847,d-.094);
  box(g,iron,0,.924,z-.092,w-.017,1.828,.02);
  soft(g,nickel,0,.362,z-.04,w-.026,.634,.094,.023);
  pull(g,0,.593,z+.007,w*.76,nickel);
  for (const s of signs) {
    soft(g,nickel,s*(w-.018)*.25,1.267,z-.04,w*.5-.022,1.147,.091,.021);
    line(g,nickel,[s*.048,.85,z+.05],[s*.048,1.51,z+.05],.017);
    for (const y of [.89,1.47]) box(g,metal,s*.048,y,z+.028,.021,.033,.057);
  }
  box(g,iron,-w*.271,1.235,z+.009,.181,.302,.009);
  box(g,glass,-w*.271,1.203,z+.016,.164,.211,.012);
  box(g,metal,-w*.271,1.09,z+.025,.171,.016,.034);
};

function machine(g, x, y, w, d, dryer) {
  const z=d/2;
  soft(g,china,x,y+.436,-.013,w-.012,.871,d-.031,.021);
  box(g,0xe8e6df,x,y+.757,z-.032,w-.026,.162,.041);
  drum(g,metal,x,y+.757,z+.011,.053,.046).rotation.x=pi/2;
  box(g,iron,x+w*.273,y+.762,z-.008,w*.239,.062,.011);
  box(g,metal,x-w*.261,y+.767,z-.009,w*.231,.012,.013);
  drum(g,metal,x,y+.409,z-.021,.239,.057).rotation.x=pi/2;
  drum(g,glass,x,y+.409,z+.009,.184,.037).rotation.x=pi/2;
  ring(g,dryer?iron:nickel,x,y+.409,z+.022,.204,.026);
}
pieces.laundry = (g,w,d) => {
  if (w<1.25) {
    machine(g,0,0,w,d,false);
    machine(g,0,.875,w,d,true);
  } else {
    machine(g,-w*.25,0,w*.5,d,false);
    machine(g,w*.25,0,w*.5,d,true);
    for(let i=0;i<3;i++) soft(g,i===1?olive:cream,-.286,.907+i*.07,0,.374,.069,.241,.036);
  }
};

// A continuous rounded section forms the outside, rim and inside of each
// porcelain fixture so the bowl is recessed even in an overhead view.
function porcelain(g, material, x, y, z, sections) {
  const positions = [], uv = [], indices = [];
  const count = 28;
  for (const [row,[width, depth, h, radius]] of sections.entries()) {
    for (let j = 0; j < count; j++) {
      const corner = Math.floor(j / 7);
      const a = pi/2 * (corner + (j % 7)/6);
      const px = (corner===0 || corner===3 ? 1 : -1) * (width*.5-radius) + radius*Math.cos(a);
      const pz = (corner<2 ? 1 : -1) * (depth*.5-radius) + radius*Math.sin(a);
      positions.push(px,h,pz);
      uv.push(px+.5,pz+.5);
      const i = row*count+j, k = row*count + (j+1)%count;
      if (row) indices.push(i-count,i,k-count,k-count,i,k);
      if (row===sections.length-1 && j>0 && j<count-1) indices.push(row*count,k,i);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  part(g,geometry,material,x,y,z);
}

pieces.vanity = (g,w,d,{ accessible }) => {
  const h = accessible ? .835 : .865;
  const back = -d*.5;
  const width = Math.min(w*.823,.511);
  if (!accessible) {
    cabinet(g,w,d,h-.086);
    box(g,veneer,0,h-.059,d/2-.012,w-.014,.075,.023);
    box(g,quartz,0,h-.032,0,w,.035,d+.019);
  } else {
    box(g,china,0,h-.137,back+.032,w,.187,.056);
    line(g,nickel,[0,h-.102,0],[0,h-.244,0],.023);
    line(g,nickel,[0,h-.244,0],[0,h-.244,back+.043],.023);
  }
  const rise = accessible ? .02 : .073;
  porcelain(g,china,0,h,0,[
    [width*.68,d*.56,-.118,.07],[width*.95,d*.707,-.04,.09],
    [width,d*.756,rise-.012,.096],[width-.014,d*.75,rise,.092],
    [width-.058,d*.654,rise,.083],[width-.061,d*.652,rise-.016,.083],
    [width*.655,d*.459,-.011,.083],
  ]);
  drum(g,nickel,0,h-.006,0,.022,.009);
  tap(g,0,h+rise,back+.044,false);
  drum(g,nickel,0,h+rise-.04,back+.044,.027,.088);
  const upper = mounted(g), mirror = Math.min(w*.933,.799);
  box(upper,walnut,0,1.494,back+.029,mirror,1.012,.041);
  box(upper,finish(0xf4ffff,'reflection',{roughness:.21}),0,1.494,back+.054,mirror-.039,.969,.016);
  box(upper,brass,0,2.098,back+.054,mirror*.714,.123,.084);
  box(upper,glowing,0,2.098,back+.098,mirror*.693,.103,.055);
  if (w>.776 && !accessible) {
    plant(g,-w*.369,h-.013,-.039,.289);
    drum(g,0x789078,w*.36,h+.052,.023,.039,.141);
    drum(g,nickel,w*.36,h+.132,.023,.014,.041);
  }
};
pieces.toilet = (g,w,d,{ accessible }) => {
  const back = -d/2, h = accessible ? .456 : .401;
  contact(g,w*1.14,d);
  soft(g, china,0,.566,back+.093,w,.473,.174,.044);
  soft(g, china,0,.812,back+.093,w+.012,.033,.189,.015);
  drum(g,nickel,0,.833,back+.094,.028,.008);
  profile(g,china,0,.006,.047, [
    [.136,0],[.139,.033],[.096,h*.363],[.121,h*.533],
    [.16,h*.721],[.179,h*.816],[.178,h*.931],[.154,h],[.08,h]
  ]).scale.z = 1.35;
  const bowl = ring(g,china,0,h,.067,.151,.025);
  bowl.rotation.x=-pi/2;
  bowl.scale.y=1.354;
  oval(g,china,0,h+.031,.067,.174,.021,.238);
  if (accessible) {
    const high = mounted(g);
    line(high,nickel,[-.356,.947,back+.073],[.47,.947,back+.073],.019);
    for (const x of [-.355,.47]) line(high,nickel,[x,.947,back+.02],[x,.947,back+.078],.02);
  }
};

function showerFittings(g,w,d,accessible) {
  const high = mounted(g);
  const x=-w*.5+.05, back=-d*.5+.029;
  box(high,finish(0xe4ece9,'subway'),0,1.183,back-.012,w,2.298,.026);
  box(high,finish(0xe4ece9,'subway'),x-.029,1.183,0,.025,2.298,d);
  const shelf = accessible ? 1.135 : 1.317;
  box(high,quartz,.113,shelf,back+.062,.316,.019,.124);
  for (const s of signs) {
    const u = .113 + s*.056;
    const h = .155+s*.018;
    drum(high,s===1 ? 0x5b786b : 0xb27642,u,shelf+.01+h/2,back+.066,.037,h);
    drum(high,china,u,shelf+.014+h*.485,back+.066,.038,.07);
    drum(high,iron,u,shelf+.019+h,back+.066,.022,.024);
    box(high,iron,u+.014,shelf+.041+h,back+.066,.048,.011,.014);
  }
  drum(high,nickel,x+.009,1.015,0,.072,.042).rotation.z=pi/2;
  line(high,nickel,[x,1.012,0],[x+.093,1.076,0],.012);
  if (accessible) {
    line(high,nickel,[x+.042,1.088,-.22],[x+.042,1.888,-.22],.016);
    line(high,nickel,[x+.068,1.283,-.22],[x+.108,1.49,-.22],.016);
    const hose = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x+.04,1.022,0), new THREE.Vector3(x+.081,.515,-.035),
      new THREE.Vector3(x+.108,.42,-.168), new THREE.Vector3(x+.071,1.283,-.22)
    ]);
    part(high,new THREE.TubeGeometry(hose,18,.009,7),nickel,0,0,0);
    drum(high,nickel,x+.114,1.501,-.22,.061,.047).rotation.z=-1.06;
    line(high,nickel,[x,.935,back+.059],[w*.425,.935,back+.059],.02);
    line(high,nickel,[x+.026,.935,back+.059],[x+.026,.935,d*.354],.02);
    line(high,nickel,[w*.425,.935,back],[w*.425,.935,back+.07],.02);
    line(high,nickel,[x-.022,.935,d*.354],[x+.026,.935,d*.354],.02);
    soft(g,oak,w*.349,.473,-.059,.375,.043,.418,.021);
    for (const side of signs) line(g,nickel,[w*.349+side*.14,.25,back],[w*.349+side*.14,.451,.048],.017);
  } else {
    line(high,nickel,[x-.038,2.105,0],[x+.202,2.105,0],.016);
    drum(high,nickel,x+.199,2.058,0,.107,.047).rotation.z=.39;
    line(high,nickel,[x+.202,2.105,0],[x+.199,2.049,0],.014);
    line(high,nickel,[-w*.5,2.03,d*.421],[w*.5,2.03,d*.421],.012);
    // A gathered linen curtain leaves most of the opening clear.
    const curtain = new THREE.PlaneGeometry(.39,1.516,28,7);
    const p = curtain.attributes.position;
    for(let i=0;i<p.count;i++) {
      const a = p.getX(i), b = p.getY(i);
      p.setXYZ(i,a*(1-b*.085),b,.032*Math.cos(111*a)+.012*Math.sin(5*b));
    }
    curtain.computeVertexNormals();
    part(high,curtain,finish(0xf1eee3,'linen',{side:THREE.DoubleSide}),w*.5-.213,1.239,d*.42);
    for (let i=0;i<7;i++) ring(high,nickel,w*.5-.054-i*.054,2.011,d*.421,.034,.004).rotation.y=pi/2;
  }
}

pieces.tub = (g,w,d) => {
  porcelain(g,china,0,0,0,[
    [w-.024,d-.024,.005,.028],[w,d,.364,.04],[w,d,.433,.052],
    [w-.021,d-.021,.447,.052],[w-.115,d-.108,.447,.14],
    [w-.149,d-.15,.426,.15],[w-.308,d-.217,.146,.17],
    [w-.386,d-.317,.122,.159]
  ]);
  drum(g,nickel,-w*.307,.126,0,.036,.011);
  box(g,nickel,-w*.435,.587,0,.176,.042,.061);
  showerFittings(g,w,d,false);
};
pieces.shower = (g,w,d) => {
  box(g,finish(0xd2dedd,'subway'),0,.011,0,w,.013,d);
  drum(g,metal,-w*.323,.019,0,.047,.007);
  showerFittings(g,w,d,true);
};

pieces.fan = (g,w,d) => {
  const span = Math.min(w,d);
  drum(g,iron,0,2.723,0,.076,.034);
  drum(g,iron,0,2.628,0,.016,.176);
  drum(g,iron,0,2.522,0,.108,.109);
  for (let i=0;i<4;i++) {
    const a = (i+.5)*pi/2;
    const blade = box(g,walnut, Math.sin(a)*span*.272,2.53,Math.cos(a)*span*.272,.139,.02,span*.454);
    blade.rotation.set(0,a,.087,'YXZ');
  }
  oval(g,glowing,0,2.472,0,.09,.05,.09);
};

// Closet fittings share the same cut plane as the room. The storage at the
// bottom remains visible when viewing a level from above.
function basket(g, x, y, z, w, d) {
  soft(g, linen(0xbe966a), x,y+.104,z,w,.209,d,.022);
  box(g, wood, x,y+.151,z+d/2,.087,.025,.007);
  box(g, linen(0xc4ab8b), x,y+.212,z,w+.012,.025,d+.006);
}
function towels(g, x, y, z, width, depth) {
  for(let i=0;i<3;i++) soft(g,i===1 ? olive : cream,x,y+.034+i*.066,z,width,.064,depth,.03);
}

pieces.wardrobe = (g,w,d) => {
  const upper = mounted(g);
  const shelf = Math.min(.485,d*.91), z = Math.max(-.072,-d*.1);
  box(g,oak,0,.325,0,w,.038,shelf);
  box(upper,oak,0,1.926,0,w,.038,shelf);
  line(upper,nickel,[-w/2,1.76,0],[w/2,1.76,0],.018);
  const cubbies = Math.max(1,Math.floor(w/.406));
  for(let i=0;i<cubbies;i++) {
    const x = (i-(cubbies-1)*.5)*w/cubbies;
    const size = Math.min(.39,w/cubbies-.047);
    if (i%2===0) {
      basket(g,x,.012,0,size,shelf*.812);
      towels(g,x,.348,z,size*.858,shelf*.758);
    } else {
      basket(upper,x,1.949,0,size,shelf*.812);
      basket(g,x,.348,0,size,shelf*.812);
    }
  }
  const palette=[cream,linen(0x384b5e),olive,linen(0xada294),linen(0xeee1cb),clay];
  const count=Math.min(13,Math.floor(w/.094));
  const span = Math.min(.52,d*.867);
  for(let i=0; i<count; i++) {
    const x = (i-(count-1)*.5)*w/(count+1);
    const hanger = new THREE.Group();
    upper.add(hanger);
    hanger.position.set(x,1.616,0);
    hanger.rotation.y = pi*.5 + .079*Math.cos(i*7.18);
    const hook=ring(hanger,nickel,0,.141,0,.029,.004);
    hook.rotation.y=pi/2;
    line(hanger,nickel,[0,0,0],[0,.124,0],.005);
    for (const s of signs) line(hanger,walnut,[0,.041,0],[s*span*.374,-.048,0],.009);
    const h=.485+.059*Math.cos(i*4.22), width=span*.5;
    const cut = new THREE.Shape();
    cut.moveTo(-.043,-.008);
    cut.quadraticCurveTo(0,-.075,.043,-.008);
    cut.lineTo(width*.764,-.061); cut.lineTo(width,-.251);
    cut.lineTo(width*.683,-.27); cut.lineTo(width*.636,-.226);
    cut.lineTo(width*.715,-h); cut.lineTo(-width*.715,-h);
    cut.lineTo(-width*.636,-.226); cut.lineTo(-width*.683,-.27);
    cut.lineTo(-width,-.251); cut.lineTo(-width*.764,-.061);
    cut.closePath();
    const shirt = new THREE.ExtrudeGeometry(cut, {depth:.042,bevelThickness:.009,bevelSize:.007,bevelSegments:1,curveSegments:4});
    part(hanger,shirt,palette[i%palette.length],0,0,-.021);
  }
};
pieces.pantry = (g,w,d) => {
  const upper = mounted(g);
  const shelf = Math.min(.395,d*.926);
  const z = (shelf-d)*.5 + .006;
  for (let i=0;i<6;i++) {
    const y=.16 + .342*i;
    const target = i>2 ? upper : g;
    box(target,oak,0,y,z,w,.031,shelf);
    if (i===0 || i===5) {
      for(const s of signs) basket(target,s*w*.231,y+.017,z,w*.389,shelf*.852);
    } else if (i%2===1) {
      const n=Math.min(7,Math.floor(w/.112));
      for(let j=0;j<n;j++) {
        const x=(j-(n-1)*.5)*w/(n+1);
        const h=.139+.031*((j+i)%4);
        drum(target,[china,0x7a8061,0xc89957,0x83422e][(j+i)%4],x,y+.016+h/2,z,.043,h);
        drum(target,brass,x,y+h+.024,z,.044,.017);
      }
    } else {
      const count = Math.min(6,Math.floor(w/.144));
      for(let k=0;k<count;k++) {
        const x = (k-(count-1)*.5)*w/(count+1);
        const h=.266-.017*((k+i)%4);
        box(target,[0x748369,0xa45840,0xe4d6bb,0x496c71][(k+i)%4],x,y+.017+h*.5,z,.106,h,shelf*.56);
        box(target,0xddd4bd,x,y+h*.687,z+shelf*.283,.074,.067,.004);
      }
    }
  }
};
