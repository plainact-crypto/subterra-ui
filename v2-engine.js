/* SUBTERRA v2 deterministic XYZ survey engine — no AI, no historical seeding. */
(function(root){
"use strict";
const I=root.SubterraIntegrity;
const VERSIONS=Object.freeze({schemaVersion:"subterra-snapshot/1",engineVersion:"2.2.1",rubricVersion:"subterra-coverage/3",configurationVersion:"subterra-evidence-integrity/2"});
const PREVIOUS_VERSIONS={schemaVersion:"subterra-snapshot/1",engineVersion:"2.2.0",rubricVersion:"subterra-coverage/2",configurationVersion:"subterra-evidence-integrity/1"};
const matchesVersion=(round,versions)=>Object.keys(versions).every(key=>round[key]===versions[key]);
const TRACE_METHODS=Object.freeze({SONDE_TRACE:"SONDE",EM_TRACE:"EM",CCTV_TRACE:"CCTV",GPR_TRACE:"GPR"});
const W=Object.freeze([["control","Survey control",8],["centers","Chamber positions",10],["inventory","All openings",10],["ports","Opening XYZ",15],["inverts","Invert XYZ / gravity",12],["attributes","Pipe attributes",6],["channels","Channel XYZ",5],["continuity","Connection evidence",12],["trace","Buried trace evidence",12],["constraints","Spatial constraints",4],["qa","Documented technical QA",6]].map(Object.freeze));
const num=n=>typeof n==="number"&&Number.isFinite(n),round=n=>Math.round(n*10)/10,copy=o=>JSON.parse(JSON.stringify(o)),id=()=>Math.random().toString(36).slice(2,12);
const note="Score is a verification-coverage index / 100, NOT the probability that the hidden pipe is in the displayed location.";
const validPt=p=>p&&num(p.x)&&num(p.y)&&num(p.z);
const validSigma=n=>num(n)&&n>0&&n<=5;
const changed=(p,patch)=>I.normalize({...p,...patch,accepted:null});
const recordClass=raw=>({sourceClass:I.captureSourceClass(raw),verificationStatus:"UNREVIEWED",identityAuthentication:"UNAUTHENTICATED"});
const activeSector=p=>I.sectorId(p.id,p.pair);
const nonempty=I.text;
const majorFieldSource=c=>c==="FIELD_OBSERVED"||c==="SIMULATED";
function project(x){
 const name=(x.name||"").trim(),crs=(x.crs||"").trim(),datum=(x.verticalDatum||"").trim();
 if(!name||!crs||!datum)throw Error("Name, projected CRS and vertical datum required");
 const targetXY=Number(x.targetXY),targetZ=Number(x.targetZ);
 if(!num(targetXY)||!num(targetZ)||targetXY<=0||targetZ<=0||targetXY>3||targetZ>3)
   throw Error("Project-specific horizontal and vertical survey precision targets required");
 return I.normalize({schema:"subterra-v2",provenanceSchemaVersion:I.VERSION,id:id(),name,network:x.network==="storm"?"storm":"sanitary",simulationDeclared:x.simulationDeclared===true,
 control:{method:"TOTAL_STATION",crs,verticalDatum:datum,instrumentId:x.instrumentId||"",surveyor:x.surveyor||"",targetXY,targetZ},
 manholes:[],points:[],fieldValues:[],evidence:[],evidenceReviews:[],pair:[],rounds:[],accepted:null,surfaceSurveyComplete:false});
}
function addManhole(p,m){
 const name=String(m.id||"").trim(),sxy=Number(m.sigmaXY),sz=Number(m.sigmaZ);
 if(!name||p.manholes.some(x=>x.id.toLowerCase()===name.toLowerCase()))throw Error("Unique manhole ID required");
 if(!validPt(m)||!num(sxy)||!num(sz)||sxy<=0||sz<=0||sxy>5||sz>5)throw Error("Total Station X,Y,Z and positive precision values required");
 return changed(p,{manholes:[...p.manholes,{id:name,x:m.x,y:m.y,z:m.z,sigmaXY:sxy,sigmaZ:sz,method:nonempty(m.method)||null,
  ...recordClass(m),evidenceRef:nonempty(m.evidenceRef)||null,pointDefinition:"COVER_CENTER",openings:[],inventoryComplete:false}],surfaceSurveyComplete:false});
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
 const o={id:oid,role,condition:raw.condition||"UNKNOWN",material,diameterMm:dm>0&&Number.isFinite(dm)?dm:null,...recordClass(raw),evidenceRef:nonempty(raw.evidenceRef)||null};
 return changed(p,{manholes:p.manholes.map(x=>x.id===mhId?{...x,openings:[...x.openings,o],inventoryComplete:false}:x)});
}
function inventory(p,mhId,state){
 return {...p,manholes:p.manholes.map(x=>x.id===mhId?{...x,inventoryComplete:state===true&&x.openings.length>0}:x),accepted:null};
}
function addPoint(p,r){
 const m=p.manholes.find(x=>x.id===r.manholeId),k=String(r.kind||""),o=String(r.openingId||"");
 const kinds=["CHAMBER_CENTER","OPENING_CENTER","PIPE_INVERT","CHANNEL_POINT","BENCH_POINT","STEP_POINT","PIPE_TRACE_POINT","OTHER_POINT"];
 if(!m||!kinds.includes(k))throw Error("Select known manhole and point type");
 if(["OPENING_CENTER","PIPE_INVERT","CHANNEL_POINT"].includes(k)&&!m.openings.some(t=>t.id===o))throw Error("Select a registered opening for this point");
 const sxy=Number(r.sigmaXY),sz=Number(r.sigmaZ);
 if(!validPt(r)||!num(sxy)||!num(sz)||sxy<=0||sz<=0||sxy>5||sz>5)throw Error("XYZ and positive sigma XY/Z required");
 const method=nonempty(r.method)||null, trace=k==="PIPE_TRACE_POINT";
 const observationId=id();
 if(!observationId||p.points.some(point=>point.id===observationId))throw Error("Could not allocate a unique observation ID. Retry capture.");
 const rec={id:observationId,mhId:m.id,openingId:o||null,kind:k,x:r.x,y:r.y,z:r.z,sigmaXY:sxy,sigmaZ:sz,
  method,evidenceRef:nonempty(r.evidenceRef)||null,crs:r.crs||p.control.crs,
  verticalDatum:r.verticalDatum||p.control.verticalDatum,...recordClass(r),observedAt:new Date().toISOString()};
 if(!trace){
  const prior=p.points.filter(pt=>pt.mhId===rec.mhId&&pt.kind===rec.kind&&pt.openingId===rec.openingId);
  rec.captureRevision=1+prior.reduce((max,pt)=>Number.isSafeInteger(pt.captureRevision)?Math.max(max,pt.captureRevision):max,0);
 }
 if(trace){
  const source=p.evidence.find(e=>e.id===r.evidenceSourceId);
  if(!source||!activeSector(p)||source.sectorId!==activeSector(p)||!p.pair.includes(m.id)||!Object.hasOwn(TRACE_METHODS,source.type)
   ||TRACE_METHODS[source.type]!==method||source.sourceClass!==rec.sourceClass||o&&!m.openings.some(opening=>opening.id===o))
   throw Error("Trace requires a matching evidence source, method and active sector");
  const sequence=r.sequence===""||r.sequence==null?null:Number(r.sequence);
  const chainageM=r.chainageM===""||r.chainageM==null?null:Number(r.chainageM);
  if(!(Number.isSafeInteger(sequence)&&sequence>=0)&&!(num(chainageM)&&chainageM>=0))
   throw Error("Trace requires a non-negative sequence or chainage");
  if(rec.crs!==p.control.crs||rec.verticalDatum!==p.control.verticalDatum)throw Error("Trace coordinate reference and vertical datum must match the sector");
  Object.assign(rec,{projectId:p.id,sectorId:activeSector(p),evidenceSourceId:source.id,sequence,chainageM});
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
  const width=r.halfWidthM;
  if(width!=null&&width!==""){
   const halfWidthM=Number(width);
   if(!num(halfWidthM)||halfWidthM<=0)throw Error("The predicted chord half-width must be positive");
   source.halfWidthM=halfWidthM;
  }
 }
 if(type==="CCTV_CONTINUITY")source.openingIds=[nonempty(r.fromOpeningId),nonempty(r.toOpeningId)];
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
   ||!nonempty(pt.id)||counts.get(pt.id)!==1||!validPt(pt)||!validSigma(pt.sigmaXY)||!validSigma(pt.sigmaZ)||!position
   ||pt.crs!==p.control.crs||pt.verticalDatum!==p.control.verticalDatum||pt.method!==TRACE_METHODS[source.type]||pt.sourceClass!==source.sourceClass){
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
   const key=I.canonical([pt.x,pt.y,pt.z]);
   coordinateCounts.set(key,(coordinateCounts.get(key)||0)+1);
   positionCounts.set(position[1],(positionCounts.get(position[1])||0)+1);
  }
  const fieldEvidence=source.sourceClass==="FIELD_OBSERVED"&&!p.simulationFlag;
  const reviews=fieldEvidence?effectiveReviews(p,source):[];
  const comparableOrder=points.every(x=>x.position[0]===points[0].position[0]);
  let reviewedCount=0,previousStation=null;
  for(const {pt,position} of points){
   const key=I.canonical([pt.x,pt.y,pt.z]);
   if(coordinateCounts.get(key)!==1||comparableOrder&&positionCounts.get(position[1])!==1){
    quarantined.push({id:pt.id,reason:"DUPLICATE_TRACE_OBSERVATION"});continue;
   }
   const {station,reasons}=chordPosition(pt,qA,vec,length,source.halfWidthM);
   if(!comparableOrder)reasons.push("ACQUISITION_ORDER_UNRESOLVED");
   if(comparableOrder&&previousStation!==null&&station!==null&&station<previousStation)
    reasons.push("ACQUISITION_ORDER_DISAGREES_WITH_PREDICTION");
   previousStation=station;
   const reviewed=reviews.some(r=>Array.isArray(r.observationHashes)&&r.observationHashes.includes(evidenceHash(pt)));
   if(reasons.length&&fieldEvidence)reconciliationRequired=true;
   if(reviewed&&!reasons.length)reviewedCount++;
   retainedObservations.push({
    observationId:pt.id,evidenceSourceId:source.id,x:pt.x,y:pt.y,z:pt.z,sourceClass:pt.sourceClass,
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
 const matches=p.points.filter(pt=>pt.mhId===m.id&&pt.kind===k&&(!o||pt.openingId===o));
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
 const pair=p.pair||[],a=p.manholes.find(m=>m.id===pair[0]),b=p.manholes.find(m=>m.id===pair[1]);
 if(!a||!b||!validPt(a)||!validPt(b)||a.id===b.id||!p.surfaceSurveyComplete)return {schema:"subterra-assessment/v3",calculationStatus:"AWAITING_INPUT",verificationStatus:"UNVERIFIED",simulationFlag:p.simulationFlag,status:"AWAITING_SURVEY",score:null,route:null,completeness:null,factors:[],warnings:[],
  tasks:[{key:"survey",label:"Total Station XYZ for at least two visible manholes",priority:100,method:"TOTAL_STATION"}],meaning:note};
 const outlets=a.openings.filter(x=>x.role==="OUTLET"),inlets=b.openings.filter(x=>x.role==="INLET");
 const opA=outlets.length===1?outlets[0]:null,opB=inlets.length===1?inlets[0]:null;
 const centerA=getPoint(p,a,"CHAMBER_CENTER"),centerB=getPoint(p,b,"CHAMBER_CENTER");
 const pA=opA?getPoint(p,a,"OPENING_CENTER",opA.id):null,pB=opB?getPoint(p,b,"OPENING_CENTER",opB.id):null;
 const invA=opA?getPoint(p,a,"PIPE_INVERT",opA.id):null,invB=opB?getPoint(p,b,"PIPE_INVERT",opB.id):null;
 const qA=pA||a,qB=pB||b;
 const sectorId=activeSector(p);
 const scopedSources=p.evidence.filter(x=>x.projectId===p.id&&x.sectorId===sectorId&&nonempty(x.id)&&nonempty(x.ref)
  &&p.evidence.filter(y=>y.id===x.id).length===1);
 const sources=new Map(scopedSources.map(x=>[x.id,x]));
 const qualifyingSources=scopedSources.filter(x=>x.sourceClass==="FIELD_OBSERVED"&&!p.simulationFlag);
 const reviewed=type=>qualifyingSources.some(x=>x.type===type&&effectiveReviews(p,x).length);
 const continuity=!!opA&&!!opB&&qualifyingSources.some(x=>x.type==="CCTV_CONTINUITY"
  &&x.openingIds?.length===2&&x.openingIds[0]===opA.id&&x.openingIds[1]===opB.id&&effectiveReviews(p,x).length);
 const vec=[qB.x-qA.x,qB.y-qA.y],length=Math.hypot(...vec);
 const trace=traceAssessment(p,sources,qA,vec,length);
 // Reviewed trace points are separate evidence, with no interpolation of unobserved buried geometry.
 const routeGeom=[{x:qA.x,y:qA.y,z:invA?.z??null},{x:qB.x,y:qB.y,z:invB?.z??null}];
 const dz=invA&&invB?invA.z-invB.z:null,conflict=num(dz)&&dz<=0;
 const knownMaterial=m=>nonempty(m).toUpperCase();
 const material=knownMaterial(opA?.material);
 const match=majorFieldSource(opA?.sourceClass)&&majorFieldSource(opB?.sourceClass)
  &&material&&!["UNKNOWN","UNVERIFIED","UNSPECIFIED","N/A","NA","NONE","NULL","-","?"].includes(material)
  &&num(opA.diameterMm)&&opA.diameterMm>0&&opA.diameterMm===opB.diameterMm&&material===knownMaterial(opB.material);
 const hasChan=[a,b].every(m=>p.points.some(pt=>pt.mhId===m.id&&pt.kind==="CHANNEL_POINT"));
 const quality=(sigma,target)=>num(sigma)&&sigma>0&&num(target)&&target>0?Math.min(1,target/sigma):0;
 const qxy=quality(Math.max(a.sigmaXY,b.sigmaXY),p.control.targetXY);
 const qz=quality(Math.max(a.sigmaZ,b.sigmaZ),p.control.targetZ);
 const scores={control:p.control.method==="TOTAL_STATION"&&p.control.crs&&p.control.verticalDatum&&[a,b].every(m=>m.method==="TOTAL_STATION"&&majorFieldSource(m.sourceClass))?4+2*qxy+2*qz:0,
   centers:6+(centerA?2:0)+(centerB?2:0),
   inventory:(a.inventoryComplete?5:0)+(b.inventoryComplete?5:0),
   ports:(pA?7.5*quality(pA.sigmaXY,p.control.targetXY):0)+(pB?7.5*quality(pB.sigmaXY,p.control.targetXY):0),
   inverts:invA&&invB&&!conflict?6*quality(invA.sigmaZ,p.control.targetZ)+6*quality(invB.sigmaZ,p.control.targetZ):invA||invB?2:0,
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
 const warnings=[];
 if(outlets.length>1||inlets.length>1)warnings.push("Multiple candidate openings require engineering selection.");
 if(!pA||!pB)warnings.push("Unmeasured opening XYZ: displayed route uses manhole cover positions where necessary");
 if(!invA||!invB)warnings.push("Pipe invert Z UNKNOWN; surveyed cover Z is NOT invert Z");
 if(conflict)warnings.push("Non-positive gravity fall — check assumed flow direction / vertical datum");
 warnings.push(continuity?"Continuity has documented technical review. Independent verification is unestablished."
  :"Physical continuity of the selected openings is unverified.");
 warnings.push("Hidden alignment remains unknown between observations; the endpoint connector is a hypothesis.");
 if(trace.reconciliationRequired)warnings.push("Trace observations require reconciliation with the predicted chord. Trace coverage is withheld.");
 if(trace.quarantined.length)warnings.push("Trace observations quarantined: "+trace.quarantined.length);
 if(p.simulationFlag)warnings.push("Project contains simulated evidence.");
 if([a,b,pA,pB,invA,invB].some(rec=>rec?.sourceClass==="UNKNOWN_SOURCE"||rec?.sourceClass==="HISTORICAL_RECORD"))
  warnings.push("Historical or unknown-source coordinates are provisional inputs.");
 const status=conflict?"CONFLICT":"PROVISIONAL_ENDPOINT_CONNECTOR";
 const completeCount=[a.inventoryComplete,b.inventoryComplete,!!centerA,!!centerB,!!pA,!!pB,!!invA,!!invB,!!opA,!!opB].filter(Boolean).length;
 return {schema:"subterra-assessment/v3",calculationStatus:"CALCULATED_HYPOTHESIS",verificationStatus:"UNVERIFIED_ALIGNMENT",identityAuthentication:"UNAUTHENTICATED",sectorId,status,score,completeness:round(completeCount*10),factors,tasks,warnings,meaning:note,
  route:{geometry:routeGeom,lengthM:round(length*100)/100,bearingDeg:round((Math.atan2(vec[0],vec[1])*180/Math.PI+360)%360),
   gradePercent:num(dz)&&dz>0&&length>0?round(1000*dz/length)/10:null,invertFromZ:invA?.z??null,invertToZ:invB?.z??null,
   xyInputSigmaM:round(1000*Math.hypot(qA.sigmaXY||a.sigmaXY,qB.sigmaXY||b.sigmaXY))/1000,
   hiddenAlignmentUnquantified:true,sourceId:a.id,targetId:b.id,endpointDefinitions:[pA?"OPENING_CENTER":"COVER_CENTER",pB?"OPENING_CENTER":"COVER_CENTER"]},
  continuityStatus:continuity?"DOCUMENTED_TECHNICAL_REVIEW":"UNREVIEWED",traceEvidence:trace,
  fullRubricSatisfied:!conflict&&factors.every(f=>f.score===f.max),simulationFlag:p.simulationFlag};
}
function assess(p){return assessNormalized(I.calculationInputs(I.normalize(p)));}
function inputs(p){
 const {schema,provenanceSchemaVersion,id,network,simulationDeclared,simulationFlag,control,manholes,points,fieldValues,evidence,evidenceReviews,pair,surfaceSurveyComplete}=I.normalize(p);
 return copy({schema,provenanceSchemaVersion,id,network,simulationDeclared,simulationFlag,control,manholes,points,fieldValues,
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
 const result=assessNormalized(canonicalInput);
 if(actualInputHash!==round.inputHash||I.hash(result)!==round.outputHash||I.hash(round.result)!==round.outputHash||
  I.hash(round.warnings)!==I.hash(result.warnings)||
  I.hash(round.conflicts)!==I.hash(conflicts(result)))
  throw Error("Snapshot integrity or reproducibility check failed");
 return result;
}
const assessmentId=assessment=>I.hash({...VERSIONS,inputHash:assessment.inputHash,outputHash:assessment.outputHash});
const snapshotStatus=round=>matchesVersion(round,VERSIONS)?"VERSIONED":"LEGACY_NON_REPRODUCIBLE";
function checkArchivedSnapshot(round){
 if(I.hash(I.orderedCalculationInputs(round.data))!==round.inputHash||I.hash(round.result)!==round.outputHash)
  throw Error("Archived snapshot integrity check failed");
}
function importProject(raw){
 const p=I.normalize(raw);
 const ids=new Set();
 const legacyRoundStatuses=[];
 for(const round of p.rounds){
  if(!round?.id||typeof round.result?.status!=="string"||ids.has(round.id))throw Error("Invalid or duplicate assessment round");
  ids.add(round.id);
  if(matchesVersion(round,PREVIOUS_VERSIONS))checkArchivedSnapshot(round);
  else if(round.schemaVersion)replaySnapshot(round);
  if(snapshotStatus(round)!=="VERSIONED")legacyRoundStatuses.push({roundId:round.id,status:snapshotStatus(round)});
 }
 if(legacyRoundStatuses.length)p.legacyRoundStatuses=legacyRoundStatuses;
 if(p.accepted?.assessment&&matchesVersion(p.accepted.assessment,PREVIOUS_VERSIONS)){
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
 return {...I.normalize(p),accepted:{at:new Date().toISOString(),assessmentId:assessmentId(assessment),assessment,
  score:assessment.result.score,reason:r,remaining:assessment.result.tasks.map(x=>x.key),warnings:[...assessment.warnings],
  conflicts:[...assessment.conflicts],status:"USER_ACCEPTED_WITH_UNRESOLVED_RISK"}};
}
function selfTest(){
 let p=project({name:"Synthetic self-test",crs:"LOCAL_ENU_METRES",verticalDatum:"SYNTHETIC_BM",targetXY:.03,targetZ:.025,simulationDeclared:true});
 for(const [id,x,z] of [["A",0,104],["B",60,102]])
  p=addManhole(p,{id,x,y:0,z,sigmaXY:.01,sigmaZ:.01,method:"TOTAL_STATION",sourceClass:"SIMULATED"});
 p=setSurfaceSurveyComplete(setPair(p,"A","B"),true);
 const initial=assess(p);
 if(initial.score!==14||initial.route.gradePercent!==null||!initial.simulationFlag)throw Error("Initial assessment failed");
 const frozen=nextRound(p).rounds[0];
 if(I.hash(replaySnapshot(frozen))!==frozen.outputHash)throw Error("Snapshot replay failed");
 return {initial:initial.score,simulationFlag:initial.simulationFlag,immutable:true};
}
root.SubterraV2={W,VERSIONS,TRACE_METHODS,project,addManhole,setSurfaceSurveyComplete,setPair,addOpening,inventory,addPoint,
 field,evidence,reviewEvidence,assess,nextRound,accept,selfTest,importProject,replaySnapshot,snapshotStatus,inputHash,activeSector};
})(window);
