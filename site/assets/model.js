import { renderSize } from './quality.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

function mount(root) {
  const canvas = document.createElement('canvas');
  // The intro links here before anyone scrolls to the model. Check support
  // now, but wait until it is in view to build geometry or allocate shadows.
  if (!canvas.getContext('webgl2',{antialias:true,alpha:false})) {
    root.querySelector('img').hidden = false;
    return;
  }
  let render, renderer, loading;
  const explorer = document.getElementById('apartments');

  canvas.setAttribute('role', 'img');
  const exteriorLabel = 'Illustrative 3D view of a three-story apartment building with an open timber stairway';
  canvas.setAttribute('aria-label',exteriorLabel);
  const controls = document.querySelector('#tour-tools').content.firstElementChild.cloneNode(true);
  const play = controls.querySelector('.play-tour');
  const progress = controls.querySelector('.tour-progress');
  const explode = controls.querySelector('.explode');
  const caption = explode.querySelector('span');
  const floors = document.createElement('div');
  floors.className = 'floor-links';
  floors.id = 'building-floors';
  floors.setAttribute('role','group');
  floors.setAttribute('aria-label','Building 1 floors');
  explode.setAttribute('aria-controls',floors.id);
  floors.hidden = true;
  for (let level=1; level<=3; level++) {
    const link = document.createElement('a');
    link.href = '#apartments/floor/1/' + level;
    link.append('Floor ' + level, controls.querySelector('.inside-link svg').cloneNode(true));
    floors.append(link);
  }
  explode.after(floors);
  const expand = controls.querySelector('.expand-view');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const home = { angle: .55, elevation: .19, distance: 34 };
  const view = { ...home };
  let sections, expanded = false, revealTime = 0;
  const target = { ...view };
  const duration = 20000;
  let flight, pointer, manual = false;
  let frame = 0, lastTime = 0, moved = false;
  let inView = false;
  const events = new AbortController();
  const { signal } = events;

  function redraw() {
    if (!frame && !document.hidden && inView && !explorer.open) frame = requestAnimationFrame(draw);
  }

  // Start the imports on approach or on intent, but build geometry and
  // allocate shadow buffers only when the viewer is actually on screen.
  function prepare() {
    if (loading) return;
    nearby.disconnect();
    loading = import('./render.js?v=10').then(module => {
      if (signal.aborted) return;
      renderer = module.renderer;
      redraw();
    }).catch(error => {
      if (signal.aborted) return;
      console.warn('Using the architectural rendering instead of the 3D viewer.',error);
      unmount();
    });
  }

  function updatePlayButton() {
    const playing = flight && !flight.paused;
    progress.hidden = !flight;
    if (!flight) progress.style.transform = '';
    play.setAttribute('aria-pressed', String(!!playing));
    play.querySelector('span').textContent = playing ? 'Pause tour' : flight ? 'Resume tour' : 'Play tour';
  }

  // One lap, from a pass by the entrance through a higher view of the
  // grounds, descending to the timber entrance.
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
    if (t === 1) {
      flight = null;
      updatePlayButton();
    }
  }

  function draw(time) {
    frame = 0;
    const continuing = moved;
    moved = false;
    if (!inView || explorer.open) return;
    if (!renderer) return prepare();
    if (!render) {
      try {
        render = renderer(canvas,redraw);
      } catch (error) {
        console.warn('Using the architectural rendering instead of the 3D viewer.',error);
      }
      if (!render) return unmount();
      resize();
    }
    // Smooth over a brief stall or a rest between moves. When consecutive
    // frames are slow, as without a graphics card, keep to real time so
    // opening the floors never takes minutes.
    const elapsed = time - lastTime;
    const dt = continuing && elapsed > 400 ? elapsed : clamp(elapsed, 0, 100);
    lastTime = time;
    const playing = flight && !flight.paused;
    if (playing) fly(dt);
    let moving = false;
    for (const key of Object.keys(view)) {
      const decay = pointer ? 36 : 120;
      if (playing || motion.matches || Math.abs(target[key] - view[key]) < .001) {
        view[key] = target[key];
      } else {
        view[key] = mix(view[key], target[key], 1 - Math.exp(-dt / decay));
        moving = true;
      }
    }
    // First lift the roof, then fan out the furnished plans. The same
    // timeline runs backwards if reassembled, even midway through a lift.
    const goal = Number(expanded);
    if (motion.matches) revealTime = goal;
    else revealTime += clamp(goal-revealTime, -dt/1050, dt/1450);
    const lift = smooth(Math.min(1,revealTime/.56));
    const open = smooth(clamp((revealTime-.22)/.78,0,1));
    const dissolve = smooth(clamp((revealTime-.22)/.31,0,1));
    if (dissolve<1) {
      const distance = (view.distance+lift*9)*clamp(1.22*canvas.height/canvas.width,1,1.22);
      render(view.angle, Math.max(view.elevation,-3.2/distance)+.15*lift, distance, lift);
      root.classList.add('is-drawn');
    }
    if (sections) {
      root.style.setProperty('--reveal',dissolve);
      if (dissolve>0) sections.draw(canvas,view.angle,view.elevation,open);
      else if (!expanded) sections.idle();
      floors.hidden = revealTime<.92 || !expanded;
    }
    moved = moving || goal!==revealTime || !!flight && !flight.paused;
    if (moved) redraw();
  }

  function takeControl() {
    manual = true;
    if (flight) {
      flight = null;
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
  let hovered;
  function highlight(link) {
    if (hovered===link) return;
    hovered?.classList.remove('pointed');
    hovered=link;
    hovered?.classList.add('pointed');
    canvas.style.cursor=link ? 'pointer' : '';
  }

  function reveal(show) {
    expanded = show;
    highlight();
    canvas.setAttribute('aria-label',show ? 'Three furnished floors of Building 1' : exteriorLabel);
    root.classList.toggle('exploded',show);
    explode.setAttribute('aria-expanded',String(show));
    caption.textContent = show ? 'Reassemble' : 'Explode building';
    lastTime = performance.now();
    redraw();
  }

  function fallback() {
    sections?.dispose();
    sections = null;
    floors.hidden = true;
    root.style.removeProperty('--reveal');
    revealTime = 0;
    reveal(false);
    explode.hidden = true;
    controls.querySelector('.inside-link').href = '#apartments/building/1';
  }

  explode.addEventListener('click',async () => {
    takeControl();
    if (!sections) {
      explode.disabled = true;
      caption.textContent = 'Preparing floors…';
      try {
        const { createCutaway } = await import('./cutaway.js?v=6');
        if (signal.aborted) return;
        sections = createCutaway(floors);
        sections.canvas.addEventListener('webglcontextlost',fallback,{once:true,signal});
        root.insertBefore(sections.canvas,controls);
        // Compile and cache the three static shadow maps before starting
        // the lift, so the first frame of the reveal can move immediately.
        if (inView && !explorer.open && render) sections.draw(canvas,view.angle,view.elevation,0);
      } catch (error) {
        console.warn('Opening the floor explorer directly.',error);
        fallback();
        controls.querySelector('.inside-link').click();
        return;
      } finally {
        explode.disabled = false;
      }
    }
    takeControl();
    reveal(!expanded);
    explode.focus({preventScroll:true});
  });
  play.addEventListener('click', () => {
    manual = true;
    if (flight) flight.paused = !flight.paused;
    else flight = { start: { ...view }, elapsed: 0, paused: false };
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

  canvas.addEventListener('pointerleave',()=>highlight());
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointer && event.pointerType==='mouse' && !floors.hidden) {
      highlight(sections.pick(event));
    }
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.dragging && Math.abs(dx) + Math.abs(dy) < 5) return;
    highlight();
    pointer.dragging = true;
    rotate(-dx * Math.PI * 1.6 / canvas.clientWidth);
    if (event.pointerType !== 'touch' || document.fullscreenElement === root) {
      target.elevation = clamp(target.elevation + dy / canvas.clientHeight, -.09, .68);
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  canvas.addEventListener('pointerup',event => {
    if (!floors.hidden && pointer?.id===event.pointerId && !pointer.dragging) {
      const link = sections.pick(event);
      link?.focus({preventScroll:true});
      link?.click();
    }
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });

  function scrollOrbit() {
    if (manual || pointer || !inView || motion.matches || document.fullscreenElement === root) return;
    const rect = root.getBoundingClientRect();
    const travel = clamp((innerHeight - rect.top) / (innerHeight + rect.height), 0, 1);
    // Approach from high on the left, then clear the roof and descend.
    target.angle = -.31 + 1.73 * smooth(travel);
    target.elevation = .54 - .63 * smooth(travel);
    target.distance = 40 - 10 * smooth(travel);
    redraw();
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height || !render || !inView || explorer.open) return;
    const [w,h] = renderSize(width, height, render.maxDimension);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    scrollOrbit();
    redraw();
  }

  const size = new ResizeObserver(resize);
  const nearby = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) prepare();
  }, {rootMargin:'120px'});
  const pin = document.querySelector('.model-pin');
  for (const event of ['pointerenter','focus','click']) {
    pin.addEventListener(event,prepare,{once:true,signal});
  }
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) {
      lastTime = performance.now();
      if (render) resize();
      else scrollOrbit();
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
  // Give the full-screen apartment viewer the display buffers while it is
  // open. Keep the cutaway orientation so Back returns to the same floor.
  explorer.addEventListener('toggle', () => {
    if (explorer.open) {
      canvas.width = canvas.height = 1;
      sections?.idle();
    } else {
      lastTime = performance.now();
      resize();
      redraw();
    }
  }, {signal});
  function unmount() {
    if (document.fullscreenElement === root) document.exitFullscreen();
    events.abort();
    size.disconnect();
    nearby.disconnect();
    visibility.disconnect();
    cancelAnimationFrame(frame);
    sections?.dispose();
    root.style.removeProperty('--reveal');
    root.classList.remove('exploded','is-ready','is-drawn');
    canvas.remove();
    controls.remove();
  }
  canvas.addEventListener('webglcontextlost',event=>{
    // Keep the poster visible during a graphics reset. All WebGL handles
    // must be recreated if the browser can restore the lost context.
    event.preventDefault();
    unmount();
    canvas.addEventListener('webglcontextrestored',()=>mount(root),{once:true});
  },{once:true});
  root.append(canvas, controls);
  root.classList.add('is-ready');
  size.observe(root);
  nearby.observe(root);
  visibility.observe(root);
  if (location.hash === '#building') prepare();
  window.addEventListener('scroll', scrollOrbit, { passive: true, signal });
}

const viewer = document.querySelector('.model-view');
if (viewer && 'ResizeObserver' in window && 'IntersectionObserver' in window) {
  const start = () => {
    if ('requestIdleCallback' in window) requestIdleCallback(() => mount(viewer), { timeout: 500 });
    else requestAnimationFrame(() => mount(viewer));
  };
  const explorer = document.getElementById('apartments');
  if (explorer.open) explorer.addEventListener('close',start,{once:true});
  else start();
}
