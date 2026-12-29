// All dimensions in metres. Each face contributes position, normal, colour and material.
export function makeMesh(...builders) {
  // Write directly in GPU format. The two triangles of a quad share two
  // vertices, but adjacent faces keep independent normals and finishes.
  const stride = 10;
  let vertices = new Float32Array(131072 * stride);
  let indices = new Uint32Array(196608);
  let cursor = 0, count = 0;
  function grow(buffer) {
    const larger = new buffer.constructor(buffer.length * 2);
    larger.set(buffer);
    return larger;
  }
  let seed = 13;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
  const scale = (a, n) => a.map(v => v * n);
  const unit = a => scale(a, 1 / Math.hypot(...a));
  function add(p, normal, color, material) {
    const n = p[6] || normal;
    vertices[cursor++] = p[0];
    vertices[cursor++] = p[1];
    vertices[cursor++] = p[2];
    vertices[cursor++] = n[0];
    vertices[cursor++] = n[1];
    vertices[cursor++] = n[2];
    // Foliage optionally carries texture coordinates instead of a uniform colour.
    vertices[cursor++] = p[3] ?? color[0];
    vertices[cursor++] = p[4] ?? color[1];
    vertices[cursor++] = p[5] ?? color[2];
    vertices[cursor++] = material;
  }
  function face(color, material, a, b, c, d) {
    if (cursor + 4 * stride > vertices.length) vertices = grow(vertices);
    if (count + 6 > indices.length) indices = grow(indices);
    const start = cursor / stride;
    const normal = unit(cross(subtract(b, a), subtract(c, a)));
    add(a, normal, color, material);
    add(b, normal, color, material);
    add(c, normal, color, material);
    indices[count++] = start;
    indices[count++] = start + 1;
    indices[count++] = start + 2;
    if (d) {
      add(d, normal, color, material);
      indices[count++] = start + 2;
      indices[count++] = start + 3;
      indices[count++] = start;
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
    const start = count;
    build({ box, beam, face, random, scale });
    parts.push({start, count:count - start});
  }
  return {vertices:vertices.subarray(0,cursor), indices:indices.subarray(0,count), parts};
}
