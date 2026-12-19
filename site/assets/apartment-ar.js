// Native viewers own camera access and plane tracking. Nothing from the
// camera is sent to the site. The desktop handoff is generated locally.
function phoneURL(unit,screen='ar') {
  const preview=document.querySelector('meta[name="phone-preview"]');
  const url=new URL(preview?.content || '/',location.href);
  url.hash='apartments/unit/'+unit.number+'/'+screen;
  return url.href;
}

export function modelPath(unit) {
  return '/assets/ar/'+unit.code+(unit.row===unit.col?'-mirror':'');
}

function sceneViewer(unit) {
  const model=new URL(modelPath(unit)+'.glb',location.href).href;
  const fallback=phoneURL(unit,'ar-unavailable');
  const title='Gracious Gardens · Apartment '+unit.number;
  return 'intent://arvr.google.com/scene-viewer/1.0?file='+encodeURIComponent(model)+
    '&mode=ar_preferred&title='+encodeURIComponent(title)+
    '#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;'+
    'S.browser_fallback_url='+encodeURIComponent(fallback)+';end;';
}

async function drawCode(image,url) {
  const {qrcode}=await import('./qr.js');
  const qr=qrcode(0,'M');
  qr.addData(url);
  qr.make();
  image.src=qr.createDataURL(7,28);
  image.hidden=false;
}

export function setupAR(modal) {
  const sheet=modal.querySelector('.apt-ar-sheet');
  const action=sheet.querySelector('.apt-launch');
  const qr=sheet.querySelector('.apt-qr');
  const plan=sheet.querySelector('.apt-ar-plan');
  const instructions=sheet.querySelector('p');
  const footnote=sheet.querySelector('small');
  const note=sheet.querySelector('.visual-note');
  note.append(modal.querySelector('.visual-disclaimer').cloneNode(true));
  note.addEventListener('toggle',()=>{
    if(note.open) note.scrollIntoView({block:'nearest',behavior:'instant'});
  });
  const ios=action.relList.supports?.('ar') || /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  const android=/Android/i.test(navigator.userAgent);
  sheet.querySelector('button').onclick=()=>sheet.close();
  // A QR link opens both dialogs in the same activation. Consume one
  // dismissal here so Escape or the phone's Back button keeps the unit.
  sheet.addEventListener('cancel',event=>{
    event.preventDefault();
    sheet.close();
  });
  sheet.addEventListener('close',()=>{
    if(sheet.open) return;
    if (/\/ar(?:-unavailable)?$/.test(location.hash)) {
      history.replaceState(history.state,'',location.hash.replace(/\/ar(?:-unavailable)?$/,''));
    }
  });
  return function showAR(unit,failed=false) {
    sheet.querySelector('h2').textContent='Apartment '+unit.number+' in AR';
    sheet.querySelector('.apt-ar-label').textContent=unit.beds+' bed · Type '+unit.letter+
      (unit.accessible?' accessible':'')+' · 1:20 scale';
    qr.hidden=true;
    action.hidden=plan.hidden=!(ios||android) || failed;
    note.open=false;
    footnote.textContent='';
    if(failed) {
      plan.hidden=false;
      instructions.textContent='The AR viewer couldn’t open. Try Chrome on an AR-enabled Android phone or Safari on an iPhone. You can still explore the apartment in 3D here.';
    } else if(ios||android) {
      instructions.textContent='Aim your camera at a clear table or floor. Place the furnished model, then pinch to resize it and walk around it.';
      action.rel=ios?'ar':'';
      action.href=ios?modelPath(unit)+'.usdz':sceneViewer(unit);
      footnote.textContent=ios?'For best results, open in Safari and choose AR.':'If only 3D appears, AR may be unavailable on this device.';
    } else {
      const url=phoneURL(unit);
      const local=document.querySelector('meta[name="phone-preview"]');
      if(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname)) {
        plan.hidden=false;
        instructions.textContent='Open this apartment in Safari on an iPhone or Chrome on an Android phone to place a furnished model in your space. This preview is only available on this computer.';
      } else {
        instructions.textContent='Scan with your phone to place a furnished model of this apartment on a table or floor.';
        if(local) footnote.textContent='Connect your phone to the same network as this computer.';
        drawCode(qr,url).catch(()=>{
          instructions.textContent='Open this link on your phone to view the model in AR.';
          footnote.textContent=url;
        });
      }
    }
    if(!plan.hidden) {
      plan.src='/assets/plans/'+unit.code+'.webp';
      plan.style.transform=unit.row===unit.col?'scaleX(-1)':'none';
    }
    if(!sheet.open) sheet.showModal();
  };
}
