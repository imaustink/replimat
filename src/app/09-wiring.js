/* theme toggle */
document.getElementById('themeBtn').onclick=()=>{
  const r=document.documentElement;
  const dark=getComputedStyle(r).getPropertyValue('color-scheme').includes('dark');
  r.setAttribute('data-theme', dark?'light':'dark');
  render();
};

/* ===================== wiring ===================== */
function debounced(){ clearTimeout(_deb); _deb=setTimeout(render,120); }
const STATIC_IC={size:'ruler', dia:'tdia', pitch:'pitch', depth:'tdepth', angle:'tangle', clr:'clear', hand:'hand',
  gType:'helix', gMod:'gmod', gPA:'tangle', gHelix:'helix', gBl:'clear'};
function applyFieldIcons(){
  Object.keys(STATIC_IC).forEach(id=>{
    const el=document.getElementById(id), label=el && el.closest('.field') && el.closest('.field').querySelector('label');
    if(label && !label.querySelector('.flabel-ic')) label.insertAdjacentHTML('afterbegin','<span class="flabel-ic">'+miniSvg(STATIC_IC[id])+'</span>');
  });
}
function initStaticPickers(){
  const P=(id,opts,val)=>{ const el=document.getElementById(id); el.options=opts; el.value=val; };
  P('base',[{value:'bolt',label:'Bolt',icon:boltIcon()},{value:'screw',label:'Screw',icon:shcsIcon()},
    {value:'rod',label:'Rod',icon:rodIcon()},{value:'none',label:'Nut',icon:IC.nHex}], S.base);
  P('hand',[{value:'r',label:'Right',icon:IC.rh},{value:'l',label:'Left',icon:IC.lh}], S.t.hand);
  P('pairMode',ARRANGE.fast, S.mode);
  P('app',[{value:'fast',label:'Fasteners',icon:IC.appFast},{value:'gear',label:'Gears',icon:IC.appGear},{value:'box',label:'Boxes',icon:IC.appBox},{value:'plug',label:'Plugins',icon:IC.appPlug}], S.app);
  P('gType',[{value:'spur',label:'Spur',icon:IC.gSpur},{value:'helical',label:'Helical',icon:IC.gHelical},{value:'herring',label:'Herringbone',icon:IC.gHerring}], G.t.type);
}
function buildSizeSelect(){
  const s=document.getElementById('size');
  Object.keys(PRESETS).forEach(k=>{ const o=document.createElement('option'); o.value=k; o.textContent=k; s.appendChild(o); });
}

document.addEventListener('input',e=>{
  const el=e.target, card=el.closest && el.closest('#cards .card');
  if(card){                                                   // a field inside a part card
    const cid=card.dataset.cid, k=el.dataset.k; if(!k) return;
    if(el.tagName==='ICON-PICKER'){ setVal(cid,k,el.value,true); renderCards(); render(); return; }
    if(el.classList.contains('tinp')){ setVal(cid,k,el.value,false); refreshCards(); debounced(); return; }
    const v=parseFloat(el.value); if(!isFinite(v)) return;   // mid-edit (empty / "-") — wait
    setVal(cid,k,v,false); refreshCards(); debounced(); return;
  }
  if(el.dataset && el.dataset.gk){ const v=parseFloat(el.value); if(!isFinite(v)) return;
    G.t[el.dataset.gk]=v; refreshCards(); debounced(); return; }
  switch(el.id){
    case 'size': applyPreset(el.value); renderCards(); render(); return;
    case 'res': setPreviewMode(el.value); return;
    case 'app': if(el.value!==S.app) setApp(el.value); return;
    case 'gType': G.t.type=el.value; syncGearInputs(); refreshCards(); render(); return;
    case 'hand': S.t.hand=el.value; render(); return;
    case 'pairMode': S.mode=el.value; if(S.app!=='plug') render._placed=false; render(); return;
    case 'base':
      S.base=el.value;
      if(S.base==='none' && !S.pieces.some(p=>p.kind==='nut')){   // "Nut" means a lone nut: make sure there is one
        addPiece('nut'); S.pieces.unshift(S.pieces.pop());
      }
      if(S.base==='none' && S.sel==='base') S.sel=S.pieces.length?S.pieces[0].id:null;
      if(S.base!=='none' && S.sel===null) S.sel='base';
      render._placed=false; renderCards(); render(); return;
    case 'dia': case 'pitch': case 'clr': case 'depth': case 'angle': {
      const v=parseFloat(el.value); if(!isFinite(v)) return;
      S.t[el.id]=v; syncDepth(); refreshCards(); debounced(); return; }
  }
});
/* on commit (blur / Enter): store the clamped value, or re-link a field the user emptied */
document.addEventListener('change',e=>{
  const el=e.target, card=el.closest && el.closest('#cards .card');
  if(card && el.classList.contains('tinp')){ refreshCards(); render(); return; }
  if(card && el.classList.contains('inp')){
    const cid=card.dataset.cid, k=el.dataset.k, info=cardInfo(cid);
    const own=!info.p || info.inh(k)===null;
    if(el.value.trim()===''){ if(!own) delete info.p.ov[k]; }
    else if(own) info.store(k,info.r[k]); else info.p.ov[k]=info.r[k];
    el.value=fmt(cardInfo(cid).r[k]); refreshCards(); render(); return;
  }
  if(el.dataset && el.dataset.gk){ Object.assign(G.t, gearT()); syncGearInputs(true); refreshCards(); render(); return; }
  const tk=THREAD_LINKED[el.id] && el.id;
  if(tk && el.value.trim()===''){ S.t[tk]=null; syncDepth(true); render(); return; }   // emptied → re-link
  if(el.id==='dia'||el.id==='pitch'||el.id==='clr'||tk){
    if(tk) S.t[tk]=THREAD_LINKED[tk].get();
    S.t.dia=Math.max(0.5,S.t.dia); S.t.pitch=Math.max(0.1,S.t.pitch); S.t.clr=Math.max(0,S.t.clr);
    syncThreadInputs(); syncDepth(true); refreshCards(); render();
  }
});
document.querySelectorAll('#depthSlot,#angleSlot').forEach(s=>s.addEventListener('click',e=>{
  const b=e.target.closest('.relink'); if(b){ S.t[b.dataset.tk]=null; syncDepth(); render(); }
}));
const cardsEl=document.getElementById('cards');
cardsEl.addEventListener('click',e=>{
  const card=e.target.closest('.card'); if(!card) return;
  const cid=card.dataset.cid, info=cardInfo(cid), arr=pieceArr(), i=arr.indexOf(info.p);
  const rl=e.target.closest('.relink');
  if(rl){ delete info.p.ov[rl.dataset.k]; renderCards(); render(); return; }
  const act=e.target.closest('[data-act]');
  if(act){
    const a=act.dataset.act;
    if(a==='dl'){ downloadPart(cid); return; }
    if(a==='del'){ const ids=cardIds(), at=ids.indexOf(cid); arr.splice(i,1);
      if(S.sel===cid){ const left=cardIds(); S.sel=left[Math.min(at,left.length-1)]||null; }
      render._placed=false; renderCards(); render(); return; }
    if(a==='reset'){ arr[i].ov={}; renderCards(); render(); return; }
    if(a==='up'||a==='down'){ const j=a==='up'?i-1:i+1; if(j<0||j>=arr.length) return;
      [arr[i],arr[j]]=[arr[j],arr[i]]; renderCards(); render(); return; }
    return;
  }
  if(e.target.closest('.card-h')){ S.sel = S.sel===cid ? null : cid; bpFocus=null; renderCards(); if(bpVisible) renderBlueprint(); }
});
cardsEl.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ') && e.target.classList.contains('card-h')){ e.preventDefault(); e.target.click(); }
});
document.querySelectorAll('[data-add]').forEach(b=>b.addEventListener('click',()=>{
  const p=ADDERS[b.dataset.add](); S.sel=p.id; render._placed=false; renderCards(); render();
}));

