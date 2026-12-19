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
async function visit(t, path, width = 390, mode = 'enabled', options = {}) {
  const page = await browser.newPage({
    viewport: { width, height: width > 900 ? 768 : 844 },
    ...options,
    javaScriptEnabled: mode !== 'disabled',
    reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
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
    if (link.pathname.startsWith('/assets/')) {
      assert.ok(existsSync(site + link.pathname), link.href);
      continue;
    }
    assert.ok(ids.has(link.pathname), link.href);
    if (link.hash) assert.ok(ids.get(link.pathname).has(link.hash.slice(1)), link.href);
  }
});

for (const path of [...paths, missing]) {
  test(path + ' supports keyboard navigation, reflow and accessible content', async t => {
    const page = await visit(t, path);
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      const text = document.querySelectorAll('h1, h2, h3, em, p, a, .brand-name, button');
      return {
        loaded: [...document.fonts].some(font => font.family === 'Figtree' && font.status === 'loaded'),
        families: [...new Set([...text].map(el => getComputedStyle(el).fontFamily.split(',')[0]))],
      };
    });
    assert.deepEqual(fonts, { loaded: true, families: ['Figtree'] });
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

test('rendering controls work in both directions with reduced motion', async t => {
  for (const width of [390, 1366]) {
    const page = await visit(t, '/', width, 'reduced');
    const hero = page.locator('.hero');
    const next = hero.getByRole('button', { name: 'Next rendering' });
    const previous = hero.getByRole('button', { name: 'Previous rendering' });
    const rendering = hero.locator('.is-active img');
    const slides = [];
    for (let i = 0; i < 4; i++) {
      await rendering.evaluate(img => img.decode());
      assert.ok(await rendering.evaluate(img => img.checkVisibility({ opacityProperty: true })));
      const src = await rendering.getAttribute('src');
      slides.push(src);
      await next.click();
      await hero.locator(`.is-active img:not([src="${src}"])`).waitFor();
    }
    assert.equal(new Set(slides).size, 4);
    assert.equal(await rendering.getAttribute('src'), slides[0]);
    await previous.press('Enter');
    await hero.locator(`.is-active img[src="${slides.at(-1)}"]`).waitFor();
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
  }
});

test('pressing Escape in the gallery returns focus to the selected rendering', async t => {
  const page = await visit(t, '/', 1366, 'reduced');
  const thumbnail = page.locator('.gallery-item').nth(1);
  await thumbnail.press('Enter');
  const gallery = page.getByRole('dialog');
  await gallery.waitFor();
  assert.equal(await gallery.locator('img').getAttribute('src'), await thumbnail.getAttribute('href'));
  assert.ok(await gallery.evaluate(el => el.contains(document.activeElement)));
  const note=gallery.locator('.visual-note');
  assert.ok(await note.locator('p').isHidden());
  await note.locator('summary').press('Enter');
  assert.match(await note.innerText(),/for reference only/);
  await page.keyboard.press('Escape');
  await gallery.waitFor({ state: 'hidden' });
  assert.ok(await thumbnail.evaluate(el => el === document.activeElement));
});

test('rendering notes work without scripts and leave investor disclosures visible', async t => {
  for (const path of ['/','/contact.html']) {
    const page=await visit(t,path,320,'disabled');
    const note=page.locator('figcaption .visual-note');
    const copy=note.locator('p');
    assert.ok(await copy.isHidden());
    await note.locator('summary').click();
    assert.ok(await copy.isVisible());
    assert.match(await copy.innerText(),/for reference only[\s\S]+do not represent the final design/);
    assert.match(await page.locator('footer').innerText(),/loss of capital/);
  }
});

test('plan and AR notes show the same reference disclaimer on request', async t => {
  const page=await visit(t,'/#apartments/unit/111',390,'reduced',{hasTouch:true});
  const explorer=page.locator('#apartments');
  const copy=explorer.locator('.apt-notes .visual-disclaimer');
  const trigger=explorer.getByRole('button',{name:'About the plans and finishes',exact:true});
  await trigger.waitFor();
  assert.doesNotMatch(await explorer.innerText(),/for reference only|Illustrative furnishings/);
  await trigger.tap();
  const wording=await copy.innerText();
  assert.match(wording,/for reference only[\s\S]+layouts, finishes, furnishings and views shown do not represent the final design/);
  assert.ok(await copy.isVisible());
  await explorer.getByRole('button',{name:'Close plan notes'}).tap();
  assert.ok(await copy.isHidden());
  await explorer.locator('.apt-ar').tap();
  const note=explorer.locator('.apt-ar-sheet .visual-note');
  assert.ok(await note.locator('p').isHidden());
  await note.locator('summary').tap();
  assert.ok(await note.locator('p').isVisible());
  assert.equal(await note.locator('p').innerText(),wording);
  await page.keyboard.press('Escape');
  await explorer.locator('.apt-ar').tap();
  assert.ok(await note.locator('p').isHidden());
});

test('the building rotates, changes lighting and falls back after losing WebGL', async t => {
  const page = await visit(t, '/', 390, 'reduced');
  const supported = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  if (!supported) {
    assert.ok(await page.locator('.model-view > img').isVisible());
    assert.ok(await page.locator('.model-pin').isHidden());
    return;
  }
  const pin = page.locator('.model-pin');
  await pin.click();
  const model = page.locator('.model-view canvas');
  const start = await model.screenshot();
  await page.getByRole('button', { name: 'Rotate building right' }).press('Enter');
  const rotated = await model.screenshot();
  assert.ok(!rotated.equals(start), 'Rotation must change the rendered building');
  await page.getByRole('button', { name: 'Reset view' }).press('Enter');
  const reset = await model.screenshot();
  assert.ok(!reset.equals(rotated), 'Reset must leave the rotated view');
  const dusk = page.getByRole('button', { name: 'Dusk', exact: true });
  const day = page.getByRole('button', { name: 'Day', exact: true });
  await dusk.press('Enter');
  const evening = await model.screenshot();
  assert.equal(await dusk.getAttribute('aria-pressed'), 'true');
  assert.equal(await day.getAttribute('aria-pressed'), 'false');
  assert.ok(!evening.equals(reset), 'The evening scene must look different');
  await day.press('Enter');
  await page.locator('.lighting button:first-child[aria-pressed="true"]').waitFor();

  const lost = await model.evaluate(canvas => {
    const extension = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
    extension?.loseContext();
    return !!extension;
  });
  if (lost) {
    await page.locator('.model-view > img').waitFor();
    assert.ok(await pin.isHidden());
    assert.equal(await page.locator('.model-view button').count(), 0);
  }
});

test('the camera tour pauses, resumes and hands control back on manual input', async t => {
  const page = await visit(t, '/', 1366);
  if (!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  await page.locator('.model-view canvas').waitFor();
  await page.locator('#building').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
  const button = name => page.getByRole('button', { name, exact: true });
  await button('Play tour').click();
  await button('Pause tour').click();
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await button('Full screen').click();
    await button('Exit full screen').click();
    await button('Full screen').waitFor();
  }
  await button('Resume tour').click();
  await button('Pause tour').waitFor();
  await button('Rotate building left').click();
  await button('Play tour').waitFor();
});

test('the project, rendering, investor information and booking still work without scripts', async t => {
  const page = await visit(t, '/', 390, 'disabled');
  assert.ok(await page.locator('header a[href^="https://bookings.cloud.microsoft/"]').isVisible());
  assert.equal(await page.locator('.hero').getByRole('button').count(), 0);
  for (const hash of ['#project-facts', '#what-is-eb5']) {
    await page.locator(`.hero a[href="${hash}"]`).first().click();
    assert.equal(page.url(), origin + '/' + hash);
    assert.ok(await page.locator(hash).isVisible());
  }
  const fallback = page.locator('.model-view > img');
  assert.ok(await fallback.isVisible());
  await fallback.evaluate(img => img.decode());
  assert.match(await page.locator('#project-approval').innerText(), /I-956F[\s\S]+separate petition/i);
  assert.match(await page.locator('#investment-minimum').innerText(), /\$800,000[\s\S]+January 1, 2027/);
  assert.match(await page.locator('footer').innerText(), /loss of capital and denial of immigration benefits/i);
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

test('apartment addresses, plan variants and areas match the drawing index and ADD-4', async t => {
  const page = await visit(t, '/', 1280, 'reduced');
  const { apartments, buildings } = await page.evaluate(async () => {
    const { apartments, buildings } = await import('/assets/housing.js');
    return { apartments, buildings };
  });
  assert.deepEqual(buildings.map(b => b.type), [1,2,1,3,2,1,2,2,1,1]);
  const expected = [];
  for (let b=1; b<=10; b++) for (const floor of [1,2,3]) {
    const slots = floor === 1 && b !== 4 ? [1,2,3,4,5,6,7,8] : [1,2,3,5,6,7,8];
    expected.push(...slots.map(s => b*100 + floor*10 + s));
  }
  assert.equal(expected.length, 219);
  assert.deepEqual(apartments.map(u => u.number), expected);
  assert.deepEqual(apartments.filter(u => u.accessible).map(u => u.number),
    [215,217,412,416,418,515,517,715,717,815,817]);
  for (const u of apartments) {
    const letter = u.slot === 2 && (u.level > 1 || u.building === 4) ? 'C'
      : [3,4,5,6].includes(u.slot) ? 'A' : 'B';
    assert.equal(u.code, letter + (u.accessible ? '-accessible' : ''));
    assert.equal(u.area, { A:545, B:812, C:1303, 'A-accessible':549, 'B-accessible':812, 'C-accessible':1302 }[u.code]);
    assert.equal(u.beds, { A:1, B:2, C:3 }[letter]);
  }
  for (const name of new Set(apartments.map(u => u.code))) {
    assert.ok(existsSync(site+'assets/plans/'+name+'.webp'));
  }
});

test('About opens the layout picker directly and keeps the tour in reach on small phones', async t => {
  const fallback = await visit(t, '/about.html', 320, 'disabled');
  assert.equal(await fallback.locator('[data-apartment-link]').getAttribute('href'), '/#project-facts');
  const page = await visit(t, '/about.html', 320, 'reduced', { viewport: {width:320,height:568} });
  await page.getByRole('link', {name:'Explore the apartment plans'}).click();
  const step = page.getByRole('button', {name:'Step inside'});
  await step.waitFor();
  assert.equal(page.url(), origin+'/#apartments');
  const bounds = await step.boundingBox();
  assert.ok(bounds.y + bounds.height <= 568, 'Step inside should be visible before scrolling');
  await page.setViewportSize({width:1280,height:800});
  await step.click();
  const map = page.locator('.apt-map-target');
  await map.waitFor();
  await page.setViewportSize({width:390,height:844});
  await map.waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Show location map'}).click();
  await map.waitFor();
});

test('reselecting a layout keeps the apartment chosen on the building floor', async t => {
  const page = await visit(t, '/#apartments/layout/1038', 390, 'reduced');
  await page.locator('.apt-filter [aria-pressed=true]').click();
  await page.locator('.apt-layouts [aria-current=true]').click();
  assert.equal(page.url(), origin+'/#apartments/layout/1038');
  await page.getByRole('button',{name:'View entire floor'}).click();
  assert.equal(page.url(), origin+'/#apartments/floor/10/3');
});

test('explore a building, select a floor, enter a furnished unit and return', async t => {
  const page = await visit(t, '/', 390, 'reduced');
  if (!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const explorer = page.locator('#apartments');
  const press = name => explorer.getByRole('button', { name, exact:true }).click();
  await page.getByRole('link', {name:'Explore apartments'}).click();
  await explorer.locator('.apt-primary').waitFor();
  await press('Buildings');
  await page.waitForFunction(() => document.querySelectorAll('.apt-pin:not([hidden])').length === 10);
  await explorer.locator('.apt-pin[aria-label="Building 4"]').click();
  await press('Exterior');
  await press('Cutaway');
  await explorer.locator('.apt-pin[aria-label="Floor 1"]').click();
  assert.equal(await explorer.locator('.apt-units button').count(), 7);
  await press('Floor 2');
  assert.equal(page.url(), origin+'/#apartments/floor/4/2');
  await explorer.locator('.apt-filter [data-go="floor/4/1"]').click();
  await press('Apartment 412');
  assert.match(await explorer.locator('.apt-heading').innerText(), /Accessible.*1,302 sq ft/);
  await press('Step inside');
  assert.equal(await explorer.locator('.apt-rooms button').count(),10);
  await press('Kitchen');
  assert.equal(await explorer.locator('.apt-detail h2').innerText(), 'Kitchen');
  await press('Show location map');
  await explorer.locator('.apt-locator img').evaluate(img => img.decode());
  await press('Apartment view');
  await press('About the plans');
  assert.match(await explorer.locator('.apt-notes').innerText(), /219[\s\S]+220/);
  await page.keyboard.press('Escape');
  assert.ok(await explorer.isVisible());
  await page.keyboard.press('Escape');
  await explorer.waitFor({state:'hidden'});
  assert.equal(page.url(), origin+'/');
  assert.deepEqual(errors, []);
});

test('furnished apartment plans and floor navigation survive unavailable WebGL', async t => {
  const page = await visit(t, '/', 390, 'reduced');
  await page.evaluate(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind,...args) {
      return kind.startsWith('webgl') ? null : getContext.call(this,kind,...args);
    };
  });
  await page.getByRole('link', {name:'Explore apartments'}).click();
  const view = page.locator('#apartments');
  const image = view.locator('.apt-still');
  await image.waitFor();
  assert.ok(await view.locator('.apt-primary').isHidden());
  for (const variant of ['Accessible','Standard']) {
    await view.getByRole('button', {name:variant,exact:true}).click();
    for (const [index,code] of ['A','B','C'].entries()) {
      await view.locator('.apt-layouts button').nth(index).click();
      await image.evaluate(img=>img.decode());
      assert.equal(await image.getAttribute('src'), '/assets/plans/'+code+(variant==='Accessible'?'-accessible':'')+'.webp');
    }
  }
  await view.getByRole('button', {name:'Buildings'}).click();
  await view.getByRole('button', {name:'Building 10', exact:true}).click();
  await view.locator('[data-go="floor/10/3"]').click();
  await image.evaluate(img=>img.decode());
  assert.equal(await image.getAttribute('src'), '/assets/plans/third.webp');
  await view.locator('[data-go="unit/1038"]').click();
  assert.equal(await image.getAttribute('src'), '/assets/plans/B.webp');
});

test('every room has a clear walking path from the living room', async t => {
  const page=await visit(t,'/',390,'reduced');
  const rooms=await page.evaluate(async()=>{
    const {layouts}=await import('/assets/housing.js');
    const {buildApartment}=await import('/assets/apartments.js');
    const {buildPaths}=await import('/assets/walk.js');
    const result=[];
    for(const code of Object.keys(layouts)) {
      const unit=buildApartment(code);
      const {clear,route}=buildPaths(unit);
      for(const room of unit.rooms) {
        let start=unit.rooms[0];
        let safe=clear(start.x,start.z);
        for(const end of route(start,room)) {
          const count=Math.ceil(Math.hypot(start.x-end.x,start.z-end.z)/.035);
          for(let i=1;i<=count;i++) {
            if(!clear(start.x+(end.x-start.x)*i/count,start.z+(end.z-start.z)*i/count)) safe=false;
          }
          start=end;
        }
        result.push({name:code+' '+room.name,safe,distance:Math.hypot(start.x-room.x,start.z-room.z)});
      }
    }
    return result;
  });
  assert.equal(rooms.length,44);
  for (const r of rooms) assert.ok(r.safe && r.distance<.08,r.name);
});

test('a phone tap completes a stride, a floor tap routes around furniture, and the stick stops on release', async t => {
  const page=await visit(t,'/#apartments/walk/111/0',390,'reduced',{isMobile:true,hasTouch:true});
  if (!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  const cursor=page.locator('.apt-compass');
  const position=()=>cursor.evaluate(el=>[parseFloat(el.style.left),parseFloat(el.style.top)]);
  const waitForTravel=(from,min)=>page.waitForFunction(({from,min})=>{
    const {left,top}=document.querySelector('.apt-compass').style;
    return Math.hypot(parseFloat(left)-from[0],parseFloat(top)-from[1])>min;
  },{from,min});
  await page.waitForFunction(()=>document.querySelector('.apt-compass')?.style.left);
  const initial=await position();
  await page.getByRole('button',{name:'Walk forward'}).tap();
  // Apartment B spans about 11.9 m on its square map. 7% is over 80 cm.
  await waitForTravel(initial,7);
  const step=await position();
  const stage=await page.locator('.apt-stage').boundingBox();
  await page.touchscreen.tap(stage.x+.15*stage.width,stage.y+.68*stage.height);
  await waitForTravel(step,11);
  const destination=await position();
  const stick=await page.locator('.apt-stick').boundingBox();
  const x=stick.x+stick.width/2, y=stick.y+stick.height/2;
  const session=await page.context().newCDPSession(page);
  const touch=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',[{x,y}]);
  await touch('touchMove',[{x:x+32,y}]);
  await waitForTravel(destination,2);
  await touch('touchEnd',[]);
  await page.waitForFunction(()=>!document.querySelector('.apt-stick span').style.transform);
  const stopped=await position();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  assert.deepEqual(await position(),stopped);
  await page.getByRole('button',{name:'Show location map'}).tap();
  const plan=await page.locator('.apt-map-target').boundingBox();
  await page.touchscreen.tap(plan.x+plan.width*.17,plan.y+plan.height*.76);
  await waitForTravel(stopped,30);
  const [left,top]=await position();
  assert.ok(Math.hypot(left-17,top-76)<5);
});

test('furnished models are available for each address with both native formats', async t => {
  const page=await visit(t,'/');
  const urls=await page.evaluate(async()=>{
    const {apartments}=await import('/assets/housing.js');
    const {modelPath}=await import('/assets/apartment-ar.js');
    return apartments.map(u=>[modelPath(u),u.code,u.row===u.col]);
  });
  for(const [path,code,mirror] of urls) assert.equal(path,'/assets/ar/'+code+(mirror?'-mirror':''));
  const {validateBytes}=await import('gltf-validator');
  for (const code of new Set(urls.map(([,code])=>code))) {
    for(const suffix of ['','-mirror']) {
      const path=site+'assets/ar/'+code+suffix;
      const usd=readFileSync(path+'.usdz');
      assert.equal(usd.readUInt32LE(),0x04034b50);
      assert.ok(usd.includes(Buffer.from('model.usdc')) && usd.includes(Buffer.from('finishes.jpg')));
      const glb=readFileSync(path+'.glb');
      const report=await validateBytes(new Uint8Array(glb));
      assert.equal(report.issues.numErrors+report.issues.numWarnings,0,path);
      const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
      const attr=doc.accessors[0];
      assert.ok(attr.max[0]-attr.min[0]>.4 && attr.max[0]-attr.min[0]<.65);
      assert.ok(Math.abs(attr.min[1])<.001);
      assert.ok(doc.accessors[3].count<300000);
    }
  }
  assert.equal(config.mimeTypes['.glb'],'model/gltf-binary');
  assert.equal(config.mimeTypes['.usdz'],'model/vnd.usdz+zip');
});

test('AR respects unit orientation, viewer platform, deep links and cancellation', async t => {
  const ios=await visit(t,'/#apartments/unit/111/ar',390,'reduced',{userAgent:'Mozilla/5.0 (iPhone) AppleWebKit Safari'});
  const quick=ios.locator('a[rel=ar]');
  await quick.waitFor();
  assert.equal(await quick.getAttribute('href'),'/assets/ar/B-mirror.usdz');
  assert.ok(await quick.locator('> img:only-child').isVisible());
  await ios.keyboard.press('Escape');
  await ios.waitForURL(origin+'/#apartments/unit/111');
  assert.ok(await ios.locator('#apartments').isVisible());
  const android=await visit(t,'/#apartments/unit/412',390,'reduced',{userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome'});
  await android.getByRole('button',{name:'View in AR'}).click();
  const link=new URL(await android.locator('.apt-launch').getAttribute('href'));
  assert.equal(link.searchParams.get('file'),origin+'/assets/ar/C-accessible.glb');
  assert.equal(link.searchParams.get('mode'),'ar_preferred');
  const fallback=decodeURIComponent(link.hash.match(/browser_fallback_url=([^;]+)/)[1]);
  assert.equal(fallback,origin+'/#apartments/unit/412/ar-unavailable');
  await android.goto(fallback);
  await android.getByText(/viewer couldn’t open/).waitFor();
  assert.ok(await android.locator('.apt-launch').isHidden());
  const desktop=await visit(t,'/#apartments/unit/111',1280,'reduced');
  await desktop.getByRole('button',{name:'View in AR'}).click();
  await desktop.locator('.apt-qr').waitFor();
  assert.match(await desktop.locator('.apt-qr').getAttribute('src'),/^data:image\/gif/);
});
