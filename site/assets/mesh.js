// All dimensions in metres. Each face contributes position, normal, colour and material.
export function makeMesh(...builders) {
  const vertices = [];
  let seed = 13;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
  const scale = (a, n) => a.map(v => v * n);
  const unit = a => scale(a, 1 / Math.hypot(...a));
  function face(color, material, a, b, c, d) {
    const normal = unit(cross(subtract(b, a), subtract(c, a)));
    // Foliage optionally carries texture coordinates instead of a uniform colour.
    const add = p => vertices.push(p[0], p[1], p[2], ...(p[6] || normal), p[3] ?? color[0], p[4] ?? color[1], p[5] ?? color[2], material);
    add(a);
    add(b);
    add(c);
    if (d) {
      add(c);
      add(d);
      add(a);
    }
  }

  // Build a rectangular section along a pair of points. The same primitive
  // describes everything from the piers and trim to the inclined stair rails.
  function beam(color, a, b, width, depth = width, material = 0) {
    const axis = unit(subtract(b, a));
    const right = unit(cross(axis, Math.abs(axis[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]));
    const up = cross(right, axis);
    const corner = (p, x, y) => p.map((v, i) => v + (right[i] * width * x + up[i] * depth * y) / 2);
    const [start, end] = [a, b].map(p => [corner(p, -1, -1), corner(p, 1, -1), corner(p, 1, 1), corner(p, -1, 1)]);
    face(color, material, ...start);
    face(color, material, ...end);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(color, material, start[i], end[i], end[j], start[j]);
    }
  }
  function box(color, x, y, z, w, h, d, material) {
    beam(color, [x, y - h / 2, z], [x, y + h / 2, z], w, d, material);
  }

  const parts = [];
  for (const build of builders) {
    const start = vertices.length / 10;
    build({ box, beam, face, random, scale });
    parts.push({start, count:vertices.length / 10 - start});
  }
  return {vertices:new Float32Array(vertices), parts};
}
