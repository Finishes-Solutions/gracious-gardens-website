import { makeMesh } from './mesh.js?v=4';
import { buildApartments } from './building.js?v=4';
import { buildLandscape } from './landscape.js?v=4';
import { buildVehicles } from './vehicles.js?v=4';
import { renderer } from './render.js?v=4';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

function mount(root) {
  const canvas = document.createElement('canvas');
  let render;
  try {
    render = renderer(canvas, makeMesh(buildApartments, buildLandscape, buildVehicles));
  } catch (error) {
    // The browser may expose WebGL but fail to compile shaders on this device.
    console.warn('Using the architectural rendering instead of the 3D viewer.', error);
    return;
  }
  if (!render) return;

  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Illustrative 3D view of a three-story apartment building with an open timber stairway');
  const controls = document.querySelector('#tour-tools').content.firstElementChild.cloneNode(true);
  const play = controls.querySelector('.play-tour');
  const progress = controls.querySelector('.tour-progress');
  const lights = controls.querySelectorAll('.lighting button');
  const expand = controls.querySelector('.expand-view');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const home = { angle: .55, elevation: .19, distance: 34 };
  const view = { ...home, dusk: 0 };
  const target = { ...view };
  const duration = 20000;
  let flight, pointer, manual = false;
  let frame = 0, lastTime = 0;
  let inView = false;
  const events = new AbortController();
  const { signal } = events;

  function redraw() {
    if (!frame && !document.hidden && inView) frame = requestAnimationFrame(draw);
  }

  function updatePlayButton() {
    const playing = flight && !flight.paused;
    progress.hidden = !flight;
    if (!flight) progress.style.transform = '';
    play.setAttribute('aria-pressed', String(!!playing));
    play.querySelector('span').textContent = playing ? 'Pause tour' : flight ? 'Resume tour' : 'Play tour';
  }

  // One lap, from a pass by the entrance through a higher view of the
  // grounds, descending to the lanterns at the front of the building.
  function fly(dt) {
    flight.elapsed += dt;
    const t = Math.min(1, flight.elapsed / duration);
    progress.style.transform = `scaleX(${t})`;
    const from = flight.start;
    const approach = smooth(Math.min(1, t * 6));
    const rise = Math.sin(Math.PI * clamp((t - .18) / .68, 0, 1)) ** 2;
    target.angle = from.angle - 2 * Math.PI * smooth(t);
    target.elevation = mix(from.elevation, -.054 + .55 * rise, approach);
    target.distance = mix(from.distance, 31.5 + 7 * rise, approach);
    const light = mix(from.dusk, flight.light, smooth(Math.min(1, t * 20)));
    target.dusk = mix(light, 1 - flight.light, smooth(clamp((t - .40) / .52, 0, 1)));
    if (t === 1) {
      flight = null;
      updatePlayButton();
    }
  }

  function draw(time) {
    frame = 0;
    const dt = clamp(time - lastTime, 0, 100);
    lastTime = time;
    const playing = flight && !flight.paused;
    if (playing) fly(dt);
    let moving = false;
    for (const key of Object.keys(view)) {
      const decay = key === 'dusk' ? 260 : pointer ? 36 : 120;
      if (playing || motion.matches || Math.abs(target[key] - view[key]) < .001) {
        view[key] = target[key];
      } else {
        view[key] = mix(view[key], target[key], 1 - Math.exp(-dt / decay));
        moving = true;
      }
    }
    const selected = Math.round(target.dusk);
    if (lights[selected].getAttribute('aria-pressed') !== 'true') {
      lights.forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)));
    }
    // Pull back on narrow screens without moving the camera below the pavement.
    const distance = view.distance * clamp(1.22 * canvas.height / canvas.width, 1, 1.22);
    render(view.angle, Math.max(view.elevation, -3.2 / distance), distance, view.dusk);
    if (moving || (flight && !flight.paused)) redraw();
  }

  function takeControl() {
    manual = true;
    if (flight) {
      flight = null;
      target.dusk = Math.round(view.dusk);
      updatePlayButton();
    }
    redraw();
  }

  function rotate(delta) {
    takeControl();
    target.angle += delta;
  }

  controls.querySelector('.orbit-left').addEventListener('click', () => rotate(Math.PI / 4));
  controls.querySelector('.orbit-right').addEventListener('click', () => rotate(-Math.PI / 4));
  controls.querySelector('.orbit-reset').addEventListener('click', () => {
    takeControl();
    const delta = home.angle - view.angle;
    Object.assign(target, home, { angle: view.angle + Math.atan2(Math.sin(delta), Math.cos(delta)) });
  });
  lights.forEach((button, i) => button.addEventListener('click', () => {
    takeControl();
    target.dusk = i;
  }));
  play.addEventListener('click', () => {
    manual = true;
    if (flight) flight.paused = !flight.paused;
    else flight = { start: { ...view }, light: Math.round(target.dusk), elapsed: 0, paused: false };
    lastTime = performance.now();
    updatePlayButton();
    redraw();
  });

  expand.hidden = !document.fullscreenEnabled;
  expand.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === root) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch {
      // Some embedded browsers disable the Fullscreen API for this origin.
      expand.hidden = true;
    }
  });
  document.addEventListener('fullscreenchange', () => {
    const fullscreen = document.fullscreenElement === root;
    expand.setAttribute('aria-label', fullscreen ? 'Exit full screen' : 'Full screen');
    expand.title = expand.getAttribute('aria-label');
  }, { signal });

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.dragging && Math.abs(dx) + Math.abs(dy) < 5) return;
    pointer.dragging = true;
    rotate(-dx * Math.PI * 1.6 / canvas.clientWidth);
    if (event.pointerType !== 'touch' || document.fullscreenElement === root) {
      target.elevation = clamp(target.elevation + dy / canvas.clientHeight, -.09, .68);
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });

  function scrollOrbit() {
    if (manual || pointer || !inView || motion.matches || document.fullscreenElement === root) return;
    const rect = root.getBoundingClientRect();
    const travel = clamp((innerHeight - rect.top) / (innerHeight + rect.height), 0, 1);
    // Approach from high on the left, then clear the roof and descend.
    target.angle = -.52 + 1.95 * smooth(travel);
    target.elevation = .54 - .63 * smooth(travel);
    target.distance = 40 - 10 * smooth(travel);
    redraw();
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const density = Math.min(Math.max(devicePixelRatio, 1), 2, 1920 / width, 1440 / height);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    scrollOrbit();
    redraw();
  }

  const size = new ResizeObserver(resize);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) {
      lastTime = performance.now();
      scrollOrbit();
      redraw();
    }
  });
  document.addEventListener('visibilitychange', () => {
    lastTime = performance.now();
    redraw();
  }, { signal });
  motion.addEventListener('change', () => {
    if (motion.matches) {
      if (flight) takeControl();
      if (!manual) Object.assign(target, home);
      redraw();
    } else scrollOrbit();
  }, { signal });
  canvas.addEventListener('webglcontextlost', () => {
    if (document.fullscreenElement === root) document.exitFullscreen();
    events.abort();
    size.disconnect();
    visibility.disconnect();
    cancelAnimationFrame(frame);
    canvas.remove();
    controls.remove();
    root.classList.remove('is-ready');
  }, { once: true });
  root.append(canvas, controls);
  root.classList.add('is-ready');
  size.observe(root);
  visibility.observe(root);
  window.addEventListener('scroll', scrollOrbit, { passive: true, signal });
}

const viewer = document.querySelector('.model-view');
if (viewer && 'ResizeObserver' in window && 'IntersectionObserver' in window) {
  if ('requestIdleCallback' in window) requestIdleCallback(() => mount(viewer), { timeout: 500 });
  else requestAnimationFrame(() => mount(viewer));
}
