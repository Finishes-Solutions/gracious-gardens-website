// Illustrative elevations based on the courtyard, drive, exterior and aerial views.
// Coordinates are in metres. The stairs face ±Z, with the pedestrian axis at X=0.
export function buildApartments({ box, beam, face, random, scale }) {
  const siding = 1, glass = 2, shingle = 3, timber = 6, concrete = 7, masonry = 9, metal = 11, lamp = 12;
  const slate = [91, 91, 96], lap = [123, 122, 121], stucco = [195, 191, 181];
  const brick = [99, 95, 93], stone = [133, 126, 117], cast = [178, 173, 163];
  const white = [239, 236, 222], joint = [149, 144, 138], casing = [77, 73, 69];
  const cedar = [179, 107, 60], roof = [102, 96, 92], fascia = [73, 70, 68];
  const steel = [47, 44, 41], zinc = [107, 104, 101], glow = [255, 226, 169];
  const sides = [-1, 1];

  // Draw in local elevation coordinates, with positive depth pointing outwards.
  // Inset glass and proud sash rails cast different shadows as the camera moves.
  function windowAt(x, y, z, side, single = false, short = false) {
    const w = single ? 0.73 : 1.46;
    const h = short ? 1.12 : 1.72;
    const offset = Math.sign(side ? x : z);
    function pane(color, u, v, depth, width, height, thickness, material = 0) {
      if (side) box(color, x + offset * depth, y + v, z + u, thickness, height, width, material);
      else box(color, x + u, y + v, z + offset * depth, width, height, thickness, material);
    }

    // The glass tint also seeds the lighting shader for the entire opening.
    const tint = scale([74, 93, 102], 0.66 + random() * 0.6);
    pane(casing, 0, 0, 0.021, w + 0.16, h + 0.16, 0.055);
    pane(tint, 0, 0, 0.057, w, h, 0.022, glass);
    for (const sign of sides) {
      pane(white, sign * (w - 0.053) / 2, 0, 0.085, 0.053, h, 0.066);
      pane(white, 0, sign * (h - 0.055) / 2, 0.085, w - 0.106, 0.055, 0.065);
      pane(casing, sign * (w + 0.081) / 2, 0, 0.069, 0.08, h + 0.16, 0.089);
    }
    pane(fascia, 0, h / 2 + 0.055, 0.093, w + 0.19, 0.064, 0.1, metal);
    pane(stone, 0, -h / 2 - 0.044, 0.095, w + 0.23, 0.098, 0.215);
    if (!single) pane(white, 0, 0, 0.093, 0.083, h - 0.12, 0.078);
    if (!short) pane(white, 0, 0.03, 0.112, w - 0.11, 0.047, 0.06);
  }

  function gable(x, back, front, half, y, color) {
    const tip = y + half * 0.42;
    const s = Math.sign(front);
    if (color) {
      const z = front - s * 0.39;
      face(color, siding, [x - half, y - 0.135, z], [x + half, y - 0.135, z], [x, tip - 0.06, z]);
    }
    for (const sign of sides) {
      const end = x + half * sign;
      face(roof, shingle, [x, tip, back], [end, y, back], [end, y, front], [x, tip, front]);
      face(casing, 0, [x, tip - 0.13, back], [end, y - 0.13, back], [end, y - 0.13, front], [x, tip - 0.13, front]);
      beam(fascia, [x, tip - 0.09, front], [end, y - 0.09, front], 0.16, 0.12);
      beam(steel, [x, tip, front + 0.04 * s], [end, y, front + 0.04 * s], 0.04, 0.13, metal);
      beam(fascia, [end, y - 0.07, front], [end, y - 0.07, back], 0.1, 0.17);
    }
    beam(roof, [x, tip, back], [x, tip, front], 0.115, 0.059, shingle);
  }

  // Small gabled enclosures that flank the stair in the drive rendering.
  function enclosure(s, t) {
    const x = s * 5.94;
    box(cast, x, 0, t * 7.64, 2.055, 0.15, 1.42, concrete);
    box(cast, s * 3.32, -0.04, t * 7.765, 3.23, 0.105, 1.38, concrete);
    box(slate, x, 1.3, t * 7.64, 2.01, 2.55, 1.38, siding);
    for (const sign of sides) box(casing, x + sign * 0.986, 1.31, t * 8.32, 0.085, 2.53, 0.09);
    box(steel, x - s * 1.01, 1.15, t * 7.7, 0.044, 2.2, 1.06);
    box(joint, x - s * 1.04, 1.126, t * 7.7, 0.04, 2.09, 0.95);
    box(steel, x - s * 1.086, 1.02, t * 8.03, 0.085, 0.09, 0.06, metal);
    gable(x, t * 6.92, t * 8.72, 1.19, 2.6, slate);
  }

  function downspout(x, t) {
    const z = t * 7.91;
    const edge = Math.sign(x) * 11.545;
    box(zinc, edge, 9.56, 5.92 * t, 0.135, 0.094, 4.64, metal);
    const path = [
      [edge, 9.56, t * 8.17], [x, 9.38, t * 8.17], [x, 9.14, z],
      [x, 0.3, z], [x, 0.125, z + t * 0.16], [x, 0.125, z + t * 0.37]
    ];
    for (let n = 1; n < path.length; n++) beam(zinc, path[n - 1], path[n], 0.092, 0.079, metal);
    for (const y of [0.55, 3.26, 6.52, 8.96]) box(casing, x, y, z, 0.109, 0.058, 0.099, metal);
  }

  // The hip covers the two apartment wings. Each projecting gable intersects
  // its sloping plane so the valleys remain closed from every camera angle.
  box(fascia, 0, 9.535, 0, 23.18, 0.15, 15.08);
  for (const s of sides) {
    const a = [11.62 * s, 9.65, 7.62], b = [11.62 * s, 9.65, -7.62];
    const ridge = [4 * s, 12.64, 0];
    face(roof, shingle, a, b, ridge);
    face(roof, shingle, [-11.62, 9.65, s * 7.62], [11.62, 9.65, s * 7.62], [4, 12.64, 0], [-4, 12.64, 0]);
    beam(roof, a, ridge, 0.15, 0.07, shingle);
    beam(roof, b, ridge, 0.15, 0.07, shingle);
    box(steel, 11.6 * s, 9.608, 0, 0.12, 0.12, 15.25, metal);
    box(steel, 0, 9.608, 7.58 * s, 23.23, 0.12, 0.12, metal);
    box(zinc, 11.62 * s, 9.63, 0, 0.131, 0.034, 15.25, metal);
    box(zinc, 0, 9.63, 7.6 * s, 23.23, 0.034, 0.131, metal);
  }
  box(roof, 0, 12.65, 0, 8, 0.08, 0.16, shingle);

  for (const s of sides) {
    // Shear walls and masonry skirt, articulated with a projecting cap.
    box(stucco, s * 6.4, 6.36, 0, 9.4, 6.32, 14);
    box(brick, s * 6.4, 1.62, 0, 9.4, 3.16, 14, masonry);
    box(stone, s * 6.4, 3.2, 0, 9.48, 0.093, 14.12, masonry);
    box(cast, s * 6.4, 0.025, 0, 9.49, 0.215, 14.08, concrete);
    box(joint, s * 11.106, 6.39, 0, 0.022, 0.024, 14);
    for (const z of [-4.5, -1.49, 1.49, 4.5]) box(joint, s * 11.11, 6.38, z, 0.023, 6.28, 0.018);
    box(lap, s * 11.087, 4.83, 0, 0.095, 9.37, 3.04, siding);
    for (let i = 0; i < 3; i++) windowAt(s * 11.135, 1.63 + 3.2 * i, 0, true);
    for (const t of sides) {
      // Vertical and horizontal reveals between stucco panels.
      box(joint, s * 4.62, 6.39, t * 7.004, 5.72, 0.024, 0.018);
      for (let n = 0; n < 4; n++) {
        box(joint, s * (1.75 + 1.43 * n), 6.38, t * 7.002, 0.02, 6.26, 0.018);
      }
      // Protruding siding tower with a deeper, dark masonry ground floor.
      box(brick, s * 9.34, 1.62, t * 6.22, 3.64, 3.16, 3.26, masonry);
      box(slate, s * 9.34, 6.35, t * 6.22, 3.64, 6.3, 3.26, siding);
      box(stone, s * 9.34, 3.2, t * 6.22, 3.74, 0.108, 3.38, masonry);
      box(cast, s * 9.34, 0.026, t * 6.22, 3.7, 0.22, 3.34, concrete);
      box(lap, s * 11.125, 4.81, t * 3.055, 0.072, 3.08, 3.1, siding);
      box(fascia, s * 11.15, 6.35, t * 3.055, 0.095, 0.065, 3.12);
      for (const x of [7.545, 11.1]) box(casing, s * x, 6.35, t * 7.852, 0.104, 6.34, 0.105);
      downspout(s * 11.047, t);
      gable(s * 9.34, t * 3.64, t * 8.24, 2.135, 9.62, slate);
      enclosure(s, t);
      for (let floor = 0; floor < 3; floor++) {
        const y = 1.63 + floor * 3.2;
        windowAt(s * 3.09, y, t * 7, false);
        if (floor > 0) windowAt(s * 5.94, y, t * 7, false, true, true);
        windowAt(s * 9.34, y, t * 7.85, false);
        windowAt(s * 11.16, y, t * 6.13, true);
        windowAt(s * (floor === 1 ? 11.161 : 11.1), y, t * 3.05, true, floor === 2);
        // Entry doors recessed into the breezeway.
        box(steel, s * 1.684, y - 0.46, t * 1.73, 0.094, 2.31, 1.15);
        box(casing, s * 1.62, y - 0.45, t * 1.73, 0.054, 2.2, 0.994);
        box(zinc, s * 1.57, y - 0.54, t * 2.06, 0.069, 0.14, 0.061, metal);
      }
    }
  }

  // Central pedestrian passage and upper galleries crossing between stairs.
  box(cast, 0, -0.035, 0, 3.4, 0.1, 16.84, concrete);
  for (let i = 1; i <= 2; i++) box(stone, 0, i * 3.2 - 0.076, 0, 3.42, 0.15, 5.87, concrete);
  for (const s of sides) {
    for (const t of sides) {
      const x = t * 1.5;
      box(stone, x, 3.18, s * 8.18, 0.44, 6.56, 0.44, masonry);
      box(cast, x, 6.46, s * 8.18, 0.49, 0.095, 0.49, concrete);
      box(cedar, x, 8.01, s * 8.18, 0.23, 3.15, 0.23, timber);
      box(steel, x, 6.57, s * 8.18, 0.25, 0.13, 0.25, metal);
      beam(cedar, [x, 8.72, s * 8.18], [t * 0.92, 9.34, s * 8.18], 0.14, 0.14, timber);
      beam(cedar, [x, 8.72, s * 8.18], [x, 9.34, s * 7.56], 0.14, 0.14, timber);
      beam(cedar, [t * 1.75, 9.4, s * 8.18], [0, 10.16, s * 8.18], 0.16, 0.18, timber);
      beam(cedar, [t * 0.2, 9.27, s * 8.18], [t * 0.75, 9.78, s * 8.18], 0.097, 0.1, timber);
      box(cedar, t * 0.75, 9.52, s * 8.18, 0.105, 0.56, 0.12, timber);
      box(cedar, x, 9.31, s * 7, 0.22, 0.22, 2.66, timber);
      for (const y of [2.32, 5.52]) {
        box(steel, x, y, s * 8.409, 0.19, 0.34, 0.067, metal);
        box(glow, x, y, s * 8.46, 0.135, 0.245, 0.048, lamp);
        box(steel, x, y + 0.129, s * 8.46, 0.18, 0.075, 0.131, metal);
      }
    }
    box(cedar, 0, 9.31, s * 8.18, 3.2, 0.19, 0.22, timber);
    box(cedar, 0, 9.76, s * 8.18, 0.134, 0.82, 0.155, timber);
    box(glow, 0, 9.17, s * 8.17, 0.24, 0.071, 0.18, lamp);
    gable(0, s * 3.77, s * 8.7, 2.07, 9.55);
    for (let floor = 1; floor <= 2; floor++) {
      const y = floor * 3.2;
      box(stone, 0, y - 0.175, s * 7.59, 3.45, 0.36, 1.68, masonry);
      box(cast, 0, y - 0.056, s * 7.59, 3.52, 0.115, 1.76, concrete);
      box(steel, 0, y + 1, s * 8.31, 3, 0.056, 0.067, metal);
      box(steel, 0, y + 0.125, s * 8.31, 3, 0.052, 0.052, metal);
      for (let i = -8; i <= 8; i++) box(steel, i * 0.149, y + 0.544, s * 8.31, 0.033, 0.924, 0.033, metal);

      // A level passage alongside the switchback connects the external
      // landing to the entry doors on both sides of the breezeway.
      box(stone, 1.15, y - 0.08, s * 4.85, 1.1, 0.16, 3.84, concrete);
      box(steel, 0.63, y + 1, s * 4.85, 0.061, 0.065, 3.84, metal);
      box(steel, 0.63, y + 0.125, s * 4.85, 0.053, 0.053, 3.84, metal);
      for (let n = 0; n < 25; n++) box(steel, 0.63, y + 0.51, s * (2.93 + n * 0.16), 0.034, 0.98, 0.034, metal);
      const spine = -0.55;
      box(stone, spine, y - 1.68, s * 3.62, 2.3, 0.165, 1.4, concrete);
      // Guards across the short edges of the gallery and half landing.
      for (const height of [y, y - 1.6]) {
        box(steel, spine, height + 1, s * 2.92, 2.3, 0.062, 0.06, metal);
        for (let n = -7; n <= 7; n++) box(steel, spine + n * 0.147, height + 0.484, s * 2.92, 0.029, 1.03, 0.029, metal);
      }
      for (const t of sides) {
        const rise = 1.6 / 9;
        const base = y - 1.6 - (t === 1 ? 0 : 1.6);
        const start = t === 1 ? 4.32 : 6.75;
        for (let i = 0; i < 9; i++) {
          const z = s * (start + t * (i + 0.5) * 0.27);
          const h = base + (i + 1) * rise;
          box(cast, spine + t * 0.588, h - 0.047, z, 1.065, 0.094, 0.29, concrete);
          box(steel, spine + t * 0.085, h + 0.454, z, 0.034, 0.935, 0.034, metal);
          if (i % 4 === 0) box(steel, spine + t * 1.075, h + 0.454, z, 0.046, 0.935, 0.046, metal);
        }
        const run = (x, height, width, depth) => beam(steel,
          [spine + x * t, base + height, s * start], [spine + x * t, base + height + 1.6, s * (start + t * 2.43)],
          width, depth, metal);
        run(0.085, 1.015, 0.057, 0.065);
        run(0.2, -0.14, 0.096, 0.175);
        run(1.03, -0.14, 0.096, 0.175);
        run(1.075, 1.015, 0.056, 0.057);
        box(steel, t * 1.46, y + 1, s * 7.48, 0.059, 0.055, 1.62, metal);
        box(steel, t * 1.46, y + 0.48, s * 6.723, 0.069, 1.04, 0.069, metal);
        for (let i = 0; i < 8; i++) box(steel, t * 1.46, y + 0.475, s * (6.86 + i * 0.15), 0.031, 1, 0.031, metal);
      }
    }
  }
}
