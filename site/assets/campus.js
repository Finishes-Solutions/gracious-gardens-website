// ADD-4 addressing plat, sheet 4. Read the 160 ft scale bar, not the paper size.
// Plan coordinates stay in points below. Local +X is right, +Z is down the sheet.
// Heights are metres relative to the ground floor. Landscaping and cars are staging.
import * as THREE from './three.js';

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

// A narrow leaf fringe breaks up the outline of the solid branching canopy.
// Alpha-tested rather than sorted, so that overlaps work from every angle.
function leafSpray(random) {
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
      data.set([t,t,t,255, t,t,t,255], n);
      data.set([t,t,t,255, t,t,t,255], n - width * 4);
    }
  }
  const tex = new THREE.DataTexture(data, width, width);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, alphaTest: .33 });
}

// Shared low-poly shells. The waist and roof are drawn from cross sections
// so mirrors, windscreens, and pillars remain on the body through a full orbit.
function vehicle(wagon) {
  const shell = [], glazing = [];
  function quad(buffer, a, b, c, d) {
    buffer.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  for (const side of [-1, 1]) {
    let last;
    for (const [z, w, h] of [[-2.26,.73,.85],[-2.16,.86,.91],[-1.87,.907,.93],
      [.93,.91,.93],[1.85,.898,.86],[2.16,.856,.785],[2.26,.73,.734]]) {
      const row = [[side * (w - .06),.225,z],[side*w,.38,z],[side*w,h - .08,z],
        [side * (w - .097),h,z],[0,h + .026,z]];
      if (last) for (let i = 0; i < 4; i++) quad(shell, last[i],last[i+1],row[i+1],row[i]);
      if (Math.abs(z) === 2.26) {
        for (let i = 0; i < 3; i++) {
          quad(shell,[0,row[i][1],z],row[i],row[i+1],[0,row[i+1][1],z]);
        }
        shell.push(...row[3], ...row[4], 0,h,z);
      }
      last = row;
    }
    last = null;
    const h = wagon ? 1.64 : 1.43;
    const rear = wagon ? -1.76 : -.89;
    for (const [z, top, pillar] of [[wagon?-2.07:-1.63,.963,0], [rear,h-.075,0],
      [rear+.097,h-.043,1],[-.28,h,0],[-.20,h,1],[.394,h-.059,0],[.46,h-.092,1],[1.24,.935,0]]) {
      const w = .805 - (top-.92)*.29;
      const row = [[side*.813,.881,z], [side*w,top-.039,z], [side*(w-.059),top,z], [0,top+.031,z]];
      if (last) {
        quad(pillar ? shell : glazing,last[0],last[1],row[1],row[0]);
        quad(shell,last[1],last[2],row[2],row[1]);
        quad(z===rear || z===1.24 ? glazing : shell,last[2],last[3],row[3],row[2]);
      }
      last = row;
    }
  }
  function geometry(buffer) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(buffer,3));
    g.computeVertexNormals();
    return g;
  }
  return [geometry(shell), geometry(glazing)];
}

export function buildCampus() {
  const result = new THREE.Group();
  result.name = 'Apartment grounds';
  let seed = 832;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const range = (lo, hi) => lo + random() * (hi - lo);
  const pick = array => array[Math.floor(random() * array.length)];
  const half = Math.PI / 2;
  const turf = 0x9bad70, granite = 0x676765, cement = 0xe1dbcc;
  const walk = 0xd1cabb, curb = 0xf0e7d2, soil = 0x755c45, trim = 0x353c3c;

  // Store one instance matrix and tint per repeated part, even for the
  // wheelchair symbols and expansion joints. Group by geometry for batching.
  const parts = new Map();
  const boxes = new THREE.BoxGeometry();
  const rods = new THREE.CylinderGeometry(.5, .5, 1, 5, 1, true);
  const leaves = new THREE.IcosahedronGeometry(.5);
  const fringe = new THREE.PlaneGeometry();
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

  const positions = [], colors = [], uv = [];
  function patch(shape, y, tint, depth = 0) {
    const geom = depth ? new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 })
      : new THREE.ShapeGeometry(shape, 8).toNonIndexed();
    const p = geom.getAttribute('position');
    color.set(tint);
    for (let i = 0; i < p.count; i++) {
      const x = X(p.getX(i)), z = Z(p.getY(i));
      positions.push(x, y - p.getZ(i), z);
      colors.push(color.r, color.g, color.b);
      uv.push(x / 12, z / 12);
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

  function strip(a, b, low, high, tintA, tintB) {
    function point(p, y, tint) {
      color.set(tint);
      positions.push(X(p.x), y, Z(p.y));
      colors.push(color.r, color.g, color.b);
      uv.push(X(p.x) / 16, Z(p.y) / 6);
    }
    for (let i = 1; i < a.length; i++) {
      point(a[i - 1], low, tintA);
      point(b[i - 1], high, tintB);
      point(b[i], high, tintB);
      point(b[i], high, tintB);
      point(a[i], low, tintA);
      point(a[i - 1], low, tintA);
    }
  }
  strip(bankLine(0), bankLine(9.2), -.195, -1.21, 0x99ad67, 0x8ba058);
  strip(bankLine(9.2), bankLine(27.5), -1.21, -1.28, 0xa4b875, 0xaaba72);
  strip(bankLine(27.5), bankLine(36.6), -1.28, -2.29, 0x899e54, 0xa0a873);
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
        patch(rounded(x - 44.65, z + s * 34 - 5, 89.3, 10, 1), -.07, soil);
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
  patch(asphalt, -.146, 0x67696a);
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
  const surface = new THREE.Mesh(base, new THREE.MeshLambertMaterial({ map: grain(random), vertexColors: true, side: THREE.DoubleSide }));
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

  // Two low-detail vehicle silhouettes for site-scale views, assembled
  // from tapered body sections, glazing, lights, wheels and shadow pads.
  const tires = new THREE.CylinderGeometry(.5, .5, 1, 8).rotateZ(half);
  const sedan = vehicle(false), crossover = vehicle(true);
  const paint = [0xe5e4df, 0x486075, 0x484f51, 0xb4b2aa, 0xede8de, 0x953f3a, 0xd0c8b9, 0x344451, 0x889895];
  function car(x, z, angle) {
    const tint = pick(paint);
    const wagon = random() > .55, length = range(.92, 1.04);
    const [shell, glass] = wagon ? crossover : sedan;
    function part(shape, tint, u, y, v, width, height, depth) {
      const sx = x + (u * Math.cos(angle) + v * length * Math.sin(angle)) / scale;
      const sz = z + (v * length * Math.cos(angle) - u * Math.sin(angle)) / scale;
      add(shape, tint, sx, y - .146, sz, width, height, depth * length, angle);
    }
    part(shade, 0xffffff, 0, .015, 0, 3.5, 1, 7.1);
    part(shell, tint, 0, 0, 0, 1, 1, 1);
    part(glass, 0x354858, 0, 0, 0, 1, 1, 1);
    for (const side of [-1, 1]) {
      part(boxes, tint, side * .94, .996, .733, .262, .142, .198);
      part(boxes, 0xe5e5da, side * .531, .662, 2.26, .386, .122, .026);
      part(boxes, 0xb82d25, side * .502, .706, -2.26, .461, .137, .026);
      for (const v of [-1.31, 1.31]) {
        part(tires, 0x262928, side * .82, .322, v, .24, .657, .657);
        part(tires, 0xa09d94, side * .942, .322, v, .026, .393, .393);
      }
    }
    part(boxes, 0x343639, 0, .531, 2.26, .808, .231, .026);
    part(boxes, 0xf4efd9, 0, .568, -2.26, .36, .155, .032);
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

  const shrubs = [0x557339, 0x7d9349, 0x82933f, 0x47682f, 0x759149];
  const greens = [0x44613e, 0x506c3a, 0x80a351, 0x5f803c, 0x718d40, 0x3d6842];
  const bark = 0x66543e;
  function tree(x, z, h) {
    const y = z > 901 && x > 197 && x < 1324 ? -1.231 : -.195;
    groundShade(x, z, y + .048, h * .94, h * .88);
    add(rods, bark, x, y + h * .25, z, h * .046, h * .54, h * .046);
    const c = color.set(pick(greens)).clone();
    for (let i = 0; i < 7; i++) {
      const a = i * 2.399;
      const r = i === 6 ? 0 : range(.121, .21);
      const w = range(.31, .53) * h;
      const lift = y + h * (i === 6 ? .79 : range(.456, .676));
      const dx = Math.cos(a) * h * r / scale;
      const dz = Math.sin(a) * h * r / scale;
      if (i < 3) add(rods, bark, x + dx / 2, lift - h * .13, z + dz / 2,
        .08, h * .32, .08, -a, 0, -.63);
      const tint = c.clone().multiplyScalar(range(.70, 1.18) * (i === 6 ? 1.21 : 1));
      add(leaves, tint, x + dx, lift, z + dz, w, w * 1.22, w * .89, a, a * .45);
      for (let k = 0; k < 3; k++) {
        add(fringe, tint.clone().multiplyScalar(1.19), x + dx, lift + w * .05, z + dz,
          w * 1.26, w * 1.38, 1, a + k * 2.094, -.39 - k * .43, a * .57);
      }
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
  for (const [x, z] of [[139, 834], [483, 833], [963, 833], [1456, 834], [550, 789], [895, 789]]) tree(x, z, 4.05);
  for (let i = 0; i < centers.length; i++) {
    const x = centers[i], z = row(i);
    for (const side of [-1, 1]) {
      // Recessed central beds and narrow rows against the side elevations.
      for (let j = -4; j <= 4; j++) {
        const w = range(.76, 1.46);
        add(leaves, pick(shrubs), x + j, .29, z + side * range(35, 37.5), w, range(.8, 1.29), w, j);
      }
      for (const end of [-1, 1]) {
        for (let j = 0; j < 12; j++) {
          const w = range(.85, 1.59);
          add(leaves, pick(shrubs), x + side * range(45.5, 47.6), .26, z + end * (8 + j * 2),
            w, range(.7, 1.23), w * 1.12, j);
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
  const matte = new THREE.MeshLambertMaterial();
  const glossy = new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, shininess: 26, specular: 0x41484a });
  for (const [geometry, instances] of parts) {
    const material = geometry === shade ? contact : geometry === fringe ? leafSpray(random)
      : sedan.includes(geometry) || crossover.includes(geometry) ? glossy : matte;
    const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
    instances.forEach(([matrix, tint], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint);
    });
    mesh.castShadow = mesh.receiveShadow = geometry !== shade && geometry !== fringe;
    result.add(mesh);
  }
  return result;
}
