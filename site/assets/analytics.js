// Gracious Gardens — Google Analytics 4.
// The measurement ID is not a secret: GA4 ships it to every visitor in this
// file, so it belongs in the repo. The guard below means a blank or malformed
// ID disables analytics outright rather than loading a broken tag.
(() => {
  if (document.querySelector('meta[name="phone-preview"]') || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return;
  const MEASUREMENT_ID = 'G-JYH753W1F3';

  if (!/^G-[A-Z0-9]+$/.test(MEASUREMENT_ID)) return;

  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(MEASUREMENT_ID);
  document.head.appendChild(tag);

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;

  gtag('js', new Date());
  gtag('config', MEASUREMENT_ID);

  // Measure the handoff, never the contents of an inquiry or a completed booking.
  const canonical = document.querySelector('link[rel="canonical"]');
  const page = canonical ? new URL(canonical.href).pathname : '/404.html';
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const booking = link.origin === 'https://bookings.cloud.microsoft';
    if (!booking && link.protocol !== 'mailto:') return;

    const region = link.closest('header, footer, aside, .hero, .cta');
    const placement = region?.matches('.hero') ? 'hero'
      : region?.matches('.cta') ? 'cta'
      : region?.localName || 'content';
    gtag('event', booking ? 'booking_click' : 'email_click', { page, placement });
  });
})();
