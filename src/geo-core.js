/* geometry core — pure functions, also loaded into the plugin sandbox worker */
"use strict";
const C30=Math.cos(Math.PI/6);
/* ============================================================
   Fastener Forge — procedural threaded-geometry STL generator
   Coordinate convention: part is built along +Z, then centred.
   All geometry is emitted as triangle soup (manifold solids,
   unioned by the slicer where parts overlap).
   ============================================================ */

/* ---------- standard metric reference table (approx. ISO) ---------- */
const PRESETS = {
  'M2'  :{d:2,   p:0.40, af:4,   hb:1.4, nt:1.6, shd:3.8, shh:2,  saf:1.5, wo:5,  wi:2.4, wt:0.3},
  'M2.5':{d:2.5, p:0.45, af:5,   hb:1.7, nt:2.0, shd:4.5, shh:2.5,saf:2,   wo:6,  wi:2.9, wt:0.5},
  'M3'  :{d:3,   p:0.50, af:5.5, hb:2.0, nt:2.4, shd:5.5, shh:3,  saf:2.5, wo:7,  wi:3.2, wt:0.5},
  'M4'  :{d:4,   p:0.70, af:7,   hb:2.8, nt:3.2, shd:7,   shh:4,  saf:3,   wo:9,  wi:4.3, wt:0.8},
  'M5'  :{d:5,   p:0.80, af:8,   hb:3.5, nt:4.7, shd:8.5, shh:5,  saf:4,   wo:10, wi:5.3, wt:1.0},
  'M6'  :{d:6,   p:1.00, af:10,  hb:4.0, nt:5.2, shd:10,  shh:6,  saf:5,   wo:12, wi:6.4, wt:1.6},
  'M8'  :{d:8,   p:1.25, af:13,  hb:5.3, nt:6.8, shd:13,  shh:8,  saf:6,   wo:16, wi:8.4, wt:1.6},
  'M10' :{d:10,  p:1.50, af:17,  hb:6.4, nt:8.4, shd:16,  shh:10, saf:8,   wo:20, wi:10.5,wt:2.0},
  'M12' :{d:12,  p:1.75, af:19,  hb:7.5, nt:10.8,shd:18,  shh:12, saf:10,  wo:24, wi:13,  wt:2.5}
};
let SEG = 120;              // angular divisions (÷12 so hex corners land exactly)
let ROWS_PER_PITCH = 22;    // helical resolution along the axis
let DOME_BANDS = 28;        // latitude bands on a dome head
function applyRes(v){
  if(v==='draft'){      SEG=72;  ROWS_PER_PITCH=14; DOME_BANDS=16; }
  else if(v==='high'){  SEG=180; ROWS_PER_PITCH=32; DOME_BANDS=40; }
  else if(v==='ultra'){ SEG=240; ROWS_PER_PITCH=48; DOME_BANDS=56; }
  else if(v==='max'){   SEG=360; ROWS_PER_PITCH=72; DOME_BANDS=80; }
  else {                SEG=120; ROWS_PER_PITCH=22; DOME_BANDS=28; } // standard
}


/* ---------- thread profile across one pitch ----------
   phase 0→1 : rising flank (a) · crest flat (c) · falling flank (a) · root flat (rest).
   Depth and flank angle are independent: the flank's axial width is depth·tan(flank),
   and whatever is left of the pitch becomes the flats, split crest:root = 1:2 as in ISO.
   The flank angle is each side's slope (ISO: 30°, i.e. 60° included); 45° is the
   classic support-free printing angle. ISO 30° at depth 5/8·H gives a = 5/16, c = 1/8, root = 1/4. */
/* nut chamfer: any mix of faces (top/bottom) and edges (outer/inner); stored as 'top,bottom,outer,inner' */
const NUT_CH_KEYS=['top','bottom','outer','inner'];
function chSet(v){ const s=new Set(String(v||'').split(',')); const r={}; NUT_CH_KEYS.forEach(k=>r[k]=s.has(k)); return r; }
function chActive(v){ const c=chSet(v); return (c.top||c.bottom) && (c.outer||c.inner); }   // needs a face and an edge
function threadFlanks(P, depth, flank){
  const a=Math.min(0.475, Math.max(0.01, depth*Math.tan((flank||30)*Math.PI/180)/P));
  return {a, c:(1-2*a)/3};
}
function profile(p, f){
  if(p<f.a) return p/f.a;
  if(p<f.a+f.c) return 1;
  if(p<2*f.a+f.c) return 1-(p-f.a-f.c)/f.a;
  return 0;
}
function hexR(theta, af){           // radius to a hexagon boundary (flats centred on 0°/60°…)
  const a=af/2, s=Math.PI/3;
  const m=theta - s*Math.round(theta/s);
  return a/Math.cos(m);
}

/* ---------- mesh builder (flat triangle list) ---------- */
function MB(){ this.p=[]; }
MB.prototype.tri=function(a,b,c){ const p=this.p;
  p.push(a[0],a[1],a[2], b[0],b[1],b[2], c[0],c[1],c[2]); };
MB.prototype.quad=function(a,b,c,d){ this.tri(a,b,c); this.tri(a,c,d); };

/* threaded solid cylinder, zBase..zBase+L, caps closed */
/* External thread is always built at true nominal size (no clearance).
   Clearance is applied only to the internal thread of the nut. */
/* ISO basic external thread depth: 5/8 of the fundamental triangle height H = P·√3/2 */
function isoDepth(P){ return 0.625*P*Math.sqrt(3)/2; }
/* chLo / chHi: 45° chamfer (mm, radial = axial) at the z=0 / z=L end */
function addThread(mb, D, P, L, lh, zBase, depth, angle, chLo, chHi){
  depth = depth>0 ? depth : isoDepth(P);
  const fl=threadFlanks(P, depth, angle);
  let majorR=D/2, minorR=D/2-depth;
  if(minorR<0.25) minorR=0.25;
  const rows=Math.max(2, Math.ceil((L/P)*ROWS_PER_PITCH));
  const dz=L/rows, dir=lh?-1:1, grid=[];
  for(let r=0;r<=rows;r++){
    const z=r*dz, loop=[];
    for(let i=0;i<SEG;i++){
      const t=i/SEG*2*Math.PI;
      let ph=z/P - dir*t/(2*Math.PI); ph-=Math.floor(ph);
      let rad=minorR+(majorR-minorR)*profile(ph,fl);
      if(chLo>0) rad=Math.min(rad, majorR-chLo+z);
      if(chHi>0) rad=Math.min(rad, majorR-chHi+(L-z));
      loop.push([rad*Math.cos(t), rad*Math.sin(t), z+zBase]);
    }
    grid.push(loop);
  }
  for(let r=0;r<rows;r++)for(let i=0;i<SEG;i++){
    const j=(i+1)%SEG;
    mb.quad(grid[r][i],grid[r][j],grid[r+1][j],grid[r+1][i]); // outward
  }
  capFan(mb, grid[0],    [0,0,zBase],   false);  // bottom (−z)
  capFan(mb, grid[rows], [0,0,zBase+L], true);    // top (+z)
}
/* fan cap: up=true → normal +z, up=false → normal −z */
function capFan(mb, loop, c, up){
  for(let i=0;i<loop.length;i++){
    const j=(i+1)%loop.length;
    if(up) mb.tri(c, loop[i], loop[j]); else mb.tri(c, loop[j], loop[i]);
  }
}

/* z rows for a wall: the base rows plus a fine band through each 45° chamfer.
   A diamond knurl repeats every 1/k along z; rows every 1/(4k) (with the ring's 4 samples
   per ridge) land exactly on its peaks and valleys, so every diamond is drawn the same. */
function chamferRows(z0, z1, n, chB, chT, step){
  const zs=[]; for(let r=0;r<=n;r++) zs.push(z0+(z1-z0)*r/n);
  if(step>0) for(let z=z0+step; z<z1; z+=step) zs.push(z);      // e.g. diamond knurl peaks
  for(let k=1;k<=12;k++){ if(chB>0) zs.push(z0+chB*k/12); if(chT>0) zs.push(z1-chT*k/12); }
  return [...new Set(zs.map(z=>+z.toFixed(6)))].sort((a,b)=>a-b);
}
/* solid hex prism, z0..z1; chB/chT trim the corners at 45° on the bottom/top face */
function addHexPrism(mb, af, z0, z1, chB, chT){
  const Rc=af/2/Math.cos(Math.PI/6), rings=chamferRows(z0,z1,1,chB,chT).map(z=>{ const l=[];
    for(let i=0;i<SEG;i++){ const t=i/SEG*2*Math.PI; let r=hexR(t,af);
      if(chB>0) r=Math.min(r, Rc-chB+(z-z0)); if(chT>0) r=Math.min(r, Rc-chT+(z1-z));
      l.push([r*Math.cos(t),r*Math.sin(t),z]); }
    return l; });
  for(let k=0;k<rings.length-1;k++) for(let i=0;i<SEG;i++){ const j=(i+1)%SEG;
    mb.quad(rings[k][i],rings[k][j],rings[k+1][j],rings[k+1][i]); }
  capFan(mb, rings[rings.length-1], [0,0,z1], true);
  capFan(mb, rings[0], [0,0,z0], false);
}

/* ---------- round heads & knurling ---------- */
function triW(x){ const f=x-Math.floor(x); return 1-Math.abs(2*f-1); } // triangle wave 0..1

/* cylindrical wall from z0..z1, optionally knurled; returns top/bottom loops */
function addKnurlWall(mb, R, z0, z1, knurl, depth, angle, lines, chB, chT){
  const h=z1-z0, circ=2*Math.PI*R;
  const n=(knurl==='straight' && lines>0) ? Math.max(4, Math.round(lines))
                                          : Math.max(8, Math.round(circ/1.4)); // ridges around the circumference
  const amp=Math.max(0.02, Math.min(depth||0.3, R*0.45)); // knurl depth
  const flat=(!knurl || knurl==='none');
  const segK=flat?SEG:n*4*Math.max(1,Math.round(SEG/(n*4)));   // whole samples per ridge, at least ~SEG
  const rows=1;
  const k=(n*Math.tan((angle||45)*Math.PI/180))/circ; // diagonal slope from the angle
  const radAt=(t,z)=>{
    let r=R;
    if(!flat){ const u=t/(2*Math.PI), zz=z-z0;
      const b = knurl==='straight' ? triW(n*u) : triW(n*u-k*zz)*triW(n*u+k*zz); // diamond = crossed
      r=R-amp+amp*b; }
    if(chB>0) r=Math.min(r, R-chB+(z-z0)); if(chT>0) r=Math.min(r, R-chT+(z1-z));   // 45° edge chamfers
    return r;
  };
  const ring=(z)=>{ const l=[]; for(let i=0;i<segK;i++){ const t=i/segK*2*Math.PI, r=radAt(t,z);
    l.push([r*Math.cos(t),r*Math.sin(t),z]); } return l; };
  const zl=chamferRows(z0,z1,rows,chB,chT, knurl==='diamond' ? 1/(4*k) : 0);
  let prev=ring(zl[0]); const bot=prev;
  for(let rr=1;rr<zl.length;rr++){ const cur=ring(zl[rr]);
    for(let i=0;i<segK;i++){ const j=(i+1)%segK; mb.quad(prev[i],prev[j],cur[j],cur[i]); } prev=cur; }
  return {bot, top:prev};
}

/* flat-topped cylindrical head */
function addCylHead(mb, R, h, knurl, depth, angle, lines, chB, chT){
  const w=addKnurlWall(mb,R,0,h,knurl,depth,angle,lines,chB,chT);
  capFan(mb,w.bot,[0,0,0],false);
  capFan(mb,w.top,[0,0,h],true);
}

/* domed (button) head: rounded cap bulges DOWN (apex at z=0), flat bearing
   face + optional knurled collar on top at z=h where the shank attaches. */
function addDomeHead(mb, R, h, knurl, depth, angle, lines, chT){
  let domeRise=Math.min(R, h*0.6), collarH=h-domeRise;
  if(collarH<0.2){ collarH=0; domeRise=h; }
  let equator;                                        // ring at z=domeRise, radius ~R
  if(collarH>0){
    const w=addKnurlWall(mb,R,domeRise,h,knurl,depth,angle,lines,0,chT); // collar [domeRise..h]
    capFan(mb,w.top,[0,0,h],true);                    // flat top (shank side)
    equator=w.bot;                                    // collar bottom = dome rim
  } else {
    equator=[]; for(let i=0;i<SEG;i++){ const t=i/SEG*2*Math.PI;
      equator.push([R*Math.cos(t),R*Math.sin(t),domeRise]); }
    capFan(mb,equator,[0,0,domeRise],true);           // flat top (shank side)
  }
  const cnt=equator.length, M=DOME_BANDS; let prev=equator;
  for(let k=1;k<=M;k++){
    const frac=k/M, ang=(1-frac)*Math.PI/2;           // pi/2 at rim -> 0 at apex
    const rr=R*Math.sin(ang), zz=domeRise*(1-Math.cos(ang)); // R->0 , domeRise->0
    if(k<M){ const r2=[]; for(let i=0;i<cnt;i++){ const t=i/cnt*2*Math.PI; r2.push([rr*Math.cos(t),rr*Math.sin(t),zz]); }
      for(let i=0;i<cnt;i++){ const j=(i+1)%cnt; mb.quad(prev[j],prev[i],r2[i],r2[j]); } prev=r2; }   // wound outward (down/out)
    else { const apex=[0,0,0]; for(let i=0;i<cnt;i++){ const j=(i+1)%cnt; mb.tri(prev[j],prev[i],apex); } }
  }
}

/* countersunk (flat) head: wide flat bearing face at the bottom,
   cone narrows upward to the shank diameter (rNarrow) at the top. */
function addCountersunkHead(mb, R, h, rNarrow){
  const top=[],bot=[];
  for(let i=0;i<SEG;i++){ const t=i/SEG*2*Math.PI;
    top.push([rNarrow*Math.cos(t),rNarrow*Math.sin(t),h]); bot.push([R*Math.cos(t),R*Math.sin(t),0]); }
  for(let i=0;i<SEG;i++){ const j=(i+1)%SEG; mb.quad(bot[i],bot[j],top[j],top[i]); }
  capFan(mb,top,[0,0,h],true);
  capFan(mb,bot,[0,0,0],false);
}

/* plain cylinder wall (no caps) returns top/bottom loops */
function cylLoops(r, z0, z1){
  const bot=[],top=[];
  for(let i=0;i<SEG;i++){ const t=i/SEG*2*Math.PI;
    bot.push([r*Math.cos(t),r*Math.sin(t),z0]); top.push([r*Math.cos(t),r*Math.sin(t),z1]); }
  return {bot,top};
}

/* ---------- tube / washer (annular prism with round hole) ---------- */
function buildWasher(o){
  const mb=new MB(), oR=o.wo/2, iR=o.wi/2, th=o.wt;
  const out=cylLoops(oR,0,th), inn=cylLoops(iR,0,th);
  for(let i=0;i<SEG;i++){ const j=(i+1)%SEG;
    mb.quad(out.bot[i],out.bot[j],out.top[j],out.top[i]);        // outer wall out
    mb.quad(inn.bot[j],inn.bot[i],inn.top[i],inn.top[j]);        // inner wall in
    mb.quad(out.top[i],out.top[j],inn.top[j],inn.top[i]);        // top ring
    mb.quad(out.bot[j],out.bot[i],inn.bot[i],inn.bot[j]);        // bottom ring
  }
  return mb;
}

/* ---------- nut: internal thread + hex OR knurled round body ---------- */
function buildNut(o){
  const mb=new MB(), D=o.dia, P=o.pitch, th=o.nutTh, af=o.nutAF, clr=o.clr, lh=o.hand==='l';
  const hexMode=(o.nutBody!=='round');
  const knurl=hexMode ? 'none' : (o.nutKnurl||'none');
  const depth=o.depth>0?o.depth:isoDepth(P), fl=threadFlanks(P, depth, o.angle);
  const outerR=D/2+clr, innerR=D/2-depth+clr;                // internal thread radii
  // round body circumscribes the hex so a knurled nut is no smaller than its hex form
  const Rout = hexMode ? (af/2)/Math.cos(Math.PI/6) : af/2;  // round: 'af' is the true outer Ø
  const nK=(knurl==='straight' && o.nutKnurlLines>0) ? Math.max(4, Math.round(o.nutKnurlLines))
                                                     : Math.max(8, Math.round(2*Math.PI*Rout/1.4));
  // knurl valleys must stay outside the thread bore (keep >=0.3mm wall over the crest)
  const amp=Math.max(0.02, Math.min(o.nutKnurlDepth||0.3, Rout*0.45, Math.max(0.02, Rout-outerR-0.3)));
  const circ=2*Math.PI*Rout, kk=(nK*Math.tan((o.nutKnurlAngle||45)*Math.PI/180))/circ;
  const seg = (hexMode||knurl==='none') ? SEG : nK*4*Math.max(1,Math.round(SEG/(nK*4)));   // shared count so rings line up
  const outerRad=(t,z)=>{
    if(hexMode) return hexR(t,af);
    if(knurl==='none') return Rout;                 // smooth round body
    const u=t/(2*Math.PI);
    const b = knurl==='straight' ? triW(nK*u) : triW(nK*u-kk*z)*triW(nK*u+kk*z);
    return Rout-amp+amp*b;
  };
  const dir=lh?-1:1;
  // 45° chamfers on the chosen faces: trim the outer edge and/or countersink the bore
  const cs=chSet(o.nutCh), chB=cs.bottom&&(cs.outer||cs.inner), chT=cs.top&&(cs.outer||cs.inner);
  const ch=(chB||chT) ? Math.max(0.05, Math.min(o.nutChSize||0.5, th*(chB&&chT?0.45:0.9),
                                               ((hexMode?af/2:Rout-amp)-outerR)*0.45)) : 0;
  const outerCh=(r,z)=>{ if(!cs.outer) return r; if(chB) r=Math.min(r, Rout-ch+z); if(chT) r=Math.min(r, Rout-ch+(th-z)); return r; };
  const boreCh=(r,z)=>{ if(!cs.inner) return r; if(chB) r=Math.max(r, outerR+ch-z); if(chT) r=Math.max(r, outerR+ch-(th-z)); return r; };
  // internal thread
  const rows=Math.max(2, Math.ceil((th/P)*ROWS_PER_PITCH)), dz=th/rows, inner=[];
  for(let r=0;r<=rows;r++){ const z=r*dz, loop=[];
    for(let i=0;i<seg;i++){ const t=i/seg*2*Math.PI; let ph=z/P-dir*t/(2*Math.PI); ph-=Math.floor(ph);
      const rad=boreCh(outerR-(outerR-innerR)*profile(ph,fl), z); loop.push([rad*Math.cos(t),rad*Math.sin(t),z]); }
    inner.push(loop); }
  for(let r=0;r<rows;r++)for(let i=0;i<seg;i++){ const j=(i+1)%seg;
    mb.quad(inner[r][i],inner[r+1][i],inner[r+1][j],inner[r][j]); } // inward
  // outer body
  const zl=chamferRows(0, th, 1, cs.outer&&chB?ch:0, cs.outer&&chT?ch:0, knurl==='diamond' ? 1/(4*kk) : 0);
  const oRows=zl.length-1, og=[];
  zl.forEach(z=>{ const loop=[];
    for(let i=0;i<seg;i++){ const t=i/seg*2*Math.PI, rr=outerCh(outerRad(t,z), z);
      loop.push([rr*Math.cos(t),rr*Math.sin(t),z]); }
    og.push(loop); });
  for(let r=0;r<oRows;r++)for(let i=0;i<seg;i++){ const j=(i+1)%seg;
    mb.quad(og[r][i],og[r][j],og[r+1][j],og[r+1][i]); }            // outward
  // top & bottom rings tie outer body to the thread bore
  const ot=og[oRows], ob=og[0];
  for(let i=0;i<seg;i++){ const j=(i+1)%seg;
    mb.quad(ot[i],ot[j],inner[rows][j],inner[rows][i]);
    mb.quad(ob[j],ob[i],inner[0][i],inner[0][j]);
  }
  return mb;
}

/* ---------- bolt (selectable head + threaded shank) ---------- */
function buildBolt(o){
  const mb=new MB(), style=o.headStyle||'hex', hh=o.headH;
  const hc=o.headCh||'none', hB=(hc==='bottom'||hc==='both')?o.headChSize:0, hT=(hc==='top'||hc==='both')?o.headChSize:0;
  if(style==='hex')        addHexPrism(mb, o.headAF, 0, hh, hB, hT);
  else if(style==='dome')  addDomeHead(mb, o.headDia/2, hh, o.knurl, o.knurlDepth, o.knurlAngle, o.knurlLines, hT);
  else if(style==='cyl')   addCylHead(mb, o.headDia/2, hh, o.knurl, o.knurlDepth, o.knurlAngle, o.knurlLines, hB, hT);
  else if(style==='csk')   addCountersunkHead(mb, o.headDia/2, hh, o.dia/2*0.95);
  addThread(mb, o.dia, o.pitch, o.len, o.hand==='l', hh-0.01, o.depth, o.angle, 0, o.tipCh!=='none'?o.tipChSize:0);
  return mb;
}

/* ---------- threaded rod ---------- */
function buildRod(o){
  const mb=new MB();
  const c=o.tipCh!=='none'?o.tipChSize:0;
  addThread(mb, o.dia, o.pitch, o.len, o.hand==='l', 0, o.depth, o.angle, o.tipCh==='both'?c:0, c);
  return mb;
}

/* ---------- socket head cap screw ---------- */
function buildShcs(o){
  const mb=new MB();
  const L=o.len, hr=o.shd/2, hh=o.shh, saf=o.saf, sd=Math.min(o.sd, hh-0.4);
  const z0=L, z1=L+hh;                    // head band
  // threaded shank
  addThread(mb, o.dia, o.pitch, L+0.01, o.hand==='l', 0, o.depth, o.angle, o.tipCh!=='none'?o.tipChSize:0, 0);
  // head outer wall
  const w=cylLoops(hr, z0, z1);
  for(let i=0;i<SEG;i++){ const j=(i+1)%SEG; mb.quad(w.bot[i],w.bot[j],w.top[j],w.top[i]); }
  // head bottom disk (shank passes through, union)
  capFan(mb, w.bot, [0,0,z0], false);
  // socket (hex blind hole from the top)
  const sfloor=z1-sd;
  const so=[], sf=[];
  for(let i=0;i<SEG;i++){ const t=i/SEG*2*Math.PI, r=hexR(t,saf);
    so.push([r*Math.cos(t),r*Math.sin(t),z1]); sf.push([r*Math.cos(t),r*Math.sin(t),sfloor]); }
  for(let i=0;i<SEG;i++){ const j=(i+1)%SEG;
    mb.quad(so[j],sf[j],sf[i],so[i]);                 // socket wall (faces into the socket)
    mb.quad(w.top[i],w.top[j],so[j],so[i]);           // top ring: head rim → socket mouth
  }
  capFan(mb, sf, [0,0,sfloor], true);                 // socket floor (+z, facing up into hole)
  return mb;
}

const BUILDERS={hexbolt:buildBolt, hexnut:buildNut, washer:buildWasher, rod:buildRod, shcs:buildShcs};

/* ---------- binary STL ---------- */
function stlBuffer(pos){
  const nt=pos.length/9, buf=new ArrayBuffer(84+nt*50), dv=new DataView(buf);
  dv.setUint32(80, nt, true); let o=84;
  for(let i=0;i<pos.length;i+=9){
    const ax=pos[i],ay=pos[i+1],az=pos[i+2],bx=pos[i+3],by=pos[i+4],bz=pos[i+5],cx=pos[i+6],cy=pos[i+7],cz=pos[i+8];
    const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const L=Math.hypot(nx,ny,nz)||1; nx/=L;ny/=L;nz/=L;
    dv.setFloat32(o,nx,true);dv.setFloat32(o+4,ny,true);dv.setFloat32(o+8,nz,true);
    dv.setFloat32(o+12,ax,true);dv.setFloat32(o+16,ay,true);dv.setFloat32(o+20,az,true);
    dv.setFloat32(o+24,bx,true);dv.setFloat32(o+28,by,true);dv.setFloat32(o+32,bz,true);
    dv.setFloat32(o+36,cx,true);dv.setFloat32(o+40,cy,true);dv.setFloat32(o+44,cz,true);
    dv.setUint16(o+48,0,true); o+=50;
  }
  return buf;
}


/* ============================================================
   2D outlines → solids (shared by gears and boxes)
   Outlines are plain [x,y] arrays. extrude() sweeps an outline (plus holes)
   through a list of levels. map(x,y,level) places a level in 3D and must be a
   proper rotation so faces keep their outward winding; loopXY(loop,x,y,level)
   may move a loop per level (gear twist). Caps are triangulated from each
   end level's own outline, so a twisted loop still caps cleanly.
   ============================================================ */
const clampv=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
function polyArea(p){ let s=0; for(let i=0;i<p.length;i++){ const a=p[i], b=p[(i+1)%p.length]; s+=a[0]*b[1]-b[0]*a[1]; } return s/2; }
function bbox2(p){ let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; p.forEach(q=>{ x0=Math.min(x0,q[0]); y0=Math.min(y0,q[1]); x1=Math.max(x1,q[0]); y1=Math.max(y1,q[1]); }); return [x0,y0,x1,y1]; }
function circlePoly(cx,cy,r,n){ const p=[]; for(let i=0;i<n;i++){ const a=2*Math.PI*i/n; p.push([cx+r*Math.cos(a), cy+r*Math.sin(a)]); } return p; }
function rectPoly(cx,cy,w,h){ return [[cx-w/2,cy-h/2],[cx+w/2,cy-h/2],[cx+w/2,cy+h/2],[cx-w/2,cy+h/2]]; }
function rrPoly(hx,hy,r,n){                                   // rounded rectangle from half-sizes, CCW
  r=Math.max(0,Math.min(r,hx-0.005,hy-0.005));
  if(r<0.01) return rectPoly(0,0,2*hx,2*hy);
  const pts=[];
  [[hx-r,-hy+r,-Math.PI/2],[hx-r,hy-r,0],[-hx+r,hy-r,Math.PI/2],[-hx+r,-hy+r,Math.PI]].forEach(([cx,cy,a0])=>{
    for(let i=0;i<=n;i++){ const a=a0+Math.PI/2*i/n; pts.push([cx+r*Math.cos(a), cy+r*Math.sin(a)]); } });
  return pts;
}
function slotPoly(cx,cy,w,l,n){                               // stadium: w wide (x), l long (y)
  const r=w/2, hl=l/2-r; if(hl<1e-3) return circlePoly(cx,cy,r,2*n);
  const p=[];
  for(let i=0;i<=n;i++){ const a=Math.PI+Math.PI*i/n; p.push([cx+r*Math.cos(a), cy-hl+r*Math.sin(a)]); }
  for(let i=0;i<=n;i++){ const a=Math.PI*i/n; p.push([cx+r*Math.cos(a), cy+hl+r*Math.sin(a)]); }
  return p;
}
/* keep the side nx·x+ny·y <= c of a convex polygon */
function clipHalf(poly,nx,ny,c){
  const out=[], n=poly.length;
  for(let i=0;i<n;i++){ const P=poly[i], Q=poly[(i+1)%n], dp=nx*P[0]+ny*P[1]-c, dq=nx*Q[0]+ny*Q[1]-c;
    if(dp<=0) out.push(P);
    if((dp<0&&dq>0)||(dp>0&&dq<0)){ const t=dp/(dp-dq); out.push([P[0]+t*(Q[0]-P[0]), P[1]+t*(Q[1]-P[1])]); } }
  return cleanLoop(out);
}
/* drop repeated and collinear points: the triangulator skips them, which would leave cracks */
function cleanLoop(p){
  let q=p.filter((a,i)=>{ const b=p[(i+1)%p.length]; return Math.hypot(a[0]-b[0],a[1]-b[1])>1e-7; });
  for(let changed=true; changed && q.length>3;){ changed=false;
    for(let i=0;i<q.length;i++){ const a=q[(i+q.length-1)%q.length], b=q[i], c=q[(i+1)%q.length];
      if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<1e-10){ q.splice(i,1); changed=true; break; } } }
  return q;
}
/* distance from the origin to a star-shaped outline along angle t */
function rayPoly(poly,t){
  const dx=Math.cos(t), dy=Math.sin(t); let best=0;
  for(let i=0;i<poly.length;i++){ const P=poly[i], Q=poly[(i+1)%poly.length], ex=Q[0]-P[0], ey=Q[1]-P[1];
    const den=dx*ey-dy*ex; if(Math.abs(den)<1e-12) continue;
    const lam=(P[0]*ey-P[1]*ex)/den, s=(P[0]*dy-P[1]*dx)/den;
    if(s>=-1e-9 && s<=1+1e-9 && lam>best) best=lam; }
  return best;
}
function extrude(mb, outer, holes, levels, map, loopXY){
  map=map||((x,y,z)=>[x,y,z]);
  const fix=(l,ccw)=>{ l=cleanLoop(l); return (polyArea(l)>0)===ccw ? l : l.slice().reverse(); };
  const loops=[fix(outer,true)].concat((holes||[]).map(h=>fix(h,false)));
  const rows=levels.map(z=>{
    const L2=loops.map((l,li)=>loopXY ? l.map(p=>loopXY(li,p[0],p[1],z)) : l);
    return {L2, L3:L2.map(l=>l.map(p=>map(p[0],p[1],z)))};
  });
  for(let r=0;r<rows.length-1;r++) loops.forEach((l,li)=>{
    const A=rows[r].L3[li], B=rows[r+1].L3[li], n=l.length;
    for(let i=0;i<n;i++){ const j=(i+1)%n; mb.quad(A[i],A[j],B[j],B[i]); } });
  const cap=(row,up)=>{
    const V=row.L2, flat=[].concat(...V), P3=[].concat(...row.L3), v2=l=>l.map(p=>new THREE.Vector2(p[0],p[1]));
    THREE.ShapeUtils.triangulateShape(v2(V[0]), V.slice(1).map(v2)).forEach(([a,b,c])=>{
      const pa=flat[a], pb=flat[b], pc=flat[c];
      const ccw=(pb[0]-pa[0])*(pc[1]-pa[1])-(pb[1]-pa[1])*(pc[0]-pa[0])>0;
      if(ccw===up) mb.tri(P3[a],P3[b],P3[c]); else mb.tri(P3[a],P3[c],P3[b]); });
  };
  cap(rows[0],false); cap(rows[rows.length-1],true);
}
/* quad facing roughly along n (winding picked from the diagonals) */
function quadToward(mb,a,b,c,d,n){
  const ux=c[0]-a[0],uy=c[1]-a[1],uz=c[2]-a[2], vx=d[0]-b[0],vy=d[1]-b[1],vz=d[2]-b[2];
  const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
  if(nx*n[0]+ny*n[1]+nz*n[2]>=0) mb.quad(a,b,c,d); else mb.quad(d,c,b,a);
}
function mbAppend(mb, src, dx, dy, dz){ const p=src.p; for(let i=0;i<p.length;i+=3) mb.p.push(p[i]+dx, p[i+1]+dy, p[i+2]+dz); }

/* ============================================================
   Gears — involute spur, helical and herringbone
   ============================================================ */
const INV=x=>Math.tan(x)-x;
/* one closed involute outline, tooth 0 centred on +x. bl thins every tooth by bl
   (arc length at the pitch circle) so printed pairs don't bind. */
function gearOutline(z,m,paDeg,bl){
  const a=paDeg*Math.PI/180, r=m*z/2, rb=r*Math.cos(a), rf=Math.max(0.3, r-1.25*m);
  const psiB=Math.PI/(2*z)+INV(a)-bl/(2*r);                     // half tooth angle at the base circle
  const psi=rho=> rho<=rb ? psiB : psiB-INV(Math.acos(rb/rho));
  const r0=Math.max(rb,rf); let ra=r+m;
  const minTip=0.04*Math.PI/z;                                   // don't let small gears go needle-pointed
  if(psi(ra)<minTip){ let lo=r0, hi=ra; for(let k=0;k<40;k++){ const mid=(lo+hi)/2; if(psi(mid)>minTip) lo=mid; else hi=mid; } ra=lo; }
  const nF=Math.max(4,Math.round(SEG/20)), nT=Math.max(2,Math.round(SEG/60)), nR=Math.max(3,Math.round(SEG/40));
  const s0=Math.sqrt(Math.max(0,(r0/rb)**2-1)), s1=Math.sqrt((ra/rb)**2-1);
  const fl=[]; for(let i=0;i<=nF;i++){ const s=s0+(s1-s0)*i/nF; fl.push(rb*Math.sqrt(1+s*s)); }   // even in roll angle
  const pol=(rho,t)=>[rho*Math.cos(t), rho*Math.sin(t)];
  const step=2*Math.PI/z, psiR=psi(r0), psiT=psi(ra), pts=[];
  for(let k=0;k<z;k++){ const c=k*step;
    if(rf<rb) pts.push(pol(rf, c-psiB));
    fl.forEach(rho=>pts.push(pol(rho, c-psi(rho))));
    for(let i=1;i<nT;i++) pts.push(pol(ra, c-psiT+2*psiT*i/nT));
    for(let i=fl.length-1;i>=0;i--) pts.push(pol(fl[i], c+psi(fl[i])));
    if(rf<rb) pts.push(pol(rf, c+psiB));
    const t0=c+psiR, t1=c+step-psiR;
    for(let i=1;i<nR;i++) pts.push(pol(rf, t0+(t1-t0)*i/nR));
  }
  return pts;
}
function boreMaxR(type,d){ return type==='hex' ? d/2/C30 : type==='key' ? d/2+Math.max(0.6,0.15*d) : d/2; }
/* shaft hole; flats / keyway face +x, where the set-screw goes */
function borePoly(type,d,n){
  const R=d/2;
  if(type==='hex'){ const Rc=R/C30, p=[]; for(let i=0;i<6;i++){ const a=Math.PI/6+Math.PI/3*i; p.push([Rc*Math.cos(a),Rc*Math.sin(a)]); } return p; }
  if(type==='d') return clipHalf(circlePoly(0,0,R,n),1,0,R-Math.max(0.3,0.1*d));
  if(type==='key'){ const kw=Math.max(1,0.25*d)/2, kd=Math.max(0.6,0.15*d), t1=Math.asin(Math.min(0.9,kw/R)), p=[];
    for(let i=0;i<=n;i++){ const a=t1+(2*Math.PI-2*t1)*i/n; p.push([R*Math.cos(a),R*Math.sin(a)]); }
    p.push([R+kd,-kw],[R+kd,kw]); return p; }
  return circlePoly(0,0,R,n);
}
/* round hub z0..z1 around the bore, with an optional square radial set-screw hole at +x */
function addHub(mb, R, bore, z0, z1, ssD){
  const N=Math.max(48,SEG), set=new Set(), TAU=2*Math.PI, nrm=t=>((t%TAU)+TAU)%TAU;
  for(let i=0;i<N;i++) set.add(+(TAU*i/N).toFixed(9));
  bore.forEach(p=>set.add(+nrm(Math.atan2(p[1],p[0])).toFixed(9)));
  let half=0, zA=0, zB=0;
  if(ssD>0){ half=Math.asin(Math.min(0.9, ssD/2/R)); zA=(z0+z1)/2-ssD/2; zB=(z0+z1)/2+ssD/2;
    if(zA<z0+0.3||zB>z1-0.3) half=0; else { set.add(+half.toFixed(9)); set.add(+(TAU-half).toFixed(9)); } }
  const ang=[...set].sort((a,b)=>a-b), n=ang.length, rin=ang.map(t=>rayPoly(bore,t));
  const zs=half?[z0,zA,zB,z1]:[z0,z1];
  const P=(r,t,z)=>[r*Math.cos(t), r*Math.sin(t), z];
  for(let i=0;i<n;i++){ const j=(i+1)%n, ti=ang[i], tj=ang[j], tm=(ti+(j?tj:TAU))/2, rad=[Math.cos(tm),Math.sin(tm),0];
    const hole=half>0 && (tm<half || tm>TAU-half);
    for(let k=0;k<zs.length-1;k++){ if(hole && k===1) continue;
      quadToward(mb,P(R,ti,zs[k]),P(R,tj,zs[k]),P(R,tj,zs[k+1]),P(R,ti,zs[k+1]),rad);
      quadToward(mb,P(rin[i],ti,zs[k]),P(rin[j],tj,zs[k]),P(rin[j],tj,zs[k+1]),P(rin[i],ti,zs[k+1]),[-rad[0],-rad[1],0]); }
    quadToward(mb,P(R,ti,z1),P(R,tj,z1),P(rin[j],tj,z1),P(rin[i],ti,z1),[0,0,1]);
    quadToward(mb,P(R,ti,z0),P(R,tj,z0),P(rin[j],tj,z0),P(rin[i],ti,z0),[0,0,-1]);
    if(hole){ quadToward(mb,P(rin[i],ti,zA),P(rin[j],tj,zA),P(R,tj,zA),P(R,ti,zA),[0,0,1]);
              quadToward(mb,P(rin[i],ti,zB),P(rin[j],tj,zB),P(R,tj,zB),P(R,ti,zB),[0,0,-1]); }
  }
  if(half) [[half,1],[TAU-half,-1]].forEach(([t,s])=>{ const k=ang.findIndex(a=>Math.abs(a-+t.toFixed(9))<1e-9), ri=rin[k];
    quadToward(mb,P(ri,t,zA),P(R,t,zA),P(R,t,zB),P(ri,t,zB),[s*Math.sin(t),-s*Math.cos(t),0]); });
}
function buildGear(o){
  const mb=new MB(), z=o.teeth, r=o.mod*z/2;
  const outer=gearOutline(z,o.mod,o.pa,o.bl), hole=borePoly(o.bore,o.boreD,Math.max(24,Math.round(SEG/3)));
  const k = o.type==='spur' ? 0 : o.hand*Math.tan(o.helix*Math.PI/180)/r;    // twist per mm at the pitch circle
  const herr=o.type==='herring', twist=zz=>herr ? k*Math.min(zz,o.th-zz) : k*zz;
  let lv=[0,o.th];
  if(k){ const span=herr?o.th/2:o.th, n=Math.max(4,Math.ceil(Math.abs(k)*span/(2*Math.PI/z/10)));
    lv=[]; for(let i=0;i<=n;i++) lv.push(span*i/n); if(herr) for(let i=1;i<=n;i++) lv.push(span+span*i/n); }
  extrude(mb, outer, [hole], lv, null, (li,x,y,zz)=>{ if(li) return [x,y];  // the bore stays straight
    const p=twist(zz), c=Math.cos(p), s=Math.sin(p); return [x*c-y*s, x*s+y*c]; });
  if(o.hub==='hub') addHub(mb, o.hubD/2, hole, o.th-0.01, o.th+o.hubH, o.ss==='hole'?o.ssD:0);
  return mb;
}

/* join segments that share endpoints into polylines (far fewer SVG path commands) */
function chainSegs(segs){
  const key=(x,y)=>Math.round(x*1e3)+','+Math.round(y*1e3), at=new Map(), used=new Uint8Array(segs.length), out=[];
  segs.forEach((s,i)=>{ [key(s[0],s[1]), key(s[2],s[3])].forEach(k=>{ const l=at.get(k); if(l) l.push(i); else at.set(k,[i]); }); });
  const next=(x,y)=>{ const l=at.get(key(x,y)); if(l) for(const i of l) if(!used[i]) return i; return -1; };
  segs.forEach((s,i)=>{ if(used[i]) return; used[i]=1; const pts=[[s[0],s[1]],[s[2],s[3]]];
    for(let end=0; end<2; end++){ for(;;){ const p=end ? pts[0] : pts[pts.length-1], j=next(p[0],p[1]); if(j<0) break; used[j]=1;
      const t=segs[j], fwd=key(t[0],t[1])===key(p[0],p[1]), np=fwd?[t[2],t[3]]:[t[0],t[1]];
      if(end) pts.unshift(np); else pts.push(np); } }
    out.push(pts); });
  return out;
}
