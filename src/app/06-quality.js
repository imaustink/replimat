/* ===================== preview quality =====================
   Preview detail is separate from export detail: the viewport uses Q.tier, every
   download is rebuilt at 'max'. In Auto, the starting tier comes from a quick look at
   the device, then drops a step whenever the 3D view can't hold ~60 fps. */
const TIERS=['draft','std','high','ultra','max'];
const TIER_NAME={draft:'Draft', std:'Standard', high:'High', ultra:'Ultra', max:'Max'};
const Q={mode:'auto', tier:'max', rebuiltAt:0, win:null};
function guessTier(){
  let gpu='';
  try{ const gl=renderer&&renderer.getContext(), ext=gl&&gl.getExtension('WEBGL_debug_renderer_info');
       gpu=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)):''; }catch(e){}
  if(!renderer || /swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'draft';
  const cores=navigator.hardwareConcurrency||4, mem=navigator.deviceMemory||8;
  const touch=matchMedia('(pointer: coarse)').matches;
  if(touch) return cores>=8 && mem>=6 ? 'high' : 'std';
  if(cores>=8 && mem>=8) return 'max';
  return cores>=4 ? 'ultra' : 'high';
}
function syncQualityUI(){
  const sel=document.getElementById('res'); sel.value=Q.mode;
  sel.options[0].textContent = 'Auto · '+TIER_NAME[Q.tier];
}
function setPreviewMode(mode){
  Q.mode=mode; Q.tier = mode==='auto' ? guessTier() : mode; Q.win=null;
  syncQualityUI(); render();
}
/* called every animation frame; looks at 2 s windows of steady 3D viewing */
function frameTick(){
  const now=performance.now(), w=Q.win;
  if(Q.mode!=='auto' || bpVisible || document.hidden || now-Q.rebuiltAt<800 || Q.tier===TIERS[0]){ Q.win=null; return; }
  if(!w){ Q.win={t0:now, last:now, frames:0}; return; }
  if(now-w.last>250){ Q.win=null; return; }                    // stalled (tab switch, rebuild) — start over
  w.last=now; w.frames++;
  if(now-w.t0<2000) return;
  const fps=w.frames*1000/(now-w.t0); Q.win=null;
  if(fps<50){ Q.tier=TIERS[TIERS.indexOf(Q.tier)-1]; syncQualityUI(); render(); }
}

