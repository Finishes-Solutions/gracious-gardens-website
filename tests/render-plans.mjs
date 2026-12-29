// Rebuild the overhead maps and WebGL fallback images after a model edit.
// All meshes and textures come from the client. No live host or PDF is needed.
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const assets=fileURLToPath(new URL('../site/assets/', import.meta.url));
await mkdir(assets+'plans',{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:process.platform==='darwin'?['--disable-gpu-compositing']:[]});
try {
  // Use the phone materials and a 1x canvas for predictable map dimensions.
  const page=await browser.newPage({hasTouch:true,viewport:{width:1440,height:1300},reducedMotion:'reduce'});
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/') return route.fulfill({contentType:'text/html',body:
      '<!doctype html><body style="margin:0"><section><canvas></canvas><div class="apt-pins" hidden></div></section>'});
    if(/^\/assets\/[\w-]+\.js$/.test(path)) return route.fulfill({path:assets+path.split('/').pop()});
    if(/^\/assets\/materials\/[\w-]+\.(webp|png)$/.test(path)) return route.fulfill({path:assets+path.slice('/assets/'.length)});
    return route.abort();
  });
  await page.goto('http://localhost/');
  const codes=await page.evaluate(async()=>{
    const {createWorld}=await import('/assets/apartment-scene.js');
    const {loadMap}=await import('/assets/quality.js');
    await loadMap('woodland');
    window.interior=await import('/assets/furnished.js');
    window.data=await import('/assets/housing.js');
    window.stage=document.querySelector('section');
    window.world=createWorld(stage,()=>{},()=>window.lost=true);
    return Object.keys(data.layouts);
  });
  const targets=[
    ...codes.map(code=>[code,{mode:'unit',code},1120,1120]),
    ['site',{mode:'site'},1440,650],
    ...[1,2,4].flatMap((building,i)=>[
      ['type-'+(i+1),{mode:'building',building},960,1200],
      ['first-'+(i+1),{mode:'floor',building,floor:1},1280,960],
    ]),
    ['upper',{mode:'floor',building:1,floor:2},1280,960],
    ['third',{mode:'floor',building:1,floor:3},1280,960],
  ];
  for(const [name,route,w,h] of targets) {
    const encoded=await page.evaluate(async({route,w,h})=>{
      stage.style.width=w+'px';stage.style.height=h+'px';
      if(route.code) {
        // All overhead maps are saved in the architect's original handedness.
        route.unit={...data.apartments.find(u=>u.code===route.code),row:-1,col:1};
      }
      world.show(route,{still:true,interior});
      if(route.code) world.tool('top');
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      await frame();
      if(window.lost) throw Error('WebGL unavailable');
      const canvas=stage.querySelector('canvas');
      const pixels=canvas.toDataURL('image/webp',.91);
      if(pixels.length<5000) throw Error('Empty render');
      return pixels.split(',')[1];
    },{route,w,h});
    await writeFile(assets+'plans/'+name+'.webp',Buffer.from(encoded,'base64'));
    console.log('Rendered',name);
  }
} finally { await browser.close(); }
