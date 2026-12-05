/* ============================================================
   Part cards (sidebar)
   One field vocabulary for every part, so the same quantity always
   has the same label and icon wherever it appears.
   ============================================================ */
const sv=(d,sw)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(sw||2)+'" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
const LINK_SVG=sv('<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>');
const RELINK_SVG=sv('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>');
const TRASH_SVG=sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>');
const UP_SVG=sv('<path d="M6 15l6-6 6 6"/>'), DOWN_SVG=sv('<path d="M6 9l6 6 6-6"/>');

const HEAD_OPTS=[{value:'hex',label:'Hex',icon:IC.hex},{value:'dome',label:'Dome',icon:IC.dome},
  {value:'cyl',label:'Cylinder',icon:IC.cyl},{value:'csk',label:'Flat',icon:IC.csk}];
const BODY_OPTS=[{value:'hex',label:'Hex',icon:IC.nHex},{value:'round',label:'Round',icon:IC.nRound}];
const PICK_OPTS={headStyle:HEAD_OPTS, knurl:KNURL_OPTS, body:BODY_OPTS, chamfer:NUT_CH_OPTS, tipCh:tipChOpts, headCh:headChOpts};
const BASE_LABEL={bolt:'Bolt', screw:'Socket cap screw', rod:'Threaded rod'};
const BASE_ICON={bolt:boltIcon(), screw:shcsIcon(), rod:rodIcon()};
const HEAD_NAME={hex:'Hex', dome:'Dome', cyl:'Cylinder', csk:'Flat'};

const F={
  headStyle:{k:'headStyle', label:'Head style', ic:'head', pick:1},
  headAF:{k:'headAF', label:'Size a/flats', ic:'hexAF', unit:'mm', step:0.1},
  headDia:{k:'headDia', label:'Outer Ø', ic:'odia', unit:'mm', step:0.1},
  headH:{k:'headH', label:'Height', ic:'headH', unit:'mm', step:0.1},
  len:{k:'len', label:'Length', ic:'blen', unit:'mm', step:1},
  shd:{k:'shd', label:'Outer Ø', ic:'shd', unit:'mm', step:0.1},
  shh:{k:'shh', label:'Height', ic:'shh', unit:'mm', step:0.1},
  saf:{k:'saf', label:'Socket a/flats', ic:'saf', unit:'mm', step:0.1},
  sd:{k:'sd', label:'Socket depth', ic:'sd', unit:'mm', step:0.1},
  knurl:{k:'knurl', label:'Knurling', ic:'knurl', pick:1},
  body:{k:'body', label:'Shape', ic:'head', pick:1},
  nutAF:{k:'af', label:'Size a/flats', ic:'nutAF', unit:'mm', step:0.1},
  nutOD:{k:'af', label:'Outer Ø', ic:'nutOD', unit:'mm', step:0.1},
  th:{k:'th', label:'Height', ic:'nutTh', unit:'mm', step:0.1},
  od:{k:'od', label:'Outer Ø', ic:'wod', unit:'mm', step:0.1},
  id:{k:'id', label:'Inner Ø', ic:'wid', unit:'mm', step:0.1},
  t:{k:'t', label:'Thickness', ic:'wt', unit:'mm', step:0.1},
  tipCh:{k:'tipCh', label:'Tip chamfer', ic:'cham', pick:1},
  tipChSize:{k:'tipChSize', label:'Chamfer size', ic:'chs', unit:'mm', step:0.1},
  headCh:{k:'headCh', label:'Head chamfer', ic:'cham', pick:1},
  headChSize:{k:'headChSize', label:'Chamfer size', ic:'chs', unit:'mm', step:0.1},
  chamfer:{k:'chamfer', label:'Chamfer', ic:'cham', pick:1, multi:1},
  chSize:{k:'chSize', label:'Chamfer size', ic:'chs', unit:'mm', step:0.1}
};
const chamferRow=(b,pk,sk)=>[F[pk]].concat(b[pk]&&b[pk]!=='none'?[F[sk]]:[]);
function knurlRow(keys, pat){
  if(pat==='none') return [];
  return [{row:[{k:keys[0], label:'Depth', ic:'kdepth', unit:'mm', step:0.05},
    pat==='straight' ? {k:keys[1], label:'Lines', ic:'lines', unit:'#', step:1}
                     : {k:keys[2], label:'Angle', ic:'angle', unit:'deg', step:5}]}];
}
function baseFields(b){
  if(S.base==='bolt'){
    const canK=b.headStyle==='dome'||b.headStyle==='cyl';
    return [F.headStyle, {row:[b.headStyle==='hex'?F.headAF:F.headDia, F.headH]}, F.len]
      .concat(canK ? [F.knurl].concat(knurlRow(['knurlDepth','knurlLines','knurlAngle'], b.knurl)) : [])
      .concat(b.headStyle!=='csk' ? chamferRow(b,'headCh','headChSize') : [])
      .concat(chamferRow(b,'tipCh','tipChSize'));
  }
  if(S.base==='screw') return [{row:[F.shd,F.shh]}, {row:[F.saf,F.sd]}, F.len].concat(chamferRow(b,'tipCh','tipChSize'));
  if(S.base==='rod') return [F.len].concat(chamferRow(b,'tipCh','tipChSize'));
  return [];
}
function nutFields(r){
  const round=r.body==='round';
  return [F.body, {row:[round?F.nutOD:F.nutAF, F.th]}]
    .concat(round ? [F.knurl].concat(knurlRow(['kDepth','kLines','kAngle'], r.knurl)) : [])
    .concat([F.chamfer], chActive(r.chamfer)?[F.chSize]:[]);
}
function cardInfo(cid){
  if(S.app==='gear') return gearCardInfo(cid);
  if(S.app==='box') return boxCardInfo(cid);
  if(S.app==='plug') return plugCardInfo(cid);
  if(cid==='base'){ const r=resolveBase(); return {cid, kind:S.base, r, fields:baseFields(r), inh:()=>null, store:(k,v)=>{ S.b[k]=v; }}; }
  const i=pieceIndex(cid), p=S.pieces[i], r=resolvePiece(i);
  return {cid, i, p, kind:p.kind, r, src:sourceLabel(i),
    fields: p.kind==='nut' ? nutFields(r) : [{row:[F.od,F.id]}, F.t], inh:k=>!(k in p.ov), store:(k,v)=>{ p.ov[k]=v; }};
}
function baseSummary(b){
  if(S.base==='bolt') return HEAD_NAME[b.headStyle]+' · '+(b.headStyle==='hex'?fmt(b.headAF)+' a/f':'Ø'+fmt(b.headDia))+' · '+fmt(b.len)+' long';
  if(S.base==='screw') return 'Ø'+fmt(b.shd)+' head · '+fmt(b.len)+' long';
  return fmt(b.len)+' long';
}
function pieceSummary(info){
  const r=info.r;
  if(info.kind==='nut') return (r.body==='round'?'Round · Ø'+fmt(r.af):'Hex · '+fmt(r.af)+' a/f')+' · '+fmt(r.th)+' h'
    +(r.body==='round'&&r.knurl!=='none'?' · '+r.knurl:'')+(chActive(r.chamfer)?' · chamfer':'');
  return 'Ø'+fmt(r.od)+' / Ø'+fmt(r.id)+' · '+fmt(r.t)+' t';
}
function chipHTML(info){
  if(!info.p) return '';
  const n=Object.keys(info.p.ov).length;
  return n ? '<span class="chipl cust" title="'+n+' field'+(n>1?'s':'')+' customised">'+n+' custom</span>'
           : '<span class="chipl" title="Linked — follows '+info.src+'">'+LINK_SVG+'</span>';
}
function slotHTML(info,k){
  const inh=info.inh(k);
  if(inh===null) return '';
  const src=info.src;
  return inh ? '<span class="lnk" title="Linked to '+src+'">'+LINK_SVG+'</span>'
             : '<button type="button" class="relink" data-k="'+k+'" title="Re-link to '+src+'">'+RELINK_SVG+'</button>';
}
function fieldHTML(info,d){
  const id=fid(info.cid,d.k), inh=info.inh(d.k)===true;
  const label='<label'+(d.title?' title="'+d.title+'"':'')+'>'+(d.svg==='' ? '' : '<span class="flabel-ic">'+(d.svg||miniSvg(d.ic))+'</span>')+d.label
    +'<span class="lslot">'+slotHTML(info,d.k)+'</span>'+(d.unit?'<span class="u">'+d.unit+'</span>':'')+'</label>';
  const ctl = d.text ? '<input class="inp tinp" id="'+id+'" data-k="'+d.k+'" type="text" maxlength="200" spellcheck="false" value="'+escH(info.r[d.k])+'">'
    : d.pick ? '<icon-picker id="'+id+'" data-k="'+d.k+'"'+(d.multi?' multiple':'')+(inh?' class="inh"':'')+'></icon-picker>'
    : '<input class="inp'+(inh?' inh':'')+'" id="'+id+'" data-k="'+d.k+'" type="number" step="'+d.step+'"'+(d.min!=null?' min="'+d.min+'"':'')+(d.max!=null?' max="'+d.max+'"':'')+' value="'+fmt(info.r[d.k])+'">';
  return '<div class="field" data-k="'+d.k+'">'+label+ctl+'</div>';
}
function footerHTML(info){
  const n=Object.keys(info.p.ov).length;
  return '<span>Follows '+info.src+'</span>'
    +(n?'<span>·</span><button type="button" class="linkbtn" data-act="reset">Re-link all</button>':'')
    +'<span class="sp"></span>'
    +'<button type="button" class="ibtn" data-act="up" title="Move up">'+UP_SVG+'</button>'
    +'<button type="button" class="ibtn" data-act="down" title="Move down">'+DOWN_SVG+'</button>'
    +'<button type="button" class="ibtn" data-act="del" title="Remove">'+TRASH_SVG+'</button>';
}
function cardHTML(info){
  const open=S.sel===info.cid, isBase=info.cid==='base';
  const title=info.title || (isBase?BASE_LABEL[S.base]:pieceTitle(info.i));
  const icon=info.icon || (isBase?BASE_ICON[S.base]:(info.kind==='washer'?washerIcon():info.r.body==='round'?IC.nRound:nutIcon()));
  const summary=cardSummary(info);
  let h='<div class="card'+(open?' open':'')+'" data-cid="'+info.cid+'">'
    +'<div class="card-h" role="button" tabindex="0" aria-expanded="'+open+'">'
    +'<span class="card-ic">'+icon+'</span>'
    +'<span class="card-t"><b>'+title+'</b><small'+(info.warn?' class="warn"':'')+'>'+escH(summary)+'</small></span>'
    +chipHTML(info)
    +(info.noDl?'':'<button type="button" class="ibtn" data-act="dl" title="Download this part">'+dlSvg()+'</button>')
    +'</div>';
  if(open){
    h+='<div class="card-b">';
    info.fields.forEach(f=>{ h+= f.head!=null ? '<p class="fgroup">'+escH(f.head)+'</p>' : f.row ? '<div class="row2">'+f.row.map(d=>fieldHTML(info,d)).join('')+'</div>' : fieldHTML(info,f); });
    if(info.p) h+='<div class="card-f">'+footerHTML(info)+'</div>';
    h+='</div>';
  }
  return h+'</div>';
}
function cardSummary(info){ return info.summary!=null ? info.summary : info.cid==='base' ? baseSummary(info.r) : pieceSummary(info); }
function cardIds(){
  if(S.app==='gear') return ['g0'].concat(G.pieces.map(p=>p.id));
  if(S.app==='box') return ['box','lid'].concat(X.pieces.map(p=>p.id));
  if(S.app==='plug') return PL.cur ? ['pl'] : [];
  return (S.base!=='none'?['base']:[]).concat(S.pieces.map(p=>p.id));
}
/* full rebuild — for structural changes (add/remove/reorder/open, or a picker that changes which fields show) */
function renderCards(){
  wipSoon();
  const host=document.getElementById('cards'), ids=cardIds();
  if(S.sel!==null && !ids.includes(S.sel)) S.sel=ids[0]||null;
  host.innerHTML = ids.length ? ids.map(id=>cardHTML(cardInfo(id))).join('')
    : '<div class="empty">Nothing here yet — add a nut or washer.</div>';
  host.querySelectorAll('icon-picker').forEach(el=>{
    const info=cardInfo(el.closest('.card').dataset.cid);
    const opts=(info.pick && info.pick[el.dataset.k]) || PICK_OPTS[el.dataset.k]; el.options=typeof opts==='function'?opts():opts; el.value=info.r[el.dataset.k];
  });
  document.getElementById('f-clr').hidden=!S.pieces.some(p=>p.kind==='nut');
}
/* light refresh while typing — never touches the focused input */
function refreshCards(){
  document.querySelectorAll('#cards .card').forEach(card=>{
    const info=cardInfo(card.dataset.cid);
    const sm=card.querySelector('.card-t small'); sm.textContent=cardSummary(info); sm.classList.toggle('warn',!!info.warn);
    const chip=card.querySelector('.chipl'); if(chip) chip.outerHTML=chipHTML(info);
    card.querySelectorAll('.field[data-k]').forEach(fd=>{
      const k=fd.dataset.k, ctl=fd.querySelector('.inp,icon-picker');
      if(ctl.tagName==='ICON-PICKER'){ if(ctl.value!==info.r[k]) ctl.value=info.r[k]; }
      else if(document.activeElement!==ctl) ctl.value=ctl.classList.contains('tinp') ? info.r[k] : fmt(info.r[k]);
      ctl.classList.toggle('inh', info.inh(k)===true);
      fd.querySelector('.lslot').innerHTML=slotHTML(info,k);
    });
    const ft=card.querySelector('.card-f'); if(ft) ft.innerHTML=footerHTML(info);
  });
}
function setVal(cid,k,v,isPick){
  const info=cardInfo(cid), p=info.p;
  if(!p || info.inh(k)===null){ info.store(k,v); return; }
  if(isPick){ delete p.ov[k]; if(cardInfo(cid).r[k]!==v) p.ov[k]=v; }   // picking the inherited value stays linked
  else p.ov[k]=v;
}


