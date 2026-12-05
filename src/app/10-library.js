/* ===================== models: save / library / import / export =====================
   A model is the active workspace (fasteners, gears or box) as JSON plus a preview image.
   It's stored in a folder the user picks (File System Access API, Chromium browsers) or,
   without one, in this browser's IndexedDB. Nothing leaves the machine. */
const MODEL_EXT='.replimat.json', OLD_EXT='.partforge.json';        // files from before the rename still open
const APP_NAME={fast:'Fasteners', gear:'Gears', box:'Box', plug:'Plugin'};
const APP_IC=()=>({fast:IC.appFast, gear:IC.appGear, box:IC.appBox, plug:IC.appPlug});
function workspaceState(){
  const c=o=>JSON.parse(JSON.stringify(o));
  if(S.app==='gear') return {mode:S.mode, t:c(G.t), b:c(G.b), pieces:c(G.pieces)};
  if(S.app==='box') return {mode:S.mode, b:c(X.b), l:c(X.l), pieces:c(X.pieces)};
  if(S.app==='plug') return {mode:S.mode, plugin:PL.cur, params:PL.cur?c(PL.params):null};
  return {mode:S.mode, base:S.base, size:S.size, t:c(S.t), b:c(S.b), std:c(S.std), pieces:c(S.pieces)};
}
const seqOf=ps=>ps.reduce((m,p)=>Math.max(m, parseInt(String(p.id).replace(/\D/g,''))||0), 0);
function loadWorkspace(app, st){
  st=JSON.parse(JSON.stringify(st));
  if(S.app!==app) setApp(app);
  if(app==='gear'){ Object.assign(G.t,st.t); Object.assign(G.b,st.b); G.pieces=st.pieces||[]; gearSeq=seqOf(G.pieces); syncGearInputs(true); }
  else if(app==='box'){ Object.assign(X.b,st.b); Object.assign(X.l,st.l); X.pieces=st.pieces||[]; boxSeq=seqOf(X.pieces); }
  else if(app==='plug'){                                      // a plugin model: reopen its plugin, or the plugin list
    if(st.plugin && plugById(st.plugin)){ plugOpen(st.plugin, st.params, st.mode); return; }
    if(st.plugin) toast('This model needs the plugin “'+st.plugin+'” — install it, then open the model again', 6000);
    if(PL.cur) plugClose(); return;
  }
  else { S.base=st.base; S.size=st.size; Object.assign(S.t,st.t); Object.assign(S.b,st.b); Object.assign(S.std,st.std);
    S.pieces=st.pieces||[]; pieceSeq=seqOf(S.pieces);
    document.getElementById('base').value=S.base; syncThreadInputs(); syncDepth(true); }
  if(st.mode) S.mode=st.mode;
  document.getElementById('pairMode').value=S.mode;
  S.sel=cardIds()[0]||null; bpFocus=null; render._placed=false;
  renderCards(); render();
}
function suggestName(){
  if(S.app==='gear') return 'Gears '+[G.b.teeth].concat(G.pieces.map(p=>p.teeth)).join('/')+'T m'+fmt(gearT().mod);
  if(S.app==='box') return 'Box '+fmt(X.b.w)+'×'+fmt(X.b.d)+'×'+fmt(X.b.h);
  if(S.app==='plug') return hudLabel()+(PL.res && PL.res.summary ? ' '+PL.res.summary : '');
  const B={bolt:'Bolt', screw:'Cap screw', rod:'Threaded rod', none:'Nut'}[S.base];
  return B+' '+sizeLabel()+(S.base!=='none'?'×'+fmt(S.b.len):'');
}
function modelSummary(){ return hudLabel()+' · '+exportGroups.length+' part'+(exportGroups.length===1?'':'s'); }
/* preview: the model framed from a fixed 3/4 view (same for every model), cropped to 4:3 and shrunk.
   The next animation frame redraws the editor's own camera. */
function snapThumb(){
  try{
    if(!renderer || !scene || !mesh) return null;
    const src=renderer.domElement;
    if(!src.width || !src.height) return null;
    const sph=new THREE.Box3().setFromObject(mesh).getBoundingSphere(new THREE.Sphere());
    const cam=camera.clone(), ar=src.width/src.height;
    cam.aspect=ar; cam.updateProjectionMatrix();
    // the 4:3 crop keeps the full height on a wide canvas, less of it on a tall one
    const t=Math.tan(cam.fov*Math.PI/360)*Math.min(1, ar/(4/3));
    const dir=new THREE.Vector3(1,-1.35,0.95).normalize();
    cam.position.copy(sph.center).addScaledVector(dir, sph.radius*0.92/Math.sin(Math.atan(t)));
    cam.up.set(0,0,1); cam.lookAt(sph.center);
    cam.near=Math.max(0.01,sph.radius*0.01); cam.far=sph.radius*20+cam.position.distanceTo(sph.center); cam.updateProjectionMatrix();
    const gv=grid&&grid.visible; if(grid) grid.visible=false;          // the floor grid would crowd a small preview
    renderer.render(scene,cam); if(grid) grid.visible=gv;
    const W=400, H=300, c=document.createElement('canvas'); c.width=W; c.height=H;
    let sw=src.width, sh=src.height; if(sw/sh>W/H) sw=sh*W/H; else sh=sw*H/W;
    c.getContext('2d').drawImage(src,(src.width-sw)/2,(src.height-sh)/2,sw,sh,0,0,W,H);
    const u=c.toDataURL('image/webp',0.86); return u.startsWith('data:image/webp') ? u : c.toDataURL('image/png');
  }catch(e){ return null; }
}

/* ---- storage: IndexedDB always (models, plus the remembered folder handle); a folder when connected ---- */
const IDB=(()=>{
  let dbp=null;
  const open=()=>dbp||(dbp=new Promise((res,rej)=>{ const r=indexedDB.open('replimat',1); let fresh=false;
    r.onupgradeneeded=e=>{ const db=r.result, has=n=>db.objectStoreNames.contains(n); fresh=e.oldVersion===0;
      if(!has('models')) db.createObjectStore('models',{keyPath:'id'}); if(!has('meta')) db.createObjectStore('meta');
      if(!has('plugins')) db.createObjectStore('plugins',{keyPath:'id'}); };
    r.onsuccess=()=>{ const db=r.result; (fresh ? migrate(db) : Promise.resolve()).catch(e=>console.warn('migration',e)).then(()=>res(db)); };
    r.onerror=()=>rej(r.error); }));
  /* the app was called Part Forge: move that database's models, plugins and folder handle across once, then drop it */
  const migrate=db=>new Promise(res=>{
    const r=indexedDB.open('partforge');
    r.onupgradeneeded=()=>r.transaction.abort();            // there was no old database — don't create one
    r.onerror=()=>res();
    r.onsuccess=()=>{ const old=r.result, names=[...old.objectStoreNames].filter(n=>db.objectStoreNames.contains(n));
      if(!names.length){ old.close(); return res(); }
      const t=old.transaction(names,'readonly'), got={};
      names.forEach(n=>{ const st=t.objectStore(n), k=st.getAllKeys(), v=st.getAll(); got[n]={k, v}; });
      t.oncomplete=()=>{ old.close();
        const w=db.transaction(names,'readwrite');
        names.forEach(n=>{ const st=w.objectStore(n), g=got[n]; g.v.result.forEach((x,i)=>st.keyPath ? st.put(x) : st.put(x,g.k.result[i])); });
        w.oncomplete=()=>{ indexedDB.deleteDatabase('partforge'); res(); }; w.onerror=()=>res(); };
      t.onerror=()=>{ old.close(); res(); }; };
  });
  const tx=(store,mode,fn)=>open().then(db=>new Promise((res,rej)=>{ const t=db.transaction(store,mode), q=fn(t.objectStore(store));
    t.oncomplete=()=>res(q&&q.result); t.onerror=()=>rej(t.error); }));
  return { all:()=>tx('models','readonly',s=>s.getAll()), put:m=>tx('models','readwrite',s=>s.put(m)),
    del:id=>tx('models','readwrite',s=>s.delete(id)),
    allPlugins:()=>tx('plugins','readonly',s=>s.getAll()), putPlugin:x=>tx('plugins','readwrite',s=>s.put(x)), delPlugin:id=>tx('plugins','readwrite',s=>s.delete(id)),
    getMeta:k=>tx('meta','readonly',s=>s.get(k)), setMeta:(k,v)=>tx('meta','readwrite',s=>v==null?s.delete(k):s.put(v,k)) };
})();
const FS_OK=typeof window.showDirectoryPicker==='function';
const Store={
  dir:null, needsPermission:false, files:{},                 // files: model id → file name in the folder
  async init(){
    if(!FS_OK) return;
    try{ const h=await IDB.getMeta('dir'); if(!h) return;
      const q=await h.queryPermission({mode:'readwrite'});
      if(q==='granted') this.dir=h; else { this.pending=h; this.needsPermission=true; } }catch(e){}
  },
  where(){ return this.dir ? 'folder' : 'browser'; },
  async connect(){
    const h=await window.showDirectoryPicker({id:'replimat', mode:'readwrite'});
    await IDB.setMeta('dir',h); this.dir=h; this.pending=null; this.needsPermission=false;
    const local=await IDB.all();
    if(local.length && confirm('Copy the '+local.length+' model'+(local.length>1?'s':'')+' saved in this browser into “'+h.name+'”?')){
      await this.list(); for(const m of local) await this.put(m); }
  },
  async reconnect(){ if(!this.pending) return; if(await this.pending.requestPermission({mode:'readwrite'})==='granted'){ this.dir=this.pending; this.pending=null; this.needsPermission=false; } },
  async disconnect(){ this.dir=null; this.pending=null; this.needsPermission=false; await IDB.setMeta('dir',null); },
  async list(){
    if(!this.dir) return IDB.all();
    const out=[]; this.files={};
    for await (const [name,h] of this.dir.entries()){
      if(h.kind!=='file' || !(name.endsWith(MODEL_EXT)||name.endsWith(OLD_EXT))) continue;
      try{ const m=parseModel(JSON.parse(await (await h.getFile()).text()));
        if(m){ if(this.files[m.id]) m.id=newId(); this.files[m.id]=name; out.push(m); } }catch(e){}
    }
    return out;
  },
  async put(m){
    if(!this.dir) return IDB.put(m);
    const name=fileSlug(m.name)+'--'+m.id.slice(0,8)+MODEL_EXT, old=this.files[m.id];
    const fh=await this.dir.getFileHandle(name,{create:true}), w=await fh.createWritable();
    await w.write(JSON.stringify(m,null,1)); await w.close();
    if(old && old!==name) try{ await this.dir.removeEntry(old); }catch(e){}
    this.files[m.id]=name;
  },
  async del(id){
    if(!this.dir) return IDB.del(id);
    const f=this.files[id]; if(f) await this.dir.removeEntry(f); delete this.files[id];
  }
};
const newId=()=>(crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+Math.random().toString(36).slice(2));
const fileSlug=n=>(String(n||'model').normalize('NFKD').replace(/[^\w.\- ]+/g,'').trim().replace(/\s+/g,'-').slice(0,60)||'model');
function parseModel(o){
  if(!o || (o.format!=='replimat' && o.format!=='partforge') || !APP_NAME[o.app] || !o.state) return null;
  return {format:'replimat', version:o.version||1, id:String(o.id||newId()), name:String(o.name||'Untitled'), app:o.app,
    created:o.created||Date.now(), updated:o.updated||Date.now(), summary:o.summary||'', parts:o.parts||[], thumb:o.thumb||null, state:o.state,
    plugin: o.app==='plug' && o.plugin ? {id:String(o.plugin.id||'').slice(0,64), name:String(o.plugin.name||'').slice(0,60), version:String(o.plugin.version||'').slice(0,20)} : undefined};
}

/* ---- the open model ---- */
const CUR={id:null, name:'', savedName:'', created:null, saved:null};      // saved: workspace JSON at the last save/open
const wsKey=()=>S.app+JSON.stringify(workspaceState());
function isDirty(){ return CUR.saved!==wsKey() || CUR.name!==CUR.savedName; }
function syncFileBar(){
  const n=document.getElementById('modelName');
  if(document.activeElement!==n) n.value=CUR.name;
  n.placeholder=suggestName();
  document.getElementById('dirtyDot').hidden=!isDirty();
  wipSoon();
}
function toast(msg, ms){
  let t=document.getElementById('toast');
  if(!t){ t=document.createElement('div'); t.id='toast'; t.className='toast off'; document.body.appendChild(t); }
  t.textContent=msg; t.classList.remove('off'); clearTimeout(toast._t); toast._t=setTimeout(()=>t.classList.add('off'),ms||2200);
}
function currentModel(){
  const now=Date.now();
  return {format:'replimat', version:1, id:CUR.id||newId(), name:(CUR.name||'').trim()||suggestName(), app:S.app,
    created:CUR.created||now, updated:now, summary:modelSummary(), parts:exportGroups.map(g=>g.name),
    thumb:snapThumb(), state:workspaceState(),
    plugin: S.app==='plug' && plugDef() ? {id:plugDef().id, name:plugDef().name, version:plugDef().version} : undefined};
}
async function saveModel(){
  const m=currentModel();
  try{ await Store.put(m); }catch(e){ console.error(e); toast('Couldn’t save: '+e.message); return; }
  Object.assign(CUR,{id:m.id, name:m.name, savedName:m.name, created:m.created, saved:wsKey()});
  syncFileBar(); toast('Saved “'+m.name+'”'+(Store.dir?' to '+Store.dir.name:''));
  if(!document.getElementById('lib').hidden) Lib.refresh();
}
function openModel(m){
  if(isDirty() && CUR.saved!==null && !confirm('Discard unsaved changes to “'+(CUR.name||suggestName())+'”?')) return false;
  loadWorkspace(m.app, m.state);
  Object.assign(CUR,{id:m.id, name:m.name, savedName:m.name, created:m.created, saved:wsKey()});
  syncFileBar(); return true;
}
const BLANK={};                                              // each workspace as it boots, for "New"
function newModel(app){
  if(isDirty() && CUR.saved!==null && !confirm('Discard unsaved changes to “'+(CUR.name||suggestName())+'”?')) return false;
  loadWorkspace(app, BLANK[app]);
  Object.assign(CUR,{id:null, name:'', savedName:'', created:null, saved:wsKey()}); syncFileBar(); return true;
}

/* ---- files ---- */
function modelFile(m){ return new Blob([JSON.stringify(m,null,1)],{type:'application/json'}); }
async function exportModels(ms, name){
  const blob = ms.length===1 ? modelFile(ms[0]) : new Blob([JSON.stringify({format:'replimat-library', models:ms},null,1)],{type:'application/json'});
  if(window.showSaveFilePicker){
    try{ const h=await showSaveFilePicker({suggestedName:name, types:[{description:'Replimat model', accept:{'application/json':['.json']}}]});
      const w=await h.createWritable(); await w.write(blob); await w.close(); return; }
    catch(e){ if(e.name==='AbortError') return; }
  }
  saveBlob(blob,name);
}
async function importFiles(files){
  const have=new Set((await Store.list()).map(m=>m.id)), got=[];
  for(const f of files){
    try{ const o=JSON.parse(await f.text());
      (/^(replimat|partforge)-library$/.test(o.format) ? o.models||[] : [o]).forEach(x=>{ const m=parseModel(x); if(m) got.push(m); }); }
    catch(e){ console.warn('skipped',f.name,e); }
  }
  for(const m of got){ if(have.has(m.id)) m.id=newId(); have.add(m.id); await Store.put(m); }
  toast(got.length ? 'Imported '+got.length+' model'+(got.length>1?'s':'') : 'No Replimat models in '+(files.length>1?'those files':'that file'));
  return got;
}
async function pickImport(){
  if(window.showOpenFilePicker){
    try{ const hs=await showOpenFilePicker({multiple:true, types:[{description:'Replimat model', accept:{'application/json':['.json']}}]});
      return importFiles(await Promise.all(hs.map(h=>h.getFile()))); }
    catch(e){ if(e.name==='AbortError') return []; }
  }
  return new Promise(res=>{ const inp=document.getElementById('libFile');
    inp.onchange=async()=>{ const r=await importFiles([...inp.files]); inp.value=''; res(r); }; inp.click(); });
}

/* ---- library page (#library) ---- */
const Lib={
  models:[], kind:'all', q:'', sort:'recent',
  show(){ if(location.hash!=='#library') location.hash='library'; else this.open(); },
  hide(){ if(location.hash==='#library') history.back(); else this.close(); },
  open(){ document.getElementById('lib').hidden=false; this.refresh(); setTimeout(()=>document.getElementById('libQ').focus(),0); },
  close(){ document.getElementById('lib').hidden=true; },
  async refresh(){ try{ this.models=await Store.list(); }catch(e){ console.error(e); this.models=[]; } this.draw(); },
  draw(){
    const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
    const terms=this.q.toLowerCase().split(/\s+/).filter(Boolean);
    const kindName=m=>m.app==='plug' && m.plugin && m.plugin.name ? m.plugin.name : APP_NAME[m.app];
    const hay=m=>(m.name+' '+kindName(m)+' '+m.summary+' '+(m.parts||[]).join(' ')).toLowerCase();
    const hl=t=>{ let h=esc(t); terms.forEach(w=>{ h=h.replace(new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig'),'<mark>$1</mark>'); }); return h; };
    const counts={all:this.models.length, fast:0, gear:0, box:0, plug:0}; this.models.forEach(m=>counts[m.app]++);
    document.getElementById('libKinds').innerHTML=[['all','All',''],['fast','Fasteners',IC.appFast],['gear','Gears',IC.appGear],['box','Boxes',IC.appBox],['plug','Plugins',IC.appPlug]]
      .map(([k,l,ic])=>'<button type="button" class="chipf'+(this.kind===k?' on':'')+'" data-kind="'+k+'">'+ic+l+' <b>'+counts[k]+'</b></button>').join('');
    let ms=this.models.filter(m=>(this.kind==='all'||m.app===this.kind) && terms.every(w=>hay(m).includes(w)));
    const by={recent:(a,b)=>b.updated-a.updated, created:(a,b)=>b.created-a.created, name:(a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})}[this.sort];
    ms.sort(by);
    const when=t=>{ const d=(Date.now()-t)/1000; return d<60?'just now':d<3600?Math.floor(d/60)+' min ago':d<86400?Math.floor(d/3600)+' h ago'
      :new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric',year:new Date(t).getFullYear()===new Date().getFullYear()?undefined:'numeric'}); };
    const A=(act,title,svg)=>'<button type="button" class="ibtn" data-act="'+act+'" title="'+title+'">'+svg+'</button>';
    const ic=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
    const grid=document.getElementById('libGrid');
    grid.innerHTML = ms.length ? ms.map(m=>'<div class="mcard'+(m.id===CUR.id?' cur':'')+'" tabindex="0" data-id="'+esc(m.id)+'" title="Open '+esc(m.name)+'">'
        +'<div class="mthumb">'+(m.thumb?'<img alt="" loading="lazy" src="'+esc(m.thumb)+'">':APP_IC()[m.app])
        +'<span class="kind">'+APP_IC()[m.app]+esc(kindName(m))+'</span></div>'
        +'<div class="mbody"><b>'+hl(m.name)+'</b><small>'+hl(m.summary||'')+'</small></div>'
        +'<div class="macts"><span class="when">'+when(m.updated)+'</span>'
        +A('rename','Rename',ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>'))
        +A('dup','Duplicate',ic('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>'))
        +A('export','Export file',dlSvg())
        +A('del','Delete',TRASH_SVG)+'</div></div>').join('')
      : '<div class="lib-empty">'+(this.models.length ? 'Nothing matches “'+esc(this.q)+'”.'
          : 'No saved models yet.<br>Press <b>Save</b> (⌘S) in the editor, or <b>Import</b> a <code>'+MODEL_EXT+'</code> file.')+'</div>';
    const st=document.getElementById('libStore');
    const fold=ic('<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/>');
    st.innerHTML = Store.dir ? fold+'Folder <b>'+esc(Store.dir.name)+'</b> <button type="button" class="linkbtn" data-store="disconnect">Use this browser instead</button>'
      : Store.needsPermission ? fold+'Folder <b>'+esc(Store.pending.name)+'</b> needs permission <button type="button" class="linkbtn" data-store="reconnect">Allow access</button>'
      : ic('<rect x="3.5" y="4.5" width="17" height="12" rx="1.5"/><path d="M8 20h8M12 16.5V20"/>')+'Saved in this browser'
        +(FS_OK?' <button type="button" class="linkbtn" data-store="connect">Save to a folder…</button>':' · export files to back up');
  },
  find(id){ return this.models.find(m=>m.id===id); }
};
document.getElementById('libBtn').onclick=()=>Lib.show();
document.getElementById('libClose').onclick=()=>Lib.hide();
document.getElementById('saveBtn').onclick=saveModel;
document.getElementById('modelName').addEventListener('input',e=>{ CUR.name=e.target.value; syncFileBar(); });
document.getElementById('modelName').addEventListener('keydown',e=>{ if(e.key==='Enter') e.target.blur(); });
document.getElementById('libQ').addEventListener('input',e=>{ Lib.q=e.target.value; Lib.draw(); });
document.getElementById('libSort').addEventListener('change',e=>{ Lib.sort=e.target.value; Lib.draw(); });
document.getElementById('libKinds').addEventListener('click',e=>{ const b=e.target.closest('[data-kind]'); if(b){ Lib.kind=b.dataset.kind; Lib.draw(); } });
document.getElementById('libNew').onclick=()=>{ if(newModel(Lib.kind==='all'?S.app:Lib.kind)) Lib.hide(); };
document.getElementById('libImport').onclick=async()=>{ await pickImport(); Lib.refresh(); };
document.getElementById('libExportAll').onclick=()=>{ if(Lib.models.length) exportModels(Lib.models,'replimat-library.json'); else toast('Nothing to export yet'); };
document.getElementById('libStore').addEventListener('click',async e=>{
  const b=e.target.closest('[data-store]'); if(!b) return;
  try{ await Store[b.dataset.store](); }catch(err){ if(err.name!=='AbortError') toast(err.message); }
  Lib.refresh();
});
document.getElementById('libGrid').addEventListener('click',async e=>{
  const card=e.target.closest('.mcard'); if(!card) return;
  const m=Lib.find(card.dataset.id), act=e.target.closest('[data-act]'); if(!m) return;
  if(!act){ if(openModel(m)) Lib.hide(); return; }
  const a=act.dataset.act;
  if(a==='export') exportModels([m], fileSlug(m.name)+MODEL_EXT);
  if(a==='rename'){ const n=prompt('Rename model',m.name); if(n&&n.trim()){ m.name=n.trim(); m.updated=Date.now(); await Store.put(m);
    if(m.id===CUR.id){ CUR.name=CUR.savedName=m.name; syncFileBar(); } Lib.refresh(); } }
  if(a==='dup'){ const c=Object.assign({},m,{id:newId(), name:m.name+' copy', created:Date.now(), updated:Date.now()}); await Store.put(c); Lib.refresh(); }
  if(a==='del' && confirm('Delete “'+m.name+'”?'+(Store.dir?' Its file in '+Store.dir.name+' is removed too.':' This can’t be undone.'))){
    await Store.del(m.id); if(m.id===CUR.id){ CUR.id=null; CUR.created=null; CUR.saved=null; syncFileBar(); } Lib.refresh(); }
});
document.getElementById('libGrid').addEventListener('keydown',e=>{ if(e.key==='Enter' && e.target.classList.contains('mcard')) e.target.click(); });
addEventListener('hashchange',()=>{ if(location.hash==='#library') Lib.open(); else Lib.close(); });
addEventListener('keydown',e=>{
  const mod=e.metaKey||e.ctrlKey;
  if(mod && e.key.toLowerCase()==='s'){ e.preventDefault(); saveModel(); }
  else if(mod && e.key.toLowerCase()==='o'){ e.preventDefault(); Lib.show(); }
  else if(e.key==='Escape' && !document.getElementById('lib').hidden){ Lib.hide(); }
});
/* ---- work in progress: every change is mirrored to localStorage (synchronous, so it survives a crash), and the
   next load reopens it — all four workspaces, which model is open (so the unsaved dot stays honest) and the view.
   If reopening crashes the page twice in a row, the third load starts fresh instead of looping. ---- */
const WIP_KEY='replimat.wip', WIP_BOOTS='replimat.wip.boots', WIP_APPS=['fast','gear','box','plug'];
const ls={ get:k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } },
  set:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} } };
let wipReady=false, wipT=0;                                   // nothing is written until the restore has run
function wipSnapshot(){
  const a0=S.app, m0=S.mode, ws={}, sel={};
  WIP_APPS.forEach(a=>{ if(a!==a0){ S.app=a; S.mode=APPST[a].mode; } ws[a]=workspaceState(); sel[a]=a===a0?S.sel:APPST[a].sel; S.app=a0; S.mode=m0; });
  return {v:1, at:Date.now(), app:a0, ws, sel, cur:Object.assign({},CUR),
    view:{bp:bpVisible, axis:bpAxis, scale:bpScaleMode,
      cam: camera&&controls ? {p:camera.position.toArray(), t:controls.target.toArray()} : null}};
}
function wipSave(){ if(!wipReady) return; clearTimeout(wipT); wipT=0; try{ ls.set(WIP_KEY, JSON.stringify(wipSnapshot())); }catch(e){ console.warn('wip',e); } }
function wipSoon(){ if(!wipReady) return; clearTimeout(wipT); wipT=setTimeout(wipSave,250); }
async function wipRestore(plugReady){
  if(ls.get(WIP_KEY)==null && ls.get('partforge.wip')!=null){ ls.set(WIP_KEY, ls.get('partforge.wip')); try{ localStorage.removeItem('partforge.wip'); localStorage.removeItem('partforge.wip.boots'); }catch(e){} }
  let w=null; try{ w=JSON.parse(ls.get(WIP_KEY)||'null'); }catch(e){}
  const boots=+(ls.get(WIP_BOOTS)||0);
  if(!w || w.v!==1 || !w.ws || !APP_NAME[w.app]){ wipReady=true; return; }
  if(boots>=2){ ls.set(WIP_BOOTS,'0'); wipReady=true;
    toast('Started fresh — reopening your last unsaved work crashed the page twice. Saved models are still in the library.', 8000); return; }
  ls.set(WIP_BOOTS, String(boots+1));                        // cleared once the restored work has rendered and settled
  const pick=(a,id)=>{ if(id!=null && cardIds().includes(id)){ S.sel=id; renderCards(); } };
  try{
    ['fast','gear','box'].forEach(a=>{ if(w.ws[a]){ loadWorkspace(a, w.ws[a]); pick(a, w.sel&&w.sel[a]); } });
    if(w.app!=='plug') setApp(w.app);
    Object.assign(CUR, w.cur||{}); syncFileBar();
    const v=w.view||{};
    if(v.axis && v.axis!==bpAxis){ const b=document.querySelector('#axistab button[data-a="'+v.axis+'"]'); if(b) b.click(); }
    if(v.scale){ bpScaleMode=v.scale; document.getElementById('bpScaleSel').value=v.scale; }
    if(v.bp) document.querySelector('#viewtab button[data-v="bp"]').click();
    const cam=()=>{ if(v.cam && camera && controls){ camera.position.fromArray(v.cam.p); controls.target.fromArray(v.cam.t); controls.update(); render._placed=true; } };
    cam();
    const pw=w.ws.plug;
    if(pw && pw.plugin){                                      // plugins load asynchronously; reopen it once they're in
      await plugReady;
      const back=S.app, keepSel=S.sel;
      loadWorkspace('plug', pw); pick('plug', w.sel&&w.sel.plug);
      if(back!=='plug'){ setApp(back); pick(back, keepSel); }
      Object.assign(CUR, w.cur||{}); syncFileBar(); cam();
    } else if(w.app==='plug') setApp('plug');
  }catch(e){ console.error('restoring work in progress failed', e); }
  wipReady=true;
  setTimeout(()=>ls.set(WIP_BOOTS,'0'), 4000);
}
addEventListener('pagehide', wipSave);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) wipSave(); });
/* drop model files anywhere: import them, and open it if it was just one */
let dragN=0;
const dz=()=>document.getElementById('dropzone')||(()=>{ const d=document.createElement('div'); d.id='dropzone'; d.className='dropzone';
  d.textContent='Drop Replimat models or plugins'; d.hidden=true; document.body.appendChild(d); return d; })();
const hasFiles=e=>e.dataTransfer && [...e.dataTransfer.types].includes('Files');
addEventListener('dragenter',e=>{ if(!hasFiles(e)) return; e.preventDefault(); dragN++; dz().hidden=false; });
addEventListener('dragover',e=>{ if(hasFiles(e)) e.preventDefault(); });
addEventListener('dragleave',e=>{ if(!hasFiles(e)) return; if(--dragN<=0){ dragN=0; dz().hidden=true; } });
addEventListener('drop',async e=>{ if(!hasFiles(e)) return; e.preventDefault(); dragN=0; dz().hidden=true;
  const all=[...e.dataTransfer.files], js=all.filter(f=>/\.m?js$/i.test(f.name)), rest=all.filter(f=>!js.includes(f));
  if(js.length) await installPluginFiles(js);
  if(!rest.length) return;
  const got=await importFiles(rest);
  if(got.length===1 && document.getElementById('lib').hidden) openModel(got[0]);
  if(!document.getElementById('lib').hidden) Lib.refresh(); });

