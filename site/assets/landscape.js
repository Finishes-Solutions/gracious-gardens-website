import { detailed, loadMap } from './quality.js';

// Illustrative grounds. All dimensions are metres in the building's coordinate system.
export function buildLandscape({ box, face, random, scale }) {
  const grass = 4, leaves = 5, concrete = 7, asphalt = 8, bark = 10;
  const turf = [94, 125, 63], cement = [202, 197, 180], curb = [184, 179, 165];
  const white = [234, 232, 215], mulch = [70, 51, 40];
  const tau = Math.PI * 2;
  const range = (low, high) => low + random() * (high - low);
  const tint = (color, amount) => scale(color, amount).map(c => Math.min(255, c));
  const signs = [-1, 1];

  // Flat strips, curbs and bevels are single-sided to avoid generating buried faces.
  function patch(color, material, x, y, z, width, depth) {
    const l = x - width / 2, r = x + width / 2, b = z - depth / 2, t = z + depth / 2;
    face(color, material, [l, y, b], [l, y, t], [r, y, t], [r, y, b]);
  }
  function perimeter(x, z, r, y) {
    const path = [];
    for (let corner = 0; corner < 4; corner++) {
      const cx = (corner === 0 || corner === 3 ? 1 : -1) * (x - r);
      const cz = (corner < 2 ? 1 : -1) * (z - r);
      for (let step = 0; step <= 8; step++) {
        const a = (corner + step / 8) * Math.PI / 2;
        path.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]);
      }
    }
    return path;
  }
  function band(color, material, a, b, openings = false) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      if (openings && a[i][2] * a[j][2] < 0) {
        for (const end of [i, j]) {
          const breakAt = ([x, y, z]) => [x, y, Math.sign(z) * 3.65];
          face(color, material, a[end], breakAt(a[end]), breakAt(b[end]), b[end]);
        }
      } else {
        face(color, material, a[i], a[j], b[j], b[i]);
      }
    }
  }
  function fill(color, material, path) {
    const middle = [0, path[0][1], 0];
    path.forEach((point, i) => face(color, material, middle, path[(i + 1) % path.length], point));
  }

  // Parking court and central green. Concentric radii share the same corner centres.
  patch([81, 111, 55], grass, 0, -.24, 0, 400, 400);
  const lot = perimeter(29.6, 26.9, 12.1, -.20);
  fill([75, 77, 78], asphalt, lot);
  const outer = perimeter(29.6, 26.9, 12.1, -.07);
  band(curb, concrete, lot, outer, true);
  band(cement, concrete, outer, perimeter(29.8, 27.1, 12.3, -.07), true);
  band(curb, concrete, perimeter(29.8, 27.1, 12.3, -.07), perimeter(29.8, 27.1, 12.3, -.24), true);

  const lawn = perimeter(16.32, 13.62, 3.32, -.06);
  // Alternating light catches the nap of each mower pass. The round
  // corners and side strips lie beyond the straight 26 metre run.
  for (let i = 0; i < 20; i++) {
    patch(tint(turf, i % 2 ? .98 : 1.025), grass, (i - 9.5) * 1.3, -.06, 0, 1.3, 27.24);
  }
  for (let i = 0; i < lawn.length; i++) {
    const a = lawn[i], b = lawn[(i + 1) % lawn.length];
    if (a[0] * b[0] > 0) face(turf, grass, [Math.sign(a[0]) * 13, -.06, 0], b, a);
  }
  const edge = perimeter(16.32, 13.62, 3.32, -.025);
  band(curb, concrete, lawn, edge);
  band(cement, concrete, edge, perimeter(16.47, 13.77, 3.47, -.025));
  band(cement, concrete, perimeter(16.47, 13.77, 3.47, -.025), perimeter(16.5, 13.8, 3.5, -.055));
  band(curb, concrete, perimeter(16.5, 13.8, 3.5, -.055), perimeter(16.5, 13.8, 3.5, -.2));
  band([53, 53, 50], asphalt, perimeter(16.5, 13.8, 3.5, -.195), perimeter(16.6, 13.9, 3.6, -.195));

  const inner = perimeter(12.75, 10.05, 1.1, .01);
  const walk = perimeter(14.25, 11.55, 2.6, .01);
  band(cement, concrete, inner, walk);
  band(curb, concrete, walk, perimeter(14.25, 11.55, 2.6, -.06));
  band(curb, concrete, inner, perimeter(12.75, 10.05, 1.1, -.06));

  // Bend the access road as it meets the surrounding tree line.
  const roadCenter = x => .022 * (x - 29.6) ** 2;
  const roadSlope = x => .044 * (x - 29.6);
  for (const s of signs) {
    // Offset along the normal to keep the lane width constant through the turn.
    const road = (x, side) => {
      const tilt = Math.atan(roadSlope(x));
      return [s * (x - side * Math.sin(tilt)), -.20, s * (roadCenter(x) + side * Math.cos(tilt))];
    };
    for (let i = 0; i < 24; i++) {
      const x = 29.6 + 2 * i;
      face([75, 77, 78], asphalt, road(x, -3.65), road(x, 3.65), road(x + 2, 3.65), road(x + 2, -3.65));
    }

    // Walk joints and the short connector from the open stair to the curb.
    for (let i = -7; i <= 7; i++) {
      if (i !== 0) patch([151, 145, 133], concrete, i * 1.56, .015, s * 10.8, .018, 1.5);
    }
    for (const z of [10.05, 11.55, 13.63]) patch([151, 145, 133], concrete, 0, .015, s * z, 2.7, .018);
    for (let i = -5; i <= 5; i++)
      patch([151, 145, 133], concrete, s * 13.5, .015, i * 1.62, 1.5, .018);
    box(cement, 0, -.026, s * 9.16, 2.7, .072, 1.78, concrete);
    box(cement, 0, -.026, s * 12.59, 2.7, .072, 2.08, concrete);

    // Bevel the apron down to pavement level between two banks of parking.
    for (const t of signs) {
      face(curb, concrete, [t * 1.35, -.2, s * 13.63], [t * 1.35, .01, s * 13.63],
        [t * 1.35, -.19, s * 15.87]);
    }
    face(cement, concrete, [-1.35, .01, s * 13.63], [1.35, .01, s * 13.63],
      [1.35, -.19, s * 15.87], [-1.35, -.19, s * 15.87]);
    // Crisp, narrow striping and precast stops on the approach to either entrance.
    for (let i = -4; i < 4; i++) {
      patch(white, 0, (i + .5) * 2.99, -.19, s * 16.6, .09, 5.32);
      if (i === 3 || i === -1) continue;
      const x = (i + 1) * 2.99;
      patch([46, 45, 43], asphalt, x, -.195, s * 14.52, 1.77, .28);
      box(curb, x, -.136, s * 14.52, 1.67, .13, .18, concrete);
      box(cement, x, -.055, s * 14.52, 1.6, .035, .13, concrete);
    }
    for (let i = -3; i <= 3; i++) {
      patch(white, 0, s * 19.3, -.19, i * 2.93, 5.32, .09);
      if (i === 3) continue;
      const z = (i + .5) * 2.93;
      patch([46, 45, 43], asphalt, s * 17.22, -.195, z, .28, 1.77);
      box(curb, s * 17.22, -.136, z, .18, .13, 1.67, concrete);
      box(cement, s * 17.22, -.055, z, .13, .035, 1.60, concrete);
    }
    patch([157, 65, 48], 0, 0, -.192, s * 19.29, 25.3, .12);
    patch([157, 65, 48], 0, s * 21.99, -.192, 0, .12, 19.9);
    patch(mulch, 0, s * 11.91, -.043, 0, 1.27, 16.8);
    for (const t of signs) patch(mulch, 0, t * 6.9, -.042, s * 8.65, 10.55, 2.26);
  }

  // Orthographic plant renders occupy a 4 × 4 texture. A pair of triangles
  // carries the UV and a light gradient in place of its vertex colours.
  function foliage(tile, x, y, z, w, h, angle, lean, shade, light) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const flip = random() < .5;
    const p = (u, v) => {
      const side = (u - .5) * w, offset = (1 - v) * lean;
      return [x + c * side - s * offset, y + h * (1 - v), z + s * side + c * offset,
        (tile % 4 + (flip ? 1 - u : u)) * 63.75, (Math.floor(tile / 4) + v) * 63.75,
        light + v * (shade - light)];
    };
    face(null, 13, p(0, 0), p(0, 1), p(1, 1), p(1, 0));
  }

  // Angled and staggered sprays give parallax from the sides and from
  // above. Solid leaves inside the crown cast dappled shadows on the lawn.
  function crown(x, y, z, w, h) {
    const angle = random() * tau;
    for (let i = 0; i < 3; i++) {
      const a = angle + i * tau / 3;
      const d = w * .11;
      foliage(8 + i % 2, x - d * Math.sin(a), y - h * .55, z + d * Math.cos(a),
        w, h * range(.94, 1.12), a, h * range(.12, .46), 110, range(211, 255));
    }
    for (let i = 0; i < 16; i++) {
      const a = 2.4 * i, dx = Math.cos(a) * w, dz = Math.sin(a) * w;
      const height = y + h * range(-.21, .34);
      face(tint([58, 85, 38], range(.74, 1.14)), leaves, [x, y, z],
        [x + .26 * dx, height, z + .26 * dz],
        [x + .2 * dx - .09 * dz, height - h * .12, z + .2 * dz + .09 * dx]);
    }
  }

  function tree(x, z, height) {
    const wood = [94, 83, 68];
    const bedPoint = i => [x + Math.cos(tau * i / 24) * .43, -.05, z + Math.sin(tau * i / 24) * .43];
    for (let i = 0; i < 24; i++) face(mulch, 0, [x, .015, z], bedPoint(i), bedPoint(i + 1));
    const branch = (a, b, r, tip) => {
      const edge = (p, radius, i) => [p[0] + radius * Math.cos(tau * i / 8), p[1], p[2] + radius * Math.sin(tau * i / 8)];
      for (let i = 0; i < 8; i++) {
        face(wood, bark, edge(a, r, i), edge(a, r, i + 1), edge(b, tip, i + 1), edge(b, tip, i));
      }
    };
    const lean = range(-.14, .14);
    const trunk = [x + lean, height * .58, z];
    branch([x, -.06, z], trunk, .089, .035);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4 + lean * 8;
      const spread = height * (.28 - i * .018) * range(.82, 1.12);
      const tip = [trunk[0] + Math.cos(a) * spread, height * (.57 + i * .023), z + Math.sin(a) * spread];
      const level = .31 + .021 * i;
      const origin = [x + lean * level / .58, height * level, z];
      const fork = [origin[0] + .64 * (tip[0] - origin[0]), origin[1] + .46 * (tip[1] - origin[1]),
        origin[2] + .64 * (tip[2] - origin[2])];
      branch(origin, fork, .034, .021);
      branch(fork, tip, .021, .009);
      crown(...tip, height * range(.26, .41), height * range(.24, .36));
    }
  }

  // Staggered foundation planting. Clipped shrubs behind lower ferns,
  // flowering perennials and fine grass at the sidewalk edge.
  function border(x, z, size, species) {
    const angle = random() * tau;
    for (let i = 0; i < 3; i++) {
      const a = angle + i * tau / 3;
      const h = size * range(.78, 1.12);
      foliage(species, x, -.05, z, size * (species < 14 ? 1.75 : 1.23), h, a, h * .42, 133, 255);
    }
  }
  for (const s of signs) {
    for (const t of signs) {
      tree(s * 14.7, t * 8.4, range(4, 4.85));
      for (let i = 0; i < 14; i++) {
        const x = s * (2.15 + i * .74), z = t * range(8.73, 8.97);
        const size = range(.7, 1.05);
        crown(x, size * .4, z, size * 1.51, size * 1.12);
        border(x, z + t * .12, size * .76, i % 5 === 2 ? 15 : 11);
      }
      for (let i = 0; i < 10; i++) {
        const x = s * 11.94, z = t * (.4 + i * .83);
        crown(x, .42, z, range(1.12, 1.38), range(.8, 1.15));
        border(x, z, .7, 10);
      }
      for (let i = 0; i < 28; i++) {
        const x = s * (1.87 + i * .37), z = t * range(9.35, 9.58);
        border(x, z, range(.25, .46), i % 5 < 2 ? 10 : 14);
        if (i % 7 < 4) border(x, z + .13 * t, range(.26, .42), 12 + i % 2);
      }
      for (let i = 0; i < 18; i++) {
        border(s * range(12.22, 12.4), t * (.24 + i * .445), range(.2, .42), i % 3 ? 14 : 12);
      }
    }
  }

  // Mixed canopy above a lower, irregular belt of saplings. Keep the
  // woodland clear of the access roads as they curve out of sight.
  const aspect = [.34, .40, .37, .49, 1.27, .91, .93, .64];
  for (let i = 0; i < 420; i++) {
    const understory = i >= 250;
    const angle = tau * (understory ? (i - 250 + random()) / 170 : (i + random()) / 250);
    const distance = understory ? range(42, 51) : range(46, 71);
    const x = Math.cos(angle) * distance, z = Math.sin(angle) * distance;
    const horizon = 1.5 * Math.sin(angle * 6) + Math.cos(angle * 17);
    const tile = understory ? 4 + Math.floor(random() * 4) : Math.floor(random() * 8);
    const h = understory ? range(3.8, 8.1) : range(10.5, 16.6) + horizon + (tile < 4 ? 2 : 0);
    const w = h * aspect[tile] * range(.82, 1.27);
    const along = Math.abs(x);
    const fromRoad = Math.abs(z - Math.sign(x) * roadCenter(along)) / Math.hypot(1, roadSlope(along));
    if (along >= 29.6 && fromRoad < 3.65 + w * .22) continue;
    foliage(tile, x, -h * (understory ? .39 : .13), z, w, h, angle + tau / 4, 0, 62, range(178, 255));
  }
  // A separate tree line behind each bend hides the end of the road.
  for (const sign of signs) {
    for (let i = 0; i < 54; i++) {
      const a = range(.17, .67);
      const d = range(75, 88);
      const h = range(10, 19);
      foliage(4 + i % 4, sign * d * Math.cos(a), -h * .36, sign * d * Math.sin(a),
        h * range(.95, 1.5), h, a + tau / 4, 0, 62, range(186, 239));
    }
  }
}

// Shared procedural fallback for the view through apartment windows and the orbit.
export function woodlandSheet() {
  const sheet = document.createElement('canvas');
  const density = detailed ? 2 : 1;
  sheet.width = 1024 * density;
  sheet.height = 256 * density;
  const ctx = sheet.getContext('2d');
  ctx.scale(density,density);
  let seed = 121;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function stroke(color, width, x, y, dx, dy) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  }

  for (let i = 0; i < 8; i++) {
    const center = i * 128 + 64;
    const tone = i % 2 ? ['#14352e', '#223f34', '#3b5843', '#546e4a', '#798961']
                       : ['#192e23', '#29412d', '#466233', '#647741', '#849458'];
    const twist = rand() * 9 - 4.5;
    const shaft = y => center + twist * (y / 250 - 1);
    const base = 192 + rand() * 49;
    const crown = .63 + rand() * .47;
    stroke('#524436', 2.8, shaft(250), 256, twist * -.91, -226);

    // Interleave the light and shaded sides of each tier. The outer twigs
    // project through the canopy with slender, irregular tips.
    for (let layer = 0; layer < 89; layer++) {
      const y = base * (1 - layer / 90) + 4;
      const width = (Math.pow(y / base, crown) * 49 + 2) * (.55 + rand() * .4);
      const sign = layer % 2 ? 1 : -1;
      const spread = width * sign;
      const drop = width * (.18 + rand() * .36);
      const x = shaft(y);
      const sun = Math.min(2, Math.floor(rand() * 2 + .38 * (1 - sign)));
      stroke(tone[0], 1.8, x, y, spread, drop);
      for (let k = 0; k < 20; k++) {
        const t = k / 20;
        const px = x + spread * t, py = y + drop * t;
        const h = (.5 + rand()) * (1 - t * .66) * (4 + width * .27);
        stroke(tone[Math.max(0, sun - 1)], 2 + rand() * 3, px, py, sign * h * .64, h * .75);
        stroke(tone[sun + (rand() > .74 ? 2 : 1)], 1.3 + rand() * 2.3,
          px, py, sign * h * .7, h * (rand() - .86));
      }
    }
  }

  return sheet;
}

export function bindWoodland(gl, program, redraw) {
  const texture = gl.createTexture();
  function upload(sheet) {
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // Premultiply before mip generation to preserve leaf colour at a distance.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  // A small procedural sheet is usable immediately and remains if offline.
  const fallback = woodlandSheet();
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 512;
  const ctx = atlas.getContext('2d');
  for (let i = 0; i < 16; i++) {
    ctx.drawImage(fallback, (i % 8) * fallback.width / 8, 0, fallback.width / 8, fallback.height * (i < 8 ? 1 : .72),
      (i % 4) * 128, Math.floor(i / 4) * 128, 128, 128);
  }
  upload(atlas);
  gl.uniform1i(gl.getUniformLocation(program, 'woodland'), 2);
  loadMap(detailed ? 'woodland-hd' : 'woodland').then(image => {
    if (!image || gl.isContextLost()) return;
    upload(image);
    redraw?.();
  });
}
