/* ============================================================
   Gear and box models — same inherit + override scheme as the fasteners:
   Gear N follows Gear N-1 (teeth are always its own); Cutout / Standoff N
   follows the previous one of its kind.
   ============================================================ */
S.app='fast';
const APPST={fast:{sel:'base',mode:'apart'}, gear:{sel:'g0',mode:'meshed'}, box:{sel:'box',mode:'exploded'}, plug:{sel:'pl',mode:'default'}};

const G={
  t:{type:'spur', mod:1.5, pa:20, helix:20, bl:0.1},
  b:{teeth:20, th:6, bore:'round', boreD:5, hub:'hub', hubD:12, hubH:5, ss:'none', ssD:3},
  pieces:[]                                                   // {id, kind:'gear', teeth, ov:{}}
};
let gearSeq=0;
const GEAR_INH=['th','bore','boreD','hub','hubD','hubH','ss','ssD'];
function gearT(){ const t=G.t, mod=clampv(t.mod,0.3,10);
  return {type:t.type, mod, pa:clampv(t.pa,14,30), helix:clampv(t.helix,5,45), bl:clampv(t.bl,0,mod*0.4)}; }
function boreFit(type,L){                                      // largest bore size whose edge stays within L of the centre
  if(type==='hex') return 2*L*C30;
  if(type==='key'){ const d=L/0.65; return d>=4 ? d : 2*(L-0.6); }
  return 2*L;
}
function gearFix(r){
  const m=gearT().mod; r.teeth=Math.round(clampv(r.teeth,6,300));
  const rf=m*r.teeth/2-1.25*m;
  r.th=Math.max(0.6,r.th);
  r.boreD=clampv(r.boreD, 0.5, Math.max(0.5, boreFit(r.bore, rf-1)));
  const hubMin=2*(boreMaxR(r.bore,r.boreD)+1.2);
  r.hubD=clampv(r.hubD, hubMin, Math.max(hubMin, 2*rf));
  r.hubH=Math.max(0.5,r.hubH);
  r.ssD=clampv(r.ssD, 1, Math.max(1, Math.min(r.hubH-0.8, r.hubD*0.6)));
  return r;
}
function resolveGearBase(){ return gearFix(Object.assign({},G.b)); }
function resolveGear(i){
  const p=G.pieces[i], par=i>0?resolveGear(i-1):resolveGearBase(), r={teeth:p.teeth};
  GEAR_INH.forEach(k=>{ r[k] = k in p.ov ? p.ov[k] : par[k]; });
  return gearFix(r);
}
function addGear(){
  const p={id:'g'+(++gearSeq), kind:'gear', teeth:G.pieces.length?G.b.teeth:G.b.teeth*2, ov:{}};
  G.pieces.push(p); return p;
}
function gearList(){
  const t=gearT(), all=[resolveGearBase()].concat(G.pieces.map((p,i)=>resolveGear(i)));
  return all.map((r,i)=>{
    const hand = t.type==='spur' ? 0 : (i%2 ? -1 : 1);       // neighbours get opposite hands so they mesh
    const o=Object.assign({mod:t.mod, pa:t.pa, bl:t.bl, type:t.type, helix:hand?t.helix:0, hand}, r);
    return {id:i?G.pieces[i-1].id:'g0', kind:'gear', o, h:r.th+(r.hub==='hub'?r.hubH:0), maxR:t.mod*(r.teeth/2+1), build:buildGear,
      name:'gear_'+r.teeth+'T_m'+fmt(t.mod)+(hand?(hand>0?'_RH':'_LH'):'')};
  });
}
/* meshed: a chain along +x at the standard centre distance, each gear turned so a
   tooth of one sits in a gap of the next (s_i + s_{i+1} = ½ tooth) */
function placeGears(list){
  if(S.mode!=='meshed' || list.length<2){ let x=0;
    list.forEach((p,i)=>{ if(i) x+=list[i-1].maxR+4+p.maxR; p.off=[x,0,0]; p.rz=0; }); return; }
  let x=0, rot=0;
  list.forEach((p,i)=>{
    if(i){ const q=list[i-1]; x+=p.o.mod*(q.o.teeth+p.o.teeth)/2; rot=Math.PI-Math.PI/p.o.teeth-rot*q.o.teeth/p.o.teeth; }
    p.off=[x,0,0]; p.rz=rot; });
}
function gearNoteHTML(list){
  if(list.length<2) return 'Add a second gear to make a meshing pair.';
  const rows=[]; let total=1;
  for(let i=1;i<list.length;i++){ const a=list[i-1].o, b=list[i].o; total*=b.teeth/a.teeth;
    rows.push('Gear '+i+' → Gear '+(i+1)+': ratio <b>1 : '+fmt(+(b.teeth/a.teeth).toFixed(3))+'</b> · centres <b>'+fmt(+(a.mod*(a.teeth+b.teeth)/2).toFixed(3))+' mm</b>'); }
  if(list.length>2) rows.push('Overall: <b>1 : '+fmt(+total.toFixed(3))+'</b>');
  return rows.join('<br>');
}

const X={
  b:{w:60, d:40, h:25, wall:2, floor:2, rad:3},
  l:{type:'screws', lt:2, clr:0.2, size:'M3', hole:'thread', corners:'yes', head:'cap', inset:'no', thD:null, thH:null, knurl:'straight',
     vents:'none', vn:5, vw:2, vl:16},
  pieces:[]                                                   // {id, kind:'cutout'|'standoff'|'screw', ov:{}}
};
let boxSeq=0;
const CUT_DEF={face:'front', shape:'round', dia:8, w:12, h:6, u:0, v:null, cd:null};   // v null → centred; cd null → cable 2 mm below the rim
const STD_DEF={pat:'four', sx:40, sy:25, ox:0, oy:0, sh:5, sod:6, shd:2.5};
const STD_PATS={four:'4 in a rectangle', pairX:'2 side by side', pairY:'2 front to back', one:'1'};
const SCR_DEF={at:'front', x:0, y:0, u:0, tabH:10, tabW:12};                  // a lid screw: top (vertical) or through a wall into a lid tab
const BOX_DEFS={cutout:CUT_DEF, standoff:STD_DEF, screw:SCR_DEF};
const INSERT_D={'M2':3.2,'M2.5':3.6,'M3':4.2,'M4':5.6};     // typical heat-set insert hole
const THUMB_D={'M2':[7,3],'M2.5':[8,3.5],'M3':[10,4],'M4':[12,5]};   // knurled thumb-screw head Ø, height
const WALL_FACES=['front','back','left','right'];
const FACE_NAME={front:'Front', back:'Back', left:'Left', right:'Right', lid:'Lid', bottom:'Bottom', top:'Top'};
const FACE_N={front:[0,-1,0], back:[0,1,0], right:[1,0,0], left:[-1,0,0]};             // outward wall normals
const FACE_RZ={front:0, back:Math.PI, right:Math.PI/2, left:-Math.PI/2};
function boxPrev(i,kind){ for(let j=i-1;j>=0;j--) if(X.pieces[j].kind===kind) return j; return -1; }
function boxRaw(i){
  const p=X.pieces[i], j=boxPrev(i,p.kind), def=BOX_DEFS[p.kind], par=j>=0?boxRaw(j):def, r={};
  Object.keys(def).forEach(k=>{ r[k] = k in p.ov ? p.ov[k] : par[k]; });
  return r;
}
function addBoxPiece(kind){
  const p={id:({cutout:'c',standoff:'s',screw:'p'})[kind]+(++boxSeq), kind, ov:{}};
  const prev=[...X.pieces].reverse().find(q=>q.kind===kind);
  X.pieces.push(p);
  if(prev && kind==='cutout'){ const c=boxAll().cuts.find(x=>x.id===prev.id).r;   // next to the last one, not on top of it
    p.ov.u=+(c.u+(c.shape==='round'?c.dia:c.w)+5).toFixed(2); }
  if(prev && kind==='screw'){ const c=boxAll().scrs.find(x=>x.id===prev.id).r;
    if(c.at==='top') p.ov.x=+(c.x+12).toFixed(2); else p.ov.u=+(c.u+c.tabW+6).toFixed(2); }
  return p;
}
/* everything the box builders, cards and blueprint need, with every value clamped */
function boxAll(){
  const n=arcN(), cn=Math.max(16,Math.round(SEG/5)), b=Object.assign({},X.b), l=Object.assign({},X.l);
  b.wall=clampv(b.wall,0.8,10); b.floor=clampv(b.floor,0.6,20);
  b.w=Math.max(4,b.w); b.d=Math.max(4,b.d); b.h=Math.max(3,b.h);
  const a=b.w/2, bb=b.d/2, t=b.wall, f=b.floor, A=a+t, B=bb+t;
  b.rad=clampv(b.rad,0,Math.min(A,B)-0.01);
  const ro=b.rad, ri=Math.max(0,ro-t);
  l.lt=clampv(l.lt,0.6,10); l.clr=clampv(l.clr,0,1);
  const P=PRESETS[l.size]||PRESETS.M3, dS=P.d, TD=THUMB_D[l.size]||THUMB_D.M3;
  l.thD=clampv(l.thD==null?TD[0]:l.thD, dS+2.4, 40); l.thH=clampv(l.thH==null?TD[1]:l.thH, 1.5, 15);
  const g={a, b:bb, t, f, A, B, ro, ri, type:l.type, n, wallTop:f+b.h};
  g.zTop=g.wallTop; g.lipH=0; g.lipW=1.2; g.bead=0.35;
  if(l.type==='slide'){ g.g=clampv(t*0.5,0.4,Math.max(0.4,t-0.6)); g.zg0=f+b.h; g.zg1=g.zg0+l.lt+l.clr;
    g.zTop=g.zg1+Math.max(1,t*0.6); g.wallTop=g.zg0; }
  if(l.type==='snap') g.lipH=clampv(b.h*0.4,3,6);
  const screwsOn=l.type==='screws', printed=l.hole==='thread';
  const thumb=printed && l.head==='thumb', inset=!thumb && l.inset==='yes';
  // recessed heads: counterbore from the lid top; when the head is taller than the lid a boss hangs below it
  let cb=null;
  if(screwsOn && inset){ const rc=P.shd/2+l.clr+0.2, zs=l.lt-(P.shh+0.2), zb=Math.min(0, zs-Math.max(1.2,0.4*dS));
    cb={rc, rh:dS/2+l.clr, zs, zb, rb:rc+1.2, pts:[]}; }
  const drop=cb?-cb.zb:0;
  // vertical screw posts: the four inside corners plus any "top" screws
  const posts={on:false, type:l.hole, d:dS, pts:[], ids:[], top:g.wallTop-drop};
  posts.hr = l.hole==='insert' ? INSERT_D[l.size]/2 : l.hole==='tap' ? dS*0.4 : dS/2;
  posts.r = Math.min(l.hole==='insert' ? posts.hr+1.4 : dS*1.15, Math.max(posts.hr+0.6, Math.min(a,bb)*0.45));
  const c=Math.max(posts.r-0.4*t, posts.hr+0.6, ri, cb?cb.rb+l.clr:0);    // post centre in from the inner walls
  const keep=Math.max(posts.r, cb?cb.rb:0);                               // radius two posts must keep apart
  if(screwsOn && l.corners==='yes') [[a-c,bb-c],[-(a-c),bb-c],[-(a-c),-(bb-c)],[a-c,-(bb-c)]].forEach((q,i)=>{ posts.pts.push(q); posts.ids.push('corner'+i); });
  const scrs=[], side=[];
  X.pieces.forEach((p,i)=>{ if(p.kind!=='screw') return;
    const r=boxRaw(i); if(r.at!=='top' && !WALL_FACES.includes(r.at)) r.at='top';
    const e={id:p.id, r, at:r.at, skipped:!screwsOn, why:screwsOn?'':'needs a screwed lid'};
    scrs.push(e);
    if(r.at==='top'){
      r.x=clampv(r.x,-Math.max(0,a-c),Math.max(0,a-c)); r.y=clampv(r.y,-Math.max(0,bb-c),Math.max(0,bb-c));
      if(!screwsOn) return;
      if(posts.pts.some(q=>Math.hypot(q[0]-r.x,q[1]-r.y)<2*keep+0.4)){ e.skipped=true; e.why='too close to another screw'; return; }
      posts.pts.push([r.x,r.y]); posts.ids.push(p.id);
    } else side.push(e);
  });
  posts.on=posts.pts.length>0;
  posts.eng=Math.min(posts.top-f-1, 3*dS);                // how deep the screw reaches into the post
  if(printed) posts.nut={dia:dS, pitch:P.p, hand:'r', depth:isoDepth(P.p), angle:30, clr:l.clr,
    nutAF:2*posts.r, nutTh:Math.min(posts.top-(f-0.01), posts.eng+1.5), nutBody:'round', nutKnurl:'none', nutKnurlDepth:0.3,
    nutKnurlLines:24, nutKnurlAngle:45, nutCh:'top,inner', nutChSize:0.3};
  // holes per face; a hole that would overlap an earlier one on the same face is skipped
  const holes={front:[],back:[],left:[],right:[],bottom:[],lid:[]}, used={front:[],back:[],left:[],right:[],bottom:[],lid:[]};
  const free=(face,poly)=>{ const q=bbox2(poly);
    return !used[face].some(u=>q[0]<u[2]+0.6&&u[0]<q[2]+0.6&&q[1]<u[3]+0.6&&u[1]<q[3]+0.6); };
  const add=(face,poly,keepOut)=>{ if(!free(face,poly)) return false;
    used[face].push(bbox2(keepOut||poly)); holes[face].push(poly); return true; };
  posts.pts.forEach(([x,y])=>{                             // lid holes follow the fit clearance
    if(cb){ cb.pts.push([x,y]); used.lid.push(bbox2(circlePoly(x,y,cb.rb,cn))); }
    else add('lid',circlePoly(x,y,dS/2+l.clr,cn)); });
  // side screws: clearance hole through the wall, tab hanging from the lid with the thread / insert / pilot hole
  const tabs=[];
  const rT = printed ? dS/2+l.clr+0.2 : posts.hr, rO = printed ? rT+0.5 : rT;
  const tt = Math.min(Math.round((1.5*dS+1.5)*2)/2, Math.max(2, Math.min(a,bb)-l.clr-1));
  side.forEach(e=>{ const r=e.r, fb=e.at==='front'||e.at==='back';
    const half = fb ? Math.min(A-ro, a-ri) : Math.min(B-ro, bb-ri);
    const tmin=2*rO+2.4, hmax=Math.max(tmin, g.wallTop-f-1);
    r.tabW=clampv(r.tabW, tmin, Math.max(tmin, 2*half-0.4)); r.tabH=clampv(r.tabH, tmin, hmax);
    r.u=clampv(r.u, -Math.max(0,half-r.tabW/2-0.2), Math.max(0,half-r.tabW/2-0.2));
    const zc=g.wallTop-r.tabH/2, n3=FACE_N[e.at];
    // plan footprint of the tab, to keep it off posts and other tabs
    const along=fb?(e.at==='front'?1:-1):(e.at==='right'?1:-1), s0=r.u*along;
    const inW=(fb?bb:a)-l.clr, wx=fb?[s0-r.tabW/2, s0+r.tabW/2]:null;
    const fp = fb ? [wx[0], n3[1]<0?-inW:inW-tt, wx[1], n3[1]<0?-inW+tt:inW]
                  : [n3[0]<0?-inW:inW-tt, s0-r.tabW/2, n3[0]<0?-inW+tt:inW, s0+r.tabW/2];
    const hitPost=posts.pts.some(([x,y])=>{ const dx=Math.max(fp[0]-x,0,x-fp[2]), dy=Math.max(fp[1]-y,0,y-fp[3]); return Math.hypot(dx,dy)<keep+0.4; });
    const hitTab=tabs.some(T=>fp[0]<T.fp[2]+0.4&&T.fp[0]<fp[2]+0.4&&fp[1]<T.fp[3]+0.4&&T.fp[1]<fp[3]+0.4);
    const hole=circlePoly(r.u,zc,dS/2+l.clr,cn);
    e.hole=hole; e.zc=zc;
    if(hitPost||hitTab){ e.skipped=true; e.why='hits a '+(hitPost?'corner screw':'tab'); return; }
    if(!add(e.at,hole,rectPoly(r.u,zc,r.tabW,r.tabH))){ e.skipped=true; e.why='overlaps another hole'; return; }
    const pos=fb?[s0, n3[1]*B, zc]:[n3[0]*A, s0, zc];   // where the head bears on the outer wall
    const T={id:e.id, face:e.at, u:r.u, tabH:r.tabH, tw:r.tabW, tt, rT, fp, pos, n3};
    if(printed) T.nut={dia:dS, pitch:P.p, hand:'r', depth:isoDepth(P.p), angle:30, clr:l.clr, nutAF:2*rO, nutTh:tt-0.02,
      nutBody:'round', nutKnurl:'none', nutKnurlDepth:0.3, nutKnurlLines:24, nutKnurlAngle:45, nutCh:'top,bottom,inner', nutChSize:0.3};
    tabs.push(T); e.tab=T; });
  const lidIn = l.type==='snap' ? [a-l.clr-g.lipW-0.6, bb-l.clr-g.lipW-0.6] : [a-0.8, bb-0.8];
  l.vn=Math.round(clampv(l.vn,1,60)); l.vw=clampv(l.vw,0.8,20); l.vl=clampv(l.vl,l.vw,Math.max(l.vw,2*lidIn[1]));
  if(l.type!=='none' && l.vents==='slots'){
    const pitch=l.vw+Math.max(1.6,l.vw), nmax=Math.max(1,Math.floor((2*lidIn[0]-l.vw)/pitch)+1);
    l.vn=Math.min(l.vn,nmax);
    for(let i=0;i<l.vn;i++) add('lid', slotPoly((i-(l.vn-1)/2)*pitch, 0, l.vw, l.vl, Math.max(6,Math.round(cn/4))));
  }
  const cuts=[], tongues=[], notches={front:[],back:[],left:[],right:[]};
  X.pieces.forEach((p,i)=>{ if(p.kind!=='cutout') return;
    const r=boxRaw(i), wall=WALL_FACES.includes(r.face);
    if(!wall && !FACE_NAME[r.face]) r.face='front';
    if(r.face==='lid' && l.type==='none') r.face='front';
    const U = r.face==='front'||r.face==='back' ? Math.min(A-ro, a-ri)-0.6
            : r.face==='left'||r.face==='right' ? Math.min(B-ro, bb-ri)-0.6
            : r.face==='lid' ? lidIn[0] : a-0.8;
    const V = wall ? [0.6, g.wallTop-f-0.6] : r.face==='lid' ? [-lidIn[1], lidIn[1]] : [-(bb-0.8), bb-0.8];
    const maxW=Math.max(1,2*U), maxH=Math.max(1,V[1]-V[0]);
    if(r.shape==='cable'){                                 // split hole: U-slot in the wall, lid tongue with a half-round notch
      if(!wall) r.shape='round';
      else { const clr=l.type==='none'?0:l.clr;
        r.dia=clampv(r.dia,1,Math.max(1,Math.min(maxW, g.wallTop-f-1.4)));
        const rr=r.dia/2; r.u=clampv(r.u,Math.min(0,-U+rr),Math.max(0,U-rr));
        // depth: rim → cable centre; at least 0.8 mm of lid above the cable, 0.6 mm of wall below it
        r.cd=clampv(r.cd==null?rr+2:r.cd, rr+0.8, Math.max(rr+0.8, g.wallTop-f-0.6-rr));
        const zc=g.wallTop-r.cd; r.v=zc-f;
        const e={id:p.id, r, face:r.face, cable:true, skipped:false};
        if(l.type==='snap'||l.type==='slide'){ e.skipped=true; e.why='needs a screwed lid or open top'; }
        else if(!free(r.face, rectPoly(r.u,(zc-rr+g.wallTop)/2,r.dia,g.wallTop-zc+rr))){ e.skipped=true; e.why='overlaps another hole'; }
        // U-slot outline (for the blueprint) and the notch the body panel carves out of its top edge
        const arc=[]; for(let k=0;k<=24;k++){ const t=-k*Math.PI/24; arc.push([r.u+rr*Math.cos(t), zc+rr*Math.sin(t)]); }
        e.poly=[[r.u+rr,g.wallTop]].concat(arc,[[r.u-rr,g.wallTop]]);
        if(!e.skipped){ used[r.face].push(bbox2(e.poly)); notches[r.face].push({u:r.u, r:rr, zc});
          if(l.type!=='none'){ const hw=rr-clr, a0=Math.acos(Math.min(1,hw/rr)), zl=zc-g.wallTop, tg=[[r.u+hw,zl+rr*Math.sin(a0)],[r.u+hw,0.01],[r.u-hw,0.01]];
            for(let k=0;k<=24;k++){ const t=Math.PI-a0-k*(Math.PI-2*a0)/24; tg.push([r.u+rr*Math.cos(t), zl+rr*Math.sin(t)]); }
            tongues.push({face:r.face, poly:cleanLoop(tg)}); } }
        cuts.push(e); return; }
    }
    r.dia=clampv(r.dia,1,Math.min(maxW,maxH)); r.w=clampv(r.w,1,maxW); r.h=clampv(r.h,1,maxH);
    const hw=r.shape==='round'?r.dia/2:r.w/2, hh=r.shape==='round'?r.dia/2:r.h/2;
    r.u=clampv(r.u,Math.min(0,-U+hw),Math.max(0,U-hw));
    r.v=clampv(r.v==null?(V[0]+V[1])/2:r.v, Math.min((V[0]+V[1])/2,V[0]+hh), Math.max((V[0]+V[1])/2,V[1]-hh));
    const cy = wall ? f+r.v : r.v;
    const poly = r.shape==='round' ? circlePoly(r.u,cy,r.dia/2,cn) : rectPoly(r.u,cy,r.w,r.h);
    cuts.push({id:p.id, r, poly, face:r.face, skipped:!add(r.face,poly)});
  });
  const stds=[];
  X.pieces.forEach((p,i)=>{ if(p.kind!=='standoff') return;
    const r=boxRaw(i);
    r.shd=clampv(r.shd,0.5,20); r.sod=clampv(r.sod,r.shd+1.2,40); r.sh=clampv(r.sh,0.5,Math.max(0.5,g.wallTop-f-0.5));
    const mx=Math.max(0,a-r.sod/2-0.2), my=Math.max(0,bb-r.sod/2-0.2);
    if(!STD_PATS[r.pat]) r.pat='four';
    r.sx=clampv(r.sx,0,2*mx); r.sy=clampv(r.sy,0,2*my);
    const ex=r.pat==='four'||r.pat==='pairX'?r.sx:0, ey=r.pat==='four'||r.pat==='pairY'?r.sy:0;   // spacing the pattern uses
    r.ox=clampv(r.ox,-(mx-ex/2),mx-ex/2); r.oy=clampv(r.oy,-(my-ey/2),my-ey/2);
    const pts=[], seen=new Set();
    [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx,sy])=>{ const q=[r.ox+sx*ex/2, r.oy+sy*ey/2], key=q.map(v=>v.toFixed(3)).join();
      if(!seen.has(key)){ seen.add(key); pts.push(q); } });
    stds.push({id:p.id, r, pts, ex, ey});
  });
  const boxO={g, notches, holes:{front:holes.front, back:holes.back, left:holes.left, right:holes.right, bottom:holes.bottom},
    posts, stds:stds.map(s=>({pts:s.pts, r:s.r.sod/2, hr:s.r.shd/2, h:s.r.sh}))};
  const lidO = l.type==='none' ? null : {type:l.type, A, B, ro, a, b:bb, ri, n, cn, lt:l.lt, clr:l.clr, holes:holes.lid,
    lipH:g.lipH, lipW:g.lipW, bead:g.bead, hw:a+(g.g||0)-l.clr, y0:-B, y1:bb+(g.g||0)-l.clr, cb, t, tongues, tabs:tabs.map(T=>Object.assign({},T,{fp:null,pos:null,n3:null}))};
  // printed screws (only with printed threads; inserts / self-tap holes take metal screws)
  const screws=[];
  if(printed){
    const tip=+Math.max(0.3,isoDepth(P.p)).toFixed(1);
    const mk=len=>thumb
      ? {dia:dS, pitch:P.p, hand:'r', depth:isoDepth(P.p), angle:30, len, headStyle:'cyl', headDia:l.thD, headH:l.thH,
         knurl:l.knurl, knurlDepth:0.4, knurlAngle:45, knurlLines:Math.max(8,Math.round(Math.PI*l.thD/1.8)),
         headCh:'both', headChSize:0.4, tipCh:'tip', tipChSize:tip}
      : {dia:dS, pitch:P.p, hand:'r', depth:isoDepth(P.p), angle:30, len, shd:P.shd, shh:P.shh, saf:P.saf,
         sd:+(P.shh*0.6).toFixed(1), tipCh:'tip', tipChSize:tip};
    const through = cb ? cb.zs-cb.zb : l.lt, seatZ = g.wallTop + (cb ? cb.zs : l.lt);
    const vlen=Math.max(4, Math.round(through+posts.eng));
    posts.pts.forEach((q,i)=>screws.push({id:'scr'+posts.ids[i], o:mk(vlen), seat:[q[0],q[1],seatZ], n3:[0,0,1]}));
    tabs.forEach(T=>screws.push({id:'scr'+T.id, o:mk(Math.max(3, Math.floor(t+l.clr+tt-0.5))), seat:T.pos, n3:T.n3, face:T.face}));
  }
  return {b, l, g, posts, cuts, stds, scrs, tabs, boxO, lidO, screws, thumb, inset, cb};
}
function buildThumbScrew(o){ return smallThread(()=>buildBolt(o)); }
function boxList(){
  const X2=boxAll(), g=X2.g, b=X2.b, list=[], sz=fmt(b.w)+'x'+fmt(b.d)+'x'+fmt(b.h);
  list.push({id:'box', kind:'box', o:X2.boxO, h:g.zTop, hx:g.A, build:buildBoxBody, name:'box_'+sz});
  if(X2.lidO) list.push({id:'lid', kind:'lid', o:X2.lidO, h:X2.lidO.lt+X2.lidO.lipH, hx:X2.lidO.type==='slide'?X2.lidO.hw:g.A,
    build:buildLid, name:'lid_'+X2.l.type+'_'+sz});
  X2.screws.forEach(s=>{ const o=s.o, th=X2.thumb;
    list.push({id:s.id, kind:'bscrew', o, thumb:th, seat:s.seat, n3:s.n3, face:s.face, h:o.len+(th?o.headH:o.shh),
      hx:(th?o.headDia:o.shd)/2, build:th?buildThumbScrew:buildBoxScrew, name:(th?'thumbscrew_':'screw_')+X2.l.size+'x'+o.len}); });
  return list;
}
/* apart = print layout (lid flat, plate down); exploded / assembled = lid flipped onto the box.
   Screws turn to their hole: a cap screw's +z (tip → head) points out of the hole, a thumb
   screw is built head-first so its +z points in. */
function placeBox(list){
  const box=list[0], lid=list.find(p=>p.kind==='lid'), scr=list.filter(p=>p.kind==='bscrew'), g=box.o.g;
  box.off=[0,0,0];
  if(S.mode==='apart' || list.length<2){ let x=0;
    list.forEach((p,i)=>{ if(i) x+=list[i-1].hx+(p.kind==='bscrew'&&list[i-1].kind==='bscrew'?3:8)+p.hx; p.off=[x,0,0]; p.rx=0; p.rz=0; });
    return; }
  const gap = S.mode==='exploded' ? Math.max(10, g.zTop*0.45) : 0;
  const lt = lid ? lid.o.lt : 0;
  if(lid){ const zl = g.type==='slide' ? g.zg0+lid.o.clr/2 : g.wallTop;
    lid.rx=Math.PI; lid.off=[0,0,zl+lt+gap]; }
  scr.forEach(s=>{ const n=s.n3, side=!!s.face, k=side?gap:2*gap, at=s.seat.map((v,i)=>v+n[i]*k);
    const d = s.thumb ? s.o.headH : -s.o.len;                  // origin = seat + d·n
    s.rx = side ? (s.thumb?-1:1)*Math.PI/2 : (s.thumb?Math.PI:0);
    s.rz = side ? FACE_RZ[s.face] : 0;
    s.off = at.map((v,i)=>v+n[i]*d); s.bpSeat=at; });
}

/* ---- gear / box glyphs ---- */
function gearPathD(cx,cy,r1,r2,n){
  const s=2*Math.PI/n, P=(r,a)=>(cx+r*Math.cos(a)).toFixed(2)+' '+(cy+r*Math.sin(a)).toFixed(2); let d='';
  for(let i=0;i<n;i++){ const a=i*s-Math.PI/2;
    d+=(i?'L':'M')+P(r1,a-0.3*s)+'L'+P(r2,a-0.16*s)+'L'+P(r2,a+0.16*s)+'L'+P(r1,a+0.3*s); }
  return d+'Z';
}
(()=>{
  const dH=(x1,x2,y)=>{ const a=Math.min(2.6,(x2-x1)/3.2), b=a*0.85;
    return '<path d="M'+x1+' '+y+'H'+x2+'M'+(x1+a)+' '+(y-b)+'L'+x1+' '+y+'l'+a+' '+b+'M'+(x2-a)+' '+(y-b)+'L'+x2+' '+y+'l'+(-a)+' '+b+'"/>'; };
  const dV=(y1,y2,x)=>{ const a=Math.min(2.6,(y2-y1)/3.2), b=a*0.85;
    return '<path d="M'+x+' '+y1+'V'+y2+'M'+(x-b)+' '+(y1+a)+'L'+x+' '+y1+'l'+b+' '+a+'M'+(x-b)+' '+(y2-a)+'L'+x+' '+y2+'l'+b+' '+(-a)+'"/>'; };
  const O=s=>'<g opacity=".55">'+s+'</g>';
  const panel='<rect x="2.5" y="4" width="19" height="16" rx="1.5"/>', hub='<path d="M3 21h18v-6H3zM8 15V8h8v7"/>';
  const boxU='<path d="M3 4v16h18V4M7 4v12h10V4"/>';
  Object.assign(MINI,{
    teeth: '<path d="'+gearPathD(12,12,6.6,9.6,9)+'"/><circle cx="12" cy="12" r="2.5"/>',
    gth:   O('<path d="M3 5h14v14H3zM3 8.5h14M3 12h14M3 15.5h14"/>')+dV(5,19,20.5),
    boreD: O('<path d="'+gearPathD(12,12,7,9.8,9)+'"/><circle cx="12" cy="12" r="4"/>')+dH(8,16,12),
    hubD:  O(hub)+dH(8,16,5),
    hubH:  O(hub)+dV(8,15,19.5),
    ssD:   O(hub+'<circle cx="12" cy="11.5" r="2.4"/>')+dH(9.6,14.4,11.5),
    gmod:  O('<path d="M1.5 19h3l2.2-8h2.6l2.2 8h3l2.2-8h2.6l2.2 8"/>')+dH(5.6,15.6,6),
    helix: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M7 20 13 4M12 20l6-16"/><path d="M4 14.5a5 5 0 0 1 4.3 1.6"/>',
    bw:    O('<rect x="3" y="9" width="18" height="11" rx="1.5"/>')+dH(3,21,4.5),
    bd:    O('<rect x="3" y="3" width="13" height="18" rx="2"/>')+dV(3,21,20),
    bh:    O('<rect x="3" y="4" width="14" height="16" rx="1.5"/>')+dV(4,20,20.5),
    wall:  O(boxU)+dH(3,7,9),
    floor: O(boxU)+dV(16,20,12),
    rad:   O('<path d="M4 21V12a8 8 0 0 1 8-8h9"/>')+'<path d="M12 12 6.4 6.4M6.4 6.4l.4 2.5M6.4 6.4l2.5.4"/>',
    lt:    O('<path d="M3 9h14v4H3zM5 13v8M15 13v8"/>')+dV(9,13,20.5),
    vn:    '<rect x="4.5" y="5" width="2.6" height="14" rx="1.3"/><rect x="10.7" y="5" width="2.6" height="14" rx="1.3"/><rect x="16.9" y="5" width="2.6" height="14" rx="1.3"/>',
    vw:    O('<rect x="9" y="3" width="6" height="18" rx="3"/>')+dH(9,15,12),
    vl:    O('<rect x="9.5" y="3" width="5" height="18" rx="2.5"/>')+dV(3,21,19),
    cdia:  O(panel+'<circle cx="12" cy="12" r="5"/>')+dH(7,17,12),
    cw:    O(panel+'<rect x="6" y="9" width="12" height="6"/>')+dH(6,18,12),
    chh:   O(panel+'<rect x="8" y="7" width="8" height="10"/>')+dV(7,17,12),
    offU:  O(panel+'<circle cx="16" cy="10" r="2.4"/><path d="M12 5v14" stroke-dasharray="1.5 1.5"/>')+dH(12,16,16),
    offV:  O(panel+'<circle cx="9" cy="9" r="2.4"/>')+dV(9,20,15),
    offY:  O('<rect x="3" y="3" width="18" height="18" rx="1.5"/><circle cx="9" cy="7.5" r="2.4"/><path d="M4 12h16" stroke-dasharray="1.5 1.5"/>')+dV(7.5,12,15),
    sx:    O('<circle cx="6" cy="12" r="3"/><circle cx="18" cy="12" r="3"/>')+dH(6,18,12),
    sy:    O('<circle cx="12" cy="6" r="3"/><circle cx="12" cy="18" r="3"/>')+dV(6,18,12),
    sh:    O('<path d="M8.5 4h7v14h-7zM3 18h18v3H3z"/>')+dV(4,18,20),
    face:  '<path d="M3 8h12v12H3zM3 8l6-5h12l-6 5M21 3v12l-6 5"/>',
    cdep:  O('<path d="M3 4h5v8a4 4 0 0 0 8 0V4h5v17H3z"/><circle cx="12" cy="12" r="1.3"/>')+dV(4,12,12),
    tabH:  O('<path d="M2 4h16v3H2zM6 7h7v12H6z"/><circle cx="9.5" cy="13" r="1.6"/>')+dV(7,19,20),
    tabW:  O('<path d="M2 4h20v3H2zM7 7h10v12H7z"/><circle cx="12" cy="13" r="1.6"/>')+dH(7,17,21.5),
    corners:'<rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="7" cy="8" r="1.6"/><circle cx="17" cy="8" r="1.6"/><circle cx="7" cy="16" r="1.6"/><circle cx="17" cy="16" r="1.6"/>'
  });
})();
const ic=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
IC.appFast=ic('<path d="M3 4h8l-1.2 3H4.2z"/><path d="M5.5 7h3v13h-3zM5.5 10.5h3M5.5 14h3M5.5 17.5h3"/><path d="M15 8h4.5l2.3 4-2.3 4H15l-2.3-4z"/><circle cx="17.25" cy="12" r="1.5"/>');
IC.appGear=ic('<path d="'+gearPathD(12,12,6.6,9.6,10)+'"/><circle cx="12" cy="12" r="2.6"/>');
IC.appBox=ic('<path d="M3 8h12v12H3zM3 8l6-5h12l-6 5M21 3v12l-6 5"/>');
IC.appPlug=ic('<path d="M4 7.5h4a2 2 0 0 1 4 0h4v4a2 2 0 0 1 0 4v4H4z"/>');
IC.gSpur=ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M8 5v14M12 5v14M16 5v14"/>');
IC.gHelical=ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M5 17 9.5 5M9.5 19 15 5M14.5 19 19 7"/>');
IC.gHerring=ic('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M6 5l3.5 7L6 19M10.5 5l3.5 7-3.5 7M15 5l3.5 7-3.5 7"/>');
IC.bRound=ic('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/>');
IC.bD=ic('<circle cx="12" cy="12" r="8.5"/><path d="M15 9.35A4 4 0 1 0 15 14.65z"/>');
IC.bHex=ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.6l3.8 2.2v4.4L12 16.4l-3.8-2.2V9.8z"/>');
IC.bKey=ic('<circle cx="12" cy="12" r="8.5"/><path d="M15.8 10.8h1.8v2.4h-1.8A4 4 0 1 1 15.8 10.8z"/>');
IC.hubNone=ic('<path d="M3 12h18v6H3z"/><path d="M10 12v6M14 12v6" stroke-dasharray="1.5 1.5"/>');
IC.hubYes=ic('<path d="M3 13h18v5H3zM8 13V6h8v7"/><path d="M10 6v12M14 6v12" stroke-dasharray="1.5 1.5"/>');
IC.ssNone=ic('<path d="M3 15h18v5H3zM7 15V5h10v10"/>');
IC.ssHole=ic('<path d="M3 15h18v5H3zM7 15V5h10v10"/><circle cx="12" cy="10" r="2.4"/>');
IC.lidNone=ic('<path d="M3 8v12h18V8"/>');
IC.lidScrews=ic('<path d="M3 11v9h18v-9"/><path d="M2 8h20v3H2z"/><path d="M6.5 4v5M17.5 4v5M5 4h3M16 4h3"/>');
IC.lidSnap=ic('<path d="M3 11v9h18v-9"/><path d="M2 6h20v3H2z"/><path d="M5.5 9v4.5l1.3.8M18.5 9v4.5l-1.3.8"/>');
IC.lidSlide=ic('<path d="M3 11v9h18v-9"/><path d="M6 7h16v3H6z"/><path d="M1.5 4h6M3.5 2 1.5 4l2 2"/>');
const scrIc=w=>ic('<path d="M'+(12-w*1.5)+' 3h'+(w*3)+'v3.5h-'+(w*3)+'z"/><path d="M'+(12-w/2)+' 6.5h'+w+'V21h-'+w+'z"/>');
IC.hThread=ic('<path d="M5 4h14v16H5z"/><path d="M10 6l4 2-4 2 4 2-4 2 4 2-4 2"/>');
IC.hInsert=ic('<path d="M5 4h14v16H5z"/><path d="M9.5 4v9h5V4M9.5 6.5h5M9.5 9h5M9.5 11.5h5"/>');
IC.hTap=ic('<path d="M5 4h14v16H5z"/><path d="M10.5 4v12h3V4"/>');
IC.vNone=ic('<rect x="3" y="5" width="18" height="14" rx="1.5"/>');
IC.vSlots=ic('<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M8 8.5v7M12 8.5v7M16 8.5v7"/>');
const faceIc=(d,hidden)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'
  +'<path d="'+d+'" fill="currentColor" fill-opacity=".35" stroke="none"/>'
  +(hidden?'<path d="M9 3v12M9 15l-6 5M9 15h12" stroke-dasharray="1.5 1.5"/>':'')
  +'<path d="M3 8h12v12H3zM3 8l6-5h12l-6 5M21 3v12l-6 5"/></svg>';
IC.fFront=faceIc('M3 8h12v12H3z'); IC.fLid=faceIc('M3 8l6-5h12l-6 5z'); IC.fRight=faceIc('M15 8l6-5v12l-6 5z');
IC.fBack=faceIc('M9 3h12v12H9z',1); IC.fLeft=faceIc('M3 8l6-5v12l-6 5z',1); IC.fBottom=faceIc('M3 20l6-5h12l-6 5z',1);
IC.shRound=ic('<rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="12" cy="12" r="4.5"/>');
IC.shCable=ic('<path d="M3 20V4h6v6a3 3 0 0 0 6 0V4h6v16z"/><path d="M9.6 4.8h4.8v4.4a2.4 2.4 0 0 1-4.8 0z" opacity=".55"/><circle cx="12" cy="10" r="1.6"/>');
IC.shRect=ic('<rect x="3" y="4" width="18" height="16" rx="1.5"/><rect x="7" y="9" width="10" height="6"/>');
IC.cornersYes=ic('<rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="7" cy="8" r="1.6"/><circle cx="17" cy="8" r="1.6"/><circle cx="7" cy="16" r="1.6"/><circle cx="17" cy="16" r="1.6"/>');
IC.cornersNo=ic('<rect x="3" y="4" width="18" height="16" rx="1.5"/>');
IC.headCap=ic('<rect x="6.5" y="3" width="11" height="6" rx="1.2"/><path d="M10.5 6h3"/><path d="M10 9h4v12h-4zM10 12.5h4M10 16h4"/>');
IC.headThumb=ic('<rect x="3" y="3" width="18" height="6" rx="1.2"/><path d="M6 3v6M9 3v6M12 3v6M15 3v6M18 3v6"/><path d="M10 9h4v12h-4zM10 12.5h4M10 16h4"/>');
IC.insetNo=ic('<path d="M2 14h20v6H2z"/><rect x="7" y="8" width="10" height="6" rx="1"/><path d="M11 14v6M13 14v6" stroke-dasharray="1.5 1.5"/>');
IC.insetYes=ic('<path d="M2 11h5v3h10v-3h5v9H2z"/><rect x="7.5" y="9" width="9" height="5" rx="1" opacity=".6"/><path d="M11 14v6M13 14v6" stroke-dasharray="1.5 1.5"/>');
IC.scrTop=ic('<path d="M3 9h18v3H3zM5 12v9M19 12v9"/><path d="M12 2v10M10 4h4" />');
IC.scrSide=ic('<path d="M3 4h18v3H3zM5 7v14"/><rect x="7" y="7" width="4" height="8"/><path d="M1 11h10M2 9.5v3"/>');
const pcb=d=>ic('<rect x="3" y="5" width="18" height="14" rx="1.5" opacity=".55"/>'+d);
IC.pFour=pcb('<circle cx="7" cy="9" r="1.8"/><circle cx="17" cy="9" r="1.8"/><circle cx="7" cy="15" r="1.8"/><circle cx="17" cy="15" r="1.8"/>');
IC.pPairX=pcb('<circle cx="6.5" cy="12" r="1.8"/><circle cx="17.5" cy="12" r="1.8"/>');
IC.pPairY=pcb('<circle cx="12" cy="8.5" r="1.8"/><circle cx="12" cy="15.5" r="1.8"/>');
IC.pOne=pcb('<circle cx="12" cy="12" r="1.8"/>');
IC.standoff=ic('<path d="M3 20h18"/><path d="M6 20v-8h4v8M14 20v-8h4v8"/><path d="M8 12V9M16 12V9" stroke-dasharray="1.5 1.5"/>');

Object.assign(PICK_OPTS,{
  bore:[{value:'round',label:'Round',icon:IC.bRound},{value:'d',label:'D-shaft',icon:IC.bD},
        {value:'hex',label:'Hex',icon:IC.bHex},{value:'key',label:'Keyway',icon:IC.bKey}],
  hub:[{value:'none',label:'None',icon:IC.hubNone},{value:'hub',label:'Hub',icon:IC.hubYes}],
  ss:[{value:'none',label:'None',icon:IC.ssNone},{value:'hole',label:'Hole',icon:IC.ssHole}],
  type:[{value:'none',label:'None',icon:IC.lidNone},{value:'screws',label:'Screws',icon:IC.lidScrews},
        {value:'snap',label:'Snap-fit',icon:IC.lidSnap},{value:'slide',label:'Slide',icon:IC.lidSlide}],
  size:[{value:'M2',label:'M2',icon:scrIc(1.4)},{value:'M2.5',label:'M2.5',icon:scrIc(1.8)},
        {value:'M3',label:'M3',icon:scrIc(2.2)},{value:'M4',label:'M4',icon:scrIc(3)}],
  hole:[{value:'thread',label:'Printed thread',icon:IC.hThread},{value:'insert',label:'Heat insert',icon:IC.hInsert},
        {value:'tap',label:'Self-tap',icon:IC.hTap}],
  vents:[{value:'none',label:'None',icon:IC.vNone},{value:'slots',label:'Slots',icon:IC.vSlots}],
  face:()=>[{value:'front',label:'Front',icon:IC.fFront},{value:'back',label:'Back',icon:IC.fBack},
        {value:'left',label:'Left',icon:IC.fLeft},{value:'right',label:'Right',icon:IC.fRight}]
        .concat(X.l.type!=='none'?[{value:'lid',label:'Lid',icon:IC.fLid}]:[],[{value:'bottom',label:'Bottom',icon:IC.fBottom}]),
  shape:()=>[{value:'round',label:'Round',icon:IC.shRound},{value:'rect',label:'Rectangle',icon:IC.shRect}]
        .concat([{value:'cable',label:'Cable (split)',icon:IC.shCable}]),
  pat:[{value:'four',label:'4',icon:IC.pFour},{value:'pairX',label:'2 across',icon:IC.pPairX},
       {value:'pairY',label:'2 deep',icon:IC.pPairY},{value:'one',label:'1',icon:IC.pOne}],
  corners:[{value:'yes',label:'Corners',icon:IC.cornersYes},{value:'no',label:'None',icon:IC.cornersNo}],
  head:[{value:'cap',label:'Cap',icon:IC.headCap},{value:'thumb',label:'Thumb (knurled)',icon:IC.headThumb}],
  inset:[{value:'no',label:'On top',icon:IC.insetNo},{value:'yes',label:'Recessed',icon:IC.insetYes}],
  at:[{value:'top',label:'Top',icon:IC.fLid},{value:'front',label:'Front',icon:IC.fFront},{value:'back',label:'Back',icon:IC.fBack},
      {value:'left',label:'Left',icon:IC.fLeft},{value:'right',label:'Right',icon:IC.fRight}]
});
const ARRANGE={
  fast:[{value:'apart',label:'Side by side',icon:IC.aApart},{value:'exploded',label:'Aligned',icon:IC.aExploded},{value:'assembled',label:'Assembled',icon:IC.aAssembled}],
  gear:[{value:'apart',label:'Side by side',icon:IC.aApart},{value:'meshed',label:'Meshed',icon:ic('<circle cx="8" cy="12" r="5.5"/><circle cx="17.5" cy="12" r="4"/><circle cx="8" cy="12" r="1.3"/><circle cx="17.5" cy="12" r="1.1"/>')}],
  box:[{value:'apart',label:'Print layout',icon:ic('<rect x="2.5" y="10" width="10" height="9" rx="1"/><rect x="14.5" y="16" width="7" height="3" rx=".8"/>')},
       {value:'exploded',label:'Exploded',icon:ic('<path d="M4 11v9h16v-9"/><path d="M3 4h18v3H3z"/>')},
       {value:'assembled',label:'Closed',icon:ic('<path d="M4 9v11h16V9"/><path d="M3 6h18v3H3z"/>')}]
};

/* ---- gear / box field vocabulary ---- */
const FG={
  teeth:{k:'teeth', label:'Teeth', ic:'teeth', unit:'#', step:1},
  th:{k:'th', label:'Thickness', ic:'gth', unit:'mm', step:0.5},
  bore:{k:'bore', label:'Bore', ic:'boreD', pick:1},
  hub:{k:'hub', label:'Hub', ic:'hubH', pick:1},
  hubD:{k:'hubD', label:'Hub Ø', ic:'hubD', unit:'mm', step:0.5},
  hubH:{k:'hubH', label:'Hub height', ic:'hubH', unit:'mm', step:0.5},
  ss:{k:'ss', label:'Set screw', ic:'ssD', pick:1},
  ssD:{k:'ssD', label:'Hole Ø', ic:'ssD', unit:'mm', step:0.1}
};
const FB={
  w:{k:'w', label:'Inside width', ic:'bw', unit:'mm', step:1}, d:{k:'d', label:'Inside depth', ic:'bd', unit:'mm', step:1},
  h:{k:'h', label:'Inside height', ic:'bh', unit:'mm', step:1}, rad:{k:'rad', label:'Corner radius', ic:'rad', unit:'mm', step:0.5},
  wall:{k:'wall', label:'Wall', ic:'wall', unit:'mm', step:0.2}, floor:{k:'floor', label:'Floor', ic:'floor', unit:'mm', step:0.2},
  type:{k:'type', label:'Closure', ic:'lt', pick:1}, lt:{k:'lt', label:'Thickness', ic:'lt', unit:'mm', step:0.2},
  clr:{k:'clr', label:'Fit clearance', ic:'clear', unit:'mm', step:0.05},
  size:{k:'size', label:'Screw size', ic:'tdia', pick:1}, hole:{k:'hole', label:'Screw holes', ic:'tdepth', pick:1},
  vents:{k:'vents', label:'Vents', ic:'vn', pick:1}, vn:{k:'vn', label:'Slots', ic:'vn', unit:'#', step:1},
  vw:{k:'vw', label:'Slot width', ic:'vw', unit:'mm', step:0.5}, vl:{k:'vl', label:'Slot length', ic:'vl', unit:'mm', step:1},
  face:{k:'face', label:'Face', ic:'face', pick:1}, shape:{k:'shape', label:'Shape', ic:'cw', pick:1},
  dia:{k:'dia', label:'Diameter', ic:'cdia', unit:'mm', step:0.5}, cdia:{k:'dia', label:'Cable Ø', ic:'cdia', unit:'mm', step:0.5},
  cdep:{k:'cd', label:'Depth', ic:'cdep', unit:'mm', step:0.5},
  cw:{k:'w', label:'Width', ic:'cw', unit:'mm', step:0.5}, ch:{k:'h', label:'Height', ic:'chh', unit:'mm', step:0.5},
  across:{k:'u', label:'Across', ic:'offU', unit:'mm', step:0.5}, up:{k:'v', label:'Up from floor', ic:'offV', unit:'mm', step:0.5},
  offX:{k:'u', label:'Offset X', ic:'offU', unit:'mm', step:0.5}, offY:{k:'v', label:'Offset Y', ic:'offY', unit:'mm', step:0.5},
  sx:{k:'sx', label:'Spacing X', ic:'sx', unit:'mm', step:0.5}, sy:{k:'sy', label:'Spacing Y', ic:'sy', unit:'mm', step:0.5},
  ox:{k:'ox', label:'Offset X', ic:'offU', unit:'mm', step:0.5}, oy:{k:'oy', label:'Offset Y', ic:'offY', unit:'mm', step:0.5},
  sh:{k:'sh', label:'Height', ic:'sh', unit:'mm', step:0.5}, pat:{k:'pat', label:'Layout', ic:'sx', pick:1},
  px:{k:'ox', label:'Position X', ic:'offU', unit:'mm', step:0.5}, py:{k:'oy', label:'Position Y', ic:'offY', unit:'mm', step:0.5}, sod:{k:'sod', label:'Outer Ø', ic:'wod', unit:'mm', step:0.5},
  shd:{k:'shd', label:'Hole Ø', ic:'wid', unit:'mm', step:0.1},
  corners:{k:'corners', label:'Corner screws', ic:'corners', pick:1}, head:{k:'head', label:'Screw head', ic:'head', pick:1},
  thD:{k:'thD', label:'Head Ø', ic:'odia', unit:'mm', step:0.5}, thH:{k:'thH', label:'Head height', ic:'headH', unit:'mm', step:0.5},
  knurl:{k:'knurl', label:'Knurl', ic:'knurl', pick:1}, inset:{k:'inset', label:'Screw heads', ic:'head', pick:1},
  at:{k:'at', label:'Goes in from', ic:'face', pick:1},
  sx0:{k:'x', label:'Offset X', ic:'offU', unit:'mm', step:0.5}, sy0:{k:'y', label:'Offset Y', ic:'offY', unit:'mm', step:0.5},
  along:{k:'u', label:'Along wall', ic:'offU', unit:'mm', step:0.5},
  tabH:{k:'tabH', label:'Tab height', ic:'tabH', unit:'mm', step:0.5}, tabW:{k:'tabW', label:'Tab width', ic:'tabW', unit:'mm', step:0.5}
};
function gearFields(r){
  return [{row:[FG.teeth, FG.th]}, FG.bore,
    {k:'boreD', label:r.bore==='hex'?'Bore a/flats':'Bore Ø', ic:'boreD', unit:'mm', step:0.1}, FG.hub]
    .concat(r.hub==='hub' ? [{row:[FG.hubD, FG.hubH]}, FG.ss].concat(r.ss==='hole'?[FG.ssD]:[]) : []);
}
function gearSummary(r){ const m=gearT().mod; return r.teeth+'T · Ø'+fmt(+(m*(r.teeth+2)).toFixed(2))+' · '+fmt(r.th)+' thick'; }
function gearCardInfo(cid){
  if(cid==='g0'){ const r=resolveGearBase();
    return {cid, kind:'gear', r, fields:gearFields(r), inh:()=>null, store:(k,v)=>{ G.b[k]=v; },
      title:'Gear 1', icon:IC.appGear, summary:gearSummary(r)}; }
  const i=G.pieces.findIndex(p=>p.id===cid), p=G.pieces[i], r=resolveGear(i);
  return {cid, i, p, kind:'gear', r, src:'Gear '+(i+1), fields:gearFields(r),
    inh:k=>k==='teeth'?null:!(k in p.ov), store:(k,v)=>{ if(k==='teeth') p.teeth=v; else p.ov[k]=v; },
    title:'Gear '+(i+2), icon:IC.appGear, summary:gearSummary(r)};
}
const LID_NAME={none:'Open top', screws:'Screwed lid', snap:'Snap-fit lid', slide:'Slide-in lid'};
const HOLE_NAME={thread:'printed thread', insert:'heat-set inserts', tap:'self-tapping'};
function boxCardInfo(cid){
  const B=boxAll();
  if(cid==='box') return {cid, kind:'box', r:B.b, inh:()=>null, store:(k,v)=>{ X.b[k]=v; },
    fields:[{row:[FB.w,FB.d]},{row:[FB.h,FB.rad]},{row:[FB.wall,FB.floor]}],
    title:'Box', icon:IC.appBox, summary:fmt(B.b.w)+'×'+fmt(B.b.d)+'×'+fmt(B.b.h)+' inside · '+fmt(B.b.wall)+' wall'};
  if(cid==='lid'){ const l=B.l, fields=[FB.type];
    if(l.type!=='none'){ fields.push({row:[FB.lt,FB.clr]});
      if(l.type==='screws'){ fields.push(FB.size, FB.hole, FB.corners);
        if(l.hole==='thread') fields.push(FB.head);
        if(B.thumb) fields.push({row:[FB.thD,FB.thH]}, FB.knurl); else fields.push(FB.inset); }
      fields.push(FB.vents); if(l.vents==='slots') fields.push({row:[FB.vn,FB.vw]}, FB.vl); }
    return {cid, kind:'lid', r:l, fields, inh:()=>null, store:(k,v)=>{ X.l[k]=v; }, noDl:l.type==='none',
      title:'Lid', icon:{none:IC.lidNone,screws:IC.lidScrews,snap:IC.lidSnap,slide:IC.lidSlide}[l.type],
      summary:LID_NAME[l.type]+(l.type==='screws'?' · '+l.size+' '+HOLE_NAME[l.hole]+(B.thumb?' · thumb screws':B.inset?' · recessed':''):'')+(l.type!=='none'&&l.vents==='slots'?' · '+l.vn+' vents':'')}; }
  const i=X.pieces.findIndex(p=>p.id===cid), p=X.pieces[i], j=boxPrev(i,p.kind);
  const no=X.pieces.slice(0,i+1).filter(q=>q.kind===p.kind).length, name={cutout:'Cutout',standoff:'Standoffs',screw:'Screw'}[p.kind];
  const base={cid, i, p, kind:p.kind, inh:k=>!(k in p.ov), store:(k,v)=>{ p.ov[k]=v; }, noDl:true,
    title:name+' '+no, src:j>=0?name+' '+(no-1):'defaults'};
  if(p.kind==='cutout'){ const c=B.cuts.find(x=>x.id===cid), r=c.r, wall=WALL_FACES.includes(r.face);
    if(c.cable) return Object.assign(base,{r, icon:IC.shCable, warn:c.skipped,
      fields:[FB.face, FB.shape, {row:[FB.cdia, FB.cdep]}, FB.across],
      summary:FACE_NAME[r.face]+' · cable Ø'+fmt(r.dia)+' · split with lid'+(c.skipped?' · '+c.why:'')});
    return Object.assign(base,{r, icon:r.shape==='round'?IC.shRound:IC.shRect, warn:c.skipped,
      fields:[FB.face, FB.shape, r.shape==='round'?FB.dia:{row:[FB.cw,FB.ch]}, {row:wall?[FB.across,FB.up]:[FB.offX,FB.offY]}],
      summary:FACE_NAME[r.face]+' · '+(r.shape==='round'?'Ø'+fmt(r.dia):fmt(r.w)+'×'+fmt(r.h))+(c.skipped?' · overlaps another hole':'')}); }
  if(p.kind==='screw'){ const e=B.scrs.find(x=>x.id===cid), r=e.r, top=r.at==='top';
    return Object.assign(base,{r, icon:top?IC.scrTop:IC.scrSide, warn:e.skipped,
      fields:[FB.at].concat(top?[{row:[FB.sx0,FB.sy0]}]:[FB.along,{row:[FB.tabH,FB.tabW]}]),
      summary:(top?'Top · '+fmt(+r.x.toFixed(2))+', '+fmt(+r.y.toFixed(2)):FACE_NAME[r.at]+' wall · tab '+fmt(r.tabH)+' tall')
        +(e.skipped?' · '+e.why:'')}); }
  const s=B.stds.find(x=>x.id===cid), r=s.r;
  return Object.assign(base,{r, icon:IC.standoff,
    fields:[FB.pat].concat(r.pat==='four'?[{row:[FB.sx,FB.sy]}]:r.pat==='pairX'?[FB.sx]:r.pat==='pairY'?[FB.sy]:[],
      [{row:r.pat==='one'?[FB.px,FB.py]:[FB.ox,FB.oy]},{row:[FB.sod,FB.shd]},FB.sh]),
    summary:s.pts.length+' × Ø'+fmt(r.sod)+' · '+(r.pat==='one'?'at '+fmt(+r.ox.toFixed(2))+', '+fmt(+r.oy.toFixed(2))
      :r.pat==='pairX'?fmt(r.sx)+' apart':r.pat==='pairY'?fmt(r.sy)+' apart':fmt(r.sx)+'×'+fmt(r.sy)+' apart')});
}
function pieceArr(){ return S.app==='gear' ? G.pieces : S.app==='box' ? X.pieces : S.app==='plug' ? [] : S.pieces; }
const ADDERS={nut:()=>addPiece('nut'), washer:()=>addPiece('washer'), gear:addGear,
  cutout:()=>addBoxPiece('cutout'), standoff:()=>addBoxPiece('standoff'), screw:()=>addBoxPiece('screw')};
function syncGearInputs(force){
  const t=gearT(), ids={mod:'gMod', pa:'gPA', helix:'gHelix', bl:'gBl'};
  Object.keys(ids).forEach(k=>{ const el=document.getElementById(ids[k]); if(force||document.activeElement!==el) el.value=fmt(t[k]); });
  document.getElementById('gType').value=t.type;
  document.getElementById('f-gHelix').hidden=t.type==='spur';
}
function setApp(a){
  APPST[S.app]={sel:S.sel, mode:S.mode};
  S.app=a; S.sel=APPST[a].sel; S.mode=APPST[a].mode;
  ['fast','gear','box','plug'].forEach(k=>{ document.getElementById('pane-'+k).hidden = k!==a; });
  document.querySelector('#pane-'+a+' .cards-slot').appendChild(document.getElementById('cards'));
  const pm=document.getElementById('pairMode'); pm.options=a==='plug' ? plugModeOpts() : ARRANGE[a]; pm.value=S.mode;
  if(a==='plug') syncPlugPane();
  document.getElementById('app').value=a;
  bpFocus=null; render._placed=false; renderCards(); render();
}
function hudLabel(){
  if(S.app==='gear') return 'm'+fmt(gearT().mod);
  if(S.app==='box') return fmt(X.b.w)+'×'+fmt(X.b.d)+'×'+fmt(X.b.h);
  if(S.app==='plug'){ const d=plugDef(); return d ? d.name : 'Plugins'; }
  return sizeLabel();
}

/* ---- blueprint drawers for gears and boxes (local frame; buildBlueprint places them) ---- */
function bpGear(p, list, i){
  const v=bpCollector(p.id===S.sel), o=p.o, m=o.mod, r=m*o.teeth/2, ra=r+m, B=k=>fid(p.id,k);
  const hubH=o.hub==='hub'?o.hubH:0, hubR=o.hubD/2, boreR=boreMaxR(o.bore,o.boreD);
  if(bpAxis==='top'){
    v.shapes.push({pts:gearOutline(o.teeth,m,o.pa,o.bl), closed:true});
    v.cuts.push({pts:borePoly(o.bore,o.boreD,48), closed:true});
    v.dashed.push({pts:bpCircle(0,0,r)});
    if(hubH) v.dashed.push({pts:bpCircle(0,0,hubR)});
    v.dimH(-ra,ra,-ra,-44,null);
    v.dimH(-o.boreD/2,o.boreD/2,-ra,-72,B('boreD'));
    if(i>0 && S.mode==='meshed') v.dimH(list[i-1].off[0]-p.off[0],0,ra,44,null);    // centre distance
    const a=0.5, tx=ra*Math.cos(a), ty=ra*Math.sin(a);
    v.note(tx, ty, B('teeth'), 'teeth');
    v.note(r*Math.cos(a+0.25), r*Math.sin(a+0.25), 'gMod', 'module');
    v.note(r*Math.cos(a-0.25), r*Math.sin(a-0.25), 'gPA', 'pressure \u00b0');
    v.note(r*Math.cos(a-0.5), r*Math.sin(a-0.5), 'gBl', 'backlash');
  } else {
    v.shapes.push({pts:[[-ra,0],[ra,0],[ra,o.th],[-ra,o.th]], closed:true});
    if(hubH) v.shapes.push({pts:[[-hubR,o.th],[hubR,o.th],[hubR,o.th+hubH],[-hubR,o.th+hubH]], closed:true});
    [-1,1].forEach(s=>{ v.dashed.push({pts:[[s*boreR,0],[s*boreR,o.th+hubH]]}); v.dashed.push({pts:[[s*r,0],[s*r,o.th]]}); });
    if(o.type!=='spur'){ const sl=o.hand*Math.tan(o.helix*Math.PI/180), n=Math.max(3,Math.round(ra/3));
      for(let k=-n;k<=n;k++){ const x0=k*2*ra/(2*n+1);
        const pts = o.type==='herring' ? [[x0,0],[x0+sl*o.th/2,o.th/2],[x0,o.th]] : [[x0,0],[x0+sl*o.th,o.th]];
        if(pts.every(q=>Math.abs(q[0])<ra)) v.dashed.push({pts}); } }
    if(hubH && o.ss==='hole'){ const zc=o.th+hubH/2, h=o.ssD/2; v.dashed.push({pts:[[boreR,zc-h],[hubR,zc-h],[hubR,zc+h],[boreR,zc+h]], closed:true});
      v.note(hubR, zc, B('ssD'), 'set screw \u00d8'); }
    if(o.type!=='spur') v.note(ra*0.5, o.th*0.5, 'gHelix', 'helix \u00b0');
    v.dimH(-ra,ra,0,-44,null);
    v.dimV(0,o.th,ra,48,B('th'));
    if(hubH){ v.dimH(-hubR,hubR,o.th+hubH,44,B('hubD')); v.dimV(o.th,o.th+hubH,-ra,-48,B('hubH')); }
  }
  return v;
}
/* size + offset dims for a hole in a flat face (lid or floor) centred at (r.u, y) */
function bpFlatCutDims(v,r,y,id){
  const hw=r.shape==='rect'?r.w/2:r.dia/2, hh=r.shape==='rect'?r.h/2:r.dia/2;
  if(r.shape==='rect'){ v.dimH(r.u-hw,r.u+hw,y+hh,30,fid(id,'w')); v.dimV(y-hh,y+hh,r.u+hw,30,fid(id,'h')); }
  else v.dimH(r.u-hw,r.u+hw,y+hh,30,fid(id,'dia'));
  v.offH(0,r.u,y-hh,-30,fid(id,'u'),'offset X');
  v.offV(0,y,r.u-hw,-30,fid(id,'v'),'offset Y');
}
/* tabs and recessed-head bosses under the lid, as axis-aligned boxes in the closed-lid frame */
function lidBlocks(X2){
  const out=[], o=X2.lidO; if(!o) return out;
  (o.tabs||[]).forEach(T=>{ const e=X2.scrs.find(x=>x.id===T.id), fp=e.tab.fp;
    out.push({id:T.id, x0:fp[0], y0:fp[1], x1:fp[2], y1:fp[3], z0:-T.tabH, z1:0, along:T.face==='front'||T.face==='back'?'x':'y'}); });
  if(o.cb && o.cb.zb<0) o.cb.pts.forEach(q=>out.push({x0:q[0]-o.cb.rb, y0:q[1]-o.cb.rb, x1:q[0]+o.cb.rb, y1:q[1]+o.cb.rb, z0:o.cb.zb, z1:0}));
  return out;
}
function bpBox(p){
  const X2=boxAll(), g=X2.g, sel=S.sel, v=bpCollector(true), top=bpAxis==='top', right=bpAxis==='right';
  const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  const on=id=>sel===id;
  if(p.kind==='box'){
    if(!top){
      const H=right?g.B:g.A, h=right?g.b:g.a;
      v.shapes.push({pts:rect(-H,0,H,g.zTop), closed:true});
      v.dashed.push({pts:[[-h,g.wallTop],[-h,g.f],[h,g.f],[h,g.wallTop]]});
      if(g.type==='slide'){ const s=g.g;
        if(right) v.dashed.push({pts:[[-H,g.zg0],[h+s,g.zg0],[h+s,g.zg1],[-H,g.zg1]]});
        else [-1,1].forEach(k=>v.dashed.push({pts:rect(k>0?h:-h-s,g.zg0,k>0?h+s:-h,g.zg1)})); }
      const xs=new Set();
      if(X2.posts.on) X2.posts.pts.forEach(q=>{ const x=right?q[1]:q[0], r=X2.posts.r; if(xs.has(x.toFixed(3))) return; xs.add(x.toFixed(3));
        v.dashed.push({pts:rect(x-r,g.f,x+r,X2.posts.top)}); });
      X2.stds.forEach(s=>s.pts.forEach(q=>{ const x=right?q[1]:q[0], r=s.r.sod/2; v.dashed.push({pts:rect(x-r,g.f,x+r,g.f+s.r.sh)}); }));
      const near=right?'right':'front', far=right?'left':'back';
      X2.cuts.concat(X2.scrs.filter(e=>e.tab).map(e=>({face:e.at, poly:e.hole, id:e.id}))).forEach(c=>{
        if(c.skipped || (c.face!==near && c.face!==far)) return;
        const sgn=c.face===near?1:-1, pts=c.poly.map(q=>[sgn*q[0],q[1]]);
        (c.face===near?v.cuts:v.dashed).push({pts, closed:true});
        if(on(c.id) && c.face===near && c.r){ const r=c.r, cx=sgn*r.u, cy=g.f+r.v;
          if(r.shape!=='rect') v.dimH(cx-r.dia/2,cx+r.dia/2,cy+r.dia/2,30,fid(c.id,'dia'));
          else { v.dimH(cx-r.w/2,cx+r.w/2,cy+r.h/2,30,fid(c.id,'w')); v.dimV(cy-r.h/2,cy+r.h/2,cx+r.w/2,30,fid(c.id,'h')); }
          if(c.cable) v.dimV(cy,g.wallTop,-H,-48,fid(c.id,'cd')); else v.dimV(g.f,cy,-H,-48,fid(c.id,'v'));
          v.offH(0,cx,cy-(r.shape==='rect'?r.h/2:r.dia/2),-30,fid(c.id,'u'),'across'); } });
      X2.scrs.forEach(e=>{ if(!e.tab || e.skipped || !on(e.id) || e.at!==near) return;
        const bb=bbox2(e.hole), x=(bb[0]+bb[2])/2;
        v.offH(0,x,bb[1],-30,fid(e.id,'u'),'along wall'); });
      X2.stds.forEach(s=>{ if(!on(s.id) || !s.pts.length) return; const q=s.pts[0], x=right?q[1]:q[0], r=s.r.sod/2;
        v.dimV(g.f,g.f+s.r.sh,x+r,30,fid(s.id,'sh')); });
      if(on('box')){
        v.dimH(-h,h,g.zTop,44,fid('box',right?'d':'w'));
        v.dimV(g.f,g.f+X2.b.h,H,48,fid('box','h'));
        v.dimV(0,g.f,-H,-48,fid('box','floor'));
        v.dimH(h,H,0,-44,fid('box','wall')); }
    } else {
      v.shapes.push({pts:rrPoly(g.A,g.B,g.ro,g.n), closed:true});
      v.dashed.push({pts:rrPoly(g.a,g.b,g.ri,g.n), closed:true});
      if(g.type==='slide') v.dashed.push({pts:[[-(g.a+g.g),-g.B],[-(g.a+g.g),g.b+g.g],[g.a+g.g,g.b+g.g],[g.a+g.g,-g.B]]});
      if(X2.posts.on) X2.posts.pts.forEach(q=>{ v.shapes.push({pts:bpCircle(q[0],q[1],X2.posts.r,36),closed:true}); v.cuts.push({pts:bpCircle(q[0],q[1],X2.posts.hr,24),closed:true}); });
      X2.stds.forEach(s=>{ s.pts.forEach(q=>{ v.shapes.push({pts:bpCircle(q[0],q[1],s.r.sod/2,36),closed:true}); v.cuts.push({pts:bpCircle(q[0],q[1],s.r.shd/2,24),closed:true}); });
        if(on(s.id)){ const r=s.r, y=r.oy-s.ey/2, x=r.ox+s.ex/2;
          if(s.ex) v.dimH(r.ox-s.ex/2,r.ox+s.ex/2,y,-40,fid(s.id,'sx')); if(s.ey) v.dimV(r.oy-s.ey/2,r.oy+s.ey/2,x,40,fid(s.id,'sy')); } });
      X2.stds.forEach(s=>{ if(!on(s.id) || !s.pts.length) return; const r=s.r, q=s.pts[0], R=r.sod/2;
        v.dimH(q[0]-R,q[0]+R,q[1]+R,30,fid(s.id,'sod'));
        v.note(q[0]+r.shd*0.35,q[1]-r.shd*0.35,fid(s.id,'shd'),'hole \u00d8');
        const one=r.pat==='one';
        v.offH(0,r.ox,r.oy-s.ey/2,-70,fid(s.id,'ox'),one?'position X':'offset X');
        v.offV(0,r.oy,r.ox+s.ex/2,70,fid(s.id,'oy'),one?'position Y':'offset Y'); });
      X2.scrs.forEach(e=>{ if(e.tab || e.skipped || !on(e.id)) return; const r=e.r;
        v.offH(0,r.x,r.y,-40,fid(e.id,'x'),'offset X'); v.offV(0,r.y,r.x,40,fid(e.id,'y'),'offset Y'); });
      X2.cuts.forEach(c=>{ if(c.skipped || c.face!=='bottom') return; v.dashed.push({pts:c.poly, closed:true});
        if(on(c.id)) bpFlatCutDims(v,c.r,c.r.v,c.id); });
      if(on('box')){ v.dimH(-g.a,g.a,-g.B,-44,fid('box','w')); v.dimV(-g.b,g.b,g.A,48,fid('box','d'));
        const k=g.ro*(1-Math.SQRT1_2); v.note(g.A-k,g.B-k,fid('box','rad'),'corner R'); }
    }
  } else if(p.kind==='lid'){
    const o=p.o, flipY=pts=>pts.map(q=>[q[0],-q[1]]);
    if(!top){
      let x0,x1;
      if(o.type==='slide'){ if(right){ x0=-o.y1; x1=-o.y0; } else { x0=-o.hw; x1=o.hw; } }
      else { x0=right?-o.B:-o.A; x1=-x0; }
      v.shapes.push({pts:rect(x0,0,x1,o.lt), closed:true});
      if(o.type==='snap'){ const h=(right?o.b:o.a)-o.clr; v.shapes.push({pts:rect(-h,o.lt-0.01,h,o.lt+o.lipH), closed:true}); }
      (o.tongues||[]).forEach(T=>{ const sg={front:1,back:-1,right:-1,left:1}[T.face];
        if((T.face==='front'||T.face==='back')!==right) v.shapes.push({pts:T.poly.map(q=>[sg*q[0],o.lt-q[1]]), closed:true}); });
      lidBlocks(X2).forEach(k=>{ const h0=right?-k.y1:k.x0, h1=right?-k.y0:k.x1;
        v.shapes.push({pts:rect(h0,o.lt-k.z1,h1,o.lt-k.z0), closed:true});
        if(k.id && on(k.id)){ v.dimV(o.lt,o.lt-k.z0,h1,30,fid(k.id,'tabH'));
          if(k.along===(right?'y':'x')) v.dimH(h0,h1,o.lt-k.z0,30,fid(k.id,'tabW')); } });
      if(on('lid')){ v.dimV(0,o.lt,x1,48,fid('lid','lt')); v.note(x1,o.lt*0.5,fid('lid','clr'),'fit clearance'); }
    } else {
      v.shapes.push({pts:o.type==='slide' ? flipY([[-o.hw,o.y0],[o.hw,o.y0],[o.hw,o.y1],[-o.hw,o.y1]]) : rrPoly(o.A,o.B,o.ro,o.n), closed:true});
      o.holes.forEach(h=>v.cuts.push({pts:flipY(h), closed:true}));
      if(o.cb) o.cb.pts.forEach(q=>{ v.cuts.push({pts:flipY(bpCircle(q[0],q[1],o.cb.rc,36)), closed:true});
        v.dashed.push({pts:flipY(bpCircle(q[0],q[1],o.cb.rh,24)), closed:true}); });
      lidBlocks(X2).forEach(k=>v.dashed.push({pts:flipY(rect(k.x0,k.y0,k.x1,k.y1)), closed:true}));
      X2.cuts.forEach(c=>{ if(!on(c.id) || c.skipped || c.face!=='lid') return; bpFlatCutDims(v,c.r,-c.r.v,c.id); });
      const l=X2.l;
      if(on('lid') && l.vents==='slots'){ const pitch=l.vw+Math.max(1.6,l.vw), xr=(l.vn-1)/2*pitch;
        v.dimH(xr-l.vw/2,xr+l.vw/2,-l.vl/2,-30,fid('lid','vw')); v.dimV(-l.vl/2,l.vl/2,xr+l.vw/2,30,fid('lid','vl'));
        v.note(xr,l.vl*0.25,fid('lid','vn'),'slots'); }
    }
  } else if(p.kind==='bscrew'){
    const o=p.o, hd=p.thumb?o.headDia:o.shd, hh=p.thumb?o.headH:o.shh;
    if(S.mode!=='apart' && p.bpSeat){                      // assembled: draw straight in box coordinates, any direction
      v.abs=true;
      const pr=q=>top?[q[0],q[1]]:right?[q[1],q[2]]:[q[0],q[2]], n=pr(p.n3), sp=pr(p.bpSeat), L=Math.hypot(n[0],n[1]);
      if(L<0.5){ v.shapes.push({pts:bpCircle(sp[0],sp[1],hd/2,36),closed:true});
        v.cuts.push({pts:p.thumb?bpCircle(sp[0],sp[1],o.dia/2,24):bpHexPoly(sp[0],sp[1],o.saf),closed:true}); }
      else { const band=(d0,d1,w)=>{ const ax=n[0]/L, ay=n[1]/L, px=-ay*w, py=ax*w, A=[sp[0]+ax*d0,sp[1]+ay*d0], B=[sp[0]+ax*d1,sp[1]+ay*d1];
          return [[A[0]+px,A[1]+py],[B[0]+px,B[1]+py],[B[0]-px,B[1]-py],[A[0]-px,A[1]-py]]; };
        v.shapes.push({pts:band(-o.len,0,o.dia/2), closed:true}); v.shapes.push({pts:band(0,hh,hd/2), closed:true});
        if(p.thumb && on('lid') && !bpOnce.thumb && Math.abs(n[0])<1e-6){ bpOnce.thumb=1;   // upright thumb screw: head size
          const sg=Math.sign(n[1]), yt=sp[1]+sg*hh;
          v.dimH(sp[0]-hd/2,sp[0]+hd/2,yt,sg*30,fid('lid','thD')); v.dimV(sp[1],yt,sp[0]+hd/2,30,fid('lid','thH')); } }
    } else if(!top){
      if(p.thumb && on('lid') && !bpOnce.thumb){ bpOnce.thumb=1;
        v.dimH(-hd/2,hd/2,0,-30,fid('lid','thD')); v.dimV(0,hh,hd/2,30,fid('lid','thH')); }
      if(p.thumb){ v.shapes.push({pts:rect(-hd/2,0,hd/2,hh), closed:true});
        v.shapes.push({pts:bpThreadEdge(hh,hh+o.len,o.dia,o.pitch,0,o.tipChSize,o.depth,o.angle), closed:true}); }
      else { v.shapes.push({pts:bpThreadEdge(0,o.len,o.dia,o.pitch,o.tipChSize,0,o.depth,o.angle), closed:true});
        v.shapes.push({pts:rect(-hd/2,o.len,hd/2,o.len+hh), closed:true}); }
    } else { v.shapes.push({pts:bpCircle(0,0,hd/2,36),closed:true});
      v.cuts.push({pts:p.thumb?bpCircle(0,0,o.dia/2,24):bpHexPoly(0,0,o.saf),closed:true}); }
  }
  return v;
}

