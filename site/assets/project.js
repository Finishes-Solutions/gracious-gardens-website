// One set of renderings, two ways to view them. Links work without the dialog.
(() => {
  const tour = document.querySelector('.tour');
  const frames = [...tour.querySelectorAll('.tour-frame')];
  const pin = tour.querySelector('.model-pin');
  const label = tour.querySelector('.view-label');
  const gallery = [...document.querySelectorAll('.gallery-item')];
  const lightbox = document.querySelector('.lightbox');

  function controls(region, render) {
    const bar = region.querySelector('.view-controls');
    let current = 0;
    function show(index) {
      current = (index + frames.length) % frames.length;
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

  const setScene = controls(tour, (index, title) => {
    frames.forEach((frame, i) => frame.classList.toggle('is-active', i === index));
    label.querySelector('span').textContent = title;
    if (index !== 0 && document.activeElement === pin) label.focus({ preventScroll: true });
    pin.hidden = index !== 0;
  });
  setScene(0);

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
  label.addEventListener('click', event => openPhoto(event, frames.indexOf(tour.querySelector('.is-active'))));
  lightbox.querySelector('.close').addEventListener('click', () => lightbox.close());
})();
