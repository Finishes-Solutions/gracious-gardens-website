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
  const currentTopic = () => {
    if (!topics.length) return;
    const line = header.offsetHeight + 90;
    let current = topics[0];
    for (const topic of topics) {
      if (topic.answer.getBoundingClientRect().top > line) break;
      current = topic;
    }
    return current;
  };

  // Fill the investor steps as they pass the reading line. Without motion or
  // scripts, CSS shows the whole path complete.
  const journey = document.querySelector('.journey-steps');
  const steps = journey ? [...journey.children] : [];
  const trackJourney = (boxes, line) => {
    if (!journey) return;
    if (reduceMotion.matches) {
      if (!journey.classList.contains('is-tracking')) return;
      journey.classList.remove('is-tracking');
      for (const step of steps) step.style.removeProperty('--fill');
      return;
    }
    journey.classList.add('is-tracking');
    steps.forEach((step, index) => {
      const { top, height } = boxes[index];
      const fill = Math.max(0, Math.min(1, (line - top) / height)).toFixed(3);
      step.classList.toggle('is-reached', top < line);
      if (step.style.getPropertyValue('--fill') !== fill) step.style.setProperty('--fill', fill);
    });
  };

  // Parallax: each [data-parallax] gets --p from -1 (below centre) to 1 (above),
  // and CSS decides what to do with it.
  const parallax = [...document.querySelectorAll('[data-parallax]')];
  let queued = false;

  const update = () => {
    queued = false;
    // Read geometry together so changing one step or photo doesn't force
    // another style and layout pass for every remaining element.
    const y = window.scrollY, vh = window.innerHeight;
    const current = currentTopic();
    const height = tour?.offsetHeight;
    const boxes = reduceMotion.matches ? [] : steps.map(step => step.getBoundingClientRect());
    const photos = reduceMotion.matches ? [] : parallax.map(el => el.parentElement.getBoundingClientRect());

    header?.classList.toggle('is-scrolled', y > 8);
    if (current !== selected) {
      selected?.link.removeAttribute('aria-current');
      current.link.setAttribute('aria-current', 'location');
      selected = current;
    }
    trackJourney(boxes, vh * .62);
    if (reduceMotion.matches) return;
    if (tour && y <= height + vh) {
      const travel = Math.min(1, Math.max(0, y / height));
      tour.style.setProperty('--travel', travel.toFixed(4));
    }
    photos.forEach((box, index) => {
      if (box.bottom < -vh || box.top > vh * 2) return;
      const progress = (vh / 2 - (box.top + box.height / 2)) / vh;
      parallax[index].style.setProperty('--p', Math.max(-1, Math.min(1, progress)).toFixed(3));
    });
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
  requestUpdate();

  if ('IntersectionObserver' in window) {
    // Native lazy loading can start several screens ahead. Keep the poster
    // and team portraits out of the first photo's way unless needed sooner.
    const waiting = document.querySelectorAll('.model-view > img, .member-photo img');
    if (waiting.length) {
      const nearby = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          target.querySelector('img').hidden = false;
          nearby.unobserve(target);
        }
      }, { rootMargin: tour ? '120px' : '600px' });
      window.addEventListener('beforeprint', () => {
        nearby.disconnect();
        for (const image of waiting) image.hidden = false;
      }, { once: true });
      for (const image of waiting) {
        image.hidden = true;
        nearby.observe(image.parentElement);
      }
    }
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
