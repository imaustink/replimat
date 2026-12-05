/* ============================================================
   Project boxes
   Body = floor + four flat wall panels (cutouts are holes in a panel) + corner
   quarter-tubes; a slide lid adds grooved U-shaped layers on top. Lids are built
   closed (z=0 on the box rim) then flipped flat for printing.
   ============================================================ */
const arcN=()=>Math.max(4,Math.round(SEG/16));
/* the region of a convex outline outside the slot x∈[-cx,cx], y<=cy, as convex pieces */
function layerU(mb, RR, cx, cy, z0, z1){
  [clipHalf(RR,1,0,-cx), clipHalf(RR,-1,0,-cx), clipHalf(clipHalf(clipHalf(RR,0,-1,-cy),1,0,cx),-1,0,cx)]
    .forEach(p=>{ if(p.length>=3 && Math.abs(polyArea(p))>1e-4) extrude(mb,p,[],[z0,z1]); });
}
/* triangular bead (45° both sides, prints without support) along a wall */
function beadProfile(z0,bd){ return [[-0.3,z0-0.3],[bd,z0+bd],[-0.3,z0+2*bd+0.3]]; }
/* M2–M4 threads need far fewer facets than the global grid; this keeps a box with four
   printed-thread posts and screws light enough to preview */
function smallThread(fn){ const keep=[SEG,ROWS_PER_PITCH]; SEG=Math.min(SEG,72); ROWS_PER_PITCH=Math.min(ROWS_PER_PITCH,20);
  try{ return fn(); } finally { [SEG,ROWS_PER_PITCH]=keep; } }
function buildBoxScrew(o){ return smallThread(()=>buildShcs(o)); }
function buildBoxBody(o){
  const mb=new MB(), g=o.g, n=g.n, {a,b,t,f,A,B,ro,ri}=g, xf=A-ro, yf=B-ro, cn=Math.max(16,Math.round(SEG/5));
  extrude(mb, rrPoly(A,B,ro,n), o.holes.bottom, [0,f]);
  const z0=f-0.01, z1=g.wallTop;
  const panel=(L,face,w0,w1,map)=>{                       // cable notches bite U-slots out of the top edge
    const out=[[-L,z0],[L,z0],[L,z1]];
    o.notches[face].slice().sort((p,q)=>q.u-p.u).forEach(nt=>{
      out.push([nt.u+nt.r,z1]); for(let k=0;k<=24;k++){ const t=-k*Math.PI/24; out.push([nt.u+nt.r*Math.cos(t), nt.zc+nt.r*Math.sin(t)]); }
      out.push([nt.u-nt.r,z1]); });
    out.push([-L,z1]);
    extrude(mb, cleanLoop(out), o.holes[face], [w0,w1], map); };
  panel(xf,'front',b,B,(u,v,w)=>[u,-w,v]);
  panel(xf,'back', b,B,(u,v,w)=>[-u,w,v]);
  panel(yf,'right',a,A,(u,v,w)=>[w,u,v]);
  panel(yf,'left', a,A,(u,v,w)=>[-w,-u,v]);
  if(ro>0.01) [[1,1],[-1,1],[-1,-1],[1,-1]].forEach(([sx,sy],q)=>{
    const cx=sx*xf, cy=sy*yf, a0=q*Math.PI/2, p=[];
    for(let i=0;i<=n;i++){ const t=a0+Math.PI/2*i/n; p.push([cx+ro*Math.cos(t), cy+ro*Math.sin(t)]); }
    if(ri>0.01) for(let i=n;i>=0;i--){ const t=a0+Math.PI/2*i/n; p.push([cx+ri*Math.cos(t), cy+ri*Math.sin(t)]); }
    else p.push([cx,cy]);
    extrude(mb,p,[],[z0,z1]); });
  if(g.type==='slide'){ const RR=rrPoly(A,B,ro,n);
    layerU(mb,RR,a+g.g,b+g.g,g.zg0-0.01,g.zg1);            // groove the lid slides in
    layerU(mb,RR,a,b,g.zg1,g.zTop); }                      // lip that holds it down
  const P=o.posts;
  if(P.on) P.pts.forEach(([x,y])=>{
    const z1=P.top;                                        // below the rim when a recessed-head boss sits on it
    if(P.type==='thread'){                                 // thread only where the screw reaches; plain bore below
      const zt=z1-P.nut.nutTh;
      if(zt>z0+0.2) extrude(mb, circlePoly(x,y,P.r,cn), [circlePoly(x,y,P.d/2+P.nut.clr,cn)], [z0,zt+0.01]);
      mbAppend(mb, smallThread(()=>buildNut(P.nut)), x, y, Math.max(z0,zt)); }
    else extrude(mb, circlePoly(x,y,P.r,cn), [circlePoly(x,y,P.hr,cn)], [z0,z1]); });
  o.stds.forEach(s=>s.pts.forEach(([x,y])=>extrude(mb, circlePoly(x,y,s.r,cn), [circlePoly(x,y,s.hr,cn)], [z0,f+s.h])));
  if(g.type==='snap'){ const bd=g.bead, prof=beadProfile(g.zTop-g.lipH+1.6+0.3,bd), hx=0.6*(a-ri), hy=0.6*(b-ri);
    extrude(mb,prof,[],[-hx,hx],(w,z,u)=>[u,-b+w,z]);
    extrude(mb,prof,[],[-hx,hx],(w,z,u)=>[-u,b-w,z]);
    extrude(mb,prof,[],[-hy,hy],(w,z,u)=>[a-w,u,z]);
    extrude(mb,prof,[],[-hy,hy],(w,z,u)=>[-a+w,-u,z]); }
  return mb;
}
/* side-screw tab frame: s along the wall (same as a cutout's "across"), z up, w = −distance in from the inner wall */
const TAB_MAP={front:(a,b)=>(s,z,w)=>[s,-b-w,z], back:(a,b)=>(s,z,w)=>[-s,b+w,z],
               right:(a,b)=>(s,z,w)=>[a+w,s,z], left:(a,b)=>(s,z,w)=>[-a-w,-s,z]};
function buildLid(o){
  const mb=new MB(), n=o.n, cn=o.cn;
  const plate=(holes,z0,z1)=> o.type==='slide' ? extrude(mb, [[-o.hw,o.y0],[o.hw,o.y0],[o.hw,o.y1],[-o.hw,o.y1]], holes, [z0,z1])
                                              : extrude(mb, rrPoly(o.A,o.B,o.ro,n), holes, [z0,z1]);
  const cb=o.cb;
  if(!cb) plate(o.holes,0,o.lt);
  else {                                                   // recessed heads: counterbore, plus a boss below when the lid is thinner than the head
    const C=r=>cb.pts.map(q=>circlePoly(q[0],q[1],r,cn));
    plate(o.holes.concat(C(cb.rc)), Math.max(0,cb.zs), o.lt);
    if(cb.zs>0) plate(o.holes.concat(C(cb.rh)), 0, cb.zs+0.01);
    cb.pts.forEach(q=>{
      if(cb.zs<0) extrude(mb, circlePoly(q[0],q[1],cb.rb,cn), [circlePoly(q[0],q[1],cb.rc,cn)], [cb.zs,0.01]);
      if(cb.zb<0) extrude(mb, circlePoly(q[0],q[1],cb.rb,cn), [circlePoly(q[0],q[1],cb.rh,cn)], [cb.zb,Math.min(cb.zs,0)+0.01]); });
  }
  (o.tongues||[]).forEach(T=>extrude(mb, T.poly, [], [0,o.t], TAB_MAP[T.face](o.a,o.b)));   // fills a cable slot from above
  (o.tabs||[]).forEach(T=>{                                // tabs hang inside a wall; a side screw goes through the wall into them
    const map=TAB_MAP[T.face](o.a,o.b), zc=-T.tabH/2, w0=-(o.clr+T.tt);
    extrude(mb, rectPoly(T.u,(0.01-T.tabH)/2,T.tw,T.tabH+0.01), [circlePoly(T.u,zc,T.rT,cn)], [w0,-o.clr], map);
    if(T.nut){ const src=smallThread(()=>buildNut(T.nut)).p;
      for(let i=0;i<src.length;i+=3){ const q=map(T.u+src[i], zc+src[i+1], w0+0.01+src[i+2]); mb.p.push(q[0],q[1],q[2]); } }
  });
  if(o.type==='snap'){
    const c=o.clr, w=o.lipW, ox=o.a-c, oy=o.b-c, r0=Math.max(0,o.ri-c);
    extrude(mb, rrPoly(ox,oy,r0,n), [rrPoly(ox-w,oy-w,Math.max(0,r0-w),n)], [-o.lipH,0.01]);
    const prof=beadProfile(-o.lipH+0.3,o.bead), hx=0.6*(ox-r0), hy=0.6*(oy-r0);
    extrude(mb,prof,[],[-hx,hx],(w,z,u)=>[-u,-oy-w,z]);
    extrude(mb,prof,[],[-hx,hx],(w,z,u)=>[u,oy+w,z]);
    extrude(mb,prof,[],[-hy,hy],(w,z,u)=>[ox+w,-u,z]);
    extrude(mb,prof,[],[-hy,hy],(w,z,u)=>[-ox-w,u,z]);
  }
  const p=mb.p; for(let i=0;i<p.length;i+=3){ p[i+1]=-p[i+1]; p[i+2]=o.lt-p[i+2]; }   // flip: plate on the bed
  return mb;
}

