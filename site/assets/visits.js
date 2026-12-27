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
    if (asks && raw?.[0] === "yes" && raw[7] !== "2") return null;
    return raw && Object.fromEntries(FIELDS.map((name, i) => [name, raw[i] || ""]));
  }
  function write(saved) {
    const value = saved.answer === "yes" ? [...FIELDS.map(name => saved[name]), "2"].join("~") : "no";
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
    if (over && ["page_leave", "web_vital", "scroll_depth"].includes(event)) return; // Closing a tab left open for an hour is not another visit.
    let start;
    if (over) {
      start = arrival();
      Object.assign(saved, { visit: visitId(), began: now, visits: +saved.visits + 1, channel: start.channel });
    }
    saved.seen = now;
    write(saved);
    const width = screen.width;
    fetch("/api/events", { method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      event, path: path(), visitor: saved.visitor, visit: saved.visit, visits: +saved.visits, language: navigator.language,
      screen: width < 600 ? "phone" : width < 1100 && navigator.maxTouchPoints ? "tablet" : "desktop", ...start, channel: saved.channel, ...detail
    }) }).catch(() => {});
  }

  // Time counts only while the page is in front.
  let view, watching;
  const depth = () => Math.min(100, Math.round((scrollY + innerHeight) / Math.max(1, document.documentElement.scrollHeight) * 100));
  const pause = () => { if (view?.since) { view.shown += performance.now() - view.since; view.since = 0; } };
  // Only fixed categories go to the server. Never copy a URL, button text or field value.
  function engagement(event, detail) {
    if (!view || !agreed()) return;
    send(event, detail);
  }

  function countClick(event) {
    const control = event.target.closest("a[href],button");
    if (!control || control.closest(".cookies,[data-cookies],[data-visits-switch]")) return;
    const link = control.matches("a[href]") ? control : null;
    const web = link && ["http:", "https:"].includes(link.protocol);
    const external = web && link.origin !== location.origin;
    const booking = external && link.hostname === "bookings.cloud.microsoft";
    const brochure = web && (link.hasAttribute("data-brochure") ||
      /(?:brochure|flyer|offering[-_]memorandum)[^/]*\.pdf$/i.test(link.pathname));
    const placement = control.closest("header") ? "header" : control.closest("footer") ? "footer" :
      control.closest(".hero,.page-head") ? "hero" : control.closest("form") ? "form" : "body";
    if (external) engagement("outbound_click", { destination: booking ? "booking" : "external", placement });
    if (brochure) engagement("brochure_download", { placement });
    const submit = !link && control.type === "submit" && control.form?.matches("[data-inquiry],#inquiry-form,[data-form-name]");
    if (!booking && !brochure && !submit && !control.matches(".btn,.link-arrow,.call,.more,.text-link,[data-cta]")) return;
    const action = booking ? "booking" : brochure ? "brochure" : submit ? "submit" :
      link?.protocol === "mailto:" ? "email" : link?.protocol === "tel:" ? "phone" : external ? "external" :
      link?.hash === "#consult" ? "consultation" : web && /\/contact(?:\.html)?\/?$/.test(link.pathname) ? "contact" :
      web && /^\/(projects|properties|residential-properties)\//.test(link.pathname) ? "property" : "other";
    engagement("cta_clicked", { action, placement });
  }

  function milestones() {
    const current = view;
    if (!current || !agreed() || document.documentElement.scrollHeight <= innerHeight) return;
    const percent = depth();
    for (const threshold of [25, 50, 75, 100]) {
      if (percent >= threshold && threshold > (current.reached || 0)) {
        current.reached = threshold;
        engagement("scroll_depth", { percent: threshold });
      }
    }
  }

  function observePerformance() {
    // Inlined from web-vitals 6.2.3 dist/web-vitals.iife.js. See THIRD_PARTY/web-vitals-LICENSE.txt.
    var webVitals=function(t){"use strict";let n=-1;const e=()=>n,i=t=>{addEventListener("pageshow",e=>{e.persisted&&(n=e.timeStamp,t(e))},!0)},o=(t,n,e,i)=>{let o,s;return a=>{n.value>=0&&(a||i)&&(s=n.value-(o??0),(s||void 0===o)&&(o=n.value,n.delta=s,n.rating=((t,n)=>t>n[1]?"poor":t>n[0]?"needs-improvement":"good")(n.value,e),t(n)))}},s=t=>{requestAnimationFrame(()=>requestAnimationFrame(()=>t()))},a=()=>{const t=performance.getEntriesByType("navigation")[0];if(t&&t.responseStart>0&&t.responseStart<performance.now())return t},r=()=>a()?.activationStart??0;let c=-1;const f=new Set,h=()=>"hidden"!==document.visibilityState||document.prerendering?1/0:0,d=t=>{if("hidden"===document.visibilityState){if("visibilitychange"===t.type)for(const t of f)t();isFinite(c)||(c="visibilitychange"===t.type?t.timeStamp:0,removeEventListener("prerenderingchange",d,!0))}},l=(t=!1)=>{if(t&&(c=1/0),c<0){const t=r(),n=document.prerendering?void 0:globalThis.performance.getEntriesByType("visibility-state").find(n=>"hidden"===n.name&&n.startTime>=t)?.startTime;c=n??h(),addEventListener("visibilitychange",d,!0),addEventListener("prerenderingchange",d,!0),i(()=>{setTimeout(()=>{c=h()})})}return{get firstHiddenTime(){return c},onHidden(t){f.add(t)}}},g=(t,n=-1,i,o=0,s,c,f)=>{const h=a(),d=h?.navigationId||0;let l="navigate";i?l=i:e()>=0?l="back-forward-cache":h&&(document.prerendering||r()>0?l="prerender":document.wasDiscarded?l="restore":h.type&&(l=h.type.replace(/_/g,"-")));return{name:t,value:n,rating:"good",delta:0,entries:[],id:`v6-${Date.now()}-${Math.floor(8999999999999*Math.random())+1e12}`,navigationType:l,navigationId:o||d,navigationInteractionId:s,navigationURL:c||h?.name,navigationStartTime:f||0}},u=new WeakMap;function v(t,n){let e=u.get(n);return e||(e=new WeakMap,u.set(n,e)),e.get(t)||e.set(t,new n),e.get(t)}class m{t;i=0;o=[];h(t){if(t.hadRecentInput)return;const n=this.o[0],e=this.o.at(-1);this.i&&n&&e&&t.startTime-e.startTime<1e3&&t.startTime-n.startTime<5e3?(this.i+=t.value,this.o.push(t)):(this.i=t.value,this.o=[t]),this.t?.(t)}}const p=(t,n,e={})=>{try{const i=t.filter(t=>PerformanceObserver.supportedEntryTypes.includes(t));if(i.length>0){const t=new PerformanceObserver(t=>{queueMicrotask(()=>{const e=t.getEntries();i.length>1&&e.sort((t,n)=>t.startTime+t.duration-(n.startTime+n.duration)),n(e)})});for(const n of i)t.observe({type:n,buffered:!0,...e});return t}}catch{}},b=t=>globalThis.PerformanceObserver?.supportedEntryTypes?.includes("soft-navigation")&&"function"==typeof globalThis.PerformanceSoftNavigation?.prototype?.getLargestInteractionContentfulPaint&&t&&t.reportSoftNavs,T=(t,n)=>{if(t.set(n.navigationId,n),t.size>2){const n=t.keys().next().value;void 0!==n&&t.delete(n)}},y=t=>{let n=!1;return()=>{n||(t(),n=!0)}};class _{l}const E=t=>{document.prerendering?addEventListener("prerenderingchange",t,!0):t()},M=[1800,3e3],L=(t,n={})=>{const a=b(n);E(()=>{const c=v(n,_),f=l();let h,d=g("FCP");const u=p(["paint"],t=>{for(const n of t)"first-contentful-paint"===n.name&&(u.disconnect(),n.startTime<f.firstHiddenTime&&(d.value=Math.max(n.startTime-r(),0),d.entries.push(n),d.navigationId=n.navigationId||d.navigationId,h(!0)))});if(u&&(h=o(t,d,M,n.reportAllChanges),i(i=>{d=g("FCP",-1,"back-forward-cache",d.navigationId,d.navigationInteractionId,d.navigationURL,e()),h=o(t,d,M,n.reportAllChanges),s(()=>{d.value=performance.now()-i.timeStamp,h(!0)})})),a){p(["soft-navigation"],e=>{e.forEach(e=>{c.l&&e.navigationId&&T(c.l,e);const i=Math.max((e.presentationTime||e.paintTime||0)-e.startTime,0);d=g("FCP",i,"soft-navigation",e.navigationId,e.interactionId,e.name,e.startTime),h=o(t,d,M,n.reportAllChanges),h(!0)})},n)}})},w=[.1,.25];let P=0,I=1/0,k=0;const C=t=>{for(const n of t)n.interactionId&&(I=Math.min(I,n.interactionId),k=Math.max(k,n.interactionId),P=k?(k-I)/7+1:0)};let F;const N=()=>F?P:performance.interactionCount??0,B=()=>{"interactionCount"in performance||F||(F=p(["event"],C,{durationThreshold:0}))};class S{u=0;v=[];m=new Map;p;T;_(){return N()-this.u}M(){this.u=N(),this.v.length=0,this.m.clear()}L(t){const n=this._(),e=Math.min(this.v.length-1,Math.floor(n/50));return!n||-1!==e||"soft-navigation"!==t&&"back-forward-cache"!==t?this.v[e]:{P:8,id:-1,entries:[]}}h(t){if(this.p?.(t),!t.interactionId)return;const n=this.v.at(-1);let e=this.m.get(t.interactionId);if(e||this.v.length<10||t.duration>n.P){if(e?t.duration>e.P?(e.entries=[t],e.P=t.duration):t.duration===e.P&&t.startTime===e.entries[0].startTime&&e.entries.push(t):(e={id:t.interactionId,entries:[t],P:t.duration},this.m.set(e.id,e),this.v.push(e)),this.v.sort((t,n)=>n.P-t.P),this.v.length>10){const t=this.v.splice(10);for(const n of t)this.m.delete(n.id)}this.T?.(e)}}}const q=t=>{const n="requestIdleCallback"in globalThis?1e3:0,e=globalThis.requestIdleCallback||setTimeout,i=globalThis.cancelIdleCallback||clearTimeout;if("hidden"===document.visibilityState)t();else{const o=y(t);let s=-1;const a=()=>{i(s),o()};addEventListener("visibilitychange",a,{once:!0,capture:!0}),s=e(()=>{removeEventListener("visibilitychange",a,{capture:!0}),o()},{timeout:n})}},A=[200,500];class H{p;l;h(t){this.p?.(t)}}const O=[2500,4e3],U=[800,1800],V=t=>{document.prerendering?E(()=>V(t)):"complete"!==document.readyState?addEventListener("load",()=>V(t),!0):setTimeout(t)};return t.CLSThresholds=w,t.FCPThresholds=M,t.INPThresholds=A,t.LCPThresholds=O,t.TTFBThresholds=U,t.onCLS=(t,n={})=>{const a=l();L(y(()=>{let r,c=g("CLS",0);const f=v(n,m),h=(e,i,s,a,h)=>{c=g("CLS",0,e,i,s,a,h),f.i=0,r=o(t,c,w,n.reportAllChanges)},d=(t=!1)=>{f.i>c.value&&(c.value=f.i,c.entries=f.o),r(t)},l=t=>{d(!0),h("soft-navigation",t.navigationId,t.interactionId,t.name,t.startTime)},u=t=>{for(const n of t)"soft-navigation"!==n.entryType?f.h(n):l(n);d()},T=["layout-shift"];b(n)&&T.push("soft-navigation");const y=p(T,u);y&&(r=o(t,c,w,n.reportAllChanges),a.onHidden(()=>{u(y.takeRecords()),r(!0)}),i(()=>{h("back-forward-cache",c.navigationId,c.navigationInteractionId,c.navigationURL,e()),s(r)}),setTimeout(r))}))},t.onFCP=L,t.onINP=(t,n={})=>{if(!globalThis.PerformanceEventTiming||!("interactionId"in PerformanceEventTiming.prototype))return;const s=l();E(()=>{B();let a,r=g("INP");const c=v(n,S),f=(e,i,s,f,h)=>{c.M(),r=g("INP",-1,e,i,s,f,h),a=o(t,r,A,n.reportAllChanges)},h=()=>{const t=c.L(r.navigationType);t&&t.P!==r.value&&(r.value=t.P,r.entries=t.entries,a())},d=t=>{h(),a(!0),f("soft-navigation",t.navigationId,t.interactionId,t.name,t.startTime)},l=(t,n=!1)=>{q(()=>{for(const n of t)"soft-navigation"!==n.entryType?c.h(n):d(n);h(),n&&a(!0)})},u=["event","first-input"];b(n)&&u.push("soft-navigation");const m=p(u,l,{...n,durationThreshold:n.durationThreshold??40});a=o(t,r,A,n.reportAllChanges),m&&(s.onHidden(()=>{l(m.takeRecords(),!0)}),i(()=>{f("back-forward-cache",r.navigationId,r.navigationInteractionId,r.navigationURL,e())}))})},t.onLCP=(t,n={})=>{let a=!1;const c=b(n);E(()=>{let f,h=l(),d=g("LCP");const u=v(n,H),m=(e,i,s,r,c)=>{d=g("LCP",-1,e,i,s,r,c),f=o(t,d,O,n.reportAllChanges),a=!1,"soft-navigation"===e&&(h=l(!0))},b=t=>{u.l&&t.navigationId&&T(u.l,t),a||f(!0),m("soft-navigation",t.navigationId,t.interactionId,t.name,t.startTime);const n=t.getLargestInteractionContentfulPaint?.();n&&y([n])},y=t=>{n.reportAllChanges||c||(t=t.slice(-1));for(const n of t){if(!n)continue;if("soft-navigation"===n.entryType){b(n);continue}let t=0,e=[],i=n.startTime;if("largest-contentful-paint"===n.entryType)t=Math.max(n.startTime-r(),0),u.h(n),e=[n];else if("interaction-contentful-paint"===n.entryType){const o=n;if(!d.navigationId)continue;if("interactionId"in o&&o.interactionId!=d.navigationInteractionId)continue;i=o.largestContentfulPaint?.renderTime||0,t=Math.max(i-n.startTime,0),o.largestContentfulPaint&&(u.h(o.largestContentfulPaint),e=[o.largestContentfulPaint])}i<h.firstHiddenTime&&(d.value=t,d.entries=e,f())}},_=["largest-contentful-paint"];c&&_.push("interaction-contentful-paint","soft-navigation");const E=p(_,y);if(E){f=o(t,d,O,n.reportAllChanges);const r=["keydown","click","visibilitychange"],h=t=>{if(t.isTrusted&&!a){const t=d.id;q(()=>{if(!a){if(!c){E.disconnect();for(const t of r)removeEventListener(t,h,{capture:!0})}t===d.id&&(a=!0,f(!0))}})}};for(const t of r)addEventListener(t,h,{capture:!0});i(i=>{m("back-forward-cache",d.navigationId,d.navigationInteractionId,d.navigationURL,e()),f=o(t,d,O,n.reportAllChanges),s(()=>{d.value=performance.now()-i.timeStamp,a=!0,f(!0)})})}})},t.onTTFB=(t,n={})=>{const s=b(n);let c=g("TTFB"),f=o(t,c,U,n.reportAllChanges);V(()=>{const h=a();if(h){const a=h.responseStart;if(c.value=Math.max(a-r(),0),c.entries=[h],f(!0),i(()=>{c=g("TTFB",0,"back-forward-cache",c.navigationId,c.navigationInteractionId,c.navigationURL,e()),f=o(t,c,U,n.reportAllChanges),f(!0)}),s){p(["soft-navigation"],e=>{e.forEach(e=>{e.navigationId&&(c=g("TTFB",0,"soft-navigation",e.navigationId,e.interactionId,e.name,e.startTime),c.entries=[e],f=o(t,c,U,n.reportAllChanges),f(!0))})},n)}}})},t}({});
    const reportMetric = ({ name, value, id }) => {
      if (!view || !Number.isFinite(value)) return;
      const metrics = view.metrics ||= new Set();
      if (metrics.has(id)) return;
      metrics.add(id);
      engagement("web_vital", { metric: name, value });
    };
    for (const listen of [webVitals.onFCP, webVitals.onLCP, webVitals.onCLS, webVitals.onINP]) {
      try { listen(reportMetric); } catch { /* Unsupported browser. */ }
    }
  }

  function begin() {
    if (!agreed() || skip) return;
    view = { shown: 0, since: document.hidden ? 0 : performance.now(), deepest: 0 };
    send("page_view");
    if (watching) return;
    watching = true;
    document.addEventListener("click", countClick, true);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && view?.scrolled) milestones();
    });
    observePerformance();
    let idle;
    addEventListener("scroll", () => { if (view) view.scrolled = true; clearTimeout(idle); idle = setTimeout(() => { if (view) view.deepest = Math.max(view.deepest, depth()); milestones(); }, 250); }, { passive: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); else if (view) view.since ||= performance.now(); });
    addEventListener("pagehide", () => {
      if (!view) return;
      if (view.scrolled) milestones();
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
      card.innerHTML = '<p><strong>Can we count your visit?</strong> One cookie helps us measure visits, clicks, scrolling, form activity and page performance. No ads, and nothing you type in a form. <a href="/privacy">Privacy policy</a></p>'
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
