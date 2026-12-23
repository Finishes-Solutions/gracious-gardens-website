/* Counts visits, and only for people who allow it. Until then nothing is saved and nothing is sent.
   Counts go to this site's own /api/events, which passes them to PostHog. Form answers never do. */
(() => {
  const NAME = "site_visits", MINUTE = 60000, KEEP = 180 * 86400;
  const asks = document.documentElement.dataset.visits !== "notice";
  const refused = () => navigator.globalPrivacyControl || navigator.doNotTrack === "1" || !navigator.cookieEnabled;
  const path = () => { try { return new URL(document.querySelector('link[rel="canonical"]').href).pathname; } catch { return location.pathname; } };
  const skip = path() === "/404" || document.querySelector('meta[name="robots"][content*="noindex"]'); // Error pages are not visits

  // The cookie holds the answer, then a random visitor number, the current visit and how many there have been.
  const FIELDS = ["answer", "visitor", "visit", "began", "seen", "visits", "channel"];
  function read() {
    const raw = document.cookie.split("; ").find(part => part.startsWith(NAME + "="))?.slice(NAME.length + 1).split("~");
    return raw && Object.fromEntries(FIELDS.map((name, i) => [name, raw[i] || ""]));
  }
  function write(saved) {
    const value = saved.answer === "yes" ? FIELDS.map(name => saved[name]).join("~") : "no";
    document.cookie = `${NAME}=${value}; Max-Age=${KEEP}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  }
  const fresh = () => ({ answer: "yes", visitor: crypto.randomUUID(), visit: "", began: 0, seen: 0, visits: 0, channel: "direct" });
  const agreed = () => {
    if (refused()) return null;
    const saved = read() || (asks ? null : fresh());
    return saved?.answer === "yes" ? saved : null;
  };

  // PostHog groups a visit by an ID that begins with the time it started.
  function visitId() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    for (let i = 5, time = Date.now(); i >= 0; i--, time = Math.floor(time / 256)) bytes[i] = time % 256;
    bytes[6] = bytes[6] & 15 | 112;
    bytes[8] = bytes[8] & 63 | 128;
    return Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
  }
  function arrival() {
    const query = new URLSearchParams(location.search), medium = query.get("utm_medium") || undefined;
    let from;
    try { from = new URL(document.referrer).hostname; } catch { /* Opened directly. */ }
    if (from === location.hostname) from = undefined;
    const known = { email: "email", social: "social", cpc: "paid-search", paid_social: "paid-social" };
    return { channel: Object.hasOwn(known, medium || "") ? known[medium] : from ? "referral" : "direct", from,
      source: query.get("utm_source") || undefined, medium, campaign: query.get("utm_campaign") || undefined };
  }

  function send(event, detail) {
    const saved = agreed();
    if (!saved || skip) return;
    const now = Date.now(), over = !saved.visit || now - saved.seen > 30 * MINUTE || now - saved.began > 1440 * MINUTE;
    if (over && event === "page_leave") return; // Closing a tab left open for an hour is not another visit.
    let start;
    if (over) {
      start = arrival();
      Object.assign(saved, { visit: visitId(), began: now, visits: +saved.visits + 1, channel: start.channel });
    }
    saved.seen = now;
    write(saved);
    const width = screen.width;
    fetch("/api/events", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      event, path: path(), visitor: saved.visitor, visit: saved.visit, visits: +saved.visits, language: navigator.language,
      screen: width < 600 ? "phone" : width < 1100 && navigator.maxTouchPoints ? "tablet" : "desktop", ...start, channel: saved.channel, ...detail
    }) }).catch(() => {});
  }

  // Time counts only while the page is in front.
  let view, watching;
  const depth = () => Math.min(100, Math.round((scrollY + innerHeight) / Math.max(1, document.documentElement.scrollHeight) * 100));
  const pause = () => { if (view?.since) { view.shown += performance.now() - view.since; view.since = 0; } };
  function begin() {
    if (!agreed() || skip) return;
    view = { shown: 0, since: document.hidden ? 0 : performance.now(), deepest: 0 };
    send("page_view");
    if (watching) return;
    watching = true;
    let idle;
    addEventListener("scroll", () => { clearTimeout(idle); idle = setTimeout(() => { if (view) view.deepest = Math.max(view.deepest, depth()); }, 250); }, { passive: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); else if (view) view.since ||= performance.now(); });
    addEventListener("pagehide", () => {
      if (!view) return;
      pause();
      send("page_leave", { seconds: Math.min(86400, Math.round(view.shown / 1000)), scroll: Math.max(view.deepest, depth()) });
      view = undefined;
    });
    addEventListener("pageshow", event => { if (event.persisted) begin(); });
  }

  let card, opener;
  function show(focus) {
    if (!card) {
      card = document.createElement("aside");
      card.className = "cookies";
      card.tabIndex = -1;
      card.setAttribute("aria-label", "Cookie choice");
      card.innerHTML = '<p><strong>Can we count your visit?</strong> One cookie helps us see which pages are useful. No ads, and nothing you type in a form. <a href="/privacy">Privacy policy</a></p>'
        + '<div><button type="button" data-count="yes">Allow</button><button type="button" data-count="no">No thanks</button></div>';
      card.querySelector("a").href = document.documentElement.dataset.privacy || "/privacy";
      document.body.append(card);
    }
    card.hidden = false;
    if (focus) card.focus();
  }
  function report() {
    for (const status of document.querySelectorAll("[data-visits-status]")) {
      const saved = agreed();
      status.textContent = refused() ? "Visit counting is off because of your browser’s privacy settings."
        : saved ? `Visit counting is on.${saved.visit ? ` Your visitor number is ${saved.visitor}.` : ""}` : "Visit counting is off.";
    }
    for (const button of document.querySelectorAll("[data-visits-switch]")) {
      button.hidden = !!refused();
      button.textContent = agreed() ? "Turn off visit counting" : "Turn on visit counting";
    }
  }
  function answer(yes) {
    const on = !!agreed();
    if (yes && !on) { write(fresh()); begin(); }
    if (!yes) { write({ answer: "no" }); view = undefined; }
    if (card) card.hidden = true;
    opener?.focus();
    opener = undefined;
    report();
  }
  document.addEventListener("click", event => {
    const choice = event.target.closest("[data-count]"), link = event.target.closest("a[href]");
    if (choice) answer(choice.dataset.count === "yes");
    else if (event.target.closest("[data-visits-switch]")) answer(!agreed());
    else if (link?.matches("[data-cookies]") && !refused()) { event.preventDefault(); opener = link; show(true); }
    // Someone is calling or writing. Which number or address stays here.
    else if (link && ["tel:", "mailto:"].includes(link.protocol)) send("contact_click", { method: link.protocol === "tel:" ? "phone" : "email" });
  });
  // The forms announce a sent message by its topic only.
  document.addEventListener("inquiry-sent", event => send("form_accepted", { form: event.detail }));

  function open() {
    report();
    if (asks && !refused() && !read() && !skip) show();
    begin();
    report();
  }
  if (document.prerendering) document.addEventListener("prerenderingchange", open, { once: true });
  else open();
})();
