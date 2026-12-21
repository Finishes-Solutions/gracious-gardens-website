import { apartments, buildings, floorUnits, layouts } from './housing.js';
import { setupAR } from './apartment-ar.js?v=2';

const modal = document.getElementById('apartments');
const mainLink = document.querySelector('[data-open-apartments]');
const mapLink = document.querySelector('[data-open-buildings]');
const find = selector => modal.querySelector(selector);
const stage = find('.apt-stage');
const detail = find('.apt-detail');
const tools = find('.apt-tools');
const loading = find('.apt-loading');
const stick=document.createElement('div');
stick.className='apt-stick';
stick.hidden=true;
stick.innerHTML='<span></span>';
stick.setAttribute('aria-hidden','true');
stage.append(stick);
const back = find('.apt-return');
const notes = find('.apt-notes');
const drawings = find('.apt-info');
const arButton=find('.apt-ar');
modal.append(find('#ar-preview').content);
const arSheet=find('.apt-ar-sheet');
const showAR=setupAR(modal);
const icons = {
  back:'M20 12H4m7 7-7-7 7-7', right:'m9 6 6 6-6 6',
  close:'M5 5l14 14M5 19 19 5', info:'M12 7h.01M11 11h1v6m-1 0h2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  in:'M5 12h14m-7-7v14', out:'M5 12h14', map:'M4 3h16v18H4zM4 11h8m0-8v4m0 8v6m0-6h8',
  leftTurn:'M3 4v6h6M3.5 10a8.8 8.8 0 1 1 1 7', rightTurn:'M21 4v6h-6m5.5 0a8.8 8.8 0 1 0-1 7',
  home:'M8 3H3v5m0 8v5h5m8 0h5v-5m0-8V3h-5M8 12a4 4 0 1 1 8 0 4 4 0 1 1-8 0',
  move:'M3 12h18m-9-9v18M6 9l-3 3 3 3m3-9 3-3 3 3m3 3 3 3-3 3m-9 3 3 3 3-3',
  door:'M3 21h18M5 21V3h14v18M5 3l9 3v15M11 13h.01',
  block:'M3 21h18M5 21V3h14v18M9 7h1m4 0h1M9 11h1m4 0h1m-6 4h1m4 0h1m-4 6v-3h2v3',
  up:'M12 20V4m-7 7 7-7 7 7',down:'M12 4v16m-7-7 7 7 7-7',
  check:'m4 12 5 5L20 6', next:'M4 12h16m-7-7 7 7-7 7',
  floor:'m3 6 9-4 9 4-9 4-9-4Zm0 6 9 4 9-4m-18 6 9 4 9-4',
};
function icon(key) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
}
const first = code => apartments.find(u=>u.code===code);
const numbered = n => apartments.find(u=>u.number===Number(n));
const fmt = n => n.toLocaleString('en-US');
const active = yes => ' aria-pressed="'+String(yes)+'"';
const button = (value,label,attrs='')=>'<button type="button" data-go="'+value+'"'+attrs+'>'+label+'</button>';
const roomNames = ['','One bedroom','Two bedrooms','Three bedrooms'];
const levelNames = ['','First floor','Second floor','Third floor'];
const hash = path => '#apartments'+(path?'/'+path:'');
const unitRoute=(unit,byLayout)=> (byLayout?'layout/':'unit/')+unit.number;
const floorRoute=unit=>'floor/'+unit.building+'/'+unit.level;

let world, pending, route, sequence=0, lastUnit=numbered(111), opener;
let restoreHash='', failed=false;
const locator=document.createElement('div');
locator.className='apt-locator';
locator.hidden=true;
const touch=matchMedia('(pointer: coarse)').matches;
const action=touch?'Tap':'Click';
const zoomHint=touch?'Pinch to zoom':'Scroll to zoom';
locator.innerHTML='<div class="apt-map-bar"><span>'+action+' map to move</span>'+
  '<button type="button" class="apt-map-toggle">'+icon('map')+icon('close')+'</button></div>'+
  '<button type="button" class="apt-map-target" aria-label="Walk to a point on the map">'+
  '<img alt="" draggable="false"><span class="apt-map-goal" hidden></span><span class="apt-compass"></span></button>';
stage.append(locator);
const toggle=find('.apt-map-toggle');
const mapTarget=find('.apt-map-target');
function toggleMap(expanded) {
  toggle.setAttribute('aria-expanded',String(expanded));
  toggle.setAttribute('aria-label',expanded?'Hide location map':'Show location map');
  mapTarget.hidden=!expanded;
}
const compactMap=matchMedia('(max-width: 740px), (max-height: 510px)');
toggleMap(!compactMap.matches);
compactMap.addEventListener('change',()=>toggleMap(!compactMap.matches));
toggle.addEventListener('click',()=>toggleMap(mapTarget.hidden));
mapTarget.addEventListener('click',e=>{
  const b=mapTarget.getBoundingClientRect();
  const x=e.detail?(e.clientX-b.left)/b.width:.5;
  const z=e.detail?(e.clientY-b.top)/b.height:.5;
  world.walkToMap(x,z);
  tools.querySelector('span').hidden=true;
});
const still = document.createElement('img');
still.className='apt-still';
still.hidden=true;
stage.append(still);
function mapURL(name) {return '/assets/plans/'+name+'.webp';}
function setMapImage(img,u) {
  img.src=mapURL(u.code);
  img.style.transform=u.row===u.col?'scaleX(-1)':'none';
}
function decode(path) {
  const [mode,id,level,source]=path.split('/');
  if (mode==='site') return {mode};
  if (['building','exterior'].includes(mode) && buildings.some(b=>b.id===Number(id))) {
    return {mode,building:Number(id)};
  }
  if (mode==='floor' && buildings.some(b=>b.id===Number(id)) && ['1','2','3'].includes(level)) {
    return {mode,building:Number(id),floor:Number(level)};
  }
  const unit=numbered(id) || first('B');
  return {mode:mode==='walk'?'walk':'unit', unit, byLayout:mode!=='unit' && source!=='building',
    room:Math.max(0,Math.min(9,Number(level)||0))|0};
}

function showLocation() {
  let text='Apartment buildings', parent='';
  if (route.mode==='floor') {
    text='Building '+route.building+' · '+levelNames[route.floor];
    parent='building/'+route.building;
  } else if(route.mode==='building' || route.mode==='exterior') {
    text='Building '+route.building+' · Type '+buildings[route.building-1].type+' · '+(route.mode==='building'?'Floors':'Exterior');
    parent='site';
  } else if (route.unit) {
    const u=route.unit;
    text='Building '+u.building+' · Floor '+u.level+' · Apt. '+u.number;
    parent=route.mode==='walk'?unitRoute(u,route.byLayout):floorRoute(u);
  }
  find('.apt-location').textContent=text;
  arButton.hidden=!route.unit;
  back.hidden=!parent;
  back.dataset.go=parent;
  back.title=route.mode==='walk'?'Back to apartment':route.mode==='unit'?'See this floor':route.mode==='floor'?'All floors':'All buildings';
  find('canvas').setAttribute('aria-label',text+(route.mode==='walk'?'. '+action+' the floor to move. Drag to look around or use W, A, S and D to walk.':'. Drag or use the arrow keys to rotate. '+zoomHint+'.'));
  for(const tab of modal.querySelectorAll('[data-view]')) {
    tab.setAttribute('aria-pressed', String((tab.dataset.view==='layouts')===!!route.byLayout));
  }
}

function card(label, detail, dest, picked=false) {
  return button(dest,'<span>'+label+'</span><small>'+detail+'</small>'+icon(picked?'check':'right'), picked?' class="selected" aria-current="true"':'');
}
function describe(heading,description) {
  return '<div class="apt-heading"><h2>'+heading+'</h2><p>'+description+'</p></div>';
}
function buildingSelector(id) {
  return '<label class="apt-select"><span class="visually-hidden">Choose a building</span><select>'+
    buildings.map(b=>'<option value="'+b.id+'"'+(id===b.id?' selected':'')+'>Building '+b.id+'</option>').join('')+'</select></label>';
}
function showPanel(rooms) {
  const u=route.unit;
  const inside=route.mode==='walk';
  const fromBuilding=route.byLayout?'':'/building';
  let content='';
  if(route.mode==='site') {
    content=describe('Choose a building','10 buildings · 3 floors each')+
      '<div class="apt-grid">'+buildings.map(b=>
        button('building/'+b.id,icon('block')+'<span>Building '+b.id+'</span>')).join('')+'</div>';
  } else if(route.mode==='building'||route.mode==='exterior') {
    const id=route.building;
    content=buildingSelector(id)+
      (failed?'':'<div class="apt-filter" role="group" aria-label="Building view">'+
      button('building/'+id,'Cutaway',active(route.mode==='building'))+
      button('exterior/'+id,'Exterior',active(route.mode==='exterior'))+'</div>')+
      '<div class="apt-cards">'+[3,2,1].map(n=>
        card(levelNames[n],floorUnits(id,n).length+' apartments','floor/'+id+'/'+n)).join('')+'</div>'+
      button('site',icon('block')+' All buildings',' class="apt-secondary"');
  } else if(route.mode==='floor') {
    const list=floorUnits(route.building,route.floor);
    content=buildingSelector(route.building)+
      '<div class="apt-filter" role="group" aria-label="Floor">'+[1,2,3].map(f=>
        button('floor/'+route.building+'/'+f,'Floor '+f,active(f===route.floor))).join('')+'</div>'+
      '<div class="apt-cards apt-units">'+list.map(a=>
        card('Apt. '+a.number,a.beds+' bed'+(a.accessible?' · Accessible':'')+' · '+fmt(a.area)+' sq ft','unit/'+a.number)).join('')+'</div>';
  } else if (inside) {
    const selected=route.room=rooms[route.room]?route.room:0;
    content=describe(rooms[selected].name,roomNames[u.beds]+(u.accessible?' · Accessible':''))+
      '<div class="apt-grid apt-rooms">'+rooms.map(({name},i)=>
        button('walk/'+u.number+'/'+i+fromBuilding,name,active(i===selected))).join('')+'</div>'+
      button(unitRoute(u,route.byLayout),icon('floor')+' Apartment view',' class="apt-secondary"');
  } else if(u) {
    const step=failed?'':button('walk/'+u.number+'/0'+fromBuilding,icon('door')+' Step inside '+icon('next'),' class="apt-primary"');
    const baths=u.baths+(u.baths===1?' bath':' baths');
    if (route.byLayout) {
      content='<h2 class="apt-heading">Type '+u.letter+' · '+baths+'</h2>'+
        '<div class="apt-filter" role="group" aria-label="Layout variant">'+
        [false,true].map(variant=>button(unitRoute(variant===u.accessible?u:first(u.letter+(variant?'-accessible':'')),true),
          variant?'Accessible':'Standard',active(u.accessible===variant))).join('')+'</div>'+
        '<div class="apt-cards apt-layouts">'+Object.keys(layouts).filter(code=>code.includes('-')===u.accessible).map(code=>{
          const item=first(code);
          const picked=item.code===u.code;
          return card(roomNames[item.beds],fmt(item.area)+' sq ft',unitRoute(picked?u:item,true),picked);
        }).join('')+'</div>';
    } else {
      content=describe(roomNames[u.beds], 'Type '+u.letter+(u.accessible?' · Accessible':'')+' · '+baths+' · '+fmt(u.area)+' sq ft');
    }
    content+=step+button(floorRoute(u),icon('floor')+' View entire floor',' class="apt-secondary"');
    if(!route.byLayout) {
      const siblings=floorUnits(u.building,u.level);
      content+='<div class="apt-cards apt-units">'+siblings.filter(a=>a.number!==u.number).map(a=>
        card('Apt. '+a.number,a.beds+' bed'+(a.accessible?' · Accessible':'')+' · '+fmt(a.area)+' sq ft','unit/'+a.number)).join('')+'</div>';
    }
  }
  detail.innerHTML=content+'<p class="apt-caption">'+button('notes','About the plans',' aria-haspopup="dialog"')+'</p>';
  find('.apt-side').scrollTop=0;
  const roomsBar=find('.apt-rooms');
  if(roomsBar && roomsBar.scrollWidth>roomsBar.clientWidth) {
    const selected=roomsBar.querySelector('[aria-pressed=true]');
    roomsBar.scrollLeft=selected.getBoundingClientRect().left-roomsBar.getBoundingClientRect().left-
      (roomsBar.clientWidth-selected.clientWidth)/2;
  }
}

function showTools() {
  const walk=route.mode==='walk';
  stick.hidden=!walk;
  const options=walk ? [['left','leftTurn','Turn left'],['w','up','Walk forward'],['s','down','Walk backward'],['right','rightTurn','Turn right'],['reset','home','Return to room viewpoint']] :
    [['left','leftTurn','Rotate left'],['right','rightTurn','Rotate right'],
     ...(touch ? [['out','out','Zoom out'],['in','in','Zoom in']] : []),
     ['pan','move','Pan'],...(route.mode==='building'?[]:[['top','map','Top view']]),['reset','home','Reset camera']];
  const prompt={building:'Select a floor',site:'Select a building',floor:'Select an apartment'};
  const hint=walk?action+' floor to walk · Drag to look':(prompt[route.mode]||'Drag to rotate')+' · '+zoomHint;
  tools.innerHTML='<span>'+hint+'</span><div>'+options.map(([key,glyph,name])=>
    '<button type="button" aria-label="'+name+'" title="'+name+'" data-tool="'+key+'"'+(key==='pan'?active(false):'')+'>'+icon(glyph)+'</button>').join('')+'</div>';
  stage.classList.remove('is-panning');
}
stage.addEventListener('pointerdown',e=>{
  if(route.mode==='walk' && !e.target.closest('.apt-locator')) tools.querySelector('span').hidden=true;
});

function selected(id) {
  go(route.mode==='site'?'building/'+id:route.mode==='building'?'floor/'+route.building+'/'+id:'unit/'+id);
}
function unavailable() {
  failed=true;
  if(!modal.open) return;
  world?.stop();
  loading.hidden=true;
  find('canvas').hidden=stick.hidden=tools.hidden=find('.apt-pins').hidden=locator.hidden=true;
  // Keep the address browser, floors, all six layouts and plan notes working.
  if (route.mode==='walk') route.mode='unit';
  if (route.mode==='exterior') route.mode='building';
  modal.dataset.mode=route.mode;
  showLocation();
  still.hidden=false;
  still.style.transform='';
  if(route.unit) setMapImage(still,route.unit);
  else if(route.mode==='site') still.src=mapURL('site');
  else {
    const type=buildings[route.building-1].type;
    const key=route.mode==='building'?'type-'+type:route.floor===1?'first-'+type:route.floor===2?'upper':'third';
    still.src=mapURL(key);
  }
  still.alt='Overhead illustration of '+find('.apt-location').textContent;
  showPanel([]);
  detail.insertAdjacentHTML('afterbegin','<p class="apt-caption">Showing furnished plans because 3D is unavailable on this device.</p>');
}
async function render() {
  const ticket=++sequence;
  if(arSheet.open) arSheet.close();
  if(!/^#apartments(?:\/|$)/.test(location.hash)) {
    if(modal.open) modal.close();
    return;
  }
  if(!modal.open) {
    const playing=document.querySelector('.play-tour[aria-pressed="true"]');
    if(playing) playing.click();
    modal.showModal();
  }
  route=decode(location.hash.slice('#apartments/'.length));
  const focus=modal.contains(document.activeElement)?document.activeElement.dataset.go:null;
  modal.dataset.mode=route.mode;
  showLocation();
  if(route.unit) lastUnit=route.unit;
  if(route.unit && /\/ar(?:-unavailable)?$/.test(location.hash)) {
    showAR(route.unit,location.hash.endsWith('-unavailable'));
  }
  if(failed) return unavailable();
  locator.hidden=route.mode!=='walk';
  if(route.mode==='walk') setMapImage(locator.querySelector('img'),route.unit);
  try {
    if(!world) {
      pending ||= import('./apartment-scene.js?v=9');
      const mod=await pending;
      if(ticket!==sequence || !modal.open) return;
      world=mod.createWorld(stage,selected,unavailable);
    }
    release();
    const rooms=world.show(route);
    showPanel(rooms);
    showTools();
    loading.hidden=true;
    const same=[...detail.querySelectorAll('button')].find(el=>el.dataset.go===focus);
    if (same) same.focus({preventScroll:true});
    else if(focus!=null && !arSheet.open) find('canvas').focus({preventScroll:true});
  } catch(error) {
    console.warn('Showing furnished plans.',error);
    unavailable();
  }
}
function go(path) {
  if(path==='notes') {
    release();
    world?.pause();
    return notes.showModal();
  }
  if(!modal.open) {
    opener=document.activeElement;
    restoreHash=location.hash;
    history.pushState({apartmentView:true},'',hash(path));
  } else {
    history.replaceState(history.state,'',hash(path));
  }
  render();
}
function exit() {
  if(history.state?.apartmentView) history.back();
  else { history.replaceState(null,'',location.pathname+location.search+restoreHash); modal.close(); }
}
modal.addEventListener('cancel',e=>{if(e.target===modal) {e.preventDefault();exit();}});
modal.addEventListener('close',()=>{
  if(modal.open) return;
  ++sequence;
  world?.stop();
  opener?.focus({preventScroll:true});
});
notes.querySelector('.apt-notes-close').innerHTML=icon('close');
for(const close of notes.querySelectorAll('button')) close.onclick=()=>notes.close();
arSheet.querySelector('button').innerHTML=icon('close');
arButton.onclick=()=>{
  release();
  world?.pause();
  showAR(route.unit);
};
drawings.innerHTML=icon('info'); drawings.onclick=()=>go('notes');
back.innerHTML=icon('back');
find('.apt-close').innerHTML=icon('close'); find('.apt-close').onclick=exit;
modal.addEventListener('change',e=>{if(e.target.matches('select')) go(route.mode+'/'+e.target.value+(route.floor?'/'+route.floor:''));});
modal.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b) return;
  if(b.dataset.go) return go(b.dataset.go);
  if(b.dataset.view) return go(b.dataset.view==='site'?'site':unitRoute(lastUnit,true));
  const key=b.dataset.tool;
  if(!key) return;
  if(key==='reset') {
    stage.classList.remove('is-panning');
    tools.querySelector('[data-tool="pan"]')?.setAttribute('aria-pressed','false');
  }
  if(key==='pan') {
    b.setAttribute('aria-pressed',String(stage.classList.toggle('is-panning')));
  } else if(key==='w'||key==='s') {
    if(!e.detail) {world.arrow(key==='w'?1:-1,true); world.arrow(key==='w'?1:-1,false);}
  } else world.tool(key);
});
tools.addEventListener('pointerdown',e=>{
  const b=e.target.closest('button');
  if(!['w','s'].includes(b?.dataset.tool)) return;
  b.setPointerCapture(e.pointerId);
  const direction=b.dataset.tool==='w'?1:-1;
  world.arrow(direction,true);
  const end=()=>{
    b.removeEventListener('pointerup',end);
    b.removeEventListener('lostpointercapture',end);
    world.arrow(direction,false);
  };
  b.addEventListener('pointerup',end);
  b.addEventListener('lostpointercapture',end);
});

// One finger steers while a second can pan the camera. Pointer capture keeps
// movement continuous even when a thumb slides off the control.
let steering;
function steer(e) {
  if(e.pointerId!==steering) return;
  const box=stick.getBoundingClientRect();
  const dx=e.clientX-box.left-box.width/2, dy=e.clientY-box.top-box.height/2;
  const radius=box.width*.31;
  const length=Math.max(radius,Math.hypot(dx,dy));
  const x=dx/length, y=dy/length;
  stick.firstChild.style.transform='translate('+x*radius+'px,'+y*radius+'px)';
  if(Math.hypot(x,y)<.12) world.stick(0,0);
  else world.stick(x,-y);
}
function release() {
  if(steering==null) return;
  steering=null;
  stick.firstChild.style.transform='';
  world.stick(0,0);
}
stick.addEventListener('pointerdown',e=>{
  if(steering!=null || e.button!==0) return;
  steering=e.pointerId;
  stick.setPointerCapture(steering);
  steer(e);
});
stick.addEventListener('pointermove',steer);
stick.addEventListener('lostpointercapture',e=>{if(e.pointerId===steering)release();});
window.addEventListener('blur',release);

mainLink.href='#apartments';
mainLink.firstChild.textContent='Explore apartments ';
mapLink.hidden=false;
mapLink.href='#apartments/site';
const entry=document.getElementById('tour-tools').content.querySelector('.inside-link');
entry.hidden=false;
document.querySelectorAll('.inside-link').forEach(el=>el.hidden=false);
document.addEventListener('click',e=>{
  const anchor=e.target.closest('a[href^="#apartments"]');
  if (!anchor || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  const path=anchor.hash.slice('#apartments/'.length);
  if (document.fullscreenElement?.classList.contains('model-view')) {
    document.exitFullscreen().then(()=>go(path),()=>go(path));
  } else go(path);
});
window.addEventListener('hashchange',render);
render();
