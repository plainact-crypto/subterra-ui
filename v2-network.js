/* TASK 01 deterministic candidate enumeration and optional direct-port matching. */
(function(root){
"use strict";
const I=root.SubterraIntegrity;
const VERSION="subterra-network/2";
const LIMITS=Object.freeze({assetPairs:256,candidates:512,physicalEdges:24,searchNodes:20000});
const CAPS={assetPairs:5000,candidates:10000,physicalEdges:64,searchNodes:100000};
const order=I.order;
const sorted=(values,key=value=>value)=>[...values].sort((a,b)=>order(key(a),key(b)));
const key=(...parts)=>JSON.stringify(parts);
const portId=(asset,opening)=>key("PORT",asset,opening);
const edgeId=(a,b)=>key("DIRECT_PORT_PAIR",...sorted([a,b]));
const num=n=>typeof n==="number"&&Number.isFinite(n);
const unique=values=>sorted(new Set(values.filter(Boolean)));
const round=(n,d)=>Math.abs(n)>Number.MAX_SAFE_INTEGER/10**d?n:Math.round(n*10**d)/10**d;

function limits(raw={}){
 const mode=raw.mode??"NETWORK";
 if(!["NETWORK","COVER_PAIRS_ONLY"].includes(mode))throw Error("Invalid network assessment mode");
 const budgets=Object.fromEntries(Object.entries(LIMITS).map(([name,fallback])=>{
  const value=raw[name]??fallback;
  if(!Number.isSafeInteger(value)||value<1||value>CAPS[name])throw Error("Invalid network search limit: "+name);
  return [name,value];
 }));
 return {...budgets,mode};
}
function completeCoverScanOptions(pairCount){
 if(!Number.isSafeInteger(pairCount)||pairCount<1)throw Error("At least two compatible covers are required for a complete scan");
 if(pairCount>CAPS.assetPairs||2*pairCount>CAPS.candidates)throw Error("The complete cover-pair scan would exceed the configured computational ceiling");
 return limits({mode:"COVER_PAIRS_ONLY",assetPairs:pairCount,candidates:2*pairCount});
}
function feature(value,units,{points=[],sources=[],assumptions=[],conflict=false,calculated=false}={}){
 return {value:value??null,units,observationIds:unique([...points.map(p=>p.observationId),...sources.map(s=>s.observationId)]),
  sourceClasses:unique([...points.map(p=>p.sourceClass),...sources.map(s=>s.sourceClass)]),
  evidenceRefs:unique([...points.map(p=>p.evidenceRef),...sources.map(s=>s.ref??s.evidenceRef)]),
  calculationStatus:value==null?"UNKNOWN":calculated?"CALCULATED":"DOCUMENTED_INPUT",
  assumptions,conflictStatus:conflict?"UNRESOLVED_CONFLICT":value==null?"UNASSESSED":"NO_CONFLICT_IDENTIFIED"};
}
function geometry(a,b){
 const x=b.normalized.x-a.normalized.x,y=b.normalized.y-a.normalized.y,raw=Math.hypot(x,y);
 const length=num(raw)?raw:null;
 return {x,y,length,bearing:length>0?round((Math.atan2(x,y)*180/Math.PI+360)%360,1)%360:null};
}
const anchor=(asset,port)=>port?.invert??port?.center??asset.cover;
function vertex(p){
 const invert=p.pointDefinition==="PIPE_INVERT";
 return {x:p.normalized.x,y:p.normalized.y,z:invert?p.normalized.z:null,frame:p.normalized.frame,
  formula:invert?"IDENTITY_INVERT_XYZ":"PLAN_XY_WITH_UNKNOWN_BURIED_Z",observationId:p.observationId};
}
const knownText=v=>{
 const value=I.text(v).toUpperCase();
 return ["","UNKNOWN","UNVERIFIED","UNSPECIFIED","N/A","NA","NONE","NULL","-","?"].includes(value)?null:value;
};
function compareAttributes(a,b,kind,dimension,units){
 const current=root.SubterraV2.openingAttribute,first=current(a.opening,kind),second=current(b.opening,kind);
 const av=dimension(first),bv=dimension(second),comparable=kind!=="DIAMETER"||first.diameterBasis===second.diameterBasis;
 const value=av==null||bv==null||!comparable?null:av===bv?"MATCH":"DIFFERENT";
 return {...feature(value,units,{sources:[first,second],calculated:true,conflict:value==="DIFFERENT",
  assumptions:["Exact agreement on recorded attributes. Compatibility is unresolved when either value is unknown."]}),recordedValues:[av,bv]};
}
const diameter=o=>num(o.diameterMm)&&o.diameterMm>0?o.diameterMm:null;
function direction(port,north){
 if(!port?.center||!port.axis)return feature(null,"deg");
 const g=geometry(port.center,port.axis);
 return feature(g.bearing,"deg",{points:[port.center,port.axis],calculated:true,
  assumptions:["Opening center toward the surveyed outward pipe-axis point, clockwise from "+north+"."]});
}

const FLOW_METHODS=Object.freeze(["DIRECT_FLOW_OBSERVATION","TRACER_TRANSIT_OBSERVATION"]);
const validFlowObservation=obs=>!!obs&&FLOW_METHODS.includes(obs.method)&&root.SubterraSurvey.isUtcTime(obs.observedAt);
function hydraulicEvidence(documents){
 const choices=new Map(documents.map(document=>[I.canonical(document.direction),document.direction]));
 return {status:choices.size>1?"CONFLICTING_OR_VARIABLE_OBSERVED_FLOW":choices.size===1?"DOCUMENTED_FLOW_OBSERVATION":"UNRESOLVED",
  direction:choices.size===1?choices.values().next().value:null,documents};
}
function connectivityEvidence(documents,conflict=false){
 return {status:conflict?"DOCUMENTARY_CONFLICT":documents.some(d=>d.meaning==="DOCUMENTED_DIRECT_SPAN")?"DOCUMENTED_DIRECT_SPAN":
  documents.length?"DOCUMENTED_ENDPOINT_CONTINUITY":"UNRESOLVED",documents,physicalVerification:"UNESTABLISHED"};
}

function documentaryRecords(p,review,ports){
 const counts=new Map(),assets=new Set(p.manholes.map(m=>m.id));
 for(const source of p.evidence)counts.set(source.id,(counts.get(source.id)||0)+1);
 const sectors=new Map(),connectivity=new Map(),hydraulicFlow=new Map(),prohibits=new Map(),seals=new Map(),unscoped=[];
 const chronology=new Map((p.evidenceChronology??[]).map(item=>[item.id,item]));
 for(const source of p.evidence){
  if(source.projectId!==p.id||!I.text(source.id)||counts.get(source.id)!==1||!I.text(source.ref))continue;
  let scope;
  try{scope=JSON.parse(source.sectorId);}catch{continue;}
  if(!Array.isArray(scope)||scope.length!==3||scope[0]!==p.id||scope[1]===scope[2]||
   !assets.has(scope[1])||!assets.has(scope[2])||I.sectorId(p.id,scope.slice(1))!==source.sectorId)continue;
  if(!sectors.has(source.sectorId))sectors.set(source.sectorId,new Map());
  sectors.get(source.sectorId).set(source.id,source);
  if(p.simulationFlag||source.sourceClass!=="FIELD_OBSERVED"||!["PERMANENT_PORT_SEAL","CCTV_CONTINUITY","DIRECT_SPAN_CONTRADICTION","OBSERVED_HYDRAULIC_FLOW"].includes(source.type))continue;
  const reviews=review(p,source);
  if(!reviews.length)continue;
  const document={id:source.id,ref:source.ref,sourceClass:source.sourceClass,
   reviewRefs:unique(reviews.map(r=>r.reviewRef)),reviewStatus:"DOCUMENTED_TECHNICAL_REVIEW",identityAuthentication:"UNAUTHENTICATED"};
  if(source.type==="PERMANENT_PORT_SEAL"){
   const port=source.port;
   if(!port||!scope.slice(1).includes(port.assetId)||!ports.has(portId(port.assetId,port.openingId))){
    unscoped.push({code:"UNRESOLVED_DOCUMENT_SCOPE",documents:[document]});continue;
   }
   const id=portId(port.assetId,port.openingId);
   seals.set(id,[...(seals.get(id)??[]),document]);
   continue;
  }
  const ids=source.openingIds;
  if(!Array.isArray(ids)||ids.length!==2){
   if(source.directSpan===true||source.type==="DIRECT_SPAN_CONTRADICTION")unscoped.push({code:"UNRESOLVED_DOCUMENT_SCOPE",documents:[document]});
   continue;
  }
  const ends=[portId(scope[1],ids[0]),portId(scope[2],ids[1])];
  if(!ends.every(id=>ports.has(id))){
   if(source.directSpan===true||source.type==="DIRECT_SPAN_CONTRADICTION")unscoped.push({code:"UNRESOLVED_DOCUMENT_SCOPE",documents:[document]});
   continue;
  }
  const id=edgeId(...ends);
  const trail=chronology.get(source.id);
  const inspection={assetIds:scope.slice(1),portIds:ends,observedAt:source.inspectionObservedAt??trail?.observedAt??null,
   recordedAt:trail?.recordedAt??null};
  if(source.type==="OBSERVED_HYDRAULIC_FLOW"){
   const measured=source.observedFlow,from=measured&&portId(measured.from?.assetId,measured.from?.openingId);
   const to=measured&&portId(measured.to?.assetId,measured.to?.openingId);
   if(!ends.includes(from)||!ends.includes(to)||from===to||!validFlowObservation(measured))continue;
   const record={...document,inspection,observedAt:measured.observedAt,method:measured.method,direction:{fromPortId:from,toPortId:to}};
   hydraulicFlow.set(id,[...(hydraulicFlow.get(id)??[]),record]);
   continue;
  }
  const record={...document,inspection,
   meaning:source.type==="DIRECT_SPAN_CONTRADICTION"?"CONTRADICTED_DIRECT_SPAN":source.directSpan===true?"DOCUMENTED_DIRECT_SPAN":"ENDPOINT_CONTINUITY_DIRECTNESS_UNRESOLVED"};
  const target=source.type==="DIRECT_SPAN_CONTRADICTION"?prohibits:connectivity;
  target.set(id,[...(target.get(id)??[]),record]);
 }
 return {sectors,connectivity,hydraulicFlow,prohibits,seals,unscoped};

}

function traceBySector(p){
 const traces=new Map();
 for(const pt of p.points){
  if(pt.kind!=="PIPE_TRACE_POINT"||!I.text(pt.sectorId))continue;
  if(!traces.has(pt.sectorId))traces.set(pt.sectorId,[]);
  traces.get(pt.sectorId).push(pt);
 }
 return traces;
}
function makeCandidate(p,first,second,fromPort,toPort,shared,context){
 const from=anchor(first,fromPort),to=anchor(second,toPort),portBased=!!fromPort;
 const g=geometry(from,to),north=context.north;
 const sectorId=I.sectorId(p.id,[first.id,second.id]);
 const points=[from,to],invA=fromPort?.invert,invB=toPort?.invert;
 const rawDrop=invA&&invB?invA.normalized.z-invB.normalized.z:null,fall=num(rawDrop)?rawDrop:null;
 const rawGrade=fall!=null&&g.length>0?100*(fall/g.length):null,grade=num(rawGrade)?rawGrade:null;
 const tracePoints=context.traces.get(sectorId)??[];
 const scoped=context.docs.sectors.get(sectorId)??new Map();
 const relevantTrace=tracePoints.filter(pt=>{
  if(!pt.openingId||!portBased)return true;
  return pt.assetId===first.id?pt.openingId===fromPort.openingId:pt.assetId===second.id&&pt.openingId===toPort.openingId;
 });
 const trace=relevantTrace.length?context.trace({...p,pair:[first.id,second.id],points:relevantTrace},scoped,from.normalized,[g.x,g.y],g.length):null;
 const hasTraceConflict=!!trace?.retainedObservations.some(t=>t.predictionStatus==="RECONCILIATION_REQUIRED");
 if(trace)trace.scope="SECTOR_OBSERVATIONS_REQUIRE_PORT_ATTRIBUTION";
 const spatial=[...scoped.values()].filter(s=>s.type==="SPATIAL_CONSTRAINTS"&&s.spatialConflict===true&&
  s.sourceClass==="FIELD_OBSERVED"&&!p.simulationFlag&&context.review(p,s).length);
 const roles=portBased?[fromPort,toPort].map(port=>knownText(port.opening.role)??"UNKNOWN"):null;
 const condition=portBased?[fromPort,toPort].map(port=>knownText(port.opening.condition)??"UNKNOWN"):null;
 const roleConflict=roles&&(roles[0]==="INLET"||roles[1]==="OUTLET");
 const eps=[vertex(from),vertex(to)];
 const uncertaintyPoints=[...new Map([...points,fromPort?.center,toPort?.center,fromPort?.axis,toPort?.axis,...relevantTrace]
  .filter(pt=>pt?.normalized).map(pt=>[pt.observationId,pt])).values()];
 const features={
  planLength:feature(g.length==null?null:round(g.length,3),"m",{points,calculated:true,assumptions:["Nominal XY chord in the declared frame."]}),
  bearing:feature(g.bearing,"deg",{points,calculated:true,assumptions:["Clockwise from declared "+north+"."]}),
  invertDifference:feature(fall,"m",{points:[invA,invB].filter(Boolean),calculated:true,conflict:fall!=null&&fall<=0,
   assumptions:["Source invert elevation minus destination invert elevation."]}),
  chordGrade:feature(grade==null?null:round(grade,2),"%",{points:[invA,invB].filter(Boolean),calculated:true,conflict:fall!=null&&fall<=0,
   assumptions:["Signed fall divided by horizontal invert chord length. Flow and connectivity remain unresolved."]}),
  openingDirectionFrom:direction(fromPort,north),openingDirectionTo:direction(toPort,north),
  material:portBased?compareAttributes(fromPort,toPort,"MATERIAL",o=>knownText(o.material),"relation"):feature(null,"relation"),
  diameter:portBased?compareAttributes(fromPort,toPort,"DIAMETER",diameter,"relation"):feature(null,"relation"),
  openingRoles:feature(roles,"role",{sources:portBased?[fromPort.opening,toPort.opening]:[],conflict:roleConflict}),
  openingConditions:feature(condition,"condition",{sources:portBased?[fromPort.opening,toPort.opening]:[]}),
  continuity:feature(null,"review status"),
  hydraulicFlow:feature(null,"observed port direction"),
  trace:feature(trace,"observations",{points:relevantTrace.filter(pt=>pt.normalized),sources:unique(relevantTrace.map(pt=>pt.evidenceSourceId)).map(id=>scoped.get(id)).filter(Boolean),
   conflict:hasTraceConflict,assumptions:["Retain source-linked points. A trace does not construct continuous pipe geometry."]}),
  spatialConflict:feature(spatial.length?spatial.map(s=>s.ref):null,"document references",{sources:spatial,conflict:spatial.length>0}),
  uncertaintyInputs:feature(uncertaintyPoints.some(pt=>pt.uncertainty.horizontal||pt.uncertainty.vertical||pt.uncertainty.covariance||pt.uncertainty.groupId)?
   uncertaintyPoints.map(pt=>({observationId:pt.observationId,...pt.uncertainty})):null,"reported input",{points:uncertaintyPoints,
   assumptions:["Input uncertainty and covariance only. Propagation is deferred."]})
 };
 const reasons=portBased?["VISIBLE_PHYSICAL_PORT_PAIR"]:["PORT_INVENTORY_INCOMPLETE_ASSET_HYPOTHESIS"];
 if(g.length===0)reasons.push("COINCIDENT_NOMINAL_XY");
 if(g.length===null)reasons.push("PLAN_GEOMETRY_UNAVAILABLE");
 if(roles?.includes("UNKNOWN"))reasons.push("OPENING_ROLE_UNRESOLVED");
 if(condition?.some(c=>["CAPPED","BLOCKED"].includes(c))||portBased&&[fromPort,toPort].some(port=>port.opening.role==="CAPPED"))
  reasons.push("REPORTED_PORT_CONDITION_REQUIRES_DOCUMENTATION");
 if(Object.values(features).some(f=>f.conflictStatus==="UNRESOLVED_CONFLICT"))reasons.push("SOFT_EVIDENCE_DISAGREEMENT");
 for(const status of shared.constraints)reasons.push(status.code);
 return {id:key(portBased?"PORT_HYPOTHESIS":"ASSET_HYPOTHESIS",fromPort?.id??first.id,toPort?.id??second.id),
  assetPairId:key("ASSET_PAIR",...sorted([first.id,second.id])),edgeId:shared.edgeId,
  from:{assetId:first.id,portId:fromPort?.id??null},to:{assetId:second.id,portId:toPort?.id??null},
  status:shared.constraints.length?"DIRECT_MODEL_EXCLUDED":"UNRESOLVED",
  reviewStatus:"UNREVIEWED",
  physicalContinuity:"UNVERIFIED",calculationStatus:"PROVISIONAL_CANDIDATE",reasons,features,
  geometry:{status:"NOMINAL_PROVISIONAL_CONNECTOR",vertices:eps,intermediateAlignment:null,depth:null,intermediateJunction:"POSSIBLE_UNOBSERVED"}};
}

function requiredEdges(docs){
 const required=new Map();
 for(const [id,records] of docs.connectivity){
  const direct=records.filter(r=>r.meaning==="DOCUMENTED_DIRECT_SPAN");
  if(direct.length)required.set(id,direct);
 }
 return required;
}
function solve(edges,docs,required,search,candidatesComplete,policy=null){
 const conflicts=[],used=new Map(),listed=new Set(edges.filter(e=>!e.constraints.length).map(e=>e.id)),missing=[];
 for(const [id,records] of required){
  const ports=records[0].inspection.portIds;
  const blocked=[...(docs.prohibits.get(id)??[]),...ports.flatMap(p=>docs.seals.get(p)??[])];
  if(blocked.length)conflicts.push({code:"DIRECT_SPAN_REQUIRED_AND_PROHIBITED",edgeIds:[id],documents:[...records,...blocked]});
  for(const port of ports){
   if(used.has(port))conflicts.push({code:"REQUIRED_DIRECT_SPANS_SHARE_PORT",portId:port,edgeIds:sorted([id,used.get(port)]),documents:[...records,...required.get(used.get(port))]});
   else used.set(port,id);
  }
  if(policy?.rejected.has(id))conflicts.push({code:"DECLARED_MODEL_CONTRADICTS_DOCUMENTARY_REQUIREMENT",
   edgeIds:[id],documents:records});
  if(!listed.has(id))missing.push(id);
 }
 if(conflicts.length)return {status:"CONFLICT",hypotheses:[],hypothesisCount:0,evaluatedHypotheses:0,visitedNodes:0,conflicts,reasons:[]};
 const reasons=[];
 if(!candidatesComplete)reasons.push("CANDIDATE_SEARCH_INCOMPLETE");
 if(missing.length||docs.unscoped.length)reasons.push("DOCUMENTED_CONSTRAINT_UNRESOLVED_IN_MODEL");
 const scoped=edges.filter(e=>e.constraints.length===0&&!policy?.rejected.has(e.id));
 if(scoped.length>search.physicalEdges)reasons.push("PHYSICAL_EDGE_LIMIT");
 if(reasons.length)return {status:"INCOMPLETE",hypotheses:null,hypothesisCount:null,evaluatedHypotheses:0,visitedNodes:0,conflicts,reasons};
 const optional=scoped.filter(e=>!required.has(e.id)),occupied=new Set(used.keys()),selected=[...required.keys()],hypotheses=[];
 let visitedNodes=0,stopped=false;
 function visit(i){
  if(visitedNodes===search.searchNodes){stopped=true;return;}
  visitedNodes++;
  if(i===optional.length){
   if(!policy||policy.obligations.every(({edgeIds})=>selected.some(id=>edgeIds.has(id))))
    hypotheses.push({edgeIds:sorted(selected)});
   return;
  }
  const e=optional[i];
  visit(i+1);
  if(!stopped&&e.portIds.every(port=>!occupied.has(port))){
   e.portIds.forEach(port=>occupied.add(port));selected.push(e.id);
   visit(i+1);
   selected.pop();e.portIds.forEach(port=>occupied.delete(port));
  }
 }
 visit(0);
 return {status:stopped?"INCOMPLETE":"COMPLETE",hypotheses:stopped?null:hypotheses,hypothesisCount:stopped?null:hypotheses.length,
  evaluatedHypotheses:hypotheses.length,visitedNodes,conflicts,reasons:stopped?["SEARCH_NODE_LIMIT"]:[]};
}

function classifyEdges(edges,required,enumeration){
 const complete=enumeration.status==="COMPLETE";
 const conflictsByEdge=new Map();
 for(const conflict of enumeration.conflicts)for(const id of conflict.edgeIds??[])
  conflictsByEdge.set(id,[...(conflictsByEdge.get(id)??[]),...(conflict.documents??[])]);
 const participation=new Map(),requiredByPort=new Map();
 if(complete){
  for(const h of enumeration.hypotheses)for(const id of h.edgeIds)participation.set(id,(participation.get(id)??0)+1);
 }
 if(enumeration.status!=="CONFLICT"){
  for(const e of edges)if(required.has(e.id)&&!e.constraints.length)
   for(const port of e.portIds)requiredByPort.set(port,e.id);
 }
 for(const e of edges){
  const documentaryConflict=conflictsByEdge.has(e.id),locallyEligible=!e.constraints.length,documentaryRequirement=required.has(e.id);
  const blockingRequiredEdgeIds=unique(e.portIds.map(port=>requiredByPort.get(port)).filter(id=>id!==e.id));
  const count=complete?participation.get(e.id)??0:null;
  const conditionallyRequired=documentaryRequirement&&locallyEligible&&enumeration.status!=="CONFLICT";
  const status=documentaryConflict?"DOCUMENTARY_CONFLICT":
   !locallyEligible?"LOCALLY_EXCLUDED":
   blockingRequiredEdgeIds.length?"MUTUALLY_INCOMPATIBLE":
   conditionallyRequired&&complete?"CONDITIONALLY_REQUIRED":
   complete&&count>0?"GLOBALLY_FEASIBLE":complete?"ABSENT_FROM_FEASIBLE_MATCHINGS":"GLOBAL_FEASIBILITY_UNRESOLVED";
  const reasons=[...e.constraints.map(c=>c.code)];
  if(documentaryConflict)reasons.push("CONTRADICTORY_DOCUMENTARY_REQUIREMENTS");
  if(blockingRequiredEdgeIds.length)reasons.push("REQUIRED_EDGE_OCCUPIES_SHARED_PORT");
  if(conditionallyRequired)reasons.push("REVIEWED_DIRECT_SPAN_REQUIREMENT");
  if(status==="GLOBAL_FEASIBILITY_UNRESOLVED")reasons.push(enumeration.status==="CONFLICT"?"NO_CONSISTENT_DOCUMENTARY_MODEL":"EXACT_SEARCH_INCOMPLETE");
  if(status==="ABSENT_FROM_FEASIBLE_MATCHINGS")reasons.push("ABSENT_FROM_FEASIBLE_MATCHINGS");
  e.feasibility={status,locallyEligible,globallyFeasible:complete?count>0:null,feasibleMatchingCount:count,
   documentaryRequirement,conditionallyRequired,blockingRequiredEdgeIds,reasons};
  e.connectivity=connectivityEvidence(e.documents,documentaryConflict);
  if(documentaryConflict)e.connectivity.conflictDocuments=[...new Map(conflictsByEdge.get(e.id).map(d=>[d.id,d])).values()];
 }
 return new Map(edges.map(e=>[e.id,e]));
}
function applyEdgeEvidence(candidate,edge){
 if(!edge){
  candidate.reasons.push("CONTINUITY_UNRESOLVED");
  return;
 }
 const {connectivity,hydraulicFlow,feasibility}=edge;
 candidate.feasibility=feasibility;
 const conflict=connectivity.status==="DOCUMENTARY_CONFLICT";
 const supported=connectivity.status!=="UNRESOLVED";
 if(conflict)candidate.status="DOCUMENTARY_CONFLICT";
 else if(candidate.status==="UNRESOLVED"&&supported)candidate.status="DOCUMENTARILY_SUPPORTED";
 candidate.reviewStatus=supported?"DOCUMENTED_TECHNICAL_REVIEW":"UNREVIEWED";
 candidate.features.continuity=feature(supported?connectivity.status:null,"review status",{
  sources:[...connectivity.documents,...(connectivity.conflictDocuments??[])],conflict,assumptions:["Unordered endpoint evidence. Documentary review remains unauthenticated."]});
 candidate.features.hydraulicFlow=feature(hydraulicFlow.direction,"observed port direction",{
  sources:hydraulicFlow.documents,conflict:hydraulicFlow.status==="CONFLICTING_OR_VARIABLE_OBSERVED_FLOW",
  assumptions:["Flow direction requires a separate, dated observation. Inspection order and signed invert fall are separate inputs."]});
 if(!supported)candidate.reasons.push("CONTINUITY_UNRESOLVED");
 candidate.reasons=unique([...candidate.reasons,...feasibility.reasons]);
}
function prepare(p,rawLimits,adapters){
 const search=limits(rawLimits),coverOnly=search.mode==="COVER_PAIRS_ONLY";
 const assets=sorted(p.manholes,a=>a.id),compatible=assets.filter(a=>a.cover.normalized);
 const inventoryPairCount=assets.length*(assets.length-1)/2,assetPairCount=compatible.length*(compatible.length-1)/2;
 const ready=p.surfaceSurveyComplete===true&&compatible.length>=2;
 const portLists=new Map(),ports=new Map(),pointsByAsset=new Map();
 for(const pt of p.points){
  if(!pointsByAsset.has(pt.assetId))pointsByAsset.set(pt.assetId,[]);
  pointsByAsset.get(pt.assetId).push(pt);
 }
 for(const asset of assets){
  const scope={points:pointsByAsset.get(asset.id)??[]};
  const list=sorted(asset.openings,o=>o.id).map(opening=>{
   const id=portId(asset.id,opening.id);
   const port={id,assetId:asset.id,openingId:opening.id,opening:{...opening,observationId:id},
    center:adapters.point(scope,asset,"OPENING_CENTER",opening.id),invert:adapters.point(scope,asset,"PIPE_INVERT",opening.id),
    axis:adapters.point(scope,asset,"PIPE_AXIS_POINT",opening.id)};
   ports.set(id,port);
   return port;
  });
  portLists.set(asset.id,list);
 }
 const docs=documentaryRecords(p,adapters.review,ports),required=requiredEdges(docs);
 const frame=p.survey?.frames.find(f=>f.id===p.survey.primaryFrameId)??null;
 const context={...adapters,docs,north:frame?.northReference??null,traces:traceBySector(p)};
 const candidates=[],edges=[],pairs=[],incidence=new Map();
 function addAlternatives(a,b,pa,pb){
  if(candidates.length+2>search.candidates)return false;
  const id=pa&&pb?edgeId(pa.id,pb.id):null;
  const pairPorts=pa&&pb?[pa,pb]:[];
  const documents=docs.connectivity.get(id)??[];
  const constraints=[];
  if(geometry(anchor(a,pa),anchor(b,pb)).length===null)
   constraints.push({category:"STRUCTURAL_INVALIDITY",code:"INCOMPATIBLE_COORDINATE_CALCULATION",documents:[]});
  if(pairPorts.some(port=>port.opening.flowRegime==="NON_GRAVITY"))constraints.push({category:"STRUCTURAL_SCOPE",code:"OUTSIDE_GRAVITY_SCOPE",documents:[]});
  const seals=pairPorts.flatMap(port=>docs.seals.get(port.id)??[]);
  if(seals.length)constraints.push({category:"DOCUMENTED_PHYSICAL_CONFLICT",code:"DOCUMENTED_PERMANENT_SEAL",documents:seals});
  if(docs.prohibits.has(id))constraints.push({category:"DOCUMENTED_PHYSICAL_CONFLICT",code:"DOCUMENTED_DIRECT_SPAN_CONTRADICTION",documents:docs.prohibits.get(id)});
  const shared={edgeId:id,constraints};
  const directions=[makeCandidate(p,a,b,pa,pb,shared,context),makeCandidate(p,b,a,pb,pa,shared,context)];
  candidates.push(...directions);
  if(id){
   const ids=sorted(pairPorts.map(port=>port.id));
   edges.push({id,portIds:ids,directionCandidateIds:directions.map(c=>c.id),constraints,documents,hydraulicFlow:hydraulicEvidence(docs.hydraulicFlow.get(id)??[])});
   for(const port of ids){
    if(!incidence.has(port))incidence.set(port,[]);
    incidence.get(port).push(id);
   }
  }
  return true;
 }
 let generatedAll=ready,truncationReason=null;
 if(ready){
  pairLoop:for(let i=0;i<compatible.length;i++)for(let j=i+1;j<compatible.length;j++){
   if(pairs.length===search.assetPairs){generatedAll=false;truncationReason="ASSET_PAIR_LIMIT";break pairLoop;}
   const a=compatible[i],b=compatible[j],first=portLists.get(a.id),second=portLists.get(b.id);
   if(candidates.length+2>search.candidates){generatedAll=false;truncationReason="CANDIDATE_LIMIT";break pairLoop;}
   const pair={id:key("ASSET_PAIR",a.id,b.id),assetIds:[a.id,b.id],complete:true};
   pairs.push(pair);
   // Preserve incomplete opening inventory as a separate, capacity-free possibility.
   if(coverOnly||!a.inventoryComplete||!b.inventoryComplete||!first.length||!second.length)addAlternatives(a,b,null,null);
   if(coverOnly)continue;
   for(const pa of first)for(const pb of second)if(!addAlternatives(a,b,pa,pb)){
    pair.complete=false;generatedAll=false;truncationReason="CANDIDATE_LIMIT";break pairLoop;
   }
  }
 }
 return {p,search,coverOnly,assets,inventoryPairCount,assetPairCount,ready,portLists,ports,docs,required,frame,
  candidates,edges,pairs,incidence,generatedAll,truncationReason};
}
function enumerate(domain,policy=null){
 const {ready,coverOnly,edges,docs,required,search,generatedAll}=domain;
 return ready&&!coverOnly?solve(edges,docs,required,search,generatedAll,policy):
  {status:!ready?"AWAITING_SURVEY":"NOT_APPLICABLE_COVER_SCAN",hypotheses:null,hypothesisCount:null,evaluatedHypotheses:0,
   visitedNodes:0,conflicts:[],reasons:[!ready?"SURVEY_INVENTORY_REQUIRED":"COVER_SCAN_OMITS_PHYSICAL_PORT_MATCHING"]};
}
function assess(p,rawLimits,adapters){
 const domain=prepare(p,rawLimits,adapters);
 return describe(domain,enumerate(domain));
}
function generate(p,rawLimits,adapters){
 const domain=prepare(p,rawLimits,adapters);
 const pending={status:"NOT_RUN",hypotheses:null,hypothesisCount:null,evaluatedHypotheses:0,visitedNodes:0,conflicts:[],reasons:[]};
 const network=describe(domain,pending);
 return {network,match(excluded,obligations){
  const eligible=domain.edges.filter(edge=>!edge.constraints.length);
  const omitted=eligible.filter(edge=>!excluded.has(edge.id)&&obligations.some(({portId,edgeIds})=>
   edge.portIds.includes(portId)&&!edgeIds.has(edge.id)));
  const rejected=new Set([...excluded,...omitted.map(edge=>edge.id)]);
  return {...enumerate(domain,{rejected,obligations}),modeledEdgeIds:sorted(eligible.filter(edge=>!rejected.has(edge.id)).map(edge=>edge.id)),
   obligationOmissions:omitted.map(edge=>({edgeId:edge.id,scopeIds:obligations.filter(({portId,edgeIds})=>
    edge.portIds.includes(portId)&&!edgeIds.has(edge.id)).map(({scopeId})=>scopeId)}))};
 }};
}
function describe(domain,enumeration){
 const {p,search,coverOnly,assets,inventoryPairCount,assetPairCount,ready,portLists,ports,docs,required,frame,
  candidates,edges,pairs,incidence,generatedAll,truncationReason}=domain;
 const edgeIndex=classifyEdges(edges,required,enumeration);
 for(const candidate of candidates)applyEdgeEvidence(candidate,edgeIndex.get(candidate.edgeId));
 const unresolvedPorts=sorted(ports.values(),port=>port.id).map(port=>{
  const alternatives=sorted(incidence.get(port.id)??[]),incidentEdges=alternatives.map(id=>edgeIndex.get(id));
  const locallyEligibleEdgeIds=incidentEdges.filter(e=>e.feasibility.locallyEligible).map(e=>e.id);
  const complete=enumeration.status==="COMPLETE";
  const globallyFeasibleEdgeIds=complete?incidentEdges.filter(e=>e.feasibility.globallyFeasible).map(e=>e.id):null;
  const conditionallyRequiredEdgeIds=incidentEdges.filter(e=>e.feasibility.conditionallyRequired).map(e=>e.id);
  const occupied=complete?incidentEdges.reduce((sum,e)=>sum+e.feasibility.feasibleMatchingCount,0):null;
  return {id:port.id,assetId:port.assetId,openingId:port.openingId,alternativeEdgeIds:alternatives,
   locallyEligibleEdgeIds,globallyFeasibleEdgeIds,conditionallyRequiredEdgeIds,
   status:enumeration.status==="CONFLICT"?"DOCUMENT_CONFLICT_UNRESOLVED":coverOnly?"NOT_ASSESSED_COVER_ONLY":
    conditionallyRequiredEdgeIds.length?"CONDITIONAL_DOCUMENTED_CONNECTION":!complete?"GLOBAL_FEASIBILITY_UNRESOLVED":
    globallyFeasibleEdgeIds.length?"ALTERNATIVES_UNRESOLVED":"UNMATCHED_IN_MODELED_SCOPE",
   unmatchedAllowed:complete?occupied<enumeration.hypothesisCount:null,
   scope:coverOnly?"COVER_PAIRS_ONLY":generatedAll?"ENUMERATED_CANDIDATES":"INCOMPLETE_CANDIDATE_SCOPE"};
 });

 return {schema:VERSION,projectId:p.id,simulationFlag:p.simulationFlag,scope:coverOnly?"COVER_PAIRS_ONLY":"DIRECT_GRAVITY_SPAN_AND_UNRESOLVED_ALTERNATIVES",
  calculationStatus:ready?"PROVISIONAL_NETWORK_ASSESSMENT":"AWAITING_SURVEY",
  reviewStatus:"UNAUTHENTICATED_DOCUMENTARY_EVIDENCE",frame,
  assets:assets.map(a=>({id:a.id,coverObservationId:a.cover.observationId,metricCompatible:!!a.cover.normalized,inventoryComplete:a.inventoryComplete,
   portIds:portLists.get(a.id).map(port=>port.id)})),
  observations:[...assets.map(a=>a.cover),...p.points].filter(pt=>pt.normalized),
  excludedObservations:[...assets.map(a=>a.cover),...p.points].filter(pt=>!pt.normalized).map(pt=>({id:pt.observationId,reasons:pt.calculationIssues})),
  ports:sorted(ports.values(),port=>port.id).map(port=>({id:port.id,assetId:port.assetId,openingId:port.openingId,attributes:port.opening,
   centerId:port.center?.observationId??null,invertId:port.invert?.observationId??null,axisId:port.axis?.observationId??null})),
  inventoryPairCount,assetPairCount,pairs,
  candidates:sorted(candidates,c=>c.id),physicalEdges:sorted(edges,e=>e.id),unresolvedPorts,
  documentaryConnections:sorted(docs.connectivity,([id])=>id).map(([id,documents])=>({
   edgeId:id,...(edgeIndex.get(id)?.connectivity??connectivityEvidence(documents,
    enumeration.conflicts.some(c=>c.edgeIds?.includes(id)))),
  })),
  knownConnections:edges.filter(e=>e.connectivity.documents.length&&e.connectivity.status!=="DOCUMENTARY_CONFLICT"&&
   !e.constraints.some(c=>c.category==="DOCUMENTED_PHYSICAL_CONFLICT")).flatMap(e=>e.connectivity.documents.map(document=>({
    edgeId:e.id,document,physicalVerification:"UNESTABLISHED"}))),
  unknownIntermediateAssets:{possibility:"UNOBSERVED_JUNCTIONS_OR_ASSETS_POSSIBLE",coordinates:null},
  compatibility:{physicalPortCapacity:1,mutualExclusion:"EDGES_SHARING_ANY_PORT",groups:"unresolvedPorts[].locallyEligibleEdgeIds",
   assetPlaceholders:"OUTSIDE_PHYSICAL_PORT_MATCHING"},
  comparison:{method:"SEPARATE_ENGINEERING_DIMENSIONS",selection:null,assumptions:["Compare recorded features and their provenance individually.",
   "Competing and incomparable hypotheses remain unresolved. No proximity, edge-count or composite optimization is applied."]},
  search:{hypothesisScope:coverOnly?"COMPATIBLE_COVER_PAIRS_ONLY":"ENUMERATED_VISIBLE_PHYSICAL_PORTS",
   limits:search,candidateSearchComplete:generatedAll,candidateTruncationReason:truncationReason,visitedAssetPairs:pairs.length,
   unassessedAssetPairs:assetPairCount-pairs.length,partiallyAssessedAssetPairs:pairs.filter(pair=>!pair.complete).length,
   ...enumeration,truncated:truncationReason!==null||enumeration.reasons.some(reason=>reason.endsWith("_LIMIT"))},
  conflicts:[...enumeration.conflicts,...docs.unscoped]};
}
const signature=c=>({id:c.id,status:c.status,assetPairId:c.assetPairId,fingerprint:I.hash(c),
 features:Object.fromEntries(Object.entries(c.features).map(([name,value])=>[name,I.hash(value)]))});
function lifecycle(previous,result){
 const old=new Map(previous.map(c=>[c.id,c]));
 const current=new Set(result.candidates.map(c=>c.id)),modeledPairs=new Set(result.candidates.filter(c=>c.edgeId).map(c=>c.assetPairId));
 const changes=[];
 for(const c of result.candidates){
  const existing=old.get(c.id),next=signature(c);
  if(!existing||existing.fingerprint!==next.fingerprint){
   const change=!existing?"ADDED":c.status==="DIRECT_MODEL_EXCLUDED"?"EXCLUDED_FROM_DIRECT_MODEL":
    existing.status==="DOCUMENTARILY_SUPPORTED"&&c.status==="UNRESOLVED"?"RETURNED_TO_UNRESOLVED":"CHANGED";
   changes.push({id:c.id,change,reasons:change==="RETURNED_TO_UNRESOLVED"?["DOCUMENTARY_EVIDENCE_NO_LONGER_QUALIFIES",...c.reasons]:c.reasons,
    changedFeatures:existing?Object.keys(next.features).filter(name=>next.features[name]!==existing.features[name]):[],
    previousStatus:existing?.status??null,status:c.status});
  }
 }
 for(const c of previous)if(!current.has(c.id))changes.push({id:c.id,change:"NOT_ENUMERATED",reasons:[
  !result.search.candidateSearchComplete?"CURRENT_SEARCH_SCOPE_INCOMPLETE":modeledPairs.has(c.assetPairId)?"PORT_INVENTORY_NOW_REPRESENTED":"CURRENT_INVENTORY_OR_COORDINATE_SCOPE_CHANGED"],previousStatus:c.status,status:null});
 return sorted(changes,c=>c.id);
}
root.SubterraNetwork=Object.freeze({VERSION,LIMITS,limits,completeCoverScanOptions,FLOW_METHODS,validFlowObservation,assess,generate,signature,lifecycle});
})(window);
