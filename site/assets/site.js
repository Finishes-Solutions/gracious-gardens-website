// Content and links remain usable when JavaScript is unavailable.
(() => {
  const header = document.querySelector('.site-header');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Parallax: each [data-parallax] gets --p from -1 (below centre) to 1 (above),
  // and CSS decides what to do with it.
  const parallax = reduceMotion ? [] : [...document.querySelectorAll('[data-parallax]')];
  let queued = false;

  const update = () => {
    queued = false;
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
    const vh = window.innerHeight;
    for (const el of parallax) {
      const box = el.parentElement.getBoundingClientRect();
      if (box.bottom < -vh || box.top > vh * 2) continue;
      const progress = (vh / 2 - (box.top + box.height / 2)) / vh;
      el.style.setProperty('--p', Math.max(-1, Math.min(1, progress)).toFixed(3));
    }
  };

  const requestUpdate = () => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  };

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  update();

  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');
  if (!header || !toggle || !nav) return;

  const narrow = window.matchMedia('(max-width: 900px)');
  const setOpen = (open) => {
    header.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  const closeOutside = (event) => {
    if (!nav.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
  };

  toggle.addEventListener('click', () => setOpen(!header.classList.contains('nav-open')));
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });
  document.addEventListener('focusin', closeOutside);
  document.addEventListener('click', closeOutside);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && header.classList.contains('nav-open')) {
      setOpen(false);
      toggle.focus();
    }
  });

  // Match the visual order at both widths. Tab from Menu enters the open links.
  const layout = () => {
    const hadFocus = nav.contains(document.activeElement) || document.activeElement === toggle;
    setOpen(false);
    if (narrow.matches) toggle.after(nav);
    else nav.parentElement.prepend(nav);
    if (hadFocus) (narrow.matches ? toggle : nav.querySelector('a')).focus();
  };
  narrow.addEventListener('change', layout);
  header.classList.add('nav-ready');
  layout();
})();
