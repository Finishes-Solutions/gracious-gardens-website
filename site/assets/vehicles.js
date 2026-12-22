// Local +Z points toward the grille. Shell, roof and glass are separate
// surfaces so their highlights follow each contour and stop at panel seams.
export function buildVehicles({ face, beam, scale }) {
  const trim = [19, 23, 27], rubber = [29, 31, 32], alloy = [176, 184, 188];
  const glass = 14, enamel = 15, metal = 11;
  const signs = [-1, 1];
  const tau = 2 * Math.PI;

  // Central differences on the loft provide smooth normals, including on
  // the windshield, without adding more triangles across flat body panels.
  function loft(rows, finish, centreTangent) {
    const diff = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    rows.forEach((row, i) => row.forEach((p, j) => {
      const [a, b, c] = diff((rows[i + 1] || row)[j], (rows[i - 1] || row)[j]);
      // Centreline vertices on both halves share a horizontal tangent.
      const [x, y, z] = centreTangent && j === row.length - 1 ?
        centreTangent : diff(row[j + 1] || p, row[j - 1] || p);
      const n = [b * z - c * y, c * x - a * z, a * y - b * x];
      if (Math.hypot(...n) > 1e-8) p[6] = scale(n, 1 / Math.hypot(...n));
      if (!i || !j) return;
      const [color, material] = finish(i, j);
      face(color, material, rows[i - 1][j - 1], row[j - 1], p, rows[i - 1][j]);
    }));
  }

  function car(x, z, angle, paint, crossover = false, length = 1) {
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const lift = crossover ? .094 : 0;
    const p = (u, y, v, color = []) => [
      x + cos * u + sin * v * length, y - .2, z - sin * u + cos * v * length, ...color
    ];
    const dark = scale(paint, .57);
    const belt = v => .92 + lift - .033 * v - .12 * Math.max(0, (v - 1.42) / .91) ** 2;
    const taper = v => Math.max(0, (Math.abs(v) - 1.74) / .59) ** 3;
    const width = v => .928 - .268 * taper(v);
    const sill = .184 + lift * .35;
    const setback = y => .11 * Math.max(0, (.425 - y) / (.425 - sill)) ** 2;
    const bumper = (u, y, end) => end * (2.33 + .076 * (1 - (u / .66) ** 2) - setback(y));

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

    // Sample each arch around the curvature of the tyre shoulder. A small
    // reverse curve under the belt gives a crisp line above the doors.
    const stations = [-2.33, -2.303, -2.255, -2.19, -2.08, -1.95];
    for (const axle of [-1.38, 1.38]) {
      stations.push(axle - .408);
      for (let i = 0; i <= 14; i++) stations.push(axle - .382 * Math.cos(i * Math.PI / 14));
      stations.push(axle + .408);
      if (axle < 0) stations.push(-.8, -.25, .48, .8);
    }
    stations.push(1.95, 2.08, 2.19, 2.255, 2.303, 2.33);
    for (const side of signs) {
      const shell = stations.map(v => {
        const w = width(v), h = belt(v);
        const dz = Math.abs(v) - 1.38;
        const bottom = Math.abs(dz) <= .383 ? .334 + Math.sqrt(Math.max(0, .382 ** 2 - dz ** 2)) :
          sill + .107 * Math.max(0, (Math.abs(v) - 1.8) / .53) * (1 - taper(v));
        const pt = (u, y) => p(side * u, y,
          v + Math.sign(v) * taper(v) * (.076 * (1 - (u / w) ** 2) - setback(y)));
        const centre = Math.max(0, 1 - Math.abs(v / 1.05));
        const flare = .022 * Math.max(0, 1 - Math.abs(dz / .47));
        return [
          pt(w - .046 + flare, bottom),
          pt(w - .014 + flare, bottom + .033),
          pt(w - .006 + flare - centre * .027, bottom + .058),
          pt(w - .019 * centre + .55 * flare, bottom + (h - bottom) * .52),
          pt(w, h - .128),
          pt(w - .008, h - .092),
          pt(w - .034, h - .044),
          pt(w - .086, h - .008),
          pt(w - .145, h + .014),
          pt(w * .61, h + .027),
          pt(0, h + .041)
        ];
      });
      loft(shell, (i, j) => j === 1 || (crossover && j === 2) ? [crossover ? trim : dark, 0] :
        [paint, enamel], [-side * cos, 0, side * sin]);

      // Tyre tread, sidewall, recessed brake rotor and split alloy spokes.
      for (const axle of [-1.38, 1.38]) {
        const ring = (i, r, u) => {
          const a = i * tau / 32;
          return p(side * u, .334 + r * Math.cos(a), axle + r * Math.sin(a) / length);
        };
        for (let i = 0; i < 32; i++) {
          const band = (color, r, u, r2, u2, material = 0) =>
            face(color, material, ring(i, r, u), ring(i + 1, r, u), ring(i + 1, r2, u2), ring(i, r2, u2));
          band(trim, .334, .66, .334, .867);
          band(rubber, .334, .867, .312, .895);
          band(rubber, .312, .895, .266, .904);
          band(trim, .266, .904, .218, .894);
          band(alloy, .218, .894, .198, .895, metal);
          band(trim, .198, .895, .173, .864);
          face([74, 77, 78], metal, ring(i, .174, .864), ring(i + 1, .174, .864), ring(0, 0, .864));
          if (i < 8 || i >= 24) face([12, 12, 14], 0,
            ring(i, .414, .853), ring(i + 1, .414, .853), ring(0, 0, .853));
        }
        const count = crossover ? 5 : 7;
        for (let i = 0; i < count; i++) {
          const k = i * 32 / count;
          for (const sign of signs) {
            face(alloy, metal, ring(k - .5, .045, .916), ring(k + .79 * sign - .22, .2, .898),
              ring(k + .79 * sign + .22, .2, .898), ring(k + .5, .045, .916));
          }
          face([132, 138, 141], metal, ring(0, 0, .923), ring(k - 16 / count, .057, .917), ring(k + 16 / count, .057, .917));
        }
      }
      // Door reveals follow the narrowing rocker panels below the handles.
      for (const v of [-.83, -.085]) {
        const h = belt(v);
        beam(alloy, p(.93 * side, h - .159, v), p(.93 * side, h - .159, v + .149), .019, .025, metal);
        const a = p(.932 * side, h - .113, v - .063);
        const b = p(.933 * side, .46, v - .082);
        beam(dark, a, b, .009);
        beam(dark, b, p(.926 * side, sill + .088, v - .064), .009);
      }
      beam(trim, p(.927 * side, sill + .056, -.975), p(.927 * side, sill + .056, .975), .023, .041);
      beam(alloy, p(.94 * side, sill + .078, -.917), p(.94 * side, sill + .078, .917), .009, .011, metal);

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
    face(trim, 0, p(-.71, sill, -2.05), p(.71, sill, -2.05), p(.71, sill, 2.05), p(-.71, sill, 2.05));

    // Roof station, corresponding waist station, height and half-width.
    // Different rear overhangs, pillars and rooflines distinguish the two
    // silhouettes. The black B-pillar is part of the glazing, not a box.
    const roof = crossover ? 1.635 : 1.456;
    const back = crossover ? -2.136 : -1.78;
    const cabin = [
      [back, back, belt(back) + .073, .806],
      [crossover ? -1.99 : -1.5, back + .13, crossover ? roof - .3 : roof - .241, .757],
      [crossover ? -1.829 : -1.16, back + .315, roof - .115, .692],
      [crossover ? -1.581 : -1.01, back + .552, roof - .079, .679],
      [crossover ? -1.514 : -.84, back + .612, roof - .043, .67],
      [-.66, -.66, roof - .013, .667],
      [-.274, -.195, roof, .665],
      [-.168, -.101, roof - .003, .666],
      [.079, .24, roof - .019, .668],
      [.249, .57, roof - .053, .677],
      [.376, .845, roof - .108, .681],
      [.662, .993, roof - (crossover ? .331 : .276), .726],
      [1.093, 1.093, belt(1.093) + .073, .806]
    ];
    for (const s of signs) {
      const windows = [], top = [];
      for (const [v, foot, h, w] of cabin) {
        const base = belt(foot) - .015;
        const at = (t, inset) => p(s * (.854 + (w - .854) * t + inset),
          base + (h - base - .061) * t, foot + t * (v - foot));
        windows.push([at(0, 0), at(.039, .004), at(.54, .012), at(.9, .008), at(1, 0)]);
        const slope = Math.max(0, Math.abs(v + .28) - .63) * .042;
        const cap = (u, y) => p(s * (w - u), h - y, v + Math.sign(v) * slope * u / w);
        top.push([at(1, 0), cap(.043, .024), cap(.079, .016), cap(w * .54, .004), cap(w, 0)]);
      }
      loft(windows, (i, j) => {
        if (j === 1) return [alloy, metal];
        if (j === 4 || i <= (crossover ? 2 : 3) || i === 12) return [paint, enamel];
        if (i === 7 || (crossover && i === 4)) return [trim, 0];
        return [[20, 31, 39], glass];
      });
      loft(top, (i, j) => {
        if (j > 2 && (i < 3 || i > 10)) return [[28, 41, 54], glass];
        if (j > 2 && i >= 6 && i <= 9 && !crossover) return [[17, 22, 28], glass];
        return [paint, enamel];
      }, [-s * cos, 0, s * sin]);
      for (const row of [top[0], top.at(-1)]) {
        for (let j = 1; j < row.length; j++) {
          const down = p => [p[0], p[1] - .095, p[2]];
          face(trim, 0, row[j - 1], row[j], down(row[j]), down(row[j - 1]));
        }
      }
      if (crossover) {
        beam(paint, p(s * .674, roof - .128, -1.86), p(0, roof - .104, -1.88), .205, .032, enamel);
        for (let j = 4; j < 10; j++) {
          const rail = ([v,, h]) => p(s * .55, h + .019, v);
          beam(alloy, rail(cabin[j - 1]), rail(cabin[j]), .032, .042, metal);
        }
      }
    }

    // Wrap the grille, bumper, light housings and reflectors across the
    // same bowed end surface as the hood.
    for (const end of signs) {
      const front = end > 0;
      const h = belt(end * 2.33);
      for (const s of signs) {
        const at = (u, y, d = 0) => p(s * u, y, bumper(u, y, end) + d * end);
        const strip = (color, y, y2, a, b, d, material = enamel) => {
          for (let j = 0; j < 4; j++) {
            const lo = j / 4, hi = (j + 1) / 4;
            face(color, material, at(a * lo, y, d), at(a * hi, y, d), at(b * hi, y2, d), at(b * lo, y2, d));
          }
        };
        strip(crossover ? trim : dark, sill, sill + .033, .614, .646, 0, 0);
        strip(crossover ? trim : paint, sill + .033, sill + .058, .646, .654, 0);
        const mid = sill + (h - sill) * .52;
        strip(paint, sill + .058, mid, .654, .66, 0);
        strip(paint, mid, h - .128, .66, .66, 0);
        strip(paint, h - .128, h - .092, .66, .652, 0);
        strip(paint, h - .092, h - .044, .652, .626, 0);
        strip(paint, h - .044, h - .008, .626, .574, 0);
        strip(paint, h - .008, h + .014, .574, .515, 0);
        strip(paint, h + .014, h + .027, .515, .4026, 0);
        face(paint, enamel, at(0, h + .027), at(.4026, h + .027), at(0, h + .041));
        if (front) {
          strip(trim, .302, h - .105, .449, .359, .009, 0);
          strip(alloy, h - .124, h - .096, .374, .392, .015, metal);
          for (let i = 0; i < 5; i++) {
            const y = .334 + i * (h - .47) / 5;
            strip([69, 76, 82], y, y + .009, .413 - i * .012, .413 - i * .012, .014, metal);
          }
          face(trim, 0, at(.49, .315, .012), at(.622, .315, .012), at(.64, .46, .018), at(.516, .414, .018));
        } else {
          strip(dark, h - .341, h - .134, .28, .36, .012);
          strip(alloy, h - .152, h - .132, .366, .39, .018, metal);
          strip(trim, sill + .041, .317, .635, .581, .013, 0);
          strip(dark, .41, .431, .57, .601, .014);
          face([163, 19, 26], metal, at(.44, .372, .017), at(.613, .371, .017),
            at(.63, .407, .017), at(.489, .401, .017));
        }
        const y = front ? .417 : h - .237;
        strip([214, 217, 210], y - .071, y + .071, .148, .148, .032, 0);
        const lens = front ? [114, 138, 154] : [143, 16, 18];
        const led = front ? [239, 242, 242] : [241, 39, 30];
        let last = [at(.369, h - .189, .012), at(.349, h - .11, .015), at(.343, h - .086, .015)];
        for (const d of [0, .035, .08, .15, .23, .36]) {
          const v = end * (2.33 - d);
          const x = width(v), level = belt(v);
          const side = (u, height) => p(s * (x + u), level - height, v + end * .014);
          const row = [side(.004, (front ? .173 : .202) - .262 * d),
            side(.003, .108 - .097 * d), side(-.014, .076 - .076 * d)];
          face(lens, metal, last[0], row[0], row[1], last[1]);
          face(led, metal, last[1], row[1], row[2], last[2]);
          last = row;
        }
      }
    }
  }

  // Keep the entrance view and curb ramps clear. Park at the sides and rear.
  car(19.36, -4.36, -Math.PI / 2 + .016, [168, 178, 181], true, .98);
  car(-19.36, 1.45, -Math.PI / 2 + .025, [53, 77, 100]);
  car(-5.91, -16.68, .019, [183, 181, 174], true);
  car(8.96, -16.55, Math.PI - .027, [76, 80, 86], false, .98);
}
