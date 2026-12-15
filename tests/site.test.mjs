import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import axe from 'axe-core';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const read = name => readFileSync(site + name, 'utf8');
const config = JSON.parse(read('staticwebapp.config.json'));
const origin = 'https://www.graciousgardens-eb5.com';
const paths = readdirSync(site).filter(name => name.endsWith('.html') && name !== '404.html')
  .map(name => name === 'index.html' ? '/' : '/' + name);
const missing = '/missing/nested-page';
const file = path => path === '/' ? 'index.html' : path.slice(1);
let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
after(async () => { await browser?.close(); });

// Replay the shipped files and security headers. Never send analytics or contact requests.
async function visit(t, path, width = 390, mode = 'enabled') {
  const page = await browser.newPage({
    viewport: { width, height: width > 900 ? 768 : 844 },
    javaScriptEnabled: mode !== 'disabled',
  });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || (mode === 'failed' && url.pathname === '/assets/site.js')) {
      return route.abort();
    }
    const error = url.pathname === missing;
    const name = error ? config.responseOverrides['404'].rewrite.slice(1) : file(url.pathname);
    if (!existsSync(site + name)) return route.fulfill({ status: 404 });
    return route.fulfill({
      path: site + name, headers: config.globalHeaders,
      status: error ? config.responseOverrides['404'].statusCode : 200
    });
  });
  const response = await page.goto(origin + path);
  assert.equal(response.status(), path === missing ? 404 : 200);
  return page;
}

test('discovery, metadata, local files and fragments agree', async t => {
  assert.ok(read('robots.txt').includes('Sitemap: ' + origin + '/sitemap.xml'));
  const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(urls.sort(), paths.map(path => origin + path).sort());
  const ids = new Map();
  const links = [];
  for (const path of [...paths, missing]) {
    const page = await visit(t, path, 1366, 'disabled');
    const localIds = await page.locator('[id]').evaluateAll(nodes => nodes.map(node => node.id));
    assert.equal(new Set(localIds).size, localIds.length);
    ids.set(path, new Set(localIds));
    assert.equal(await page.locator('h1').count(), 1);
    assert.equal(await page.locator('img:not([alt])').count(), 0);
    links.push(...await page.locator('a').evaluateAll(nodes => nodes.map(node => node.href)));
    const assets = await page.evaluate(() => [
      ...Array.from(document.querySelectorAll('img,script[src]'), node => node.src),
      ...Array.from(document.querySelectorAll('link:not([rel=canonical])'), node => node.href),
      ...Array.from(document.querySelectorAll('img[srcset]')).flatMap(img =>
        img.srcset.split(',').map(item => new URL(item.trim().split(' ')[0], document.baseURI).href))
    ]);
    for (const src of assets.map(url => new URL(url))) {
      if (src.origin === origin) assert.ok(existsSync(site + src.pathname), src.href);
    }
    if (path === missing) {
      assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex');
      continue;
    }
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), origin + path);
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    const entry = ld['@graph'].find(node => node['@id'] === origin + path + '#webpage');
    assert.equal(entry.url, origin + path);
    assert.equal(entry.name, await page.title());
    assert.equal(entry.description, await page.locator('meta[name=description]').getAttribute('content'));
    assert.ok(ld['@graph'].some(node => node['@id'] === entry.publisher['@id']));
    assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'), entry.url);
  }
  for (const link of links.map(url => new URL(url))) {
    if (link.protocol === 'mailto:') assert.equal(link.search, '');
    if (link.origin !== origin) continue;
    assert.ok(ids.has(link.pathname), link.href);
    if (link.hash) assert.ok(ids.get(link.pathname).has(link.hash.slice(1)), link.href);
  }
});

for (const path of [...paths, missing]) {
  test(path + ' supports keyboard navigation, reflow and accessible content', async t => {
    const page = await visit(t, path);
    const menu = page.getByRole('button', { name: 'Menu' });
    const nav = page.locator('#site-nav');
    await menu.focus();
    await page.keyboard.press('Enter');
    for (const name of ['Project', 'About', 'Contact']) {
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(':focus').innerText(), name);
    }
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.locator(':focus').innerText(), 'About');
    await page.keyboard.press('Escape');
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    assert.ok(await menu.evaluate(el => el === document.activeElement));
    await menu.click();
    await page.locator('main').focus();
    assert.equal(await nav.isVisible(), false);
    if (path === missing) {
      await page.locator('.skip-link').focus();
      await page.keyboard.press('Enter');
      assert.equal(page.url(), origin + missing + '#main');
      assert.equal(await page.locator(':focus').getAttribute('id'), 'main');
    }
    await page.evaluate(axe.source);
    for (const width of [320, 1366]) {
      await page.setViewportSize({ width, height: 768 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(await nav.isVisible(), width > 900);
      const violations = await page.evaluate(async () => {
        const result = await window.axe.run({ runOnly: { type: 'tag',
          values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] } });
        return result.violations.map(v => [v.id, v.nodes.map(n => n.target)]);
      });
      assert.deepEqual(violations, []);
    }
  });
}

test('published statistics are stable with motion, without scripts and after scrolling', async t => {
  for (const path of ['/', '/about.html']) {
    const raw = await visit(t, path, 390, 'disabled');
    const expected = await raw.locator('.stats-grid').innerText();
    assert.match(expected, path === '/' ? /10 buildings[\s\S]+\$800,000/ : /25\+ years[\s\S]+90\+ assets/);
    for (const width of [390, 1366]) {
      const page = await visit(t, path, width);
      const stats = page.locator('.stats-grid');
      assert.equal(await stats.innerText(), expected);
      const before = await stats.ariaSnapshot();
      assert.match(before, path === '/' ? /10 buildings[\s\S]+\$800,000/ : /25\+ years/);
      await stats.evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await stats.innerText(), expected);
      assert.equal(await stats.ariaSnapshot(), before);
    }
  }
});

test('navigation survives disabled or failed scripts at narrow widths', async t => {
  for (const mode of ['disabled', 'failed']) {
    const page = await visit(t, '/contact.html', 320, mode);
    assert.ok(await page.locator('#site-nav').isVisible());
    assert.ok(await page.locator('.nav-toggle').isHidden());
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
  }
});

test('contact click events send only the page and placement', async t => {
  const page = await visit(t, '/contact.html?test=private');
  const events = await page.evaluate(() => {
    document.addEventListener('click', event => event.preventDefault());
    for (const selector of ['header .btn', '.hero-note a', 'footer a[href="/"]']) {
      document.querySelector(selector).click();
    }
    return window.dataLayer.filter(row => row[0] === 'event').map(row => Array.from(row));
  });
  assert.deepEqual(events, [
    ['event', 'booking_click', { page: '/contact.html', placement: 'header' }],
    ['event', 'email_click', { page: '/contact.html', placement: 'hero' }],
  ]);
});
