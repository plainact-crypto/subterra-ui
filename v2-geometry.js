/* TASK 02 geometry. Coordinates and elevations are in the declared metric survey frame. */
(function(root){
"use strict";
const I=root.SubterraIntegrity;
const VERSION="subterra-geometry/1", SNAPSHOT="subterra-geometry-snapshot/1";
const SECTION="subterra-vertical-section/1", EPS=1e-8;
const REF=Object.freeze({
 INTERNAL_INVERT:"PIPE_INVERT", INTERNAL_CROWN:"PIPE_INTERNAL_CROWN",
 EXTERNAL_CROWN:"PIPE_EXTERNAL_CROWN", INTERNAL_CENTERLINE:"PIPE_INTERNAL_CENTERLINE"
});
const DEPTH=Object.freeze({
 INTERNAL_INVERT:"INVERT_DEPTH", INTERNAL_CROWN:"INTERNAL_CROWN_DEPTH",
 EXTERNAL_CROWN:"EXTERNAL_CROWN_COVER", INTERNAL_CENTERLINE:"PIPE_AXIS_DEPTH"
});
const TRACE_REFERENCES=Object.freeze(Object.values(REF));
const num=Number.isFinite, text=I.text;
const sorted=(values,key=x=>x)=>[...values].sort((a,b)=>I.order(key(a),key(b)));
const byRecord=records=>sorted(records,I.canonical);
const ids=values=>sorted(new Set(values.filter(Boolean)));
const admissible=p=>p?.normalized&&["FIELD_OBSERVED","SIMULATED"].includes(p.sourceClass);
const xyEqual=(a,b)=>a&&b&&a.x===b.x&&a.y===b.y;
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const vector=(a,b)=>({x:b.x-a.x,y:b.y-a.y});
const mix=(a,b,t)=>num(b-a)?a+t*(b-a):(1-t)*a+t*b;
const pointAt=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
const space=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
const finite=value=>num(value)?value:null;
const toleranceFor=(a,b)=>EPS*Math.max(1,distance(a,b));

function section(raw){
 const {diameterM,diameterDefinition,wallM,wallDefinition}=raw;
 const invertId=text(raw.invertId), evidenceRef=text(raw.evidenceRef);
 if(!invertId||!evidenceRef||!["FIELD_OBSERVED","SIMULATED"].includes(raw.sourceClass)||
    !["CIRCULAR","NON_CIRCULAR","UNKNOWN"].includes(raw.shape))throw Error("Section requires an invert ID, shape, source and evidence reference");
 if(diameterM!=null&&(!num(diameterM)||diameterM<=0||!["VERTICAL_INTERNAL","NORMAL_TO_AXIS"].includes(diameterDefinition)))
  throw Error("Supply a positive internal diameter and its measurement orientation");
 if(wallM!=null&&(!num(wallM)||wallM<=0||!["VERTICAL_CROWN_OFFSET","NORMAL_WALL_THICKNESS"].includes(wallDefinition)))
  throw Error("Supply a positive wall measurement and its relationship to the crowns");
 return {schema:SECTION,invertId,shape:raw.shape,diameterM:diameterM??null,
  diameterDefinition:diameterM==null?null:diameterDefinition,wallM:wallM??null,
  wallDefinition:wallM==null?null:wallDefinition,evidenceRef,sourceClass:raw.sourceClass,verificationStatus:"UNREVIEWED"};
}
function sections(raw=[]){
 if(!Array.isArray(raw))throw Error("Invalid section collection");
 const records=raw.map(item=>{
  if(item?.schema!==SECTION||I.canonical(item)!==I.canonical(section(item)))throw Error("Invalid versioned section record");
  return item;
 });
 if(new Set(records.map(x=>x.invertId)).size!==records.length)throw Error("Duplicate section for an invert observation");
 return sorted(records,x=>x.invertId);
}
function addSection(project,raw){
 const record=section(raw),point=project.points.find(pt=>pt.observationId===record.invertId);
 if(!admissible(point)||point.kind!==REF.INTERNAL_INVERT||point.sourceClass!==record.sourceClass)
  throw Error("Select a compatible matching-source invert for the section");
 return {...project,geometrySections:sections([...(project.geometrySections??[]),record])};
}
function idList(raw,count){
 if(!Array.isArray(raw)||raw.length!==count||raw.some(id=>!text(id))||new Set(raw).size!==count)
  throw Error("Select distinct observation IDs for the surface model");
 return sorted(raw);
}
function options(raw){
 const candidateId=text(raw?.candidateId);
 const reference=raw?.reference??"INTERNAL_INVERT";
 if(!candidateId||!Object.hasOwn(REF,reference))throw Error("Choose a candidate and physical reference");
 const mode=raw.surface?.mode??"DIRECT";
 const documentationRef=text(raw.surface?.documentationRef)||null;
 let sampleIds=[],triangles=[];
 if(mode!=="DIRECT"&&!documentationRef)throw Error("Supply the declared surface model reference");
 if(mode==="LINEAR_PROFILE")sampleIds=idList(raw.surface.sampleIds,2);
 else if(mode==="DECLARED_TIN"){
  if(!Array.isArray(raw.surface.triangles)||raw.surface.triangles.length<1||raw.surface.triangles.length>64)
   throw Error("Supply one to 64 documented terrain triangles");
  triangles=byRecord(raw.surface.triangles.map(triangle=>idList(triangle,3)));
  if(new Set(triangles.map(I.canonical)).size!==triangles.length)throw Error("Duplicate terrain triangle");
 }else if(mode!=="DIRECT")throw Error("Unsupported surface model");
 const covers=raw.surface?.covers??[];
 if(!Array.isArray(covers)||covers.length>64||covers.some(c=>!text(c?.id)||!text(c?.ref))||
    new Set(covers.map(c=>c.id)).size!==covers.length)throw Error("A local cover-ground tie requires a unique cover ID and document reference");
 return {candidateId,reference,straight:raw.straight===true,
  search:root.SubterraNetwork.limits(raw.search),
  surface:{mode,documentationRef:mode==="DIRECT"?null:documentationRef,sampleIds,triangles,
   covers:sorted(covers.map(c=>({id:c.id,ref:c.ref})),c=>c.id)}};
}
function element(ctx,value,formula,{points=[],status="CALCULATED_FROM_OBSERVATIONS",assumptions=[],limitations=[],evidenceRefs=[],sourceClasses=[],flags=[]}={}){
 const synthetic=points.some(p=>p.sourceClass==="SIMULATED")||sourceClasses.includes("SIMULATED");
 return {value:value??null,geometryStatus:value==null?"UNRESOLVED":status==="OBSERVED"&&synthetic?"SIMULATED":status,
  candidateId:ctx.candidate.id,frame:{id:ctx.frame.id,version:ctx.frame.version},formula,observationIds:ids(points.map(p=>p.observationId)),
  sourceClasses:ids([...points.map(p=>p.sourceClass),...sourceClasses]),verificationStatuses:ids(points.map(p=>p.verificationStatus)),
  evidenceRefs:ids([...points.map(p=>p.evidenceRef),...evidenceRefs]),assumptions,limitations,flags,
  simulationDerived:synthetic,propagatedUncertainty:null};
}
const unknown=(ctx,formula,limitation,points=[])=>element(ctx,null,formula,{points,limitations:[limitation]});
const coordinates=p=>({x:p.normalized.x,y:p.normalized.y,z:p.normalized.z});
function observed(ctx,p){
 const eligible=admissible(p);
 return {...element(ctx,eligible?coordinates(p):null,"IDENTITY_SURVEY_XYZ",{points:[p],status:"OBSERVED",
  limitations:p.normalized&&!eligible?["HISTORICAL_OR_UNKNOWN_SOURCE_REFERENCE"]:p.calculationIssues}),
  pointDefinition:p.pointDefinition,observation:p};
}
function vertical(ctx,kind,point){
 return point ? element(ctx,point.normalized.z,"OBSERVED_"+kind+"_Z",{points:[point],status:"OBSERVED"}) :
  unknown(ctx,"OBSERVED_"+kind+"_Z","NO_ELIGIBLE_PHYSICAL_REFERENCE");
}

function endpoint(ctx,end,anchor){
 const asset=ctx.p.manholes.find(m=>m.id===end.assetId);
 const openingId=end.portId?JSON.parse(end.portId)[2]:null;
 if(anchor.pointDefinition!=="COVER_CENTER"&&!admissible(anchor)){
  const opening=ctx.adapters.point(ctx.p,asset,"OPENING_CENTER",openingId);
  anchor=admissible(opening)?opening:asset.cover;
 }
 const observations=Object.fromEntries(Object.entries(REF).map(([ref,kind])=>{
  const point=openingId?ctx.adapters.point(ctx.p,asset,kind,openingId):null;
  return [ref,admissible(point)?point:null];
 }));
 const levels=Object.fromEntries(Object.keys(REF).map(ref=>[ref,vertical(ctx,ref,observations[ref])]));
 const invert=observations.INTERNAL_INVERT, measured=ctx.p.geometrySections?.find(s=>s.invertId===invert?.observationId);
 const flags=[];
 for(const ref of ["INTERNAL_CROWN","EXTERNAL_CROWN","INTERNAL_CENTERLINE"]){
  if(xyEqual(observations[ref]?.normalized,invert?.normalized)&&levels[ref].value<levels.INTERNAL_INVERT.value){
   flags.push("MEASURED_"+ref+"_BELOW_INVERT");
  }
 }
 if(observations.INTERNAL_CROWN&&observations.EXTERNAL_CROWN&&xyEqual(observations.INTERNAL_CROWN.normalized,observations.EXTERNAL_CROWN.normalized)&&
    levels.EXTERNAL_CROWN.value<levels.INTERNAL_CROWN.value)flags.push("MEASURED_EXTERNAL_CROWN_BELOW_INTERNAL_CROWN");
 if(measured?.shape==="CIRCULAR"&&measured.diameterDefinition==="NORMAL_TO_AXIS")flags.push("NORMAL_DIAMETER_HAS_NO_JUSTIFIED_VERTICAL_EQUIVALENT");
 const circular=measured?.shape==="CIRCULAR", diameter=circular&&measured.diameterDefinition==="VERTICAL_INTERNAL"?measured.diameterM:null;
 const wall=circular&&measured.wallDefinition==="VERTICAL_CROWN_OFFSET"?measured.wallM:null;
 const sectionInputs=measured?{points:[invert],evidenceRefs:[measured.evidenceRef],sourceClasses:[measured.sourceClass],
  assumptions:[SECTION,"CIRCULAR_VERTICAL_SECTION_AT_REFERENCED_INVERT"]}:{};
 const locations=Object.fromEntries(Object.entries(observations).map(([ref,p])=>[ref,p?coordinates(p):null]));
 for(const [ref,scale] of [["INTERNAL_CROWN",1],["INTERNAL_CENTERLINE",.5]]){
  if(diameter==null)continue;
  const fromDiameter=finite(invert.normalized.z+scale*diameter), measuredLevel=levels[ref].value;
  if(measuredLevel!=null){
   if(xyEqual(locations[ref],invert.normalized)&&Math.abs(measuredLevel-fromDiameter)>EPS)flags.push("MEASURED_"+ref+"_DISAGREES_WITH_VERTICAL_SECTION");
   continue;
  }
  levels[ref]=element(ctx,fromDiameter,ref==="INTERNAL_CROWN"?"Z_INVERT_PLUS_VERTICAL_DIAMETER":"Z_INVERT_PLUS_HALF_VERTICAL_DIAMETER",sectionInputs);
  locations[ref]=fromDiameter==null?null:{...coordinates(invert),z:fromDiameter};
 }
 if(!locations.EXTERNAL_CROWN&&wall!=null&&locations.INTERNAL_CROWN&&xyEqual(locations.INTERNAL_CROWN,invert.normalized)){
  const z=finite(locations.INTERNAL_CROWN.z+wall);
  levels.EXTERNAL_CROWN=element(ctx,z,"Z_INTERNAL_CROWN_PLUS_DOCUMENTED_VERTICAL_WALL_OFFSET",
   {...sectionInputs,points:[invert,...[observations.INTERNAL_CROWN].filter(Boolean)]});
  locations.EXTERNAL_CROWN=z==null?null:{...coordinates(invert),z};
 }
 return {assetId:end.assetId,portId:end.portId,openingId,anchor,levels,locations,observations,section:measured??null,flags};
}
function sourcePoints(ctx,...records){
 return ids(records.flatMap(r=>r?.observationIds??[])).map(id=>ctx.index.get(id)).filter(Boolean);
}
function metrics(ctx,endpoints,reference){
 const [a,b]=endpoints;
 const known=[a,b].every(e=>e.locations[reference]);
 const positions=known?[a,b].map(e=>e.locations[reference]):[a.anchor.normalized,b.anchor.normalized];
 const [from,to]=positions;
 const points=known?sourcePoints(ctx,a.levels[reference],b.levels[reference]):[a.anchor,b.anchor];
 const linked={points,evidenceRefs:ids([...(known?a.levels[reference].evidenceRefs:[]),...(known?b.levels[reference].evidenceRefs:[])]),
  assumptions:known?ids([...a.levels[reference].assumptions,...b.levels[reference].assumptions]):["ELIGIBLE_TASK_01_ENDPOINT_PLAN_ANCHORS"],
  limitations:["NOMINAL_ENDPOINT_CHORD_IN_DECLARED_FRAME","NO_GRID_TO_GROUND_REDUCTION"]};
 const L=finite(distance(from,to)), d=vector(from,to);
 const bearing=L>0?((Math.atan2(d.x,d.y)*180/Math.PI+360)%360):null;
 const invs=[a.observations.INTERNAL_INVERT,b.observations.INTERNAL_INVERT].filter(Boolean);
 const fall=invs.length===2?finite(invs[0].normalized.z-invs[1].normalized.z):null;
 const invL=invs.length===2?finite(distance(invs[0].normalized,invs[1].normalized)):null;
 const invOpts={points:invs,assumptions:["ORDERED_CANDIDATE_ENDPOINTS"],limitations:["INVERT_DIFFERENCE_DOES_NOT_ESTABLISH_HYDRAULIC_DIRECTION"]};
 return {positions,points,data:{
  horizontal:element(ctx,L,"HYPOT_DELTA_X_DELTA_Y",linked),
  spatial:known?element(ctx,finite(space(from,to)),"HYPOT_DELTA_X_DELTA_Y_DELTA_Z",linked):
   unknown(ctx,"HYPOT_DELTA_X_DELTA_Y_DELTA_Z","TWO_COMPATIBLE_MATCHING_PHYSICAL_ELEVATIONS_REQUIRED",points),
  bearing:element(ctx,bearing,"ATAN2_DELTA_E_DELTA_N_WRAP_360",{...linked,limitations:bearing==null?["UNDEFINED_FOR_COINCIDENT_OR_UNAVAILABLE_XY"]:linked.limitations}),
  signedInvertFall:element(ctx,fall,"Z_INVERT_A_MINUS_Z_INVERT_B",invOpts),
  signedGradient:element(ctx,invL>0&&fall!=null?finite(100*(fall/invL)):null,"100_TIMES_INVERT_FALL_OVER_INVERT_PLAN_CHORD",invOpts),
  distanceBasis:ctx.frame.horizontalCrs==="LOCAL_METRIC"?"DECLARED_LOCAL_FRAME_CHORD":"PROJECTED_GRID_CHORD",
  physicalGroundLength:unknown(ctx,"GRID_TO_GROUND","NO_DOCUMENTED_PHYSICAL_DISTANCE_REDUCTION",points),
  spatialReference:known?reference:null}};
}

function trianglePoint(a,b,c,q){
 const ab=vector(a,b),ac=vector(a,c),aq=vector(a,q), denominator=cross(ab,ac);
 const u=cross(aq,ac)/denominator,v=cross(ab,aq)/denominator,w=1-u-v;
 if(![u,v,w].every(x=>num(x)&&x>=0&&x<=1))return null;
 return {z:finite(a.z+u*(b.z-a.z)+v*(c.z-a.z)),interior:u>EPS&&v>EPS&&w>EPS};
}
function surfaceModel(ctx,config,from,to){
 const points=[...ctx.index.values()];
 const ground=sorted(root.SubterraSurvey.activePoints(points.filter(p=>p.pointDefinition==="GROUND_SURFACE_POINT"&&admissible(p)),points),p=>p.observationId);
 const tied=config.covers.map(({id,ref})=>{
  const point=ctx.index.get(id);
  if(point?.pointDefinition!=="COVER_CENTER"||!admissible(point))throw Error("A local ground tie must reference a compatible observed cover");
  return {point,ref};
 });
 const sample=id=>{
  const p=ground.find(x=>x.observationId===id);
  if(!p||!text(p.evidenceRef))throw Error("Interpolation requires compatible ground XYZ with attributable evidence references");
  return p;
 };
 const cells=[];
 if(config.mode==="LINEAR_PROFILE"){
  const points=config.sampleIds.map(sample),[a,b]=points.map(coordinates), dir=vector(from,to),length=distance(from,to);
  const onProfile=q=>length>0&&Math.abs(cross(dir,vector(from,q))/length)<=EPS;
  if(!onProfile(a)||!onProfile(b)||distance(a,b)<=EPS)throw Error("Linear ground samples must be distinct and lie on the declared profile line");
  const d=vector(a,b), span=distance(a,b);
  cells.push({points,nodes:[a,b],formula:"LINEAR_BETWEEN_DECLARED_PROFILE_SAMPLES",evaluate:q=>{
   const aq=vector(a,q),t=(aq.x*(d.x/span)+aq.y*(d.y/span))/span;
   return onProfile(q)&&t>=0&&t<=1?{z:finite(mix(a.z,b.z,t)),interior:t>0&&t<1}:null;
  }});
 }
 if(config.mode==="DECLARED_TIN")for(const triangle of config.triangles){
  const points=triangle.map(sample),[a,b,c]=points.map(coordinates);
  if(Math.abs(cross(vector(a,b),vector(a,c)))<=toleranceFor(a,b))throw Error("Terrain triangle is degenerate");
  cells.push({points,nodes:[a,b,c],formula:"BARYCENTRIC_DECLARED_TERRAIN_TRIANGLE",evaluate:q=>trianglePoint(a,b,c,q)});
 }
 function directAt(q){
  const measured=ground.filter(p=>xyEqual(p.normalized,q)), cover=tied.filter(t=>xyEqual(t.point.normalized,q));
  const points=[...measured,...cover.map(c=>c.point)];
  if(!points.length)return null;
  const z=points[0].normalized.z, conflict=points.some(p=>p.normalized.z!==z);
  return element(ctx,conflict?null:z,cover.length?"DOCUMENTED_LOCAL_COVER_GROUND_REFERENCE":"COLOCATED_SURFACE_OBSERVATION",
   {points,status:cover.length?"CALCULATED_FROM_OBSERVATIONS":"OBSERVED",evidenceRefs:cover.map(c=>c.ref),
    assumptions:cover.length?["DOCUMENTED_AT_COVER_XY_ONLY"]:[],flags:conflict?["CONFLICTING_COLOCATED_SURFACE_ELEVATIONS"]:[]});
 }
 function modeledAt(q){
  const values=cells.map(cell=>({cell,...cell.evaluate(q)})).filter(v=>v.z!=null);
  if(!values.length)return unknown(ctx,"SURFACE_EVALUATION","OUTSIDE_SUPPORTED_SURFACE_DOMAIN");
  const z=values[0].z, conflict=values.filter(v=>v.interior).length>1||values.some(v=>Math.abs(z-v.z)>EPS);
  return element(ctx,conflict?null:z,values[0].cell.formula,{points:values.flatMap(v=>v.cell.points),
   evidenceRefs:[config.documentationRef],assumptions:["PIECEWISE_LINEAR_WITHIN_DECLARED_DOMAIN"],
   flags:conflict?["CONFLICTING_TERRAIN_CELLS"]:[],limitations:["NO_EXTRAPOLATION"]});
 }
 const at=q=>directAt(q)??modeledAt(q);
 return {at,modeledAt,cells,ground};
}

function depth(ctx,ground,pipe,ref,scenario=false){
 const formula="Z_GROUND_MINUS_Z_"+ref;
 const inputs={points:sourcePoints(ctx,ground,pipe),evidenceRefs:ids([...ground.evidenceRefs,...pipe.evidenceRefs]),
  assumptions:[...new Set([...ground.assumptions,...pipe.assumptions])],limitations:["MATCHED_PHYSICAL_XY_IN_COMPATIBLE_FRAME"]};
 if(ground.value==null||pipe.value==null)return element(ctx,null,formula,{...inputs,flags:ground.flags,
  limitations:[...inputs.limitations,"COMPATIBLE_COLOCATED_GROUND_AND_PIPE_ELEVATIONS_REQUIRED"]});
 const value=finite(ground.value-pipe.value);
 const flags=[...ground.flags];
 if(value<0)flags.push("NEGATIVE_DEPTH_REQUIRES_RECONCILIATION");
 if(value>7)flags.push("ABOVE_7_M_GEOMETRIC_DEPTH_ONLY");
 return element(ctx,value,formula,{...inputs,flags,status:scenario?"INFERRED_HYPOTHESIS":"CALCULATED_FROM_OBSERVATIONS"});
}
function supportedParameter(from,to,point,length){
 if(!(length>0))return null;
 const dir=vector(from,to),delta=vector(from,point),ux=dir.x/length,uy=dir.y/length;
 return finite((delta.x*ux+delta.y*uy)/length);
}
function breakpoints(surface,from,to,length){
 const breaks=[0,1];
 if(!(length>0))return breaks;
 const dir=vector(from,to);
 const add=t=>{if(t>0&&t<1&&num(t))breaks.push(t);};
 for(const {nodes} of surface.cells){
  for(const node of nodes)add(supportedParameter(from,to,node,length));
  if(nodes.length<3)continue;
  for(let i=0;i<nodes.length;i++){
   const a=nodes[i],b=nodes[(i+1)%nodes.length],edge=vector(a,b),offset=vector(from,a);
   const divisor=cross(dir,edge);
   if(divisor===0)continue;
   const fraction=cross(offset,dir)/divisor;
   if(fraction>=0&&fraction<=1)add(cross(offset,edge)/divisor);
  }
 }
 return [...new Set(breaks)].sort((a,b)=>a-b);
}
function nominalScenario(ctx,geometry,endpoints,config){
 const {data,positions}=geometry;
 const active=config.straight&&data.spatial.value!=null&&data.horizontal.value>0;
 const assumptions=["USER_SELECTED_STRAIGHT_CONSTANT_GRADIENT","NO_MEASURED_CONTINUITY_OR_HIDDEN_ALIGNMENT"];
 const scenario={requested:config.straight,status:active?"INFERRED_HYPOTHESIS":"UNRESOLVED",
  assumptions:config.straight?assumptions:[],reference:config.reference,
  limitation:active?null:config.straight?"TWO_COMPATIBLE_PHYSICAL_ENDPOINTS_AND_NONZERO_PLAN_CHORD_REQUIRED":"STRAIGHT_SCENARIO_NOT_SELECTED"};
 const levelAt=(ref,t)=>{
  const [a,b]=endpoints;
  const positionA=a.locations[ref],positionB=b.locations[ref];
  if(t===0||t===1){
   const endpoint=t===0?a:b, location=t===0?positionA:positionB;
   return xyEqual(location,positions[t])?endpoint.levels[ref]:
    unknown(ctx,"PROFILE_ENDPOINT_LEVEL","PIPE_REFERENCE_IS_UNAVAILABLE_AT_THIS_PROFILE_XY",sourcePoints(ctx,endpoint.levels[ref]));
  }
  if(!active||!xyEqual(positionA,positions[0])||!xyEqual(positionB,positions[1])){
   return unknown(ctx,"PROFILE_INTERMEDIATE_LEVEL","INTERMEDIATE_PHYSICAL_REFERENCE_UNRESOLVED");
  }
  const selected=ref===config.reference;
  return element(ctx,finite(mix(positionA.z,positionB.z,t)),
   "Z_A_PLUS_T_TIMES_Z_B_MINUS_Z_A",{points:sourcePoints(ctx,a.levels[ref],b.levels[ref]),
    evidenceRefs:ids([...a.levels[ref].evidenceRefs,...b.levels[ref].evidenceRefs]),status:"INFERRED_HYPOTHESIS",
    assumptions:selected?assumptions:[...assumptions,"LINEAR_VERTICAL_OFFSETS_BETWEEN_COLOCATED_ENDPOINT_REFERENCES"],
    limitations:["CONDITIONAL_SCENARIO_ONLY"]});
 };
 return {active,scenario,levelAt};
}
function profile(ctx,geometry,surface,scenario){
 const [a,b]=geometry.positions, length=geometry.data.horizontal.value;
 const horizontal=t=>t===0?a:t===1?b:pointAt(a,b,t);
 const knots=breakpoints(surface,a,b,length);
 const fractions=[...new Set([0,.25,.5,.75,1,...knots])].sort((a,b)=>a-b);
 const rows=fractions.map(t=>{
  const {x,y}=horizontal(t), levels=Object.fromEntries(Object.keys(REF).map(ref=>[ref,scenario.levelAt(ref,t)]));
  const ground=surface.at({x,y});
  const spanLevel=levels[scenario.scenario.reference];
  const position=element(ctx,{x,y,z:spanLevel.value},scenario.active?"A_PLUS_T_TIMES_B_MINUS_A":"NOMINAL_PLAN_CHORD_STATION",
   {points:geometry.points,evidenceRefs:spanLevel.evidenceRefs,status:"INFERRED_HYPOTHESIS",
    assumptions:scenario.active?scenario.scenario.assumptions:["PLAN_STATION_REFERENCE_ONLY"],
    limitations:["NOMINAL_CHAINAGE_IS_NOT_ACTUAL_PIPE_CHAINAGE"]});
  return {t,chainageM:length==null?null:t*length,xy:{x,y},position,ground,levels,
   depths:Object.fromEntries(Object.entries(DEPTH).map(([ref,name])=>[name,depth(ctx,ground,levels[ref],ref,t>0&&t<1)]))};
 });
 const intervals=knots.slice(1).map((upper,i)=>{
  const lower=knots[i],midpoint=(lower+upper)/2;
  const interior=surface.modeledAt(horizontal(midpoint));
  const endpoints=[lower,upper].map(t=>surface.modeledAt(horizontal(t)));
  const guaranteed=interior.value!=null&&endpoints.every(p=>p.value!=null);
  return {tStart:lower,tEnd:upper,fromM:length==null?null:lower*length,toM:length==null?null:upper*length,
   hiddenAlignment:"UNRESOLVED",nominal:scenario.active?"INFERRED_HYPOTHESIS":"UNRESOLVED",
   ground:guaranteed?endpoints:null,groundFlags:interior.flags};
 });
 return {chainageDefinition:"NOMINAL_HORIZONTAL_CHORD_DISTANCE_FROM_ORDERED_START",actualPipeChainage:null,
  rows,intervals,unresolvedIntervals:intervals.map(i=>({
   fromM:i.fromM,toM:i.toM,unsupportedGround:!i.ground,unsupportedNominalPipe:i.nominal==="UNRESOLVED",
   physicalContinuity:"UNRESOLVED"
  }))};
}
function traceGeometry(ctx,geometry,scenario,reference){
 const {p,candidate,adapters}=ctx, ends=[candidate.from,candidate.to], pair=ends.map(end=>end.assetId);
 const [a,b]=geometry.positions,length=geometry.data.horizontal.value,dir=vector(a,b);
 const traces=[],quarantined=[];
 for(const orientation of [pair,[...pair].reverse()]){
  const scope=I.sectorId(p.id,orientation);
  const sources=new Map(p.evidence.filter(s=>s.sectorId===scope&&s.projectId===p.id&&text(s.id)&&text(s.ref)&&
   p.evidence.filter(x=>x.id===s.id).length===1).map(s=>[s.id,s]));
  const points=p.points.filter(pt=>pt.kind==="PIPE_TRACE_POINT"&&pt.sectorId===scope&&ends.some(end=>end.assetId===pt.assetId&&
   (!pt.openingId||end.portId==null||JSON.parse(end.portId)[2]===pt.openingId)));
  const start=orientation[0]===pair[0]?a:b,vec=orientation[0]===pair[0]?[dir.x,dir.y]:[-dir.x,-dir.y];
  const assessment=adapters.trace({...p,pair:orientation,points},sources,start,vec,length);
  quarantined.push(...assessment.quarantined);
  for(const retained of assessment.retainedObservations){
   const point=ctx.index.get(retained.observationId), source=sources.get(point.evidenceSourceId);
   const coordinates=point.normalized;
   const t=supportedParameter(a,b,coordinates,length);
   const attributable=retained.verificationStatus==="DOCUMENTED_TECHNICAL_REVIEW"||point.sourceClass==="SIMULATED";
   const effectiveReference=attributable&&text(point.traceReferenceRef)&&["SONDE","CCTV"].includes(adapters.traceMethods[source.type])&&
    TRACE_REFERENCES.includes(point.traceReference)?point.traceReference:null;
   const flags=[...retained.reasons];
   if(scenario.active&&t!=null){
    const offset=Math.abs(cross(dir,vector(a,coordinates))/length);
    if(offset>EPS)flags.push("TRACE_DIFFERS_FROM_NOMINAL_PLAN");
    if(t>=0&&t<=1&&effectiveReference===REF[reference]&&Math.abs(coordinates.z-mix(a.z,b.z,t))>EPS)
     flags.push("TRACE_DIFFERS_FROM_NOMINAL_ELEVATION_AT_PROJECTED_STATION");
   }
   traces.push({...observed(ctx,point),effectiveReference,declaredReference:point.traceReference??null,
    source:{...source},sequence:point.sequence??null,acquisitionChainageM:point.chainageM??null,
    projectedStationM:t==null?null:t*length,flags,verificationStatus:retained.verificationStatus});
  }
 }
 const sourceIds=ids(traces.map(t=>t.source.id));
 const sampledPolylines=sourceIds.flatMap(id=>{
  const members=traces.filter(t=>t.source.id===id), [first]=members;
  const captured=p.points.filter(pt=>pt.kind==="PIPE_TRACE_POINT"&&pt.evidenceSourceId===id);
  const key=members.every(t=>t.sequence==null)?"acquisitionChainageM":"sequence";
  const reference=first.effectiveReference;
  if(members.length<2||members.length!==captured.length||!text(first.source.sampledPolylineRef)||!reference||
   members.some(t=>t.effectiveReference!==reference||t[key]==null))return [];
  const ordered=[...members].sort((a,b)=>a[key]-b[key]);
  if(new Set(ordered.map(t=>t[key])).size!==ordered.length)return [];
  const documented=first.source.sourceClass==="SIMULATED"||ordered.every(t=>t.verificationStatus==="DOCUMENTED_TECHNICAL_REVIEW");
  if(!documented)return [];
  const length=ordered.slice(1).reduce((sum,t,i)=>sum+space(ordered[i].value,t.value),0);
  return [{...element(ctx,finite(length),"SUM_OF_SPATIAL_CHORDS_BETWEEN_ORDERED_TRACE_SAMPLES",
   {points:ordered.map(t=>t.observation),evidenceRefs:[first.source.ref,first.source.sampledPolylineRef,...ordered.map(t=>t.observation.traceReferenceRef)],
    assumptions:["DOCUMENTED_POLYLINE_ORDER_AND_PHYSICAL_REFERENCE"],limitations:["SAMPLED_LENGTH_ONLY","COVERAGE_BETWEEN_SAMPLES_UNVERIFIED"]}),
   sourceId:id,physicalReference:reference,orderedObservationIds:ordered.map(t=>t.observation.observationId)}];
 });
 return {points:traces,sampledPolylines,quarantined:byRecord(quarantined),
  estimatedInstalledLength:unknown(ctx,"ESTIMATED_PIPE_LENGTH","CONTINUOUS_PATH_UNESTABLISHED"),
  verifiedInstalledLength:unknown(ctx,"VERIFIED_PIPE_LENGTH","NO_INDEPENDENT_INSTALLED_LENGTH_EVIDENCE")};
}
function assess(p,candidate,config,adapters){
 const frame=p.survey.frames.find(f=>f.id===p.survey.primaryFrameId);
 const source=[...p.manholes.map(m=>m.cover),...p.points];
 const index=new Map(source.map(p=>[p.observationId,p]));
 const ctx={p,candidate,frame,adapters,index};
 const endpoints=[candidate.from,candidate.to].map((end,i)=>endpoint(ctx,end,index.get(candidate.geometry.vertices[i].observationId)));
 const geometry=metrics(ctx,endpoints,config.reference);
 const surface=surfaceModel(ctx,config.surface,...geometry.positions);
 const scenario=nominalScenario(ctx,geometry,endpoints,config);
 const sectionProfile=profile(ctx,geometry,surface,scenario);
 const traces=traceGeometry(ctx,geometry,scenario,config.reference);
 const candidateAssets=endpoints.map(e=>e.assetId);
 const publicEndpoints=endpoints.map(e=>({
  assetId:e.assetId,portId:e.portId,openingId:e.openingId,anchorObservationId:e.anchor.observationId,section:e.section,flags:e.flags,
  references:Object.fromEntries(Object.entries(REF).map(([ref,kind])=>{
   const location=e.locations[ref], pipe=e.levels[ref];
   const ground=location?surface.at(location):unknown(ctx,"SURFACE_EVALUATION","PIPE_XY_UNAVAILABLE");
   return [ref,{definition:kind,location,level:pipe,ground,depthDefinition:DEPTH[ref],depth:depth(ctx,ground,pipe,ref)}];
  }))
 }));
 const usedGround=new Set([
  ...sectionProfile.rows.flatMap(row=>row.ground.observationIds),
  ...publicEndpoints.flatMap(end=>Object.values(end.references).flatMap(ref=>ref.ground.observationIds))
 ]);
 const alignedGround=surface.ground.filter(pt=>usedGround.has(pt.observationId)||surface.cells.some(cell=>cell.points.includes(pt)));
 const reportPoints=source.filter(pt=>pt.kind!=="PIPE_TRACE_POINT"&&
  (candidateAssets.includes(pt.assetId)||usedGround.has(pt.observationId)||alignedGround.includes(pt)));
 const observations=sorted(reportPoints,p=>p.observationId).map(p=>observed(ctx,p));
 const conflictFlags=ids([...endpoints.flatMap(e=>e.flags),...sectionProfile.rows.flatMap(r=>[...r.ground.flags,
  ...Object.values(r.depths).flatMap(d=>d.flags)]),...publicEndpoints.flatMap(e=>Object.values(e.references).flatMap(r=>r.depth.flags)),
  ...sectionProfile.intervals.flatMap(i=>i.groundFlags),...traces.points.flatMap(t=>t.flags)]);
 return {schema:VERSION,projectId:p.id,candidateId:candidate.id,frame,simulationFlag:p.simulationFlag,
  physicalContinuity:"UNVERIFIED",observations,endpoints:publicEndpoints,metrics:geometry.data,
  surface:config.surface,scenario:scenario.scenario,
  planEndpoints:geometry.positions.map(({x,y})=>({x,y})),
  hiddenAlignment:unknown(ctx,"HIDDEN_ALIGNMENT","ISOLATED_POINTS_DO_NOT_ESTABLISH_CONTINUOUS_GEOMETRY"),
  profile:sectionProfile,trace:traces,conflictFlags,
  limitations:["NO_PHYSICAL_DETECTION_OR_SURVEY_ACCURACY_CLAIM","UNCERTAINTY_PROPAGATION_OUTSIDE_TASK_02"]};
}
function canonicalData(data){
 const {manholes,points,fieldValues,evidence,evidenceReviews,survey,...scope}=data;
 return {...scope,manholes:byRecord(manholes.map(m=>({...m,openings:byRecord(m.openings)}))),
  points:byRecord(points),fieldValues:byRecord(fieldValues),evidence:byRecord(evidence),
  evidenceReviews:byRecord(evidenceReviews.map(r=>({...r,observationHashes:Array.isArray(r.observationHashes)?
   sorted(r.observationHashes):r.observationHashes??null}))),
  survey:survey?{...survey,frames:byRecord(survey.frames),benchmarks:byRecord(survey.benchmarks),controls:byRecord(survey.controls)}:null};
}
function build(data,config){
 const frozenData=canonicalData(data);
 return {data:frozenData,result:root.SubterraV2.geometryResult(frozenData,config)};
}
function freeze(p,data,raw){
 const config=options(raw),previous=p.geometryAssessments??[],previousOutputHash=previous.at(-1)?.outputHash??null;
 const assessed=build(data,config);
 const snapshot={schema:SNAPSHOT,engineVersion:VERSION,id:"GEOMETRY-"+(previous.length+1),config,previousOutputHash,
  ...assessed,inputHash:I.hash([assessed.data,config,previousOutputHash]),outputHash:I.hash(assessed.result)};
 return {...p,geometryAssessments:[...previous,snapshot]};
}
function replay(snapshot){
 if(snapshot?.schema!==SNAPSHOT||snapshot.engineVersion!==VERSION)throw Error("Unsupported geometry snapshot version");
 const config=options(snapshot.config), data=canonicalData(snapshot.data);
 if(I.hash([data,config,snapshot.previousOutputHash])!==snapshot.inputHash||I.hash(snapshot.result)!==snapshot.outputHash||
    I.canonical(config)!==I.canonical(snapshot.config))throw Error("Geometry snapshot integrity check failed");
 const result=root.SubterraV2.geometryResult(data,config);
 if(I.hash(result)!==snapshot.outputHash)throw Error("Geometry snapshot replay differs");
 return result;
}
function validateProject(p){
 const records=sections(p.geometrySections);
 for(const record of records){
  const match=p.points.find(pt=>pt.observationId===record.invertId);
  if(match?.kind!=="PIPE_INVERT"||match.sourceClass!==record.sourceClass)throw Error("Section has an invalid invert observation reference");
 }
 const history=p.geometryAssessments??[];
 if(!Array.isArray(history))throw Error("Invalid geometry assessment history");
 let previous=null;
 history.forEach((snapshot,i)=>{
  if(snapshot?.id!=="GEOMETRY-"+(i+1)||snapshot.data?.id!==p.id||snapshot.previousOutputHash!==previous)
   throw Error("Geometry snapshot history link failed");
  replay(snapshot);
  previous=snapshot.outputHash;
 });
}
root.SubterraGeometry=Object.freeze({VERSION,REF,DEPTH,TRACE_REFERENCES,options,assess,sections,addSection,freeze,replay,validateProject,canonicalData});
})(window);
