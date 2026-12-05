/* ---- live editing: link a plugin file on disk; each save reloads it here (File System Access API) ---- */
const LIVE={h:null, name:'', mod:0, id:null, err:null, timer:0, busy:false, pending:null};
async function liveLink(){
  try{ const [h]=await showOpenFilePicker({types:[{description:'Replimat plugin', accept:{'text/javascript':['.js','.mjs']}}]}); await liveStart(h, true); }
  catch(e){ if(e.name!=='AbortError') toast('Couldn’t link the file: '+e.message, 5000); }
}
async function liveStart(h, open){
  clearInterval(LIVE.timer); Object.assign(LIVE, {h, name:h.name, mod:0, id:null, err:null, pending:null});
  IDB.setMeta('liveFile', h).catch(()=>{});
  LIVE.timer=setInterval(()=>liveTick(false), 700);
  await liveTick(true, open);
}
function liveStop(){ clearInterval(LIVE.timer); Object.assign(LIVE, {h:null, id:null, err:null, pending:null, timer:0}); IDB.setMeta('liveFile', null).catch(()=>{}); syncLive(); }
async function liveTick(first, open){
  if(!LIVE.h || LIVE.busy) return; LIVE.busy=true;
  try{
    let f; try{ f=await LIVE.h.getFile(); }catch(e){ LIVE.err='can’t read '+LIVE.name+' ('+e.message+')'; return; }
    if(f.lastModified===LIVE.mod) return;
    LIVE.mod=f.lastModified;
    try{
      const e=await plugInstall(await f.text(), LIVE.name, {live:true});
      LIVE.err=null; LIVE.id=e.id;
      if(open){ if(S.app!=='plug') setApp('plug'); if(PL.cur!==e.id) plugOpen(e.id); }
      if(!first) toast('Reloaded '+LIVE.name, 1200);
    }catch(err){ LIVE.err=err.message; }
  }finally{ LIVE.busy=false; syncLive(); }
}
function syncLive(){
  const bar=document.getElementById('plugLiveBar'); if(!bar) return;
  bar.hidden=!LIVE.h && !LIVE.pending;
  bar.classList.toggle('perr', !!LIVE.err);
  document.getElementById('plugLiveTxt').textContent = LIVE.pending ? 'Live editing paused: '+LIVE.pending.name
    : LIVE.err ? '⚠ '+LIVE.name+' — '+LIVE.err : 'Live: '+LIVE.name+' — reloads when you save';
  document.getElementById('plugLiveResume').hidden=!LIVE.pending;
}
async function liveResume(){
  const h=LIVE.pending; if(!h) return;
  try{ if(await h.requestPermission({mode:'read'})==='granted') await liveStart(h, true); }catch(e){ toast(e.message); }
}
async function liveInit(){
  if(!window.showOpenFilePicker){ document.getElementById('plugLive').hidden=true; return; }
  try{ const h=await IDB.getMeta('liveFile'); if(!h || !h.queryPermission) return;
    if(await h.queryPermission({mode:'read'})==='granted') await liveStart(h, false);
    else { LIVE.pending=h; syncLive(); } }catch(e){}
}

async function plugInit(){
  const probe=new PlugHost(null);
  for(const src of PLUG_EXAMPLES){ try{ await plugRegister(src,true,probe); }catch(e){ console.error('built-in plugin',e); } }
  probe.stop();
  let saved=[]; try{ saved=await IDB.allPlugins(); }catch(e){}
  for(const r of saved){ try{ await plugRegister(r.src,false); }catch(e){ console.warn('plugin '+r.id+' failed to load: '+e.message); } }
  drawPlugList();
  liveInit();
}

document.getElementById('plugList').addEventListener('click',e=>{
  const it=e.target.closest('.pitem'); if(!it) return;
  const pe=plugById(it.dataset.pid), act=e.target.closest('[data-act]'); if(!pe) return;
  if(act && act.dataset.act==='src'){ saveBlob(new Blob([pe.src],{type:'text/javascript'}), plugFileName(pe)); return; }
  if(act && act.dataset.act==='rm'){ plugRemove(pe.id); return; }
  plugOpen(pe.id);
});
document.getElementById('plugList').addEventListener('keydown',e=>{ if(e.key==='Enter' && e.target.classList.contains('pitem')) e.target.click(); });
document.getElementById('plugBack').onclick=()=>plugClose();
document.getElementById('plugInstall').onclick=async()=>{ const fs=await pickPluginFiles(); if(fs.length) installPluginFiles(fs); };
document.getElementById('plugTemplate').onclick=()=>saveBlob(new Blob([PLUG_TEMPLATE()],{type:'text/javascript'}),'my-part.js');
document.getElementById('plugQ').addEventListener('input',()=>drawPlugList());
document.getElementById('prefFitIc').innerHTML=miniSvg('clear');
document.getElementById('prefFit').value=fmt(PREF.fit);
document.getElementById('prefFit').addEventListener('change',e=>{ const v=+e.target.value; if(v>=0 && v<=1.5) setPrinterFit(v); else e.target.value=fmt(PREF.fit); });
/* a new printer fit moves every clearance still at the old one; values someone typed stay put */
function setPrinterFit(v){
  const old=PREF.fit, same=x=>Math.abs(+x-old)<1e-9; v=+(+v).toFixed(3); if(v===old) return;
  PREF.fit=v; try{ localStorage.setItem('replimat.fit', String(v)); }catch(e){}
  if(same(S.t.clr)){ S.t.clr=v; syncThreadInputs(); }
  if(same(X.l.clr)) X.l.clr=v;
  if(BLANK.fast && same(BLANK.fast.t.clr)) BLANK.fast.t.clr=v;
  if(BLANK.box && same(BLANK.box.l.clr)) BLANK.box.l.clr=v;
  const d=plugDef(); if(d) d.params.forEach(q=>{ if(q.fitDefault && same(PL.params[q.key])) PL.params[q.key]=v; });
  document.getElementById('prefFit').value=fmt(v); renderCards(); render(); toast('Printer fit: '+fmt(v)+' mm');
}
document.getElementById('plugTypes').onclick=()=>saveBlob(new Blob([PLUG_DTS],{type:'text/plain'}),'replimat.d.ts');
document.getElementById('plugLive').onclick=liveLink;
document.getElementById('plugLiveStop').onclick=liveStop;
document.getElementById('plugLiveResume').onclick=liveResume;
addEventListener('focus',()=>{ if(LIVE.h) liveTick(false); });

