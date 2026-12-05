/* ===================== export ===================== */
const exportCache=new Map();                                   // param signature → max-res triangles
function pruneExportCache(){ const live=new Set(exportGroups.map(g=>g.sig)); [...exportCache.keys()].forEach(k=>{ if(!live.has(k)) exportCache.delete(k); }); }
const tick=()=>new Promise(r=>setTimeout(r,16));               // let the progress bar paint
let exporting=false;
async function exportPositions(groups, onStep){
  const out=[];
  for(let i=0;i<groups.length;i++){
    const g=groups[i];
    if(Q.tier==='max') out.push(g.pos);
    else if(exportCache.has(g.sig)) out.push(exportCache.get(g.sig));
    else {
      onStep(i, groups.length); await tick();
      let pos;
      if(g.part.buildAsync) pos=await g.part.buildAsync('max');   // plugin parts build in their worker
      else { applyRes('max');                                   // re-derive the part at max too: box params bake in the resolution
        try{ const p=buildPartsList().find(x=>x.id===g.part.id)||g.part; pos=p.build(p.o).p; } finally{ applyRes(Q.tier); } }
      exportCache.set(g.sig, pos); out.push(pos);
    }
  }
  onStep(groups.length, groups.length);
  return out;
}
async function runExport(groups, save){
  if(exporting) return; exporting=true;
  const b=document.querySelector('#dock .dl'), label=b?b.innerHTML:'';
  const needs=groups.some(g=>Q.tier!=='max' && !exportCache.has(g.sig));
  if(b && needs){ b.classList.add('busy'); b.disabled=true; }
  try{
    const pos=await exportPositions(groups,(i,n)=>{
      if(!b || !needs) return;
      b.innerHTML='<span class="prog" style="width:'+Math.round(100*i/n)+'%"></span>'+dlSvg()
        +' Preparing full-resolution STL'+(n>1?' · '+Math.min(i+1,n)+'/'+n:'')+'…';
    });
    save(pos);
  } finally {
    exporting=false;
    if(b){ b.classList.remove('busy'); b.disabled=false; b.innerHTML=label; }
  }
}
function dlSvg(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14"/></svg>';}
function zipName(){ if(S.app==='plug') return fileSlug(hudLabel()).toLowerCase()+'.zip'; return S.app==='gear' ? 'gears_m'+fmt(gearT().mod)+'.zip' : S.app==='box' ? 'box_'+fmt(X.b.w)+'x'+fmt(X.b.d)+'x'+fmt(X.b.h)+'.zip' : 'fasteners_'+sizeLabel()+'.zip'; }
function updateDock(){
  const dock=document.getElementById('dock'); dock.innerHTML='';
  const b=document.createElement('button'); b.className='dl'; dock.appendChild(b);
  if(!exportGroups.length){ b.disabled=true; b.innerHTML=dlSvg()+' Nothing to export'; return; }
  const many=exportGroups.length>1;
  b.innerHTML=dlSvg()+(many?' Download all · '+exportGroups.length+' files':' Download STL');
  b.onclick=downloadAll;
  const f=document.createElement('div'); f.className='fname';
  f.textContent = many ? zipName()+' — '+exportGroups.map(g=>g.name).join(', ') : exportGroups[0].name;
  dock.appendChild(f);
}
function saveBlob(blob,name){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download=name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function downloadPart(cid){
  const p=lastParts.find(x=>x.id===cid); if(!p) return;
  runExport([p.group], ([pos])=>saveBlob(new Blob([stlBuffer(pos)],{type:'model/stl'}), p.group.single));
}
function downloadAll(){
  const gs=exportGroups.slice(); if(!gs.length) return;
  runExport(gs, pos=>{
    if(gs.length===1){ saveBlob(new Blob([stlBuffer(pos[0])],{type:'model/stl'}), gs[0].name); return; }
    saveBlob(zipBlob(gs.map((g,i)=>({name:g.name, data:new Uint8Array(stlBuffer(pos[i]))}))), zipName());
  });
}
/* minimal store-only ZIP writer (no compression — STL is what it is) */
const CRC_T=(()=>{ const t=new Uint32Array(256); for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; t[n]=c>>>0; } return t; })();
function crc32(u8){ let c=0xFFFFFFFF; for(let i=0;i<u8.length;i++) c=CRC_T[(c^u8[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; }
function zipBlob(files){
  const enc=new TextEncoder(), out=[], central=[]; let off=0;
  files.forEach(f=>{
    const nm=enc.encode(f.name), crc=crc32(f.data), sz=f.data.length;
    const lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true); lh.setUint16(4,20,true); lh.setUint16(12,0x21,true);
    lh.setUint32(14,crc,true); lh.setUint32(18,sz,true); lh.setUint32(22,sz,true); lh.setUint16(26,nm.length,true);
    out.push(lh.buffer,nm,f.data);
    const ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true); ch.setUint16(4,20,true); ch.setUint16(6,20,true); ch.setUint16(14,0x21,true);
    ch.setUint32(16,crc,true); ch.setUint32(20,sz,true); ch.setUint32(24,sz,true); ch.setUint16(28,nm.length,true);
    ch.setUint32(42,off,true);
    central.push(ch.buffer,nm);
    off+=30+nm.length+sz;
  });
  const csz=central.reduce((s,b)=>s+b.byteLength,0);
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true); end.setUint16(8,files.length,true); end.setUint16(10,files.length,true);
  end.setUint32(12,csz,true); end.setUint32(16,off,true);
  return new Blob(out.concat(central,[end.buffer]),{type:'application/zip'});
}

