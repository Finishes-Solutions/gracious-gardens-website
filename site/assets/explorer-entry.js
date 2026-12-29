// Keep the full-screen dialog, AR controls and their styles off the home
// page's critical path. Direct apartment links start loading immediately.
const mainLink = document.querySelector('[data-open-apartments]');
const mapLink = document.querySelector('[data-open-buildings]');
mainLink.hidden=false;
mapLink.hidden=false;
mapLink.href='#apartments/site';
const entry=document.getElementById('tour-tools').content.querySelector('.inside-link');
entry.hidden=false;
document.querySelectorAll('.inside-link').forEach(el=>el.hidden=false);

const styles=document.getElementById('explorer-styles');
let pending, sequence=0;
function prepare() {
  if (!pending) {
    const css=new Promise((resolve,reject)=>{
      styles.addEventListener('load',resolve,{once:true});
      styles.addEventListener('error',reject,{once:true});
      styles.disabled=false;
    });
    pending=Promise.all([import('./explorer.js?v=16'),css]).then(([viewer])=>viewer)
      .catch(error=>{
        console.warn('Apartment explorer unavailable.',error);
        mainLink.hidden=mapLink.hidden=entry.hidden=true;
        document.querySelectorAll('.inside-link').forEach(el=>el.hidden=true);
      });
  }
  return pending;
}
const anchor = event => event.target.closest('a[href^="#apartments"]');
for (const event of ['pointerover','focusin']) {
  document.addEventListener(event,e=>{ if (anchor(e)) prepare(); });
}
document.addEventListener('click',async e=>{
  const link=anchor(e);
  if (!link || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  const ticket=++sequence;
  const viewer=prepare();
  if (document.fullscreenElement?.classList.contains('model-view')) {
    await document.exitFullscreen().catch(()=>{});
  }
  const api=await viewer;
  if(ticket!==sequence) return;
  if (api) api.go(link.hash.slice('#apartments/'.length));
  else location.hash='floor-plans';
});
async function route() {
  const ticket=++sequence;
  if (!pending && !/^#apartments(?:\/|$)/.test(location.hash)) return;
  const api=await prepare();
  if (ticket===sequence) api?.render();
}
window.addEventListener('hashchange',route);
route();
