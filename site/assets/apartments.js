import { filtering } from './quality.js';
import { scan, relief } from './materials.js?v=2';
// Architectural study of the Gracious Gardens units. The 1/4" enlarged
// plans use 18 drawing points per foot. Keep the original drawing coordinates
// so that each opening and offset can be checked against the sheets.
// December's permit plans govern where the January furniture study differs.
import * as THREE from './three.js';
import { furnish } from './furniture.js?v=2';

const M = .3048 / 18;
const CUT = 1.05, HEIGHT = 2.74;
const extents = {
  A: [151, 247, 725, 632, 9.72, 6.53],
  B: [119, 222, 770, 686, 11.03, 7.85],
  C: [121.5, 89, 709, 924, 9.95, 14.14]
};
const cube = new THREE.BoxGeometry();
const downlight = new THREE.CylinderGeometry(.085, .085, .012, 16);
const light = new THREE.MeshBasicMaterial({color:0xfff9d9});
const surfaces = new Map();
function material(color) {
  if (color.isMaterial) return color;
  if (!surfaces.has(color)) {
    const mat=new THREE.MeshStandardMaterial({color});
    if (color===0xece6da) {
      const finish=scan('plaster',.48);
      if (finish) {
        mat.map=finish;
        mat.color.multiplyScalar(1.57);
      }
      Object.assign(mat,relief('plaster',.18,finish ? .48 : 3));
    }
    surfaces.set(color,mat);
  }
  return surfaces.get(color);
}

// Seamless local maps keep the oak courses in register across the stepped
// footprint. The tile and loop-pile finishes use a finer, matte grain.
function finish(type) {
  if (surfaces.has(type)) return surfaces.get(type);
  const key = type==='tile'?'stone':'oak';
  const albedo = scan(key);
  if (type!=='carpet' && albedo) {
    const floor = new THREE.MeshStandardMaterial({
      map:albedo, roughnessMap:type==='oak'?scan('oak-rough'):null,
      roughness:type==='oak'?.81:.4,...relief(key,type==='oak'?.74:.62)
    });
    floor.color.setRGB(...(type==='oak'?[1.42,1.28,1.06]:[1.09,1.18,1.34]));
    surfaces.set(type,floor);
    return floor;
  }
  let seed = 13;
  const random = () => (seed = 48271 * seed % 2147483647) / 2147483647;
  const canvas = document.createElement('canvas');
  const size = canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d');
  if (type === 'oak') {
    c.fillStyle = '#907253';
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < 16; i++) {
      const shift = (i * 97) % 256;
      for (let j = 0; j < 2; j++) {
        const tint = Math.floor(18 * random());
        c.fillStyle = `rgb(${197 + tint} ${158 + tint} ${115 + tint})`;
        const left = i * 32, top = shift + j * 256;
        for (const y of [top, top - size]) c.fillRect(left, y, 31.35, 255);
        for (let k = 0; k < 90; k++) {
          const x = left + random() * 31, y = top + random() * 256;
          const length = Math.min(75, top + 256 - y) * random();
          c.fillStyle = k % 2 ? '#5a351a14' : '#fff9e922';
          c.fillRect(x, y, .8, length);
          c.fillRect(x, y - size, .8, length);
        }
      }
    }
  } else {
    const tile = type === 'tile';
    c.fillStyle = tile ? '#bdb8ae' : '#d3c8b9';
    c.fillRect(0, 0, size, size);
    if (tile) {
      c.fillStyle = '#e0ddd2';
      for (let i = 0; i < size; i += 64)
        for (let j = 0; j < size; j += 64) c.fillRect(i, j, 63, 63);
    }
    const pixels = c.getImageData(0, 0, size, size);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const grain = (random() - .5) * (tile ? 8 : 33);
      for (let j = 0; j < 3; j++) pixels.data[i+j] += grain;
    }
    c.putImageData(pixels, 0, 0);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = filtering;
  const surface = new THREE.MeshStandardMaterial({ map, roughness:.91, ...relief('linen',.52,3) });
  surfaces.set(type, surface);
  return surface;
}

export function buildApartment(code) {
  const [kind, variant] = code.split('-');
  const accessible = variant === 'accessible';
  const [left, top, right, bottom, width, depth] = extents[kind];
  const X = x => M * (x - (left + right) / 2);
  const Z = z => M * (z - (top + bottom) / 2);
  const group = new THREE.Group();
  group.name = 'Unit ' + code;
  const rooms = [], colliders = [], footprint = [], fixtures = [], windows = [], taskLights = [];
  function layer(name) {
    const node = new THREE.Group();
    node.userData[name] = true;
    group.add(node);
    return node;
  }
  const upper = layer('wall');
  const ceiling = layer('ceiling');
  const trim = 0xf8f4e9, paint = 0xece6da, bronze = 0x604d36, jamb = 0xcac0ad;
  function box(x, z, w, d, base, high, color, parent = group) {
    const mesh = new THREE.Mesh(cube, material(color));
    mesh.position.set(X(x), (base + high) / 2, Z(z));
    mesh.scale.set(w * M, high - base, d * M);
    mesh.receiveShadow = mesh.castShadow = !mesh.material.transparent;
    parent.add(mesh);
    return mesh;
  }
  function room(name, x, z, lookX, lookZ) {
    const pitch = /bath/i.test(name) ? -.43 : name === 'Kitchen' ? -.27 : -.16;
    rooms.push({ name, x: X(x), z: Z(z), lookX: X(lookX), lookZ: Z(lookZ), pitch });
  }
  function lighting(...positions) {
    for (const [x,z] of positions) {
      fixtures.push({x:X(x),z:Z(z)});
      const fixture = new THREE.Mesh(downlight, material(0xd0c6b4));
      fixture.position.set(X(x), 2.736, Z(z));
      const lens = new THREE.Mesh(downlight,light);
      lens.position.copy(fixture.position);
      lens.position.y -= .004;
      lens.scale.set(.83,1,.83);
      ceiling.add(fixture,lens);
    }
  }
  function collider(x,z,w,d,furniture = false) {
    colliders.push({ x: X(x), z: Z(z), w: M*w, d: M*d, furniture });
  }
  function floor(a,b,c,d,type = 'oak') {
    if (type === 'oak') footprint.push({x0:X(a),x1:X(c),z0:Z(b),z1:Z(d)});
    if (type === 'oak') box((a+c)/2, (b+d)/2, c-a, d-b, -.16, -.002, 0x877660);
    const geometry = new THREE.PlaneGeometry((c-a)*M, (d-b)*M);
    const uv = geometry.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setXY(i,
      M*(uv.getX(i) ? c : a)/2.44, -M*(uv.getY(i) ? b : d)/2.44);
    const mesh = new THREE.Mesh(geometry, finish(type));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(X((a+c)/2), type === 'oak' ? 0 : .004, Z((b+d)/2));
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // A wall may contain several true openings. Separate groups cap both
  // halves so that section views never show inside an empty wall.
  function wall(vertical, line, start, end, thick, openings) {
    function part(a,b,w,low,high,color,offset=0,layer=0) {
      if (b<=a || high<=low) return;
      const geo = vertical ? [line+offset,(a+b)/2,w,b-a] : [(a+b)/2,line+offset,b-a,w];
      // Raised mouldings, frames and door panels overlap their backing.
      // Step the section by a millimetre per layer so two different finishes
      // never fight for the same cap. Both halves still meet in the walk.
      const cut=CUT+layer*.001;
      if (low < cut) box(...geo,low,Math.min(cut,high),color);
      if (high > cut) box(...geo,Math.max(cut,low),high,color,upper);
    }
    function full(a,b) {
      if (b<=a) return;
      part(a,b,thick,0,HEIGHT,paint);
      part(a,b,thick+1.5,.002,.104,trim);
      part(a,b,thick+1.95,.089,.109,trim);
      if (vertical) collider(line,(a+b)/2,thick,b-a);
      else collider((a+b)/2,line,b-a,thick);
    }
    part(start,end,thick+1.2,2.68,HEIGHT,trim);
    let cursor = start;
    for (const [a,b,type='door'] of openings) {
      full(cursor,a);
      cursor = b;
      const window = type === 'glass';
      const blocked = type === 'entry' || type === 'fold' || type === 'linen';
      const lintel = window ? 2.24 : 2.09;
      part(a,b,thick,lintel,HEIGHT,paint);
      part(a-3,b+3,thick+1.6,lintel-.04,lintel+.064,trim);
      for (const edge of [a,b]) part(edge-1.7,edge+1.7,thick+2,window ? .69 : 0,lintel,trim,0,1);
      if (window) {
        windows.push({x:X(vertical?line:(a+b)/2),z:Z(vertical?(a+b)/2:line)});
        part(a,b,thick,0,.69,paint);
        part(a,b,thick+1.5,0,.104,trim);
        part(a-3,b+3,thick+5,.66,.72,trim);
        // Daylight glazing with operable sashes and a raised linen shade.
        if (!surfaces.has('daylight')) surfaces.set('daylight', new THREE.MeshStandardMaterial({
          color: 0xc2dce2, roughness: .1, opacity: .085, transparent: true, depthWrite: false
        }));
        part(a+1.7,b-1.7,1,.72,lintel-.04,surfaces.get('daylight'));
        part(a+1.7,b-1.7,4,1.43,1.475,trim);
        const mid=(a+b)/2;
        if (b-a>67) part(mid-1.8,mid+1.8,5,.72,lintel-.04,trim);
        part(a+1.7,b-1.7,6.8,2.13,2.20,0xe5dccb);
        for (let i=0;i<5;i++) part(a+1.8,b-1.8,7.3,2.13+i*.016,2.14+i*.016,trim);
        part(a+1.4,b-1.4,7,2.115,2.133,0xbcb3a1);
        part(a+2.6,a+3,6,.99,2.12,trim);
        if (vertical) collider(line,(a+b)/2,thick,b-a);
        else collider((a+b)/2,line,b-a,thick);
      } else if (type === 'open') {
        // Bifold panels gathered on each jamb expose the laundry and shelves.
        const reach = Math.min(21,(b-a)*.235);
        for (const sign of [-1,1]) {
          const edge = sign>0 ? a+2 : b-2;
          for (const i of [0,1]) {
            const u=edge+sign*(.3+i*2.65);
            part(u-1.05,u+1.05,reach,.018,lintel-.05,trim,reach/2,2);
            part(u-1.16,u+1.16,reach-3,.129,.871,jamb,reach/2);
            part(u-1.16,u+1.16,reach-3,1.036,1.93,jamb,reach/2,3);
          }
          part(edge-2,edge+2,2,.94,.99,bronze,reach+1);
        }
        if (vertical) collider(line,(a+b)/2,thick,b-a);
        else collider((a+b)/2,line,b-a,thick);
      } else if (blocked) {
        const count = type === 'fold' ? Math.max(2, Math.round((b-a)/36)*2) : 1;
        const span = (b-a-3.4)/count;
        const entry = type === 'entry';
        const face = entry ? 0x87674d : 0xe8e1d5;
        part(a+1.7,b-1.7,2.1,0,lintel-.04,entry ? 0x594630 : jamb);
        for (let i=0;i<count;i++) {
          const u = a+1.7+i*span, v = u+span;
          part(u+.38,v-.38,2.6,.013,lintel-.05,face,0,1);
          for (const [low,high] of [[.14,.87],[1.04,1.92]]) {
            part(u+2.5,v-2.5,2.95,low,high,entry ? 0x684d37 : jamb,0,2);
            part(u+3.2,v-3.2,3,low+.015,high-.015,face,0,3);
          }
          if (count===1 || i%2) part(u+1.3,u+4.5,10,.946,.984,bronze);
        }
        if (vertical) collider(line,(a+b)/2,thick,b-a);
        else collider((a+b)/2,line,b-a,thick);
      } else {
        part(a+1.7,b-1.7,thick,.004,.012,jamb);
      }
    }
    full(cursor,end);
  }
  function h(line,start,end,thick=6.8,...openings) { wall(false,line,start,end,thick,openings); }
  function v(line,start,end,thick=6.8,...openings) { wall(true,line,start,end,thick,openings); }

  // Swing leaves are parked in their open positions in the walk-through,
  // with the approach kept clear. Pocket openings remain unobstructed.
  function leaf(x,z,dx,dz) {
    const span = Math.abs(dx+dz);
    const a = Math.sign(dx), b = Math.sign(dz);
    function panel(u,len,thick,y,h,color) {
      box(x+a*u,z+b*u,a ? len : thick,b ? len : thick,y,y+h,color,upper);
    }
    panel(span/2,span,2.3,.017,2.01,trim);
    for (const [base, height] of [[.14,.65],[1.10,.8]]) {
      panel(span/2,span-9,2.65,base,height,0xd1cbbb);
      panel(span/2,span-10.4,2.9,base+.013,height-.026,paint);
    }
    for (const y of [.22,.96,1.75]) panel(.38,1.2,2.9,y,.092,bronze);
    panel(span-4,3,3.6,.923,.064,bronze);
    panel(span-4,1.2,9,.94,.025,bronze);
    for (const offset of [-4,4])
      box(x+a*(span-6.6)+b*offset,z+b*(span-6.6)+a*offset,a?7:1,b?7:1,.94,.963,bronze,upper);
    collider(x+dx/2,z+dz/2,a ? span : 3,b ? span : 3);
  }

  // The furniture uses its actual plan size and faces its open side.
  // Positive quarter turns take south (+Z) to east (+X).
  function put(name,x,z,w,d,turns=0,options={}) {
    const node = furnish(name,w*M,d*M,{accessible,...options});
    node.position.x += X(x);
    node.position.z += Z(z);
    node.rotation.y += turns * Math.PI / 2;
    const mount = name === 'fan' ? ceiling : name === 'art' ? upper : group;
    mount.add(node);
    // Lamps and the underside of the upper cabinets emit local warm light.
    const counter = ['counter','sink','dishwasher'].includes(name) && options.uppers !== false;
    if (counter || name === 'nightstand' || name === 'side') {
      const shift = -d * M * (counter ? .14 : name === 'nightstand' ? .11 : 0);
      taskLights.push({x:X(x)+shift*Math.sin(node.rotation.y),z:Z(z)+shift*Math.cos(node.rotation.y),counter});
    }
    if (name === 'dining') {
      for (const dx of [-1,1]) for (const dz of [-1,1])
        collider(x+dx*26,z+dz*26,25,25,true);
    }
    if (mount === group && name !== 'rug') {
      collider(x,z,turns%2 ? d : w,turns%2 ? w : d,true);
    }
  }
  function sleep(x,z,turns=0,variant=0,stands=[-1,1]) {
    const angle = turns * Math.PI/2;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    function add(name,u,w,d,offset) {
      put(name,x+cos*u+sin*offset,z-sin*u+cos*offset,w,d,turns,{variant});
    }
    add('rug',stands.length === 1 ? stands[0]*12 : 0,stands.length === 1 ? 113 : 132,133,91);
    add('bed',0,90,122,63);
    for (const side of stands) add('nightstand',side*66,30,30,20);
    add('fan',0,72,72,101);
  }
  function lounge(x,z,wide=false) {
    put('rug',x,z,wide ? 180 : 144,123);
    put('coffee',x,z,69,35);
    put('sofa',x,z+66,110,43,2);
    for (const sign of [-1,1]) put('side',x+sign*72,z+66,31,31);
    put('fan',x,z,72,72);
  }
  function kitchenRun(x,z,turns,pieces) {
    let span = 0;
    const angle = turns * Math.PI / 2;
    for (const [name,w,d=36,options={}] of pieces) {
      const u=span+w/2;
      put(name,x+Math.cos(angle)*u+Math.sin(angle)*d/2,
        z-Math.sin(angle)*u+Math.cos(angle)*d/2,w,d,turns,options);
      span += w;
    }
  }
  function accessBath(x,z) {
    // Roll-in shower with the service chase behind the short return.
    put('toilet',x+26,z+22,22,42);
    put('vanity',x+97,z+15,32,29);
    put('shower',x+145,z+45,89,48,3);
    h(z+93,x+121,x+169);
    v(x+124,z+93,z+122);
  }

  // A1-001 and A-101A / A-102A. The accessible unit has its own bath entrance
  // from the living room, a turned bed and side-by-side laundry.
  if (kind === 'A') {
    floor(151,247,725,509);
    floor(355,509,725,632);
    floor(156,254,361,504,'carpet');
    floor(361,254,538,accessible ? 392 : 362,'tile');
    floor(accessible ? 591 : 607,254,719,327,'tile');
    h(254,151,725,14);
    h(504,151,365,10);
    h(625,355,725,14);
    v(156,261,499,10,...(accessible ?
      [[307,352,'glass'],[365,410,'glass']] : [[338,428,'glass']]));
    v(360,509,618,10,[518,608,'glass']);
    v(719,261,618,12,[339,396,'entry']);
    v(362,261,499,6.8,...(accessible ? [] : [[265,316]]),[397,451]);
    h(460,161,359,6.8,[178,250,'fold'],[270,342,'fold']);
    h(accessible ? 392 : 362,365,541,9,...(accessible ? [[433,484]] : []));
    v(538,261,accessible ? 388 : 358);
    v(accessible ? 591 : 607,261,324);
    h(327,541,713,6.8,[547,accessible ? 585 : 598,'linen'],
      accessible ? [596,710,'open'] : [616,688,'open']);
    h(424,662,713);
    v(555,573,618);
    h(615,559,713,6);
    leaf(356,447,-49,0);
    if (accessible) {
      accessBath(365,266);
      sleep(209,262,0,0,[1]);
      put('art',211,263,72,2,0,{variant:2});
      put('tv',398,406,62,18);
      put('laundry',651,292,87,44);
      room('Bathroom',405,358,480,269);
    } else {
      leaf(366,268,47,0);
      put('tub',511,306,89,46,3);
      put('toilet',458,335,23,41,2);
      put('vanity',398,338,64,35,2);
      sleep(162,359,1);
      put('art',267,263,79,2,0,{variant:2});
      put('tv',458,384,106,32);
      put('laundry',635,294,44,48);
      room('Bathroom',390,282,469,343);
    }
    put('wardrobe',260,481,187,32,2);
    put('pantry',accessible ? 564 : 573,292,accessible ? 41 : 56,48);
    lighting([406,414],[536,414],[643,375],[616,480],[616,565],[438,309]);
    lounge(458,528);
    put('dining',578,476,52,52,.5);
    put('plant',386,476,25,25);
    put('art',462,616,85,2,2,{variant:1});
    kitchenRun(712,428,3,[['fridge',47,48],['dishwasher',36],['sink',45],['counter',55]]);
    kitchenRun(676,611,2,[['counter',36],['range',45],['counter',36,36,{variant:1}]]);
    room('Living room',546,422,449,562);
    room('Kitchen',530,544,677,529);
    if (accessible) room('Bedroom',327,420,216,309);
    else room('Bedroom',325,301,217,384);
    room('Entry',679,376,465,473);
  }

  // A-103B and A-104B alternate the windows, laundry bay, bedroom access,
  // hall bath, pantry dimensions and dining clearances.
  if (kind === 'B') {
    const line = accessible ? 462 : 439;
    floor(119,222,770,445);
    floor(182,445,770,686);
    floor(124,227,332,439,'carpet');
    if (accessible) floor(188,439,332,line,'carpet');
    floor(332,227,380,334,'carpet');
    floor(515,334,557,439,'carpet');
    floor(557,227,764,439,'carpet');
    floor(380,227,557,334,'tile');
    floor(332,334,515,line,'tile');
    floor(accessible ? 628 : 557,439,accessible ? 763 : 665,500,'tile');
    h(227,119,770,10,...(accessible ? [[618,708,'glass']] : [[482,527,'glass']]));
    v(124,232,439,10,...(accessible ?
      [[292,337,'glass'],[352,397,'glass']] : [[304,394,'glass']]));
    h(439,119,193,11);
    v(187.5,445,672,10.6,[513,567,'glass'],[576,630,'glass']);
    h(679,182,770,14);
    v(764,232,672,12,[512,569,'entry']);
    h(line,193,accessible ? 515 : 554,6.8,
      accessible ? [196,250] : [203,257],accessible ? [410,461] : [408,459]);
    h(439,accessible ? 515 : 554,758,9.6,accessible ? [563,617] : [698,752]);
    h(333.5,332,557,9.6);
    v(332,232,line-3.4,6.8,[245,317,'fold']);
    v(380,232,329);
    v(515,338,line-3.4);
    v(557,232,434,6.8,[236,287],[350,422,'fold']);
    const laundry = accessible ? 628 : 557;
    v(laundry,444,accessible ? 494 : 504);
    if (!accessible) v(665,444,504);
    h(accessible ? 491 : 501,laundry,accessible ? 758 : 665,6.8,
      accessible ? [636,750,'open'] : [563,635,'open']);
    h(669,455,758,6);
    v(accessible ? 449 : 455,616,672);
    v(505,616,666);
    h(619,455,505,6.8,[461,500,'linen']);
    leaf(accessible ? 199 : 206,line-5,0,-49);
    leaf(accessible ? 567 : 748,432,0,-49);
    leaf(551,239,-46,0);
    if (accessible) {
      sleep(130,325,1,0);
      sleep(712,233,0,1,[-1]);
      accessBath(335,339);
      put('laundry',694,466,90,42);
      put('dining',601,554,51,51,.5);
      put('art',753,308,91,2,3,{variant:2});
      put('art',222,235,82,2,0,{variant:1});
      room('Hall bath',376,427,465,366);
    } else {
      leaf(456,434,0,-46);
      sleep(221,233,0,0);
      sleep(668,233,0,1);
      put('tub',488,387,89,45,3);
      put('vanity',368,356,64,34);
      put('toilet',429,359,22,40);
      put('laundry',587,469,43,46);
      put('dining',492,492,52,52,.5);
      put('art',665,235,86,2,0,{variant:1});
      put('art',221,235,86,2,0,{variant:2});
      room('Hall bath',404,416,461,361);
    }
    put('wardrobe',356,280,89,35,3);
    put('wardrobe',536,386,91,33,1);
    put('pantry',480,645,40,34,2);
    lighting([243,496],[398,496],[543,541],[690,541],[550,608],[690,608],[465,269],[413,388]);
    put('tub',407,279,89,45,1,{accessible:false});
    put('toilet',457,307,22,41,2,{accessible:false});
    put('vanity',521,310,64,35,2,{accessible:false});
    put('tv',329,line+20,108,30);
    lounge(329,582,true);
    put('armchair',220,583,55,45,1);
    put('art',328,670,92,2,2,{variant:2});
    put('plant',217,line+35,26,26);
    kitchenRun(757,665,2,[['fridge',49,50],['counter',35],['sink',45],
      ['dishwasher',36],['range',45],['counter',38]]);
    room('Living room',432,539,274,602);
    room('Kitchen',accessible ? 537 : 542,575,659,662);
    room('Bedroom 1',598,400,681,263);
    room('Bath 1',522,258,443,313);
    room('Bedroom 2',296,403,188,275);
    room('Entry',727,559,469,601);
  }

  // A-105C / A-106C. Use the later permit configuration of the primary
  // bathroom and secondary closet, retaining the enlarged furniture plan's
  // bed, lounge and dining placements. The private terrace is outside the
  // nominal unit bounds, on the side opposite the entry.
  if (kind === 'C') {
    floor(121.5,89,492,212);
    floor(121.5,212,696,464);
    floor(121.5,464,709,700);
    floor(121.5,700,655,924);
    floor(127,96,233,279,'tile');
    floor(233,96,486,279,'carpet');
    floor(accessible ? 255 : 233,279,486,315,'carpet');
    floor(128,279,accessible ? 255 : 233,341,'tile');
    floor(309,315,485,360,'carpet');
    floor(486,219,691,315,'carpet');
    floor(485,315,691,464,'carpet');
    floor(309,360,485,464,'tile');
    floor(308,693,650,919,'carpet');

    h(96,121.5,492,14);
    v(127.5,103,914,12,[352,409,'entry']);
    v(486.5,103,212,11,[114,204,'glass']);
    h(217,481,696,10);
    v(690.5,222,464,11,[293,383,'glass']);
    h(469,685,709,10);
    v(704,474,700,10,[516,570,'glass'],[579,633,'glass']);
    h(695,645,699,10);
    v(650,700,914,10,[722,776,'glass'],[786,840,'glass'],[850,904]);
    h(919,121.5,655,10);
    h(693,133.5,645,6.8,[334,388]);
    h(279,133.5,accessible ? 255 : 233,9);
    v(233,103,279,6.8,[223,274]);
    v(accessible ? 255 : 233,279,344);
    h(341,133.5,accessible ? 255 : 233,6.8,
      accessible ? [138,250,'open'] : [143,215,'open']);
    h(315,accessible ? 255 : 233,accessible ? 442 : 485,6.8,
      accessible ? [260,314] : [240,294],[340,412,'fold']);
    h(360,309,485,9.6);
    v(308.5,318,467);
    v(485,360,464);
    h(464,312,685,6.8,[428,479],[626,680]);
    leaf(accessible ? 264 : 244,310,0,-48);
    leaf(227,270,-46,0);
    leaf(475,459,0,-45);
    leaf(676,459,0,-49);
    leaf(338,698,0,49);
    if (accessible) {
      h(219,439,481);
      v(442,222,355);
      v(485,222,355,6.8,[249,321,'fold']);
      put('laundry',192,310,86,44);
      put('wardrobe',464,288,120,29,1);
      put('art',633,224,76,2,0,{variant:1});
    } else {
      h(259,488,685,6.8,[498,578,'fold'],[594,674,'fold']);
      v(485,222,360);
      put('laundry',166,310,44,46);
      put('wardrobe',587,241,186,30);
      put('art',490,360,78,2,1,{variant:1});
    }
    h(437,133.5,185);
    h(514,133.5,185);
    v(182,440,511,6.8,[457,496,'linen']);
    v(323,639,690);
    kitchenRun(134,653,1,[['counter',19],['sink',45],['dishwasher',36],['counter',35]]);
    kitchenRun(319,689,2,[['fridge',48,50],['counter',37],['range',45],['counter',55]]);
    sleep(347,104,0,1);
    put('art',347,105,76,2,0,{variant:2});
    put('wardrobe',375,337,119,31,2);
    put('pantry',155,476,62,30,1);
    lighting([200,385],[277,385],[200,580],[267,606],[395,519],[655,519],
      [182,180],[386,403],[205,772],[252,452]);
    if (accessible) sleep(636,223,0,2,[-1]);
    else sleep(490,359,1,2);
    const standard = {accessible:false};
    put('tub',184,127,89,46,0,standard);
    put('vanity',152,242,60,35,1,standard);
    put('toilet',155,178,22,40,1,standard);
    put('tub',335,412,89,45,1,standard);
    put('vanity',449,383,63,35,0,standard);
    put('toilet',389,386,23,41,0,standard);
    put('dining',273,558,51,51,.5);
    lounge(530,600,true);
    put('armchair',421,600,56,45,1);
    put('armchair',637,600,56,45,3);
    put('tv',529,482,81,27);
    put('plant',672,667,29,29);
    put('art',572,686,91,2,2,{variant:2});
    const closet = accessible ? 834 : 809;
    const divider = accessible ? 218 : 212;
    floor(127,693,308,closet,'tile');
    floor(127,closet,divider,919,'tile');
    v(308.5,696,914,6.8,[753,807],accessible ? [851,905] : [854,905]);
    h(closet,divider,305);
    v(divider,closet,914);
    floor(divider,closet,308,913,'carpet');
    put('wardrobe',divider+21,(closet+914)/2,903-closet,30,1);
    put('toilet',165,891,23,42,2);
    if (accessible) {
      put('shower',179,723,89,50);
      put('vanity',272,714,51,32);
    } else {
      put('tub',179,720,89,45);
      put('vanity',273,714,61,32);
    }
    sleep(483,913,2,0);
    put('tv',484,713,101,28);
    put('art',481,912,85,2,2);
    const balcony = layer('patio');
    footprint.push({x0:X(655),x1:X(771),z0:Z(700),z1:Z(924)});
    box(713,812,116,224,-.16,-.008,0xb5b1a8,balcony);
    for (const z of [704,921]) {
      box(713,z,116,3,.93,1,0x464b4d,balcony);
      box(713,z,116,3,.04,.13,0x464b4d,balcony);
      for (let i=0;i<=12;i++) box(656+i*9.5,z,1.8,1.8,.08,.95,0x545c5b,balcony);
      collider(713,z,116,3);
    }
    box(770,812,3,220,.93,1,0x464b4d,balcony);
    box(770,812,3,220,.04,.13,0x464b4d,balcony);
    for (let i=1;i<23;i++) box(770,704+i*9.4,1.8,1.8,.08,.95,0x545c5b,balcony);
    collider(770,812,3,220);
    put('plant',742,732,32,32);
    put('armchair',696,756,46,45,.25);
    room('Living room',374,532,595,628);
    room('Kitchen',359,599,193,649);
    room('Bedroom 1',366,770,524,882);
    room('Bath 1',288,794,188,708);
    room('Bedroom 2',284,267,355,147);
    room('Bath 2',204,235,162,148);
    if (accessible) room('Bedroom 3',539,421,634,296);
    else room('Bedroom 3',659,420,532,350);
    room('Hall bath',431,427,374,382);
    room('Terrace',723,882,695,752);
    room('Entry',198,411,291,559);
  }

  // Keep frequently visited spaces first in the room navigator.
  const priority = ['Living room','Kitchen','Bedroom 1','Bath 1','Bedroom','Bathroom',
    'Bedroom 2','Bath 2','Bedroom 3','Hall bath','Terrace','Entry'];
  rooms.sort((a,b) => priority.indexOf(a.name) - priority.indexOf(b.name));
  return { group, width, depth, rooms, colliders, footprint, fixtures, windows, taskLights };
}
