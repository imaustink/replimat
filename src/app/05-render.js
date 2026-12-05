/* ===================== render (3D) ===================== */
let exportGroups=[], lastParts=[];
let _deb=null;                       // a render waiting out debounced() (typing): any render makes it moot
function render(){
  if(_deb){ clearTimeout(_deb); _deb=null; }
  applyRes(Q.tier);                                            // preview detail (some part params depend on it); exports rebuild at max
  const list=buildPartsList(); placeParts(list);
  exportGroups=groupParts(list); lastParts=list;
  exportGroups.forEach(g=>{ try{ g.pos=g.part.build(g.part.o).p; }catch(err){ console.error(err); g.pos=[]; } });
  pruneExportCache();
  Q.rebuiltAt=performance.now();
  document.getElementById('arrange').hidden = S.app==='plug' ? !plugModes().length : list.length<2;
  document.getElementById('hudSize').textContent=hudLabel();
  if(S.app==='gear') document.getElementById('gearNote').innerHTML=gearNoteHTML(list);
  updateDock();
  if(typeof syncFileBar==='function' && CUR.saved!==null) syncFileBar();
  wipSoon();
  if(!scene){ if(bpVisible) renderBlueprint(); return; }        // no WebGL: exports still work

  if(mesh){ scene.remove(mesh); mesh.traverse(c=>{ if(c.geometry) c.geometry.dispose(); if(c.material) c.material.dispose(); }); mesh=null; }
  if(!list.length){
    document.getElementById('hudTri').textContent='—'; document.getElementById('hudDim').textContent='—';
    if(bpVisible) renderBlueprint(); return;
  }
  mesh=new THREE.Group();
  const mat=new THREE.MeshStandardMaterial({color:new THREE.Color(cssVar('--steel-a')), metalness:0.72, roughness:0.38, side:THREE.DoubleSide});
  const geos=new Map();
  let min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity], triTotal=0;
  list.forEach(pt=>{
    const g=pt.group; let geo=geos.get(g);
    if(!geo){ geo=new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(g.pos),3));
      geo.computeVertexNormals(); geo.computeBoundingBox(); geos.set(g,geo); }
    triTotal+=g.pos.length/9;
    const m=new THREE.Mesh(geo,mat); m.position.set(pt.off[0],pt.off[1],pt.off[2]); m.rotation.order='ZYX';   // turn about x, then z
    if(pt.rx) m.rotation.x=pt.rx; if(pt.rz) m.rotation.z=pt.rz;
    mesh.add(m); m.updateMatrix();
    const bb=geo.boundingBox.clone().applyMatrix4(m.matrix), lo=[bb.min.x,bb.min.y,bb.min.z], hi=[bb.max.x,bb.max.y,bb.max.z];
    for(let i=0;i<3;i++){ min[i]=Math.min(min[i],lo[i]); max[i]=Math.max(max[i],hi[i]); }
  });
  const c=[(min[0]+max[0])/2,(min[1]+max[1])/2,(min[2]+max[2])/2];
  mesh.position.set(-c[0],-c[1],-c[2]);
  scene.add(mesh);

  const dx=max[0]-min[0], dy=max[1]-min[1], dz=max[2]-min[2];
  rebuildGrid(Math.max(dx,dy));
  grid.position.set(0,0,-dz/2);
  const R=0.5*Math.hypot(dx,dy,dz), dist=R/Math.sin((camera.fov*Math.PI/180)/2)*0.62;
  if(!render._placed){ camera.position.set(dist*0.75,-dist*0.9,dist*0.55); controls.target.set(0,0,0); render._placed=true; }
  controls.minDistance=R*0.25; controls.maxDistance=dist*4;
  document.getElementById('hudTri').textContent=triTotal.toLocaleString();
  document.getElementById('hudDim').textContent=`${dx.toFixed(1)}×${dy.toFixed(1)}×${dz.toFixed(1)}`;
  if(bpVisible) renderBlueprint();
}

