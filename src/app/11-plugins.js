/* ===================== plugins =====================
   A plugin is one JavaScript file that `export default`s a part description: metadata, a list
   of params (rendered as an ordinary card), and parts(p, kit) returning solids. Plugin code never
   runs on this page: each plugin gets a Web Worker holding three.js + the geometry core + the kit
   below, with network, storage and nested workers removed before the plugin loads (the page's
   Content-Security-Policy, which workers inherit, also blocks every network request). The page only
   receives plain data back — triangle arrays, numbers and strings — and escapes or sanitises all of it. */
const PLUGIN_API=2;

/* runs inside the worker (stringified); THREE and the geometry core are already loaded there */
function plugWorkerMain(){
  const post=self.postMessage.bind(self), load=self.importScripts.bind(self), blobURL=URL.createObjectURL.bind(URL);
  ['fetch','XMLHttpRequest','WebSocket','WebTransport','EventSource','importScripts','Worker','SharedWorker',
   'BroadcastChannel','indexedDB','caches','cookieStore','navigator','RTCPeerConnection','FileReaderSync',
   'Request','Response','Headers','postMessage','close'].forEach(k=>{
    for(let o=self; o; o=Object.getPrototypeOf(o)){ try{ if(Object.prototype.hasOwnProperty.call(o,k)) delete o[k]; }catch(e){} }
    try{ Object.defineProperty(self,k,{value:undefined, writable:false, configurable:false}); }catch(e){}
  });

  // ---- booleans: Manifold (Apache-2.0), compiled once by the page and instantiated here on first build ----
  let MF=null, mfWasm=null, mfErr='', mfInit=null, FIT=0.2;
  const FONT=self.__FONT||null;
  const mfReady=()=>mfInit||(mfInit=(async()=>{
    if(!mfWasm || typeof self.__ManifoldModule!=='function') throw new Error('booleans aren’t available in this browser');
    let bad; const failed=new Promise((_,rej)=>{ bad=rej; });
    const M=await Promise.race([self.__ManifoldModule({instantiateWasm:(imports,ok)=>{ WebAssembly.instantiate(mfWasm,imports).then(inst=>ok(inst,mfWasm),bad); return {}; }}), failed]);
    M.setup(); MF=M;
  })().catch(e=>{ mfErr=String(e && e.message || e); }));

  const D2R=Math.PI/180, num=(v,d)=>(v!=null && Number.isFinite(+v)) ? +v : d;
  const fail=m=>{ throw new Error(m); };
  const pts2=(a,what)=>{ if(!Array.isArray(a) || a.length<3) fail((what||'outline')+' needs at least 3 [x,y] points');
    return a.map(q=>{ const x=+q[0], y=+q[1]; if(!Number.isFinite(x)||!Number.isFinite(y)) fail((what||'outline')+' has a non-number point'); return [x,y]; }); };
  const ccw=(l,want)=>(polyArea(l)>0)===want ? l : l.slice().reverse();

  function Solid(p){ this.p=p||[]; }
  Solid.prototype={
    clone(){ return new Solid(this.p.slice()); },
    _map(f){ const p=this.p; for(let i=0;i<p.length;i+=3){ const q=f(p[i],p[i+1],p[i+2]); p[i]=q[0]; p[i+1]=q[1]; p[i+2]=q[2]; } return this; },
    _flip(){ const p=this.p; for(let i=0;i<p.length;i+=9) for(let k=0;k<3;k++){ const t=p[i+3+k]; p[i+3+k]=p[i+6+k]; p[i+6+k]=t; } return this; },
    translate(x,y,z){ if(Array.isArray(x)) [x,y,z]=x; x=num(x,0); y=num(y,0); z=num(z,0); return this._map((a,b,c)=>[a+x,b+y,c+z]); },
    rotateX(d){ const c=Math.cos(d*D2R), s=Math.sin(d*D2R); return this._map((x,y,z)=>[x, y*c-z*s, y*s+z*c]); },
    rotateY(d){ const c=Math.cos(d*D2R), s=Math.sin(d*D2R); return this._map((x,y,z)=>[x*c+z*s, y, -x*s+z*c]); },
    rotateZ(d){ const c=Math.cos(d*D2R), s=Math.sin(d*D2R); return this._map((x,y,z)=>[x*c-y*s, x*s+y*c, z]); },
    scale(sx,sy,sz){ if(sy==null){ sy=sx; sz=sx; } sx=num(sx,1); sy=num(sy,1); sz=num(sz,1);
      this._map((x,y,z)=>[x*sx,y*sy,z*sz]); return sx*sy*sz<0 ? this._flip() : this; },
    mirror(axis){ return this.scale(axis==='x'?-1:1, axis==='y'?-1:1, axis==='z'?-1:1); },
    add(...ss){ ss.flat().forEach(s=>{ if(s && s.p) for(let i=0;i<s.p.length;i++) this.p.push(s.p[i]); }); return this; },
    // exact booleans (Manifold): each returns a new solid and leaves this one as it was
    subtract(...ss){ return bool('subtract', this, ss, 'subtract'); },
    union(...ss){ return bool('add', this, ss, 'union'); },
    intersect(...ss){ return bool('intersect', this, ss, 'intersect'); },
    hull(){ return hullOf([this]); },
    bounds(){ const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity], p=this.p;
      for(let i=0;i<p.length;i+=3) for(let k=0;k<3;k++){ lo[k]=Math.min(lo[k],p[i+k]); hi[k]=Math.max(hi[k],p[i+k]); }
      return {min:lo, max:hi, size:hi.map((v,k)=>v-lo[k]), center:hi.map((v,k)=>(v+lo[k])/2)}; },
    get triangles(){ return this.p.length/9; }
  };
  const outward=s=>{ let v=0; const p=s.p;                       // closed solid: make the signed volume positive
    for(let i=0;i<p.length;i+=9) v+=p[i]*(p[i+4]*p[i+8]-p[i+5]*p[i+7])-p[i+1]*(p[i+3]*p[i+8]-p[i+5]*p[i+6])+p[i+2]*(p[i+3]*p[i+7]-p[i+4]*p[i+6]);
    return v<0 ? s._flip() : s; };
  function capInto(mb, outline, holes, z, up){
    const V=[ccw(cleanLoop(outline),true)].concat(holes.map(h=>ccw(cleanLoop(h),false))), flat=[].concat(...V);
    const v2=l=>l.map(q=>new THREE.Vector2(q[0],q[1]));
    THREE.ShapeUtils.triangulateShape(v2(V[0]), V.slice(1).map(v2)).forEach(([a,b,c])=>{
      const A=[flat[a][0],flat[a][1],z], B=[flat[b][0],flat[b][1],z], C=[flat[c][0],flat[c][1],z];
      const isCcw=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])>0;
      if(isCcw===!!up) mb.tri(A,B,C); else mb.tri(A,C,B); });
  }
  const isoOf=size=>{ const P=PRESETS[size]; if(!P) fail('unknown size '+size+' — use one of '+Object.keys(PRESETS).join(', '));
    return {size, d:P.d, pitch:P.p, af:P.af, headH:P.hb, nutH:P.nt, capHeadD:P.shd, capHeadH:P.shh, socketAF:P.saf, washerOD:P.wo, washerID:P.wi, washerT:P.wt}; };
  const thr=o=>{ const P=o.size ? isoOf(o.size) : {}; const d=num(o.d,P.d||6), pitch=num(o.pitch,P.pitch||1);
    return {P, t:{dia:d, pitch, hand:o.hand==='left'?'l':'r', depth:num(o.depth,isoDepth(pitch)), angle:num(o.angle,30)}}; };

  const kit={
    get segments(){ return SEG; },
    iso:isoOf,
    // ---- 2D outlines ([x,y] arrays, counter-clockwise); sizes are diameters ----
    circle:(d,o={})=>circlePoly(num(o.x,0),num(o.y,0),num(d,1)/2,Math.max(8,Math.round(num(o.segments,SEG)))),
    rect:(w,h,o={})=>{ const x=num(o.x,0), y=num(o.y,0);
      const p=num(o.radius,0)>0 ? rrPoly(w/2,h/2,o.radius,Math.max(3,Math.round(SEG/16))) : rectPoly(0,0,w,h);
      return p.map(q=>[q[0]+x,q[1]+y]); },
    polygon:(n,d,o={})=>{ n=Math.max(3,Math.round(n)); const r=num(d,1)/2, a0=num(o.rotate,0)*D2R, x=num(o.x,0), y=num(o.y,0);
      return Array.from({length:n},(_,i)=>[x+r*Math.cos(a0+2*Math.PI*i/n), y+r*Math.sin(a0+2*Math.PI*i/n)]); },
    hexagon:(af,o={})=>kit.polygon(6,num(af,1)/C30,o),
    slot:(w,l,o={})=>slotPoly(num(o.x,0),num(o.y,0),w,l,Math.max(4,Math.round(SEG/8))),
    polar:(fn,o={})=>{ const n=Math.max(8,Math.round(num(o.segments,SEG)));
      return Array.from({length:n},(_,i)=>{ const t=2*Math.PI*i/n, r=+fn(t); if(!Number.isFinite(r)) fail('polar(): radius is not a number at t='+t.toFixed(3)); return [r*Math.cos(t), r*Math.sin(t)]; }); },
    gear:(o={})=>gearOutline(Math.max(4,Math.round(num(o.teeth,20))), num(o.module,1), num(o.pressureAngle,20), num(o.backlash,0)),
    move2:(pts,dx,dy)=>pts2(pts).map(q=>[q[0]+num(dx,0), q[1]+num(dy,0)]),
    rotate2:(pts,deg)=>{ const c=Math.cos(deg*D2R), s=Math.sin(deg*D2R); return pts2(pts).map(q=>[q[0]*c-q[1]*s, q[0]*s+q[1]*c]); },
    // ---- solids ----
    extrude(outline,o={}){
      const h=num(o.height,1), z0=num(o.z,0), tw=num(o.twist,0)*D2R, st=num(o.scaleTop,1);
      if(!(h>0)) fail('extrude(): height must be > 0');
      const morph=tw!==0 || st!==1, n=morph ? Math.max(2, Math.round(num(o.steps, Math.max(8, Math.abs(tw)/D2R/4)))) : 1;
      const levels=Array.from({length:n+1},(_,i)=>z0+h*i/n);
      const loopXY=morph ? (li,x,y,z)=>{ const f=(z-z0)/h, a=tw*f, k=1+(st-1)*f, c=Math.cos(a), s=Math.sin(a); return [(x*c-y*s)*k, (x*s+y*c)*k]; } : null;
      const mb=new MB(); extrude(mb, pts2(outline), (o.holes||[]).map(hl=>pts2(hl,'hole')), levels, null, loopXY);
      return new Solid(mb.p);
    },
    revolve(profile,o={}){                                     // closed [r,z] outline, r ≥ 0, swept around Z (points on the axis close exactly)
      const pr=cleanLoop(pts2(profile,'profile').map(q=>[q[0]<1e-9 ? 0 : q[0], q[1]])), n=Math.max(8,Math.round(num(o.segments,SEG)));
      const ring=q=>Array.from({length:n},(_,i)=>{ const t=2*Math.PI*i/n; return [q[0]*Math.cos(t), q[0]*Math.sin(t), q[1]]; });
      const R=pr.map(ring), mb=new MB();
      for(let k=0;k<pr.length;k++){ const A=R[k], B=R[(k+1)%pr.length], a0=pr[k][0]<1e-9, b0=pr[(k+1)%pr.length][0]<1e-9;
        if(a0 && b0) continue;
        for(let i=0;i<n;i++){ const j=(i+1)%n;
          if(a0) mb.tri(A[i],B[j],B[i]); else if(b0) mb.tri(A[i],A[j],B[i]); else mb.quad(A[i],A[j],B[j],B[i]); } }
      return outward(new Solid(mb.p));
    },
    cylinder(o={}){ const d=num(o.d,10), d2=num(o.d2,d), h=num(o.h,10), z=num(o.z,0);
      return kit.revolve([[0,z],[d/2,z],[d2/2,z+h],[0,z+h]], o); },
    box(w,d,h,o={}){ const s=kit.extrude(kit.rect(w,d,{radius:o.radius}),{height:h}); return o.center ? s.translate(0,0,-h/2) : s.translate(w/2,d/2,0); },
    tube(o={}){ return kit.extrude(kit.circle(num(o.od,10)),{height:num(o.h,10), holes:[kit.circle(num(o.id,5))]}); },
    sphere(o={}){ const r=num(o.d,10)/2, n=Math.max(8,Math.round(num(o.segments,SEG)/2)), pr=[];
      for(let i=0;i<=n;i++){ const a=-Math.PI/2+Math.PI*i/n; pr.push([r*Math.cos(a), r*Math.sin(a)]); }
      return kit.revolve(pr,o); },
    // ---- fasteners (the same builders as the Fasteners tab; ISO sizes M2–M12) ----
    bolt(o={}){ const {P,t}=thr(o), af=num(o.headAF,P.af||t.dia*1.6);
      return new Solid(buildBolt(Object.assign(t,{headStyle:{hex:'hex',dome:'dome',cylinder:'cyl',flat:'csk'}[o.head||'hex']||'hex',
        headAF:af, headDia:num(o.headD,af*1.08), headH:num(o.headH,P.headH||t.dia*0.7), len:num(o.length,20),
        knurl:'none', knurlDepth:0.3, knurlLines:24, knurlAngle:45,
        tipCh:o.tipChamfer===0?'none':'tip', tipChSize:num(o.tipChamfer,Math.min(0.5,t.dia*0.1)), headCh:'none', headChSize:0.5})).p); },
    nut(o={}){ const {P,t}=thr(o);
      return new Solid(buildNut(Object.assign(t,{clr:num(o.clearance,0.2), nutAF:num(o.af,P.af||t.dia*1.6), nutTh:num(o.h,P.nutH||t.dia*0.8),
        nutBody:o.round?'round':'hex', nutKnurl:'none', nutKnurlDepth:0.3, nutKnurlLines:24, nutKnurlAngle:45, nutCh:'', nutChSize:0.5})).p); },
    threadedRod(o={}){ const {t}=thr(o), c=num(o.tipChamfer,Math.min(0.5,t.dia*0.1));
      return new Solid(buildRod(Object.assign(t,{len:num(o.length,20), tipCh:c>0?'both':'none', tipChSize:c})).p); },
    washer(o={}){ const P=o.size ? isoOf(o.size) : {};
      return new Solid(buildWasher({wo:num(o.od,P.washerOD||12), wi:num(o.id,P.washerID||6.4), wt:num(o.t,P.washerT||1.6)}).p); },
    // ---- low level: build any closed surface from walls and caps ----
    mesh(){ const mb=new MB();
      return {
        tri:(a,b,c)=>mb.tri(a,b,c), quad:(a,b,c,d)=>mb.quad(a,b,c,d),
        wall(loop,z0,z1,o={}){ const L=ccw(cleanLoop(pts2(loop,'wall loop')),!o.inward), n=L.length;
          for(let i=0;i<n;i++){ const j=(i+1)%n; mb.quad([L[i][0],L[i][1],z0],[L[j][0],L[j][1],z0],[L[j][0],L[j][1],z1],[L[i][0],L[i][1],z1]); } },
        cap(outline,holes,z,up){ capInto(mb, pts2(outline), (holes||[]).map(h=>pts2(h,'hole')), num(z,0), up); },
        solid:()=>new Solid(mb.p)
      }; },
    /** the printer fit (clearance) set in the Plugins tab — the gap parts need to slide together */
    get fit(){ return FIT; },
    // ---- 2D: grow (+) or shrink (−) an outline; the result is the largest piece ----
    offset(outline, d, o={}){
      needMF('offset');
      const cs=new MF.CrossSection([pts2(outline)], 'NonZero');
      const r=cs.offset(num(d,0), {round:'Round', miter:'Miter', square:'Square'}[o.join||'round']||'Round', 2, Math.max(8,Math.round(num(o.segments,SEG/2))));
      try{ const ps=r.toPolygons().map(p=>p.map(q=>[q.x!=null?q.x:q[0], q.y!=null?q.y:q[1]])).filter(p=>p.length>2);
        if(!ps.length) fail('offset(): nothing is left after shrinking by '+(-num(d,0)));
        ps.sort((a,b)=>Math.abs(polyArea(b))-Math.abs(polyArea(a))); return ccw(ps[0],true);
      }finally{ cs.delete(); r.delete(); }
    },
    // ---- text: raised lettering as a solid (built-in font; size is the capital-letter height) ----
    textWidth(str, o={}){ return textLayout(str, o).w; },
    text(str, o={}){
      needMF('text');
      const L=textLayout(str, o); if(!L.contours.length) fail('text(): nothing to draw');
      const cs=new MF.CrossSection(L.contours, 'NonZero'), m=MF.Manifold.extrude(cs, num(o.height,1));
      try{ const s=fromMf(m); return num(o.z,0) ? s.translate(0,0,num(o.z,0)) : s; }finally{ cs.delete(); m.delete(); }
    },
    prism(n, d, h, o={}){ return kit.extrude(kit.polygon(n, d, o), {height:num(h,10), z:o.z}); },
    // ---- booleans (exact, by Manifold) — every kit shape is a closed solid ----
    union:(...ss)=>{ const l=ss.flat().filter(s=>s instanceof Solid); if(!l.length) return new Solid([]);
      try{ return bool('add', l[0], l.slice(1), 'union'); }catch(e){ if(!MF) throw e; return new Solid([]).add(l); } },   // not closed: leave the merge to the slicer
    difference:(a,...ss)=>{ if(!(a instanceof Solid)) fail('difference(a, b, …): a must be a solid'); return bool('subtract', a, ss, 'difference'); },
    intersection:(...ss)=>{ const l=ss.flat().filter(s=>s instanceof Solid); if(!l.length) fail('intersection() needs solids'); return bool('intersect', l[0], l.slice(1), 'intersection'); },
    hull:(...ss)=>hullOf(ss.flat().filter(s=>s instanceof Solid))
  };

  /* ---- Manifold bridge: our triangle soup ⇄ an indexed mesh ---- */
  function needMF(what){ if(!MF) fail(what+'(): '+(mfErr||'booleans are still loading — call them inside build()')); }
  function toMf(s, what){
    const p=s.p, ids=new Map(), vp=[], tv=[], q=1e5;
    const vid=i=>{ const k=Math.round(p[i]*q)+','+Math.round(p[i+1]*q)+','+Math.round(p[i+2]*q); let v=ids.get(k);
      if(v===undefined){ v=vp.length/3; ids.set(k,v); vp.push(p[i],p[i+1],p[i+2]); } return v; };
    for(let t=0;t<p.length;t+=9){ const a=vid(t), b=vid(t+3), c=vid(t+6); if(a!==b && b!==c && a!==c) tv.push(a,b,c); }
    if(!tv.length) return null;
    const mesh=new MF.Mesh({numProp:3, vertProperties:new Float32Array(vp), triVerts:new Uint32Array(tv)});
    mesh.merge();
    let m; try{ m=new MF.Manifold(mesh); }catch(e){ m=null; }
    if(!m || (typeof m.status==='function' && String(m.status())!=='NoError' && m.status()!==0)){
      if(m) m.delete();
      fail(what+'(): one of the shapes isn’t a closed (watertight) solid, so it can’t be combined. Kit shapes are closed; check mesh() walls and caps.'); }
    return m;
  }
  function fromMf(m){
    const g=m.getMesh(), vp=g.vertProperties, tv=g.triVerts, np=g.numProp, out=new Array(tv.length*3);
    for(let i=0;i<tv.length;i++){ const o=tv[i]*np; out[i*3]=vp[o]; out[i*3+1]=vp[o+1]; out[i*3+2]=vp[o+2]; }
    return new Solid(out);
  }
  function bool(op, a, list, what){
    needMF(what);
    const ms=[], others=list.flat().filter(s=>s instanceof Solid && s.p.length);
    try{
      let r=toMf(a,what); if(!r) return op==='add' ? new Solid([]).add(others) : new Solid([]);
      ms.push(r);
      const Bs=[]; for(const s of others){ const B=toMf(s,what); if(B){ ms.push(B); Bs.push(B); } }
      if(op==='add' && Bs.length){ r=MF.Manifold.union([r].concat(Bs)); ms.push(r); }
      else if(op==='subtract' && Bs.length){ const cut=Bs.length>1 ? MF.Manifold.union(Bs) : Bs[0]; if(Bs.length>1) ms.push(cut); r=r.subtract(cut); ms.push(r); }
      else for(const B of Bs){ r=r[op](B); ms.push(r); }
      return fromMf(r);
    }finally{ ms.forEach(m=>{ try{ m.delete(); }catch(e){} }); }
  }
  /* text: glyphs from the built-in font (Russo One, SIL OFL 1.1), flattened to polygons */
  function textLayout(str, o){
    const F=FONT; if(!F) fail('text(): the font isn’t available');
    const size=num(o.size,10), k=size/F.cap, sp=num(o.spacing,0), lh=num(o.lineHeight,1.4)*size;
    const lines=String(str==null?'':str).split('\n').slice(0,20), out=[]; let w=0;
    lines.forEach((ln,li)=>{
      let x=0; const cs=[];
      for(const ch of ln.slice(0,200)){ const g=F.g[ch]||F.g['?'];
        g[1].forEach(c=>{ const pts=[]; for(let i=0;i<c.length;i+=2) pts.push([x+c[i]*k, c[i+1]*k-li*lh]); cs.push(pts); });
        x+=g[0]*k+sp; }
      x=Math.max(0, x-sp); w=Math.max(w,x); out.push({cs, x});
    });
    const al=o.align||'center', va=o.valign||'center', top=size, bot=-(lines.length-1)*lh;
    const dy=va==='center' ? -(top+bot)/2 : va==='top' ? -top : va==='bottom' ? -bot : 0;
    const contours=[];
    out.forEach(l=>{ const dx=al==='center' ? -l.x/2 : al==='right' ? -l.x : 0;
      l.cs.forEach(c=>contours.push(c.map(q=>[q[0]+dx, q[1]+dy]))); });
    return {contours, w, h:top-bot};
  }
  function hullOf(list){
    needMF('hull'); const pts=[];
    list.forEach(s=>{ for(let i=0;i<s.p.length;i+=3) pts.push([s.p[i],s.p[i+1],s.p[i+2]]); });
    if(pts.length<4) fail('hull() needs a solid');
    const m=MF.Manifold.hull(pts); try{ return fromMf(m); }finally{ m.delete(); }
  }

  /* ---- params: a full spec list, or shorthand { length: 20, shape: ['round','hex'], bolt: false } ---- */
  const WORD={len:'length', d:'Ø', dia:'Ø', od:'outer Ø', id:'inner Ø', h:'height', w:'width', l:'length', t:'thickness', th:'thickness',
    qty:'quantity', af:'across flats', r:'radius', n:'count', thick:'thickness'};
  const labelOf=k=>{ const KEY={d:'Diameter', dia:'Diameter', n:'Count'}[k.toLowerCase()]; if(KEY) return KEY;
    const s=k.replace(/_/g,' ').replace(/([a-z0-9])([A-Z])/g,'$1 $2').toLowerCase().split(/\s+/).map(w=>WORD[w]||w).join(' ');
    return s.charAt(0).toUpperCase()+s.slice(1); };
  function guess(k, dflt){   // icon, unit and step from the name (and a whole-number default on a plural: holes: 2)
    const s=k.toLowerCase();
    if(/[a-z]s$/.test(s) && !/(ss|us|is|thickness|radius)$/.test(s) && Number.isInteger(dflt) && dflt>=0 && dflt<1000) return {icon:'lines', unit:'#', step:1, min:0};
    if(/count|qty|quantity|^n$|^num|lobes|teeth|sides|spokes|segments|rows|cols|slots|steps/.test(s)) return {icon:'lines', unit:'#', step:1, min:1};
    if(/angle|deg|twist|tilt/.test(s)) return {icon:'angle', unit:'°', step:1};
    if(/clear|fit|tol|gap|play|slop/.test(s)) return {icon:'clear', unit:'mm', min:0, step:0.05};
    if(/chamfer|fillet|radius|^r$|round/.test(s)) return {icon:'chs', unit:'mm', min:0};
    if(/depth/.test(s)) return {icon:'kdepth', unit:'mm', min:0};
    if(/pitch/.test(s)) return {icon:'pitch', unit:'mm', min:0};
    if(/^af$|flats/.test(s)) return {icon:'hexAF', unit:'mm', min:0};
    if(/hole|bore|^id$|inner/.test(s)) return {icon:'wid', unit:'mm', min:0};
    if(/^(d|od|dia|diameter)$/.test(s) || /(Dia|Diameter|D|OD)$/.test(k) || /diam/.test(s)) return {icon:'odia', unit:'mm', min:0};
    if(/length|^len$|^l$|len$/.test(s)) return {icon:'blen', unit:'mm', min:0};
    if(/height|^h$|thick|^t$|^th$|wall/.test(s)) return {icon:'headH', unit:'mm', min:0};
    if(/width|^w$/.test(s)) return {icon:'wid', unit:'mm', min:0};
    return {unit:'mm', min:0};
  }
  function normParams(ps){
    if(ps==null) return [];
    if(!Array.isArray(ps)){
      if(typeof ps!=='object') fail('params must be an object like { length: 20 } or an array of specs');
      ps=Object.keys(ps).map(key=>{ const v=ps[key]; return v && typeof v==='object' && !Array.isArray(v) ? Object.assign({key}, v) : {key, default:v}; });
    }
    return ps.map(q0=>{
      if(!q0 || typeof q0!=='object') fail('every param needs a key');
      const q=Object.assign({}, q0), k=String(q.key||'');
      if(Array.isArray(q.default)){ q.options=q.default; q.default=undefined; }          // shape: ['round', 'hex']
      if(q.default==='fit'){ q.fitDefault=true; q.default=FIT; if(!q.type) q.type='number'; if(q.icon===undefined) q.icon='clear'; if(q.step==null) q.step=0.05; }
      if(!q.type){
        if(q.options) q.type='choice';
        else if(typeof q.default==='boolean') q.type='bool';
        else if(typeof q.default==='string') q.type='text';
        else q.type='number';
      }
      if(q.type==='choice' && q.default===undefined && Array.isArray(q.options) && q.options.length){ const o=q.options[0]; q.default=o && typeof o==='object' ? o.value : o; }
      if(q.label==null) q.label=labelOf(k);
      if(q.type==='number'){
        const g=guess(k, q.default); q.default=num(q.default, g.min!=null ? g.min : 0);
        ['icon','unit','min'].forEach(f=>{ if(q[f]===undefined && g[f]!==undefined) q[f]=g[f]; });
        if(q.step==null){ const dp=(String(q.default).split('.')[1]||'').length; q.step=g.step || (dp>=2 ? 0.05 : dp===1 ? 0.1 : 0.5); }
      }
      return q;
    });
  }

  /* ---- building: build() may return a Solid, an array, or { name: solid | [solids] | { solid, at } } ---- */
  function normOut(out){
    const one=(q,name)=>q instanceof Solid ? {name, solid:q} : q && typeof q==='object' ? Object.assign({name}, q) : q;
    if(out instanceof Solid) return [{solid:out}];
    if(Array.isArray(out)) return out.map(q=>one(q));
    if(out && typeof out==='object'){ const l=[]; Object.keys(out).forEach(n=>{ const v=out[n]; (Array.isArray(v)?v:[v]).forEach(x=>{ if(x!=null && x!==false) l.push(one(x,n)); }); }); return l; }
    fail('build() must return a solid, an array, or { name: solid }');
  }
  function runBuild(params, mode, tier){
    applyRes(tier||'std');
    let r=Object.assign({}, params);
    if(typeof DEF.guard==='function'){ const g=DEF.guard(Object.assign({},r), kit); if(g && typeof g==='object') r=g; }
    const list=normOut(BUILD(r, kit, {mode, tier, segments:SEG})), uniq=[], parts=[];
    list.forEach((q,i)=>{
      if(!q || !(q.solid instanceof Solid)) fail('part '+(q && q.name ? '“'+q.name+'”' : i)+' has no solid (use kit shapes, e.g. kit.extrude)');
      if(!q.solid.p.length) return;
      let g=uniq.indexOf(q.solid); if(g<0){ g=uniq.length; uniq.push(q.solid); }
      const at=Array.isArray(q.at) ? [num(q.at[0],0),num(q.at[1],0),num(q.at[2],0)] : null;
      parts.push({name:String(q.name||DEF.name||'part'), geo:g, at}); });
    return {r, parts, uniq};
  }

  /* ---- automatic blueprint dimensions ----
     Measure each part in each view (overall spans, steps, and the outlines of faces seen head-on: circles
     and other loops), then nudge every number param and rebuild. A param whose value equals a measured
     size, and which moves that size by exactly the nudge, owns it: that dimension becomes editable.
     Params that change the part some other way get a callout pointing at what moved. */
  const VIEW_AX={front:[0,2,1], top:[0,1,2], right:[1,2,0]};
  const PRI=['circle','spanU','spanV','loopU','loopV','levB','levT','levL','levR'];   // most telling first
  function feats(p, view){
    const [U,V,Wd]=VIEW_AX[view], Q=1e4, R=x=>Math.round(x*Q)/Q;
    let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
    for(let i=0;i<p.length;i+=3){ const u=p[i+U], v=p[i+V]; if(u<u0)u0=u; if(u>u1)u1=u; if(v<v0)v0=v; if(v>v1)v1=v; }
    if(!(u1>=u0)) return [];
    const F=[{t:'spanU', val:u1-u0, dir:'h', side:'bottom', a:u0, b:u1, c:v0}, {t:'spanV', val:v1-v0, dir:'v', side:'left', a:v0, b:v1, c:u0}];
    const vL=new Set(), uL=new Set(), caps=new Map();
    for(let t=0;t<p.length;t+=9){
      const ax=p[t+3]-p[t], ay=p[t+4]-p[t+1], az=p[t+5]-p[t+2], bx=p[t+6]-p[t], by=p[t+7]-p[t+1], bz=p[t+8]-p[t+2];
      const n=[ay*bz-az*by, az*bx-ax*bz, ax*by-ay*bx], L=Math.hypot(n[0],n[1],n[2]); if(L<1e-12) continue;
      if(Math.abs(n[V])/L>0.9999) vL.add(R(p[t+V]));
      else if(Math.abs(n[U])/L>0.9999) uL.add(R(p[t+U]));
      else if(Math.abs(n[Wd])/L>0.9999){
        const pk=R(p[t+Wd]); let m=caps.get(pk); if(!m) caps.set(pk, m=new Map());
        for(let e=0;e<3;e++){ const i=t+e*3, j=t+((e+1)%3)*3, A=[R(p[i+U]),R(p[i+V])], B=[R(p[j+U]),R(p[j+V])];
          const k=(A[0]<B[0]||(A[0]===B[0]&&A[1]<B[1])) ? A+'|'+B : B+'|'+A, c=m.get(k);
          if(c) c.n++; else m.set(k,{n:1, s:[A[0],A[1],B[0],B[1]]}); }
      }
    }
    const eps=Math.max(u1-u0, v1-v0)*1e-4+1e-6;
    vL.forEach(L=>{ if(L>v0+eps) F.push({t:'levB', val:L-v0, dir:'v', side:'right', a:v0, b:L, c:u1});
                    if(L<v1-eps) F.push({t:'levT', val:v1-L, dir:'v', side:'right', a:L, b:v1, c:u1}); });
    uL.forEach(L=>{ if(L>u0+eps) F.push({t:'levL', val:L-u0, dir:'h', side:'bottom', a:u0, b:L, c:v0});
                    if(L<u1-eps) F.push({t:'levR', val:u1-L, dir:'h', side:'bottom', a:L, b:u1, c:v0}); });
    const seen=new Set();
    caps.forEach(m=>{
      const segs=[]; m.forEach(e=>{ if(e.n===1) segs.push(e.s); });
      chainSegs(segs).forEach(pts=>{
        const last=pts[pts.length-1], ring=Math.hypot(pts[0][0]-last[0], pts[0][1]-last[1])<1e-6 ? pts.slice(0,-1) : null;
        if(!ring || ring.length<3) return;
        let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
        ring.forEach(q=>{ if(q[0]<a0)a0=q[0]; if(q[0]>a1)a1=q[0]; if(q[1]<b0)b0=q[1]; if(q[1]>b1)b1=q[1]; });
        const cu=(a0+a1)/2, cv=(b0+b1)/2, rs=ring.map(q=>Math.hypot(q[0]-cu, q[1]-cv)), rm=rs.reduce((x,y)=>x+y,0)/rs.length;
        const key=[R(a0),R(a1),R(b0),R(b1)].join(); if(seen.has(key)) return; seen.add(key);
        if(ring.length>=8 && Math.max(...rs)-Math.min(...rs)<0.01*rm) F.push({t:'circle', val:2*rm, dir:'h', side:'top', a:cu-rm, b:cu+rm, c:cv});
        else { F.push({t:'loopU', val:a1-a0, dir:'h', side:'top', a:a0, b:a1, c:b1});
               F.push({t:'loopV', val:b1-b0, dir:'v', side:'right', a:b0, b:b1, c:a1}); }
      });
    });
    return F;
  }
  function autoDims(params, mode, base){
    const t0=Date.now(), views=['front','top','right'], out={}, used={}, F0={}, VS={};
    views.forEach(v=>{ out[v]={dims:[], notes:[]}; used[v]=new Set(); });
    const f0=(g,v)=>F0[g+'|'+v]||(F0[g+'|'+v]=feats(base.uniq[g].p, v));
    // vertices as this view sees them (u, v): a change you can't see from here gets no callout here
    const k2=(p,i,U,V)=>Math.round(p[i+U]*1e4)+','+Math.round(p[i+V]*1e4);
    const vset=(g,U,V)=>{ const k=g+'|'+U+V; if(!VS[k]){ const s=new Set(), p=base.uniq[g].p; for(let i=0;i<p.length;i+=3) s.add(k2(p,i,U,V)); VS[k]=s; } return VS[k]; };
    const hide=new Set(visibleOf(base.r)), hints=DEF.dims && typeof DEF.dims==='object' ? DEF.dims : {};
    const tol=x=>Math.max(2e-3, Math.abs(x)*2e-3);
    // where a param's change shows up: the middle of the vertices that moved (part-local)
    const moved=(b1, view)=>{
      const [U,V]=VIEW_AX[view];
      if(b1.parts.length!==base.parts.length){ const g=base.parts[0]; if(!g) return null; const p=base.uniq[g.geo].p;
        let lo=Infinity, hi=-Infinity, top=-Infinity; for(let i=0;i<p.length;i+=3){ lo=Math.min(lo,p[i+U]); hi=Math.max(hi,p[i+U]); top=Math.max(top,p[i+V]); }
        return {geo:g.geo, x:(lo+hi)/2, y:top}; }
      for(let i=0;i<base.parts.length;i++){
        const g0=base.parts[i].geo, p=b1.uniq[b1.parts[i].geo].p, S=vset(g0,U,V);
        const M=[]; for(let k=0;k<p.length;k+=3) if(!S.has(k2(p,k,U,V))) M.push([p[k+U], p[k+V]]);
        if(!M.length) continue;
        // point at a vertex that moved — the one nearest their middle, so a ring of changes isn't pointed at its empty centre
        const cu=M.reduce((s,q)=>s+q[0],0)/M.length, cv=M.reduce((s,q)=>s+q[1],0)/M.length;
        let best=M[0], bd=Infinity; M.forEach(q=>{ const d=(q[0]-cu)**2+(q[1]-cv)**2; if(d<bd){ bd=d; best=q; } });
        return {geo:g0, x:best[0], y:best[1]};
      }
      return null;
    };
    for(const q of DEF.params){
      if(q.type!=='number' || hide.has(q.key)) continue;
      const h=hints[q.key]; if(h===false) continue;
      const vs=h==null || h===true ? views : [].concat(h).filter(v=>views.includes(v));
      if(Date.now()-t0>6000) break;                                     // heavy model: stop, the sidebar still works
      const v0=+base.r[q.key]; if(!Number.isFinite(v0)) continue;
      const st=q.step>0 ? q.step : 0.5, p1=Object.assign({}, params);
      p1[q.key]=(q.max!=null && v0+st>q.max) ? v0-st : v0+st;
      let b1; try{ b1=runBuild(p1, mode, 'std'); }catch(e){ continue; }
      const dv=+b1.r[q.key]-v0; if(!(Math.abs(dv)>1e-9)) continue;     // the guard pinned it
      const same=b1.parts.length===base.parts.length;
      for(const view of vs){
        let done=false;
        if(same){ const seenG=new Set();
          for(let i=0;i<base.parts.length && !done;i++){
            const g0=base.parts[i].geo; if(seenG.has(g0)) continue; seenG.add(g0);
            const A=f0(g0,view), B=feats(b1.uniq[b1.parts[i].geo].p, view);
            for(const t of PRI){ if(done) break;
              for(let fi=0; fi<A.length && !done; fi++){ const f=A[fi];
                if(f.t!==t || used[view].has(g0+'|'+fi) || Math.abs(f.val-v0)>tol(v0)) continue;
                if(B.some(g=>g.t===t && Math.abs(g.val-(v0+dv))<tol(v0+dv))){
                  used[view].add(g0+'|'+fi); done=true;
                  out[view].dims.push({key:q.key, geo:g0, dir:f.dir, side:f.side, a:f.a, b:f.b, c:f.c}); } } } } }
        if(!done){ const an=moved(b1, view); if(an) out[view].notes.push(Object.assign({key:q.key, label:String(q.label)}, an)); }
      }
    }
    return out;
  }

  let DEF=null, BUILD=null, srcURL='', autoCache=null;
  const visibleOf=r=>DEF.params.filter(q=>typeof q.when==='function' && !q.when(r)).map(q=>q.key);
  const slug=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  function manifest(){
    const plain=v=>v==null ? null : typeof v==='object' ? JSON.parse(JSON.stringify(v)) : v;
    return {api:DEF.api||1, id:DEF.id||'local.'+(slug(DEF.name)||'part'), name:DEF.name||'Untitled part', version:DEF.version, description:DEF.description,
      author:DEF.author, icon:DEF.icon, modes:plain(DEF.modes), hasBlueprint:typeof DEF.blueprint==='function',
      params:DEF.params.map(q=>({key:q.key, label:q.label, type:q.type, default:plain(q.default), min:q.min, max:q.max, step:q.step,
        unit:q.unit, icon:q.icon, group:q.group, help:q.help, options:plain(q.options), cond:typeof q.when==='function', fit:!!q.fitDefault})), category:DEF.category};
  }
  function bpCollect(r, view, ctx){
    const v={dims:[], notes:[], outlines:[]};
    v.dimH=(a,b,at,off,key)=>v.dims.push({dir:'h',a:+a,b:+b,at:+at,off:+off||30,key:key||null});
    v.dimV=(a,b,at,off,key)=>v.dims.push({dir:'v',a:+a,b:+b,at:+at,off:+off||30,key:key||null});
    v.note=(x,y,key,label)=>v.notes.push({x:+x,y:+y,key:String(key),label:String(label||key)});
    v.outline=(pts,closed)=>v.outlines.push({pts:pts2(pts), closed:closed!==false});
    DEF.blueprint(r, v, view, kit, ctx);
    return {dims:v.dims, notes:v.notes, outlines:v.outlines};
  }
  self.onmessage=async e=>{
    const m=e.data||{};
    try{
      if(m.t==='load'){
        mfWasm=m.wasm||null; FIT=num(m.fit,FIT);
        const src='self.__pfDef=(function(){ const __exports={};\n'+String(m.src).replace(/^\s*export\s+default\s+/m,'__exports.default=')+'\n;return __exports.default; })();';
        srcURL=blobURL(new Blob([src],{type:'text/javascript'}));
        load(srcURL);
        DEF=self.__pfDef;
        if(!DEF || typeof DEF!=='object') fail('the file must `export default { … }` a plugin object');
        BUILD=typeof DEF.build==='function' ? DEF.build : typeof DEF.parts==='function' ? DEF.parts : fail('the plugin needs a build(p, kit) function');
        DEF.params=normParams(DEF.params);
        post({t:'loaded', id:m.id, manifest:manifest()}); return;
      }
      if(m.t==='build'){
        if(!DEF) fail('plugin not loaded');
        await mfReady(); FIT=num(m.fit,FIT);
        const B=runBuild(m.params, m.mode, m.tier||'std');
        const bp={}; let auto=null;
        if(m.views && m.views.length){
          if(typeof DEF.blueprint==='function') m.views.forEach(vw=>{ bp[vw]=bpCollect(B.r, vw, {mode:m.mode, tier:m.tier, segments:SEG}); });
          else { const key=JSON.stringify([m.params, m.mode]);
            if(!autoCache || autoCache.key!==key) autoCache={key, res:autoDims(m.params, m.mode, B)};
            auto=autoCache.res; }
        }
        const bufs=[], geos=B.uniq.map(s=>{ const a=new Float32Array(s.p); bufs.push(a.buffer); return a; });
        post({t:'built', id:m.id, resolved:B.r, hidden:visibleOf(B.r), summary:typeof DEF.summary==='function' ? String(DEF.summary(B.r)) : '',
          parts:B.parts, geos, bp, auto}, bufs);
      }
    }catch(err){
      // report the plugin's own line (the first stack frame inside its file), not the kit's
      const st=String(err && err.stack || ''), at=srcURL ? st.indexOf(srcURL+':') : -1, ln=at>=0 ? /^:(\d+):\d+/.exec(st.slice(at+srcURL.length)) : null;
      post({t:'error', id:m.id, msg:String(err && err.message || err), line: ln ? +ln[1]-1 : null});
    }
  };
}

/* ---- host side: one worker per plugin, started on demand ---- */
let plugWorkerSrc=null, mfMod=null;
/* Manifold's WebAssembly, compiled once here and handed to each worker (a compiled module is cheap to post) */
function manifoldModule(){
  return mfMod||(mfMod=(async()=>{ const b=atob(document.getElementById('mf-wasm').textContent.trim()), u=new Uint8Array(b.length);
    for(let i=0;i<b.length;i++) u[i]=b.charCodeAt(i);
    return WebAssembly.compile(u); })().catch(e=>{ console.warn('booleans unavailable:', e); return null; }));
}
function plugWorkerURL(){
  if(!plugWorkerSrc) plugWorkerSrc=URL.createObjectURL(new Blob([document.getElementById('three-src').textContent, '\n;',
    document.getElementById('geo-core').textContent, '\n;self.__FONT=', document.getElementById('font-data').textContent, ';\n', document.getElementById('mf-js').textContent, '\n;(', plugWorkerMain.toString(), ')();'], {type:'text/javascript'}));
  return plugWorkerSrc;
}
class PlugHost{
  constructor(src){ this.src=src; this.w=null; this.seq=0; this.wait=new Map(); this.ready=null; }
  _start(){
    this.w=new Worker(plugWorkerURL());
    this.w.onmessage=e=>{ const d=e.data; if(!d || typeof d!=='object') return; const w=this.wait.get(d.id); if(!w) return;
      this.wait.delete(d.id); clearTimeout(w.t);
      if(d.t==='error') w.rej(Object.assign(new Error(String(d.msg)), {line:d.line})); else w.res(d); };
    this.w.onerror=e=>{ e.preventDefault(); this._failAll(e.message||'plugin failed to load'); };
  }
  _call(msg, ms){
    const id=++this.seq; msg.id=id;
    if(!this.w) return Promise.reject(new Error('stopped'));
    return new Promise((res,rej)=>{
      const t=setTimeout(()=>{ this.wait.delete(id);           // reject with the reason, not stop()'s generic 'stopped' (which is ignored)
        this.stop(); rej(new Error('stopped after '+Math.round(ms/1000)+' s without finishing (endless loop?)')); }, ms);
      this.wait.set(id,{res,rej,t}); this.w.postMessage(msg); });
  }
  _failAll(m){ this.wait.forEach(w=>{ clearTimeout(w.t); w.rej(new Error(m)); }); this.wait.clear(); }
  load(){ if(!this.ready){ this._start(); this.ready=manifoldModule().then(wasm=>this._call({t:'load', src:this.src, wasm, fit:PREF.fit}, 15000)).catch(async e=>{ this.stop();
    if(/importScripts/.test(e.message)) throw await plugSyntaxError(this.src, e.message); throw e; }); } return this.ready; }
  async build(msg, ms){ await this.load(); return this._call(msg, ms||30000); }
  /* load a plugin only to read its description — one worker can read many in turn */
  async manifestOf(src){ if(!this.w) this._start(); return this._call({t:'load', src, wasm:null, fit:PREF.fit}, 15000); }
  stop(){ if(this.w) this.w.terminate(); this.w=null; this.ready=null; this._failAll('stopped'); }
}

/* where a syntax error is: parse the file inside a function that is never called, in a throwaway worker */
function plugSyntaxError(src, fallback){
  const msg=String(fallback).replace(/^.*WorkerGlobalScope':\s*/,'');
  const friendly=m=>/Unexpected token 'export'|Unexpected token 'import'|Cannot use import/.test(m)
    ? 'only `export default { … }` is supported — remove other import/export statements' : 'syntax error: '+m;
  return new Promise(res=>{
    const code='function __pfParseOnly(){\n'+String(src).replace(/^\s*export\s+default\s+/m,'return ')+'\n}';
    let w; try{ w=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'}))); }catch(e){ return res(new Error(friendly(msg))); }
    const done=e=>{ clearTimeout(t); w.terminate(); res(e); };
    const t=setTimeout(()=>done(new Error(friendly(msg))),3000);
    w.onerror=ev=>{ ev.preventDefault(); done(Object.assign(new Error(friendly(String(ev.message||msg).replace(/^Uncaught SyntaxError:\s*/,''))), {line:ev.lineno ? Math.min(ev.lineno-1, String(src).split('\n').length) : null})); };
    setTimeout(()=>done(new Error(friendly(msg))),400);       // parsed fine → the error was something else
  });
}
/* ---- validating what a plugin declares: everything shown is text or a sanitised SVG ---- */
const escH=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const SVG_TAGS=new Set(['svg','g','path','circle','ellipse','rect','line','polyline','polygon']);
const SVG_ATTR=new Set(['viewBox','d','cx','cy','r','rx','ry','x','y','width','height','x1','y1','x2','y2','points','fill','stroke',
  'stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray','opacity','fill-opacity','stroke-opacity','fill-rule','transform']);
function sanitizeSvg(src){
  if(typeof src!=='string' || src.length>20000 || !/^\s*<svg[\s>]/i.test(src)) return null;
  const doc=new DOMParser().parseFromString(src,'image/svg+xml'), root=doc.documentElement;
  if(!root || root.nodeName!=='svg' || doc.getElementsByTagName('parsererror').length) return null;
  const clean=el=>{
    [...el.children].forEach(c=>{ if(!SVG_TAGS.has(c.nodeName)) c.remove(); else clean(c); });
    [...el.attributes].forEach(a=>{ if(!SVG_ATTR.has(a.name) || /url\(|javascript:|data:|expression/i.test(a.value)) el.removeAttribute(a.name); });
  };
  clean(root); root.setAttribute('viewBox', root.getAttribute('viewBox')||'0 0 24 24');
  root.removeAttribute('width'); root.removeAttribute('height');
  return new XMLSerializer().serializeToString(root).replace(/ xmlns="[^"]*"/,'');
}
const plugIcon=v=>(typeof v==='string' && MINI[v]) ? miniSvg(v) : sanitizeSvg(v);
function plugSanitize(m){
  const s=(v,n)=>String(v==null?'':v).slice(0,n), fin=v=>(v!=null && Number.isFinite(+v)) ? +v : null;
  if(!m || typeof m!=='object') throw new Error('no plugin description');
  const id=s(m.id,64);
  if(!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) throw new Error('id must be letters, digits, “.”, “-” or “_” (e.g. "you.cable-clip")');
  if(+m.api>PLUGIN_API) throw new Error('needs a newer Replimat (plugin api '+m.api+')');
  const opt=o=>({value:s(o && typeof o==='object' ? o.value : o,40), label:s(o && typeof o==='object' ? (o.label!=null?o.label:o.value) : o,30),
    icon:o && plugIcon(o.icon) || null});
  const seen=new Set(), params=[];
  (Array.isArray(m.params)?m.params:[]).slice(0,80).forEach(q=>{
    if(!q || !/^[A-Za-z_]\w{0,40}$/.test(q.key) || seen.has(q.key)) throw new Error('param keys must be unique identifiers ('+s(q&&q.key,40)+')');
    seen.add(q.key);
    const type=['number','choice','bool','text'].includes(q.type) ? q.type : q.options ? 'choice' : typeof q.default==='boolean' ? 'bool' : 'number';
    const p={key:q.key, type, label:s(q.label||q.key,40), unit:s(q.unit,8), group:s(q.group,40), help:s(q.help,240),
      icon:plugIcon(q.icon), cond:!!q.cond, min:fin(q.min), max:fin(q.max), step:fin(q.step), fitDefault:!!q.fit};
    if(type==='choice'){ p.options=(Array.isArray(q.options)?q.options:[]).slice(0,12).map(opt).filter(o=>o.value!=='');
      if(!p.options.length) throw new Error('choice “'+q.key+'” has no options');
      p.default=p.options.some(o=>o.value===String(q.default)) ? String(q.default) : p.options[0].value; }
    else if(type==='bool') p.default=!!q.default;
    else if(type==='text') p.default=s(q.default,200);
    else { p.default=fin(q.default)!=null ? +q.default : (p.min!=null ? p.min : 0); if(!(p.step>0)) p.step=1; }
    params.push(p);
  });
  return {id, name:s(m.name||id,60), version:s(m.version||'0.0.0',20), description:s(m.description,300), author:s(m.author,80),
    icon:plugIcon(m.icon), params, hasBlueprint:!!m.hasBlueprint, category:s(m.category,30),
    modes:(Array.isArray(m.modes)?m.modes:[]).slice(0,4).map(opt).filter(o=>o.value!=='')};
}

/* ---- registry ---- */
const PREF={fit:(()=>{ try{ const v=+localStorage.getItem('replimat.fit'); return v>0 && v<2 ? v : 0.2; }catch(e){ return 0.2; } })()};
const PL={rev:0, list:[], cur:null, params:{}, res:null, err:null, busy:false, again:false, bp:{}, bpLast:{}, bpBusy:null, maxBuild:null};
const plugById=id=>PL.list.find(x=>x.id===id)||null;
const plugDef=()=>{ const e=plugById(PL.cur); return e && e.man; };
function plugModes(){ const d=plugDef(); return d ? d.modes : []; }
const plugModeOpts=()=>plugModes().map(o=>({value:o.value, label:escH(o.label), icon:o.icon||PLUG_DOT}));
async function plugRegister(src, builtin, probe){
  const host=new PlugHost(src);
  try{
    const man=plugSanitize((probe ? await probe.manifestOf(src) : await host.load()).manifest);
    const old=plugById(man.id); if(old){ old.host.stop(); PL.list.splice(PL.list.indexOf(old),1); }
    const e={id:man.id, man, src, builtin:!!builtin, host, rev:++PL.rev};
    PL.list.push(e); host.stop();                                // the worker restarts when the plugin is opened
    return e;
  }catch(err){ host.stop(); throw err; }
}
const plugErr=e=>(e.line ? 'line '+e.line+': ' : '')+e.message;
async function plugInstall(src, from, opt={}){
  if(typeof src!=='string' || !src.trim()) throw new Error('empty file');
  if(src.length>2e6) throw new Error('file is larger than 2 MB');
  const probe=new PlugHost(src); let man;
  try{ man=plugSanitize((await probe.load()).manifest); }catch(e){ throw new Error(plugErr(e)); } finally{ probe.stop(); }
  const old=plugById(man.id);
  if(old && old.builtin) throw new Error('“'+man.id+'” is the id of a built-in plugin — pick another id');
  if(old && !opt.live && !confirm('Replace “'+old.man.name+'” '+old.man.version+' with version '+man.version+(from?' from '+from:'')+'?')) return null;
  await IDB.putPlugin({id:man.id, src, installed:Date.now()});
  const e=await plugRegister(src,false);
  if(PL.cur===e.id) plugOpen(e.id, PL.params, S.mode, true);    // same view; the old model stays up until the new one is built
  drawPlugList(); if(!opt.live) toast('Installed “'+man.name+'” '+man.version);
  return e;
}
async function plugRemove(id){
  const e=plugById(id); if(!e || e.builtin) return;
  if(!confirm('Remove the “'+e.man.name+'” plugin? Models saved with it stay in your library and open again if you reinstall it.')) return;
  await IDB.delPlugin(id); e.host.stop(); PL.list.splice(PL.list.indexOf(e),1);
  if(PL.cur===id) plugClose(); drawPlugList();
}
function plugDefaults(d){ const o={}; d.params.forEach(q=>{ o[q.key]=q.fitDefault ? PREF.fit : q.default; }); return o; }
/* values as the controls show them (bool → 'on'/'off'), clamped to min/max */
function plugValues(){
  const d=plugDef(), r={}; if(!d) return r;
  d.params.forEach(q=>{ let v=PL.params[q.key];
    if(q.type==='number'){ v=(v!=null && Number.isFinite(+v)) ? +v : q.default; if(q.min!=null) v=Math.max(q.min,v); if(q.max!=null) v=Math.min(q.max,v); }
    else if(q.type==='bool') v=v===true||v==='on' ? 'on' : 'off';
    else if(q.type==='text') v=String(v==null ? q.default : v).slice(0,200);
    else v=q.options.some(o=>o.value===String(v)) ? String(v) : q.default;
    r[q.key]=v; });
  return r;
}
function plugArgs(){ const d=plugDef(), r=plugValues(); d.params.forEach(q=>{ if(q.type==='bool') r[q.key]=r[q.key]==='on'; }); return r; }
function plugOpen(id, params, mode, keep){
  const e=plugById(id); if(!e) return false;
  if(PL.cur && PL.cur!==id){ const o=plugById(PL.cur); if(o) o.host.stop(); }
  PL.cur=id; PL.params=Object.assign(plugDefaults(e.man), params||{}); PL.err=null; PL.failedSig=null; PL.bp={}; PL.maxBuild=null;
  if(!keep) PL.res=null;
  S.sel='pl'; S.mode=(mode && e.man.modes.some(m=>m.value===mode)) ? mode : (e.man.modes[0] ? e.man.modes[0].value : 'default');
  syncPlugPane(); if(!keep) render._placed=false; renderCards(); render(); return true;
}
function plugClose(){
  const o=plugById(PL.cur); if(o) o.host.stop();
  PL.cur=null; PL.res=null; PL.err=null; PL.bp={}; syncPlugPane(); renderCards(); render();
}
function plugSig(tier){ const e=plugById(PL.cur); return JSON.stringify([PL.cur, e.man.version, e.rev, plugArgs(), S.mode, tier, PREF.fit]); }
/* preview build: render() asks, the worker answers later, render() runs again with the result */
async function plugRequest(){
  if(PL.busy){ PL.again=true; return; }
  const e=plugById(PL.cur); if(!e) return;
  const sig=plugSig(Q.tier); if(PL.res && PL.res.sig===sig && !PL.err) return;
  if(PL.failedSig===sig) return;                               // same inputs failed already — wait for an edit
  PL.busy=true; PL.again=false;
  try{
    const d=plugCheck(await e.host.build({t:'build', params:plugArgs(), mode:S.mode, tier:Q.tier, fit:PREF.fit}));
    if(PL.cur===e.id){
      const was=PL.res && PL.res.hidden.join();
      PL.res={sig, id:e.id, parts:d.parts, geos:d.geos, hidden:d.hidden, summary:d.summary.slice(0,120)}; PL.err=null; PL.failedSig=null;
      if(was!==PL.res.hidden.join()) renderCards(); else refreshCards();
      plugNote(); render();
    }
  }catch(err){
    if(PL.cur===e.id && err.message!=='stopped'){ PL.err=plugErr(err); PL.failedSig=sig; refreshCards(); plugNote(); }
  }finally{
    PL.busy=false;
    if(PL.again && PL.cur) plugRequest();
  }
}
function plugList(){
  if(!PL.cur) return [];
  plugRequest();
  const R=PL.res; if(!R || R.id!==PL.cur) return [];
  const d=plugDef(), list=[];
  let x=0, prev=0;
  R.parts.forEach((q,i)=>{
    const pos=R.geos[q.geo]; if(!pos || !pos.length) return;
    let lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
    for(let k=0;k<pos.length;k+=3) for(let c=0;c<3;c++){ const v=pos[k+c]; if(v<lo[c]) lo[c]=v; if(v>hi[c]) hi[c]=v; }
    const w=(hi[0]-lo[0])/2;
    let off;
    if(q.at) off=q.at;
    else { if(list.length) x+=prev+4+w; off=[x-(lo[0]+hi[0])/2, -(lo[1]+hi[1])/2, 0]; prev=w; }
    const name=fileSlug(q.name).replace(/[^\w.-]+/g,'_').replace(/^[._-]+/,'').toLowerCase()||'part', geo=q.geo;
    list.push({id:'pp'+i, kind:'plug', name, o:{plug:PL.cur, ver:d.version, args:plugArgs(), mode:S.mode, geo}, h:hi[2]-lo[2],
      maxR:Math.max(hi[0]-lo[0], hi[1]-lo[1])/2, off, build:()=>({p:pos}), buildAsync:tier=>plugMaxGeo(tier, geo)});
  });
  return list;
}
/* a worker's reply is untrusted data: keep only well-formed triangles, finite numbers and short strings */
function plugCheck(d){
  const fin=v=>typeof v==='number' && Number.isFinite(v);
  const geos=(Array.isArray(d.geos)?d.geos:[]).map(g=>g instanceof Float32Array && g.length%9===0 && g.every(Number.isFinite) ? g : new Float32Array(0));
  const parts=(Array.isArray(d.parts)?d.parts:[]).slice(0,200).filter(q=>q && Number.isInteger(q.geo) && q.geo>=0 && q.geo<geos.length)
    .map(q=>({name:String(q.name||'part').slice(0,60), geo:q.geo, at:Array.isArray(q.at) && q.at.length===3 && q.at.every(fin) ? q.at.slice() : null}));
  const bp={}; if(d.bp && typeof d.bp==='object') ['front','top','right'].forEach(v=>{ const b=d.bp[v]; if(!b) return;
    bp[v]={dims:(Array.isArray(b.dims)?b.dims:[]).slice(0,60).filter(x=>x && (x.dir==='h'||x.dir==='v') && [x.a,x.b,x.at,x.off].every(fin))
             .map(x=>({dir:x.dir, a:x.a, b:x.b, at:x.at, off:x.off, key:typeof x.key==='string' ? x.key : null})),
      notes:(Array.isArray(b.notes)?b.notes:[]).slice(0,40).filter(n=>n && fin(n.x) && fin(n.y) && typeof n.key==='string')
             .map(n=>({x:n.x, y:n.y, key:n.key, label:String(n.label||n.key).slice(0,24)})),
      outlines:(Array.isArray(b.outlines)?b.outlines:[]).slice(0,500).map(o=>({closed:!!(o&&o.closed),
        pts:(o && Array.isArray(o.pts) ? o.pts : []).filter(q=>Array.isArray(q) && fin(q[0]) && fin(q[1])).map(q=>[q[0],q[1]])})).filter(o=>o.pts.length>1)}; });
  const auto={}; if(d.auto && typeof d.auto==='object') ['front','top','right'].forEach(v=>{ const b=d.auto[v]; if(!b) return;
    auto[v]={dims:(Array.isArray(b.dims)?b.dims:[]).slice(0,80).filter(x=>x && typeof x.key==='string' && Number.isInteger(x.geo) && (x.dir==='h'||x.dir==='v')
               && ['top','bottom','left','right'].includes(x.side) && [x.a,x.b,x.c].every(fin)).map(x=>({key:x.key, geo:x.geo, dir:x.dir, side:x.side, a:x.a, b:x.b, c:x.c})),
      notes:(Array.isArray(b.notes)?b.notes:[]).slice(0,80).filter(n=>n && typeof n.key==='string' && Number.isInteger(n.geo) && fin(n.x) && fin(n.y))
               .map(n=>({key:n.key, geo:n.geo, x:n.x, y:n.y, label:String(n.label||n.key).slice(0,24)}))}; });
  return {parts, geos, bp, auto, summary:typeof d.summary==='string' ? d.summary : '',
    hidden:Array.isArray(d.hidden) ? d.hidden.filter(k=>typeof k==='string') : []};
}
/* full-resolution geometry for export: one worker build shared by every part of the model */
function plugMaxGeo(tier, geo){
  const e=plugById(PL.cur), sig=plugSig(tier);
  if(!PL.maxBuild || PL.maxBuild.sig!==sig)
    PL.maxBuild={sig, p:e.host.build({t:'build', params:plugArgs(), mode:S.mode, tier, fit:PREF.fit}, 180000).then(plugCheck)};
  return PL.maxBuild.p.then(d=>d.geos[geo], err=>{ PL.maxBuild=null; toast('Export failed: '+plugErr(err)); throw err; });
}

/* ---- blueprint: outlines traced from the model's edges, plus whatever dimensions the plugin declares ---- */
const BP_VIEW={front:{u:0, v:2, dir:[0,-1,0]}, top:{u:0, v:1, dir:[0,0,1]}, right:{u:1, v:2, dir:[1,0,0]}};
/* a small depth buffer of the whole model in this view, so edges behind a surface draw dashed */
function bpDepth(items, view){
  const V=BP_VIEW[view], d=V.dir;
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
  items.forEach(({pos,off})=>{ for(let i=0;i<pos.length;i+=3){ const u=pos[i+V.u]+off[V.u], v=pos[i+V.v]+off[V.v];
    if(u<u0)u0=u; if(u>u1)u1=u; if(v<v0)v0=v; if(v>v1)v1=v; } });
  const span=Math.max(u1-u0, v1-v0, 1e-6), N=700, px=span/N, W=Math.ceil((u1-u0)/px)+3, H=Math.ceil((v1-v0)/px)+3;
  const zb=new Float32Array(W*H).fill(-Infinity);
  const gx=u=>(u-u0)/px+1, gy=v=>(v-v0)/px+1;
  items.forEach(({pos,off})=>{
    for(let t=0;t<pos.length;t+=9){
      const P=[0,3,6].map(k=>{ const x=pos[t+k]+off[0], y=pos[t+k+1]+off[1], z=pos[t+k+2]+off[2], q=[x,y,z];
        return [gx(q[V.u]), gy(q[V.v]), x*d[0]+y*d[1]+z*d[2]]; });
      const [a,b,c]=P, den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]); if(Math.abs(den)<1e-12) continue;
      const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))), x1=Math.min(W-1,Math.ceil(Math.max(a[0],b[0],c[0])));
      const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))), y1=Math.min(H-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){
        const l1=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den, l2=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den, l3=1-l1-l2;
        if(l1<-1e-6||l2<-1e-6||l3<-1e-6) continue;
        const z=l1*a[2]+l2*b[2]+l3*c[2], i=y*W+x; if(z>zb[i]) zb[i]=z; }
    }
  });
  const eps=span*0.004;
  // a point is visible unless every nearby cell holds something nearer (the min over 3×3 lets silhouettes through)
  return (u,v,depth)=>{ const x=Math.round(gx(u)), y=Math.round(gy(v)); let m=Infinity;
    for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++){ const X=x+i, Y=y+j; m=Math.min(m, X<0||Y<0||X>=W||Y>=H ? -Infinity : zb[Y*W+X]); }
    return depth>=m-eps; };
}
function meshEdges(pos, off, view, seen){
  const V=BP_VIEW[view], q=1e4, ids=new Map(), P=[];
  const vid=(x,y,z)=>{ const k=Math.round(x*q)+','+Math.round(y*q)+','+Math.round(z*q); let i=ids.get(k);
    if(i===undefined){ i=P.length; ids.set(k,i); P.push([x+off[0],y+off[1],z+off[2]]); } return i; };
  const N=[], edges=new Map();
  for(let t=0;t<pos.length;t+=9){
    const a=vid(pos[t],pos[t+1],pos[t+2]), b=vid(pos[t+3],pos[t+4],pos[t+5]), c=vid(pos[t+6],pos[t+7],pos[t+8]);
    if(a===b||b===c||a===c) continue;
    const A=P[a],B=P[b],C=P[c], ux=B[0]-A[0],uy=B[1]-A[1],uz=B[2]-A[2], vx=C[0]-A[0],vy=C[1]-A[1],vz=C[2]-A[2];
    let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const L=Math.hypot(nx,ny,nz); if(L<1e-12) continue;
    const f=N.length; N.push([nx/L,ny/L,nz/L]);
    [[a,b],[b,c],[c,a]].forEach(([i,j])=>{ const k=i<j?i+'|'+j:j+'|'+i; const e=edges.get(k); if(e) e.push(f); else edges.set(k,[f]); });
  }
  const lines=[], hidden=[], dot=n=>n[0]*V.dir[0]+n[1]*V.dir[1]+n[2]*V.dir[2];
  edges.forEach((fs,k)=>{
    if(fs.length>=2){ const n1=N[fs[0]], n2=N[fs[1]];          // keep silhouettes and creases only
      if((dot(n1)>1e-6)===(dot(n2)>1e-6) && n1[0]*n2[0]+n1[1]*n2[1]+n1[2]*n2[2]>=0.94) return; }
    const [i,j]=k.split('|'), A=P[+i], B=P[+j], s=[A[V.u],A[V.v],B[V.u],B[V.v]];
    if(Math.hypot(s[2]-s[0],s[3]-s[1])<1e-3) return;
    const dz=q=>q[0]*V.dir[0]+q[1]*V.dir[1]+q[2]*V.dir[2];
    const vis=[0.2,0.5,0.8].some(f=>seen(s[0]+(s[2]-s[0])*f, s[1]+(s[3]-s[1])*f, dz(A)+(dz(B)-dz(A))*f));
    (vis?lines:hidden).push(s);
  });
  return {lines, hidden};
}
async function plugBlueprintFor(view){
  const e=plugById(PL.cur), R=PL.res; if(!e || !R) return;
  const key=R.sig+'|'+view; if(PL.bpBusy===key) return; PL.bpBusy=key;
  try{
    const d=plugCheck(await e.host.build({t:'build', params:plugArgs(), mode:S.mode, tier:'std', views:[view], fit:PREF.fit}));
    if(!PL.res || PL.res.sig!==R.sig) return;
    const offs=plugList(), lines=[], hidden=[];
    const items=d.parts.map((q,i)=>({pos:d.geos[q.geo], off:offs[i] && offs[i].off})).filter(x=>x.pos && x.off);
    const seen=bpDepth(items, view);
    items.forEach(x=>{ const m=meshEdges(x.pos, x.off, view, seen); lines.push(...m.lines); hidden.push(...m.hidden); });
    PL.bp={[key]:{lines:chainSegs(lines), hidden:hidden.length<20000 ? chainSegs(hidden) : [], decl:d.bp && d.bp[view] || null, auto:d.auto[view] || null}};
    PL.bpLast[e.id+'|'+view]=PL.bp[key];
    if(bpVisible) renderBlueprint();
  }catch(err){ PL.err=plugErr(err); plugNote(); }
  finally{ if(PL.bpBusy===key) PL.bpBusy=null; }
}
function bpPlug(){
  const out={shapes:[], dashed:[], dims:[], cuts:[], notes:[], lines:[], hid:[]};
  if(!PL.cur || !PL.res) return out;
  // until the drawing for the current values arrives, keep showing the last one (so typing never loses its box)
  let B=PL.bp[PL.res.sig+'|'+bpAxis];
  if(!B){ plugBlueprintFor(bpAxis); B=PL.bpLast[PL.cur+'|'+bpAxis]; if(!B) return out; }
  const decl=B.decl, bind=k=>{ const id=k ? fid('pl',k) : null; return id && document.getElementById(id) ? id : null; };
  const fin=v=>Number.isFinite(v);
  if(decl && decl.outlines.length) decl.outlines.forEach(s=>out.shapes.push({pts:s.pts, closed:s.closed}));
  else { out.lines=B.lines; out.hid=B.hidden; }
  if(decl) decl.dims.forEach(d=>{ if([d.a,d.b,d.at,d.off].every(fin)) out.dims.push({dir:d.dir, a:d.a, b:d.b, at:d.at, off:d.off, bind:bind(d.key)}); });
  if(decl) decl.notes.forEach(n=>{ const b=bind(n.key); if(b && fin(n.x) && fin(n.y)) out.notes.push({x:n.x, y:n.y, bind:b, label:String(n.label).slice(0,24)}); });
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  out.lines.concat(out.shapes.map(s=>s.pts)).forEach(l=>l.forEach(p=>{ x0=Math.min(x0,p[0]); x1=Math.max(x1,p[0]); y0=Math.min(y0,p[1]); y1=Math.max(y1,p[1]); }));
  const A=!decl && B.auto;
  if(A && x1>x0){                                              // dimensions found from the geometry (see autoDims in the worker)
    const V=BP_VIEW[bpAxis], parts=plugList(), offOf=g=>{ const p=parts.find(x=>x.o.geo===g); return p ? [p.off[V.u], p.off[V.v]] : null; };
    // horizontal sizes go below the drawing (the view tabs sit above it), nested shortest first
    const n={bottom:0, left:0, right:0}, MAX={bottom:3, left:2, right:1}, done=new Set();
    const sideAt={bottom:y0, left:x0, right:x1}, sign={bottom:-1, left:-1, right:1};
    A.dims.map(d=>Object.assign({}, d, {side:d.side==='top' ? 'bottom' : d.side})).sort((p,q)=>Math.abs(p.b-p.a)-Math.abs(q.b-q.a)).forEach(d=>{
      const o=offOf(d.geo), b=bind(d.key); if(!o || !b || done.has(d.key)) return; done.add(d.key);
      const s=d.dir==='h' ? o[0] : o[1], a=d.a+s, e=d.b+s;
      if(n[d.side]>=MAX[d.side]){                              // no room on that side: a callout at the feature instead
        const lbl=(plugDef().params.find(q=>q.key===d.key)||{}).label||d.key;
        out.notes.push(d.dir==='h' ? {x:(a+e)/2, y:d.c+o[1], bind:b, label:lbl} : {x:d.c+o[0], y:(a+e)/2, bind:b, label:lbl}); return; }
      out.dims.push({dir:d.dir, a, b:e, at:sideAt[d.side], off:sign[d.side]*(30+28*n[d.side]++), bind:b});
    });
    A.notes.forEach(q=>{ const o=offOf(q.geo), b=bind(q.key); if(!o || !b || done.has(q.key)) return; done.add(q.key);
      out.notes.push({x:q.x+o[0], y:q.y+o[1], bind:b, label:q.label}); });
    // overall size, read-only, where nothing editable took the spot
    const has=len=>out.dims.some(d=>d.bind && Math.abs(Math.abs(d.b-d.a)-len)<Math.max(1e-3,len*2e-3));
    if(n.bottom<MAX.bottom && !has(x1-x0)) out.dims.push({dir:'h', a:x0, b:x1, at:y0, off:-(30+28*n.bottom), bind:null});
    if(n.left<MAX.left && !has(y1-y0)) out.dims.push({dir:'v', a:y0, b:y1, at:x0, off:-(30+28*n.left), bind:null});
  } else if(!out.dims.length && x1>x0){                        // nothing declared: overall size, read-only
    out.dims.push({dir:'h', a:x0, b:x1, at:y1, off:30, bind:null}); out.dims.push({dir:'v', a:y0, b:y1, at:x0, off:-30, bind:null});
  }
  return out;
}

/* ---- sidebar ---- */
function plugFields(d){
  const hide=new Set(PL.res && PL.res.id===d.id ? PL.res.hidden : []), out=[]; let group=null, pend=null;
  const flush=()=>{ if(pend){ out.push(pend); pend=null; } };
  d.params.forEach(q=>{
    if(hide.has(q.key)) return;
    if(q.group && q.group!==group){ flush(); group=q.group; out.push({head:q.group}); }
    const f={k:q.key, label:escH(q.label), unit:escH(q.unit), svg:q.icon||'', step:q.step, min:q.min, max:q.max, pick:q.type==='choice'||q.type==='bool'?1:0, text:q.type==='text'?1:0,
      title:escH(q.help)};
    if(f.pick || f.text){ flush(); out.push(f); return; }
    if(pend){ pend.row.push(f); flush(); } else pend={row:[f]};
  });
  flush();
  return out.map(f=>f.row && f.row.length===1 ? f.row[0] : f);
}
const PLUG_BOOL=[{value:'off',label:'Off',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="7.5" width="18" height="9" rx="4.5"/><circle cx="7.5" cy="12" r="2.6"/></svg>'},
  {value:'on',label:'On',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="7.5" width="18" height="9" rx="4.5"/><circle cx="16.5" cy="12" r="2.6" fill="currentColor"/></svg>'}];
const PLUG_DOT='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="6.5"/></svg>';
function plugCardInfo(cid){
  const d=plugDef(); if(!d) return {cid, kind:'plug', r:{}, fields:[], inh:()=>null, store:()=>{}, title:'', icon:'', summary:'', noDl:true};
  const pick={}; d.params.forEach(q=>{ if(q.type==='choice') pick[q.key]=q.options.map(o=>({value:o.value, label:escH(o.label), icon:o.icon||''}));
    else if(q.type==='bool') pick[q.key]=PLUG_BOOL; });
  return {cid, kind:'plug', r:plugValues(), fields:plugFields(d), inh:()=>null, pick, noDl:true,
    store:(k,v)=>{ PL.params[k]=v; },
    title:escH(d.name), icon:d.icon||IC.appPlug,
    summary: PL.err ? 'Error — see below' : (PL.res && PL.res.id===d.id && PL.res.summary) || d.description.slice(0,70), warn:!!PL.err};
}
function plugNote(){
  const n=document.getElementById('plugNote'), d=plugDef(); if(!n) return;
  n.className='note'+(PL.err?' perr':'');
  n.textContent = PL.err ? '⚠ '+PL.err : d ? [d.author && 'by '+d.author, 'v'+d.version, d.id].filter(Boolean).join(' · ') : '';
}
function syncPlugPane(){
  document.getElementById('plugGallery').hidden=!!PL.cur;
  document.getElementById('plugFitGroup').hidden=!!PL.cur;
  document.getElementById('plugEditor').hidden=!PL.cur;
  const pm=document.getElementById('pairMode');
  if(S.app==='plug'){ pm.options=plugModeOpts(); pm.value=S.mode; }
  plugNote(); drawPlugList();
}
const CAT_ORDER=['Calibration','Joints & hinges','Motion','Knobs & handles','Brackets & mounts','Aluminium extrusion','Electronics','Household','Hardware','Labels'];
const catRank=c=>{ const i=CAT_ORDER.indexOf(c); return i<0 ? CAT_ORDER.length : i; };
function drawPlugList(){
  const el=document.getElementById('plugList'); if(!el) return;
  const A=(act,title,svg)=>'<button type="button" class="ibtn" data-act="'+act+'" title="'+title+'">'+svg+'</button>';
  const q=(document.getElementById('plugQ')||{}).value||'', words=q.toLowerCase().split(/\s+/).filter(Boolean);
  const cat=e=>e.man.category||(e.builtin?'Examples':'Installed');
  const list=PL.list.filter(e=>{ const t=(e.man.name+' '+e.man.description+' '+cat(e)+' '+e.id).toLowerCase(); return words.every(w=>t.includes(w)); })
    .sort((a,b)=>(a.builtin-b.builtin)||catRank(cat(a))-catRank(cat(b))||cat(a).localeCompare(cat(b))||a.man.name.localeCompare(b.man.name));
  let last=null;
  el.innerHTML=list.length ? list.map(e=>{
      const m=e.man, c=cat(e), head=c!==last ? '<p class="pcat">'+escH(c)+'</p>' : ''; last=c;
      return head+'<div class="pitem" tabindex="0" data-pid="'+escH(e.id)+'" title="Open '+escH(m.name)+'">'
        +'<span class="pic">'+(m.icon||IC.appPlug)+'</span>'
        +'<span class="pt"><b>'+escH(m.name)+'</b> <span class="ver">'+escH(m.version)+(e.builtin?' · built-in':'')+'</span>'
        +'<small>'+escH(m.description||m.id)+'</small></span>'
        +'<span class="pacts">'+A('src','Download the plugin file',dlSvg())+(e.builtin?'':A('rm','Remove plugin',TRASH_SVG))+'</span></div>'; }).join('')
    : '<div class="empty">'+(words.length ? 'No plugins match “'+escH(q)+'”.' : 'No plugins installed.')+'</div>';
}
function plugFileName(e){ return fileSlug(e.id)+'.js'; }
async function pickPluginFiles(){
  if(window.showOpenFilePicker){
    try{ const hs=await showOpenFilePicker({multiple:true, types:[{description:'Replimat plugin', accept:{'text/javascript':['.js','.mjs']}}]});
      return Promise.all(hs.map(h=>h.getFile())); }
    catch(e){ if(e.name==='AbortError') return []; }
  }
  return new Promise(res=>{ const inp=document.getElementById('plugFile'); inp.value='';
    inp.onchange=()=>res([...inp.files]); inp.click(); });
}
async function installPluginFiles(files){
  let last=null;
  for(const f of files){
    try{ const e=await plugInstall(await f.text(), f.name); if(e) last=e; }
    catch(err){ toast('Couldn’t install '+f.name+': '+err.message, 7000); }
  }
  if(last){ if(S.app!=='plug') setApp('plug'); plugOpen(last.id); }
  return last;
}

