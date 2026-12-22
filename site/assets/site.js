// Content and links remain usable when JavaScript is unavailable.
(() => {
  const header = document.querySelector('.site-header');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tour = document.querySelector('.tour');
  // Leave the project facts link in place for visitors without JavaScript.
  document.querySelectorAll('[data-apartment-link]').forEach(link => {
    link.href = '/#apartments';
  });
  const topics = [...document.querySelectorAll('.question-links a')].map(link => ({
    link, answer: document.querySelector(link.hash)
  }));
  let selected;
  // Use a reading line just below the sticky header, independent of screen height.
  const trackTopic = () => {
    if (!topics.length) return;
    const line = header.offsetHeight + 90;
    let current = topics[0];
    for (const topic of topics) {
      if (topic.answer.getBoundingClientRect().top > line) break;
      current = topic;
    }
    if (selected === current) return;
    selected?.link.removeAttribute('aria-current');
    current.link.setAttribute('aria-current', 'location');
    selected = current;
  };

  // Fill the investor steps as they pass the reading line. Without motion or
  // scripts, CSS shows the whole path complete.
  const journey = document.querySelector('.journey-steps');
  const steps = journey ? [...journey.children] : [];
  const trackJourney = () => {
    if (!journey) return;
    journey.classList.toggle('is-tracking', !reduceMotion.matches);
    if (reduceMotion.matches) {
      for (const step of steps) step.style.removeProperty('--fill');
      return;
    }
    const line = window.innerHeight * .62;
    for (const step of steps) {
      const { top, height } = step.getBoundingClientRect();
      step.classList.toggle('is-reached', top < line);
      step.style.setProperty('--fill', Math.max(0, Math.min(1, (line - top) / height)).toFixed(3));
    }
  };

  // Parallax: each [data-parallax] gets --p from -1 (below centre) to 1 (above),
  // and CSS decides what to do with it.
  const parallax = [...document.querySelectorAll('[data-parallax]')];
  let queued = false;

  const update = () => {
    queued = false;
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
    trackTopic();
    trackJourney();
    if (reduceMotion.matches) return;
    const vh = window.innerHeight;
    if (tour && window.scrollY <= tour.offsetHeight + vh) {
      const travel = Math.min(1, Math.max(0, window.scrollY / tour.offsetHeight));
      tour.style.setProperty('--travel', travel.toFixed(4));
    }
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
  document.fonts.ready.then(requestUpdate);
  reduceMotion.addEventListener('change', requestUpdate);
  update();

  if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.classList.add('arrive');
        reveal.unobserve(target);
      }
    }, { rootMargin: '0px 0px -5% 0px' });
    document.querySelectorAll('[data-reveal]').forEach(el => reveal.observe(el));
  }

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
