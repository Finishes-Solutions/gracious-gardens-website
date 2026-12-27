# Website measurement

Use `$pageview` for visit reporting. The legacy `page_view` stream feeds the existing dashboard. Never add the two. Filter website reporting to the branded host and exclude internal tests. The server sets `environment` from the origin. Azure hosting URLs are labeled preview.

- `property_viewed` accompanies a property or project detail page view. On the single-project Gracious Gardens site it accompanies the homepage.
- `scroll_depth` reports each reached 25/50/75/100 percent milestone once per page, including the viewport after scrolling.
- `cta_clicked` reports the action category and placement. `contact_click` covers phone and email links. `outbound_click` counts external web links. One click can match several categories.
- `brochure_download` counts a link click, not completed transfer. Mark an existing brochure anchor with `data-brochure` or use a brochure, flyer or offering-memorandum PDF filename. Ordinary PDFs do not qualify.
- `$web_vitals` uses one numerical property per metric from web-vitals 6.2.3, bundled locally in visits.js. Use the metric-specific values for LCP, INP, FCP and CLS. Browser support and interaction affect availability. No DOM attributes or performance entries are forwarded.
- For Microsoft Bookings use `cta_clicked` with action `booking`. Only a verified booking confirmation from the provider should emit `consultation_booked`. External form completions and appointments are not visible on this site.

Before release, run the repository checks and deploy the site and its API together. In an isolated preview verify that privacy controls stop reporting. Use simulated form delivery for tests. Confirm one allowed page visit and the matching host in PostHog after deployment.
