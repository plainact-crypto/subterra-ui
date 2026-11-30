/* TASK 03 versioned catalog mapping and adaptive survey workflow. */
(function(root){
"use strict";
const I=root.SubterraIntegrity,S=root.SubterraSurvey;
const VERSION="subterra-checklist/1", MAPPING="subterra-catalog-implementation/1";
const CATALOG_HASH="e9725f3c3fce7785a7a73a9b78ddec1754b0c0cd48c2aa3e1d89578cd7c83de6";
const METHODS=Object.freeze({CCTV:"CCTV_TRACE",SONDE:"SONDE_TRACE",EM:"EM_TRACE",GPR:"GPR_TRACE"});
const POINT_METHODS=Object.freeze(["TOTAL_STATION","LASER_SCAN","PEN_CALIBRATED","SURVEY_PEN_SIMULATED"]);
const DISPOSITIONS=Object.freeze(["UNKNOWN","NOT_ACCESSIBLE","NOT_APPLICABLE"]);
const SOURCE_CLASSES=["FIELD_OBSERVED","SIMULATED"];
const num=Number.isFinite,text=I.text;
const ordered=values=>[...values].sort(I.order);
const uniq=values=>ordered(new Set(values.filter(Boolean)));
const known=value=>text(value)&&!["UNKNOWN","N/A","NA","UNVERIFIED","UNSPECIFIED","NONE","NULL","-","?"].includes(text(value).toUpperCase());
const eligible=obs=>!!obs?.normalized&&SOURCE_CLASSES.includes(obs.sourceClass);
const key=(...parts)=>JSON.stringify(parts);
const labels={"CONTROL_POINT":"Project control XYZ","COVER_CENTER":"Visible cover XYZ","CHAMBER_CENTER":"Chamber centre XYZ",
 OPENING_CENTER:"Opening centre XYZ",PIPE_INVERT:"Internal invert XYZ",PIPE_INTERNAL_CROWN:"Internal crown / soffit XYZ",
 PIPE_EXTERNAL_CROWN:"External crown XYZ",
 PIPE_AXIS_POINT:"Outward pipe-axis reference XYZ",GROUND_SURFACE_POINT:"Ground surface XYZ"};
const F=Object.freeze({
 FRAME:["CRS-001","CRS-002","CRS-003","CRS-006","CRS-007","CRS-008"],
 CONTROL_POINT:["CTL-001","CTL-004","CTL-005","CTL-006","CTL-012","CTL-013"],
 COVER_CENTER:["MH-001","MH-003","MH-004","MH-005","MH-023","CMP-007"],
 CHAMBER_CENTER:["MH-006","MH-007"],
 OPENING_CENTER:["OPN-010","OPN-011","OPN-012","OPN-045","OPN-046"],
 PIPE_INVERT:["OPN-020","OPN-021"],
 PIPE_INTERNAL_CROWN:["OPN-022","OPN-023"],
 PIPE_AXIS_POINT:["OPN-016","OPN-034"],
 GROUND_SURFACE_POINT:["MH-011","EXT-017"],
 OPENING_INVENTORY:["MH-025","MH-026","OPN-001","OPN-002","OPN-004","OPN-006"],
 SECTION:["OPN-026","OPN-028"],
 MATERIAL:["OPN-029","OPN-030"],
 DIAMETER:["OPN-027","OPN-052"],
 CONTINUITY:["EVD-001","EVD-002","EVD-003","EVD-009","EVD-021"],
 TRACE:["EVD-002","EVO-001","EVO-002","EVO-003","EVO-004","EVO-005","EVO-006","EVO-011","EVO-014"],
 REVIEW:["EVD-025","PRV-013"],
 DECISION:["SAF-023","PRV-016"],
});
const DESCRIPTIVE=Object.freeze({"PRJ-003":"Project","PRJ-004":"Project","MH-020":"Manhole","MH-022":"Manhole",
 "OPN-030":"Opening","OPN-042":"Opening","OPN-043":"Opening","OPN-051":"Opening"});
const rules=[
 ["FRAME","Project reference frame","Project","survey.frames","REFERENCE_FRAME_VALIDATION","Project contains a declared primary frame.","Registered source-frame revision, supported metre CRS and datum."],
 ["CONTROL_POINT","Control observation","ControlPoint","survey.controls","SURVEY_CONTROL_SUMMARY","A project frame is declared and a compatible control observation is needed.","Finite structured XYZ, exact frame, benchmark and parent observation validation."],
 ["COVER_CENTER","Cover observation","Manhole","manholes[].cover","NETWORK_AND_GEOMETRY_PLAN_ANCHOR","Visible covers in the declared project.","Total Station XYZ, finite metres, exact frame and unambiguous parent."],
 ["CHAMBER_CENTER","Chamber observation","Chamber","points[CHAMBER_CENTER]","SECTOR_SURVEY_COVERAGE","A visible asset is selected and the surface inventory is confirmed.","Compatible chamber XYZ with the asset as parent."],
 ["OPENING_CENTER","Port centre observation","Opening","points[OPENING_CENTER]","NETWORK_AND_GEOMETRY_PLAN_ANCHOR","A visible surveyed opening is in scope.","Compatible opening XYZ tied to the selected parent opening."],
 ["PIPE_INVERT","Invert observation","Opening","points[PIPE_INVERT]","NETWORK_AND_GEOMETRY_FALL_AND_LENGTH","A visible selected opening needs its internal invert.","Compatible invert XYZ and any supported uncertainty values."],
 ["PIPE_INTERNAL_CROWN","Internal crown observation","Opening","points[PIPE_INTERNAL_CROWN]","GEOMETRY_INTERNAL_CROWN_AND_DEPTH","The selected opening has an eligible invert and the internal crown would resolve a vertical reference.","Compatible crown XYZ and any supported uncertainty values."],
 ["PIPE_AXIS_POINT","Pipe-axis reference","Opening","points[PIPE_AXIS_POINT]","NETWORK_OUTWARD_OPENING_BEARING","Visible axis evidence could help distinguish selected opening geometry.","Capture outward reference XYZ. The computed bearing uses the declared grid or local north, with no conversion to true north."],
 ["GROUND_SURFACE_POINT","Local ground sample","Manhole / SpatialFeature","points[GROUND_SURFACE_POINT]","GEOMETRY_DEPTH_AND_PROFILE","A selected pipe reference has XYZ and lacks co-located ground.","Compatible ground sample. A direct depth needs co-located XY."],
 ["OPENING_INVENTORY","Opening inventory","Manhole / Opening","manholes[].openings + inventoryComplete","NETWORK_PORT_INVENTORY_AND_ROLES","Visible survey inventory is confirmed and an asset is selected.","Existing opening identity and declared inventory. Supported role and condition values are the application subset."],
 ["SECTION","Section geometry","Opening","geometrySections","GEOMETRY_CROSS_SECTION","An invert and a documented section are in scope.","Existing vertical-section contract. A normal diameter is not a vertical dimension."],
 ["MATERIAL","Pipe material","Opening","openings[].attributeObservations","NETWORK_SOFT_ATTRIBUTE_COMPARISON","A selected opening lacks documented material or an existing comparison disagrees.","Attributable observed material text. Catalog enum is unavailable."],
 ["DIAMETER","Nominal diameter","Opening","openings[].attributeObservations","NETWORK_SOFT_ATTRIBUTE_COMPARISON","A selected opening lacks a documented nominal diameter or an existing comparison disagrees.","Finite positive millimetres and an attributable document for the nominal value."],
 ["CONTINUITY","Continuity document","EvidenceSource","evidence[CCTV_CONTINUITY]","NETWORK_DOCUMENTARY_CONTINUITY","A modeled physical-port candidate has unresolved physical connectivity.","Exact opening scope, ordered inspection endpoints and separate review."],
 ["TRACE","Georeferenced trace","EvidenceObservation","points[PIPE_TRACE_POINT] + linked evidence","NETWORK_AND_GEOMETRY_TRACE","An unresolved physical candidate has a documented reason and a declared available method.","Compatible XYZ, source/method/scope match, sequence or chainage, technical review."],
 ["REVIEW","Evidence review","EvidenceSource","evidenceReviews","NETWORK_AND_GEOMETRY_EFFECTIVE_REVIEW","Relevant candidate evidence exists.","Attributed review or revocation referencing a source. Independent authentication is unestablished."],
 ["DECISION","Recorded disposition","SafetyRecord / MeasurementProvenance","checklist.decisions",null,"An operator records unknown, inaccessible or inapplicable for a scoped task.","Inaccessible and inapplicable declarations require a reason. No clearance is issued."],
];
const partial=new Set(["CRS-008","CTL-012","CTL-013","MH-023","OPN-004","OPN-006","OPN-016","OPN-021","OPN-023","OPN-026",
 "OPN-028","OPN-029","OPN-034","OPN-045","OPN-046","OPN-052","EVD-002","EVD-003","EVD-021","EVD-025","EVO-014","PRV-013","PRV-016"]);
const entities={
 PRJ:"Project / RouteScope",SUR:"SurveyRound",EQ:"Instrument",CRS:"Project reference frame",CTL:"ControlPoint",
 MH:"Manhole",CMP:"ManholeComponent",CHM:"Chamber / ChamberSection",ACC:"AccessComponent / SafetyRecord",
 OPN:"Opening",CHN:"Bench / Channel",DEF:"Defect",EXT:"SpatialFeature",EVD:"EvidenceSource",EVO:"EvidenceObservation",
 SAF:"SafetyRecord",MED:"MediaAsset",PRV:"MeasurementProvenance",
};
function mapping(catalog){
 if(catalog?.schema!=="subterra-field-catalog/v2"||catalog.count!==430||!Array.isArray(catalog.fields)||
    catalog.fields.length!==430||new Set(catalog.fields.map(f=>f.id)).size!==430)throw Error("Invalid original field catalog");
 const fields=catalog.fields.map(f=>{
  const links=rules.filter(([type])=>F[type].includes(f.id)).map(([type,record,entity,path,consumer,applicability,validation])=>
   ({type,record,entity,path,consumer,applicability,validation}));
  const descriptive=DESCRIPTIVE[f.id]??null;
  const status=links.length?(partial.has(f.id)?"PROVISIONAL":"LINKED"):descriptive?"DESCRIPTIVE_ONLY":
   f.validation==="ENUM-VER"||f.validation==="CODE-NASSCO"?"UNSUPPORTED":"PROVISIONAL";
  return {id:f.id,key:f.key,section:f.section,sourceScope:f.scope,requirement:f.requirement,type:f.type,unit:f.unit,
   entity:descriptive??links[0]?.entity??entities[f.id.split("-")[0]],purpose:f.description,sourceProvenance:f.provenance,
   applicability:links.length?links.map(l=>l.applicability):descriptive?["An applicable existing entity has a descriptive note."]:
    ["Catalog classification is retained. Executable applicability needs an approved definition."],
   sourceValidation:f.validation,implementedValidation:links.length?links.map(l=>l.validation):
    descriptive?["Nonempty scoped text and explicit provenance."]:[],
   records:links.map(l=>({record:l.record,path:l.path})).concat(descriptive?[{record:"Descriptive field note",path:"fieldValues"}]:[]),
   consumers:uniq(links.map(l=>l.consumer)),status,
   limitation:links.length&&partial.has(f.id)?"Related structured capture is available. The original enum, basis, reference or finer scope is only partially implemented.":
    links.length||descriptive?null:"Reference only. No executable rule or calculation input is implemented for this field."};
 });
 return {schema:MAPPING,sourceSchema:catalog.schema,sourceSha256:CATALOG_HASH,fields};
}
const roleValues=Object.freeze(["UNKNOWN","OUTLET","INLET","LATERAL","DROP","BRANCH","CAPPED"]);
const conditionValues=Object.freeze(["UNKNOWN","OPEN","CAPPED","BLOCKED"]);
const assetId=c=>c?.assetId??null;
const openingId=end=>end?.portId?JSON.parse(end.portId)[2]:null;
const slots={
 FRAME:"PROJECT",CONTROL_POINT:"PROJECT",COVER_ENTRY:"PROJECT",SURVEY_INVENTORY:"PROJECT",
 COVER_CENTER:"ASSET",OPENING_INVENTORY:"ASSET",CHAMBER_CENTER:"ASSET",
 OPENING_CENTER:"OPENING",PIPE_INVERT:"OPENING",PIPE_INTERNAL_CROWN:"OPENING",PIPE_EXTERNAL_CROWN:"OPENING",PIPE_AXIS_POINT:"OPENING",
 GROUND_SURFACE_POINT:"OPENING",SECTION:"OPENING",MATERIAL:"OPENING",DIAMETER:"OPENING",
 CONTINUITY:"CANDIDATE",DIRECT_SPAN:"CANDIDATE",TRACE:"CANDIDATE",REVIEW:"CANDIDATE",RECONCILE:"CANDIDATE",
};
const taskKey=(kind,scope)=>key(kind,assetId(scope),scope?.openingId??null,scope?.candidateId??null);
const listState=(p)=>p.checklist??{schema:VERSION,projectId:p.id,methods:[],decisions:[]};
function validCandidateId(p,id){
 let values;
 try{values=JSON.parse(id);}catch{return false;}
 if(!Array.isArray(values)||values.length!==3||key(...values)!==id||values[1]===values[2])return false;
 if(values[0]==="ASSET_HYPOTHESIS")return values.slice(1).every(a=>p.manholes.some(m=>m.id===a));
 if(values[0]!=="PORT_HYPOTHESIS")return false;
 try{
  const ports=values.slice(1).map(x=>JSON.parse(x));
  return ports[0][1]!==ports[1][1]&&ports.every((port,i)=>Array.isArray(port)&&port.length===3&&port[0]==="PORT"&&
    key(...port)===values[i+1]&&p.manholes.some(m=>m.id===port[1]&&m.openings.some(o=>o.id===port[2])));
 }catch{return false;}
}
function validKey(p,id){
 let parts;
 try{parts=JSON.parse(id);}catch{return false;}
 if(!Array.isArray(parts)||parts.length!==4||key(...parts)!==id)return false;
 const [kind,asset,opening,candidate]=parts;
 switch(slots[kind]){
  case "PROJECT": return asset===null&&opening===null&&candidate===null;
  case "ASSET": return opening===null&&candidate===null&&p.manholes.some(m=>m.id===asset);
  case "OPENING": return candidate===null&&p.manholes.some(m=>m.id===asset&&m.openings.some(o=>o.id===opening));
  case "CANDIDATE": return asset===null&&opening===null&&validCandidateId(p,candidate);
  default:return false;
 }
}
function validate(p){
 const state=listState(p);
 if(state?.schema!==VERSION||state.projectId!==p.id||!Array.isArray(state.methods)||!Array.isArray(state.decisions)||
    state.methods.some(method=>!Object.hasOwn(METHODS,method))||new Set(state.methods).size!==state.methods.length)
  throw Error("Invalid versioned checklist settings");
 if(state.selection!==undefined&&!validSelection(p,state.selection))throw Error("Invalid checklist selection");
 const ids=new Set();
 for(const record of state.decisions){
  if(!validKey(p,record?.id)||ids.has(record.id)||!DISPOSITIONS.includes(record.status)||
    (record.status!=="UNKNOWN"&&!text(record.reason))||!S.isUtcTime(record.at))throw Error("Invalid or duplicated scoped checklist disposition");
  ids.add(record.id);
 }
}
function validSelection(p,selection){
 if(!selection||typeof selection!=="object"||Array.isArray(selection)||
    Object.keys(selection).some(k=>!["assetId","openingId","candidateId"].includes(k)))return false;
 if(selection.candidateId!=null)return !selection.assetId&&!selection.openingId&&validCandidateId(p,selection.candidateId);
 if(selection.assetId==null)return selection.openingId==null;
 return p.manholes.some(m=>m.id===selection.assetId&&(selection.openingId==null||m.openings.some(o=>o.id===selection.openingId)));
}
function setSelection(p,selection){
 const next={...p,checklist:{...listState(p),selection}};
 validate(next);return next;
}
function setMethods(p,methods){
 if(!Array.isArray(methods))throw Error("Select documented available methods");
 const next={...p,checklist:{...listState(p),methods:uniq(methods)}};
 validate(next);return next;
}
function clearDecision(p,id){
 if(!listState(p).decisions.some(d=>d.id===id))return p;
 return {...p,checklist:{...listState(p),decisions:listState(p).decisions.filter(row=>row.id!==id)}};
}
function pointResult(p,kind,asset,opening){
 const points=p.points.filter(pt=>pt.assetId===asset&&pt.openingId===(opening??null)&&pt.kind===kind);
 const active=S.activePoints(points,p.points);
 const usable=active.filter(eligible);
 const values=new Set(usable.map(pt=>key(pt.normalized.x,pt.normalized.y,pt.normalized.z)));
 const issues=uniq(active.flatMap(pt=>pt.calculationIssues??[]));
 return {records:active,status:values.size>1||issues.length?"CONFLICTING":usable.length?"COMPLETED":active.length?"UNKNOWN":null,
  point:values.size===1?usable[0]:null,issue:values.size>1?"Different unsuperseded XYZ refer to the same physical point. Confirm the point definition and scope before recording a correction.":
   issues.length?"Resolve coordinate quarantine ("+issues.join(", ")+").":active.length&&!usable.length?"The existing source cannot close a field acquisition item.":null};
}
function resultForGround(p,invert){
 const q=invert?.normalized;
 const points=q?p.points.filter(pt=>pt.kind==="GROUND_SURFACE_POINT"&&pt.normalized&&pt.normalized.x===q.x&&pt.normalized.y===q.y):[];
 const active=S.activePoints(points,p.points),available=active.filter(eligible);
 const count=new Set(available.map(pt=>pt.normalized.z)).size;
 return {records:active,status:count>1?"CONFLICTING":count?"COMPLETED":null,target:q,
  issue:count>1?"Co-located ground elevations disagree. Confirm the physical surface reference and review the retained measurements.":null};
}
function recordInfo(records){
 return records.map(obs=>({id:obs.observationId??obs.id??obs.invertId,sourceClass:obs.sourceClass??null,
  verificationStatus:obs.verificationStatus??"UNREVIEWED",reference:obs.ref??obs.evidenceRef??null,
  attribute:obs.kind==="MATERIAL"?obs.material:obs.kind==="DIAMETER"?obs.diameterMm+" mm nominal":null,
  xyz:obs.normalized?{x:obs.normalized.x,y:obs.normalized.y,z:obs.normalized.z}:null})).sort((a,b)=>I.order(a.id,b.id));
}

function assess(project,context={},network=null){
 const E=root.SubterraV2,p=S.prepare(I.normalize(project)),settings=listState(p);
 const candidates=context.candidateId?(network??E.assessNetwork(p,context.search)):null;
 const candidate=candidates?.candidates.find(item=>item.id===context.candidateId)??null;
 const activeAsset=p.manholes.find(m=>m.id===context.assetId)??null;
 const activeOpening=activeAsset?.openings.find(o=>o.id===context.openingId)??null;
 const selected=candidate?[candidate.from,candidate.to].map(end=>({assetId:end.assetId,openingId:openingId(end)})):
  activeAsset?[{assetId:activeAsset.id,openingId:activeOpening?.id??null}]:[];
 const rows=[];
 const add=(kind,round,scope,{status="CONDITIONAL",instruction,why,records=[],capture=null,facts={}})=>{
  const id=taskKey(kind,scope);
  const edge=context.measurementPlanning&&scope.candidateId?candidates?.physicalEdges.find(e=>e.id===candidate?.edgeId):null;
  const paired=edge?.directionCandidateIds.map(candidateId=>taskKey(kind,{candidateId}))??[];
  const decision=settings.decisions.find(d=>d.status==="NOT_ACCESSIBLE"&&paired.includes(d.id))??settings.decisions.find(d=>d.id===id);
  const evidence=recordInfo(records);
  const recordedStatus=decision?.status;
  const finalStatus=decision&&status!=="COMPLETED"&&status!=="CONFLICTING"?recordedStatus:status;
  const blocked=recordedStatus==="NOT_ACCESSIBLE"||finalStatus==="NOT_APPLICABLE";
  const catalogIds=F[kind]??(kind==="COVER_ENTRY"||kind==="SURVEY_INVENTORY"?F.COVER_CENTER:kind==="RECONCILE"?F.REVIEW:
   kind==="DIRECT_SPAN"?F.CONTINUITY:[]);
  const row={id,kind,round,scope,title:labels[kind]??{
   FRAME:"Project reference frame",COVER_ENTRY:"Register another visible cover",SURVEY_INVENTORY:"Confirm visible cover inventory",
   OPENING_INVENTORY:"Visible opening inventory",SECTION:"Documented pipe cross-section",MATERIAL:"Observed pipe material",
   DIAMETER:"Documented nominal diameter",CONTINUITY:"Document physical connectivity",DIRECT_SPAN:"Document this exact direct span",TRACE:"Georeferenced trace acquisition",
   REVIEW:"Review or revoke documentary evidence",RECONCILE:"Reconcile conflicting candidate evidence"
  }[kind],state:finalStatus,computedState:status,instruction,why,catalogIds,facts,evidence,decision:decision??null,
   capture:blocked||finalStatus==="COMPLETED"&&!["REVIEW","TRACE"].includes(capture)?null:capture};
  rows.push(row);return row;
 };
 const frame=p.survey?.frames.find(f=>f.id===p.survey.primaryFrameId);
 add("FRAME","R0",{},{
  status:frame?"COMPLETED":"REQUIRED_NOW",instruction:"Declare the survey frame, metre units and vertical benchmark.",
  why:frame?frame.id+" · "+frame.horizontalCrs+" · "+frame.verticalReference:"Metric compatibility needs a declared reference frame.",
  capture:frame?null:"SURVEY_LINK"
 });
 const controls=(p.survey?.controls??[]).filter(eligible);
 add("CONTROL_POINT","R0",{},{
  status:controls.length?"COMPLETED":frame?"REQUIRED_NOW":"CONDITIONAL",records:controls,
  instruction:"Record compatible control XYZ and its benchmark, survey session, observer and instrument references.",
  why:"Documented compatible control supports the survey frame. Closure and independent verification remain unestablished.",
  capture:frame?"CONTROL":null
 });
 const usableCovers=p.manholes.filter(m=>eligible(m.cover)),surfaceReady=p.surfaceSurveyComplete&&usableCovers.length>=2;
 if(!surfaceReady)add("COVER_ENTRY","R0",{},{
  status:usableCovers.length>=2?"CONDITIONAL":"REQUIRED_NOW",capture:frame?"COVER":null,
  instruction:"Capture visible cover-centre XYZ by Total Station from a permitted surface position.",
  why:"Visible covers establish the initial plan inventory and remain physically distinct from ground and invert observations."
 });
 add("SURVEY_INVENTORY","R0",{},{
  status:surfaceReady?"COMPLETED":usableCovers.length>=2?"REQUIRED_NOW":"CONDITIONAL",
  records:usableCovers.map(m=>m.cover),capture:usableCovers.length>=2?"CONFIRM_SURFACE":null,
  instruction:"Confirm that all visible covers in the work scope have been surveyed.",
  why:usableCovers.length+" compatible visible "+(usableCovers.length===1?"cover":"covers")+" recorded. At least two are needed for candidate geometry."
 });
 const pointTask=(kind,round,scope,base,instruction,required=true)=>{
  add(kind,round,scope,{status:base.status??(required?"REQUIRED_NOW":"CONDITIONAL"),records:base.records,
   instruction,why:base.issue??base.why,capture:"POINT",facts:{kind,target:base.target??null}});
 };
 const visitedAssets=new Set();
 for(const scope of selected){
  const man=p.manholes.find(m=>m.id===scope.assetId),port=man.openings.find(o=>o.id===scope.openingId);
  if(!visitedAssets.has(man.id)){
   visitedAssets.add(man.id);
   const cover=man.cover;
   add("COVER_CENTER","R0",{assetId:man.id},{
    status:eligible(cover)?"COMPLETED":cover?.calculationIssues?.length?"CONFLICTING":"UNKNOWN",
    records:cover?[cover]:[],capture:"SURVEY_LINK",instruction:"Use the survey record for this visible cover.",
    why:eligible(cover)?"The existing measured XYZ is linked directly.":(cover?.calculationIssues??[]).join(", ")||"No eligible cover source is recorded."
   });
   if(surfaceReady){
    add("OPENING_INVENTORY","R1",{assetId:man.id},{
     status:man.inventoryComplete?"COMPLETED":"REQUIRED_NOW",records:man.openings,capture:"OPENING",
     facts:{canConfirm:man.openings.length>0,openings:man.openings.map(o=>o.id).sort(I.order)},
     instruction:"From a permitted non-entry position, record each visible opening, including blocked, capped and unknown openings.",
     why:"The selected asset's candidate ports come from this inventory. "+man.openings.length+" visible opening record(s)."
    });
    const chamber=pointResult(p,"CHAMBER_CENTER",man.id,null);
    pointTask("CHAMBER_CENTER","R1",{assetId:man.id},{...chamber,why:"Cover and chamber centres can differ."},
     "Use calibrated non-entry observation to capture the chamber reference XYZ. If it cannot be seen safely, record the access limitation.");
   }
  }
  if(!surfaceReady||!port)continue;
  const center=pointResult(p,"OPENING_CENTER",man.id,port.id),invert=pointResult(p,"PIPE_INVERT",man.id,port.id);
  pointTask("OPENING_CENTER","R1",scope,{...center,why:"A compatible opening centre locates the physical port in plan."},
   "Capture the actual opening centre XYZ from a permitted non-entry position.");
  pointTask("PIPE_INVERT","R1",scope,{...invert,why:"Compatible inverts are used for signed fall and nominal grade."},
   "Measure the internal bottom XYZ. Cover, opening centre and channel elevations are separate references.");
  const activeSection=p.geometrySections?.find(section=>section.invertId===invert.point?.observationId);
  if(invert.point){
   const crown=pointResult(p,"PIPE_INTERNAL_CROWN",man.id,port.id);
   const definedSection=activeSection?.shape==="CIRCULAR"&&activeSection.diameterDefinition==="VERTICAL_INTERNAL";
   pointTask("PIPE_INTERNAL_CROWN","R2",scope,{...crown,why:definedSection?
    "An explicit vertical section already supports a derived crown. Direct crown XYZ is optional if another reference is needed.":
    "The internal crown reference can close an unresolved crown or depth input."},
    "Measure the internal top or soffit. Keep external crown, cover and axis references separate.",false);
   const external=pointResult(p,"PIPE_EXTERNAL_CROWN",man.id,port.id);
   pointTask("PIPE_EXTERNAL_CROWN","R2",scope,{...external,why:"External crown XYZ supports cover depth where ground is available at the same XY."},
    "Record the outside top only if already visible from an authorized non-entry position. Otherwise record the limitation.",false);
   const ground=resultForGround(p,invert.point);
   pointTask("GROUND_SURFACE_POINT","R2",scope,{...ground,why:"Depth to the invert needs ground at the same horizontal location."},
    "Survey the actual ground at the pipe reference XY from the surface. A nearby cover elevation alone does not establish depth.",false);
   add("SECTION","R2",scope,{status:activeSection?"COMPLETED":"CONDITIONAL",capture:"SECTION",
    records:activeSection?[activeSection]:[],facts:{invertId:invert.point.observationId},
    why:"A justified vertical internal dimension can establish crown or centreline elevation. A raw normal diameter cannot supply it.",
    instruction:"Record only documented section shape and measured dimensions at this invert."});
  }
  const axis=pointResult(p,"PIPE_AXIS_POINT",man.id,port.id);
  pointTask("PIPE_AXIS_POINT","R2",scope,{...axis,why:"An outward axis reference may distinguish port geometry or competing candidate orientations."},
   "Capture a second visible XYZ along the outward pipe axis when the point can be observed safely.",false);
  for(const kind of ["MATERIAL","DIAMETER"]){
   const record=E.openingAttribute(port,kind);
   const present=kind==="MATERIAL"?known(record?.material):record?.diameterBasis==="DOCUMENTED_NOMINAL"&&
    num(record.diameterMm)&&record.diameterMm>0;
   add(kind,"R2",scope,{
    status:present&&SOURCE_CLASSES.includes(record.sourceClass)?"COMPLETED":"CONDITIONAL",records:present?[record]:[],capture:"ATTRIBUTE",
    facts:{kind},why:"Attributable opening attributes can support a soft comparison across candidate ports.",
    instruction:kind==="MATERIAL"?"Record the material only if observed and attributable.":"Enter the documented nominal diameter in millimetres and cite its source."
   });
  }
 }
 if(candidate?.edgeId&&surfaceReady)candidateRows(p,candidate,candidates,settings,add,context.measurementPlanning===true);
 return {schema:VERSION,projectId:p.id,selected,selectedCandidate:candidate?.id??null,candidateStatus:candidate?.status??null,
  sourceSearchStatus:candidates?.search.status??null,availableMethods:settings.methods.slice().sort(I.order),rows};
}

function candidateRows(p,selected,network,settings,add,measurementPlanning){
 const E=root.SubterraV2,scope={candidateId:selected.id},from=selected.from.assetId,to=selected.to.assetId;
 const pair=[from,to],sectorIds=[I.sectorId(p.id,pair),I.sectorId(p.id,[to,from])];
 const idToPort=new Map([[from,openingId(selected.from)],[to,openingId(selected.to)]]);
 const edge=network.physicalEdges.find(item=>item.id===selected.edgeId);
 const eligiblePair=pair.every(id=>pointResult(p,"PIPE_INVERT",id,idToPort.get(id)).status==="COMPLETED");
 const sourceInScope=source=>{
  if(source.projectId!==p.id||!sectorIds.includes(source.sectorId)||!text(source.ref)||p.evidence.filter(e=>e.id===source.id).length!==1)return false;
  if(source.openingIds?.length!==2)return Object.values(METHODS).includes(source.type);
  return JSON.parse(source.sectorId).slice(1).every((id,i)=>source.openingIds[i]===idToPort.get(id));
 };
 const relevant=p.evidence.filter(sourceInScope);
 const continuity=relevant.filter(source=>source.type==="CCTV_CONTINUITY");
 const traces=relevant.filter(source=>Object.values(METHODS).includes(source.type));
 const traceMembers=network.candidates.filter(c=>c.edgeId===edge.id).flatMap(c=>c.features.trace?.value?.retainedObservations??[]);
 const bySource=new Map(traces.map(t=>[t.id,t]));
 const linkedTracePts=p.points.filter(pt=>traceMembers.some(row=>row.observationId===pt.observationId)&&bySource.has(pt.evidenceSourceId));
 const traceFlags=uniq(traceMembers.flatMap(row=>row.reasons??[]).filter(reason=>reason!=="PREDICTION_UNAVAILABLE"));
 const wanted=selected.physicalContinuity!=="VERIFIED";
 const blocked=edge.feasibility.status==="DOCUMENTARY_CONFLICT";
 const neighbors=network.physicalEdges.filter(other=>other.id!==edge.id&&other.portIds.some(port=>edge.portIds.includes(port))&&
  other.feasibility.locallyEligible&&other.feasibility.globallyFeasible!==false);
 const featureReasons={material:"Recorded materials disagree. Check their source and observed opening.",diameter:"Recorded diameters disagree. Check both documented bases.",
  invertDifference:"Signed invert fall in this candidate orientation is non-positive. Verify invert reference and datum before interpreting it.",
  spatialConflict:"A spatial document flags a disagreement. Verify applicability and supporting reference."};
 const conflictFeatures=Object.keys(featureReasons).filter(name=>
  selected.features[name]?.conflictStatus==="UNRESOLVED_CONFLICT");
 const disagreement=[...traceFlags.map(flag=>flag.replaceAll("_"," ").toLowerCase()),...conflictFeatures.map(name=>featureReasons[name])];
 if(blocked||disagreement.length)add("RECONCILE","R2",scope,{
  status:"CONFLICTING",capture:blocked?"REVIEW":null,records:edge.connectivity.conflictDocuments??linkedTracePts,
  facts:{sources:(edge.connectivity.conflictDocuments??[]).map(s=>({id:s.id,ref:s.ref}))},
  instruction:"Review conflicting evidence and physical scope. Keep old observations and cite any justified correction or revocation.",
  why:blocked?"Documentary constraints disagree. The candidate's physical connectivity is unresolved.":disagreement.join(", ")
 });
 const excluded=!edge.feasibility.locallyEligible||edge.feasibility.globallyFeasible===false;
 if(measurementPlanning){
  const findings=relevant.filter(s=>s.type==="DIRECT_SPAN_CONTRADICTION"||s.type==="DIRECT_SPAN_INCONCLUSIVE"||
   s.type==="CCTV_CONTINUITY"&&s.directSpan===true);
  const pending=findings.filter(s=>s.sourceClass==="FIELD_OBSERVED"&&s.type!=="DIRECT_SPAN_INCONCLUSIVE"&&
   !E.effectiveReviews(p,s).length&&!p.evidenceReviews.some(r=>r.evidenceSourceId===s.id&&r.action==="REVOKE"));
  const resolved=edge.feasibility.conditionallyRequired||excluded;
  add("DIRECT_SPAN","R3",scope,{
   status:blocked?"CONFLICTING":resolved?"COMPLETED":"CONDITIONAL",
   capture:!resolved&&!blocked&&!pending.length&&!p.simulationFlag?"DIRECT_SPAN":null,records:findings,
   facts:{pendingReview:pending.map(s=>s.id).sort(I.order)},
   instruction:"Use attributable documentary evidence for these exact physical openings. An inability to see or reach the span is inconclusive.",
   why:pending.length?"Review the existing direct-span finding before seeking additional evidence.":
    "A conclusive reviewed finding may constrain this modeled physical edge."
  });
 }
 const pendingR3=eligiblePair&&wanted&&!blocked&&!excluded;
 const reason=blocked||excluded?"Review the modeled exclusion or documentary conflict before acquiring more evidence.":!eligiblePair?
  "Complete the compatible endpoint inverts first.":neighbors.length?
  "Multiple modeled port alternatives share an endpoint.":edge.connectivity.status==="UNRESOLVED"?
  "Physical connectivity is unresolved for the selected ports.":"The route between physical endpoints remains unobserved.";
 if(wanted||continuity.length)add("CONTINUITY","R3",scope,{
  status:blocked?"CONFLICTING":edge.connectivity.status.startsWith("DOCUMENTED_")?"COMPLETED":"CONDITIONAL",
  capture:pendingR3?"CONTINUITY":null,records:continuity,
  why:reason,instruction:"Attach an existing attributable endpoint-to-endpoint record when available. Keep inspection direction separate from hydraulic direction."
 });
 const methods=measurementPlanning?root.SubterraMeasurements.authorizedMethods(p,edge.id):settings.methods.slice().sort(I.order);
 const available=traces.filter(source=>methods.some(method=>METHODS[method]===source.type)&&
  !p.evidenceReviews.some(review=>review.evidenceSourceId===source.id&&review.action==="REVOKE"));
 const attributed=linkedTracePts.filter(pt=>pt.openingId===idToPort.get(pt.assetId));
 const reviewedTrace=attributed.filter(pt=>traceMembers.some(row=>row.observationId===pt.observationId&&row.verificationStatus==="DOCUMENTED_TECHNICAL_REVIEW"));
 const traceRecorded=reviewedTrace.length||attributed.some(pt=>pt.sourceClass==="SIMULATED");
 if(wanted||traces.length)add("TRACE","R3",scope,{
  status:traceFlags.length?"CONFLICTING":traceRecorded?"COMPLETED":"CONDITIONAL",
  capture:pendingR3&&methods.length?"TRACE":null,records:linkedTracePts,facts:{methods,
   availableSources:available.map(s=>({id:s.id,ref:s.ref,type:s.type})).sort((a,b)=>I.order(a.id,b.id))},
  instruction:"Use a documented non-entry method only if suitable and authorized. Georeference each point and keep acquisition order.",
  why:reason+(methods.length?" Available methods: "+methods.join(", ")+".":" No advanced method has been declared available.")
 });
 const reviewSources=[...continuity,...traces,...relevant.filter(s=>s.type==="DIRECT_SPAN_CONTRADICTION")];
 if(reviewSources.length){
  const reviewable=reviewSources.map(s=>({id:s.id,ref:s.ref,revoked:p.evidenceReviews.some(r=>r.evidenceSourceId===s.id&&r.action==="REVOKE"),
   reviewed:E.effectiveReviews(p,s).length>0})).sort((a,b)=>I.order(a.id,b.id));
  add("REVIEW","R3",scope,{status:reviewable.every(s=>s.revoked||s.reviewed)?"COMPLETED":"CONDITIONAL",
   capture:"REVIEW",records:reviewSources,facts:{sources:reviewable},instruction:"Record an attributable technical review or revocation.",
   why:"Technical review and independent verification are distinct. Only effective review can support an existing engineering evidence rule."});
 }
}

function selectedRow(p,context,id){
 const row=assess(p,context).rows.find(row=>row.id===id);
 if(!row)throw Error("The checklist item is outside the current selection");
 return row;
}
function setDecision(p,context,id,status,reason){
 const row=selectedRow(p,context,id);
 if(!DISPOSITIONS.includes(status)||row.computedState==="COMPLETED"||row.computedState==="CONFLICTING"&&status!=="NOT_ACCESSIBLE")
  throw Error("This item requires evidence or reconciliation");
 const note=text(reason);
 if(status!=="UNKNOWN"&&!note)throw Error("Provide a reason for inaccessible or not applicable");
 const decisions=[...listState(p).decisions.filter(d=>d.id!==id),{id,status,reason:note||null,at:new Date().toISOString()}];
 const next={...p,checklist:{...listState(p),decisions:decisions.sort((a,b)=>I.order(a.id,b.id))}};
 validate(next);return next;
}
function assertSource(raw){
 if(!SOURCE_CLASSES.includes(raw.sourceClass))throw Error("Checklist acquisition requires field or explicitly simulated provenance");
}
function compatible(obs){
 if(!eligible(obs))throw Error("Observation excluded: "+(obs?.calculationIssues??["INVALID_REFERENCE"]).join(", "));
}
function scopedOperation(p,candidateId,operation){
 const values=JSON.parse(candidateId), ports=values.slice(1).map(port=>JSON.parse(port));
 const pair=ports.map(port=>port[1]);
 const E=root.SubterraV2,scoped=E.setPair(p,...pair);
 return {...operation(scoped,ports),pair:p.pair};
}
function capture(p,context,id,raw){
 const E=root.SubterraV2,row=selectedRow(p,context,id);
 const scope=row.scope,reason=text(raw.correctionReason);
 const correctionKinds=[...Object.keys(labels).filter(k=>k!=="CONTROL_POINT"&&k!=="COVER_CENTER"),"MATERIAL","DIAMETER"];
 const corrigible=correctionKinds.includes(row.kind)&&row.state==="COMPLETED"&&reason;
 if((row.decision?.status==="NOT_ACCESSIBLE"||row.state==="NOT_APPLICABLE")||!row.capture&&!corrigible)
  throw Error("Existing evidence or the current disposition closes this item");
 const mode=row.capture??(row.kind==="MATERIAL"||row.kind==="DIAMETER"?"ATTRIBUTE":"POINT");
 const metadataOnly=mode==="POINT"&&raw.documentUncertainty===true;
 let next;
 if(["COVER","CONTROL","OPENING","POINT","SECTION","ATTRIBUTE","CONTINUITY","DIRECT_SPAN"].includes(mode)&&!metadataOnly)assertSource(raw);
 if(mode==="COVER"){
  next=E.addManhole(p,{...raw,method:"TOTAL_STATION"});
  compatible(next.manholes.at(-1).cover);
  if(next.manholes.length===2&&p.pair.length!==2)next=E.setPair(next,next.manholes[0].id,next.manholes[1].id);
 }else if(mode==="CONTROL"){
  next=E.addControl(p,raw);
  const control=next.survey.controls.at(-1),benchmark=p.survey.benchmarks.find(b=>b.frameId===p.survey.primaryFrameId);
  compatible(control);
  if(benchmark&&control.benchmarkId!==benchmark.id)throw Error("Control observation must use the declared benchmark");
 }else if(mode==="CONFIRM_SURFACE"){
  if(raw.confirm!==true)throw Error("Confirm that every visible cover has been surveyed");
  next=E.setSurfaceSurveyComplete(p,true);
 }else if(mode==="OPENING"){
  if(raw.confirm===true){
   if(!row.facts.canConfirm)throw Error("Inventory confirmation requires a visible opening record. Record the reason if unavailable.");
   next=E.inventory(p,scope.assetId,true);
  }else{
   if(!roleValues.includes(raw.role)||!conditionValues.includes(raw.condition))throw Error("Choose a supported opening role and condition");
   next=E.addOpening(p,scope.assetId,{id:raw.id,role:raw.role,condition:raw.condition,sourceClass:raw.sourceClass,evidenceRef:raw.evidenceRef});
  }
 }else if(mode==="POINT"){
  const prior=reason?p.points.filter(pt=>row.evidence.some(item=>item.id===pt.observationId)&&pt.assetId===scope.assetId):[];
  if(metadataOnly){
   if(!context.measurementPlanning||!corrigible||prior.length!==1||prior[0].observationId!==raw.sourceObservationId||
      !eligible(prior[0])||!prior[0].sourceFrame||!text(raw.evidenceRef))
    throw Error("Select one compatible existing observation with recorded source units and frame, and document its uncertainty revision");
   const original=prior[0],previous=original.uncertainty;
   const auditedValue=(value,existing,definition)=>value==null?existing:{value,unit:"m",definition};
   raw={...raw,raw:original.raw,sourceFrame:original.sourceFrame,
    x:original.normalized.x,y:original.normalized.y,z:original.normalized.z,observedAt:original.observedAt,
    sourceClass:original.sourceClass,method:original.method,
    uncertainty:{horizontal:auditedValue(raw.sigmaXY,previous.horizontal,S.HORIZONTAL),
     vertical:auditedValue(raw.sigmaZ,previous.vertical,S.VERTICAL),
     covariance:raw.covariance??previous.covariance,groupId:text(raw.covarianceGroupId)||previous.groupId}};
   if(I.canonical(raw.uncertainty)===I.canonical(previous))throw Error("Supply a changed, documented uncertainty input");
  }
  if(!POINT_METHODS.includes(raw.method))throw Error("Choose a supported survey method for the XYZ point");
  if(row.facts.target&&(raw.x!==row.facts.target.x||raw.y!==row.facts.target.y))
   throw Error("Direct burial depth requires ground at the pipe reference XY. Other ground samples can be captured in Field Verification.");
  if(row.state==="CONFLICTING"&&!reason)throw Error("Provide a reason and supporting reference to reconcile retained observations");
  if(reason&&!text(raw.evidenceRef))throw Error("A correction requires an attributable reference");
  const correction=prior.length?{reason,supersedes:prior.map(pt=>pt.observationId)}:null;
  if(row.state==="CONFLICTING"&&!correction)throw Error("Reconcile the source record under its own asset to preserve attribution");
  if(!metadataOnly&&prior.length===1&&[raw.x,raw.y,raw.z].every((value,i)=>value===prior[0].normalized?.[["x","y","z"][i]]))
   throw Error("This compatible XYZ is already recorded");
  const point={...raw,kind:row.kind,manholeId:scope.assetId,openingId:row.kind==="GROUND_SURFACE_POINT"?null:scope.openingId,
   ...(correction?{checklistCorrection:correction}:{})};
  next=E.addPoint(p,point);
  compatible(next.points.at(-1));
 }else if(mode==="SECTION"){
  next=root.SubterraGeometry.addSection(p,{...raw,invertId:row.facts.invertId});
 }else if(mode==="ATTRIBUTE"){
  next=E.addOpeningAttribute(p,scope.assetId,scope.openingId,row.kind,raw);
 }else if(mode==="CONTINUITY"){
  next=scopedOperation(p,scope.candidateId,(scoped,ports)=>E.evidence(scoped,{...raw,type:"CCTV_CONTINUITY",
   fromOpeningId:ports[0][2],toOpeningId:ports[1][2]}));
 }else if(mode==="DIRECT_SPAN"){
  const finding={PRESENT:"CCTV_CONTINUITY",ABSENT:"DIRECT_SPAN_CONTRADICTION",INCONCLUSIVE:"DIRECT_SPAN_INCONCLUSIVE"}[raw.finding];
  if(!finding||!text(raw.originatorId)||raw.sourceClass!=="FIELD_OBSERVED"||row.evidence.some(e=>e.reference===text(raw.ref)))
   throw Error("Provide a distinct attributable field document and its exact direct-span finding");
  next=scopedOperation(p,scope.candidateId,(scoped,ports)=>E.evidence(scoped,{...raw,type:finding,
   directSpan:raw.finding==="PRESENT",fromOpeningId:ports[0][2],toOpeningId:ports[1][2]}));
 }else if(mode==="TRACE"){
  assertSource(raw);
  if(raw.sourceOnly===true){
   if(!row.facts.methods.includes(raw.method))throw Error("Trace method is unavailable");
   next=scopedOperation(p,scope.candidateId,(scoped,ports)=>E.evidence(scoped,{...raw,type:METHODS[raw.method],
    fromOpeningId:ports[0][2],toOpeningId:ports[1][2]}));
  }else{
   const source=row.facts.availableSources.find(s=>s.id===raw.evidenceSourceId);
   if(!source)throw Error("Select a documented source for an available trace method");
   const original=p.evidence.find(item=>item.id===source.id);
   const pair=JSON.parse(original.sectorId).slice(1),asset=raw.manholeId;
   const port=JSON.parse(scope.candidateId).slice(1).map(id=>JSON.parse(id)).find(port=>port[1]===asset);
   if(!port||!pair.includes(asset))throw Error("Trace attribution is outside the selected candidate");
   const method=Object.keys(METHODS).find(key=>METHODS[key]===source.type);
   const traced=E.addPoint(E.setPair(p,...pair),{...raw,method,openingId:port[2],kind:"PIPE_TRACE_POINT"});
   const point=traced.points.at(-1);
   compatible(point);
   if(p.points.some(other=>other.evidenceSourceId===source.id&&(other.sequence!=null&&other.sequence===point.sequence||
    other.chainageM!=null&&other.chainageM===point.chainageM||other.normalized?.x===point.normalized.x&&
    other.normalized?.y===point.normalized.y&&other.normalized?.z===point.normalized.z)))
    throw Error("Duplicate XYZ or trace acquisition position");
   next={...traced,pair:p.pair};
  }
 }else if(mode==="REVIEW"){
  const source=row.facts.sources?.find(s=>s.id===raw.evidenceSourceId);
  if(!source||source.revoked)throw Error("Select applicable evidence that has not been revoked");
  next=E.reviewEvidence(p,raw);
 }else throw Error("Follow the linked survey workflow for this item");
 return clearDecision(next,id);
}
function saveDescriptive(p,id,scope,raw){
 const E=root.SubterraV2,type=DESCRIPTIVE[id],{assetId,openingId}=scope;
 const asset=p.manholes.find(m=>m.id===assetId);
 const valid=type==="Project"?!assetId&&!openingId:type==="Manhole"?asset&&!openingId:
  type==="Opening"&&asset?.openings.some(o=>o.id===openingId);
 if(!valid||!text(raw.value))throw Error("A supported descriptive field requires nonempty text and the applicable existing scope");
 return E.field(p,type==="Project"?"PROJECT":key(type,assetId,openingId??null),id,text(raw.value),raw);
}

root.SubterraChecklist=Object.freeze({VERSION,MAPPING,CATALOG_HASH,METHODS,POINT_METHODS,DISPOSITIONS,roleValues,conditionValues,
 mapping,assess,validate,setSelection,setMethods,setDecision,clearDecision,capture,saveDescriptive,pointResult});
})(window);
