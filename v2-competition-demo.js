/* Competition presentation over the existing network and inference results. */
(function(root){
"use strict";
const id="RIDGEWAY-GRAVITY-15",url="data/demo/Ridgeway_Gravity_15.json?v=1";
const digest="bfbd7eedded12038b9d46de326ce9abe1c26c28fa5f7c816e92e2a41eb66604f";
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let loaded;
async function load(){
 if(!loaded)loaded=(async()=>{
  const response=await fetch(url,{cache:"no-store"});
  if(!response.ok)throw Error("Competition demo is unavailable (HTTP "+response.status+").");
  const text=await response.text(),I=root.SubterraIntegrity;
  if(I.hashText(text)!==digest)throw Error("Competition demo digest differs from the reviewed survey package.");
  const bundle=JSON.parse(text);
  if(bundle.schema!=="subterra-competition-demo/1"||bundle.scenarioId!==id||bundle.stages.length!==4||
     bundle.stages.some(({project},i)=>project.id!==id||project.demo?.stage!==i||project.manholes.length!==15||!project.simulationFlag))
   throw Error("Unexpected competition survey package.");
  return bundle;
 })().catch(error=>{loaded=null;throw error;});
 return loaded;
}
function project(bundle,index){
 const stage=bundle.stages[index];
 if(!stage)throw Error("Unknown competition survey round.");
 return root.SubterraProjectStorage.restore(JSON.stringify(stage.project));
}
function roundPicker(bundle,index){
 return '<div class="demo-rounds" aria-label="Competition survey rounds">'+bundle.stages.map((item,i)=>
  '<button type="button" data-action="competition-stage" data-index="'+i+'" aria-pressed="'+(index===i)+'"><b>R'+i+'</b><span>'+
  safe(item.title)+'</span></button>').join("")+'</div>';
}
function review(network,inference){
 const candidates=new Map(network.candidates.map(c=>[c.id,c]));
 const scopes=inference?.scopes??[];
 const inferred=[],unresolved=[];
 for(const scope of scopes){
  const selected=scope.conclusions?.conditionalInference;
  if(selected&&candidates.has(selected.candidateId))inferred.push(candidates.get(selected.candidateId));
  for(const c of scope.conclusions?.namedSurvivors??[]){
   if(c.candidateId!==selected?.candidateId&&c.inExactAssignment!==false&&candidates.has(c.candidateId))
    unresolved.push(candidates.get(c.candidateId));
  }
 }
 const exclusions=scopes.reduce((sum,s)=>sum+s.excludedCount,0);
 const focus=inferred.find(c=>c.from.assetId==="MH-07"&&c.to.assetId==="MH-09")??inferred[0]??null;
 const next=scopes.find(s=>s.id==="downstream")?.measurement??scopes.find(s=>s.measurement)?.measurement??null;
 return {inferred,unresolved,exclusions,focus,next,unresolvedScopes:scopes.filter(s=>!s.conclusions?.conditionalInference).length};
}
function map(p,data){
 const nodes=p.manholes.flatMap(m=>m.cover.normalized?[{id:m.id,...m.cover.normalized}]:[]);
 if(!nodes.length)return '<p class="map-empty">Compatible surveyed covers are unavailable.</p>';
 const xs=nodes.map(n=>n.x),ys=nodes.map(n=>n.y);
 const xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
 const scale=Math.min(686/Math.max(xmax-xmin,1),296/Math.max(ymax-ymin,1));
 const plot=q=>[(412+(q.x-(xmin+xmax)/2)*scale).toFixed(2),(198-(q.y-(ymin+ymax)/2)*scale).toFixed(2)];
 const branched=new Map();
 for(const c of data.inferred){
  branched.set(c.to.assetId,(branched.get(c.to.assetId)??0)+1);
 }
 const activated=new Set([...data.inferred,...data.unresolved].flatMap(c=>[c.from.assetId,c.to.assetId]));
 const draw=(lines,cls)=>lines.map(c=>{
  const [a,b]=c.geometry.vertices.map(plot);
  const mid=[(Number(a[0])+Number(b[0]))/2,(Number(a[1])+Number(b[1]))/2];
  return '<path class="demo-edge '+cls+'" d="M'+a.join(' ')+' L'+mid.join(' ')+' L'+b.join(' ')+'"><title>'+
   safe(c.from.assetId+' → '+c.to.assetId+' · '+(cls==="demo-edge-inferred"?"conditional nominal connector":"unresolved alternative"))+'</title></path>';
 }).join("");
 const dots=nodes.map(q=>{
  const [x,y]=plot(q),major=activated.has(q.id),branch=(branched.get(q.id)??0)>1;
  return '<g data-demo-manhole="'+safe(q.id)+'" class="demo-node'+(major?" demo-node-active":"")+'">'+
   (branch?'<circle class="demo-node-ring" cx="'+x+'" cy="'+y+'" r="10"/>':'')+
   '<circle cx="'+x+'" cy="'+y+'" r="'+(branch?6.5:major?5.7:4.5)+'"/>'+
   '<text x="'+(Number(x)+10)+'" y="'+(Number(y)-10)+'">'+safe(q.id)+'</text></g>';
 }).join("");
 const bar=50*scale;
 return '<svg class="demo-plan-svg" viewBox="0 0 824 418" role="img" aria-label="Ridgeway survey plan with 15 observed manholes, dashed conditional connectors and unresolved alternatives">'+
  '<defs><pattern id="ridgeway-grid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#dce8ed" stroke-width="1"/></pattern>'+
  '<marker id="ridgeway-arrow" markerUnits="userSpaceOnUse" viewBox="0 0 12 12" refX="6" refY="6" markerWidth="10" markerHeight="10" orient="auto"><path d="M1 1L10 6L1 11" fill="none" stroke="#14766b" stroke-width="2"/></marker></defs>'+
  '<rect width="824" height="418" fill="#f4f9fa"/><rect width="824" height="418" fill="url(#ridgeway-grid)"/>'+
  draw(data.unresolved,"demo-edge-unresolved")+draw(data.inferred,"demo-edge-inferred")+dots+
  '<g class="demo-map-meta"><path d="M764 82V51l-6 9m6-9 6 9" fill="none"/><text x="758" y="43">N</text>'+
  '<path d="M42 370v7h'+bar+'v-7M42 377h'+bar+'" fill="none"/><text x="42" y="395">50 m grid</text></g></svg>';
}
function render(p,bundle,network,inference,score,index){
 const data=review(network,inference),stage=bundle.stages[index];
 const headline=index===3?"Completed survey":"Survey evidence in progress";
 const selected=data.focus;
 const metric=(n,label)=>'<div><strong>'+n+'</strong><span>'+label+'</span></div>';
 const length=selected?.features.planLength.value;
 const next=data.next?.status==="READY"?data.next.title:data.next?.title??"Record opening locations and inventory";
 return '<div class="demo-overview" data-competition-overview data-stage="'+index+'">'+
  '<div class="demo-inset"><span>Round '+(index+1)+' of 4 · '+safe(stage.title)+'</span><strong>'+headline+'</strong></div>'+
  '<div class="demo-board"><section class="demo-plan" aria-label="Engineering site plan"><header><div><h2>Site plan</h2><p>'+safe(stage.summary)+'</p></div><span>EPSG:32631</span></header>'+
  map(p,data)+'<div class="demo-legend"><span><i class="demo-swatch-point"></i> Surveyed cover</span>'+
  '<span><i class="demo-swatch-inferred"></i> Conditional connector</span><span><i class="demo-swatch-unresolved"></i> Unresolved alternative</span></div>'+
  '<p class="demo-plan-note">Connectors indicate a modeled relationship between endpoints. Buried alignment and physical verification remain unresolved.</p></section>'+
  '<aside class="demo-results"><h2>Engineering assessment</h2>'+
  '<div class="demo-metrics">'+metric(network.assets.filter(a=>a.metricCompatible).length,"Surveyed manholes")+
  metric(data.inferred.length,"Conditional matches")+metric(data.exclusions,"Model exclusions")+
  (inference?metric(data.unresolvedScopes,"Unresolved scopes"):metric(network.candidates.length,"Directed candidates"))+'</div>'+
  '<div class="demo-score"><strong>'+(Number.isFinite(score)?score.toFixed(1):"—")+'<span>/100</span></strong>'+
  '<p>Selected-sector evidence coverage</p><progress max="100" value="'+(Number.isFinite(score)?score:0)+'"></progress></div>'+
  (selected?'<section class="demo-feature"><h3>'+safe(selected.from.assetId)+' → '+safe(selected.to.assetId)+'</h3>'+
   '<p>'+safe(length==null?"Unknown":length.toFixed(1)+' m nominal plan chord')+' · conditional match</p>'+
   '<button class="btn btn-primary" data-action="competition-geometry">Explore 3D &amp; Profile</button></section>':'')+
  '<div class="demo-next-observation"><b>Recommended next observation</b><span>'+safe(next)+'</span></div>'+
  '<button class="btn secondary" data-action="competition-inspect">Inspect Network &amp; Candidates</button></aside></div>'+
  '<section class="demo-survey"><h2>Survey rounds</h2>'+roundPicker(bundle,index)+'</section></div>';
}
root.SubterraCompetitionDemo=Object.freeze({id,url,load,project,roundPicker,render,review});
})(window);
