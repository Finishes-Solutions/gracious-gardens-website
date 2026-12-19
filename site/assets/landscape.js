// Illustrative grounds. All dimensions are metres in the building's coordinate system.
export function buildLandscape({ box, face, random, scale }) {
  const grass = 4, leaves = 5, concrete = 7, asphalt = 8, bark = 10;
  const turf = [111, 135, 62], cement = [202, 197, 180], curb = [184, 179, 165];
  const white = [234, 232, 215], mulch = [82, 63, 47];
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
  patch([95, 120, 57], grass, 0, -.24, 0, 400, 400);
  const lot = perimeter(29.6, 26.9, 12.1, -.20);
  fill([75, 77, 78], asphalt, lot);
  const outer = perimeter(29.6, 26.9, 12.1, -.07);
  band(curb, concrete, lot, outer, true);
  band(cement, concrete, outer, perimeter(29.8, 27.1, 12.3, -.07), true);
  band(curb, concrete, perimeter(29.8, 27.1, 12.3, -.07), perimeter(29.8, 27.1, 12.3, -.24), true);

  const lawn = perimeter(16.32, 13.62, 3.32, -.06);
  fill(turf, grass, lawn);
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

  // A crown has a ragged, dark interior and many small leaf sprays silhouetted
  // against the sky. Cupped facets and tapered tips keep it porous in projection.
  function spray(x, y, z, r, h, color, count) {
    const top = [x, y + h * .67, z], base = [x, y - h * .78, z];
    const rim = Array.from({ length: 9 }, (_, i) => {
      const a = tau * i / 9, radius = r * range(.61, .84);
      return [x + Math.cos(a) * radius, y + h * range(-.31, .34), z + Math.sin(a) * radius];
    });
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i], b = rim[(i + 1) % rim.length];
      face(tint(color, range(.58, .82)), leaves, a, b, top);
      face(tint(color, range(.42, .59)), leaves, b, a, base);
    }
    for (let i = 0; i < count; i++) {
      const a = 2.4 * i + random() * .6, c = Math.cos(a), s = Math.sin(a);
      const v = range(-.8, 1), d = Math.sqrt(1 - v * v) * range(.8, 1.16);
      const dx = c * d * r, dz = s * d * r;
      const w = r * range(.075, .205);
      const start = [x + dx * .43, y + v * h * .45, z + dz * .43];
      const mid = [x + dx * .8 - w * s, y + h * (v * .7 + range(-.2, .24)), z + dz * .8 + w * c];
      const tip = [x + dx, y + v * h, z + dz];
      face(tint(color, (.96 + .24 * v) * range(.74, 1.16)), leaves, start, mid, tip);
    }
  }

  function tree(x, z, height) {
    const wood = [98, 80, 60];
    // Low, light canopies keep the building visible throughout the orbit.
    const lean = range(-.19, .19);
    const trunk = [x + lean, height * .62, z];
    const trunkBase = [x, -.07, z];
    const bedPoint = i => [x + Math.cos(tau * i / 16) * .43, -.044, z + Math.sin(tau * i / 16) * .43];
    for (let i = 0; i < 16; i++) face(mulch, 0, [x, .09, z], bedPoint(i), bedPoint(i + 1));
    const branch = (a, b, w) => {
      const offset = (p, dx, dz) => [p[0] + dx, p[1], p[2] + dz];
      for (const sign of signs) {
        const p = w * sign;
        face(wood, bark, offset(a, p, -p), offset(a, p, p), offset(b, p * .4, p * .4), offset(b, p * .4, -p * .4));
        face(wood, bark, offset(a, p, p), offset(a, -p, p), offset(b, -p * .4, p * .4), offset(b, p * .4, p * .4));
      }
    };
    branch(trunkBase, trunk, .098);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const spread = height * (.30 - i * .018);
      const tip = [trunk[0] + Math.cos(a) * spread, height * (.65 + i * .029), z + Math.sin(a) * spread];
      const level = .29 + .025 * i;
      const origin = [x + lean * level / .62, height * level, z];
      branch(origin, tip, .031);
      const color = tint([105, 137, 50], range(.72, 1.04));
      const r = height * range(.105, .16);
      spray(...tip, r, r * 1.2, color, 85);
      for (const s of signs) {
        const sprig = [tip[0] + r * Math.cos(a + s), tip[1] + r * range(-.7, .85), tip[2] + r * Math.sin(a + s)];
        spray(...sprig, r * .58, r * .8, tint(color, range(.89, 1.17)), 39);
      }
    }
  }

  for (const s of signs) {
    for (const t of signs) {
      tree(s * 14.7, t * 8.4, range(3.4, 4.65));
      for (let i = 0; i < 14; i++) {
        const x = s * (2.21 + i * .74), z = t * range(8.79, 9.05);
        const r = range(.38, .57);
        const foliage = i % 4 === 2 ? [112, 136, 60] : [71, 102, 51];
        spray(x, r * .72, z, r, r * 1.14, foliage, 92);
      }
      for (let i = 0; i < 10; i++) {
        const r = range(.33, .53);
        spray(s * 11.94, r * .72, t * (.4 + i * .83), r, r * 1.22, [74, 103, 53], 88);
      }
    }
  }

  // Fine ornamental grasses lining the walk. The lower blades lie outwards,
  // the taller stalks catch the sun and retain colour in the planting bed.
  function grassClump(x, z, size) {
    for (let i = 0; i < 35; i++) {
      const a = i * 2.4, c = Math.cos(a), s = Math.sin(a), d = random();
      const dx = c * d * size, dz = s * d * size;
      const base = [x + dx * .33, -.044, z + dz * .33];
      const tip = [x + dx, size * (1.43 - .94 * d) * range(.75, 1.33), z + dz];
      const mid = [x + dx * .67 + .028 * s, tip[1] * .69, z + dz * .67 - .028 * c];
      face(tint([164, 165, 66], range(.65, 1.2)), leaves, base, mid, tip);
    }
  }
  for (const s of signs) {
    for (const t of signs) {
      for (let i = 0; i < 22; i++) {
        grassClump(s * (1.84 + i * .48), t * range(9.41, 9.63), range(.12, .31));
      }
      for (let i = 0; i < 10; i++) {
        grassClump(s * range(12.26, 12.42), t * (.44 + i * .76), range(.12, .26));
      }
    }
  }

  // Only the distant tree line uses an atlas. Each spruce stands in its own
  // vertical plane tangential to the orbit. RGB carries texture U, V and tint.
  for (let i = 0; i < 560; i++) {
    const understory = i >= 380;
    const angle = tau * (understory ? (i - 380 + random()) / 180 : (i + random()) / 380);
    const distance = understory ? range(43, 49) : range(46, 68);
    const x = Math.cos(angle), z = Math.sin(angle);
    const horizon = Math.sin(angle * 10) + Math.cos(angle * 17);
    const h = understory ? range(2.2, 6.3) : range(8.5, 16.5) + horizon;
    const radius = h * (understory ? range(.42, .71) : range(.18, .33));
    const profile = Math.floor(random() * 8);
    const light = range(175, 255);
    const along = Math.abs(x * distance);
    const fromRoad = Math.abs(z * distance - Math.sign(x) * roadCenter(along)) / Math.hypot(1, roadSlope(along));
    if (along >= 29.6 && fromRoad < 3.65 + radius * .5) continue;
    const p = (u, v) => {
      const side = radius * (u * 2 - 1);
      return [x * distance - z * side, h * (1 - v) - .45, z * distance + x * side,
        255 * (profile + u * .98 + .01) / 8, v * 252 + 1, light];
    };
    face([0, 0, 0], 13, p(0, 0), p(0, 1), p(1, 1), p(1, 0));
  }
}

// The distant woods need needle-scale silhouettes but are never approached by
// the orbit camera. Grow eight different profiles once, then reuse the atlas.
export function woodlandSheet() {
  const sheet = document.createElement('canvas');
  sheet.width = 1024;
  sheet.height = 256;
  const ctx = sheet.getContext('2d');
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

export function bindWoodland(gl, program) {
  const sheet=woodlandSheet();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1i(gl.getUniformLocation(program, 'woodland'), 2);
}
