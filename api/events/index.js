"use strict";
// Passes visit counts to PostHog for visitors who allowed it. Every value is checked against a fixed
// list or a strict pattern, and the address is shortened first. Forms and their answers never come here.
const { isIP } = require("node:net");
const SITE = "gracious-gardens";
const origins = new Set(["https://graciousgardens-eb5.com", "https://www.graciousgardens-eb5.com"]);
const hosts = ["https://us.i.posthog.com", "https://eu.i.posthog.com"];
const screens = { phone: "Mobile", tablet: "Tablet", desktop: "Desktop" };
const channels = ["direct", "referral", "paid-search", "paid-social", "email", "social"];

const text = (value, pattern) => typeof value === "string" && pattern.test(value) ? value : undefined;
const whole = (value, low, high) => Number.isInteger(value) && value >= low && value <= high ? value : undefined;
const tag = value => text(value, /^[\w .-]{1,60}$/);
const pick = (list, agent) => list.find(([, pattern]) => pattern.test(agent))?.[0];
const browsers = [["Microsoft Edge", /\bEdg(e|A|iOS)?\//], ["Samsung Internet", /SamsungBrowser\//], ["Opera", /\bOPR\//], ["Chrome iOS", /CriOS\//],
  ["Firefox iOS", /FxiOS\//], ["Firefox", /Firefox\//], ["Chrome", /Chrome\//], ["Mobile Safari", /Mobile\/.*Safari\//], ["Safari", /Version\/.*Safari\//]];
const systems = [["iOS", /iPhone|iPad|iPod/], ["Android", /Android/], ["Windows", /Windows NT/], ["Chrome OS", /CrOS/], ["Mac OS X", /Mac OS X/], ["Linux", /Linux/]];

// Enough of an address to find a city, and not enough to find a person.
function shorten(header) {
  const address = String(header || "").split(",")[0].trim().replace(/^\[([^\]]+)\](:\d+)?$/, "$1")
    .replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, "$1").replace(/^::ffff:(?=\d+\.)/i, "");
  if (isIP(address) === 4) return /^(10|127|0|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(address) ? undefined : address.replace(/\d+$/, "0");
  if (isIP(address) !== 6 || /^(::|f[cd]|fe[89ab])/i.test(address)) return undefined;
  const [left, right = ""] = address.split("::"), head = left.split(":"), tail = right ? right.split(":") : [];
  const full = address.includes("::") ? [...head, ...Array(8 - head.length - tail.length).fill("0"), ...tail] : head;
  return full.slice(0, 3).join(":") + "::";
}

// Convert approved categories to PostHog properties. Raw browser details never pass through.
function engagementFields(body) {
  const { event, metric, value, percent, placement, action, destination } = body;
  if (event === "scroll_depth" && [25, 50, 75, 100].includes(percent)) return { scrolled_percent: percent };
  if (event === "web_vital" && ["FCP", "LCP", "INP", "CLS"].includes(metric) &&
      Number.isFinite(value) && value >= 0 && value <= (metric === "CLS" ? 100 : 3600000)) {
    return { [`$web_vitals_${metric}_value`]: value };
  }
  if (!["header", "footer", "hero", "form", "body"].includes(placement)) return null;
  if (event === "brochure_download") return { placement, stage: "link_click" };
  if (event === "outbound_click" && ["external", "booking"].includes(destination)) return { placement, destination };
  if (event === "cta_clicked" && ["booking", "brochure", "submit", "email", "phone", "external", "consultation",
      "contact", "property", "other"].includes(action)) return { placement, action };
  return null;
}

function build(body, headers) {
  const path = text(body.path, /^\/[\w/.-]{0,150}$/), visitor = text(body.visitor, /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  const visit = text(body.visit, /^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  if (!path || !visitor || !visit || !Object.hasOwn(screens, body.screen || "") || !channels.includes(body.channel)) return null;
  const agent = String(headers["user-agent"] || ""), ip = shorten(headers["x-forwarded-for"]), visits = whole(body.visits, 1, 9999);
  const shared = { $process_person_profile: false, ...(ip ? { $ip: ip } : { $geoip_disable: true }), $session_id: visit, $lib: SITE, site: SITE, environment: origins.has(headers.origin) ? "production" : "preview",
    $current_url: headers.origin + path, $host: new URL(headers.origin).host, $pathname: path,
    $device_type: screens[body.screen], $browser: pick(browsers, agent), $os: pick(systems, agent),
    $browser_language: text(body.language, /^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$/i), visit_number: visits, returning: visits > 1, channel: body.channel };
  const make = (event, properties) => ({ event, distinct_id: visitor, timestamp: new Date().toISOString(), properties: { ...shared, ...properties } });
  const fields = engagementFields(body);
  if (fields) return [make(body.event === "web_vital" ? "$web_vitals" : body.event, fields)];
  if (body.event === "page_view") {
    const from = text(body.from, /^[a-z0-9.-]{1,100}$/i);
    return [make("$pageview", { $referring_domain: from || "$direct", $referrer: from ? "https://" + from : "$direct",
      utm_source: tag(body.source), utm_medium: tag(body.medium), utm_campaign: tag(body.campaign) }), make("page_view", { page_path: path }),
      ...(path === "/" ? [make("property_viewed", { property_path: path })] : [])];
  }
  if (body.event === "page_leave") {
    const seconds = whole(body.seconds, 0, 86400), scroll = whole(body.scroll, 0, 100);
    return [make("$pageleave", { $prev_pageview_pathname: path, $prev_pageview_duration: seconds,
      $prev_pageview_max_scroll_percentage: scroll === undefined ? undefined : scroll / 100, seconds_on_page: seconds, scrolled_percent: scroll })];
  }
  if (body.event === "contact_click" && ["phone", "email"].includes(body.method)) return [make("contact_click", { method: body.method, page_path: path })];
  if (body.event === "form_accepted" && text(body.form, /^[a-z-]{1,30}$/)) return [make("form_accepted", { form_kind: body.form })];
  return null;
}

// A shared ceiling per instance. It keeps no addresses.
function limiter(most = 600) {
  let minute, count;
  return () => {
    const now = Math.floor(Date.now() / 60000);
    if (minute !== now) { minute = now; count = 0; }
    return ++count <= most;
  };
}

function handler({ env = process.env, send = fetch, permit = limiter() } = {}) {
  const done = status => ({ status, headers: { "Cache-Control": "no-store" } });
  return async (context, req) => {
    const { headers } = req;
    if (!origins.has(headers.origin) && !(env.AZURE_SITE_HOST && headers.origin === "https://" + env.AZURE_SITE_HOST)) return done(403);
    if (Buffer.byteLength(req.rawBody || JSON.stringify(req.body || {})) > 1400) return done(413);
    if (headers["sec-gpc"] === "1" || headers.dnt === "1") return done(204);
    const batch = req.body && typeof req.body === "object" ? build(req.body, headers) : null;
    if (!batch) return done(400);
    if (!permit()) return done(429);
    const { POSTHOG_PROJECT_TOKEN: token, POSTHOG_HOST: host } = env;
    if (!token || !hosts.includes(host)) return done(204);
    try {
      const response = await send(host + "/batch/", { method: "POST", headers: { "Content-Type": "application/json" }, redirect: "error",
        signal: AbortSignal.timeout(2500), body: JSON.stringify({ api_key: token, batch }) });
      if (!response.ok) context.log.warn("PostHog refused a count: " + response.status);
    } catch { context.log.warn("PostHog could not be reached"); } // A lost count never becomes a visitor's problem.
    return done(204);
  };
}

module.exports = handler();
module.exports.handler = handler;
