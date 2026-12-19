// Parked vehicles are lofted from cross sections, with the wheel openings
// cut into the flanks. The local +Z axis points toward the front bumper.
export function buildVehicles({ face, beam, scale }) {
  const trim = [21, 25, 29], rubber = [28, 30, 32], alloy = [173, 179, 184];
  const glass = 14, enamel = 15, metal = 11;
  const signs = [-1, 1];

  function car(x, z, angle, paint, crossover = false, length = 1) {
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const lift = crossover ? .115 : 0;
    const p = (u, y, v, color = []) => [
      x + cos * u + sin * v * length, y - .2, z - sin * u + cos * v * length, ...color
    ];
    const dark = scale(paint, .62);
    const belt = v => .93 + lift - .037 * v - .055 * Math.max(0, (v - 1.8) / .53) ** 2;
    const width = v => .922 - .235 * Math.max(0, (Math.abs(v) - 1.9) / .43) ** 3;

    // Feathered contact shade under the chassis, in addition to the sun shadow.
    const shade = (i, t) => {
      const a = (i + .5) * Math.PI / 8;
      const round = v => Math.sign(v) * Math.sqrt(Math.abs(v));
      return p((.65 + .57 * t) * round(Math.sin(a)), .006,
        (1.67 + .84 * t) * round(Math.cos(a)), scale([75, 77, 78], .14 + .86 * t));
    };
    for (let i = 0; i < 16; i++) {
      face(trim, 8, p(0, .006, 0, [10, 11, 12]), shade(i, 0), shade(i + 1, 0));
      face(trim, 8, shade(i, 0), shade(i, 1), shade(i + 1, 1), shade(i + 1, 0));
    }

    // Body shell. Sample the semicircular cutouts at the two axles.
    const stations = [-2.33, -2.27, -2.16, -1.97];
    for (const axle of [-1.38, 1.38]) {
      stations.push(axle - .41);
      for (let i = 0; i <= 8; i++) stations.push(axle - .389 * Math.cos(i * Math.PI / 8));
      stations.push(axle + .41);
    }
    stations.push(1.97, 2.16, 2.27, 2.33);
    const sill = .19 + lift * .32;
    const colors = [crossover ? trim : dark, paint, scale(paint, 1.08), paint, paint];
    for (const side of signs) {
      let last;
      for (const v of stations) {
        const w = width(v), h = belt(v);
        const dz = Math.abs(v) - 1.38;
        const arch = .33 + Math.sqrt(Math.max(0, .389 ** 2 - dz ** 2));
        const bottom = Math.abs(dz) <= .39 ? arch : sill;
        const section = [
          p(side * (w - .035), bottom, v),
          p(side * (w - .009), bottom + .045, v),
          p(side * w, h - .094, v),
          p(side * (w - .034), h - .041, v),
          p(side * (w - .112), h, v), p(0, h + .028, v)
        ];
        if (last) {
          for (let j = 0; j < 5; j++) {
            const lower = j === 1 ? scale(paint, .81) : [];
            face(colors[j], enamel, [...last[j], ...lower], [...section[j], ...lower], section[j + 1], last[j + 1]);
          }
        }
        last = section;
      }
      for (const axle of [-1.38, 1.38]) {
        // Tyre tread, rounded shoulder, annular alloy lip and inset spokes.
        const ring = (i, r, u) => {
          const a = i * Math.PI / 8;
          return p(side * u, .334 + r * Math.cos(a), axle + r * Math.sin(a) / length);
        };
        const hub = p(.894 * side, .334, axle);
        for (let i = 0; i < 16; i++) {
          const band = (color, r, u, r2, u2, material = 0) =>
            face(color, material, ring(i, r, u), ring(i + 1, r, u), ring(i + 1, r2, u2), ring(i, r2, u2));
          band(trim, .334, .681, .334, .87);
          band(rubber, .334, .87, .297, .911);
          band(trim, .297, .911, .213, .907);
          band(alloy, .213, .907, .186, .896, metal);
          face([55, 60, 65], 0, ring(i, .19, .896), ring(i + 1, .19, .896), hub);
          if (i < 4 || i >= 12)
            face([12, 12, 14], 0, ring(i, .41, .842), ring(i + 1, .41, .842), p(side * .842, .334, axle));
        }
        for (let i = 0; i < 8; i++) {
          const k = i * 2;
          face(alloy, metal, ring(k - .68, .044, .918), ring(k - .38, .19, .907),
            ring(k + .09, .19, .907), ring(k + .62, .044, .918));
          face([130, 137, 143], metal, p(.924 * side, .334, axle),
            ring(k - 1, .055, .919), ring(k + 1, .055, .919));
        }
      }
      // Handles, door reveals and a small mirror pod on each side.
      for (const v of [-.86, .05]) {
        beam(alloy, p(.927 * side, belt(v) - .138, v), p(.927 * side, belt(v) - .138, v + .155), .021, .03, metal);
        beam(dark, p(.916 * side, .28, v - .055), p(.926 * side, belt(v) - .094, v - .055), .009);
      }
      beam(trim, p(.806 * side, .921 + lift, .792), p(.994 * side, .975 + lift, .81), .047);
      const mirror = (i, r, v) => {
        const a = i * Math.PI / 4;
        return p(side * (.988 + r * Math.cos(a)), 1.004 + lift + .56 * r * Math.sin(a), v);
      };
      for (let i = 0; i < 8; i++) {
        const a = mirror(i, .099, .721), b = mirror(i + 1, .099, .721);
        const c = mirror(i, .084, .793), d = mirror(i + 1, .084, .793);
        face([59, 75, 88], glass, a, b, mirror(0, 0, .721));
        face(paint, enamel, a, b, d, c);
        face(paint, enamel, c, d, mirror(0, 0, .847));
      }
    }
    face(trim, 0, p(-.85, .198, -2.15), p(.85, .198, -2.15), p(.85, .198, 2.15), p(-.85, .198, 2.15));

    // Glazing follows a tapered roof and canted pillars. Only the two
    // windshields continue across the car, with a narrow painted surround.
    const roof = crossover ? 1.65 : 1.455;
    const back = crossover ? -2.09 : -1.77;
    const cabin = [
      [back, belt(back) + .031, .797],
      [crossover ? -1.72 : -.956, roof - .076, .65],
      [crossover ? -1.5 : -.706, roof - .024, .657],
      [-.23, roof, .652],
      [.302, roof - .048, .646],
      [.47, roof - .114, .655],
      [1.172, belt(1.172) + .03, .794]
    ];
    for (const s of signs) {
      let last;
      for (let i = 0; i < cabin.length; i++) {
        const [v, h, w] = cabin[i];
        const base = belt(v) - .021;
        const along = t => p(s * (.842 + (w - .842) * t), base + (h - base) * t, v);
        const row = [along(0), along(.095), along(.91), along(1), p(s * (w - .071), h + .029, v), p(0, h + .045, v)];
        if (i === 0 || i === cabin.length - 1) {
          const center = p(0, base, v);
          face(paint, enamel, row[0], row[3], row[4], center);
          face(trim, 0, center, row[4], row[5]);
        }
        if (last) {
          const end = i === 1 || i === cabin.length - 1;
          const pillar = i === 1;
          face(alloy, metal, last[0], row[0], row[1], last[1]);
          if (pillar) face(paint, enamel, last[1], row[1], row[2], last[2]);
          else face([28, 38, 46], glass, last[1], row[1], [...row[2], 79, 100, 118], [...last[2], 79, 100, 118]);
          face(paint, enamel, last[2], row[2], row[3], last[3]);
          face(paint, enamel, last[3], row[3], row[4], last[4]);
          face(end ? [58, 78, 94] : paint, end ? glass : enamel, last[4], row[4], row[5], last[5]);
        }
        last = row;
      }
      beam(trim, p(s * .843, belt(-.058), -.058), p(s * .659, roof - .029, -.19), .092, .026);
      if (crossover) {
        beam(trim, p(s * .842, belt(-1.13), -1.13), p(s * .66, roof - .061, -1.09), .058, .026);
        beam(alloy, p(s * .55, roof + .035, -1.54), p(s * .55, roof + .035, .33), .045, .046, metal);
      }
    }

    // Front and rear fascias, wrapped lamp lenses, air inlet and plate recess.
    for (const end of signs) {
      const v = end * 2.33, h = belt(v), w = width(v);
      const front = end > 0;
      for (const s of signs) {
        const at = (u, y, d = 0) => p(s * u, y, v + d * end);
        const strip = (color, y, y2, a, b, d, material = enamel) =>
          face(color, material, at(0, y, d), at(a, y, d), at(b, y2, d), at(0, y2, d));
        strip(colors[0], sill, sill + .045, w - .035, w - .009, 0);
        strip(paint, sill + .045, h - .094, w - .009, w, 0);
        strip(paint, h - .094, h - .041, w, w - .034, 0);
        strip(paint, h - .041, h, w - .034, w - .112, 0);
        face(paint, enamel, at(0, h), at(w - .112, h), at(0, h + .028));
        if (front) {
          strip(trim, .319, h - .078, .438, .363, .012, 0);
          for (const y of [.375, .445, .515])
            strip([65, 67, 68], y, y + .015, .379, .379, .016, metal);
          strip(alloy, h - .092, h - .066, .371, .378, .021, metal);
          face(trim, 0, at(.477, .327, .012), at(.63, .327, .012), at(.648, .428, .012), at(.521, .406, .012));
        } else {
          strip(dark, h - .337, h - .103, .305, .36, .011);
          strip(alloy, h - .135, h - .11, .366, .39, .017, metal);
          strip(trim, .22 + lift * .32, .331, w - .015, w - .06, .014, 0);
          strip(dark, .423, .448, w - .06, w - .016, .014);
          face([149, 18, 20], metal, at(.44, .38, .017), at(.62, .38, .017), at(.646, .416, .017), at(.489, .416, .017));
        }
        const y = front ? .42 : h - .225;
        strip([206, 208, 201], y - .068, y + .068, .148, .148, .033, 0);
        const lens = front ? [185, 202, 208] : [161, 25, 29];
        const led = front ? [238, 237, 222] : [225, 48, 33];
        let last = [at(.378, h - (front ? .19 : .223), .015), at(.357, h - .112, .015), at(.343, h - .083, .015)];
        for (const [d, depth] of [[0, .18], [.06, .16], [.17, .123], [.32, .104]]) {
          const x = width(2.33 - d) + .013, y = belt(v - d * end);
          const row = [at(x, y - depth, .014 - d), at(x, y - .101, .014 - d), at(x - .017, y - .07, .014 - d)];
          face(lens, metal, last[0], row[0], row[1], last[1]);
          face(led, metal, last[1], row[1], row[2], last[2]);
          last = row;
        }
      }
    }
  }

  // Keep the two curb ramps and their adjacent stalls free.
  car(-8.94, 16.53, Math.PI + .032, [215, 217, 213], true, .92);
  car(8.91, 16.59, -.028, [70, 89, 106]);
  car(19.29, -4.36, -Math.PI / 2 + .016, [188, 183, 174], true);
  car(-19.36, 4.47, Math.PI / 2 - .025, [162, 141, 112]);
  car(-5.91, -16.68, .019, [95, 101, 103], true);
}
