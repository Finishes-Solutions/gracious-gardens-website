// Read-only checks of the static responses, without JavaScript or WebGL.
import assert from 'node:assert/strict';

const host = new URL(process.argv[2]).origin;
const canonical = 'https://www.graciousgardens-eb5.com';
const pages = ['/', '/about.html', '/contact.html', '/privacy.html'];

async function request(path, expected) {
  const response = await fetch(host + path, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  console.log(response.status, path, response.headers.get('location') || '');
  assert.equal(response.status, expected, path);
  if (expected===200) assert.doesNotMatch(response.headers.get('x-robots-tag') || '', /\b(noindex|nofollow|none)\b/i, path);
  return response;
}

const robots = await (await request('/robots.txt', 200)).text();
assert.match(robots, /^User-agent:\s*\*\s+Allow:\s*\/\s*$/im);
assert.doesNotMatch(robots, /^Disallow:\s*\//im);
assert.ok(robots.includes('Sitemap: '+canonical+'/sitemap.xml'));
const sitemap = await (await request('/sitemap.xml', 200)).text();
assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]).sort(), pages.map(p=>canonical+p).sort());
const guide = await request('/llms.txt', 200);
assert.match(guide.headers.get('content-type'), /^text\/plain/i);
const links = [...(await guide.text()).matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map(m=>new URL(m[1]));
assert.deepEqual([...new Set(links.map(url=>url.origin+url.pathname))].sort(), pages.map(p=>canonical+p).sort());
for (const page of pages) {
  const html = await (await request(page, 200)).text();
  assert.doesNotMatch(html, /<meta[^>]+(?:noindex|nofollow)/i);
  for(const link of links.filter(url=>url.pathname===page && url.hash)) {
    assert.ok(html.includes('id="'+link.hash.slice(1)+'"'),link.href);
  }
  assert.ok(html.includes('rel="canonical" href="' + canonical + page + '"'));
  assert.ok(html.includes('application/ld+json'));
  const alias = page === '/' ? '/index.html' : page.replace('.html', '');
  const redirect = await request(alias, 301);
  assert.equal(new URL(redirect.headers.get('location'), host).href, host + page);
}
await request('/assets/photos/gg-groundbreaking.jpg', 200);
const error = await (await request('/test/missing-page', 404)).text();
assert.ok(error.includes('name="robots" content="noindex"'));
