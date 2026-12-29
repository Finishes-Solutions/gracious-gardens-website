// One set of renderings, two ways to view them. Links work without the dialog.
(() => {
  const tour = document.querySelector('.tour');
  const frames = [...tour.querySelectorAll('.tour-frame')];
  const pin = tour.querySelector('.model-pin');
  const label = tour.querySelector('.view-label');
  const gallery = [...document.querySelectorAll('.gallery-item')];
  const lightbox = document.querySelector('.lightbox');

  // Reuse the gallery's responsive sources. Only the aerial belongs on the
  // initial request path, even though all four frames overlap the viewport.
  const aerial = frames[0].querySelector('img');
  function sceneImage(index) {
    const existing = frames[index].querySelector('img');
    if (existing) return existing;
    const source = gallery[index].querySelector('img');
    const image = new Image();
    image.alt = '';
    image.decoding = 'async';
    image.fetchPriority = 'low';
    image.sizes = aerial.sizes;
    image.srcset = source.srcset;
    image.src = source.src;
    frames[index].append(image);
    return image;
  }

  function controls(region, render, prepare) {
    const bar = region.querySelector('.view-controls');
    let current = 0, request = 0;
    async function show(index) {
      current = (index + frames.length) % frames.length;
      const ticket = ++request;
      if (prepare) {
        const image = prepare(current);
        // Keep the previous frame visible during a slow download. A newer
        // swipe always wins, regardless of which image finishes first.
        if (!image.complete || !image.naturalWidth) {
          try { await image.decode(); } catch {
            if (ticket === request) schedule();
            return;
          }
          if (ticket !== request) return;
        }
      }
      bar.querySelector('.view-number').textContent = String(current + 1).padStart(2, '0');
      bar.style.setProperty('--index', current);
      render(current, frames[current].dataset.title + ' rendering');
    }
    const previous = () => show(current - 1);
    const next = () => show(current + 1);
    bar.querySelector('.prev').addEventListener('click', previous);
    bar.querySelector('.next').addEventListener('click', next);
    region.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft') previous();
      if (event.key === 'ArrowRight') next();
    });
    let start;
    region.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    region.addEventListener('touchend', event => {
      if (!start) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - start.clientX;
      if (Math.abs(dx) > Math.max(55, 2 * Math.abs(end.clientY - start.clientY))) {
        dx < 0 ? next() : previous();
      }
      start = null;
    }, { passive: true });
    bar.hidden = false;
    return show;
  }

  let active = 0;
  const setScene = controls(tour, (index, title) => {
    active = index;
    frames.forEach((frame, i) => frame.classList.toggle('is-active', i === index));
    label.querySelector('span').textContent = title;
    if (index !== 0 && document.activeElement === pin) label.focus({ preventScroll: true });
    pin.hidden = index !== 0;
    schedule();
  }, index => {
    clearTimeout(timer);
    return sceneImage(index);
  });

  // Move to the next rendering every five seconds. Wait while the tab is hidden, the
  // photo is scrolled away, a dialog is open or someone is on the 3D link or the title.
  const pace = 5000;
  const autoplay = tour.querySelector('.autoplay');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let playing, timer;
  function nextImage() {
    if (document.readyState !== 'complete' || document.hidden || window.scrollY > tour.offsetHeight / 2 ||
        document.querySelector('dialog[open]')) return;
    return sceneImage((active + 1) % frames.length);
  }
  function schedule() {
    clearTimeout(timer);
    if (!playing) return;
    nextImage();
    timer = setTimeout(advance, pace);
  }
  function advance() {
    const image = nextImage();
    if (!image?.complete || !image.naturalWidth ||
        tour.querySelector('.model-pin:is(:hover, :focus-visible), .view-label:is(:hover, :focus-visible)')) return schedule();
    // Screen readers hear a new title only when someone changes the picture.
    label.setAttribute('aria-live', 'off');
    setScene(active + 1);
    setTimeout(() => label.setAttribute('aria-live', 'polite'), 100);
  }
  function play(on) {
    playing = on;
    autoplay.setAttribute('aria-label', on ? 'Pause slideshow' : 'Play slideshow');
    autoplay.querySelector('path').setAttribute('d', on ? 'M9 5v14M15 5v14' : 'M8 5v14l11-7z');
    schedule();
  }
  autoplay.addEventListener('click', () => play(!playing));
  reduceMotion.addEventListener('change', () => play(!reduceMotion.matches));
  window.addEventListener('load', () => { if (playing) nextImage(); }, { once: true });
  play(!reduceMotion.matches);
  pin.hidden = false;

  if (!lightbox.showModal) return;
  const note = lightbox.querySelector('.visual-note');
  note.append(document.querySelector('.building .visual-note p').cloneNode(true));
  const showPhoto = controls(lightbox, (index, title) => {
    const photo = gallery[index].querySelector('img').cloneNode();
    photo.sizes = '100vw';
    photo.loading = 'eager';
    photo.removeAttribute('data-parallax');
    photo.removeAttribute('style');
    lightbox.querySelector('.full-photo').replaceChildren(photo);
    note.querySelector('summary span').textContent = title;
  });
  function openPhoto(event, index) {
    if (event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return;
    event.preventDefault();
    note.open = false;
    showPhoto(index);
    lightbox.showModal();
  }
  gallery.forEach((link, index) => link.addEventListener('click', event => openPhoto(event, index)));
  label.addEventListener('click', event => openPhoto(event, active));
  lightbox.querySelector('.close').addEventListener('click', () => lightbox.close());
})();
