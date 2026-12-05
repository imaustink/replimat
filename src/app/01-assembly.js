/* ============================================================
   Assembly model
   A base part (bolt / screw / rod / none) plus an ordered stack of
   nuts and washers. Pieces store only the fields the user changed
   (`ov`); everything else is inherited along a chain:
     Nut 1 → bolt head (or ISO standard)   Nut N → previous nut
     Washer 1 → ISO standard               Washer N → previous washer
   ============================================================ */
const S={
  base:'bolt', size:'M6', mode:'apart', sel:'base',
  t:{dia:6, pitch:1, hand:'r', clr:0.2, depth:null, angle:null}, // thread — shared by every part (null = ISO)
  b:{headStyle:'hex', headAF:10, headDia:10.8, headH:4, len:24,  // base-part parameters
     knurl:'none', knurlDepth:0.3, knurlLines:24, knurlAngle:45, tipCh:'both', tipChSize:0.5,   // 'both' reads as Tip on a bolt/screw
     headCh:'both', headChSize:0.5,
     shd:10, shh:6, saf:5, sd:3.6},
  std:{af:10, th:5.2, wo:12, wi:6.4, wt:1.6, ch:0.5},                   // ISO defaults for the current size
  pieces:[]                                                     // {id, kind:'nut'|'washer', ov:{}}
};
let pieceSeq=0;
function addPiece(kind){ const p={id:(kind==='nut'?'n':'w')+(++pieceSeq), kind, ov:{}}; S.pieces.push(p); return p; }
function pieceIndex(id){ return S.pieces.findIndex(p=>p.id===id); }
function fmt(v){ return String(+(+v).toFixed(3)); }
function fid(cid,k){ return 'f-'+cid+'-'+k; }
function minWall(d){ return Math.max(0.6, d*0.08); }
function prevIndex(i,kind){ for(let j=i-1;j>=0;j--) if(S.pieces[j].kind===kind) return j; return -1; }
function kindNo(i){ let n=0; for(let j=0;j<=i;j++) if(S.pieces[j].kind===S.pieces[i].kind) n++; return n; }
function pieceTitle(i){ return (S.pieces[i].kind==='nut'?'Nut ':'Washer ')+kindNo(i); }
function sizeLabel(){ const P=PRESETS[S.size]; return (P && Math.abs(P.d-S.t.dia)<1e-9) ? S.size : 'M'+fmt(S.t.dia); }

/* thread depth / flank angle: ISO unless overridden. Depth is capped so both flanks
   still fit in one pitch at this angle, and so the core keeps some material. */
function threadAngle(){ return S.t.angle==null ? 30 : Math.min(60, Math.max(10, S.t.angle)); }   // flank angle
function threadDepth(){
  const P=Math.max(S.t.pitch,0.01), d=S.t.depth==null ? isoDepth(P) : S.t.depth;
  const fit=0.475*P/Math.tan(threadAngle()*Math.PI/180);
  return Math.max(0.05, Math.min(d, fit, S.t.dia/2-0.25));
}
/* base part with the outside-bigger-than-inside guards applied */
function resolveBase(){
  const b=Object.assign({}, S.b), D=S.t.dia, w=minWall(D);
  b.len=Math.max(1,b.len); b.headH=Math.max(0.4,b.headH); b.shh=Math.max(0.4,b.shh);
  b.headAF=Math.max(b.headAF, D+2*w); b.headDia=Math.max(b.headDia, D+2*w); b.shd=Math.max(b.shd, D+2*w);
  b.knurlDepth=Math.max(0.05,b.knurlDepth); b.knurlLines=Math.max(4,b.knurlLines);
  b.knurlAngle=Math.min(80,Math.max(10,b.knurlAngle));
  if(S.base!=='rod' && b.tipCh==='both') b.tipCh='tip';             // only a rod has two ends
  b.tipChSize=Math.max(0.05, Math.min(b.tipChSize, D*0.3, b.len/2));
  // head chamfer: a dome can only chamfer its collar (top); a flat (countersunk) head has none
  const R=b.headDia/2, collar=b.headH-Math.min(R, b.headH*0.6);
  if(b.headStyle==='csk' || (b.headStyle==='dome' && collar<0.2)) b.headCh='none';
  else if(b.headStyle==='dome') b.headCh = (b.headCh==='both'||b.headCh==='top') ? 'top' : 'none';
  const canK=b.headStyle==='dome'||b.headStyle==='cyl';
  const faceR=(b.headStyle==='hex' ? b.headAF/2 : R-(canK&&b.knurl!=='none'?b.knurlDepth:0))-D/2;
  b.headChSize=Math.max(0.05, Math.min(b.headChSize, b.headH*(b.headCh==='both'?0.45:0.9), faceR*0.6,
                                        b.headStyle==='dome'?collar*0.9:Infinity));
  return b;
}
/* what Nut 1 inherits: the bolt head when there is one, otherwise the ISO nut.
   Size travels as a true outer diameter so a hex↔round change keeps the same footprint. */
/* Nut 1 follows the bolt head; its chamfered faces match the head's, on both edges */
function nutRoot(){
  if(S.base==='bolt'){
    const b=resolveBase(), hex=b.headStyle==='hex', canK=b.headStyle==='dome'||b.headStyle==='cyl';
    const hc=b.headCh, faces=hc==='both'?'top,bottom':hc==='none'?'':hc;
    return {body:hex?'hex':'round', od:hex?b.headAF/C30:b.headDia, th:b.headH,
            knurl:canK?b.knurl:'none', kDepth:b.knurlDepth, kLines:b.knurlLines, kAngle:b.knurlAngle,
            chamfer:faces?faces+',outer,inner':'', chSize:b.headChSize};
  }
  return {body:'hex', od:S.std.af/C30, th:S.std.th, knurl:'none', kDepth:0.3, kLines:24, kAngle:45,
          chamfer:NUT_CH_KEYS.join(','), chSize:S.std.ch};
}
function resolveNut(i){
  const p=S.pieces[i], j=prevIndex(i,'nut'), par=j>=0?resolveNut(j):nutRoot(), ov=p.ov, r={};
  r.body = 'body' in ov ? ov.body : par.body;
  r.af = 'af' in ov ? ov.af : (r.body==='round' ? par.od : par.od*C30);
  const D=S.t.dia; r.af=Math.max(r.af, D+2*S.t.clr+2*minWall(D));       // body must clear the bore
  r.od = r.body==='round' ? r.af : r.af/C30;
  ['th','knurl','kDepth','kLines','kAngle','chamfer','chSize'].forEach(k=>{ r[k] = k in ov ? ov[k] : par[k]; });
  r.th=Math.max(0.4,r.th); r.kDepth=Math.max(0.05,r.kDepth); r.kLines=Math.max(4,r.kLines);
  r.kAngle=Math.min(80,Math.max(10,r.kAngle));
  const cs=chSet(r.chamfer); r.chamfer=NUT_CH_KEYS.filter(k=>cs[k]).join(',');
  const both=cs.top&&cs.bottom;
  // chamfer must leave a flat face ring between the trimmed edge and the countersunk bore
  const wallR=(r.body==='round' ? r.af/2-(r.knurl!=='none'?r.kDepth:0) : r.af/2)-(D/2+S.t.clr);
  r.chSize=Math.max(0.05, Math.min(r.chSize, r.th*(both?0.45:0.9), wallR*0.45));
  return r;
}
function resolveWasher(i){
  const p=S.pieces[i], j=prevIndex(i,'washer'), ov=p.ov;
  const par = j>=0 ? resolveWasher(j) : {od:S.std.wo, id:S.std.wi, t:S.std.wt}, r={};
  ['od','id','t'].forEach(k=>{ r[k] = k in ov ? ov[k] : par[k]; });
  const D=S.t.dia; r.id=Math.max(r.id, D); r.od=Math.max(r.od, r.id+2*minWall(D)); r.t=Math.max(0.3,r.t);
  return r;
}
function resolvePiece(i){ return S.pieces[i].kind==='nut' ? resolveNut(i) : resolveWasher(i); }
function sourceLabel(i){
  const p=S.pieces[i], j=prevIndex(i,p.kind);
  if(j>=0) return pieceTitle(j);
  return (p.kind==='nut' && S.base==='bolt') ? 'bolt head' : 'ISO '+sizeLabel();
}


function applyPreset(key){
  const P=PRESETS[key]; if(!P) return;
  S.size=key; S.t.dia=P.d; S.t.pitch=P.p; S.t.depth=null; S.t.angle=null;
  Object.assign(S.b,{headAF:P.af, headH:P.hb, headDia:+(P.d*1.8).toFixed(1), len:Math.max(8,Math.round(P.d*4)),
    shd:P.shd, shh:P.shh, saf:P.saf, sd:+(P.shh*0.6).toFixed(1)});
  S.std={af:P.af, th:P.nt, wo:P.wo, wi:P.wi, wt:P.wt, ch:+Math.max(0.3, isoDepth(P.p)).toFixed(1)};
  S.b.tipChSize=S.std.ch; S.b.headChSize=S.std.ch;
  // a new standard size resets custom dimensions (shape/knurl choices are kept)
  S.pieces.forEach(p=>['af','th','od','id','t','chSize'].forEach(k=>{ delete p.ov[k]; }));
  syncThreadInputs();
}
function syncThreadInputs(){
  const g=id=>document.getElementById(id);
  g('size').value=S.size; g('dia').value=fmt(S.t.dia); g('pitch').value=fmt(S.t.pitch);
  g('clr').value=fmt(S.t.clr); g('hand').value=S.t.hand; syncDepth();
}
/* depth and angle stay ISO (linked) until typed; same 🔗 / ↺ cues as the part cards */
const THREAD_LINKED={depth:{get:threadDepth, src:'ISO depth from pitch'}, angle:{get:threadAngle, src:'ISO 30° flank (60° included)'}};
function syncDepth(force){
  Object.keys(THREAD_LINKED).forEach(k=>{
    const el=document.getElementById(k), auto=S.t[k]==null, L=THREAD_LINKED[k];
    if(force||document.activeElement!==el) el.value=fmt(L.get());
    el.classList.toggle('inh',auto);
    document.getElementById(k+'Slot').innerHTML = auto
      ? '<span class="lnk" title="'+L.src+'">'+LINK_SVG+'</span>'
      : '<button type="button" class="relink" data-tk="'+k+'" title="Re-link to '+L.src+'">'+RELINK_SVG+'</button>';
  });
}

/* ---------- parts → builder params, extents and layout ---------- */
function buildPartsList(){
  if(S.app==='gear') return gearList();
  if(S.app==='box') return boxList();
  if(S.app==='plug') return plugList();
  const t=S.t, list=[];
  if(S.base!=='none'){
    const b=resolveBase(), o=Object.assign({dia:t.dia, pitch:t.pitch, hand:t.hand, depth:threadDepth(), angle:threadAngle()}, b);
    let h, maxR, shank, build;
    if(S.base==='bolt'){ h=b.headH+b.len; maxR=boltMaxR(o); shank={head:b.headH, dir:1, L:b.len}; build=buildBolt; }
    else if(S.base==='screw'){ h=b.len+b.shh; maxR=Math.max(t.dia/2,b.shd/2); shank={head:b.len, dir:-1, L:b.len}; build=buildShcs; }
    else { h=b.len; maxR=t.dia/2; shank={head:0, dir:1, L:b.len}; build=buildRod; }
    list.push({id:'base', kind:S.base, o, h, maxR, shank, build});
  }
  S.pieces.forEach((p,i)=>{
    if(p.kind==='nut'){
      const r=resolveNut(i);
      const o={dia:t.dia, pitch:t.pitch, hand:t.hand, depth:threadDepth(), angle:threadAngle(), clr:t.clr, nutAF:r.af, nutTh:r.th, nutBody:r.body,
               nutKnurl:r.knurl, nutKnurlDepth:r.kDepth, nutKnurlLines:r.kLines, nutKnurlAngle:r.kAngle,
               nutCh:r.chamfer, nutChSize:r.chSize};
      list.push({id:p.id, kind:'nut', o, h:r.th, maxR:nutMaxR(o), build:buildNut});
    } else {
      const r=resolveWasher(i), o={wo:r.od, wi:r.id, wt:r.t};
      list.push({id:p.id, kind:'washer', o, h:r.t, maxR:r.od/2, build:buildWasher});
    }
  });
  return list;
}
/* sets p.off=[x,y,z]. apart → a row along X; exploded/assembled → stacked on the
   shank's axis in list order (first piece nearest the head). */
function placeParts(list){
  if(S.app==='gear') return placeGears(list);
  if(S.app==='box') return placeBox(list);
  if(S.app==='plug') return;                                   // plugList() already placed them
  const mode = list.length>1 ? S.mode : 'apart';
  if(mode==='apart'){ let x=0; list.forEach((p,i)=>{ if(i) x+=list[i-1].maxR+4+p.maxR; p.off=[x,0,0]; }); return; }
  const base=list[0] && list[0].id==='base' ? list[0] : null, pcs=base?list.slice(1):list;
  if(base) base.off=[0,0,0];
  const sh = base ? base.shank : {head:0, dir:1, L:0};
  const gap=Math.max(4, Math.max(...list.map(p=>p.maxR))*0.35);
  const Hs=pcs.reduce((s,p)=>s+p.h,0);
  let a = mode==='assembled' ? (base ? Math.max(0, sh.L-Math.min(3,sh.L*0.2)-Hs) : 0)
                             : (base ? sh.L+gap : 0);
  pcs.forEach(p=>{
    p.off=[0,0, sh.dir>0 ? sh.head+a : sh.head-(a+p.h)];
    a += p.h + (mode==='exploded' ? gap : 0);
  });
}
/* identical parts export once with a quantity suffix (nut_M6_x2.stl) */
function groupParts(list){
  const sig=p=>p.kind+JSON.stringify(p.o,(k,v)=>typeof v==='number'?+v.toFixed(4):v);
  const groups=[];
  list.forEach(p=>{ const s=sig(p); let g=groups.find(x=>x.sig===s);
    if(g) g.n++; else { g={sig:s, part:p, n:1}; groups.push(g); } p.group=g; });
  const distinct={}, idx={};
  groups.forEach(g=>{ distinct[g.part.kind]=(distinct[g.part.kind]||0)+1; });
  const sz=sizeLabel(), FILE={bolt:'bolt', screw:'capscrew', rod:'rod'};
  groups.forEach(g=>{
    const p=g.part, k=p.kind; idx[k]=(idx[k]||0)+1;
    let nm;
    if(p.name) nm=p.name;
    else if(k==='washer') nm=`washer_${fmt(p.o.wo)}x${fmt(p.o.wi)}x${fmt(p.o.wt)}`;
    else if(k==='nut') nm=`nut${distinct.nut>1?idx.nut:''}_${sz}`;
    else nm=`${FILE[k]}_${sz}x${fmt(p.o.len)}`;
    for(let n=2; groups.some(o=>o!==g && o.base===nm); n++) nm=(g.part.name||nm).replace(/_\d+$/,'')+'_'+n;   // keep names unique
    g.base=nm; g.single=nm+'.stl'; g.name=nm+(g.n>1?`_x${g.n}`:'')+'.stl';
  });
  return groups;
}

/* <icon-picker> — a segmented row of silhouette buttons that behaves like a form
   control: has .value, fires `input`, and honours .disabled (greyed + inert).
   Setting .value programmatically re-highlights, so locks always show the truth. */
class IconPicker extends HTMLElement{
  connectedCallback(){ if(!this._wired){ this._wired=true; this._render(); } }
  set options(v){ this._opts=v; if(this._value==null && v && v.length) this._value=this.multiple?'':v[0].value; this._render(); }
  get multiple(){ return this.hasAttribute('multiple'); }     // multiple → value is a comma list in option order
  get options(){ return this._opts||[]; }
  set value(v){ this._value=v; this._sync(); }
  get value(){ return this._value; }
  set disabled(v){ this.toggleAttribute('disabled', !!v); }
  get disabled(){ return this.hasAttribute('disabled'); }
  _render(){
    if(!this._opts) return;
    this.innerHTML='';
    this._opts.forEach(o=>{
      const b=document.createElement('button'); b.type='button'; b.className='segbtn'; b.dataset.v=o.value;
      b.innerHTML=o.icon+'<span>'+o.label+'</span>';
      b.addEventListener('click',()=>{ if(this.disabled) return;
        if(this.multiple){ const s=new Set(String(this._value||'').split(',').filter(Boolean));
          s.has(o.value) ? s.delete(o.value) : s.add(o.value);
          this.value=this._opts.map(x=>x.value).filter(x=>s.has(x)).join(','); }
        else this.value=o.value;
        this.dispatchEvent(new Event('input',{bubbles:true})); });
      this.appendChild(b);
    });
    this._sync();
  }
  _sync(){ const on=this.multiple ? new Set(String(this._value||'').split(',')) : null;
    this.querySelectorAll('.segbtn').forEach(x=>x.classList.toggle('on', on ? on.has(x.dataset.v) : x.dataset.v===this._value)); }
}
customElements.define('icon-picker', IconPicker);

/* small dimension glyphs shown next to each field label */
const MINI={
  dia:   '<circle cx="12" cy="12" r="8"/><path d="M6 12h12M8 10l-2 2 2 2M16 10l2 2-2 2"/>',
  circ:  '<circle cx="12" cy="12" r="8"/><path d="M6 12h12M8 10l-2 2 2 2M16 10l2 2-2 2"/>',
  circ2: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.3"/>',
  pitch: '<path d="M3 16l3.5-5 3.5 5 3.5-5 3.5 5"/><path d="M6.5 7h7M8 5.3L6.4 7l1.6 1.7M12 5.3L13.6 7l-1.6 1.7"/>',
  len:   '<path d="M12 4v16M10 6l2-2 2 2M10 18l2 2 2-2"/>',
  vh:    '<path d="M12 4v16M10 6l2-2 2 2M10 18l2 2 2-2"/>',
  hexw:  '<path d="M8 5h8l3.5 7-3.5 7H8l-3.5-7z"/><path d="M9.5 12h5M11 10.3L9.5 12l1.5 1.7M13 10.3L14.5 12l-1.5 1.7"/>',
  thick: '<rect x="4" y="10.5" width="16" height="3" rx=".5"/><path d="M12 3.5v4.5M10 6l2-2 2 2M12 20.5v-4.5M10 18l2 2 2-2"/>',
  depth: '<path d="M6 4v13M18 4v13M6 17h12"/><path d="M12 6v8M10 12l2 2 2-2"/>',
  tangle:'<path d="M4 18h16"/><path d="M7 18l8-11"/><path d="M13 18a6 6 0 0 0-2.3-4.7"/>',
  cham:  '<path d="M5 19V10l5-5h9"/><path d="M5 5h3M5 5v3" stroke-dasharray="1.5 1.5"/>',
  tdepth:'<path d="M3 17l3-7 3 7 3-7 3 7"/><path d="M19.5 10v7M18 11.5l1.5-1.5 1.5 1.5M18 15.5l1.5 1.5 1.5-1.5"/>',
  clear: '<path d="M7 4v16M17 4v16"/><path d="M10 12h4M11 10.5L9.6 12l1.4 1.5M13 10.5L14.4 12l-1.4 1.5"/>',
  angle: '<path d="M5 19h14M5 19V7"/><path d="M5 19 18 8"/><path d="M11 19a6 6 0 0 0-1.6-4"/>',
  head:  '<path d="M12 3l6 3.3v4L12 13.6 6 10.3v-4z"/><rect x="10.4" y="13" width="3.2" height="7" rx=".4"/>',
  knurl: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M5 11l6 6M5 16l3 3M11 5l8 8M16 5l3 3M19 11l-8 8M19 16l-3 3"/>',
  lines: '<path d="M6 5v14M10 5v14M14 5v14M18 5v14"/>',
  hand:  '<rect x="7" y="4" width="10" height="16" rx="2"/><path d="M8.5 15l7-3.5M8.5 11l7-3.5M8.5 18.5l7-3.5"/>',
  ruler: '<rect x="3" y="8" width="18" height="8" rx="1"/><path d="M7 8v3.5M11 8v4.5M15 8v3.5M19 8v3.5"/>',
  grid:  '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/>'
};
/* dimension glyphs: the part is drawn faint, the dimension line (with arrowheads) is solid,
   so each icon shows exactly which measurement its field controls */
(()=>{
  // arrowheads shrink on short spans so the two heads never merge
  const dH=(x1,x2,y)=>{ const a=Math.min(2.6,(x2-x1)/3.2), b=a*0.85;
    return '<path d="M'+x1+' '+y+'H'+x2+'M'+(x1+a)+' '+(y-b)+'L'+x1+' '+y+'l'+a+' '+b+'M'+(x2-a)+' '+(y-b)+'L'+x2+' '+y+'l'+(-a)+' '+b+'"/>'; };
  const dV=(y1,y2,x)=>{ const a=Math.min(2.6,(y2-y1)/3.2), b=a*0.85;
    return '<path d="M'+x+' '+y1+'V'+y2+'M'+(x-b)+' '+(y1+a)+'L'+x+' '+y1+'l'+b+' '+a+'M'+(x-b)+' '+(y2-a)+'L'+x+' '+y2+'l'+b+' '+(-a)+'"/>'; };
  const O=s=>'<g opacity=".55">'+s+'</g>';
  const hex='<path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4z"/>';
  const ring=(r1,r2)=>'<circle cx="12" cy="12" r="'+r1+'"/>'+(r2?'<circle cx="12" cy="12" r="'+r2+'"/>':'');
  const zig='M7 3 5.6 5 7 7 5.6 9 7 11 5.6 13 7 15 5.6 17 7 19 5.6 21M17 3l1.4 2-1.4 2 1.4 2-1.4 2 1.4 2-1.4 2 1.4 2-1.4 2 1.4 2';
  Object.assign(MINI,{
    hexAF:  O(hex)+dH(4,20,12),
    nutAF:  O(hex+'<circle cx="12" cy="12" r="3"/>')+dH(4,20,12),
    odia:   O(ring(8.5))+dH(3.5,20.5,12),
    nutOD:  O(ring(8.5,3))+dH(3.5,20.5,12),
    wod:    O(ring(8.5,4.5))+dH(3.5,20.5,12),
    wid:    O(ring(8.5,4.5))+dH(7.5,16.5,12),
    headH:  O('<path d="M8 2.5h13v9H8zM12 11.5h5v10h-5zM3 2.5h5M3 11.5h5"/>')+dV(2.5,11.5,4),
    blen:   O('<path d="M3 2h12v5H3zM6.5 7h5v15h-5z"/>')+dV(7,22,18.5),
    shd:    O('<rect x="4" y="3" width="16" height="8" rx="1.5"/><path d="M9.5 11h5v10h-5z"/>')+dH(4,20,7),
    shh:    O('<rect x="8" y="2.5" width="13" height="9" rx="1.5"/><path d="M12 11.5h5v10h-5zM3 2.5h5M3 11.5h5"/>')+dV(2.5,11.5,4),
    saf:    O(ring(9)+'<path d="M12 6.5l4.8 2.75v5.5L12 17.5l-4.8-2.75v-5.5z"/>')+dH(7.2,16.8,12),
    sd:     O('<path d="M3 4h18v16H3z"/><path d="M7 4v10h10V4" stroke-dasharray="1.6 1.4"/>')+dV(4,14,12),
    nutTh:  O('<path d="M3 6h13v12H3z"/><path d="M7.5 6v12M11.5 6v12" stroke-dasharray="1.6 1.4"/>')+dV(6,18,20),
    wt:     O('<path d="M3 10h14v4H3z"/>')+'<path d="M20 3v7M17.8 7.4 20 10l2.2-2.6M20 21v-7M17.8 16.6 20 14l2.2 2.6"/>',
    tdia:   O('<path d="'+zig+'"/>')+dH(5.6,18.4,12),
    pitch:  O('<path d="M1 21l4-8 4 8 4-8 4 8 4-8M5 13V4M13 13V4"/>')+dH(5,13,6),
    tdepth: O('<path d="M2 18l3-7 3 7 3-7 3 7M5 11h16M14 18h7"/>')+dV(11,18,19.5),
    kdepth: O('<path d="M2 10l3 7 3-7 3 7 3-7M14 10h7M11 17h10"/>')+dV(10,17,19.5),
    clear:  O('<path d="M3 3h5v18H3zM12 3h9v18h-9z"/>')+'<path d="M8 12H3.5M5.6 9.8 8 12l-2.4 2.2M12 12h4.5M14.4 9.8 12 12l2.4 2.2"/>',
    chs:    O('<path d="M5 22V14l8-8h9M5 14V2.5M13 6V2.5"/>')+dH(5,13,4)
  });
})();
function miniSvg(k){
  const p=MINI[k]||'';
  const a=(k==='head') ? 'fill="currentColor" stroke="none"'
    : 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  return '<svg viewBox="0 0 24 24" '+a+'>'+p+'</svg>';
}

/* ---- option silhouettes ---- */
const IC={};
// head styles (head shape + stub shaft)
IC.hex='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l6.1 3.5v4L12 13.5 5.9 10V6z"/><rect x="10.3" y="12.5" width="3.4" height="9" rx=".5"/></svg>';
IC.dome='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.5 12a7.5 7.5 0 0 1 15 0z"/><rect x="10.3" y="12" width="3.4" height="9.5" rx=".5"/></svg>';
IC.cyl='<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4.5" width="14" height="8" rx="1.4"/><rect x="10.3" y="12" width="3.4" height="9.5" rx=".5"/></svg>';
IC.csk='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h16l-4.6 7.5H8.6z"/><rect x="10.3" y="12" width="3.4" height="9.5" rx=".5"/></svg>';
// knurl patterns (textured block)
IC.kNone='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5.5" y="5.5" width="13" height="13" rx="2.5"/></svg>';
IC.kStraight='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="5.5" y="5.5" width="13" height="13" rx="2.5"/><path d="M9 6.5v11M12 6.5v11M15 6.5v11"/></svg>';
IC.kDiamond='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="5.5" y="5.5" width="13" height="13" rx="2.5"/><path d="M6 10l5 5M6 15l4 4M11 6l7 7M15 6l3 3M18 11l-7 7M18 15l-3 3M13 6L6 13"/></svg>';
// nut bodies
IC.nHex='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 4.5h10l5 7.5-5 7.5H7l-5-7.5z"/><circle cx="12" cy="12" r="3.3"/></svg>';
IC.nRound='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.3"/></svg>';
IC.nStraight='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2 2M18 6l-2 2M6 18l2-2M18 18l-2-2"/><circle cx="12" cy="12" r="3.1"/></svg>';
IC.nDiamond='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5 7 8M12 3.5 17 8M3.5 12 8 7M3.5 12 8 17M20.5 12 16 7M20.5 12 16 17M12 20.5 7 16M12 20.5 17 16"/><circle cx="12" cy="12" r="3"/></svg>';
// thread direction
IC.rh='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="6.5" y="3.5" width="11" height="17" rx="2.2"/><path d="M7 16l10-5M7 12l10-5M7 20l10-5"/></svg>';
IC.lh='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="6.5" y="3.5" width="11" height="17" rx="2.2"/><path d="M7 11l10 5M7 7l10 5M7 15l10 5"/></svg>';

// pair arrangement
IC.aApart='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="5" y="5" width="5.5" height="14" rx="1"/><rect x="13.5" y="5" width="5.5" height="14" rx="1"/></svg>';
IC.aExploded='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="10" y="2.5" width="4" height="8" rx="1"/><rect x="6.5" y="14" width="11" height="6" rx="1"/><circle cx="12" cy="17" r="1.6"/></svg>';
IC.aAssembled='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="10" y="2.5" width="4" height="18" rx="1"/><rect x="6" y="10.5" width="12" height="6" rx="1"/></svg>';
// chamfers (side profiles)
const chIc=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="'+d+'"/></svg>';
IC.cNone=chIc('M4 7h16v10H4z');
IC.cTop=chIc('M7 7h10l3 3v7H4v-7z');
IC.cBottom=chIc('M4 7h16v7l-3 3H7l-3-3z');
IC.cBoth=chIc('M7 7h10l3 3v4l-3 3H7l-3-3v-4z');
IC.tNone=chIc('M9 21V3h6v18M9 8h6M9 12h6M9 16h6');
IC.tTip=chIc('M9 21V6l2.5-3h1L15 6v15M9 8h6M9 12h6M9 16h6');
IC.tBoth=chIc('M9 18V6l2.5-3h1L15 6v12l-2.5 3h-1zM9 9h6M9 12h6M9 15h6');
IC.cOuter=chIc('M7 7h10l3 3v4l-3 3H7l-3-3v-4zM11 7v10M13 7v10');
IC.cInner=chIc('M4 7h16v10H4zM9.5 7l1.5 2v6l-1.5 2M14.5 7L13 9v6l1.5 2');
const hIc=d=>chIc('M10 3v6h4V3M'+d);                       // head side view with the shank stub on top
IC.hNone=hIc('4 9h16v10H4z'); IC.hTop=hIc('7 9h10l3 3v7H4v-7z');
IC.hBottom=hIc('4 9h16v7l-3 3H7l-3-3z'); IC.hBoth=hIc('7 9h10l3 3v4l-3 3H7l-3-3v-4z');
const NUT_CH_OPTS=[{value:'top',label:'Top',icon:IC.cTop},{value:'bottom',label:'Bottom',icon:IC.cBottom},
  {value:'outer',label:'Outer',icon:IC.cOuter},{value:'inner',label:'Inner',icon:IC.cInner}];
const headChOpts=()=>resolveBase().headStyle==='dome'
  ? [{value:'none',label:'None',icon:IC.hNone},{value:'top',label:'Top',icon:IC.hTop}]
  : [{value:'none',label:'None',icon:IC.hNone},{value:'top',label:'Top',icon:IC.hTop},
     {value:'bottom',label:'Bottom',icon:IC.hBottom},{value:'both',label:'Both',icon:IC.hBoth}];
const tipChOpts=()=>S.base==='rod'
  ? [{value:'none',label:'None',icon:IC.tNone},{value:'tip',label:'One end',icon:IC.tTip},{value:'both',label:'Both',icon:IC.tBoth}]
  : [{value:'none',label:'None',icon:IC.tNone},{value:'tip',label:'Tip',icon:IC.tTip}];
const KNURL_OPTS=[{value:'none',label:'None',icon:IC.kNone},
  {value:'straight',label:'Straight',icon:IC.kStraight},{value:'diamond',label:'Diamond',icon:IC.kDiamond}];

/* icons */
function boltIcon(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 3h8l-1 4H9L8 3Z"/><path d="M10 7h4v14h-4z"/><path d="M10 10h4M10 13h4M10 16h4"/></svg>';}
function nutIcon(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 4h10l5 8-5 8H7l-5-8 5-8Z"/><circle cx="12" cy="12" r="4"/></svg>';}
function washerIcon(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/></svg>';}
function rodIcon(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M9 2h6v20H9z"/><path d="M9 6h6M9 10h6M9 14h6M9 18h6"/></svg>';}
function shcsIcon(){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="5" y="3" width="14" height="6" rx="1.5"/><path d="M9.5 6h5"/><path d="M10 9h4v12h-4z"/><path d="M10 12h4M10 15h4M10 18h4"/></svg>';}

