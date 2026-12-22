// Drawing references in Gracious Gardens Apartment Plans (reference compilation).
// PP. 7, 11, 16 show rentable areas. PP. 8–9, 12–13 and 17–18 locate
// layouts. ADD-4 (p. 4) determines the apartment numbers, including the
// missing 414. Do not infer a rentable unit from an unnumbered position.
export const layouts = {
  A: { beds: 1, baths: 1, area: 545, sheet: 19 },
  B: { beds: 2, baths: 2, area: 812, sheet: 21 },
  C: { beds: 3, baths: 3, area: 1303, sheet: 23 },
  'A-accessible': { beds: 1, baths: 1, area: 549, sheet: 20 },
  'B-accessible': { beds: 2, baths: 2, area: 812, sheet: 22 },
  'C-accessible': { beds: 3, baths: 3, area: 1302, sheet: 24 },
};
export const buildings = [1,2,1,3,2,1,2,2,1,1].map((type, i) => ({
  id: i + 1, type, sheets: type === 1 ? 'A1-001 / A1-002' : type === 2 ? 'A2-001 / A2-002' : 'A3-001 / A3-002',
}));

export function floorUnits(building, level) {
  const { type } = buildings[building - 1];
  const hasC = level > 1 || type === 3;
  const units = [];
  // The north-east pair of bays becomes a single C on upper floors and
  // on all three levels of Type 3. The sheet's top points east on the plat.
  for (let slot = 1; slot <= 8; slot++) {
    if (hasC && slot === 4) continue;
    const letter = hasC && slot === 2 ? 'C' : [1, 2, 7, 8].includes(slot) ? 'B' : 'A';
    const accessible = level === 1 && (
      (type === 2 && [5,7].includes(slot)) || (type === 3 && [2,6,8].includes(slot))
    );
    const code = letter + (accessible ? '-accessible' : '');
    const col = slot <= 4 ? 1 : -1;
    const row = slot % 2 ? 1 : -1;
    const x = col * ({ A: 3.28, B: 10.59, C: 7.22 })[letter];
    const z = row * ({ A: 6.4, B: 7.06, C: 6.52 })[letter];
    units.push({ number: building * 100 + level * 10 + slot, building, level, slot, code,
      letter, accessible, ...layouts[code], x, z, col, row });
  }
  return units;
}

export const apartments = buildings.flatMap(({ id }) => [1,2,3].flatMap(level => floorUnits(id, level)));
