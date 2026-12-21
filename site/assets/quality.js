// Desktop renders at two samples per CSS axis, including on a 1x monitor.
// Bound large canvases by total pixels, not by a small fixed width. A full
// screen 4K view fits, while a banner can spend more of the budget on width.
export const desktop = typeof matchMedia !== 'undefined' &&
  matchMedia('(any-pointer: fine)').matches &&
  !(navigator.deviceMemory && navigator.deviceMemory < 4);
export const detailed = desktop && !navigator.connection?.saveData;
export const filtering = desktop ? 8 : 4;

export function renderSize(width, height, maxDimension, high = desktop, dpr = devicePixelRatio) {
  const budget = high ? 4096 * 2160 : 2100 * 1600;
  const density = Math.min(high ? 2 : Math.min(2, Math.max(1,dpr)),
    Math.sqrt(budget / (width * height)), maxDimension / Math.max(width, height));
  return [Math.max(1,Math.floor(width*density)),Math.max(1,Math.floor(height*density))];
}

// The exterior tour and building map use different WebGL contexts. Share
// their decoded scans and keep the original procedural finish on failure.
const sources = new Map();
export function loadMap(name) {
  if (!sources.has(name)) {
    const image = new Image();
    image.src = '/assets/materials/' + name + (name==='daylight' ? '.png' : '.webp');
    sources.set(name, image.decode().then(() => image, () => null));
  }
  return sources.get(name);
}

export async function outdoorMaps() {
  const names = ['roof','roof-normal','brick','brick-normal','turf','asphalt','plaster'];
  return Object.fromEntries(await Promise.all(names.map(async name => [name,await loadMap(name)])));
}
