/* SUBTERRA v2 deterministic XYZ survey engine — no AI, no historical seeding. */
(function(root){
"use strict";
const I=root.SubterraIntegrity,S=root.SubterraSurvey,N=root.SubterraNetwork;
const VERSIONS=Object.freeze({schemaVersion:"subterra-snapshot/1",engineVersion:"2.3.0",rubricVersion:"subterra-coverage/3",configurationVersion:"subterra-survey/1"});
const PREVIOUS_VERSIONS={schemaVersion:"subterra-snapshot/1",engineVersion:"2.2.0",rubricVersion:"subterra-coverage/2",configurationVersion:"subterra-evidence-integrity/1"};
const ACCEPTED_00A_VERSIONS={schemaVersion:"subterra-snapshot/1",engineVersion:"2.2.1",rubricVersion:"subterra-coverage/3",configurationVersion:"subterra-evidence-integrity/2"};
const matchesVersion=(round,versions)=>Object.keys(versions).every(key=>round[key]===versions[key]);
const TRACE_METHODS=Object.freeze({SONDE_TRACE:"SONDE",EM_TRACE:"EM",CCTV_TRACE:"CCTV",GPR_TRACE:"GPR"});
const W=Object.freeze([["control","Provisional survey input coverage",8],["centers","Chamber positions",10],["inventory","All openings",10],["ports","Opening XYZ",15],["inverts","Invert XYZ / gravity",12],["attributes","Pipe attributes",6],["channels","Channel XYZ",5],["continuity","Connection evidence",12],["trace","Buried trace evidence",12],["constraints","Spatial constraints",4],["qa","Documented technical QA",6]].map(Object.freeze));
const num=n=>typeof n==="number"&&Number.isFinite(n),round=(n,digits=1)=>Math.abs(n)>Number.MAX_SAFE_INTEGER/10**digits?n:Math.round(n*10**digits)/10**digits,copy=o=>JSON.parse(JSON.stringify(o)),id=()=>Math.random().toString(36).slice(2,12);
const note="Score is a verification-coverage index / 100, NOT the probability that the hidden pipe is in the displayed location.";
const changed=(p,patch)=>S.prepare(I.normalize({...p,...patch,accepted:null}));
const recordClass=raw=>({sourceClass:I.captureSourceClass(raw),verificationStatus:"UNREVIEWED",identityAuthentication:"UNAUTHENTICATED"});
const activeSector=p=>I.sectorId(p.id,p.pair);
const nonempty=I.text;
const majorFieldSource=c=>c==="FIELD_OBSERVED"||c==="SIMULATED";
function project(x){
 const name=nonempty(x.name);
 if(!name)throw Error("Project name is required");
 const survey=S.start(x.frame??{});
 const targetXY=Number(x.targetXY),targetZ=Number(x.targetZ);
 if(!num(targetXY)||!num(targetZ)||targetXY<=0||targetZ<=0||targetXY>3||targetZ>3)
   throw Error("Project-specific horizontal and vertical survey precision targets required");
 return S.prepare(I.normalize({schema:"subterra-v2",provenanceSchemaVersion:I.VERSION,id:id(),name,network:x.network==="storm"?"storm":"sanitary",
 simulationDeclared:x.simulationDeclared===true||survey.frames[0].simulation,survey,
 control:{method:"TOTAL_STATION",instrumentId:x.instrumentId||"",surveyor:x.surveyor||"",targetXY,targetZ},
 manholes:[],points:[],fieldValues:[],evidence:[],evidenceReviews:[],pair:[],rounds:[],accepted:null,surfaceSurveyComplete:false}));
}
function registerFrame(p,raw){
 const survey=p.survey?S.addFrame(p.survey,raw):S.start(raw);
 return changed(p,{survey,simulationDeclared:p.simulationDeclared||survey.frames.find(f=>f.id===survey.primaryFrameId).simulation});
}
function documentBenchmark(p,frameId,ref){
 if(!p.survey)throw Error("Declare a survey frame first");
 return changed(p,{survey:S.documentBenchmark(p.survey,frameId,ref)});
}
function uniqueObservationId(p,candidate){
 const observationId=nonempty(candidate)||id();
 if(!observationId||[...p.manholes.map(m=>m.cover),...p.points,...(p.survey?.controls??[])].some(obs=>obs?.observationId===observationId))
  throw Error("Unique observation ID required");
 return observationId;
}
function capture(p,raw,assetId,pointDefinition,openingId=null){
 const options={id:uniqueObservationId(p,raw.observationId),assetId,componentId:S.component(pointDefinition,openingId),openingId,
  pointDefinition,method:nonempty(raw.method)||null,tag:recordClass(raw)};
 return S.observation(p,raw,options);
}
function addManhole(p,m){
 const name=nonempty(m.id);
 if(!name||p.manholes.some(x=>x.id.toLowerCase()===name.toLowerCase()))throw Error("Unique manhole ID required");
 const cover=capture(p,m,name,"COVER_CENTER");
 return changed(p,{manholes:[...p.manholes,{id:name,cover,sourceClass:cover.sourceClass,openings:[],inventoryComplete:false}],surfaceSurveyComplete:false});
}
function addControl(p,raw){
 if(!p.survey)throw Error("Declare a survey frame first");
 const controlPointId=nonempty(raw.controlPointId),benchmarkId=nonempty(raw.benchmarkId);
 if(!controlPointId||!benchmarkId)throw Error("A control point and benchmark ID are required");
 const record={...capture(p,raw,controlPointId,"CONTROL_POINT"),controlPointId,benchmarkId,
  instrumentRef:nonempty(raw.instrumentRef)||null,observerRef:nonempty(raw.observerRef)||null,
  calibrationRef:nonempty(raw.calibrationRef)||null,sessionRef:nonempty(raw.sessionRef)||null};
 return changed(p,{survey:{...p.survey,controls:[...p.survey.controls,record]}});
}
function reconcileReference(p,observationId,details){
 const ref=nonempty(details.ref);
 if(!ref||!p.survey?.frames.some(f=>f.id===details.sourceFrame?.id&&f.version===details.sourceFrame?.version)||
  details.horizontalUnit!=="m"||details.verticalUnit!=="m")
  throw Error("Provide an identified source frame, metre units and a reconciliation document reference");
 let applied=false;
 const update=obs=>{
  if(obs?.observationId!==observationId)return obs;
  if(obs.sourceFrame||obs.raw.horizontalUnit!=null||obs.raw.verticalUnit!=null)
   throw Error("This form reconciles legacy observations of unknown reference only");
  applied=true;
  return {...obs,referenceReconciliation:{ref,sourceFrame:details.sourceFrame,horizontalUnit:"m",verticalUnit:"m"}};
 };
 const manholes=p.manholes.map(m=>({...m,cover:update(m.cover)})),points=p.points.map(update);
 if(!applied)throw Error("Observation ID not found");
 return changed(p,{manholes,points});
}
function setSurfaceSurveyComplete(p,complete){
 if(complete&&p.manholes.length<2)throw Error("Total Station survey requires at least two manholes");
 return {...p,surfaceSurveyComplete:complete===true,accepted:null};
}
function setPair(p,a,b){
 if(a===b||!p.manholes.some(x=>x.id===a)||!p.manholes.some(x=>x.id===b))throw Error("Choose two distinct surveyed manholes");
 return {...p,pair:[a,b],accepted:null};
}
function addOpening(p,mhId,raw){
 const m=p.manholes.find(x=>x.id===mhId),oid=String(raw.id||"").trim();
 if(!m||!oid||m.openings.some(x=>x.id===oid))throw Error("Select manhole and unique opening ID");
 const role=["INLET","OUTLET","LATERAL","DROP","BRANCH","CAPPED","UNKNOWN"].includes(raw.role)?raw.role:"UNKNOWN";
 const material=String(raw.material||"").trim()||null,dm=Number(raw.diameterMm);
 const o={id:oid,role,...(raw.flowRegime==="NON_GRAVITY"||raw.flowRegime==="GRAVITY"?{flowRegime:raw.flowRegime}:{}),condition:raw.condition||"UNKNOWN",material,diameterMm:dm>0&&Number.isFinite(dm)?dm:null,...recordClass(raw),evidenceRef:nonempty(raw.evidenceRef)||null};
 return changed(p,{manholes:p.manholes.map(x=>x.id===mhId?{...x,openings:[...x.openings,o],inventoryComplete:false}:x)});
}
function inventory(p,mhId,state){
 return {...p,manholes:p.manholes.map(x=>x.id===mhId?{...x,inventoryComplete:state===true&&x.openings.length>0}:x),accepted:null};
}
function openingAttribute(opening,kind){
 return opening.attributeObservations?.findLast(record=>record.kind===kind)??opening;
}
function addOpeningAttribute(p,assetId,openingId,kind,raw){
 const target=p.manholes.find(m=>m.id===assetId)?.openings.find(o=>o.id===openingId);
 const evidenceRef=nonempty(raw.evidenceRef),material=nonempty(raw.material),diameterMm=raw.diameterMm;
 if(!target||!evidenceRef||!["FIELD_OBSERVED","SIMULATED"].includes(raw.sourceClass)||
    !(kind==="MATERIAL"&&material&&!["UNKNOWN","N/A","NA","-","?","UNVERIFIED","UNSPECIFIED","NONE","NULL"].includes(material.toUpperCase())||
      kind==="DIAMETER"&&num(diameterMm)&&diameterMm>0))
  throw Error("Provide a valid scoped opening attribute and attributable source");
 const previous=openingAttribute(target,kind);
 if(kind==="MATERIAL"&&nonempty(previous.material).toUpperCase()===material.toUpperCase()||
    kind==="DIAMETER"&&previous.diameterBasis==="DOCUMENTED_NOMINAL"&&previous.diameterMm===diameterMm)
  throw Error("This opening attribute is already recorded");
 const record={observationId:id(),assetId,openingId,kind,...recordClass(raw),evidenceRef,
  ...(kind==="MATERIAL"?{material}:{diameterMm,diameterBasis:"DOCUMENTED_NOMINAL"}),
  ...(nonempty(raw.correctionReason)?{correctionReason:nonempty(raw.correctionReason)}:{})};
 const opening={...target,attributeObservations:[...(target.attributeObservations??[]),record]};
 return changed(p,{manholes:p.manholes.map(m=>m.id===assetId?{...m,openings:m.openings.map(o=>o.id===openingId?opening:o)}:m)});
}
function addPoint(p,r){
 const m=p.manholes.find(x=>x.id===r.manholeId),k=String(r.kind||""),o=String(r.openingId||"");
 if(!m||!S.POINTS.includes(k)||["COVER_CENTER","CONTROL_POINT"].includes(k))throw Error("Select known manhole and point type");
 if((o||S.OPENING_POINTS.includes(k))&&!m.openings.some(t=>t.id===o))throw Error("Select a registered opening for this point");
 const trace=k==="PIPE_TRACE_POINT";
 const rec={...capture(p,r,m.id,k,o||null),mhId:m.id,kind:k};
 if(!trace){
  const prior=p.points.filter(pt=>pt.mhId===rec.mhId&&pt.kind===rec.kind&&pt.openingId===rec.openingId);
  rec.captureRevision=1+prior.reduce((max,pt)=>Number.isSafeInteger(pt.captureRevision)?Math.max(max,pt.captureRevision):max,0);
  if(r.checklistCorrection){
   const {reason,supersedes}=r.checklistCorrection;
   rec.checklistCorrection={reason:nonempty(reason),supersedes:Array.isArray(supersedes)?[...new Set(supersedes)].sort(I.order):[]};
   if(!S.validCorrection(rec,p.points))throw Error("Correction must cite an attributable prior record for the same physical point");
  }
 }
 if(trace){
  const source=p.evidence.find(e=>e.id===r.evidenceSourceId);
  if(!source||!activeSector(p)||source.sectorId!==activeSector(p)||!p.pair.includes(m.id)||!Object.hasOwn(TRACE_METHODS,source.type)
   ||TRACE_METHODS[source.type]!==rec.method||source.sourceClass!==rec.sourceClass||
   (source.openingIds&&source.openingIds[p.pair.indexOf(m.id)]!==o)||o&&!m.openings.some(opening=>opening.id===o))
   throw Error("Trace requires a matching evidence source, method and active sector");
  const sequence=r.sequence===""||r.sequence==null?null:Number(r.sequence);
  const chainageM=r.chainageM===""||r.chainageM==null?null:Number(r.chainageM);
  if(!(Number.isSafeInteger(sequence)&&sequence>=0)&&!(num(chainageM)&&chainageM>=0))
   throw Error("Trace requires a non-negative sequence or chainage");
  Object.assign(rec,{projectId:p.id,sectorId:activeSector(p),evidenceSourceId:source.id,sequence,chainageM});
  if(nonempty(r.traceReference)){
   if(!root.SubterraGeometry.TRACE_REFERENCES.includes(r.traceReference)||!nonempty(r.traceReferenceRef))
    throw Error("An explicit trace reference requires a supporting record");
   rec.traceReference=r.traceReference;
   rec.traceReferenceRef=nonempty(r.traceReferenceRef);
  }
 }
 return changed(p,{points:[...p.points,rec]});
}
function field(p,scope,fid,value,raw){
 if(!/^([A-Z]{2,4}-\d{3}|SFP-(REVIEW|QA))$/.test(fid))throw Error("Invalid field reference");
 return changed(p,{fieldValues:[...p.fieldValues,{id:id(),scope,fid,value,...recordClass(raw),
  evidenceRef:nonempty(raw.evidenceRef)||null,at:new Date().toISOString()}]});
}
function evidence(p,r){
 const sectorId=activeSector(p),ref=nonempty(r.ref),type=nonempty(r.type);
 if(!sectorId||!type||!ref)throw Error("Select pair and evidence type/reference");
 const source={id:id(),projectId:p.id,sectorId,type,ref,originatorId:nonempty(r.originatorId)||null,...recordClass(r),at:new Date().toISOString()};
 if(Object.hasOwn(TRACE_METHODS,type)){
  if(nonempty(r.fromOpeningId)||nonempty(r.toOpeningId)){
   source.openingIds=[nonempty(r.fromOpeningId),nonempty(r.toOpeningId)];
   if(!p.pair.every((asset,i)=>p.manholes.find(m=>m.id===asset)?.openings.some(o=>o.id===source.openingIds[i])))
    throw Error("Scoped trace requires both exact sector openings");
  }
  if(nonempty(r.sampledPolylineRef))source.sampledPolylineRef=nonempty(r.sampledPolylineRef);
  const width=r.halfWidthM;
  if(width!=null&&width!==""){
   const halfWidthM=Number(width);
   if(!num(halfWidthM)||halfWidthM<=0)throw Error("The predicted chord half-width must be positive");
   source.halfWidthM=halfWidthM;
  }
 }
 if(["CCTV_CONTINUITY","DIRECT_SPAN_CONTRADICTION","DIRECT_SPAN_INCONCLUSIVE","OBSERVED_HYDRAULIC_FLOW"].includes(type)){
  source.openingIds=[nonempty(r.fromOpeningId),nonempty(r.toOpeningId)];
  if(type!=="CCTV_CONTINUITY"||r.directSpan===true){
   if(!p.pair.every((asset,i)=>p.manholes.find(m=>m.id===asset)?.openings.some(o=>o.id===source.openingIds[i])))
    throw Error("This evidence requires both exact sector openings");
   if(type==="CCTV_CONTINUITY")source.directSpan=true;
  }
 }
 const inspectionObservedAt=nonempty(r.inspectionObservedAt);
 if(inspectionObservedAt&&["CCTV_CONTINUITY","DIRECT_SPAN_CONTRADICTION","DIRECT_SPAN_INCONCLUSIVE"].includes(type)){
  if(!S.isUtcTime(inspectionObservedAt))throw Error("Use an ISO UTC inspection observation time");
  source.inspectionObservedAt=inspectionObservedAt;
 }
 if(type==="OBSERVED_HYDRAULIC_FLOW"){
  const fromIndex=r.flowFrom==="FIRST_PORT"?0:r.flowFrom==="SECOND_PORT"?1:null;
  const measured={method:nonempty(r.flowMethod),observedAt:nonempty(r.flowObservedAt)};
  if(fromIndex===null||!N.validFlowObservation(measured))
   throw Error("Observed flow requires an explicit origin port, supported observation method and ISO UTC observation time");
  const endpoint=i=>({assetId:p.pair[i],openingId:source.openingIds[i]});
  source.observedFlow={...measured,from:endpoint(fromIndex),to:endpoint(1-fromIndex)};
 }
 if(type==="PERMANENT_PORT_SEAL"){
  const port=r.port;
  if(!port||!p.pair.includes(port.assetId)||!p.manholes.find(m=>m.id===port.assetId)?.openings.some(o=>o.id===port.openingId))
   throw Error("A permanent seal requires an exact registered sector opening");
  source.port={assetId:port.assetId,openingId:port.openingId};
 }
 if(type==="SPATIAL_CONSTRAINTS"&&r.spatialConflict===true)source.spatialConflict=true;
 return changed(p,{evidence:[...p.evidence,source]});
}
const evidenceHash=record=>I.hash(I.withoutCaptureTimes(record));
function reviewEvidence(p,r){
 const source=p.evidence.find(e=>e.id===r.evidenceSourceId);
 const reviewerId=nonempty(r.reviewerId),reviewRef=nonempty(r.reviewRef);
 if(!source||source.projectId!==p.id||!source.sectorId||!reviewerId||!reviewRef||!["REVIEW","REVOKE"].includes(r.action))
  throw Error("Select a known source and provide a reviewer and supporting record");
 if(r.action==="REVIEW"&&(!nonempty(source.originatorId)||reviewerId.toLowerCase()===source.originatorId.toLowerCase()))
  throw Error("Documented review requires a named source originator and a different reviewer");
 const event={id:id(),projectId:p.id,sectorId:source.sectorId,evidenceSourceId:source.id,action:r.action,
  reviewerId,reviewRef,identityAuthentication:"UNAUTHENTICATED",sourceHash:evidenceHash(source),observationHashes:p.points
   .filter(pt=>pt.evidenceSourceId===source.id).map(evidenceHash),at:new Date().toISOString()};
 return changed(p,{evidenceReviews:[...p.evidenceReviews,event]});
}
function effectiveReviews(p,source){
 const events=p.evidenceReviews.filter(r=>r.projectId===p.id&&r.sectorId===source.sectorId&&r.evidenceSourceId===source.id
  &&nonempty(r.reviewerId)&&nonempty(r.reviewRef));
 if(events.some(r=>r.action==="REVOKE"))return [];
 if(!nonempty(source.originatorId))return [];
 return events.filter(r=>r.action==="REVIEW"&&r.sourceHash===evidenceHash(source)
  &&nonempty(r.reviewerId).toLowerCase()!==source.originatorId.toLowerCase());
}
const acquisition=point=>Number.isSafeInteger(point.sequence)&&point.sequence>=0?["sequence",point.sequence]
 :num(point.chainageM)&&point.chainageM>=0?["chainage",point.chainageM]:null;
function chordPosition(pt,qA,vec,length,halfWidthM){
 if(!num(length)||length<=0)return {station:null,reasons:["PREDICTION_UNAVAILABLE"]};
 const dx=pt.x-qA.x,dy=pt.y-qA.y;
 const station=dx*(vec[0]/length)+dy*(vec[1]/length);
 const offset=Math.abs(dx*(vec[1]/length)-dy*(vec[0]/length));
 if(!num(station)||!num(offset))return {station:null,reasons:["PREDICTION_UNAVAILABLE"]};
 const reasons=[];
 if(station<0||station>length)reasons.push("BEYOND_PREDICTED_ENDPOINTS");
 if(num(halfWidthM)&&halfWidthM>0&&offset>halfWidthM)reasons.push("OUTSIDE_PREDICTED_CORRIDOR");
 return {station,reasons};
}
function traceAssessment(p,sources,qA,vec,length){
 const groups=new Map(),quarantined=[],retainedObservations=[];
 const counts=new Map();
 for(const pt of p.points)counts.set(pt.id,(counts.get(pt.id)||0)+1);
 for(const pt of p.points.filter(pt=>pt.kind==="PIPE_TRACE_POINT")){
  const source=sources.get(pt.evidenceSourceId),position=acquisition(pt);
  const manhole=p.manholes.find(man=>man.id===pt.mhId);
  if(!source||!Object.hasOwn(TRACE_METHODS,source.type)||pt.projectId!==p.id||pt.sectorId!==activeSector(p)||!p.pair.includes(pt.mhId)
   ||!manhole||pt.openingId&&!manhole.openings.some(opening=>opening.id===pt.openingId)
   ||source.openingIds&&source.openingIds[p.pair.indexOf(pt.mhId)]!==pt.openingId
   ||!nonempty(pt.id)||counts.get(pt.id)!==1||!pt.normalized||!position||pt.method!==TRACE_METHODS[source.type]||pt.sourceClass!==source.sourceClass){
   quarantined.push({id:pt.id??null,reason:"INVALID_OR_UNLINKED"});continue;
  }
  if(!groups.has(source))groups.set(source,[]);
  groups.get(source).push({pt,position});
 }
 let reviewedCoverage=false,reconciliationRequired=false;
 for(const [source,points] of groups){
  points.sort((a,b)=>a.position[1]-b.position[1]||I.order(a.pt.id,b.pt.id));
  const coordinateCounts=new Map(),positionCounts=new Map();
  for(const {pt,position} of points){
   const key=I.canonical([pt.normalized.x,pt.normalized.y,pt.normalized.z]);
   coordinateCounts.set(key,(coordinateCounts.get(key)||0)+1);
   positionCounts.set(position[1],(positionCounts.get(position[1])||0)+1);
  }
  const fieldEvidence=source.sourceClass==="FIELD_OBSERVED"&&!p.simulationFlag;
  const reviews=fieldEvidence?effectiveReviews(p,source):[];
  const comparableOrder=points.every(x=>x.position[0]===points[0].position[0]);
  let reviewedCount=0,previousStation=null;
  for(const {pt,position} of points){
   const key=I.canonical([pt.normalized.x,pt.normalized.y,pt.normalized.z]);
   if(coordinateCounts.get(key)!==1||comparableOrder&&positionCounts.get(position[1])!==1){
    quarantined.push({id:pt.id,reason:"DUPLICATE_TRACE_OBSERVATION"});continue;
   }
   const {station,reasons}=chordPosition(pt.normalized,qA,vec,length,source.halfWidthM);
   if(!comparableOrder)reasons.push("ACQUISITION_ORDER_UNRESOLVED");
   if(comparableOrder&&previousStation!==null&&station!==null&&station<previousStation)
    reasons.push("ACQUISITION_ORDER_DISAGREES_WITH_PREDICTION");
   previousStation=station;
   const reviewed=reviews.some(r=>Array.isArray(r.observationHashes)&&r.observationHashes.includes(evidenceHash(pt)));
   if(reasons.length&&fieldEvidence)reconciliationRequired=true;
   if(reviewed&&!reasons.length)reviewedCount++;
   retainedObservations.push({
    observationId:pt.id,evidenceSourceId:source.id,x:pt.normalized.x,y:pt.normalized.y,z:pt.normalized.z,sourceClass:pt.sourceClass,
    verificationStatus:reviewed?"DOCUMENTED_TECHNICAL_REVIEW":"UNREVIEWED",identityAuthentication:"UNAUTHENTICATED",
    predictionStatus:reasons.length?"RECONCILIATION_REQUIRED":"CONSISTENT_WITH_PREDICTION",reasons
   });
  }
  if(reviewedCount>=2)reviewedCoverage=true;
 }
 quarantined.sort((a,b)=>I.order(I.canonical(a),I.canonical(b)));
 const supportedPoints=retainedObservations.filter(pt=>pt.verificationStatus==="DOCUMENTED_TECHNICAL_REVIEW"&&!pt.reasons.length);
 return {coverage:reviewedCoverage&&!reconciliationRequired,supportedPoints,retainedObservations,quarantined,reconciliationRequired};
}
const revision=point=>Number.isSafeInteger(point.captureRevision)&&point.captureRevision>0?point.captureRevision:0;
function getPoint(p,m,k,o){
 const matches=S.activePoints(p.points.filter(pt=>pt.normalized&&pt.mhId===m.id&&pt.kind===k&&(!o||pt.openingId===o)),p.points);
 if(matches.length<=1)return matches[0]??null;
 const latestRevision=Math.max(...matches.map(revision));
 const latest=latestRevision?matches.filter(pt=>revision(pt)===latestRevision):matches;
 if(latest.length===1)return latest[0];
 if(latestRevision||latest.some(pt=>!num(pt.captureTime)))return null;
 const captureTime=Math.max(...latest.map(pt=>pt.captureTime));
 const atTime=latest.filter(pt=>pt.captureTime===captureTime);
 return atTime.length===1?atTime[0]:null;
}
function assessNormalized(p){
 const survey=S.summary(p);
 const coordinateWarnings=[];
 if(!survey.frame)coordinateWarnings.push("Survey frame declaration and source reconciliation are required for metric geometry.");
 if(survey.quarantined.length)coordinateWarnings.push("Observations quarantined for coordinate, reference or uncertainty integrity: "+survey.quarantined.length+".");
 const pair=p.pair||[],a=p.manholes.find(m=>m.id===pair[0]),b=p.manholes.find(m=>m.id===pair[1]);
 if(!a||!b||!a.cover.normalized||!b.cover.normalized||a.id===b.id||!p.surfaceSurveyComplete)return {schema:"subterra-assessment/v4",survey,calculationStatus:"AWAITING_INPUT",verificationStatus:"UNVERIFIED",simulationFlag:p.simulationFlag,status:"AWAITING_SURVEY",score:null,route:null,completeness:null,factors:[],warnings:coordinateWarnings,
  tasks:[{key:"survey",label:"Total Station XYZ for at least two visible manholes",priority:100,method:"TOTAL_STATION"}],meaning:note};
 const outlets=a.openings.filter(x=>x.role==="OUTLET"),inlets=b.openings.filter(x=>x.role==="INLET");
 const opA=outlets.length===1?outlets[0]:null,opB=inlets.length===1?inlets[0]:null;
 const centerA=getPoint(p,a,"CHAMBER_CENTER"),centerB=getPoint(p,b,"CHAMBER_CENTER");
 const pA=opA?getPoint(p,a,"OPENING_CENTER",opA.id):null,pB=opB?getPoint(p,b,"OPENING_CENTER",opB.id):null;
 const invA=opA?getPoint(p,a,"PIPE_INVERT",opA.id):null,invB=opB?getPoint(p,b,"PIPE_INVERT",opB.id):null;
 const anchorA=invA||pA||a.cover,anchorB=invB||pB||b.cover;
 const qA=anchorA.normalized,qB=anchorB.normalized;
 const sectorId=activeSector(p);
 const scopedSources=p.evidence.filter(x=>x.projectId===p.id&&x.sectorId===sectorId&&nonempty(x.id)&&nonempty(x.ref)
  &&p.evidence.filter(y=>y.id===x.id).length===1);
 const sources=new Map(scopedSources.map(x=>[x.id,x]));
 const qualifyingSources=scopedSources.filter(x=>x.sourceClass==="FIELD_OBSERVED"&&!p.simulationFlag);
 const reviewed=type=>qualifyingSources.some(x=>x.type===type&&effectiveReviews(p,x).length);
 const continuity=!!opA&&!!opB&&qualifyingSources.some(x=>x.type==="CCTV_CONTINUITY"
  &&x.openingIds?.length===2&&x.openingIds[0]===opA.id&&x.openingIds[1]===opB.id&&effectiveReviews(p,x).length);
 const vec=[qB.x-qA.x,qB.y-qA.y],rawLength=Math.hypot(...vec);
 const length=num(rawLength)?rawLength:null;
 const trace=traceAssessment(p,sources,qA,vec,length);
 // Reviewed trace points are separate evidence, with no interpolation of unobserved buried geometry.
 const vertex=(anchor,invert)=>({
  x:anchor.normalized.x,y:anchor.normalized.y,z:invert?anchor.normalized.z:null,
  definition:anchor.pointDefinition,formula:invert?"IDENTITY_INVERT_XYZ":"PLAN_XY_WITH_UNKNOWN_BURIED_Z",
  observationIds:[anchor.observationId],frame:anchor.normalized.frame,observationUncertainty:anchor.uncertainty,geometryStatus:"CONNECTOR_ENDPOINT"
 });
 const routeGeom=[vertex(anchorA,invA),vertex(anchorB,invB)];
 const dz=invA&&invB?invA.normalized.z-invB.normalized.z:null,conflict=num(dz)&&dz<=0;
 const grade=dz>0&&length>0?100*(dz/length):null;
 const knownMaterial=m=>nonempty(m).toUpperCase();
 const material=knownMaterial(opA?.material);
 const match=majorFieldSource(opA?.sourceClass)&&majorFieldSource(opB?.sourceClass)
  &&material&&!["UNKNOWN","UNVERIFIED","UNSPECIFIED","N/A","NA","NONE","NULL","-","?"].includes(material)
  &&num(opA.diameterMm)&&opA.diameterMm>0&&opA.diameterMm===opB.diameterMm&&material===knownMaterial(opB.material);
 const hasChan=[a,b].every(m=>p.points.some(pt=>pt.normalized&&pt.mhId===m.id&&pt.kind==="CHANNEL_POINT"));
 const quality=(sigma,target)=>num(sigma)&&sigma>0&&num(target)&&target>0?Math.min(1,target/sigma):0;
 const coverQuality=(key,target)=>Math.min(...[a,b].map(m=>quality(m.cover.uncertainty[key]?.value,target)));
 const qxy=coverQuality("horizontal",p.control.targetXY),qz=coverQuality("vertical",p.control.targetZ);
 const scores={control:p.control.method==="TOTAL_STATION"&&[a,b].every(m=>m.cover.method==="TOTAL_STATION"&&majorFieldSource(m.cover.sourceClass))?4+2*qxy+2*qz:0,
   centers:6+(centerA?2:0)+(centerB?2:0),
   inventory:(a.inventoryComplete?5:0)+(b.inventoryComplete?5:0),
   ports:(pA?7.5*quality(pA.uncertainty.horizontal?.value,p.control.targetXY):0)+(pB?7.5*quality(pB.uncertainty.horizontal?.value,p.control.targetXY):0),
   inverts:invA&&invB&&!conflict?6*quality(invA.uncertainty.vertical?.value,p.control.targetZ)+6*quality(invB.uncertainty.vertical?.value,p.control.targetZ):invA||invB?2:0,
   attributes:match?6:0,channels:hasChan?5:0,continuity:continuity?12:0,
   trace:trace.coverage?12:0,constraints:reviewed("SPATIAL_CONSTRAINTS")?4:0,qa:reviewed("TECHNICAL_QA")?6:0};
 const factors=W.map(([k,label,max])=>({key:k,label,max,score:scores[k]}));
 let score=round(factors.reduce((acc,z)=>acc+z.score,0));if(conflict)score=Math.min(35,score);
 const tasks=[
  ["centers","Survey chamber centers separately from cover centers","TOTAL_STATION",4,3],
  ["inventory","Record every visible opening and confirm inventories","FIELD_VISUAL",10,1],
  ["ports","Measure opening-center XYZ at outlet and inlet","CALIBRATED_SURVEY_PEN",15,2],
  ["inverts","Measure both true PIPE INVERT XYZ, with shared benchmark","TOTAL_STATION / CALIBRATED_PEN",12,2],
  ["attributes","Confirm portal sizes and materials","MANHOLE_INSPECTION",6,2],
  ["channels","Survey channel XYZ in both manholes","CALIBRATED_PEN",5,3],
  ["continuity","Document technical review of endpoint-to-endpoint continuity evidence","CCTV",12,5],
  ["trace","Survey intermediate underground trace positions","SONDE / EM / CCTV",12,5],
  ["constraints","Review and locate external route constraints","SURFACE_SURVEY",4,3],
  ["qa","Document technical QA review","QA",6,3]
 ].filter(x=>scores[x[0]]<W.find(t=>t[0]===x[0])[2])
 .map(x=>({key:x[0],label:x[1],method:x[2],maxMissing:round(W.find(y=>y[0]===x[0])[2]-scores[x[0]]),priority:round(x[3]/x[4])}))
 .sort((a,b)=>b.priority-a.priority||I.order(a.key,b.key));
 const warnings=[...coordinateWarnings];
 if(outlets.length>1||inlets.length>1)warnings.push("Multiple candidate openings require engineering selection.");
 if([anchorA,anchorB].some(anchor=>anchor.pointDefinition==="COVER_CENTER"))warnings.push("The nominal connector uses cover XY where compatible opening or invert observations are unavailable.");
 if(!invA||!invB)warnings.push("Pipe invert Z UNKNOWN; surveyed cover Z is NOT invert Z");
 if(length===0)warnings.push("Coincident XY endpoints have no directional bearing.");
 if(length===null)warnings.push("The endpoint differences exceed the supported numeric range.");
 if(conflict)warnings.push("Non-positive gravity fall — check assumed flow direction / vertical datum");
 warnings.push(continuity?"Continuity has documented technical review. Independent verification is unestablished."
  :"Physical continuity of the selected openings is unverified.");
 warnings.push("Hidden alignment remains unknown between observations; the endpoint connector is a hypothesis.");
 if(trace.reconciliationRequired)warnings.push("Trace observations require reconciliation with the predicted chord. Trace coverage is withheld.");
 if(trace.quarantined.length)warnings.push("Trace observations quarantined: "+trace.quarantined.length);
 if(p.simulationFlag)warnings.push("Project contains simulated evidence.");
 if([a.cover,b.cover,pA,pB,invA,invB].some(rec=>rec?.sourceClass==="UNKNOWN_SOURCE"||rec?.sourceClass==="HISTORICAL_RECORD"))
  warnings.push("Historical or unknown-source coordinates are provisional inputs.");
 const status=conflict?"CONFLICT":"PROVISIONAL_ENDPOINT_CONNECTOR";
 const completeCount=[a.inventoryComplete,b.inventoryComplete,!!centerA,!!centerB,!!pA,!!pB,!!invA,!!invB,!!opA,!!opB].filter(Boolean).length;
 return {schema:"subterra-assessment/v4",survey,calculationStatus:"CALCULATED_HYPOTHESIS",verificationStatus:"UNVERIFIED_ALIGNMENT",identityAuthentication:"UNAUTHENTICATED",sectorId,status,score,completeness:round(completeCount*10),factors,tasks,warnings,meaning:note,
  route:{geometry:routeGeom,geometryStatus:"NOMINAL_ENDPOINT_CONNECTOR",lengthM:num(length)?round(length,3):null,
   bearingDeg:length>0?round((Math.atan2(vec[0],vec[1])*180/Math.PI+360)%360)%360:null,northReference:survey.frame.northReference,
   gradePercent:num(grade)?round(grade,2):null,
   invertFromZ:invA?.normalized.z??null,invertToZ:invB?.normalized.z??null,xyInputSigmaM:null,
   hiddenAlignmentUnquantified:true,sourceId:a.id,targetId:b.id,endpointDefinitions:routeGeom.map(v=>v.definition)},
  continuityStatus:continuity?"DOCUMENTED_TECHNICAL_REVIEW":"UNREVIEWED",traceEvidence:trace,
  fullRubricSatisfied:!conflict&&factors.every(f=>f.score===f.max),simulationFlag:p.simulationFlag};
}
function assess(p){return assessNormalized(I.calculationInputs(S.prepare(I.normalize(p))));}
function inputs(p){
 const {schema,provenanceSchemaVersion,id,network,simulationDeclared,simulationFlag,control,survey,manholes,points,fieldValues,evidence,evidenceReviews,pair,surfaceSurveyComplete}=S.prepare(I.normalize(p));
 return copy({schema,provenanceSchemaVersion,id,network,simulationDeclared,simulationFlag,control,survey,manholes,points,fieldValues,
  evidence,evidenceReviews,pair,surfaceSurveyComplete});
}
const inputHash=p=>I.hash(I.calculationInputs(inputs(p)));
function conflicts(result){
 const list=[];
 if(result.status==="CONFLICT")list.push("NON_POSITIVE_GRAVITY_FALL");
 if(result.traceEvidence?.reconciliationRequired)list.push("TRACE_PREDICTION_DISAGREEMENT");
 return list;
}
function makeSnapshot(p){
 const data=inputs(p),canonicalInput=I.calculationInputs(data),result=assessNormalized(canonicalInput);
 if(result.score===null)throw Error("Select at least two surveyed manholes");
 return {...VERSIONS,data,result,inputHash:I.hash(canonicalInput),outputHash:I.hash(result),
  warnings:[...result.warnings],conflicts:conflicts(result)};
}
function replaySnapshot(round){
 if(!matchesVersion(round,VERSIONS))throw Error("Unsupported assessment version");
 const canonicalInput=I.calculationInputs(round.data);
 const actualInputHash=I.hash(canonicalInput);
 const result=assessNormalized(I.calculationInputs(S.prepare(round.data)));
 if(actualInputHash!==round.inputHash||I.hash(result)!==round.outputHash||I.hash(round.result)!==round.outputHash||
  I.hash(round.warnings)!==I.hash(result.warnings)||
  I.hash(round.conflicts)!==I.hash(conflicts(result)))
  throw Error("Snapshot integrity or reproducibility check failed");
 return result;
}
const assessmentId=assessment=>I.hash({...VERSIONS,inputHash:assessment.inputHash,outputHash:assessment.outputHash});
const snapshotStatus=round=>matchesVersion(round,VERSIONS)?"VERSIONED":"LEGACY_NON_REPRODUCIBLE";
function checkArchivedSnapshot(round){
 const inputs=matchesVersion(round,ACCEPTED_00A_VERSIONS)?I.calculationInputs(round.data):I.orderedCalculationInputs(round.data);
 if(I.hash(inputs)!==round.inputHash||I.hash(round.result)!==round.outputHash)
  throw Error("Archived snapshot integrity check failed");
}
const archival=round=>matchesVersion(round,PREVIOUS_VERSIONS)||matchesVersion(round,ACCEPTED_00A_VERSIONS);
function importProject(raw){
 const p=S.prepare(I.normalize(raw));
 if(new Set(p.manholes.map(m=>m.id.toLowerCase())).size!==p.manholes.length)throw Error("Duplicate manhole identity");
 if(p.manholes.some(m=>new Set(m.openings.map(o=>o.id)).size!==m.openings.length))throw Error("Duplicate opening identity");
 if(p.checklist!==undefined)root.SubterraChecklist.validate(p);
 for(const manhole of p.manholes)for(const opening of manhole.openings){
  const attributes=opening.attributeObservations;
  if(attributes===undefined)continue;
  if(!Array.isArray(attributes)||new Set(attributes.map(r=>r.observationId)).size!==attributes.length||attributes.some(r=>
    !nonempty(r.observationId)||r.assetId!==manhole.id||r.openingId!==opening.id||!nonempty(r.evidenceRef)||
    !["FIELD_OBSERVED","SIMULATED"].includes(r.sourceClass)||
    !(r.kind==="MATERIAL"&&nonempty(r.material)||r.kind==="DIAMETER"&&num(r.diameterMm)&&r.diameterMm>0&&r.diameterBasis==="DOCUMENTED_NOMINAL")))
   throw Error("Invalid scoped opening attribute history");
 }
 if(p.points.some(pt=>pt.checklistCorrection&&!S.validCorrection(pt,p.points)))throw Error("Invalid checklist point correction");
 const ids=new Set();
 const legacyRoundStatuses=[];
 for(const round of p.rounds){
  if(!round?.id||typeof round.result?.status!=="string"||ids.has(round.id))throw Error("Invalid or duplicate assessment round");
  ids.add(round.id);
  if(archival(round))checkArchivedSnapshot(round);
  else if(round.schemaVersion)replaySnapshot(round);
  if(snapshotStatus(round)!=="VERSIONED")legacyRoundStatuses.push({roundId:round.id,status:snapshotStatus(round)});
 }
 if(legacyRoundStatuses.length)p.legacyRoundStatuses=legacyRoundStatuses;
 if(p.accepted?.assessment&&archival(p.accepted.assessment)){
  checkArchivedSnapshot(p.accepted.assessment);
  p.archivedAcceptance=p.accepted;
  p.accepted=null;
 }
 if(p.accepted?.assessment){
  replaySnapshot(p.accepted.assessment);
  if(p.accepted.assessmentId!==assessmentId(p.accepted.assessment)||p.accepted.assessment.inputHash!==inputHash(p)||
   I.hash(p.accepted.warnings)!==I.hash(p.accepted.assessment.warnings)||
   I.hash(p.accepted.conflicts)!==I.hash(p.accepted.assessment.conflicts)||
   I.hash(p.accepted.remaining)!==I.hash(p.accepted.assessment.result.tasks.map(task=>task.key))||
   p.accepted.score!==p.accepted.assessment.result.score||
   p.accepted.status!=="USER_ACCEPTED_WITH_UNRESOLVED_RISK"||!nonempty(p.accepted.reason))
   throw Error("Acceptance does not reference the exact assessment");
 }
 assessNormalized(I.calculationInputs(p));
 let previous=null,networkIndex=0;
 if(p.networkAssessments!==undefined&&!Array.isArray(p.networkAssessments))throw Error("Invalid network assessment history");
 for(const snapshot of p.networkAssessments??[]){
  if(snapshot?.id!=="NETWORK-"+(++networkIndex)||snapshot.data?.id!==p.id||snapshot.previousOutputHash!==(previous?.outputHash??null)||
   I.hash(snapshot.previous)!==I.hash(previousCandidates(previous)))
   throw Error("Network assessment history link failed");
  replayNetworkAssessment(snapshot);
  previous=snapshot;
 }
 if(p.geometrySections!==undefined||p.geometryAssessments!==undefined)root.SubterraGeometry.validateProject(p);
 if(p.uncertaintyAssessments!==undefined)root.SubterraUncertainty.validateProject(p);
 if(p.measurementPlanning!==undefined||p.measurementAssessments!==undefined)root.SubterraMeasurements.validateProject(p);
 return p;
}
function nextRound(p){
 const snapshot=makeSnapshot(p),roundId="ROUND-"+String(p.rounds.length).padStart(2,"0");
 return changed(p,{rounds:[...p.rounds,{id:roundId,at:new Date().toISOString(),pair:[...p.pair],...snapshot}]});
}
function accept(p,reason){
 const r=nonempty(reason);
 if(!r)throw Error("Record a reason for user acceptance");
 const assessment=makeSnapshot(p);
 return {...S.prepare(I.normalize(p)),accepted:{at:new Date().toISOString(),assessmentId:assessmentId(assessment),assessment,
  score:assessment.result.score,reason:r,remaining:assessment.result.tasks.map(x=>x.key),warnings:[...assessment.warnings],
  conflicts:[...assessment.conflicts],status:"USER_ACCEPTED_WITH_UNRESOLVED_RISK"}};
}
const NETWORK_SNAPSHOT="subterra-network-snapshot/2";
const archivedNetwork=snapshot=>snapshot?.schema==="subterra-network-snapshot/1"&&snapshot.engineVersion==="subterra-network/1";
const networkSnapshotStatus=snapshot=>archivedNetwork(snapshot)?"ARCHIVED_VERSION":"CURRENT_VERSION";
const networkAdapters={point:getPoint,review:effectiveReviews,trace:traceAssessment};
function networkInputs(p){
 const data=inputs(p);
 delete data.pair; // Sector selection is an inspection preference.
 return data;
}
function canonicalNetworkInputs(data){
 const evidenceChronology=data.evidence.map(source=>({id:source.id,recordedAt:source.at??null,observedAt:source.observedAt??null}))
  .sort((a,b)=>I.order(I.canonical(a),I.canonical(b)));
 return {...I.calculationInputs(data),evidenceChronology};
}
function assessNetwork(p,options={}){
 return N.assess(canonicalNetworkInputs(networkInputs(p)),options,networkAdapters);
}
function generateNetwork(p,options={}){
 return N.generate(canonicalNetworkInputs(networkInputs(p)),options,networkAdapters);
}
const previousCandidates=snapshot=>snapshot?snapshot.result.candidates.map(N.signature):[];
function networkResult(canonical,options,previous){
 const result=N.assess(canonical,options,networkAdapters);
 return {...result,changes:N.lifecycle(previous,result)};
}
function saveNetworkAssessment(p,options={}){
 const data=networkInputs(p),canonical=canonicalNetworkInputs(data),search=N.limits(options);
 const history=p.networkAssessments??[],last=history.at(-1),previous=previousCandidates(last);
 const snapshot={schema:NETWORK_SNAPSHOT,engineVersion:N.VERSION,id:"NETWORK-"+(history.length+1),
  at:new Date().toISOString(),data,search,previous,previousOutputHash:last?.outputHash??null};
 const result=networkResult(canonical,search,previous);
 if(result.calculationStatus==="AWAITING_SURVEY")throw Error("Confirm the visible inventory and record at least two compatible covers before freezing a network assessment");
 return {...p,networkAssessments:[...history,{...snapshot,result,
  inputHash:I.hash([canonical,search,previous,snapshot.previousOutputHash]),outputHash:I.hash(result)}]};
}
function replayNetworkAssessment(snapshot){
 const archived=archivedNetwork(snapshot);
 if(!archived&&(snapshot?.schema!==NETWORK_SNAPSHOT||snapshot.engineVersion!==N.VERSION))throw Error("Unsupported network assessment version");
 const canonical=archived?I.calculationInputs(snapshot.data):canonicalNetworkInputs(snapshot.data);
 const hash=I.hash([canonical,snapshot.search,snapshot.previous,snapshot.previousOutputHash]);
 if(hash!==snapshot.inputHash||I.hash(snapshot.result)!==snapshot.outputHash)throw Error("Network assessment integrity check failed");
 if(archived)return snapshot.result; // Verify archived digests without reclassifying v1 results.
 const prepared=canonicalNetworkInputs(S.prepare(snapshot.data));
 if(I.hash(canonical)!==I.hash(prepared))throw Error("Network assessment integrity check failed");
 const result=networkResult(prepared,snapshot.search,snapshot.previous);
 if(I.hash(result)!==snapshot.outputHash)throw Error("Network assessment replay differs from the frozen result");
 return result;
}
function geometryData(p){
 const data=networkInputs(p);
 return {...data,geometrySections:root.SubterraGeometry.sections(p.geometrySections)};
}
function geometryResult(data,config,inspect=null){
 const p=S.prepare(data),canonical=canonicalNetworkInputs(p);
 const network=N.assess(canonical,config.search,networkAdapters);
 const candidate=network.candidates.find(c=>c.id===config.candidateId);
 if(!candidate)throw Error("Choose an enumerated network candidate for geometry");
 const geometry=candidateGeometry(p,canonical,candidate,config);
 return inspect?inspect({project:p,network,candidate,geometry}):geometry;
}
function candidateGeometry(p,canonical,candidate,config){
 const point=(_project,asset,kind,openingId)=>{
  const selected=getPoint(canonical,asset,kind,openingId);
  return selected?p.points.find(pt=>pt.observationId===selected.observationId):null;
 };
 return root.SubterraGeometry.assess(p,candidate,config,{point,trace:traceAssessment,traceMethods:TRACE_METHODS});
}
function geometryForCandidate(project,candidate,options){
 const G=root.SubterraGeometry;
 const p=S.prepare(G.canonicalData(geometryData(project)));
 return candidateGeometry(p,canonicalNetworkInputs(p),candidate,G.options({...options,candidateId:candidate.id}));
}
function assessGeometry(p,options){
 const G=root.SubterraGeometry;
 return geometryResult(G.canonicalData(geometryData(p)),G.options(options));
}
function saveGeometryAssessment(p,options){
 return root.SubterraGeometry.freeze(p,geometryData(p),options);
}
function assessUncertainty(p,options,inspect=null){
 const U=root.SubterraUncertainty;
 return U.calculate(root.SubterraGeometry.canonicalData(geometryData(p)),U.options(options),inspect);
}
function saveUncertaintyAssessment(p,options){
 return root.SubterraUncertainty.freeze(p,geometryData(p),options);
}
function measurementInputs(p){
 const data=root.SubterraGeometry.canonicalData(geometryData(p));
 const checklist=p.checklist?{...copy(p.checklist),methods:[...p.checklist.methods].sort(I.order),
  decisions:[...p.checklist.decisions].map(copy).sort((a,b)=>I.order(a.id,b.id))}:null;
 return {...data,name:p.name,pair:[],rounds:[],...(checklist?{checklist}:{}),
  measurementPlanning:root.SubterraMeasurements.settings(p)};
}
const NCSF_DIGEST="eb5dbdccd7f5ed6947c8b38f9ed8832e6d3df8b21622ad9b817b78e4596470fc";
function importSimulationStage(bundleText,stage){
 if(I.hashText(bundleText)!==NCSF_DIGEST)throw Error("NCSF simulation bundle does not match the pinned original");
 const raw=JSON.parse(bundleText).stages[stage]?.project;
 if(!raw)throw Error("Unknown NCSF simulation stage");
 const p=I.normalize(raw);
 const survey=S.start({id:"NCSF-SYNTHETIC-UTM17",version:"1",horizontalCrs:"EPSG:32617",horizontalDatum:"EPSG:6326",
  horizontalUnit:"m",verticalKind:"SIMULATION_REFERENCE",verticalReference:"NCSF-SIMULATED-ELEVATION-REFERENCE",verticalUnit:"m",
  axes:S.AXES,northReference:"GRID_NORTH",surveyControlId:"NCSF-SIMULATION-ONLY",simulation:true},
  {status:"UNCONFIRMED",source:"NCSF historical GIS"});
 const primary=survey.frames[0];
 return importProject({...p,survey,manholes:p.manholes.map(m=>({...m,cover:S.legacy(p,m,m.id,"COVER_CENTER",primary)})),
  points:p.points.map(pt=>S.legacy(p,pt,pt.mhId,pt.kind,primary))});
}
function selfTest(){
 const frame={id:"SELF-TEST-FRAME",version:"1",horizontalCrs:"LOCAL_METRIC",horizontalDatum:"SELF-TEST-ORIGIN",
  horizontalUnit:"m",verticalKind:"SIMULATION_REFERENCE",verticalReference:"SELF-TEST-Z",verticalUnit:"m",
  axes:S.AXES,northReference:"LOCAL_NORTH",surveyControlId:"SELF-TEST",simulation:true};
 let p=project({name:"Synthetic self-test",frame,targetXY:.03,targetZ:.025});
 for(const [id,x,z] of [["A",0,104],["B",60,102]])
  p=addManhole(p,{id,x,y:0,z,sigmaXY:.01,sigmaZ:.01,method:"TOTAL_STATION",sourceClass:"SIMULATED",
   horizontalUnit:"m",verticalUnit:"m",sourceFrame:{id:frame.id,version:frame.version},uncertaintyUnit:"m",
   horizontalUncertaintyDefinition:S.HORIZONTAL,verticalUncertaintyDefinition:S.VERTICAL});
 p=setSurfaceSurveyComplete(setPair(p,"A","B"),true);
 const initial=assess(p);
 if(initial.score!==14||initial.route.gradePercent!==null||!initial.simulationFlag)throw Error("Initial assessment failed");
 const frozen=nextRound(p).rounds[0];
 if(I.hash(replaySnapshot(frozen))!==frozen.outputHash)throw Error("Snapshot replay failed");
 return {initial:initial.score,simulationFlag:initial.simulationFlag,immutable:true};
}
root.SubterraV2={W,VERSIONS,TRACE_METHODS,project,addManhole,setSurfaceSurveyComplete,setPair,addOpening,openingAttribute,addOpeningAttribute,inventory,addPoint,
 field,evidence,reviewEvidence,assess,nextRound,accept,selfTest,importProject,importSimulationStage,replaySnapshot,snapshotStatus,inputHash,
 activeSector,registerFrame,documentBenchmark,addControl,reconcileReference,assessNetwork,generateNetwork,saveNetworkAssessment,replayNetworkAssessment,networkSnapshotStatus,effectiveReviews};
root.SubterraV2.assessGeometry=assessGeometry;
root.SubterraV2.geometryForCandidate=geometryForCandidate;
root.SubterraV2.saveGeometryAssessment=saveGeometryAssessment;
root.SubterraV2.geometryResult=geometryResult;
root.SubterraV2.assessUncertainty=assessUncertainty;
root.SubterraV2.saveUncertaintyAssessment=saveUncertaintyAssessment;
root.SubterraV2.measurementInputs=measurementInputs;
})(window);
