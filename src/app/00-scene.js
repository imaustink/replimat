"use strict";
/* ===================== scene ===================== */
let renderer,scene,camera,controls,mesh,grid, exportParts=[];
let bpVisible=false, bpFocus=null, bpEdit=null, bpRebuilding=false, bpAxis='front';   // blueprint projection: front | top | right
let bpScaleMode='actual';
let bpOnce={};                                        // per-render flags: dimension only the first of repeated features                             // actual (when the screen is recognised) | fit

/* Physical screen size. Browsers don't expose it, so recognise common Apple screens from their
   CSS resolution + pixel ratio and use the panel's known size. Unknown screens fall back to Fit. */
const SCREEN=(()=>{
  // iPhone / iPad: [short, long CSS px, devicePixelRatio, CSS px per inch]
  const IOS=[
    [320,568,2,163],[375,667,2,163],[414,896,2,163],                       // SE, 6–8, XR/11
    [414,736,3,153.7],                                                    // Plus models
    [375,812,3,152.7],[414,896,3,152.7],[428,926,3,152.7],                // X–11 Pro (Max), 12/13 Pro Max (12/13 mini assumed X)
    [390,844,3,153.3],[393,852,3,153.3],[402,874,3,153.3],[420,912,3,153.3],[430,932,3,153.3],[440,956,3,153.3], // 12 – 17
    [744,1133,2,163],                                                     // iPad mini 6/7
    [810,1080,2,132],[820,1180,2,132],[834,1112,2,132],[834,1194,2,132],[834,1210,2,132],[1024,1366,2,132],[1032,1376,2,132]];
  // Mac screens at DPR 2: panel width in inches → the "looks like" resolutions macOS offers for it
  const MAC=[
    [11.278,[[1024,640],[1280,800],[1440,900]]],                          // 13.3" MacBook Air / Pro
    [13.091,[[1680,1050],[1920,1200]]],                                   // 15.4" MacBook Pro
    [11.429,[[1280,832],[1470,956]]],                                     // 13.6" MacBook Air
    [12.857,[[1440,932],[1710,1112]]],                                    // 15.3" MacBook Air
    [11.906,[[1147,745],[1352,878],[1512,982],[1800,1169]]],              // 14" MacBook Pro
    [13.606,[[1312,848],[1496,967],[1728,1117],[2056,1329]]],             // 16" MacBook Pro (Apple silicon)
    [13.593,[[1344,840],[1536,960],[1792,1120],[2048,1280]]],             // 16" MacBook Pro (Intel)
    [20.550,[[2240,1260]]],                                               // 24" iMac
    [23.486,[[2560,1440]]],                                               // 27" iMac 5K / Studio Display
    [27.596,[[3008,1692]]]];                                              // Pro Display XDR
  const near=(a,b)=>Math.abs(a-b)<=2;
  function detect(){
    const ua=navigator.userAgent, dpr=window.devicePixelRatio||1;
    const touch=(navigator.maxTouchPoints||0)>1;
    const ios=/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch);
    const mac=/Macintosh/.test(ua) && !touch;
    const w=Math.min(screen.width,screen.height), h=Math.max(screen.width,screen.height);
    if(ios){
      const e=IOS.find(r=>near(r[0],w)&&near(r[1],h)&&r[2]===Math.round(dpr));
      return e ? e[3]/25.4 : 0;
    }
    if(mac && dpr>=1.5){                                 // non-Retina screens are external monitors — unknown
      // browser zoom changes devicePixelRatio; the screen may be reported zoomed or not
      const z=dpr/2;
      for(const [inch,res] of MAC) for(const [rw,rh] of res){
        if(near(rw,screen.width)&&near(rh,screen.height)) return rw/inch/25.4/z;
        if(z!==1 && near(rw,screen.width*z)&&near(rh,screen.height*z)) return screen.width/inch/25.4;
      }
    }
    return 0;
  }
  let v=detect();
  addEventListener('resize',()=>{ const n=detect(); if(n!==v){ v=n; if(bpVisible){ document.getElementById('bpscale').hidden=!v; renderBlueprint(); } } });
  return { pxPerMm:()=>v, known:()=>v>0 };
})();
const canvas=document.getElementById('gl');
let glLost=false;
function cssVar(n){ return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

function initGL(){
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  scene=new THREE.Scene();
  camera=new THREE.PerspectiveCamera(42,1,0.1,5000);
  camera.up.set(0,0,1);
  controls=new THREE.OrbitControls(camera,canvas);
  controls.enableDamping=true; controls.dampingFactor=0.09;
  controls.addEventListener('change',()=>wipSoon());          // remember the camera with the rest of the work in progress
  scene.add(new THREE.HemisphereLight(0xffffff,0x404654,0.85));
  const key=new THREE.DirectionalLight(0xffffff,1.0); key.position.set(60,-40,90); scene.add(key);
  const rim=new THREE.DirectionalLight(0xbcd0ff,0.5); rim.position.set(-70,50,20); scene.add(rim);
  resize(); window.addEventListener('resize',resize);
  // the browser can drop the GPU context (memory pressure, GPU reset) — the canvas then goes blank.
  // Ask for it back, step preview detail down, and rebuild the meshes once it returns.
  const lostMsg=document.createElement('div'); lostMsg.hidden=true;
  lostMsg.style.cssText='position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;color:var(--muted);font-size:13px;line-height:1.5;pointer-events:none';
  lostMsg.textContent='The browser reset the 3D view (graphics memory). Restoring…  If it stays blank, save (⌘S) and reload the page.';
  canvas.parentNode.appendChild(lostMsg);
  canvas.addEventListener('webglcontextlost',e=>{ e.preventDefault(); glLost=true; lostMsg.hidden=false; console.warn('WebGL context lost'); });
  canvas.addEventListener('webglcontextrestored',()=>{ glLost=false; lostMsg.hidden=true;
    if(Q.mode==='auto' && Q.tier!==TIERS[0]) Q.tier=TIERS[TIERS.indexOf(Q.tier)-1];
    syncQualityUI(); resize(); render(); });
  (function loop(){ requestAnimationFrame(loop); if(glLost) return; controls.update(); renderer.render(scene,camera); frameTick(); })();
}
function resize(){
  const r=canvas.getBoundingClientRect();
  renderer.setSize(r.width,r.height,false);
  camera.aspect=r.width/Math.max(1,r.height); camera.updateProjectionMatrix();
  if(bpVisible) renderBlueprint();
}

function rebuildGrid(size){
  if(grid){ scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); }
  const g=Math.max(20, Math.ceil(size/10)*10*2);
  grid=new THREE.GridHelper(g, g/5, new THREE.Color(cssVar('--line')), new THREE.Color(cssVar('--line')));
  grid.rotation.x=Math.PI/2; grid.material.opacity=0.5; grid.material.transparent=true;
  scene.add(grid);
}

/* largest XY radius a bolt occupies (head corners vs round head vs shank) */
function boltMaxR(o){
  const style=o.headStyle||'hex';
  const headR = style==='hex' ? (o.headAF/2)/Math.cos(Math.PI/6) : (o.headDia||o.dia)/2;
  return Math.max(o.dia/2, headR);
}
/* largest XY radius a nut occupies (round body circumscribes the hex) */
function nutMaxR(o){ return o.nutBody==='round' ? o.nutAF/2 : (o.nutAF/2)/Math.cos(Math.PI/6); }

