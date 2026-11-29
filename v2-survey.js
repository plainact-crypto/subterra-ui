/* TASK 00B metric survey frames and physical observations. */
(function(root){
"use strict";
const I=root.SubterraIntegrity;
const VERSION="subterra-survey/1";
const REGISTRY="subterra-metric-crs/1";
const OPENING_POINTS=Object.freeze(["OPENING_CENTER","PIPE_INVERT","PIPE_CROWN","PIPE_INTERNAL_CROWN","PIPE_EXTERNAL_CROWN",
 "PIPE_INTERNAL_CENTERLINE","PIPE_AXIS_POINT","CHANNEL_POINT"]);
const POINTS=Object.freeze(["COVER_CENTER","CHAMBER_CENTER",...OPENING_POINTS,"BENCH_POINT","STEP_POINT","PIPE_TRACE_POINT",
 "GROUND_SURFACE_POINT","CONTROL_POINT","OTHER_POINT"]);
const HORIZONTAL="HORIZONTAL_RADIAL_STANDARD_UNCERTAINTY";
const VERTICAL="VERTICAL_STANDARD_UNCERTAINTY";
const AXES="EAST_NORTH_UP";
const TOLERANCE=1e-12;
const num=n=>typeof n==="number"&&Number.isFinite(n);
const text=I.text;
const ISO=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/;
const time=value=>typeof value==="string"&&ISO.test(value)&&Number.isFinite(Date.parse(value))&&
 new Date(value).toISOString().slice(0,19)===value.slice(0,19);
const utm=crs=>/^EPSG:32[67](?:0[1-9]|[1-5][0-9]|60)$/.test(crs);
const identity=frame=>frame?{id:frame.id,version:frame.version}:null;

function frame(raw){
 const crs=text(raw.horizontalCrs).toUpperCase(),local=crs==="LOCAL_METRIC";
 if(!local&&!utm(crs))throw Error("Unsupported horizontal CRS. Use LOCAL_METRIC or WGS 84 UTM EPSG:32601–32660 / EPSG:32701–32760. Geographic longitude and latitude require preprojected metric inputs.");
 const f={registry:REGISTRY,id:text(raw.id),version:text(raw.version),horizontalCrs:crs,
  horizontalDatum:text(raw.horizontalDatum),horizontalUnit:text(raw.horizontalUnit),verticalKind:text(raw.verticalKind),
  verticalReference:text(raw.verticalReference),verticalUnit:text(raw.verticalUnit),axes:text(raw.axes),
  northReference:text(raw.northReference),surveyControlId:text(raw.surveyControlId),simulation:raw.simulation===true};
 if(!f.id||!f.version||!f.horizontalDatum||!f.verticalReference||!f.surveyControlId)
  throw Error("Frame identity, version, horizontal datum, vertical reference and survey control ID are required");
 if(!local&&f.horizontalDatum!=="EPSG:6326")throw Error("Supported WGS 84 UTM uses horizontal datum EPSG:6326");
 if(f.horizontalUnit!=="m"||f.verticalUnit!=="m")throw Error("The supported survey frames use metre units in XY and Z");
 if(f.axes!==AXES||f.northReference!==(local?"LOCAL_NORTH":"GRID_NORTH"))
  throw Error("Use Easting, Northing, upward elevation and the north convention of the declared frame");
 if(!["VERTICAL_DATUM","LOCAL_BENCHMARK","SIMULATION_REFERENCE"].includes(f.verticalKind)||
    (f.verticalKind==="SIMULATION_REFERENCE")!==f.simulation)
  throw Error("Declare a vertical datum, a local benchmark or an explicitly simulated vertical reference");
 return f;
}
function start(primary,history=null){
 const f=frame(primary);
 return {schema:VERSION,primaryFrameId:f.id,frames:[f],benchmarks:f.verticalKind==="LOCAL_BENCHMARK"?
  [{id:f.verticalReference,frameId:f.id,documentationRef:null,status:"DECLARED",independentCheck:"NOT_ESTABLISHED"}]:[],
  controls:[],historicalVerticalDatum:history};
}
function addFrame(survey,raw){
 const f=frame(raw);
 if(survey.frames.some(existing=>existing.id===f.id))throw Error("Frame ID already exists. Use a new ID for a separate frame or revision.");
 return {...survey,frames:[...survey.frames,f]};
}
function validateSurvey(survey){
 if(!survey)return null;
 if(survey.schema!==VERSION||!Array.isArray(survey.frames)||!Array.isArray(survey.controls)||!Array.isArray(survey.benchmarks))
  throw Error("Invalid survey schema");
 const frames=survey.frames.map(raw=>{
  if(raw.registry!==REGISTRY)throw Error("Unsupported coordinate registry version");
  return frame(raw);
 });
 if(new Set(frames.map(f=>f.id)).size!==frames.length||!frames.some(f=>f.id===survey.primaryFrameId))
  throw Error("Invalid or duplicate survey frame identities");
 const benchmarks=survey.benchmarks.map(raw=>{
  const id=text(raw.id),frameId=text(raw.frameId),documentationRef=text(raw.documentationRef)||null;
  if(!frames.some(f=>f.id===frameId&&f.verticalKind==="LOCAL_BENCHMARK"&&f.verticalReference===id))
   throw Error("Benchmark must reference its declared frame");
  return {id,frameId,documentationRef,status:documentationRef?"DOCUMENTED":"DECLARED",independentCheck:"NOT_ESTABLISHED"};
 });
 if(new Set(benchmarks.map(b=>b.frameId)).size!==benchmarks.length)throw Error("Duplicate benchmark frame association");
 return {...survey,frames,benchmarks};
}
function documentBenchmark(survey,frameId,ref){
 const f=survey.frames.find(f=>f.id===frameId&&f.verticalKind==="LOCAL_BENCHMARK");
 if(!f||!text(ref))throw Error("Select a local benchmark and enter its supporting document reference");
 return validateSurvey({...survey,benchmarks:[...survey.benchmarks.filter(b=>b.frameId!==f.id),
  {id:f.verticalReference,frameId:f.id,documentationRef:text(ref)}]});
}
function covarianceValid(value){
 if(value===null)return true;
 const m=value?.matrix;
 if(value?.unit!=="m²"||!Array.isArray(m)||m.length!==3||
  !m.every(row=>Array.isArray(row)&&row.length===3&&row.every(num)))return false;
 const scale=Math.max(...m.flat().map(Math.abs));
 if(scale===0)return true;
 const a=m.map(row=>row.map(v=>v/scale));
 if([[0,1],[0,2],[1,2]].some(([i,j])=>Math.abs(a[i][j]-a[j][i])>TOLERANCE))return false;
 // Diagonal pivoted Schur elimination tests A + tolerance × I.
 // The shift is only for validation; the reported covariance remains unchanged.
 for(let i=0;i<3;i++){
  a[i][i]+=TOLERANCE;
  for(let j=i+1;j<3;j++)a[i][j]=a[j][i]=(a[i][j]+a[j][i])/2;
 }
 for(let k=0;k<3;k++){
  let pivot=k;
  for(let i=k+1;i<3;i++)if(a[i][i]>a[pivot][pivot])pivot=i;
  if(pivot!==k){
   [a[k],a[pivot]]=[a[pivot],a[k]];
   for(const row of a)[row[k],row[pivot]]=[row[pivot],row[k]];
  }
  const d=a[k][k];
  if(d<0)return false;
  if(d===0)return a.slice(k).every(row=>row.slice(k).every(v=>v===0));
  for(let i=k+1;i<3;i++)for(let j=i;j<3;j++)a[i][j]=a[j][i]=a[i][j]-a[i][k]/d*a[j][k];
 }
 return true;
}
const validScalar=(value,definition)=>value===null||value?.definition===definition&&value.unit==="m"&&num(value.value)&&value.value>0;
const scalar=(value,unit,definition)=>value===null||value===""||value===undefined?null:{value,unit:unit??null,definition:definition??null};

function observation(p,raw,{id,assetId,componentId,openingId=null,pointDefinition,method,tag}){
 return {id,observationId:id,projectId:p.id,assetId,componentId,openingId,pointDefinition,
  raw:raw.raw??{x:raw.x,y:raw.y,z:raw.z,horizontalUnit:raw.horizontalUnit??null,verticalUnit:raw.verticalUnit??null},
  sourceFrame:raw.sourceFrame??null,method:method??null,evidenceRef:text(raw.evidenceRef)||null,
  uncertainty:raw.uncertainty??{
   horizontal:scalar(raw.sigmaXY,raw.uncertaintyUnit,raw.horizontalUncertaintyDefinition),
   vertical:scalar(raw.sigmaZ,raw.uncertaintyUnit,raw.verticalUncertaintyDefinition),
   covariance:raw.covariance??null,groupId:text(raw.covarianceGroupId)||null},
  observedAt:raw.observedAt||null,recordedAt:new Date().toISOString(),...tag};
}
function evaluated(p,obs,asset,definition,duplicates){
 const survey=p.survey,primary=survey?.frames.find(f=>f.id===survey.primaryFrameId);
 const reasons=[],raw=obs?.raw;
 const reconciled=obs?.referenceReconciliation;
 const hasReconciliation=reconciled&&text(reconciled.ref)&&!obs.sourceFrame&&raw?.horizontalUnit==null&&raw?.verticalUnit==null;
 const source=hasReconciliation?reconciled.sourceFrame:obs?.sourceFrame;
 const horizontalUnit=hasReconciliation?reconciled.horizontalUnit:raw?.horizontalUnit;
 const verticalUnit=hasReconciliation?reconciled.verticalUnit:raw?.verticalUnit;
 const frame=survey?.frames.find(f=>f.id===source?.id&&f.version===source?.version);
 if(!obs||!text(obs.observationId)||obs.id!==obs.observationId||duplicates.has(obs.observationId)||obs.projectId!==p.id||
  obs.assetId!==asset.id||!text(obs.componentId)||obs.pointDefinition!==definition||!POINTS.includes(obs.pointDefinition)||
  (obs.openingId!=null&&!asset.openings.some(o=>o.id===obs.openingId))||(OPENING_POINTS.includes(definition)&&!obs.openingId))
  reasons.push("INVALID_OBSERVATION_REFERENCE");
 const openingId=obs?.openingId??null;
 const expectedComponent=component(definition,openingId);
 if(obs?.componentId!==expectedComponent||(["COVER_CENTER","CONTROL_POINT"].includes(definition)&&openingId!==null))reasons.push("INVALID_COMPONENT_REFERENCE");
 if(!raw||![raw.x,raw.y,raw.z].every(num))reasons.push("NONFINITE_XYZ");
 if(horizontalUnit!=="m"||verticalUnit!=="m")reasons.push("UNSUPPORTED_OR_UNKNOWN_UNITS");
 if(!primary||!frame)reasons.push("UNKNOWN_REFERENCE_FRAME");
 else if(frame.id!==primary.id||frame.version!==primary.version){
  if(frame.horizontalCrs!==primary.horizontalCrs||frame.horizontalDatum!==primary.horizontalDatum||frame.northReference!==primary.northReference)
   reasons.push("INCOMPATIBLE_HORIZONTAL_FRAME");
  if(frame.verticalKind!==primary.verticalKind||frame.verticalReference!==primary.verticalReference)
   reasons.push("INCOMPATIBLE_VERTICAL_REFERENCE");
  reasons.push("FRAME_IDENTITY_MISMATCH");
 }
 if(frame&&utm(frame.horizontalCrs)&&raw&&!(raw.x>=100000&&raw.x<=900000&&raw.y>=0&&raw.y<=10000000))
  reasons.push("OUTSIDE_SUPPORTED_UTM_COORDINATE_RANGE");
 if(frame?.simulation&&obs.sourceClass!=="SIMULATED")reasons.push("SIMULATION_PROVENANCE_REQUIRED");
 const uncertainty=obs?.uncertainty;
 if(!uncertainty||!validScalar(uncertainty.horizontal,HORIZONTAL)||!validScalar(uncertainty.vertical,VERTICAL)||
  !covarianceValid(uncertainty.covariance)||(uncertainty.groupId!==null&&!text(uncertainty.groupId)))
  reasons.push("INVALID_UNCERTAINTY");
 if(obs?.observedAt!=null&&!time(obs.observedAt))reasons.push("INVALID_OBSERVATION_TIME");
 return {...obs,raw:raw??{x:null,y:null,z:null,horizontalUnit:null,verticalUnit:null},normalized:reasons.length?null:{x:raw.x,y:raw.y,z:raw.z,horizontalUnit:"m",verticalUnit:"m",frame:identity(primary)},
  calculationStatus:reasons.length?"QUARANTINED":"METRIC_COMPATIBLE",calculationIssues:reasons};
}
const component=(definition,openingId=null)=>openingId?JSON.stringify(["OPENING",openingId,definition]):definition;
function validCorrection(point,records){
 const correction=point.checklistCorrection;
 if(!text(point.evidenceRef)||!text(correction?.reason)||!Array.isArray(correction?.supersedes)||
    !correction.supersedes.length||new Set(correction.supersedes).size!==correction.supersedes.length||
    !Number.isSafeInteger(point.captureRevision)||point.kind==="PIPE_TRACE_POINT")return false;
 return correction.supersedes.every(id=>{
  const matches=records.filter(other=>other.observationId===id),prior=matches[0];
  return matches.length===1&&text(id)&&id!==point.observationId&&prior.projectId===point.projectId&&
   prior.assetId===point.assetId&&prior.openingId===point.openingId&&prior.pointDefinition===point.pointDefinition&&
   (prior.captureRevision??0)<point.captureRevision&&
   (point.pointDefinition!=="GROUND_SURFACE_POINT"||prior.raw?.x===point.raw?.x&&prior.raw?.y===point.raw?.y);
 });
}
function activePoints(records,history=records){
 if(!records.some(point=>point.checklistCorrection))return records;
 const retired=new Set(records.filter(point=>point.normalized&&["FIELD_OBSERVED","SIMULATED"].includes(point.sourceClass)&&
  point.checklistCorrection&&validCorrection(point,history)).flatMap(point=>point.checklistCorrection.supersedes));
 return records.filter(point=>!retired.has(point.observationId));
}
const emptyUncertainty=()=>({horizontal:null,vertical:null,covariance:null,groupId:null});
function legacy(p,record,assetId,definition,primary=null){
 const openingId=record.openingId??null;
 const id=definition==="COVER_CENTER"?JSON.stringify(["LEGACY_COVER",assetId]):record.id;
 const original=definition==="COVER_CENTER"?{sourceClass:record.sourceClass,verificationStatus:record.verificationStatus,
  identityAuthentication:"UNAUTHENTICATED"}:record;
 return {...original,id,observationId:id,projectId:p.id,assetId,componentId:component(definition,openingId),openingId,pointDefinition:definition,
  raw:{x:record.x??null,y:record.y??null,z:record.z??null,horizontalUnit:primary?"m":null,verticalUnit:primary?"m":null},
  sourceFrame:identity(primary),method:record.method??null,evidenceRef:record.evidenceRef??null,observedAt:record.observedAt??null,recordedAt:null,
  uncertainty:primary?{horizontal:scalar(record.sigmaXY,"m",HORIZONTAL),vertical:scalar(record.sigmaZ,"m",VERTICAL),covariance:null,groupId:null}:emptyUncertainty()};
}
function prepare(project){
 const survey=validateSurvey(project.survey);
 const p={...project,survey};
 const controls=survey?.controls??[];
 const covers=p.manholes.map(m=>m.cover??legacy(p,m,m.id,"COVER_CENTER"));
 const points=p.points.map(pt=>pt.observationId?pt:legacy(p,pt,pt.mhId,pt.kind));
 const seen=new Set(),duplicates=new Set();
 for(const obs of [...covers,...points,...controls]){
  if(seen.has(obs.observationId))duplicates.add(obs.observationId);
  seen.add(obs.observationId);
 }
 const manholes=p.manholes.map((m,i)=>({...m,cover:evaluated(p,covers[i],m,"COVER_CENTER",duplicates)}));
 const processedPoints=points.map(pt=>evaluated(p,pt,manholes.find(m=>m.id===pt.mhId)??{id:null,openings:[]},pt.kind,duplicates));
 const processedControls=controls.map(c=>({
  ...evaluated(p,c,{id:c.controlPointId,openings:[]},"CONTROL_POINT",duplicates),benchmarkStatus:
   survey.benchmarks.find(b=>b.id===c.benchmarkId&&b.frameId===c.sourceFrame?.id)?.status??"UNESTABLISHED",
  calibrationStatus:text(c.calibrationRef)?"DOCUMENT_REFERENCE_RECORDED":"NOT_DOCUMENTED",
  verificationStatus:"UNREVIEWED",identityAuthentication:"UNAUTHENTICATED",closureStatus:"NOT_ESTABLISHED"}));
 return {...p,manholes,points:processedPoints,survey:survey?{...survey,controls:processedControls}:null};
}
function summary(p){
 const frame=p.survey?.frames.find(f=>f.id===p.survey.primaryFrameId)??null;
 const points=[...p.manholes.map(m=>m.cover),...p.points,...(p.survey?.controls??[])];
 return {schema:VERSION,frame,historicalVerticalDatum:p.survey?.historicalVerticalDatum??null,
  control:{status:!frame?"FRAME_DECLARATION_REQUIRED":frame.simulation?"SIMULATION_REFERENCE":"PROVISIONAL_CONTROL",
   verificationStatus:"INDEPENDENT_VERIFICATION_NOT_ESTABLISHED",closureStatus:"NOT_ESTABLISHED",
   benchmarks:p.survey?.benchmarks??[],controls:p.survey?.controls??[]},
  quarantined:points.filter(pt=>!pt.normalized).map(pt=>({observationId:pt.observationId??null,reasons:pt.calculationIssues}))};
}
root.SubterraSurvey=Object.freeze({VERSION,REGISTRY,AXES,HORIZONTAL,VERTICAL,POINTS,OPENING_POINTS,start,addFrame,documentBenchmark,
 frame,identity,component,observation,prepare,legacy,covarianceValid,summary,isUtcTime:time,validCorrection,activePoints});
})(window);
