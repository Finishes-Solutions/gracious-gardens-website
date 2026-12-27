"use strict";
// Visit counts: what is accepted, what is passed to PostHog and what is refused. Nothing is really sent.
const test = require("node:test");
const assert = require("node:assert/strict");
const { handler } = require("../api/events/index.js");
const origin = "https://www.graciousgardens-eb5.com";
const env = { POSTHOG_PROJECT_TOKEN: "phc_test", POSTHOG_HOST: "https://us.i.posthog.com", AZURE_SITE_HOST: "preview.test" };
const good = { event: "page_view", path: "/contact", visitor: "11111111-2222-4333-8444-555555555555", visit: "01890000-0000-7000-8000-000000000000", visits: 2, screen: "phone", language: "en-US", channel: "referral", from: "www.google.com" };
async function post(body, headers = {}, options = {}) {
  const sent = [];
  const run = handler({ env, send: async (url, init) => { sent.push({ url, ...JSON.parse(init.body) }); return { ok: true }; }, ...options });
  const { status } = await run({ log: { warn() {} } }, { body, headers: { origin, "user-agent": "Mozilla/5.0 (iPhone) Version/18.0 Mobile/15E148 Safari/604.1", "x-forwarded-for": "203.0.113.77:5123", ...headers } });
  return { status, sent };
}

test("a page view reaches PostHog with a shortened address and no extra fields", async () => {
  const { status, sent: [{ url, api_key, batch }] } = await post({ ...good, email: "casey@example.test" });
  assert.equal(status, 204);
  assert.equal(url, "https://us.i.posthog.com/batch/");
  assert.equal(api_key, "phc_test");
  assert.deepEqual(batch.map(e => e.event), ["$pageview", "page_view"]);
  const { properties } = batch[0];
  assert.equal(properties.$current_url, origin + "/contact");
  assert.equal(properties.$ip, "203.0.113.0");
  assert.equal(properties.$os, "iOS");
  assert.equal(properties.$process_person_profile, false);
  assert.doesNotMatch(JSON.stringify(batch), /casey|113\.77/);
});

test("leaving, calling and sending a form are counted without details", async () => {
  assert.equal((await post({ ...good, event: "page_leave", seconds: 12, scroll: 80 })).sent[0].batch[0].event, "$pageleave");
  assert.equal((await post({ ...good, event: "contact_click", method: "phone" })).sent[0].batch[0].properties.method, "phone");
  assert.equal((await post({ ...good, event: "form_accepted", form: "home" })).sent[0].batch[0].properties.form_kind, "home");
});

test("other sites, odd values and visitors who object are left out", async () => {
  assert.equal((await post(good, { origin: "https://example.test" })).status, 403);
  assert.equal((await post(good, { origin: "https://preview.test" })).status, 204);
  for (const change of [{ event: "other" }, { path: "/a?email=x" }, { visitor: "me" }, { visit: "x" }, { screen: "watch" }, { channel: "x" }, { event: "contact_click", method: "fax" }, { event: "form_accepted", form: "A name" }]) {
    const { status, sent } = await post({ ...good, ...change });
    assert.equal(status, 400, JSON.stringify(change));
    assert.equal(sent.length, 0);
  }
  assert.equal((await post({ ...good, from: "x".repeat(1500) })).status, 413);
  for (const signal of [{ "sec-gpc": "1" }, { dnt: "1" }]) assert.deepEqual(await post(good, signal), { status: 204, sent: [] });
  assert.equal((await post(good, {}, { permit: () => false })).status, 429);
});

test("a missing setting or a PostHog outage never troubles the visitor", async () => {
  assert.deepEqual(await post(good, {}, { env: {} }), { status: 204, sent: [] });
  assert.equal((await post(good, {}, { send: async () => { throw new Error("down"); } })).status, 204);
});

// Marketing instrumentation tests use a mocked server and never send visitor data.
test("engagement uses fixed categories and numeric Web Vitals only", async t => {
  const capture=async input=>{
    const {status,sent}=await post({...good,...input});
    return {status,batch:sent[0]?.batch};
  };
  for (const [input, name] of [
    [{event:"web_vital",metric:"CLS",value:0.032}, "$web_vitals"],
    [{event:"scroll_depth",percent:75}, "scroll_depth"],
    [{event:"cta_clicked",placement:"hero",action:"booking"}, "cta_clicked"],
    [{event:"outbound_click",placement:"body",destination:"booking"}, "outbound_click"],
    [{event:"brochure_download",placement:"footer"}, "brochure_download"]
  ]) {
    const {status,batch}=await capture({...input, url:"secret", message:"secret"});
    assert.equal(status,204);
    assert.equal(batch[0].event,name);
    assert.doesNotMatch(JSON.stringify(batch),/secret/);
    if (name === "$web_vitals") assert.equal(batch[0].properties.$web_vitals_CLS_value,0.032);
  }
  for (const bad of [{event:"web_vital",metric:"email",value:10},{event:"scroll_depth",percent:88},
    {event:"cta_clicked",placement:"hero",action:"free text"},{event:"consultation_booked"}]) {
    assert.equal((await capture(bad)).status,400);
  }
  const view = await capture({event:"page_view", path:"/"});
  assert.equal(view.batch.filter(x=>x.event==="property_viewed").length,1);
  assert.equal(view.batch.filter(x=>x.event==="$pageview").length,1);
});
