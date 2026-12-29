import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import axe from 'axe-core';
import countVisit from '../api/events/index.js';
// Use the production validator with no PostHog credentials or real deliveries.
const validateCount = countVisit.handler({env: {}, permit: () => true});

const site = fileURLToPath(new URL('../site/', import.meta.url));
const read = name => readFileSync(site + name, 'utf8');
const config = JSON.parse(read('staticwebapp.config.json'));
const origin = 'https://www.graciousgardens-eb5.com';
const paths = readdirSync(site).filter(name => name.endsWith('.html') && name !== '404.html')
  .map(name => name === 'index.html' ? '/' : '/' + name);
const missing = '/missing/nested-page';
const file = path => path === '/' ? 'index.html' : path.slice(1);
// GitHub's runner draws WebGL on the CPU, which can block a page for several
// seconds. Wait longer there. Every assertion stays the same.
const patience = process.env.CI ? 90000 : 4000;
// The tour redraws without a break, so clicks never get a turn at full size
// there. Its control tests use a small canvas. Sharpness has its own test.
const continuous = { smallModel: !!process.env.CI };
let browser;
before(async () => {
  // Headless Chrome on macOS can lose the display compositor while the
  // suite cycles pages. Keep native Metal WebGL for the models themselves.
  const args = process.platform === 'darwin' ? ['--disable-gpu-compositing'] : [];
  browser = await chromium.launch({channel:'chrome',args});
});
after(async () => { await browser?.close(); });

// Replay the shipped files and security headers. Never send analytics or contact requests.
async function visit(t, path, width = 390, mode = 'enabled', { smallModel, ...options } = {}) {
  const page = await browser.newPage({
    viewport: { width, height: width > 900 ? 768 : 844 },
    ...options,
    javaScriptEnabled: mode !== 'disabled',
    reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
  });
  t.after(() => page.close());
  page.setDefaultTimeout(patience);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || (mode === 'failed' && url.pathname === '/assets/site.js')) {
      return route.abort();
    }
    if (url.pathname === '/api/events' && route.request().method() === 'POST') {
      const { status } = await validateCount({}, { headers: {origin}, body: route.request().postDataJSON() });
      return route.fulfill({status});
    }
    const error = url.pathname === missing;
    const name = error ? config.responseOverrides['404'].rewrite.slice(1) : file(url.pathname);
    if (!existsSync(site + name)) return route.fulfill({ status: 404 });
    if (smallModel && name === 'assets/quality.js') {
      const code = read(name).replace('4096 * 2160', '320 * 180');
      assert.notEqual(code, read(name));
      return route.fulfill({ body: code, contentType: 'text/javascript', headers: config.globalHeaders });
    }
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
  assert.match(read('robots.txt'), /^User-agent: \*\s+Allow: \/\s*$/m);
  assert.ok(read('robots.txt').includes('Sitemap: ' + origin + '/sitemap.xml'));
  assert.doesNotMatch(read('robots.txt'), /^Disallow:\s*\//im);
  const guide = [...read('llms.txt').matchAll(/\]\(([^)]+)\)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(guide.map(link => new URL(link).pathname))].sort(), [...paths].sort());
  const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(urls.sort(), paths.map(path => origin + path).sort());
  const ids = new Map();
  const links = [...guide];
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
    assert.equal(await page.locator('meta[name=robots][content*=noindex i]').count(), 0);
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
    const entry = ld['@graph'].find(node => node['@id'] === origin + path + '#webpage');
    assert.equal(entry.url, origin + path);
    assert.equal(entry.name, await page.title());
    assert.equal(entry.description, await page.locator('meta[name=description]').getAttribute('content'));
    assert.ok(ld['@graph'].some(node => node['@id'] === entry.publisher['@id']));
    assert.equal(entry.isPartOf['@id'], origin + '/#website');
    if (path === '/') {
      const website = ld['@graph'].find(node => node['@id'] === entry.isPartOf['@id']);
      assert.equal(website['@type'], 'WebSite');
      assert.equal(website.url, origin + '/');
      assert.equal(ld['@graph'].find(node => node['@id'] === entry.mainEntity['@id'])['@type'], 'ApartmentComplex');
      assert.equal(await page.locator('#floor-plans tbody tr:visible').count(),3);
    } else if (path === '/about.html') {
      assert.equal(entry.mainEntity['@id'],entry.publisher['@id']);
      assert.equal(await page.locator('#developer h2').textContent(), 'About the developer');
      assert.match(await page.locator('#developer').textContent(), /Finishes Solutions is the developer of Gracious Gardens Apartments/);
    }
    assert.equal(await page.locator('meta[property="og:title"]').getAttribute('content'),entry.name);
    assert.equal(await page.locator('meta[property="og:description"]').getAttribute('content'),entry.description);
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
      const offset = await page.locator('.footer-brand img').evaluate(async logo => {
        await logo.decode();
        const canvas=document.createElement('canvas');
        canvas.width=logo.naturalWidth;
        canvas.height=logo.naturalHeight;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(logo,0,0);
        const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
        let first=canvas.width;
        for(let i=3;i<data.length;i+=4) {
          if(data[i]>32) first=Math.min(first,Math.floor(i/4)%canvas.width);
        }
        const box=logo.getBoundingClientRect();
        return box.left+first*box.width/canvas.width-logo.nextElementSibling.getBoundingClientRect().left;
      });
      assert.ok(Math.abs(offset)<=1, 'Visible footer logo is off by '+offset+' px at '+width);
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
    assert.match(expected, path === '/' ? /I-956F approved[\s\S]+10 buildings[\s\S]+10 jobs/ : /25\+ years[\s\S]+90\+ assets/);
    for (const width of [390, 1366]) {
      const page = await visit(t, path, width);
      const stats = page.locator('.stats-grid');
      assert.equal(await stats.innerText(), expected);
      const before = await stats.ariaSnapshot();
      assert.match(before, path === '/' ? /I-956F approved[\s\S]+10 buildings[\s\S]+10 jobs/ : /25\+ years/);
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

test('the initial homepage loads only the aerial and leaves the 3D assets on demand', async t => {
  const page=await visit(t,'/',390,'reduced',{isMobile:true,hasTouch:true,deviceScaleFactor:3});
  await page.locator('.aerial-source img').evaluate(img=>img.decode());
  const files=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname));
  assert.deepEqual(files.filter(path=>path.includes('/photos/')),['/assets/photos/gg-aerial-2560.webp']);
  assert.deepEqual(files.filter(path=>/\/(materials|ar)\/|\/(explorer\.css|(explorer|mesh|render|three)\.js)$/.test(path)),[]);
  assert.equal(await page.locator('.tour-frame img').count(),1);
});

test('a slow slide never blanks the hero or replaces a newer selection',async t=>{
  const page=await visit(t,'/',390,'reduced');
  const gate=Promise.withResolvers();
  await page.route('**/gg-exterior-*.webp',async route=>{
    await gate.promise;
    await route.fallback();
  });
  const title=page.locator('.view-label');
  const next=page.getByRole('button',{name:'Next rendering'});
  try {
    await Promise.all([page.waitForRequest('**/gg-exterior-*.webp'),next.click()]);
    assert.equal((await title.innerText()).trim(),'Aerial rendering');
    await next.click();
    await page.locator('.tour-frame[data-title=Courtyard].is-active').waitFor();
  } finally { gate.resolve(); }
  await page.locator('.tour-frame[data-title=Exterior] img').evaluate(img=>img.decode());
  assert.equal((await title.innerText()).trim(),'Courtyard rendering');
});

test('the hero moves to the next rendering every five seconds until paused', async t => {
  const page = await visit(t, '/about.html', 390);
  await page.clock.install();
  await page.goto(origin + '/');
  const title = page.locator('.view-label');
  const after = async (ms, name) => {
    await page.clock.runFor(ms);
    assert.equal((await title.innerText()).trim(), name);
  };
  // The fake clock advances the slideshow but cannot accelerate the network.
  const prepared = name => page.locator(`.tour-frame[data-title="${name}"] img`).evaluate(img => img.decode());
  await prepared('Exterior');
  assert.equal(await page.locator('.tour-frame img').count(),2);
  await page.getByRole('button', { name: 'Next rendering' }).click();
  await prepared('Courtyard');
  await after(4900, 'Exterior rendering');
  await after(200, 'Courtyard rendering');
  await prepared('Main drive');
  await after(5000, 'Main drive rendering');
  await after(5000, 'Aerial rendering');
  await page.getByRole('button', { name: 'Pause slideshow' }).click();
  await after(20000, 'Aerial rendering');
  await page.getByRole('button', { name: 'Play slideshow' }).click();
  await after(5100, 'Exterior rendering');
  await page.evaluate(() => window.scrollTo({ top: innerHeight, behavior: 'instant' }));
  await after(20000, 'Exterior rendering');

  const still = await visit(t, '/', 320, 'reduced');
  assert.ok(await still.getByRole('button', { name: 'Play slideshow' }).isVisible());
  for (const width of [320, 390, 1366]) {
    await still.setViewportSize({ width, height: 844 });
    const bar = await still.locator('.tour .view-controls').boundingBox();
    const name = await still.locator('.view-label').boundingBox();
    assert.ok(bar.x >= name.x + name.width && bar.x + bar.width <= width, 'controls fit at ' + width);
  }
});

test('pressing Escape in the gallery returns focus to the selected rendering', async t => {
  const page = await visit(t, '/', 1366, 'reduced');
  const thumbnail = page.locator('.gallery-item').nth(1);
  await thumbnail.press('Enter');
  const gallery = page.getByRole('dialog');
  await gallery.waitFor();
  assert.ok((await gallery.locator('img').getAttribute('srcset')).includes(await thumbnail.getAttribute('href') + ' 3840w'));
  assert.ok(await gallery.evaluate(el => el.contains(document.activeElement)));
  const note=gallery.locator('.visual-note');
  assert.ok(await note.locator('p').isHidden());
  await note.locator('summary').press('Enter');
  assert.match(await note.innerText(),/for reference only/);
  await page.keyboard.press('Escape');
  await gallery.waitFor({ state: 'hidden' });
  assert.ok(await thumbnail.evaluate(el => el === document.activeElement));
});

test('renderings stay sharp on high-density screens without oversizing phones', async t => {
  const picked = async (width, height, deviceScaleFactor) => {
    const page = await visit(t, '/', width, 'reduced', { viewport: { width, height }, deviceScaleFactor });
    const hero = page.locator('.aerial-source img');
    await hero.evaluate(img => img.decode());
    return hero.evaluate(img => Number(img.currentSrc.match(/-(\d+)\.webp$/)[1]));
  };
  assert.equal(await picked(1440, 900, 2), 3840);
  assert.equal(await picked(1920, 1080, 1), 2560);
  assert.equal(await picked(390, 844, 3), 2560);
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
  const trigger=explorer.locator('.apt-caption').getByRole('button',{name:'About the plans',exact:true});
  await trigger.waitFor();
  assert.doesNotMatch(await explorer.innerText(),/for reference only|Illustrative furnishings/);
  await trigger.tap();
  const wording=await copy.innerText();
  const notes=explorer.getByRole('dialog',{name:'About the plans',exact:true});
  assert.deepEqual(await notes.locator('p').allTextContents(),[
    'The floor plans, renderings, 3D walkthroughs and AR models are for reference only. The layouts, finishes, furnishings and views shown do not represent the final design of the apartments.',
    'Accessible layouts follow drawing labels. The explorer does not show availability.',
  ]);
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

test('the animated outline shares the aerial crop and keeps its leader on the roof', async t => {
  const page=await visit(t,'/',3000,'reduced',{viewport:{width:3000,height:1440}});
  const aerial=page.locator('.aerial-source');
  const trace=aerial.locator('.roof-trace');
  const pin=page.locator('.model-pin');
  await aerial.locator('img').evaluate(img=>img.decode());
  assert.ok(await trace.locator('.surface-grid path').count()>0);
  for(const [width,height] of [[3000,1440],[1536,960],[390,844]]) {
    await page.setViewportSize({width,height});
    const box=await trace.boundingBox();
    assert.deepEqual(box,await aerial.locator('img').boundingBox());
    if(await pin.isVisible()) {
      const marker=await pin.boundingBox();
      const x=(marker.x+marker.width/2-box.x)*1600/box.width;
      const y=(marker.y+marker.height-box.y)*1074/box.height;
      assert.ok(x>1190 && x<1285 && y>391 && y<492, 'leader outside upper roof at '+width);
    }
  }
  if(await pin.isVisible()) {
    await pin.focus();
    assert.equal(await trace.evaluate(el=>getComputedStyle(el).opacity),'1');
    await pin.blur();
    assert.equal(await trace.evaluate(el=>getComputedStyle(el).opacity),'0');
  }
});

test('the daylight building rotates, opens all floors by keyboard and falls back after losing WebGL', async t => {
  const page = await visit(t, '/', 390, 'reduced');
  const supported = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  if (!supported) {
    assert.ok(await page.locator('.model-view > img').isVisible());
    assert.ok(await page.locator('.model-pin').isHidden());
    return;
  }
  const pin = page.locator('.model-pin');
  await pin.click();
  const model = page.locator('.model-view canvas:not(.cutaway)');
  const start = await model.screenshot();
  await page.getByRole('button', { name: 'Rotate building right' }).press('Enter');
  const rotated = await model.screenshot();
  assert.ok(!rotated.equals(start), 'Rotation must change the rendered building');
  await page.getByRole('button', { name: 'Reset view' }).press('Enter');
  const reset = await model.screenshot();
  assert.ok(!reset.equals(rotated), 'Reset must leave the rotated view');
  assert.equal(await page.locator('.model-controls .lighting').count(),0);
  const toggle=page.locator('.explode');
  await toggle.press('Enter');
  const floors=page.locator('.floor-links a');
  await floors.first().waitFor({timeout:Math.max(12000,patience)});
  assert.deepEqual(await floors.allTextContents(),['Floor 1','Floor 2','Floor 3']);
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  assert.ok(await page.locator('.play-tour').isHidden());
  for(let i=0;i<3;i++) {
    await floors.nth(i).press('Enter');
    await page.waitForURL(origin+'/#apartments/floor/1/'+(i+1));
    await page.getByRole('button',{name:'Apartment 1'+(i+1)+'1',exact:true}).waitFor({timeout:Math.max(10000,patience)});
    assert.equal(await page.locator('.apt-units button').count(),i===0?8:7);
    await page.keyboard.press('Escape');
    await page.waitForURL(origin+'/#building');
    await page.locator('#apartments').waitFor({state:'hidden'});
    assert.ok(await floors.nth(i).evaluate(el=>el===document.activeElement));
  }
  await toggle.press('Enter');
  await floors.first().waitFor({state:'hidden'});
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.ok(await page.locator('.play-tour').isVisible());
  assert.equal(await page.locator('.cutaway').evaluate(c=>c.width),1);

  const extension=await model.evaluateHandle(canvas=>canvas.getContext('webgl2').getExtension('WEBGL_lose_context'));
  if (await extension.evaluate(ext=>!!ext)) {
    await extension.evaluate(ext=>ext.loseContext());
    await page.locator('.model-view > img').waitFor();
    assert.ok(await pin.isHidden());
    assert.equal(await page.locator('.model-view button').count(), 0);
    await extension.evaluate(ext=>ext.restoreContext());
    await page.locator('.model-view.is-drawn .explode').waitFor();
    assert.ok(await pin.isVisible());
  }
  await extension.dispose();
});

test('contact shadows leave flat surfaces free of bands in plans and walkthroughs',async t=>{
  const page=await visit(t,'/privacy.html',1024,'reduced');
  const errors=await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
    if(!gl) return null;
    const T=await import('/assets/three.js');
    const {interiorLight}=await import('/assets/interior-light.js');
    const renderer=new T.WebGLRenderer({canvas,context:gl});
    const draw=interiorLight(renderer);
    const floor=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshBasicMaterial({color:0xcccccc}));
    floor.rotation.x=-Math.PI/2;
    const scene=new T.Scene().add(floor);
    const plan=new T.OrthographicCamera(-8,8,6,-6,.1,1550);
    plan.position.set(-122,460,375);
    plan.lookAt(0,0,0);
    const walk=new T.PerspectiveCamera(70,1.5,.035,130);
    walk.position.y=1.54;
    walk.rotation.x=-.16;
    const errors=[];
    for(const [w,h] of [[912,576],[971,735]]) {
      renderer.setSize(w,h);
      const pixels=new Uint8Array(w*h*4);
      for(const camera of [plan,walk]) {
        draw(scene,camera);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        // A bare floor has no occluders. The soft lens vignette in walk
        // mode should never produce a sudden drop between adjacent rows.
        let error=0;
        for(let y=10;y<h*.45;y++) for(let x=20;x<w-20;x+=8) {
          const i=4*(y*w+x);
          const expected=camera===plan?204:pixels[i-4*w];
          error=Math.max(error,Math.abs(pixels[i]-expected));
        }
        errors.push(error);
      }
    }
    renderer.dispose();
    return errors;
  });
  if(!errors) return t.skip('This browser does not support WebGL 2');
  assert.ok(errors.every(e=>e<=2),'Unexpected shading on a flat surface, errors '+errors);
});

test('rotating a cutaway, floor or apartment keeps the scale set by the wheel',async t=>{
  const page=await visit(t,'/#building',1280,'reduced');
  if (!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  // Observe the actual projection, since a refit can change apparent zoom
  // without touching the camera's zoom property. Ignore shadow cameras.
  await page.evaluate(async()=>{
    const {Scene}=await import('/assets/three.js');
    const before=Scene.prototype.onBeforeRender;
    window.framesSeen=[];
    Scene.prototype.onBeforeRender=function(renderer,scene,camera,...rest) {
      if(camera.isOrthographicCamera && renderer.domElement.matches('canvas.cutaway, .apt-stage canvas')) {
        framesSeen.push({span:camera.top-camera.bottom,angle:camera.rotation.y,cutaway:renderer.domElement.matches('.cutaway')});
      }
      return before.call(this,renderer,scene,camera,...rest);
    };
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(framesSeen.at(-1))))));
  await button('Explode building').click();
  await page.locator('.floor-links a').first().waitFor({timeout:Math.max(12000,patience)});
  const start=await frame();
  assert.ok(start.cutaway);
  await button('Rotate building left').click();
  const after=await frame();
  assert.notEqual(after.angle,start.angle);
  assert.ok(Math.abs(after.span-start.span)<1e-8);
  await page.locator('.floor-links a').first().click();
  await page.locator('.apt-units button').first().waitFor();
  for(const view of ['floor','unit']) {
    if(view==='unit') {
      await button('Apartment 111').click();
      await button('Step inside').waitFor();
    }
    const initial=await frame();
    assert.equal(initial.cutaway,false);
    assert.equal(await page.locator('.apt-tools [data-tool="in"],.apt-tools [data-tool="out"]').count(),0);
    const canvas=page.locator('.apt-stage canvas');
    const box=await canvas.boundingBox();
    const x=box.x+box.width/2, y=box.y+box.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+120,y+70,{steps:3});
    await page.mouse.up();
    const dragged=await frame();
    assert.notEqual(dragged.angle,initial.angle);
    assert.equal(dragged.span,initial.span);
    await page.mouse.move(x,y);
    await page.mouse.wheel(0,-100);
    await page.waitForFunction(span=>framesSeen.at(-1).span<span,initial.span);
    const zoomed=await frame();
    await page.evaluate(()=>framesSeen.length=0);
    for(let step=0;step<12;step++) {
      await canvas.press('ArrowRight');
      await frame();
    }
    await canvas.press('ArrowUp');
    await button('Top view').click();
    await frame();
    const spans=await page.evaluate(()=>framesSeen.map(f=>f.span));
    assert.ok(spans.length>=12 && spans.every(s=>Math.abs(s-zoomed.span)<1e-8), view+' orbit, expected '+zoomed.span+', saw '+spans.join(', '));
    await page.mouse.move(x,y);
    await page.mouse.wheel(0,100);
    await page.waitForFunction(span=>Math.abs(framesSeen.at(-1).span-span)<1e-8,initial.span);
    await button('Reset camera').click();
  }
});

test('slow frames open the floors on time and a rested model still glides',async t=>{
  const page=await visit(t,'/#building',1366,'enabled',continuous);
  if (!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  await page.evaluate(()=>{
    const native=requestAnimationFrame;
    window.wait=600; window.frameCount=0;
    window.requestAnimationFrame=callback=>setTimeout(()=>native(time=>{frameCount++; callback(time);}),wait);
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.locator('.model-view.is-drawn').waitFor();
  await button('Explode building').click();
  await page.waitForFunction(()=>!document.querySelector('.explode').disabled);
  await page.evaluate(()=>{frameCount=0;});
  await page.locator('.floor-links a').first().waitFor({timeout:Math.max(12000,patience)});
  const opened=await page.evaluate(()=>frameCount);
  assert.ok(opened<=8,'floors took '+opened+' slow frames');
  if (process.env.CI) return;
  await page.waitForTimeout(3000);
  await page.evaluate(()=>{wait=0; frameCount=0;});
  await button('Rotate building left').click();
  await page.waitForTimeout(1200);
  const glided=await page.evaluate(()=>frameCount);
  assert.ok(glided>10,'the turn took only '+glided+' frames');
});

test('clicking a rotated floor in full screen enters the matching apartment list',async t=>{
  const page=await visit(t,'/#building',1366,'enabled',continuous);
  if (!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const viewer=page.locator('.model-view');
  const button=name=>viewer.getByRole('button',{name,exact:true});
  await button('Play tour').click();
  await button('Explode building').click();
  await viewer.locator('.floor-links a').first().waitFor({timeout:Math.max(12000,patience)});
  assert.equal(await viewer.locator('.play-tour').getAttribute('aria-pressed'),'false');
  if(await page.evaluate(()=>document.fullscreenEnabled)) {
    await button('Full screen').click();
    await button('Exit full screen').waitFor();
  }
  await button('Rotate building left').click();
  const box=await viewer.boundingBox();
  await page.mouse.click(box.x+box.width*.5,box.y+box.height*.5);
  await page.locator('.apt-units button').first().waitFor({timeout:Math.max(10000,patience)});
  assert.equal(page.url(),origin+'/#apartments/floor/1/2');
  assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false);
  await page.getByRole('button',{name:'Apartment 121',exact:true}).click();
  await page.locator('.apt-primary').click();
  await page.locator('.apt-rooms').waitFor();
  await page.keyboard.press('Escape');
  await button('Reassemble').click();
  await page.waitForFunction(()=>document.querySelector('.cutaway').width===1);
  assert.deepEqual(errors,[]);
});

test('touch screens keep each exploded floor and its controls in reach',async t=>{
  const page=await visit(t,'/#building',375,'reduced',{hasTouch:true,isMobile:true,deviceScaleFactor:2});
  if (!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  await page.locator('.explode').tap();
  const floor=page.locator('.floor-links a');
  await floor.first().waitFor({timeout:Math.max(12000,patience)});
  for (const link of await floor.all()) {
    const box=await link.boundingBox();
    assert.ok(box.x>=0 && box.x+box.width<=375 && box.height>=44);
    await link.tap({trial:true});
  }
  const view=await page.locator('.model-view').boundingBox();
  await page.touchscreen.tap(view.x+view.width*.64,view.y+view.height*.5);
  await page.locator('.apt-units button').first().waitFor({timeout:Math.max(10000,patience)});
  assert.equal(page.url(),origin+'/#apartments/floor/1/2');
});

test('desktop 3D fills Retina pixels, supersamples 1x and respects GPU limits', async t => {
  const page = await visit(t, '/', 1536, 'reduced', {
    viewport:{width:1536,height:960}, deviceScaleFactor:2,
  });
  const sizes = await page.evaluate(async () => {
    const {renderSize} = await import('/assets/quality.js');
    return [
      renderSize(1440,900,8192,true,1), renderSize(3840,2160,8192,true,2),
      renderSize(2560,1440,2048,true,2),
    ];
  });
  assert.deepEqual(sizes[0],[2880,1800]);
  assert.ok(sizes[1][0]>=3840 && sizes[1][0]*sizes[1][1]<=4096*2160);
  assert.deepEqual(sizes[2],[2048,1152]);
  if (!await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  const errors=[];
  page.on('console',msg=>{
    if (msg.type()==='error' || /GL_INVALID|GL_OUT_OF_MEMORY/.test(msg.text())) errors.push(msg.text());
  });
  const checkSize = async selector => {
    await page.waitForFunction(sel=>{
      const canvas=document.querySelector(sel);
      return canvas?.clientWidth>0 && canvas.width===canvas.clientWidth*2 &&
        canvas.height===canvas.clientHeight*2;
    },selector);
  };
  await page.locator('.model-pin').click();
  await checkSize('.model-view canvas');
  await page.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('/roof.webp')));
  await page.locator('.model-view .inside-link').click();
  await page.locator('.apt-primary').waitFor();
  await checkSize('.apt-stage canvas');
  await page.locator('.apt-primary').click();
  await page.locator('.apt-rooms').waitFor();
  await checkSize('.apt-stage canvas');
  const oak=await page.evaluate(async ()=>(await import('/assets/materials.js')).scan('oak').image.width);
  assert.equal(oak,2048);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('.apt-stage canvas').width===1);
  await page.locator('.model-view .inside-link').click();
  await checkSize('.apt-stage canvas');
  await page.locator('.apt-primary').waitFor();
  assert.deepEqual(errors,[]);
});

test('phones avoid desktop maps and a missing desktop scan falls back to compact oak', async t => {
  const phone=await visit(t,'/',390,'reduced',{isMobile:true,hasTouch:true,deviceScaleFactor:3});
  const maps=[];
  phone.on('request',r=>{if (r.url().includes('/materials/')) maps.push(r.url().split('/').pop());});
  const oak=async page=>page.evaluate(async ()=>(await import('/assets/materials.js')).scan('oak').image.width);
  assert.equal(await oak(phone),1024);
  assert.ok(maps.includes('oak.webp'));
  assert.ok(!maps.some(name=>name.endsWith('-hd.webp') || ['roof.webp','marble.webp','linen.webp'].includes(name)));
  const desktop=await visit(t,'/',1440,'reduced');
  let attempted=false;
  await desktop.route('**/oak-hd.webp',route=>{attempted=true;return route.abort();});
  assert.equal(await oak(desktop),1024);
  assert.ok(attempted);
});

test('the camera tour pauses, resumes and hands control back on manual input', async t => {
  const page = await visit(t, '/', 1366, 'enabled', continuous);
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
  assert.ok(await page.locator('.hero a[href^="https://bookings.cloud.microsoft/"]').isVisible());
  await page.locator('.hero').getByRole('link', { name: 'How it works' }).click();
  assert.equal(page.url(), origin + '/#investor-facts');
  assert.match(await page.locator('#investor-facts').innerText(), /State Wide EB5 Regional Center, LLC[\s\S]+No repayment date or amount is guaranteed/);
  assert.equal(await page.locator('#investor-journey li:visible').count(), 6);
  const fallback = page.locator('.model-view > img');
  assert.ok(await fallback.isVisible());
  await fallback.evaluate(img => img.decode());
  assert.match(await page.locator('#project-approval').innerText(), /I-956F[\s\S]+separate petition/i);
  assert.match(await page.locator('#investment-minimum').innerText(), /\$800,000[\s\S]+January 1, 2027/);
  assert.match(await page.locator('#program-deadline').innerText(), /September 30, 2027[\s\S]+September 30, 2026/);
  // The dated minimum belongs beside its explanation, where it can't go stale alone.
  assert.doesNotMatch(await page.locator('.hero, .stats-grid').allInnerTexts().then(all => all.join()), /\$|2027/);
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

test('the developer section shows a sourced record and stays separate from the offering', async t => {
  for (const width of [390, 1366]) {
    const page = await visit(t, '/', width, 'reduced');
    const section = page.locator('#project-status + #finishes-solutions');
    assert.deepEqual(await section.locator('.record div').evaluateAll(rows => rows.map(row =>
      row.querySelector('dd').textContent + ' ' + row.querySelector('dt').textContent)),
    ['25+ years In business since 2001', '44 states With completed projects', '200+ Hospitality projects', '100+ Military projects']);
    for (const photo of await section.locator('.work img').all()) {
      await photo.scrollIntoViewIfNeeded();
      await photo.evaluate(img => img.decode());
      const { ratio, box } = await photo.evaluate(img => ({
        ratio: img.naturalWidth / img.naturalHeight, box: img.clientWidth / img.clientHeight }));
      assert.ok(Math.abs(ratio - box) < .01);
    }
    for (const size of [320, 390, 768, 901, 1024, 1366, 1920]) {
      await page.setViewportSize({ width: size, height: 844 });
      assert.ok(await section.locator('.record dd').evaluateAll(all => all.every(el => el.scrollWidth <= el.clientWidth)), 'figures fit at ' + size);
    }
    assert.match(await section.innerText(), /separate from the EB-5 project\. Past work does not predict/);
    assert.ok(await section.locator('.finishes-logo').isVisible());
    assert.ok(await section.locator('a[href^="https://bookings.cloud.microsoft/"]').isVisible());
  }
});

test('every page leads to a booked call and no page asks for a form', async t => {
  for (const path of paths) {
    const page = await visit(t, path);
    const booking = page.locator('a[href^="https://bookings.cloud.microsoft/"]');
    assert.ok(await booking.first().isVisible());
    assert.ok(await page.locator('footer').getByRole('link', { name: 'Book a call' }).isVisible());
    assert.equal(await page.locator('form, a[href*="request-documents"]').count(), 0);
  }
  const page = await visit(t, '/contact.html');
  assert.ok(await page.locator('#your-call').getByRole('link', { name: 'Choose a time' }).isVisible());
});

test('the investor steps fill in on scroll and stay complete with reduced motion', async t => {
  const page = await visit(t, '/', 1366);
  const steps = page.locator('#investor-journey li');
  const reached = page.locator('#investor-journey li.is-reached');
  assert.equal(await reached.count(), 0);
  await steps.nth(5).evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.waitForFunction(() => document.querySelectorAll('#investor-journey li.is-reached').length === 6);
  const still = await visit(t, '/', 1366, 'reduced');
  assert.equal(await still.locator('#investor-journey .is-tracking, #investor-journey.is-tracking').count(), 0);
});

test('apartment addresses, plan variants and areas match the drawing index and ADD-4', async t => {
  const page = await visit(t, '/', 1280, 'reduced');
  const { apartments, buildings, layouts } = await page.evaluate(async () => {
    const { apartments, buildings, layouts } = await import('/assets/housing.js');
    return { apartments, buildings, layouts };
  });
  const rows = await page.locator('#floor-plans tbody tr').evaluateAll(rows =>
    rows.map(row => Array.from(row.cells, cell => cell.textContent)));
  assert.deepEqual(rows, ['A','B','C'].map(code => {
    const {beds,baths} = layouts[code];
    const area = key => layouts[key].area.toLocaleString('en-US') + ' sq ft';
    return [beds+' bed, '+baths+' bath', area(code), area(code+'-accessible')];
  }));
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

test('team portraits, titles and contact link stay aligned across screen sizes',async t=>{
  const page=await visit(t,'/about.html#team-heading',1440,'reduced');
  const team=page.locator('.people');
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await team.locator('h2').textContent(),'Leadership and Project Team');
  assert.deepEqual(await team.locator('.member-role').allTextContents(),[
    'Founder and Chief Executive Officer','Chief Operating Officer','Investor Relations',
    'Business and Project Development','Director of Asset Management and Brokerage',
    'Director of Technology and Marketing','Director of Operations','Director of Development',
  ]);
  const contact=team.getByRole('link',{name:'Contact the Team'});
  for (const width of [1440,901,768,390,320]) {
    await page.setViewportSize({width,height:844});
    const heading=await team.locator('h2').boundingBox();
    const link=await contact.boundingBox();
    const cards=await team.locator('.member').evaluateAll(members=>members.map(member=>{
      const portrait=member.querySelector('.member-photo');
      const {left,right,top}=portrait.getBoundingClientRect();
      return {left,right,top,rounded:parseFloat(getComputedStyle(portrait).borderRadius)>0 &&
        getComputedStyle(portrait).overflow==='hidden',role:member.querySelector('.member-role').getBoundingClientRect().top};
    }));
    const columns=width>900?4:2;
    assert.equal(cards.length,8);
    for (const [i,card] of cards.entries()) {
      assert.ok(card.rounded);
      const first=cards[i-i%columns];
      assert.ok(Math.abs(card.top-first.top)<1 && Math.abs(card.role-first.role)<1, 'Team at '+width);
    }
    if(width>680) {
      assert.ok(Math.abs(link.x+link.width-cards[columns-1].right)<1);
      assert.ok(Math.abs(link.y+link.height/2-heading.y-heading.height/2)<1);
    } else {
      assert.ok(Math.abs(link.x-cards[0].left)<1);
      assert.ok(heading.y+heading.height<link.y && link.y+link.height<cards[0].top);
    }
  }
  await contact.click();
  assert.equal(page.url(),origin+'/contact.html');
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

test('the site map skips room finishes until a furnished building opens', async t => {
  const page=await visit(t,'/#apartments/site',390,'reduced',{hasTouch:true});
  if (!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  const building=page.locator('.apt-pin[aria-label="Building 4"]');
  await building.waitFor();
  const interiors=()=>page.evaluate(()=>performance.getEntriesByType('resource')
    .map(r=>new URL(r.name).pathname).filter(path=>/\/(furnished\.js|furniture\.js|materials\.js|oak\.webp)$/.test(path)));
  assert.deepEqual(await interiors(),[]);
  await building.click();
  await page.locator('.apt-pin[aria-label="Floor 1"]').waitFor();
  assert.ok((await interiors()).includes('/assets/materials/oak.webp'));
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
  const info=explorer.locator('.apt-top').getByRole('button',{name:'About the plans',exact:true});
  assert.equal(await info.getAttribute('title'),'About the plans');
  await info.click();
  assert.ok(await explorer.getByRole('dialog',{name:'About the plans',exact:true}).isVisible());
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
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource')
    .some(r=>r.name.endsWith('/three.js') || r.name.includes('/materials/oak'))),false);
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

test('cutaway caps and floor finishes do not compete for the same pixels',async t=>{
  const page=await visit(t,'/about.html',390,'reduced',{hasTouch:true});
  const conflicts=await page.evaluate(async()=>{
    const {Box3}=await import('/assets/three.js');
    const {buildApartment}=await import('/assets/apartments.js');
    const {layouts}=await import('/assets/housing.js');
    const conflicts=[];
    for(const code of Object.keys(layouts)) {
      const {group}=buildApartment(code);
      group.updateMatrixWorld(true);
      // The plan's cut walls and flooring are axis-aligned pieces directly
      // under the unit. Exclude furniture and the hidden upper storey.
      const faces=[];
      for(const part of group.children) {
        if(!part.isMesh || part.material.transparent) continue;
        const {min,max}=new Box3().setFromObject(part);
        if(part.geometry.type!=='PlaneGeometry' && Math.abs(max.y-1.05)>.01) continue;
        for(const other of faces) {
          if(part.material===other.material || Math.abs(max.y-other.max.y)>.0001) continue;
          const width=Math.min(max.x,other.max.x)-Math.max(min.x,other.min.x);
          const depth=Math.min(max.z,other.max.z)-Math.max(min.z,other.min.z);
          if(width>.0001 && depth>.0001) conflicts.push({code,y:max.y,width,depth});
        }
        faces.push({min,max,material:part.material});
      }
      if(faces.length<2) throw Error('No section geometry for '+code);
    }
    return conflicts;
  });
  assert.deepEqual(conflicts,[]);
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


test('desktop walking accepts small mouse drift and approaches windows and furniture', async t => {
  const page=await visit(t,'/#apartments/walk/111/0',1440,'reduced',{viewport:{width:1440,height:900}});
  if(!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))) {
    return t.skip('This browser does not support WebGL 2');
  }
  await page.waitForFunction(()=>document.querySelector('.apt-compass')?.style.left);
  const cursor=page.locator('.apt-compass');
  const start=await cursor.evaluate(el=>[parseFloat(el.style.left),parseFloat(el.style.top),el.style.transform]);
  const waitForDistance=(min,max)=>page.waitForFunction(({start,min,max})=>{
    const {left,top}=document.querySelector('.apt-compass').style;
    const distance=Math.hypot(parseFloat(left)-start[0],parseFloat(top)-start[1]);
    return distance>=min && distance<=max;
  },{start,min,max});
  const stage=await page.locator('.apt-stage canvas').boundingBox();
  const gesture=async (u,v,dx=0)=>{
    const x=stage.x+stage.width*u, y=stage.y+stage.height*v;
    await page.mouse.move(x,y);
    await page.mouse.down();
    if(dx) await page.mouse.move(x+dx,y+1);
    await page.mouse.up();
  };
  const reset=async ()=>{
    await page.getByRole('button',{name:'Return to room viewpoint'}).click();
    await waitForDistance(0,.01);
  };
  await gesture(.3,.8,5); // rug with 5px mouse jitter
  await waitForDistance(15,25);
  assert.equal(await cursor.evaluate(el=>el.style.transform),start[2]);
  await reset();
  await gesture(.3,.52); // glass
  await waitForDistance(25,33);
  await gesture(.3,.52); // already at the window
  await page.locator('.apt-tools > span').waitFor({state:'visible'});
  await waitForDistance(25,33);
  await reset();
  await gesture(.48,.8); // coffee table
  await waitForDistance(5,15);
  await reset();
  await gesture(.3,.8,60);
  await page.waitForFunction(before=>document.querySelector('.apt-compass').style.transform!==before,start[2]);
  await waitForDistance(0,.01);
});

test('an interrupted walk clears tight corners and preserves its destination on a missed tap', async t => {
  const page=await visit(t,'/');
  const result=await page.evaluate(async()=>{
    const {walkingControls}=await import('/assets/walk.js');
    const unit={width:6,depth:6,footprint:[{x0:-3,x1:3,z0:-3,z1:3}],colliders:[{x:0,z:0,w:.77,d:.77}]};
    const walker=walkingControls(()=>{});
    walker.enter(unit,-1);
    const eye={x:1,z:0}, target={x:0,z:.998};
    // The direct line clips the corner by 1mm halfway through the stride.
    walker.aim(eye,target,false);
    for(let i=0;i<10;i++) walker.advance(eye,0,Math.hypot(1,.998)/52);
    const clear=unit.paths.clear(-eye.x,eye.z);
    walker.aim(eye,{x:99,z:99},false);
    const retained=!!walker.target;
    for(let i=0;i<30;i++) walker.advance(eye,0,.05);
    return {clear,retained,arrival:Math.hypot(eye.x,eye.z-target.z)};
  });
  assert.ok(result.clear && result.retained && result.arrival<.001);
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
