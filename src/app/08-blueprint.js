/* ===================== blueprint (2D dimensioned drawing) ===================== */
function bpThreadEdge(y0,y1,D,pitch,chLo,chHi,dep0,ang0){   // side-view threaded shaft silhouette
  // A single-start thread advances one pitch per turn, so across the diameter the
  // far side is half a pitch out of phase: one edge's crest sits opposite the other
  // edge's root. Phase-shifting the left sawtooth by P/2 makes it read as a helix
  // (slanted, staggered teeth) instead of symmetric vertically-aligned spikes.
  const r=D/2, P=Math.max(pitch||1,0.001), dep=dep0||threadDepth(), fl=threadFlanks(P, dep, ang0||threadAngle());
  const brk=[0, fl.a, fl.a+fl.c, 2*fl.a+fl.c];             // profile corners within one pitch
  const edge=shift=>{                                        // sample only at corners (+ ends)
    const ys=[y0,y1];
    for(let k=Math.floor(-shift)-1; (k+shift)*P+y0<=y1; k++) brk.forEach(b=>{ const y=y0+(k+b+shift)*P; if(y>y0&&y<y1) ys.push(y); });
    for(let k=1;k<=16;k++){ if(chLo>0) ys.push(y0+chLo*k/16); if(chHi>0) ys.push(y1-chHi*k/16); }   // chamfer band
    ys.sort((p,q)=>p-q);
    return ys.map(y=>{ let u=(y-y0)/P-shift; u-=Math.floor(u); let x=r-dep+dep*profile(u,fl);
      if(chLo>0) x=Math.min(x, r-chLo+(y-y0)); if(chHi>0) x=Math.min(x, r-chHi+(y1-y)); return [x, y]; });
  };
  const R=edge(0), L=edge(0.5).map(([x,y])=>[-x,y]);       // +0.5 → opposite phase to the right edge
  return R.concat(L.reverse());
}
const BP_C30=Math.cos(Math.PI/6);
function bpCircle(cx,cy,r,seg){ seg=seg||72; const p=[];
  for(let i=0;i<=seg;i++){ const a=2*Math.PI*i/seg; p.push([cx+r*Math.cos(a), cy+r*Math.sin(a)]); } return p; }
/* hexagon with flats left/right, so the horizontal span is the across-flats value (af) */
function bpHexPoly(cx,cy,af){ const Rc=(af/2)/BP_C30, p=[];
  for(let i=0;i<=6;i++){ const a=Math.PI/6+Math.PI/3*i; p.push([cx+Rc*Math.cos(a), cy+Rc*Math.sin(a)]); } return p; }


/* Each part draws itself in local coordinates (x = radial, y = along the axis);
   buildBlueprint() then places parts with the same offsets as the 3D layout.
   Dimensions are drawn only for the selected card, bound to that card's inputs. */
function bpCollector(dimsOn){
  const v={shapes:[], dashed:[], dims:[], cuts:[]};
  v.dimH=(a,b,at,off,bind)=>{ if(dimsOn) v.dims.push({dir:'h',a,b,at,off,bind:bind||null}); };
  v.dimV=(a,b,at,off,bind)=>{ if(dimsOn) v.dims.push({dir:'v',a,b,at,off,bind:bind||null}); };
  v.notes=[];
  // callout for values that aren't a span (angles, counts) or are too small for arrows: leader from the
  // feature (x,y) to an editable box in the callout column
  v.note=(x,y,bind,label)=>{ if(dimsOn) v.notes.push({x,y,bind,label}); };
  // offset from centre: a dimension, or a callout while it's ~0 (a zero-length dimension can't be read)
  v.offH=(a,b,at,off,bind,label)=>Math.abs(b-a)>=0.5 ? v.dimH(a,b,at,off,bind) : v.note(b,at,bind,label);
  v.offV=(a,b,at,off,bind,label)=>Math.abs(b-a)>=0.5 ? v.dimV(a,b,at,off,bind) : v.note(at,b,bind,label);
  return v;
}
/* side silhouette of a w-wide block (y0..y1) whose round/hex edge (radius Rx) is chamfered
   by c at 45° on the bottom/top: only the part of the cut that reaches the silhouette shows */
function bpChamRect(w, Rx, y0, y1, cB, cT, c){
  const e=Math.max(0, Math.min(c, w/2-(Rx-c))), eB=cB?e:0, eT=cT?e:0;
  const half=s=>{ const pts=[[s*(w/2-eB),y0]]; if(eB) pts.push([s*w/2,y0+eB]);
    if(eT) pts.push([s*w/2,y1-eT]); pts.push([s*(w/2-eT),y1]); return pts; };
  return half(1).concat(half(-1).reverse());
}
function bpPartSide(p, rc, dimsOn){
  const v=bpCollector(dimsOn), o=p.o, D=S.t.dia, P=Math.max(S.t.pitch,0.01), B=k=>fid(p.id,k);
  const rect=(w,y0,y1)=>v.shapes.push({pts:[[-w/2,y0],[w/2,y0],[w/2,y1],[-w/2,y1]],closed:true});
  const tc=o.tipCh&&o.tipCh!=='none'?o.tipChSize:0;
  if(p.kind==='bolt'){
    const len=o.len, hh=o.headH, style=o.headStyle, hexHead=style==='hex';
    const w = hexHead ? (rc?o.headAF/C30:o.headAF) : o.headDia;
    const hc=o.headCh||'none', hcB=hc==='bottom'||hc==='both', hcT=hc==='top'||hc==='both', Rx=hexHead?o.headAF/C30/2:w/2;
    if(style==='csk') v.shapes.push({pts:[[-w/2,hh],[w/2,hh],[D/2,0],[-D/2,0]],closed:true});
    else if(style==='dome'){                                  // dome bulges away from the shank, collar on top
      let rise=Math.min(w/2, hh*0.6); if(hh-rise<0.2) rise=hh;
      const eT=hcT?o.headChSize:0, pts=[[-w/2+eT,hh],[w/2-eT,hh]];
      if(eT) pts.push([w/2,hh-eT]);
      for(let i=0;i<=16;i++){ const a=Math.PI*i/16; pts.push([(w/2)*Math.cos(a), rise*(1-Math.sin(a))]); }
      if(eT) pts.push([-w/2,hh-eT]);
      v.shapes.push({pts,closed:true}); }
    else v.shapes.push({pts:bpChamRect(w,Rx,0,hh,hcB,hcT,o.headChSize||0),closed:true});
    v.shapes.push({pts:bpThreadEdge(hh,hh+len,D,P,0,tc),closed:true});
    v.dimH(-D/2,D/2, hh+len, 44,'dia');
    v.dimV(hh,hh+len, D/2, 48,B('len'));
    v.dimH(-w/2,w/2, 0, -44, hexHead ? (rc?null:B('headAF')) : B('headDia'));
    v.dimV(0,hh, -w/2, -48,B('headH'));
    v.dimV(hh,hh+P, -D/2, -48,'pitch');
    bpThreadNotes(v, D, hh, hh+len);
    if(tc) v.note(D/2-tc/2, hh+len-tc/2, B('tipChSize'), 'tip chamfer');
    if(style!=='csk' && hc!=='none'){ const e=o.headChSize||0; v.note(w/2-e/2, hcT?hh-e/2:e/2, B('headChSize'), 'head chamfer'); }
    if((style==='dome'||style==='cyl') && o.knurl && o.knurl!=='none') bpKnurlNotes(v, w/2, hh*0.5, B('knurlDepth'), B('knurlLines'), B('knurlAngle'));
  } else if(p.kind==='screw'){
    const len=o.len, shd=o.shd, shh=o.shh, saf=o.saf, sd=Math.min(o.sd,shh-0.4);
    v.shapes.push({pts:bpThreadEdge(0,len,D,P,tc,0),closed:true});
    rect(shd,len,len+shh);
    v.dashed.push({pts:[[-saf/2,len+shh],[-saf/2,len+shh-sd],[saf/2,len+shh-sd],[saf/2,len+shh]]});
    v.dimH(-shd/2,shd/2, len+shh, 44,B('shd'));
    v.dimV(len,len+shh, shd/2, 48,B('shh'));
    v.dimV(0,len, -D/2, -48,B('len'));
    v.dimH(-D/2,D/2, 0, -44,'dia');
    v.dimV(len+shh-sd,len+shh, -shd/2, -48,B('sd'));
    v.dimV(0,P, D/2, 48,'pitch');
    bpThreadNotes(v, D, 0, len);
    if(tc) v.note(D/2-tc/2, tc/2, B('tipChSize'), 'tip chamfer');
  } else if(p.kind==='rod'){
    v.shapes.push({pts:bpThreadEdge(0,o.len,D,P,o.tipCh==='both'?tc:0,tc),closed:true});
    v.dimH(-D/2,D/2, o.len, 44,'dia');
    v.dimV(0,o.len, D/2, 48,B('len'));
    v.dimV(0,P, -D/2, -48,'pitch');
    bpThreadNotes(v, D, 0, o.len);
    if(tc) v.note(D/2-tc/2, o.len-tc/2, B('tipChSize'), 'tip chamfer');
  } else if(p.kind==='nut'){
    const round=o.nutBody==='round', w=round?o.nutAF:(rc?o.nutAF/C30:o.nutAF), th=o.nutTh, bore=D/2;
    // chamfers: outer corners cut at 45°, bore countersunk (same size as the 3D model)
    const cs=chSet(o.nutCh), c=o.nutChSize, Rx=round?o.nutAF/2:o.nutAF/C30/2;
    const iB=cs.bottom&&cs.inner, iT=cs.top&&cs.inner;
    v.shapes.push({pts:bpChamRect(w,Rx,0,th,cs.bottom&&cs.outer,cs.top&&cs.outer,c),closed:true});
    [-1,1].forEach(s=>v.dashed.push({pts:[[s*(bore+(iB?c:0)),0]].concat(iB?[[s*bore,c]]:[], iT?[[s*bore,th-c]]:[], [[s*(bore+(iT?c:0)),th]])}));
    v.dimH(-w/2,w/2, th, 44, (round||!rc)?B('af'):null);
    v.dimV(0,th, w/2, 48,B('th'));
    if(S.base==='none'){ v.dimH(-bore,bore, 0, -44,'dia'); v.dimV(0,P, -w/2, -48,'pitch'); bpThreadNotes(v, D, 0, th); }
    v.note(bore, th*0.5, 'clr', 'clearance');
    if(chActive(o.nutCh)){ const out=cs.outer||!cs.inner, yt=cs.top||!cs.bottom;
      v.note(out?w/2-c/2:bore+c/2, yt?th-c/2:c/2, B('chSize'), 'chamfer'); }
    if(round && o.nutKnurl && o.nutKnurl!=='none') bpKnurlNotes(v, w/2, th*0.5, B('kDepth'), B('kLines'), B('kAngle'));
  } else {                                                    // washer
    const oR=o.wo/2, iR=o.wi/2, th=o.wt;
    rect(o.wo,0,th);
    v.dashed.push({pts:[[-iR,0],[-iR,th]]}); v.dashed.push({pts:[[iR,0],[iR,th]]});
    v.dimH(-oR,oR, th, 44,B('od'));
    v.dimV(0,th, oR, 48,B('t'));
    v.dimH(-iR,iR, 0, -44,B('id'));
  }
  return v;
}
/* thread depth + flank angle callouts on a threaded length y0..y1 (ids of the Thread section) */
function bpThreadNotes(v, D, y0, y1){
  const dep=threadDepth(), L=y1-y0;
  v.note(D/2-dep/2, y0+L*0.62, 'depth', 'thread depth');
  v.note(D/2-dep/2, y0+L*0.45, 'angle', 'flank \u00b0');
}
function bpKnurlNotes(v, x, y, kd, kl, ka){
  v.note(x, y, kd, 'knurl depth');
  v.note(x, y, kl, 'knurl lines');
  v.note(x, y, ka, 'knurl \u00b0');
}
function bpPartTop(p, dimsOn){
  const v=bpCollector(dimsOn), o=p.o, D=S.t.dia, r=D/2, B=k=>fid(p.id,k);
  const minorR=Math.max(0.25, r-threadDepth());
  const hexOrRound=(round, size, bind)=>{                  // returns outer radius
    if(round){ v.shapes.push({pts:bpCircle(0,0,size/2),closed:true}); v.dimH(-size/2,size/2,-size/2,-44,bind); return size/2; }
    const Rc=size/C30/2; v.shapes.push({pts:bpHexPoly(0,0,size),closed:true});
    v.dimH(-size/2,size/2,-Rc,-44,bind); v.dimV(-Rc,Rc, size/2, 48, null); return Rc;
  };
  if(p.kind==='bolt'){
    const outR=o.headStyle==='hex' ? hexOrRound(false,o.headAF,B('headAF')) : hexOrRound(true,o.headDia,B('headDia'));
    v.dashed.push({pts:bpCircle(0,0,r)}); v.dimH(-r,r, -outR, -72,'dia');
  } else if(p.kind==='screw'){
    const R=o.shd/2;
    v.shapes.push({pts:bpCircle(0,0,R),closed:true}); v.shapes.push({pts:bpHexPoly(0,0,o.saf),closed:true});
    v.dashed.push({pts:bpCircle(0,0,r)});
    v.dimH(-R,R,-R,-44,B('shd')); v.dimH(-o.saf/2,o.saf/2, -R, -72,B('saf'));
  } else if(p.kind==='rod'){
    v.shapes.push({pts:bpCircle(0,0,r),closed:true}); v.dashed.push({pts:bpCircle(0,0,minorR)});
    v.dimH(-r,r, -r, -44,'dia');
  } else if(p.kind==='nut'){
    const outR=hexOrRound(o.nutBody==='round', o.nutAF, B('af'));
    v.dashed.push({pts:bpCircle(0,0,r)}); v.dashed.push({pts:bpCircle(0,0,minorR)});
    if(S.base==='none') v.dimH(-r,r, -outR, -72,'dia');
  } else {
    const oR=o.wo/2, iR=o.wi/2;
    v.shapes.push({pts:bpCircle(0,0,oR),closed:true}); v.dashed.push({pts:bpCircle(0,0,iR)});
    v.dimH(-oR,oR, -oR, -44,B('od')); v.dimH(-iR,iR, -oR, -72,B('id'));
  }
  return v;
}
function buildBlueprint(){
  if(S.app==='plug') return bpPlug();
  const list=buildPartsList(); placeParts(list);
  const out={shapes:[], dashed:[], dims:[], cuts:[], notes:[]}, top=bpAxis==='top';
  bpOnce={};
  const coax = S.app!=='gear' && list.length>1 && S.mode!=='apart';
  list.forEach((p,i)=>{
    const v = S.app==='gear' ? bpGear(p,list,i) : S.app==='box' ? bpBox(p)
            : top ? bpPartTop(p, p.id===S.sel) : bpPartSide(p, bpAxis==='right', p.id===S.sel);
    const dx=v.abs?0:p.off[0], dy=v.abs?0:top?p.off[1]:p.off[2];
    const outline = top && coax && i>0;                    // stacked parts seen end-on: outline only
    // flipped parts (a lid turned over onto its box) mirror vertically; gears turn to their mesh phase
    const fy=(p.rx&&!v.abs)?-1:1, fx=(p.rx&&!v.abs&&bpAxis==='right')?-1:1, rz=(top&&!v.abs)?(p.rz||0):0, c=Math.cos(rz), s=Math.sin(rz);
    const mv=pts=>pts.map(q=>{ let x=q[0]*fx, y=q[1]*fy; if(rz){ const t=x*c-y*s; y=x*s+y*c; x=t; } return [x+dx,y+dy]; });
    v.shapes.forEach(s=>(outline?out.dashed:out.shapes).push({pts:mv(s.pts), closed:s.closed}));
    v.cuts.forEach(s=>(outline?out.dashed:out.cuts).push({pts:mv(s.pts), closed:s.closed}));
    v.dashed.forEach(s=>out.dashed.push({pts:mv(s.pts), closed:s.closed}));
    v.notes.forEach(n=>{ const [a]=mv([[n.x,n.y]]); out.notes.push({x:a[0],y:a[1],bind:n.bind,label:n.label}); });
    v.dims.forEach(d=>out.dims.push(d.dir==='h' ? Object.assign({},d,{a:d.a*fx+dx,b:d.b*fx+dx,at:d.at*fy+dy})
                                                : Object.assign({},d,{a:d.a*fy+dy,b:d.b*fy+dy,at:d.at*fx+dx})));
  });
  return out;
}
function bpExt(x1,y1,x2,y2){ return '<line x1="'+x1.toFixed(1)+'" y1="'+y1.toFixed(1)+'" x2="'+x2.toFixed(1)+'" y2="'+y2.toFixed(1)+'" stroke="var(--muted)" stroke-width=".8" opacity=".5"/>'; }
function bpDim(x1,y1,x2,y2){ return '<line x1="'+x1.toFixed(1)+'" y1="'+y1.toFixed(1)+'" x2="'+x2.toFixed(1)+'" y2="'+y2.toFixed(1)+'" stroke="var(--muted)" stroke-width="1" marker-start="url(#ahs)" marker-end="url(#ahe)"/>'; }
/* an on-drawing input mirroring a sidebar field: typing here edits that field */
function bpInput(bind){
  const f=document.getElementById(bind);
  const inp=document.createElement('input'); inp.type='text'; inp.inputMode='decimal'; inp.className='dim';
  inp.value = bpFocus===bind && bpEdit && bpEdit.bind===bind ? bpEdit.text : f.value;   // keep half-typed text ("2.") across redraws
  inp.dataset.dim=bind;
  const lab=f.closest('.field') && f.closest('.field').querySelector('label');
  inp.title=(lab ? lab.textContent.trim() : bind)+' · ↑↓ to nudge (⇧ ×10, ⌥ ×0.1)';
  const push=()=>{ bpFocus=bind; bpEdit={bind, text:inp.value, s:inp.selectionStart, e:inp.selectionEnd};
    f.value=inp.value; f.dispatchEvent(new Event('input',{bubbles:true})); };
  inp.addEventListener('input',push);
  inp.addEventListener('keydown',e=>{
    if(e.key==='Enter'){ inp.blur(); return; }
    if(e.key!=='ArrowUp' && e.key!=='ArrowDown') return;
    e.preventDefault();                                     // same steps as the sidebar's number fields
    const step=(parseFloat(f.step)||1)*(e.shiftKey?10:e.altKey?0.1:1);
    let v=parseFloat(inp.value); if(!isFinite(v)) v=parseFloat(f.value)||0;
    const k=v/step;                                         // snap onto the step grid like a native number field: 31.5 → 32 / 31
    v=(e.key==='ArrowUp' ? Math.floor(k+1e-9)+1 : Math.ceil(k-1e-9)-1)*step;
    if(f.min!=='' && isFinite(parseFloat(f.min))) v=Math.max(parseFloat(f.min),v);
    if(f.max!=='' && isFinite(parseFloat(f.max))) v=Math.min(parseFloat(f.max),v);
    inp.value=fmt(+v.toFixed(6)); inp.setSelectionRange(inp.value.length,inp.value.length); push();
  });
  inp.addEventListener('focus',()=>{ bpFocus=bind; });
  inp.addEventListener('blur',()=>{
    if(bpRebuilding) return;                                // removed by a redraw, not left by the user
    if(bpFocus===bind){ bpFocus=null; bpEdit=null; }
    // commit (clamp / re-link like the sidebar) after focus has landed on whatever was clicked next,
    // so the redraw this triggers restores focus there instead of dropping it
    setTimeout(()=>f.dispatchEvent(new Event('change',{bubbles:true})),0);
  });
  return inp;
}
function renderBlueprint(){
  const bp=document.getElementById('bp'); if(bp.hidden) return;
  const m=buildBlueprint();
  const W=bp.clientWidth||800, H=bp.clientHeight||600;
  let minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
  m.shapes.concat(m.dashed,m.cuts).forEach(s=>s.pts.forEach(p=>{minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);}));
  (m.lines||[]).forEach(l=>l.forEach(p=>{minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);}));
  if(minX>maxX){ minX=-10;maxX=10;minY=0;maxY=20; }
  // gutters leave room for dimension labels and keep them clear of the view tabs (top)
  // and the floating arrangement bar (bottom)
  const gutX=96, gutTop=140, gutBot=document.getElementById('arrange').hidden?110:170;
  const bw=Math.max(1,maxX-minX), bh=Math.max(1,maxY-minY);
  const notesOn=m.notes.some(n=>document.getElementById(n.bind)), gutR=notesOn?gutX+150:gutX;   // callout column needs room
  const fit=Math.min((W-gutX-gutR)/bw,(H-gutTop-gutBot)/bh);
  let scale=Math.max(1, fit), txt='';
  const pxmm=SCREEN.pxPerMm();
  if(pxmm && bpScaleMode==='actual'){                    // true size; step down to 1:2, 1:5… if it won't fit
    const n=[1,2,5,10,20,50,100].find(k=>pxmm/k<=fit*1.02) || 100;
    scale=pxmm/n; txt='1:'+n;
  }
  const st=document.getElementById('bpScaleTxt'); st.textContent=txt;
  const cx=gutX+((W-gutX-gutR)-bw*scale)/2-minX*scale;
  const by=gutTop+((H-gutTop-gutBot)-bh*scale)/2+maxY*scale;
  const sx=x=>cx+x*scale, sy=y=>by-y*scale;
  let svg='<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'">'
    +'<defs><marker id="ahe" markerWidth="10" markerHeight="8" refX="8" refY="3" orient="auto"><path d="M0 0L8 3L0 6z" fill="var(--muted)"/></marker>'
    +'<marker id="ahs" markerWidth="10" markerHeight="8" refX="0" refY="3" orient="auto"><path d="M8 0L0 3L8 6z" fill="var(--muted)"/></marker></defs>';
  const cl='stroke="var(--muted)" stroke-width=".7" stroke-dasharray="7 3 2 3" opacity=".45"';
  svg+='<line x1="'+sx(0)+'" y1="'+(sy(maxY)-12)+'" x2="'+sx(0)+'" y2="'+(sy(minY)+12)+'" '+cl+'/>';
  if(bpAxis==='top') svg+='<line x1="'+(sx(minX)-12)+'" y1="'+sy(0)+'" x2="'+(sx(maxX)+12)+'" y2="'+sy(0)+'" '+cl+'/>';
  m.shapes.forEach(s=>{ const d='M'+s.pts.map(p=>sx(p[0]).toFixed(1)+' '+sy(p[1]).toFixed(1)).join(' L')+(s.closed?' Z':'');
    svg+='<path d="'+d+'" fill="var(--bp-fill)" stroke="var(--fg)" stroke-width="1.4" stroke-linejoin="round"/>'; });
  m.cuts.forEach(s=>{ const d='M'+s.pts.map(p=>sx(p[0]).toFixed(1)+' '+sy(p[1]).toFixed(1)).join(' L')+' Z';
    svg+='<path d="'+d+'" fill="var(--bg)" stroke="var(--fg)" stroke-width="1.1" stroke-linejoin="round"/>'; });
  m.dashed.forEach(s=>{ const d='M'+s.pts.map(p=>sx(p[0]).toFixed(1)+' '+sy(p[1]).toFixed(1)).join(' L')+(s.closed?' Z':'');
    svg+='<path d="'+d+'" fill="none" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 3"/>'; });
  // traced model edges (plugins): all polylines in one path each for visible / hidden
  const many=ls=>ls.map(l=>'M'+l.map(p=>sx(p[0]).toFixed(1)+' '+sy(p[1]).toFixed(1)).join(' L')).join('');
  if(m.hid && m.hid.length) svg+='<path d="'+many(m.hid)+'" fill="none" stroke="var(--muted)" stroke-width=".8" stroke-dasharray="3 3" opacity=".55"/>';
  if(m.lines && m.lines.length) svg+='<path d="'+many(m.lines)+'" fill="none" stroke="var(--fg)" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"/>';
  const widgets=[];
  m.dims.forEach(dm=>{
    const val=Math.abs(dm.b-dm.a);                       // measured length (read-only dims show this)
    if(dm.dir==='h'){ const yl=sy(dm.at)-dm.off, xa=sx(dm.a), xb=sx(dm.b);
      svg+=bpExt(xa,sy(dm.at),xa,yl)+bpExt(xb,sy(dm.at),xb,yl)+bpDim(xa,yl,xb,yl);
      widgets.push({x:(xa+xb)/2,y:yl,bind:dm.bind,val});
    } else { const xl=sx(dm.at)+dm.off, ya=sy(dm.a), yb=sy(dm.b);
      svg+=bpExt(sx(dm.at),ya,xl,ya)+bpExt(sx(dm.at),yb,xl,yb)+bpDim(xl,ya,xl,yb);
      widgets.push({x:xl,y:(ya+yb)/2,bind:dm.bind,val});
    }
  });
  // callouts: one column right of the whole drawing (clear of the dimensions), stacked so boxes never overlap
  const lx=sx(maxX)+84;
  const notes=m.notes.filter(n=>document.getElementById(n.bind)).map(n=>({bind:n.bind, label:n.label, ax:sx(n.x), ay:sy(n.y), ly:sy(n.y)}))
    .sort((p,q)=>p.ly-q.ly);
  notes.forEach((n,i)=>{ if(i) n.ly=Math.max(n.ly, notes[i-1].ly+30); });
  const over=notes.length ? notes[notes.length-1].ly-(H-gutBot+40) : 0;   // keep the stack on screen
  if(over>0) notes.forEach(n=>{ n.ly-=over; });
  notes.forEach((n,i)=>{ if(i && n.ly<notes[i-1].ly+30) n.ly=notes[i-1].ly+30; });
  notes.forEach(n=>{ svg+='<path d="M'+n.ax.toFixed(1)+' '+n.ay.toFixed(1)+' L'+(lx-14).toFixed(1)+' '+n.ly.toFixed(1)+' H'+lx.toFixed(1)
    +'" fill="none" stroke="var(--muted)" stroke-width=".8"/><circle cx="'+n.ax.toFixed(1)+'" cy="'+n.ay.toFixed(1)+'" r="2" fill="var(--muted)"/>'; });
  svg+='</svg>';
  bpRebuilding=true;
  bp.innerHTML=svg;
  notes.forEach(n=>{ const box=document.createElement('div'); box.className='bpnote';
    box.style.left=Math.round(lx)+'px'; box.style.top=Math.round(n.ly)+'px';
    const cap=document.createElement('span'); cap.textContent=n.label; box.appendChild(cap);
    box.appendChild(bpInput(n.bind)); bp.appendChild(box); });
  widgets.forEach(it=>{
    if(it.bind){
      if(!document.getElementById(it.bind)) return;
      const inp=bpInput(it.bind);
      inp.style.left=Math.round(it.x)+'px'; inp.style.top=Math.round(it.y)+'px';
      bp.appendChild(inp);
    } else {                                              // derived (e.g. across-corners) — read-only label
      const d=document.createElement('div'); d.className='dim ro'; d.textContent=(+it.val.toFixed(2)).toString();
      d.title='across-corners (derived)';
      d.style.left=Math.round(it.x)+'px'; d.style.top=Math.round(it.y)+'px';
      bp.appendChild(d);
    }
  });
  if(bpFocus){ const el=bp.querySelector('.dim[data-dim="'+bpFocus+'"]');
    if(el){ el.focus(); const ed=bpEdit&&bpEdit.bind===bpFocus?bpEdit:null;
      try{ el.setSelectionRange(ed?ed.s:el.value.length, ed?ed.e:el.value.length); }catch(e){} } }
  bpRebuilding=false;
}
document.getElementById('viewtab').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return;
  const is3d=b.dataset.v==='3d';
  document.querySelectorAll('#viewtab button').forEach(x=>x.classList.toggle('on',x===b));
  document.getElementById('gl').hidden=!is3d;
  document.getElementById('bp').hidden=is3d;
  const hint=document.querySelector('.hint'); if(hint) hint.hidden=!is3d;
  document.getElementById('quality').hidden=!is3d;   // preview quality only matters in 3D
  document.getElementById('axistab').hidden=is3d;   // projection picker only in blueprint view
  document.getElementById('bpscale').hidden=is3d || !SCREEN.known();
  bpVisible=!is3d; wipSoon();
  if(is3d) resize(); else renderBlueprint();
});
document.getElementById('bpScaleSel').addEventListener('change',e=>{ bpScaleMode=e.target.value; renderBlueprint(); wipSoon(); });
document.getElementById('bpscale').title='Actual size uses this screen\u2019s known pixel density, so a part on screen matches the real one. '
  +'Parts too big for the window step down to 1:2, 1:5\u2026';
document.getElementById('axistab').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b) return;
  bpAxis=b.dataset.a;
  document.querySelectorAll('#axistab button').forEach(x=>x.classList.toggle('on',x===b));
  bpFocus=null; renderBlueprint(); wipSoon();
});

