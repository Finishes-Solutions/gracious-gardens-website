// Read-only smoke test for Azure's actual routing. Run after upload, outside the offline suite.
import assert from 'node:assert/strict';

const host = new URL(process.argv[2]).origin;
const canonical = 'https://www.graciousgardens-eb5.com';
const pages = ['/', '/about.html', '/contact.html', '/privacy.html'];

async function request(path, expected) {
  const response = await fetch(host + path, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  console.log(response.status, path, response.headers.get('location') || '');
  assert.equal(response.status, expected, path);
  return response;
}

for (const page of pages) {
  const html = await (await request(page, 200)).text();
  assert.ok(html.includes('rel="canonical" href="' + canonical + page + '"'));
  assert.ok(html.includes('application/ld+json'));
  const alias = page === '/' ? '/index.html' : page.replace('.html', '');
  const redirect = await request(alias, 301);
  assert.equal(new URL(redirect.headers.get('location'), host).href, host + page);
}
await request('/robots.txt', 200);
await request('/sitemap.xml', 200);
await request('/assets/photos/gg-groundbreaking.jpg', 200);
const error = await (await request('/test/missing-page', 404)).text();
assert.ok(error.includes('name="robots" content="noindex"'));
