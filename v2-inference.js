/* Opt-in engineering inference using the existing survey, geometry and matching assessments. */
(function(root){
"use strict";
const M=root.SubterraInferenceMath,I=root.SubterraIntegrity,S=root.SubterraSurvey,E=root.SubterraV2;
const LEGACY="subterra-engineering-inference/1",VERSION="subterra-engineering-inference/2",DECLARATION="subterra-engineering-declarations/1",SNAPSHOT="subterra-engineering-snapshot/1";
const families=["STRAIGHT","SURVEYED_LEGS","CURVED","HIDDEN","DROP","INACTIVE"];
const regimes=["MONOTONE_GRAVITY","OTHER","UNKNOWN"];
const sorts=(records,key)=>[...records].sort((a,b)=>I.order(key(a),key(b)));
const unique=seq=>[...new Set(seq)].sort(I.order);
const text=I.text, num=Number.isFinite, copy=v=>JSON.parse(JSON.stringify(v));
const key=arr=>JSON.stringify(arr);
const portKey=pair=>key(["PORT",...pair]);
const coordinates=p=>[p.x,p.y,p.z];
const criteria={
 grade:{unit:"1",id:"G03",group:"elevation",valid:M.band},length:{unit:"m",id:"G17",group:"scope",valid:v=>M.band(v)&&v[0]>=0},
 direction:{unit:"rad",id:"G06",group:"axis",valid:v=>num(v)&&v>0&&v<=Math.PI},
 offset:{unit:"m",id:"G07",group:"axis",valid:v=>num(v)&&v>0},
 wall:{unit:"1",id:"G08",group:"wall",valid:v=>v===true},
 section:{unit:"m",id:"G13",group:"section",valid:v=>v&&
  (v.diameterToleranceM===null||num(v.diameterToleranceM)&&v.diameterToleranceM>=0)&&typeof v.constantMaterial==="boolean"&&
  (v.diameterToleranceM!==null||v.constantMaterial||v.constantExternalSection===true)},
 cover:{unit:"m",id:"G15",group:"terrain",valid:M.band},
 corridor:{unit:"m",id:"G17",group:"scope",valid:M.box}
};
const optional={G05:"INTRA_CHAMBER_TRANSITION_REQUIRES_ASSIGNED_CHANNEL_MODEL",
 G12:"CHANNEL_CONTINUITY_REQUIRES_SURVEYED_INTERNAL_CONNECTION_AND_OPERATING_STATE",
 G14:"CONTINUOUS_CURVATURE_AND_FITTING_SEARCH_UNSUPPORTED",
 G16:"CERTIFIED_OBSTACLE_AND_SWEPT_SOLID_MODEL_UNSUPPORTED",
 G19:"DIRECTED_NETWORK_SINK_AND_OPERATING_STATE_SCOPE_UNSUPPORTED",
 G20:"HYDRAULIC_SCREEN_REQUIRES_INDEPENDENT_ENERGY_SLOPE_AND_ROUGHNESS",
 G21:"DEFERRED_MASS_BALANCE_AND_HYDRAULIC_STATE"};
const groups={G01:"quality",G02:"elevation",G03:"elevation",G04:"elevation",G06:"axis",G07:"axis",G08:"wall",
 G09:"wall",G10:"wall",G11:"inventory",G13:"section",G15:"terrain",G17:"scope",G18:"topology",
 G22:"verification",G23:"quality",G24:"ranking",G25:"route",G26:"planning",G27:"validation"};
const portTuple=v=>Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==="string"&&text(x)===x&&x.length>0);
function recordList(raw,limit,parse,identity){
 if(raw==null)return [];
 if(!Array.isArray(raw)||raw.length>limit)throw Error("Invalid engineering declaration collection");
 const result=sorts(raw.map(parse),identity);
 if(new Set(result.map(identity)).size!==result.length)throw Error("Duplicate engineering declaration identity");
 return result;
}
function named(value,message){if(!text(value))throw Error(message);return text(value);}
function reference(raw){
 if(!raw||!text(raw.id)||!text(raw.version))throw Error("A scoped observation must declare the registered frame identity");
 return {id:raw.id,version:raw.version};
}
function bounds(raw){
 if(!M.box(raw.domain)||raw.unit!=="m")throw Error("Supply an ordered XYZ bound in metres");
 return {observationId:named(raw.observationId,"Supply the bound observation ID"),domain:copy(raw.domain),
  unit:"m",reference:named(raw.reference,"Supply the bound source and assumptions"),frame:reference(raw.frame)};
}
function wallRecord(raw){
 if(!["CYLINDER","RECTANGLE"].includes(raw.shape)||!Array.isArray(raw.center)||raw.center.length!==2||
  !raw.center.every(num)||!M.band(raw.z)||raw.z[0]>=raw.z[1]||!num(raw.rayMaxM)||raw.rayMaxM<=0||
  ![true,false].includes(raw.completeSideCoverage)||!["EXACT_MODEL","UNKNOWN"].includes(raw.domain)||
  !["FIELD_OBSERVED","SIMULATED"].includes(raw.sourceClass))
  throw Error("Supply finite observed wall geometry, ray domain, coverage and source");
 if(!portTuple(raw.port))throw Error("Supply the receiving aperture port");
 const faces=raw.solidFaces??[];
 if(!Array.isArray(faces)||faces.some(face=>!["U-","U+","V-","V+"].includes(face))||raw.shape==="CYLINDER"&&faces.length)
  throw Error("Solid-wall proof requires explicitly surveyed planar faces");
 const cylinder=raw.shape==="CYLINDER";
 if(cylinder?!(num(raw.radiusM)&&raw.radiusM>0):!Array.isArray(raw.halfM)||raw.halfM.length!==2||
  !raw.halfM.every(v=>num(v)&&v>0)||!num(raw.rotationRad))throw Error("Invalid chamber dimensions");
 const aperture=raw.aperture??null;
 if(aperture&&(!M.vec(aperture.center)||!num(aperture.radiusM)||aperture.radiusM<=0||
  !["U-","U+","V-","V+","CYLINDER_SIDE"].includes(aperture.face)||
  aperture.thicknessM!=null&&(!num(aperture.thicknessM)||aperture.thicknessM<0)))
  throw Error("Invalid physical aperture footprint");
 return {port:[...raw.port],shape:raw.shape,center:[...raw.center],z:[...raw.z],rayMaxM:raw.rayMaxM,
  ...(cylinder?{radiusM:raw.radiusM}:{halfM:[...raw.halfM],rotationRad:raw.rotationRad}),
  domain:raw.domain,completeSideCoverage:raw.completeSideCoverage,solidFaces:unique(faces),aperture:aperture?{
   center:[...aperture.center],radiusM:aperture.radiusM,face:aperture.face,thicknessM:aperture.thicknessM??null
  }:null,reference:named(raw.reference,"Supply the independent wall/aperture survey reference"),
  frame:reference(raw.frame),sourceClass:raw.sourceClass};
}
function sectionRecord(raw){
 if(!portTuple(raw.port)||!["FIELD_OBSERVED","SIMULATED"].includes(raw.sourceClass)||
  ![null,undefined].includes(raw.internalDiameterM)&&(!M.band(raw.internalDiameterM)||raw.internalDiameterM[0]<=0)||
  ![null,undefined].includes(raw.externalRadiusM)&&(!M.band(raw.externalRadiusM)||raw.externalRadiusM[0]<=0)||
  ![null,undefined].includes(raw.wallM)&&(!M.band(raw.wallM)||raw.wallM[0]<=0))
  throw Error("Supply available measured section intervals and physical reference");
 return {port:[...raw.port],internalDiameterM:raw.internalDiameterM?[...raw.internalDiameterM]:null,
  externalRadiusM:raw.externalRadiusM?[...raw.externalRadiusM]:null,wallM:raw.wallM?[...raw.wallM]:null,
  uniformCircular:raw.uniformCircular===true,
  material:["","UNKNOWN","UNVERIFIED","N/A","NONE","-","?"].includes(text(raw.material).toUpperCase())?null:text(raw.material).toUpperCase(),
  sourceClass:raw.sourceClass,
  reference:named(raw.reference,"Supply the measured section source"),frame:reference(raw.frame)};
}
function routeRecord(raw){
 if(!portTuple(raw.from)||!portTuple(raw.to)||!Array.isArray(raw.invertIds)||raw.invertIds.length<2||
  raw.invertIds.length>32||raw.invertIds.some(x=>!text(x))||new Set(raw.invertIds).size!==raw.invertIds.length||
  ![null,undefined].includes(raw.dropIndices)&&(!Array.isArray(raw.dropIndices)||raw.dropIndices.some(i=>
   !Number.isInteger(i)||i<0||i>=raw.invertIds.length-1)))
  throw Error("Supply a supported ordered measured invert path and optional documented drop leg indices");
 const dropIndices=raw.dropIndices?[...new Set(raw.dropIndices)].sort((a,b)=>a-b):[];
 const fittings=recordList(raw.fittings,32,fit=>{
  if(!dropIndices.includes(fit.index)||fit.unit!=="m"||!M.box(fit.outerEnvelope)||!M.box(fit.allowedVolume)||
     !["FIELD_OBSERVED","SIMULATED"].includes(fit.sourceClass))
   throw Error("A drop fitting needs a scoped outer envelope and allowed volume in metres");
  return {index:fit.index,outerEnvelope:copy(fit.outerEnvelope),allowedVolume:copy(fit.allowedVolume),unit:"m",
   frame:reference(fit.frame),sourceClass:fit.sourceClass,reference:named(fit.reference,"Document the drop fitting envelope")};
 },item=>String(item.index));
 return {from:[...raw.from],to:[...raw.to],invertIds:[...raw.invertIds],dropIndices,fittings,
  reference:named(raw.reference,"Supply the attributable route/fitting evidence")};
}
function scopeRecord(raw){
 if(!portTuple(raw.from)||!["sanitary","storm"].includes(raw.utility??"sanitary")||!regimes.includes(raw.regime)||
  !Array.isArray(raw.families)||!raw.families.length||raw.families.some(x=>!families.includes(x))||
  ![true,false].includes(raw.closed)||![true,false].includes(raw.obligation))
  throw Error("Supply a source port, route families, regime, closure and obligation");
 const receivers=recordList(raw.receivers,200,item=>{
  if(!portTuple(item)||item[0]===raw.from[0])throw Error("Use distinct receiving physical ports");
  return [...item];
 },portKey);
 if(raw.closed&&!receivers.length)throw Error("Closed scope requires an explicit receiving inventory");
 const rules=Object.entries(raw.criteria??{}).map(([name,item])=>{
  const c=criteria[name];
  if(!c||!item||!["REQUIRED","ADVISORY"].includes(item.mode)||item.unit!==c.unit||!c.valid(item.value))
   throw Error("Invalid value, mode or unit for "+name);
  return [name,{mode:item.mode,unit:c.unit,value:copy(item.value),
   ...(["length","grade"].includes(name)?{basis:item.basis==="GRID_CHORD"?"GRID_CHORD":"LOCAL_PLAN"}:{}),
   ...(name==="cover"?{extent:item.extent==="CONTINUOUS"?"CONTINUOUS":"ENDPOINTS"}:{}),
   ...(name==="corridor"?{frame:reference(item.frame)}:{})}];
 }).sort((a,b)=>I.order(a[0],b[0]));
 return {id:named(raw.id,"Supply the engineering scope ID"),utility:raw.utility??"sanitary",from:[...raw.from],receivers,
  families:unique(raw.families),regime:raw.regime,strictFall:raw.strictFall===true,
  closed:raw.closed,obligation:raw.obligation,criteria:Object.fromEntries(rules)};
}
function declaration(raw){
 if(raw?.schema!==DECLARATION||!Number.isSafeInteger(raw.revision)||raw.revision<1||!S.isUtcTime(raw.date))
  throw Error("Supply the engineering declaration version, revision and actual UTC declaration date");
 const scopes=recordList(raw.scopes,20,scopeRecord,item=>item.id);
 if(!scopes.length||new Set(scopes.map(s=>portKey(s.from))).size!==scopes.length)
  throw Error("Declare one scope per source port");
 return {schema:DECLARATION,id:named(raw.id,"Supply the declaration ID"),revision:raw.revision,
  author:named(raw.author,"Supply the declaring engineer"),date:raw.date,
  source:named(raw.source,"Supply the engineering model source or rationale"),scopes,
  bounds:recordList(raw.bounds,1500,bounds,item=>item.observationId),
  walls:recordList(raw.walls,200,wallRecord,item=>portKey(item.port)),
  sections:recordList(raw.sections,200,sectionRecord,item=>portKey(item.port)),
  routes:recordList(raw.routes,100,routeRecord,item=>key([item.from,item.to]))};
}
function declare(project,raw){
 const item=declaration(raw), history=project.engineeringDeclarations??[],previous=history.at(-1);
 if(item.revision!==(previous?.revision??0)+1||previous&&item.id!==previous.id)
  throw Error("Append the next revision to the current declaration lineage");
 return {...project,engineeringDeclarations:[...history,item]};
}
const comparableSource=record=>["FIELD_OBSERVED","SIMULATED"].includes(record?.sourceClass)&&!!text(record?.evidenceRef);
function evidenceContext(project,network,d){
 const observations=new Map(network.observations.map(pt=>[pt.observationId,pt]));
 const boundsIndex=new Map(d.bounds.map(b=>[b.observationId,b]));
 const primary=network.frame;
 const frameMatches=target=>!!primary&&target.id===primary.id&&target.version===primary.version;
 const portIndex=new Map(network.ports.map(p=>[p.id,p]));
 const active=S.activePoints(project.points,project.points);
 const byComponent=new Map();
 for(const point of active.filter(p=>observations.has(p.observationId))){
  const k=key([point.assetId,point.openingId,point.pointDefinition]);
  byComponent.set(k,[...(byComponent.get(k)??[]),{...observations.get(point.observationId),observedAt:point.observedAt}]);
 }
 function value(id){
  const pt=observations.get(id);
  if(!pt||!comparableSource(pt)||(pt.sourceClass==="SIMULATED")!==network.simulationFlag)return null;
  const xyz=coordinates(pt.normalized);
  const b=boundsIndex.get(id);
  const bounded=b&&frameMatches(b.frame)&&M.contains(b.domain,xyz)?b:null;
  return {id,xyz,box:bounded?.domain??null,ref:bounded?.reference??null,pt};
 }
 function point(port,kind,selectedId){
  const k=key([port.assetId,port.openingId,kind]);
  const available=(byComponent.get(k)??[]).filter(comparableSource);
  // Compare concurrent active claims only. Unselected alternatives never silently acquire the chosen bounds.
  const conflicts=[];
  for(const a of available){
   if(!a.observedAt)continue;
   for(const b of available){
    if(I.order(a.observationId,b.observationId)>=0||a.observedAt!==b.observedAt||a.sourceClass!==b.sourceClass)continue;
    const A=value(a.observationId),B=value(b.observationId);
    if(A?.box&&B?.box&&A.box[0].some((v,i)=>v>B.box[1][i]||B.box[0][i]>A.box[1][i]))
     conflicts.push(a.observationId,b.observationId);
   }
  }
  return {record:conflicts.length?null:value(selectedId??(available.length===1?available[0].observationId:null)),conflicts:unique(conflicts)};
 }
 const qualified=raw=>raw&&frameMatches(raw.frame)&&(raw.sourceClass==="SIMULATED")===network.simulationFlag;
 const sections=new Map(d.sections.filter(qualified).map(s=>[portKey(s.port),s]));
 const walls=new Map(d.walls.filter(qualified).map(w=>[portKey(w.port),w]));
 return {portIndex, value, point, sections,walls,frameMatches};
}
function within(interval,nominal,constraint,strict=false){
 const [lo,hi]=constraint;
 if(interval)return M.compare(interval,lo,hi,strict);
 if(!num(nominal))return {state:"UNKNOWN",violation:null};
 return {state:(lo==null||(strict?nominal>lo:nominal>=lo))&&(hi==null||nominal<=hi)?"NOMINAL_PASS":"NOMINAL_FAIL",violation:null};
}
function assessor(declaration,scope,candidate,family,version){
 const assumptions=declaration.id+"@"+declaration.revision+"/"+scope.id;
 const rows=[];
 function emit(rule,details={}){
  const {state="UNKNOWN",mode="DIAGNOSTIC",reason="EVIDENCE_OR_DECLARATION_UNAVAILABLE",records=[],references=[],
   nominal=null,unit=null,interval=null,tolerance=null,violation=null,residual=null,context=null}=details;
  const refs=unique([...references,...records.map(r=>r?.ref)].filter(Boolean));
  const evidence=unique(records.map(r=>r?.id).filter(Boolean));
  const scale=num(tolerance)?tolerance:((rule==="G06"||rule==="G07")&&Array.isArray(tolerance)?tolerance[1]:null);
  const outcome={rule_id:rule,version,candidate_id:candidate.id,route_model:family,evidence_ids:evidence,
   assumption_ids:[assumptions],dependency_group:groups[rule]??null,applicability:mode,classification:state,
   nominal_value:typeof nominal==="number"&&!num(nominal)?null:nominal,value_units:unit,admissible_interval:interval,tolerance,residual,
   evidence_sources:records.filter(Boolean).map(r=>({id:r.id,sourceClass:r.pt.sourceClass,evidenceRef:r.pt.evidenceRef})),
   certified_margin_interval:violation?[-violation[1],-violation[0]]:null,
   normalized_margin_interval:violation&&num(scale)&&scale>0?[-violation[1]/scale,-violation[0]/scale]:null,
   normalized_residual:num(residual)&&num(scale)&&scale>0?residual/scale:null,
   bound_method:interval?"OUTER_INTERVAL_WITH_NUMERICAL_GUARD":null,
   certificate:state==="FAIL_BOUNDED"?{kind:"DECLARED_MODEL_INCOMPATIBILITY",rule,reason,model:family,
    supportedBounds:records.filter(r=>r?.box).map(r=>({id:r.id,domain:r.box,source:r.ref})),references:refs,context}:null,
   limits:[reason],next_measurement_id:null,context};
  rows.push(outcome);return outcome;
 }
 function test(rule,criterion,interval,nominal,range,details={}){
  const policy=within(interval,nominal,range,details.strict);
  return emit(rule,{...policy,mode:criterion.mode,interval,nominal,unit:criterion.unit,tolerance:range,
   reason:details.reason??"DECLARED_RANGE_COMPARISON",...details});
 }
 return {rows,emit,test};
}
function z(record){return record?.box?[record.box[0][2],record.box[1][2]]:null;}
const dimensionalBasis=(scope,frame)=>frame?.horizontalCrs==="LOCAL_METRIC"||
  scope.criteria.length?.basis==="GRID_CHORD";
const compatibleExact=records=>records.every(r=>r&&M.exact(r.box));
function extentTest(env,a,b,scope,geometry,emit,test){
 const length=scope.criteria.length;
 if(!length&&!scope.criteria.corridor)return null;
 const chord=M.distance(a?.box,b?.box,2);
 const nominal=a&&b?M.norm(M.diff(b.xyz,a.xyz).slice(0,2)):null;
 if(length){
  const basis=dimensionalBasis(scope,env.network.frame);
  const result=geometry.direct?chord:geometry.length;
  const excludesAny=basis&&!result&&chord&&chord[0]>length.value[1];
  if(excludesAny)emit("G17",{state:"FAIL_BOUNDED",mode:length.mode,records:[a,b],unit:"m",nominal,interval:chord,
   tolerance:length.value,reason:"CHORD_LOWER_BOUND_EXCEEDS_DIRECT_SPAN_LIMIT",context:{basis:"HORIZONTAL_CHORD_LOWER_BOUND"}});
  else test("G17",length,basis?result:null,basis&&geometry.direct?nominal:null,length.value,{records:[a,b],
   reason:basis?"DECLARED_HORIZONTAL_DIRECT_LENGTH":"GRID_GROUND_REDUCTION_UNDOCUMENTED"});
 }
 return chord;
}
function apertureRules(env,scope,candidate,center,axis,emit){
 const criterion=scope.criteria.wall;
 if(!criterion)return;
 const wall=env.ev.walls.get(candidate.to.portId);
 const section=env.ev.sections.get(candidate.from.portId);
 const records=[center,axis],references=[wall?.reference,section?.reference].filter(Boolean);
 function out(rule,state,reason,extra={}){
  return emit(rule,{mode:criterion.mode,state,reason,records,references,...extra});
 }
 if(!wall||wall.domain!=="EXACT_MODEL"||!compatibleExact(records)){
  for(const id of ["G08","G09","G10"])out(id,"UNKNOWN","INDEPENDENT_EXACT_RAY_OR_WALL_DOMAIN_UNAVAILABLE");
  return;
 }
 const wallHit=M.finiteWall(center.xyz,M.diff(axis.xyz,center.xyz),wall);
 const context={wall,rayOrigin:center.xyz,axisPoint:axis.xyz,result:wallHit};
 if(!wall.completeSideCoverage||wallHit.state==="UNKNOWN"){
  for(const id of ["G08","G09","G10"])out(id,"UNKNOWN",wall.completeSideCoverage?wallHit.reason:"WALL_COVERAGE_INCOMPLETE",{context});
  return;
 }
 if(wallHit.state==="MISS"){
  out("G08","FAIL_BOUNDED",wallHit.reason,{context});
  out("G09","UNKNOWN","WALL_PATH_MISSES_SIDE");out("G10","UNKNOWN","WALL_PATH_MISSES_SIDE");
  return;
 }
 const entry=wallHit.entry,ap=wall.aperture;
 if(!entry){
  for(const id of ["G08","G09","G10"])out(id,"UNKNOWN","OUTSIDE_ENTRY_UNESTABLISHED",{context});
  return;
 }
 out("G08","PASS_BOUNDED","FINITE_SIDE_ENTRY",{context});
 if(!ap||ap.face!==entry.face){
  // Complete verified side coverage permits a solid-wall result only at a known aperture inventory.
  const solid=wall.solidFaces.includes(entry.face);
  const reason=solid?"ENTRY_ON_CONFIRMED_SOLID_FACE":"UNOBSERVED_APERTURE_ON_HIT_FACE";
  out("G09",solid?"FAIL_BOUNDED":"UNKNOWN",reason,{context});
  out("G10","UNKNOWN","NO_COPLANAR_APERTURE");
  return;
 }
 if(wall.shape!=="RECTANGLE"||ap.thicknessM!==0){
  out("G09","UNKNOWN","CURVED_OR_THICK_APERTURE_REQUIRES_A_THROAT_MODEL",{context});
  out("G10","UNKNOWN","CURVED_OR_THICK_APERTURE_REQUIRES_A_THROAT_MODEL",{context});
  return;
 }
 const external=section?.externalRadiusM;
 const ray=M.unit(M.diff(axis.xyz,center.xyz)),delta=M.diff(entry.xyz,ap.center),offset=M.norm(delta);
 if(!external||Math.abs(M.dot(delta,entry.normal))>M.guard(...delta,...entry.xyz)){
  out("G09","UNKNOWN","PIPE_EXTERNAL_RADIUS_OR_APERTURE_PLANE_UNQUALIFIED",{context});
  out("G10","UNKNOWN","PIPE_EXTERNAL_RADIUS_OR_APERTURE_PLANE_UNQUALIFIED",{context});
  return;
 }
 const cosine=Math.min(1,Math.abs(M.dot(ray,entry.normal)));
 const roundoff=M.guard(...center.xyz,...axis.xyz,...entry.xyz,...ap.center,entry.t);
 const lower=M.aperture(external[0],ap.radiusM,offset,cosine,roundoff);
 const upper=M.aperture(external[1],ap.radiusM,offset,cosine,roundoff);
 const interval=lower.reach&&upper.reach?[lower.reach[0],upper.reach[1]]:null;
 const fit=M.compare(interval,null,ap.radiusM);
 const normal=cosine===1&&M.norm(M.diff(ray,entry.normal.map(x=>-x)))<=M.guard(...ray);
 // The oblique full tube is one test. Keep its duplicated footprint report diagnostic.
 const fitDetails={interval,nominal:offset,residual:offset,unit:"m",tolerance:ap.radiusM,violation:fit.violation,
  context:{...context,externalRadiusM:external,offsetM:offset,cosine}};
 out("G09",normal?fit.state:"PASS_BOUNDED",normal?"NORMAL_PLANAR_CIRCULAR_FOOTPRINT":"OBLIQUE_FOOTPRINT_EVALUATED_BY_G10",fitDetails);
 out("G10",fit.state==="OVERLAP"?"UNKNOWN":fit.state,
  fit.state==="OVERLAP"?"SUFFICIENT_APERTURE_BOUNDS_INCONCLUSIVE":"PLANAR_ELLIPSE_FIT",fitDetails);
}
function sectionRules(env,scope,candidate,emit,test){
 const criterion=scope.criteria.section;
 if(!criterion)return;
 const a=env.ev.sections.get(candidate.from.portId),b=env.ev.sections.get(candidate.to.portId);
 const references=[a?.reference,b?.reference].filter(Boolean),{diameterToleranceM:t,constantMaterial,constantExternalSection}=criterion.value;
 if(constantExternalSection){
  const left=a?.externalRadiusM,right=b?.externalRadiusM;
  const intersection=left&&right?[Math.max(left[0],right[0]),Math.min(left[1],right[1])]:null;
  emit("G13",{mode:criterion.mode,state:!intersection?"UNKNOWN":intersection[0]>intersection[1]?"FAIL_BOUNDED":"PASS_BOUNDED",
   references,reason:"DECLARED_CONSTANT_EXTERNAL_CIRCULAR_SECTION",context:{left:left??null,right:right??null,intersection}});
 }
 if(t!==null){
  const d=M.subtract(a?.internalDiameterM,b?.internalDiameterM);
  test("G13",criterion,d,null,[-t,t],{references,reason:"CONSTANT_INTERNAL_SECTION_NO_REDUCER",
   context:{left:a?.internalDiameterM??null,right:b?.internalDiameterM??null}});
 }
 if(constantMaterial){
  const usable=a?.material&&b?.material;
  emit("G13",{mode:criterion.mode,state:!usable?"UNKNOWN":a.material===b.material?"PASS_BOUNDED":"FAIL_BOUNDED",
   references,reason:"DECLARED_CONSTANT_MATERIAL_NO_TRANSITION",context:{a:a?.material??null,b:b?.material??null}});
 }
 for(const section of [a,b]){
  if(!section?.uniformCircular||!section.internalDiameterM||!section.wallM)continue;
  const [lo,hi]=section.internalDiameterM,[wl,wh]=section.wallM;
  emit("G13",{state:"CALCULATED",unit:"m",interval:M.ordered(lo+2*wl,hi+2*wh,lo,hi,wl,wh),
   references:[section.reference],reason:"CIRCULAR_UNIFORM_WALL_EXTERNAL_DIAMETER"});
 }
}
function usageGroup(rows){
 const buckets=new Map();
 for(const rule of rows.filter(r=>r.applicability==="REQUIRED")){
  const g=rule.dependency_group;
  buckets.set(g,[...(buckets.get(g)??[]),rule.classification]);
 }
 const status=[...buckets.entries()].map(([id,classifications])=>({id,status:classifications.includes("FAIL_BOUNDED")?"FAIL":
  classifications.every(x=>x==="PASS_BOUNDED")?"PASS":"UNRESOLVED"}));
 const N=status.length,P=status.filter(x=>x.status==="PASS").length,U=status.filter(x=>x.status==="UNRESOLVED").length;
 return {groups:status,percent:N?[100*P/N,100*(P+U)/N]:null};
}
function coverRule(env,candidate,scope,emit,test){
 const c=scope.criteria.cover;
 if(!c)return;
 if(c.extent==="CONTINUOUS"){
  emit("G15",{mode:c.mode,reason:"CONTINUOUS_TERRAIN_AND_CROWN_NOT_ESTABLISHED"});return;
 }
 const geometry=env.geometry(candidate,{candidateId:candidate.id,search:env.network.search.limits,
  reference:"EXTERNAL_CROWN"});
 for(const end of geometry.endpoints){
  const ref=end.references.EXTERNAL_CROWN;
  const ground=ref.ground.observationIds.length===1?env.ev.value(ref.ground.observationIds[0]):null;
  const crown=ref.level.observationIds.length===1?env.ev.value(ref.level.observationIds[0]):null;
  // The existing geometry engine qualifies physical point type and nominal surface co-location.
  const sameXY=ground?.box&&crown?.box&&[0,1].every(i=>ground.box[0][i]===ground.box[1][i]&&
   ground.box[0][i]===crown.box[0][i]&&crown.box[0][i]===crown.box[1][i]);
  const eligible=ground?.pt.pointDefinition==="GROUND_SURFACE_POINT"&&crown?.pt.pointDefinition==="PIPE_EXTERNAL_CROWN";
  const depth=sameXY&&eligible?M.subtract(z(ground),z(crown)):null;
  test("G15",c,depth,ref.depth.value,c.value,{records:[ground,crown],
   reason:"COLOCATED_GROUND_MINUS_EXTERNAL_CROWN",context:{port:end.portId,reference:ref.depthDefinition}});
 }
}
function spatialEnvelope(env,candidate,scope,direct,opening,inv,emit){
 const [a,b]=opening,[ia,ib]=inv;
 const centres=[env.ev.point(env.ev.portIndex.get(candidate.from.portId),"PIPE_INTERNAL_CENTERLINE").record,
  env.ev.point(env.ev.portIndex.get(candidate.to.portId),"PIPE_INTERNAL_CENTERLINE").record];
 const sections=[env.ev.sections.get(candidate.from.portId),env.ev.sections.get(candidate.to.portId)];
 const constant=scope.criteria.section?.mode==="REQUIRED"&&scope.criteria.section.value.constantExternalSection;
 const sweep=constant&&sections.every(s=>s?.uniformCircular&&s.externalRadiusM)&&centres.every(x=>x?.box)
  ?M.projectionBox(centres[0].box,centres[1].box,Math.min(...sections.map(s=>s.externalRadiusM[1]))):null;
 const referenceLine=direct&&M.projectionBox(ia?.box,ib?.box)||null;
 const envelope=direct&&(sweep||referenceLine)||null;
 const output=envelope?{domain:envelope,reference:sweep?"STRAIGHT_SWEPT_SECTION_OUTER_BOX":"STRAIGHT_INTERNAL_INVERT_OUTER_BOX",
  alignment:"CONDITIONAL_OUTER_ENVELOPE"}:null;
 emit("G25",{state:envelope?"CALCULATED":"UNKNOWN",mode:"DIAGNOSTIC",records:[ia,ib,...centres],
  interval:null,reason:envelope?"STRAIGHT_INTERPOLATION_OUTER_BOX":"NO_BOUNDED_STRAIGHT_ENVELOPE",context:output});
 const c=scope.criteria.corridor;
 if(c){
  if(!env.ev.frameMatches(c.frame)){
   emit("G17",{mode:c.mode,reason:"CORRIDOR_FRAME_INCOMPATIBLE"});return output;
  }
  const domain=c.value;
  const distanceOf=x=>x?.box?.[0].some((n,i)=>x.box[1][i]<domain[0][i]||n>domain[1][i]);
  const outside=centres.some(distanceOf)||[a,b].some(distanceOf)||[ia,ib].some(distanceOf);
  const complete=direct&&sweep&&sweep[0].every((n,i)=>n>=domain[0][i]&&sweep[1][i]<=domain[1][i]);
  emit("G17",{state:outside?"FAIL_BOUNDED":complete?"PASS_BOUNDED":"UNKNOWN",mode:c.mode,unit:"m",
   records:[a,b,ia,ib,...centres],references:sections.map(s=>s?.reference),reason:"DECLARED_CORRIDOR_CONTAINMENT",
   context:{domain,sweptOuterBox:direct?sweep:null,endpointOutside:outside}});
 }
 return output;
}
function measureResiduals(env,candidate,scope,source,dest,emit,test){
 const direction=scope.criteria.direction,offset=scope.criteria.offset;
 if(direction){
  for(const [from,to,axis,center,end] of [[source.opening,dest.opening,source.axis,source.opening,"source"],
      [dest.opening,source.opening,dest.axis,dest.opening,"receiver"]]){
   let evaluated={nominal:null,interval:null};
   if(from&&to&&axis&&center&&axis.id!==center.id&&axis.id!==to.id) evaluated=M.direction(from,to,center,axis);
   test("G06",direction,evaluated.interval,evaluated.nominal,[null,direction.value],{
    residual:evaluated.nominal,records:[from,to,axis],reason:"INDEPENDENT_RECIPROCAL_OUTWARD_AXIS",
    context:{end,reference:"OPENING_CENTER_TO_AXIS_POINT",localReference:center?.id??null},
    });
  }
 }
 if(offset){
  const geometry=env.geometry(candidate,{candidateId:candidate.id,search:env.network.search.limits,reference:"INTERNAL_INVERT"});
  const trace=geometry.trace.points.filter(t=>t.effectiveReference==="PIPE_INVERT")
   .map(t=>env.ev.value(t.observation?.observationId??t.observationId)).filter(Boolean);
  const a=source.invert,b=dest.invert;
  if(!trace.length||!a||!b){
   const skew=source.axis&&source.opening&&dest.axis&&dest.opening?
    M.skew(source.opening.xyz,dest.opening.xyz,M.diff(source.axis.xyz,source.opening.xyz),
     M.diff(dest.axis.xyz,dest.opening.xyz)):null;
   emit("G07",{mode:offset.mode,state:"UNKNOWN",nominal:skew,unit:"m",
    reason:"INDEPENDENT_ATTRIBUTED_INVERT_TRACE_REQUIRED_SKEW_ALONE_INSUFFICIENT"});return;
  }
  for(const point of trace){
   const residual=M.pointResidual(point.xyz,a.xyz,b.xyz);
   const scatter=rec=>rec.box?Math.max(...[0,1,2].map(i=>Math.max(
    Math.abs(rec.box[0][i]-rec.xyz[i]),Math.abs(rec.box[1][i]-rec.xyz[i]))))*Math.sqrt(3):null;
   const spreads=[a,b,point].map(scatter),maxError=Math.max(spreads[0],spreads[1])+spreads[2];
   const interval=residual!=null&&spreads.every(n=>n!==null)?
    M.ordered(Math.max(0,residual-maxError),residual+maxError,...a.xyz,...b.xyz,...point.xyz):null;
   test("G07",offset,interval,residual,[null,offset.value],{records:[a,b,point],residual,
    reason:"INDEPENDENT_INVERT_TRACE_TO_FINITE_SEGMENT",context:{reference:"INTERNAL_INVERT"}});
  }
 }
}
function endpoint(env,port){
 const opening=env.ev.point(port,"OPENING_CENTER",port.centerId),invert=env.ev.point(port,"PIPE_INVERT",port.invertId);
 const axis=env.ev.point(port,"PIPE_AXIS_POINT",port.axisId);
 const records=[opening,invert,axis];
 return {opening:opening.record,invert:invert.record,axis:axis.record,conflicts:unique(records.flatMap(r=>r.conflicts))};
}
function gradeRules(env,scope,model,src,dst,emit,test){
 const a=src.invert,b=dst.invert;
 const records=[a,b], fall=M.subtract(z(a),z(b)),nom=a&&b?a.xyz[2]-b.xyz[2]:null;
 const gravity=scope.regime==="MONOTONE_GRAVITY"&&model!=="INACTIVE";
 const criterion=scope.criteria.grade;
 const direct=model==="STRAIGHT";
 const path=env.declaration.routes.find(r=>portKey(r.from)===env.candidate.from.portId&&portKey(r.to)===env.candidate.to.portId);
 const legs=["SURVEYED_LEGS","DROP"].includes(model)&&path?.invertIds.map(id=>env.ev.value(id));
 const qualifiedLegs=legs&&legs.every(r=>r?.pt.pointDefinition==="PIPE_INVERT")&&legs[0].id===a?.id&&
  legs.at(-1).id===b?.id&&(model==="DROP"?path.dropIndices.length>0:path.dropIndices.length===0);
 let horizontal=direct?M.distance(a?.box,b?.box,2):null;
 if(qualifiedLegs){
  const lengths=legs.slice(1).map((leg,i)=>M.distance(legs[i].box,leg.box,2));
  if(lengths.every(Boolean))horizontal=M.ordered(lengths.reduce((sum,l)=>sum+l[0],0),lengths.reduce((sum,l)=>sum+l[1],0));
 }
 const horizontalNominal=a&&b&&direct?M.norm(M.diff(a.xyz,b.xyz).slice(0,2)):null;
 if(gravity){
  const strict=scope.strictFall;
  test("G02",{mode:"REQUIRED",unit:"m"},fall,nom,[0,null],{records,strict,reason:"MONOTONE_MODEL_SIGNED_INVERT_FALL"});
  if(direct)test("G04",{mode:"REQUIRED",unit:"m"},fall,nom,[0,null],{records,strict,
   reason:"STRAIGHT_CONSTANT_GRADIENT_WITNESS"});
  else if(qualifiedLegs){
   for(let i=1;i<legs.length;i++){
    const u=legs[i-1],v=legs[i];
    test("G04",{mode:"REQUIRED",unit:"m"},M.subtract(z(u),z(v)),u.xyz[2]-v.xyz[2],[0,null],
     {records:[u,v],strict,references:[path.reference],reason:"SURVEYED_INVERT_LEG_SIGNED_FALL"});
    if(path.dropIndices.includes(i-1)){
     const fitting=path.fittings.find(f=>f.index===i-1);
     const fixedVertical=compatibleExact([u,v])&&u.xyz[0]===v.xyz[0]&&u.xyz[1]===v.xyz[1];
     const inside=(box,domain)=>box[0].every((x,j)=>x>=domain[0][j]&&box[1][j]<=domain[1][j]);
     const outside=(box,domain)=>box?.[0].some((x,j)=>x>domain[1][j]||box[1][j]<domain[0][j]);
     const usable=fitting&&env.ev.frameMatches(fitting.frame)&&
      (fitting.sourceClass==="SIMULATED")===env.network.simulationFlag;
     const reachesFitting=usable&&fixedVertical&&[u,v].every(r=>M.contains(fitting.outerEnvelope,r.xyz));
     const fail=reachesFitting&&[u,v].some(r=>outside(r.box,fitting.allowedVolume));
     const pass=reachesFitting&&inside(fitting.outerEnvelope,fitting.allowedVolume);
     emit("G04",{state:fail?"FAIL_BOUNDED":pass?"PASS_BOUNDED":"UNKNOWN",mode:"REQUIRED",records:[u,v],
      references:[path.reference,fitting?.reference],reason:"DECLARED_VERTICAL_DROP_AND_OUTER_FITTING_ENVELOPE",
      context:{fitting:usable?fitting:null,exactVerticalDrop:fixedVertical}});
    }
   }
  }else emit("G04",{mode:"REQUIRED",reason:"CONTINUOUS_BEND_OR_DROP_FITTING_ENVELOPE_UNESTABLISHED"});
 }else emit("G04",{reason:scope.regime==="OTHER"?"ALTERNATIVE_OPERATING_STATE_RETAINED":"ROUTE_OR_FLOW_STATE_UNRESOLVED"});
 if(criterion){
  // Native grid chord is a valid horizontal denominator only under an explicit grid-basis declaration.
  const basis=env.network.frame?.horizontalCrs==="LOCAL_METRIC"||criterion.basis==="GRID_CHORD";
  const ratio=gravity&&basis&&model!=="DROP"?M.quotient(fall,horizontal):null;
  const nominal=gravity&&basis&&horizontalNominal>0&&nom!==null?nom/horizontalNominal:null;
  const reachable=ratio&&M.height(z(a),horizontal,criterion.value);
  const chord=env.version===VERSION&&gravity&&basis&&model==="CURVED"&&fall?.[1]>0?M.distance(a?.box,b?.box,2):null;
  const upper=chord?.[0]>0?M.quotient([0,fall[1]],chord)?.[1]:null;
  // A compatible single-span monotone route is at least as long as its horizontal chord.
  if(upper!=null&&criterion.value[0]!=null&&upper<criterion.value[0])
   test("G03",criterion,[0,upper],null,[criterion.value[0],null],{records,
    reason:"MONOTONE_ROUTE_FAVORABLE_CHORD_GRADE_BELOW_REQUIRED_MINIMUM",
    context:{chord,fall,maximumAverageGrade:upper,basis:criterion.basis??"LOCAL_METRIC",eligibleForAcquisition:false}});
  else test("G03",criterion,ratio,nominal,criterion.value,{records,reason:!gravity?"GRADE_FOR_DECLARED_MONOTONE_SCOPE_ONLY":
   !basis?"GRID_GROUND_REDUCTION_UNDOCUMENTED":model==="DROP"?"GRADE_EXCLUDING_DROP_LOSS_REQUIRES_SECTION_SCOPE":"INVERT_FALL_OVER_COMPATIBLE_HORIZONTAL_LENGTH",
   context:{horizontal,receiverElevationEnvelope:reachable,eligibleForAcquisition:direct&&gravity&&basis}});
 }
 return {direct,legs:qualifiedLegs?legs:null,length:horizontal,records};
}
function model(env,scope,candidate,source,dest,family){
 const {rows,emit,test}=assessor(env.declaration,scope,candidate,family,env.version);
 const local={...env,candidate};
 const conflicts=unique([...source.conflicts,...dest.conflicts]);
 const rec=[source.invert,dest.invert,source.opening,dest.opening,source.axis,dest.axis];
 emit("G01",{state:conflicts.length?"CONFLICT":rec.some(Boolean)?"ELIGIBLE":"UNKNOWN",reason:conflicts.length?
  "CONCURRENT_BOUNDED_PHYSICAL_OBSERVATIONS_CONFLICT":"ENGINE_NORMALIZED_FRAME_AND_ATTRIBUTABLE_POINT_ID",
  records:rec,context:{conflicts}});
 emit("G23",{state:rec.some(r=>r?.box)?"DECLARED_BOUNDS_AVAILABLE":"UNKNOWN",records:rec,
  reason:"COVARIANCE_AND_EXPANDED_UNCERTAINTY_DO_NOT_DEFINE_BOUNDS"});
 const geometry=gradeRules(local,scope,family,source,dest,emit,test);
 const direct=geometry.direct;
 extentTest(local,source.invert??source.opening,dest.invert??dest.opening,scope,geometry,emit,test);
 if(direct){
  measureResiduals(local,candidate,scope,source,dest,emit,test);
  apertureRules(local,scope,candidate,source.opening,source.axis,emit);
 }else{
  for(const [id,name] of [["G06","direction"],["G07","offset"],["G08","wall"]]){
   const criterion=scope.criteria[name];
   if(criterion)emit(id,{mode:criterion.mode,reason:"UNSEARCHED_ROUTE_FAMILY_RETAINED"});
  }
 }
 sectionRules(local,scope,candidate,emit,test);
 coverRule(local,candidate,scope,emit,test);
 const envelope=spatialEnvelope(local,candidate,scope,direct,[source.opening,dest.opening],[source.invert,dest.invert],emit);
 const srcPort=env.ev.portIndex.get(candidate.from.portId),dstPort=env.ev.portIndex.get(candidate.to.portId);
 const capped=[srcPort.attributes,dstPort.attributes].some(o=>comparableSource(o)&&["SEALED","CAPPED"].includes(o.role==="CAPPED"?"CAPPED":o.condition));
 const active=family!=="INACTIVE"&&scope.regime==="MONOTONE_GRAVITY";
 const sealed=candidate.reasons.includes("DOCUMENTED_PERMANENT_SEAL");
 const wallCriterion=scope.criteria.wall;
 const fromCover=env.assets.get(srcPort.assetId),toCover=env.assets.get(dstPort.assetId);
 const summary={inventoryComplete:!!fromCover?.inventoryComplete&&!!toCover?.inventoryComplete,
  activeGravity:active,capReported:capped,reviewedSeal:sealed,roles:[srcPort.attributes.role,dstPort.attributes.role]};
 emit("G11",{state:summary.inventoryComplete?"DECLARED_INVENTORY_COMPLETE":"UNKNOWN",context:summary,
  reason:"PORT_ROLE_AND_ACTIVE_STATE_DO_NOT_ESTABLISH_BURIED_OCCUPANCY"});
 if(active&&sealed)emit("G11",{state:"FAIL_BOUNDED",mode:"REQUIRED",reason:"REVIEWED_SEAL_EXCLUDES_ACTIVE_PORT_MODEL",
  references:env.edgeMap.get(candidate.edgeId)?.constraints.flatMap(c=>c.documents.map(d=>d.ref))??[],context:summary});
 const edge=env.edgeMap.get(candidate.edgeId);
 emit("G22",{state:edge.connectivity.status,reason:"REVIEWED_RECORDS_AND_DATED_FLOW_SEPARATE_FROM_CONDITIONAL_INFERENCE",
  references:edge.connectivity.documents.map(d=>d.ref),context:{physicalVerification:"UNESTABLISHED",
   traceObservationIds:candidate.features.trace.observationIds,flow:edge.hydraulicFlow.status}});
 const hard=rows.filter(r=>r.applicability==="REQUIRED"),exclusions=hard.filter(r=>r.classification==="FAIL_BOUNDED");
 const fixed=direct&&geometry.length?.[0]>0?geometry.records:geometry.legs;
 const measuredDirection=source.opening&&source.axis&&dest.opening?M.angle(M.diff(source.axis.xyz,source.opening.xyz),
  M.diff(dest.opening.xyz,source.opening.xyz)):null;
 const pathMatches=!wallCriterion||measuredDirection!==null&&measuredDirection<=M.guard(measuredDirection);
 // All universal bounded checks must share input admissibility. Use observed nominal coordinates as the concrete witness.
 const witness=!exclusions.length&&!conflicts.length&&fixed?.every(r=>r?.box)&&scope.regime==="MONOTONE_GRAVITY"&&
  pathMatches&&hard.length&&hard.every(r=>r.classification==="PASS_BOUNDED")?{
   frame:env.network.frame.id+"/"+env.network.frame.version,reference:"INTERNAL_INVERT",
   vertices:fixed.map(r=>({observationId:r.id,xyz:r.xyz})),status:"WITNESS_FOR_DECLARED_MODEL_ONLY"}:null;
 const satisfaction=usageGroup(rows);
 return {family,status:exclusions.length?"MODEL_EXCLUDED":witness?"WITNESSED":"UNRESOLVED",
  reasons:unique(exclusions.flatMap(r=>r.limits)),witness,envelope,
  satisfaction:exclusions.length?{...satisfaction,status:"EXCLUDED",percent:null}:satisfaction,rules:rows};
}
function priority(candidates){
 const available=candidates.filter(c=>c.status!=="EXCLUDED_WITHIN_DECLARED_MODELS");
 if(available.length<2||available.some(c=>c.models.length!==1||c.models[0].family!=="STRAIGHT"))return null;
 const vector=c=>c.models[0].rules.filter(r=>r.rule_id==="G06").map(r=>({interval:r.admissible_interval,
  dimension:key([r.context?.end,r.context?.reference,r.tolerance,r.context?.end==="source"?r.context.localReference:null])}));
 const list=available.map(c=>({id:c.id,rows:vector(c)}));
 if(list.some(r=>!r.rows.length||r.rows.some(d=>!d.interval)))return null;
 const dominates=(a,b)=>a.rows.length===b.rows.length&&a.rows.every((r,i)=>
  r.dimension===b.rows[i].dimension&&r.interval[1]<=b.rows[i].interval[0])&&
  a.rows.some((r,i)=>r.interval[1]<b.rows[i].interval[0]);
 return list.find(a=>list.every(b=>a===b||dominates(a,b)))?.id??null;
}
function scopeResult(env,scope){
 const from=portKey(scope.from),receivers=new Set(scope.receivers.map(portKey));
 const rows=[];
 for(const c of env.network.candidates){
  if(c.from.portId!==from||!c.edgeId||receivers.size&&!receivers.has(c.to.portId))continue;
  const src=endpoint(env,env.ev.portIndex.get(c.from.portId)),dst=endpoint(env,env.ev.portIndex.get(c.to.portId));
  const edge=env.edgeMap.get(c.edgeId);
  const models=scope.families.map(family=>model(env,scope,c,src,dst,family));
  const excluded=models.every(m=>m.status==="MODEL_EXCLUDED")&&
   (env.version===LEGACY||!models.some(hasObservationConflict));
  // Recorded structural/documentary constraints remain separate from declared-model exclusions.
  rows.push({id:c.id,edgeId:c.edgeId,from:scope.from,to:[c.to.assetId,JSON.parse(c.to.portId)[2]],models,
   status:excluded?"EXCLUDED_WITHIN_DECLARED_MODELS":models.some(m=>m.witness)?"WITNESSED_MODEL":"UNRESOLVED",
   originalNetworkStatus:c.status,documentaryStatus:edge.connectivity.status,physicalVerification:"UNESTABLISHED",
   possibleNoncompliantOrInactive:true,reasons:unique(models.flatMap(m=>m.reasons))});
 }
 const catalogPortIds=[from,...receivers];
 const declaredComplete=scope.closed&&env.network.search.candidateSearchComplete&&catalogPortIds.every(id=>{
  const p=env.ev.portIndex.get(id);
  return p&&env.assets.get(p.assetId)?.inventoryComplete;
 })&&[...receivers].every(id=>rows.some(r=>portKey(r.to)===id));
 const eligible=rows.filter(r=>r.status!=="EXCLUDED_WITHIN_DECLARED_MODELS"&&
  env.edgeMap.get(r.edgeId).feasibility.locallyEligible);
 return {id:scope.id,source:scope.from,complete:declaredComplete,obligation:scope.obligation,closureDeclared:scope.closed,
  candidateCount:rows.length,retainedCount:eligible.length,excludedCount:rows.filter(r=>r.status==="EXCLUDED_WITHIN_DECLARED_MODELS").length,
  candidates:rows,eligible:eligible.map(row=>row.id),prioritized:env.network.search.candidateSearchComplete?priority(eligible):null,
  unknownDestination:!declaredComplete||!scope.obligation,unknownBuriedAlignment:true,inactiveOrNoncompliantInstalledAlternative:true};
}
const hasObservationConflict=model=>model.rules.some(r=>r.rule_id==="G01"&&r.classification==="CONFLICT");
function matchingPolicy(scopes){
 const covered=new Map();
 for(const scope of scopes){
  for(const c of scope.candidates){
   if(!covered.has(c.edgeId))covered.set(c.edgeId,[]);
   covered.get(c.edgeId).push(c);
  }
 }
 const excluded=new Set([...covered].filter(([,views])=>views.every(c=>c.status==="EXCLUDED_WITHIN_DECLARED_MODELS")).map(([id])=>id));
 const obligations=scopes.filter(s=>s.complete&&s.obligation).map(s=>({scopeId:s.id,portId:portKey(s.source),
  edgeIds:new Set(s.candidates.filter(c=>s.eligible.includes(c.id)).map(c=>c.edgeId))}));
 return {covered,excluded,obligations};
}
function legacyMatching(network,scopes){
 if(network.search.status==="CONFLICT")return {status:"DOCUMENTARY_CONFLICT",count:null,common:[],hypotheses:null};
 if(network.search.status!=="COMPLETE"||!network.search.candidateSearchComplete)
  return {status:"INCOMPLETE",count:null,common:[],hypotheses:null};
 const {excluded,obligations}=matchingPolicy(scopes);
 const hypotheses=network.search.hypotheses.filter(({edgeIds})=>edgeIds.every(id=>!excluded.has(id))&&
  obligations.every(({edgeIds:domain})=>edgeIds.some(id=>domain.has(id))));
 if(!hypotheses.length)return {status:"NO_FEASIBLE_ASSIGNMENT_WITHIN_DECLARED_SCOPE",count:0,common:[],hypotheses};
 const common=hypotheses[0].edgeIds.filter(id=>hypotheses.every(h=>h.edgeIds.includes(id)));
 return {status:"COMPLETE",count:hypotheses.length,common,hypotheses};
}
function exactMatching(domain,scopes){
 const {covered,excluded,obligations}=matchingPolicy(scopes);
 const search=domain.match(excluded,obligations);
 const hypotheses=search.hypotheses;
 const conflicts=search.conflicts;
 const status=search.status==="CONFLICT"?conflicts.some(c=>c.code==="DECLARED_MODEL_CONTRADICTS_DOCUMENTARY_REQUIREMENT")?
  "DECLARED_MODEL_DOCUMENTARY_CONFLICT":"DOCUMENTARY_CONFLICT":
  search.status!=="COMPLETE"?"INCOMPLETE":hypotheses.length?"COMPLETE":"NO_FEASIBLE_ASSIGNMENT_WITHIN_DECLARED_SCOPE";
 const common=hypotheses?.[0]?.edgeIds.filter(id=>hypotheses.every(h=>h.edgeIds.includes(id)))??[];
 const audit={sequence:["GENERATE_CANDIDATES","APPLY_FEASIBILITY","EXACT_MATCH","ASSESS_INFERENCE","PLAN_MEASUREMENT"],
  status:search.status,reasons:search.reasons,conflicts,visitedNodes:search.visitedNodes,
  evaluatedAssignments:search.evaluatedHypotheses,matchingEdgeIds:search.modeledEdgeIds,
  matchingEdgeCount:search.modeledEdgeIds.length,
  modelExclusions:[...excluded].map(edgeId=>({edgeId,candidateIds:unique(covered.get(edgeId).map(c=>c.id))})),
  structuralExclusions:domain.network.physicalEdges.filter(e=>e.constraints.length).map(e=>({edgeId:e.id,constraints:e.constraints})),
  obligationOmissions:search.obligationOmissions,obligations:obligations.map(o=>({...o,edgeIds:unique(o.edgeIds)}))};
 return {status,count:search.hypothesisCount,common,hypotheses,audit};
}
function outcome(scope,assignments,network,scopes,version){
 const available=scope.candidates.filter(c=>scope.eligible.includes(c.id));
 const complete=assignments.status==="COMPLETE"&&network.search.candidateSearchComplete;
 const common=available.filter(c=>assignments.common.includes(c.edgeId)&&c.models.some(m=>m.witness)&&
  (version===VERSION||scopes.filter(s=>s!==scope).every(s=>!s.candidates.some(other=>other.edgeId===c.edgeId))));
 const documentary=available.find(c=>c.documentaryStatus==="DOCUMENTED_DIRECT_SPAN");
 if(documentary&&complete&&assignments.common.includes(documentary.edgeId))
  return {status:"DOCUMENTED_DIRECT_SPAN",edgeId:documentary.edgeId,candidateId:documentary.id,physicalVerification:"UNESTABLISHED"};
 const admissible=version===VERSION?!available.some(c=>c.models.some(hasObservationConflict)):
  common[0]?.models.every(m=>m.status!=="UNRESOLVED");
 if(complete&&scope.complete&&scope.obligation&&common.length===1&&admissible)
  return {status:"INFERRED_UNIQUE_WITHIN_MODEL",edgeId:common[0].edgeId,candidateId:common[0].id,physicalVerification:"UNESTABLISHED"};
 if(complete&&available.length===1)return {status:"SINGLE_NAMED_CANDIDATE",edgeId:available[0].edgeId,
  candidateId:available[0].id,physicalVerification:"UNESTABLISHED"};
 if(complete&&scope.prioritized)return {status:"PRIORITIZED_WITHIN_MODEL",edgeId:null,candidateId:scope.prioritized,physicalVerification:"UNESTABLISHED"};
 return {status:"UNRESOLVED",edgeId:null,candidateId:null,physicalVerification:"UNESTABLISHED"};
}
function measurement(env,scope,matches){
 if(["INFERRED_UNIQUE_WITHIN_MODEL","DOCUMENTED_DIRECT_SPAN"].includes(scope.inference.status))return null;
 const plans=[],review=[];
 const exactEdges=env.version===VERSION&&matches.status==="COMPLETE"?new Set(matches.hypotheses.flatMap(h=>h.edgeIds)):null;
 for(const candidate of scope.candidates){
  if(!scope.eligible.includes(candidate.id)||exactEdges&&!exactEdges.has(candidate.edgeId))continue;
  const unresolved=candidate.models.flatMap(m=>m.rules).filter(r=>r.applicability==="REQUIRED"&&
   ["UNKNOWN","OVERLAP","NOMINAL_PASS","NOMINAL_FAIL"].includes(r.classification));
  const grade=unresolved.find(r=>r.rule_id==="G03"&&r.context?.eligibleForAcquisition);
  const direction=unresolved.find(r=>r.rule_id==="G06");
  const wall=unresolved.find(r=>r.rule_id==="G08");
  if(env.version===VERSION){
   for(const rule of unresolved){
    const observation={G08:"Survey the receiving chamber side and its opening inventory if access permits",
     G09:"Survey the receiving aperture footprint and pipe external section if access permits",
     G10:"Survey the aperture plane and full external section if access permits",
     G13:"Obtain attributable pipe section or material observations for both ports"}[rule.rule_id];
    if(observation&&!review.some(r=>r.candidateId===candidate.id&&r.rule===rule.rule_id))
     review.push({candidateId:candidate.id,receivingPort:candidate.to,rule:rule.rule_id,observation});
   }
  }
  if(!grade&&!direction&&!wall)continue;
  const original=env.network.candidates.find(c=>c.id===candidate.id);
  const kind=grade?"PIPE_INVERT":"PIPE_AXIS_POINT";
  const end=grade?grade.evidence_ids.length===0?null:
   env.ev.portIndex.get(original.from.portId).invertId?original.to.assetId:original.from.assetId:
   (direction?.context?.end==="receiver"?original.to.assetId:original.from.assetId);
  const sameKind=a=>a.kind===kind&&(!end||a.targets.some(t=>t.assetId===end));
  const result=root.SubterraMeasurements.assess(env.project,{selection:{candidateId:candidate.id},search:env.network.search.limits});
  for(const action of result.actions.filter(sameKind)){
   if(action.status!=="READY"||!action.capture||action.capture.mode!=="capture"){
    plans.push({candidate,action,state:action.status,reason:action.reason,kind,rule:grade?.rule_id??direction?.rule_id??wall?.rule_id});
    continue;
   }
   plans.push({candidate,action,state:"READY",reason:"OBTAIN_BOUNDED_OBSERVATION_FOR_NAMED_COMPETITOR",kind,
    rule:grade?.rule_id??direction?.rule_id??wall?.rule_id});
  }
 }
 const selected=plans.find(p=>p.state==="READY")??plans[0];
 if(!selected||env.version===VERSION&&selected.state!=="READY"&&review.length){
  return {id:"ENGINEERING-REVIEW/"+scope.id,status:"REVIEW_ONLY",candidateId:null,capture:null,
   title:"Reconcile declarations or available bounded observations",
   reason:"NO_JUSTIFIED_EXECUTABLE_DISCRIMINATING_MEASUREMENT",
   guaranteedReduction:null,advancedEscalation:"REVIEW_EXISTING_METHOD_AND_ACCESS_REQUIREMENTS",
   ...(review.length?{review}: {})};
 }
 const {candidate,action,state,reason,kind,rule}=selected;
 const count=matches.count;
 const eliminated=count!==null?matches.hypotheses.filter(h=>h.edgeIds.includes(candidate.edgeId)).length:null;
 const removes=scope.eligible.length>1&&candidate.models.every(m=>m.family==="STRAIGHT")?eliminated:null;
 const branch=(id,reduction)=>({id,reduction,remaining:count!==null&&reduction!==null?count-reduction:null});
 return {id:action.id,status:state,candidateId:candidate.id,capture:state==="READY"?action.capture:null,
  title:action.title,kind,rule,reason,guaranteedReduction:state==="READY"&&count!==null?0:null,
  conclusiveOnlyMinimumReduction:state==="READY"&&count!==null?0:null,
  outcomes:[branch("BOUNDED_MODEL_FAIL",removes),branch("COMPATIBLE_OR_NO_ELIMINATION",count!==null?0:null),
   branch("INCONCLUSIVE_OR_UNOBSERVABLE",count!==null?0:null)],
  measureSource:action.targets,effort:action.effort,advancedEscalation:"ONLY_AFTER_EXISTING_METHOD_AND_ACCESS_REVIEW",
  ...(review.length?{review}: {})};
}
function conclusions(scope,declared,identity,matches){
 const selected=scope.candidates.find(c=>c.id===scope.inference.candidateId);
 const inferred=scope.inference.status==="INFERRED_UNIQUE_WITHIN_MODEL";
 const alternatives=scope.candidates.flatMap(c=>c.models.filter(m=>m.status==="UNRESOLVED").map(m=>({candidateId:c.id,family:m.family})));
 const participated=new Set(matches.hypotheses?.flatMap(h=>h.edgeIds)??[]);
 const named=scope.candidates.filter(c=>scope.eligible.includes(c.id)).map(c=>({
  candidateId:c.id,edgeId:c.edgeId,inExactAssignment:matches.hypotheses===null?null:participated.has(c.edgeId)}));
 const prioritized=scope.prioritized?scope.candidates.find(c=>c.id===scope.prioritized):null;
 const conditions=inferred?{declaration:identity,regime:declared.regime,closed:declared.closed,obligation:declared.obligation,
  receiverPorts:declared.receivers,routeFamilies:declared.families,criteria:declared.criteria,
  matchingObligations:matches.audit.obligations.map(o=>o.scopeId),
  involvedScopes:matches.audit.declaredScopeIds,witnessFamilies:selected.models.filter(m=>m.witness).map(m=>m.family)}:null;
 return {modelIncompatibility:scope.candidates.filter(c=>c.status==="EXCLUDED_WITHIN_DECLARED_MODELS").map(c=>c.id),
  designNoncompliance:scope.candidates.flatMap(c=>c.models.flatMap(m=>m.rules.filter(r=>r.classification==="FAIL_BOUNDED"&&
   (r.applicability==="ADVISORY"||r.rule_id==="G03")).map(r=>({candidateId:c.id,family:m.family,rule:r.rule_id,applicability:r.applicability})))),
  namedSurvivors:named,provisionalPriority:prioritized&&matches.status==="COMPLETE"&&participated.has(prioritized.edgeId)?
   {candidateId:prioritized.id,edgeId:prioritized.edgeId,method:"COMPARABLE_BOUNDED_ANGULAR_DOMINANCE"}:null,
  conditionalInference:inferred?{edgeId:selected.edgeId,candidateId:selected.id,conditions}:null,
  unknownAlternatives:{unknownIntermediateAssets:true,unknownDestination:scope.unknownDestination,buriedAlignment:true,
   inactiveOrNoncompliantInstalledAlternatives:true,unresolvedRouteFamilies:alternatives},
  physicalVerification:{status:"UNESTABLISHED",physicalAbsenceAssertions:[],
   recommendation:inferred||scope.inference.status==="DOCUMENTED_DIRECT_SPAN"?
    "Obtain attributable continuity or direct physical verification before relying on this connection for safety-critical work.":null}};
}
function assess(project,raw=project.engineeringDeclarations?.at(-1),limits={}){
 return assessVersion(project,raw,limits,VERSION);
}
function assessVersion(project,raw,limits,version){
 const d=declaration(raw),domain=version===VERSION?E.generateNetwork(project,limits):null;
 const network=domain?.network??E.assessNetwork(project,limits);
 const ev=evidenceContext(project,network,d);
 const env={project,network,ev,declaration:d,version,assets:new Map(network.assets.map(a=>[a.id,a])),
  geometry:domain?(candidate,options)=>E.geometryForCandidate(project,candidate,options):(_candidate,options)=>E.assessGeometry(project,options),
  edgeMap:new Map(network.physicalEdges.map(e=>[e.id,e]))};
 if(d.scopes.some(scope=>scope.utility!==project.network))
  throw Error("Engineering declarations must match the project utility");
 const scopes=d.scopes.map(scope=>scopeResult(env,scope));
 const matches=domain?exactMatching(domain,scopes):legacyMatching(network,scopes);
 const identity={id:d.id,revision:d.revision,source:d.source,author:d.author,date:d.date};
 if(domain)matches.audit.declaredScopeIds=d.scopes.map(s=>s.id);
 for(const scope of scopes){
  scope.inference=outcome(scope,matches,network,scopes,version);
  if(domain)scope.conclusions=conclusions(scope,d.scopes.find(s=>s.id===scope.id),identity,matches);
  scope.measurement=measurement(env,scope,matches);
  if(!scope.measurement?.rule)continue;
  const c=scope.candidates.find(candidate=>candidate.id===scope.measurement.candidateId);
  for(const m of c?.models??[])for(const rule of m.rules)
   if(rule.rule_id===scope.measurement.rule)rule.next_measurement_id=scope.measurement.id;
 }
 return {schema:version,projectId:project.id,simulationFlag:network.simulationFlag,declaration:identity,
  search:{candidateComplete:network.search.candidateSearchComplete,legacyStatus:network.search.status,
   status:matches.status,count:matches.count,commonEdges:matches.common,limits:network.search.limits,
   reasons:matches.audit?.reasons??network.search.reasons,originalNamedCandidates:network.candidates.length,
   originalPhysicalEdges:network.physicalEdges.length,originalAssignments:network.search.hypothesisCount,
   ...(domain?{candidateTruncationReason:network.search.candidateTruncationReason,unassessedAssetPairs:network.search.unassessedAssetPairs,
    partiallyAssessedAssetPairs:network.search.partiallyAssessedAssetPairs,audit:matches.audit}:{})},
  scopes,unmodeled:{unknownIntermediateAssets:true,physicalVerification:"UNESTABLISHED",installedAlignment:null,burialDepthBetweenObservedPoints:null},
  globalRules:[
   {rule_id:"G18",classification:matches.status,assumptions:d.scopes.map(s=>({scopeId:s.id,closed:s.closed,obligation:s.obligation})),
    matchingCount:matches.count,perPortCapacity:1,commonEdges:matches.common},
   {rule_id:"G24",classification:"NON_COMPENSATORY",policy:"REQUIRED_FAIL_THEN_COMPARABLE_PARETO_INTERVALS",
    rankIsProbability:false},
   {rule_id:"G26",classification:"OUTCOME_BOUND_AND_EXISTING_CHECKLIST_ACCESS",guaranteeIncludesInconclusive:true},
   {rule_id:"G27",classification:"OBSERVATION_ONLY_ENGINE_INPUT",historicReferencesUsedAsObservations:false}
  ],conditional:Object.entries(optional).map(([rule_id,reason])=>({rule_id,classification:rule_id==="G21"?"DEFERRED":"UNSUPPORTED",reason}))};
}
function snapshotData(p){
 const data=E.measurementInputs(p);
 return copy({...data,engineInferenceInputSchema:DECLARATION});
}
function freeze(p,limits={}){
 const data=snapshotData(p),config=root.SubterraNetwork.limits(limits);
 const raw=declaration(p.engineeringDeclarations?.at(-1)),result=assess(data,raw,config);
 const history=p.engineeringAssessments??[],last=history.at(-1),prev=last?.resultHash??null;
 if(last?.engineVersion===VERSION&&I.hash([last.data,last.declaration,last.search])===I.hash([data,raw,config]))return p;
 const record={schema:SNAPSHOT,engineVersion:VERSION,id:"ENGINEERING-"+(history.length+1),
  data,declaration:raw,search:config,previousResultHash:prev,result,inputHash:I.hash([data,raw,config,prev]),resultHash:I.hash(result)};
 return {...p,engineeringAssessments:[...history,record]};
}
function replay(s){
 if(s?.schema!==SNAPSHOT||![LEGACY,VERSION].includes(s.engineVersion)||
  I.hash([s.data,s.declaration,s.search,s.previousResultHash])!==s.inputHash||I.hash(s.result)!==s.resultHash)
  throw Error("Engineering snapshot integrity failed");
 const result=assessVersion(s.data,s.declaration,s.search,s.engineVersion);
 if(I.hash(result)!==s.resultHash)throw Error("Engineering snapshot replay differs");
 return result;
}
function importProject(raw){
 const p=E.importProject(raw);
 const entries=p.engineeringDeclarations??[],snapshots=p.engineeringAssessments??[];
 if(!Array.isArray(entries)||!Array.isArray(snapshots))throw Error("Invalid engineering declaration or assessment ledger");
 let last=null,previous=null;
 for(const raw of entries){
  const next=declaration(raw);
  if(next.revision!==(last?.revision??0)+1||last&&next.id!==last.id)throw Error("Engineering declaration revisions are not continuous");
  last=next;
 }
 for(const [i,s] of snapshots.entries()){
  if(s.id!=="ENGINEERING-"+(i+1)||s.data?.id!==p.id||s.previousResultHash!==previous||
   !entries.some(entry=>I.canonical(declaration(entry))===I.canonical(s.declaration)))
   throw Error("Engineering snapshot history link failed");
  replay(s);previous=s.resultHash;
 }
 return p;
}
root.SubterraInference=Object.freeze({VERSION,DECLARATION,declare,declaration,assess,freeze,replay,importProject});
})(window);
