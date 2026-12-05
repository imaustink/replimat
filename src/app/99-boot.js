/* boot — build the UI first so controls always appear, then start 3D */
buildSizeSelect();
initStaticPickers();
applyFieldIcons();
applyPreset('M6');
addPiece('nut');
addGear();
syncGearInputs();
renderCards();
try{ initGL(); }catch(err){
  console.error(err); scene=null;
  const v=document.querySelector('.view');
  if(v){ const d=document.createElement('div');
    d.style.cssText='position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;color:var(--muted);font-size:13px;line-height:1.5';
    d.textContent='3D preview unavailable here ('+err.message+'). The controls and downloads still work.';
    v.appendChild(d); }
}
S.t.clr=X.l.clr=PREF.fit; syncThreadInputs();                // clearances start at the printer fit (Plugins tab)
Q.tier=guessTier(); syncQualityUI();                          // Auto: start from what this device looks capable of
render();
{ const a0=S.app, m0=S.mode;                                  // snapshot each blank workspace for "New"
  ['fast','gear','box','plug'].forEach(a=>{ S.app=a; S.mode=APPST[a].mode; BLANK[a]=workspaceState(); }); S.app=a0; S.mode=m0; }
CUR.saved=wsKey(); syncFileBar();
Store.init().then(()=>{ if(location.hash==='#library') Lib.open(); });
wipRestore(plugInit());
