/* TASK 05 recommendations use existing checklist, network, geometry and uncertainty assessments. */
(function(root){
"use strict";
const I=root.SubterraIntegrity;
const VERSION="subterra-next-measurements/1",POLICY="subterra-measurement-priorities/1";
const SETTINGS="subterra-measurement-declarations/1",SNAPSHOT="subterra-measurement-snapshot/1";
const GROUPS=Object.freeze({
 A:"Blocking prerequisites and conflicts",B:"Distinguish connectivity hypotheses",C:"Complete geometry",
 D:"Establish quantitative uncertainty",E:"Supplementary evidence"
});
const text=I.text,num=Number.isFinite,key=(...parts)=>JSON.stringify(parts);
const sorted=(items,by=x=>x)=>[...items].sort((a,b)=>I.order(by(a),by(b)));
const unique=items=>sorted(new Set(items.filter(Boolean)));
const nullable=value=>value==null?null:value;
const observed=p=>!!p?.normalized&&["FIELD_OBSERVED","SIMULATED"].includes(p.sourceClass);
const same=(a,b)=>I.canonical(a)===I.canonical(b);
const pointLabel=title=>title.toLowerCase().replace(/\bxyz\b/g,"XYZ");

function recordArray(value,limit,map,id){
 if(!Array.isArray(value)||value.length>limit)throw Error("Invalid measurement planning declarations");
 const rows=value.map(map);
 if(new Set(rows.map(id)).size!==rows.length)throw Error("Duplicate measurement planning declarations");
 return sorted(rows,id);
}
function decoded(value){
 try{const tuple=JSON.parse(value);return Array.isArray(tuple)?tuple:[];}catch{return [];}
}
function validEdge(p,value){
 const [type,...ids]=decoded(value),ports=ids.map(decoded);
 return type==="DIRECT_PORT_PAIR"&&ids.length===2&&key(type,...sorted(ids))===value&&ports[0][1]!==ports[1][1]&&
  ports.every(([type,asset,opening],i)=>type==="PORT"&&key(type,asset,opening)===ids[i]&&
   p.manholes.some(m=>m.id===asset&&m.openings.some(o=>o.id===opening)));
}
function effortRecord(row){
 const actionId=text(row?.actionId),personMinutes=nullable(row?.personMinutes),crewSize=nullable(row?.crewSize);
 const crewRequirements=text(row?.crewRequirements)||null,reference=text(row?.reference);
 const cost=row?.cost==null?null:{amount:row.cost.amount,currency:text(row.cost.currency).toUpperCase()};
 const id=decoded(actionId);
 if(id[0]!==POLICY||typeof id[1]!=="string"||id.length!==3||!reference||
   (personMinutes!=null&&(!num(personMinutes)||personMinutes<0))||
   (crewSize!=null&&(!Number.isSafeInteger(crewSize)||crewSize<1))||
   (cost&&(!num(cost.amount)||cost.amount<0||!/^[A-Z]{3}$/.test(cost.currency)))||
   (personMinutes==null&&crewSize==null&&!crewRequirements&&!cost))throw Error("Supply a scoped time, crew or cost declaration with its basis");
 return {actionId,personMinutes,crewSize,crewRequirements,cost,reference};
}
function traceRecord(p,row){
 const edgeId=text(row?.edgeId),method=row?.method,suitabilityRef=text(row?.suitabilityRef),authorizationRef=text(row?.authorizationRef);
 if(!validEdge(p,edgeId)||!Object.hasOwn(root.SubterraChecklist.METHODS,method)||!suitabilityRef||!authorizationRef)
  throw Error("Provide the exact physical edge, method suitability reference and non-entry authorization reference");
 return {edgeId,method,suitabilityRef,authorizationRef};
}
function settings(p){
 const raw=p.measurementPlanning??{schema:SETTINGS,projectId:p.id,effort:[],traceAuthorizations:[]};
 if(raw?.schema!==SETTINGS||raw.projectId!==p.id)throw Error("Invalid measurement planning declaration scope");
 return {schema:SETTINGS,projectId:p.id,effort:recordArray(raw.effort,4096,effortRecord,r=>r.actionId),
  traceAuthorizations:recordArray(raw.traceAuthorizations,1024,row=>traceRecord(p,row),row=>key(row.edgeId,row.method))};
}
function setEffort(p,id,raw){
 const declarations=settings(p),record=effortRecord({...raw,actionId:id});
 return {...p,measurementPlanning:{...declarations,effort:sorted([...declarations.effort.filter(r=>r.actionId!==id),record],r=>r.actionId)}};
}
function setTraceAuthorization(p,raw){
 const declarations=settings(p),record=traceRecord(p,raw);
 return {...p,measurementPlanning:{...declarations,traceAuthorizations:sorted([
  ...declarations.traceAuthorizations.filter(r=>r.edgeId!==record.edgeId||r.method!==record.method),record
 ],r=>key(r.edgeId,r.method))}};
}
function authorizedMethods(p,edgeId){
 const available=p.checklist?.methods??[];
 return settings(p).traceAuthorizations.filter(r=>r.edgeId===edgeId&&available.includes(r.method)).map(r=>r.method);
}

function documentaryValue(network,edgeId){
 const inconclusive={outcome:"INCONCLUSIVE",feasible:true,remainingHypotheses:null,reduction:0,guaranteedReduction:0};
 const search=network.search,edge=network.physicalEdges.find(e=>e.id===edgeId);
 if(!edge||search.status!=="COMPLETE"||!search.candidateSearchComplete||!Array.isArray(search.hypotheses)||
    search.hypotheses.length===0||search.hypotheses.length!==search.hypothesisCount)
  return {basis:"SCOPED_REVIEWED_DIRECT_SPAN",status:"WITHHELD",reason:"COMPLETE_FEASIBLE_MATCHING_SET_REQUIRED",
   totalHypotheses:null,minimumConclusiveReduction:null,conclusive:[],inconclusive,probability:null};
 const total=search.hypotheses.length,present=search.hypotheses.filter(h=>h.edgeIds.includes(edgeId)).length;
 const branches=[["DOCUMENTED_PRESENT",present],["DOCUMENTED_EXCLUDED",total-present]].map(([outcome,count])=>
  ({outcome,feasible:count>0,remainingHypotheses:count,reduction:count>0?total-count:null}));
 return {basis:"SCOPED_REVIEWED_DIRECT_SPAN",status:"EXACT_MODELED_COUNTS",reason:null,totalHypotheses:total,
  minimumConclusiveReduction:Math.min(...branches.filter(b=>b.feasible).map(b=>b.reduction)),conclusive:branches,
  inconclusive:{...inconclusive,remainingHypotheses:total},probability:null};
}
function options(raw={}){
 const selection=raw.selection??{},candidateId=nullable(selection.candidateId),assetId=nullable(selection.assetId),openingId=nullable(selection.openingId);
 if(!selection||typeof selection!=="object"||Array.isArray(selection)||Object.keys(selection).some(k=>!["candidateId","assetId","openingId"].includes(k))||
   [candidateId,assetId,openingId].some(id=>id!==null&&!text(id))||candidateId&&(assetId||openingId)||openingId&&!assetId)
  throw Error("Select a project, asset, opening or candidate for measurement planning");
 const scope=candidateId?{candidateId}:assetId?{assetId,...(openingId?{openingId}:{})}:{};
 const search=root.SubterraNetwork.limits(raw.search??raw.geometry?.search);
 const uncertainty=candidateId?root.SubterraUncertainty.options({geometry:{...raw.geometry,candidateId,search},
  declarations:raw.declarations??{}}):null;
 return {selection:scope,search,geometry:uncertainty?.geometry??null,declarations:uncertainty?.declarations??null};
}
function sourceRows(p,config,network){
 const C=root.SubterraChecklist,context={...config.selection,search:config.search,measurementPlanning:true};
 const scopes=Object.keys(config.selection).length?[config.selection]:[{},...sorted(p.manholes,m=>m.id)
  .map(asset=>({assetId:asset.id}))];
 const rows=new Map();
 for(const scope of scopes){
  const result=C.assess(p,{...context,...scope},network);
  for(const row of result.rows)if(!rows.has(row.id))rows.set(row.id,{...row,selection:scope});
 }
 return rows;
}
const scopeCode=(row,edge)=>row.scope.candidateId?(edge?.id??row.scope.candidateId):
 key(row.scope.assetId??null,row.scope.openingId??null);
const ref=(row)=>row.evidence.map(e=>({id:e.id,reference:e.reference??null,verificationStatus:e.verificationStatus}));
const prerequisite=(id,status,detail)=>({id,status,detail});
const gate=(id,satisfied,detail)=>prerequisite(id,satisfied?"SATISFIED":"MISSING",detail);
const captureFor=(row,mode="capture",observationId=null)=>({
 type:row.capture==="SURVEY_LINK"?"SURVEY":"CHECKLIST",taskId:row.id,selection:row.selection,mode,observationId
});
const axisAngle=(candidate,port)=>{
 const bearing=candidate.features.bearing.value;
 return num(bearing)?candidate.from.portId===port?bearing:(bearing+180)%360:null;
};
function axesAlternative(network,candidate,port){
 if(!candidate||!port)return [];
 const selected=axisAngle(candidate,port);
 if(!num(selected))return [];
 const relevant=network.physicalEdges.filter(e=>e.id!==candidate.edgeId&&e.portIds.includes(port)&&
  e.feasibility.locallyEligible&&e.feasibility.globallyFeasible!==false&&e.feasibility.status!=="DOCUMENTARY_CONFLICT");
 const candidates=new Map(network.candidates.map(c=>[c.id,c]));
 return relevant.flatMap(edge=>{
  const other=candidates.get(edge.directionCandidateIds[0]),bearing=other&&axisAngle(other,port);
  const separation=num(bearing)?Math.abs(((bearing-selected+540)%360)-180):null;
  return separation>0?[{edgeId:edge.id,candidateId:other.id,separationDeg:separation}]:[];
 });
}
const definitions=Object.freeze({
 FRAME:["A","Establish the project reference frame","Register the supported coordinate frame, units and vertical reference before qualifying XYZ.","Existing survey-control records","FRAME_COMPATIBILITY"],
 COVER_ENTRY:["A","Survey an unsurveyed visible cover","Total Station XYZ adds a source-linked visible asset to the candidate universe.","Total Station from a permitted surface position","VISIBLE_INVENTORY"],
 COVER_CENTER:["A","Reconcile the visible cover XYZ","Resolve the referenced asset's coordinate quarantine or source before using the cover as a candidate anchor.","Survey-control reconciliation from existing records","PLAN_ANCHOR"],
 SURVEY_INVENTORY:["A","Confirm the visible cover inventory","Confirm the visible survey extent so candidate assessment can run within the declared scope.","Review the non-entry surface survey","CANDIDATE_SEARCH"],
 OPENING_INVENTORY:["A","Register and confirm visible openings","Qualify physical ports and distinguish known openings from an unresolved asset-only candidate.","Permitted non-entry observation or remote inspection","PHYSICAL_PORT_SCOPE"],
 CHAMBER_CENTER:["E","Measure chamber centre XYZ","Identify the chamber as a separate physical reference from its cover.","Calibrated non-entry XYZ observation","CHAMBER_REFERENCE"],
 OPENING_CENTER:["C","Measure opening-centre XYZ","Establish an opening-face plan anchor and the origin for a measured outward axis.","Calibrated non-entry XYZ observation","OPENING_POSITION_AND_AXIS_ORIGIN"],
 PIPE_INVERT:["C","Measure internal invert XYZ","Provide the internal elevation for signed fall and gradient when the opposite endpoint is compatible.","Calibrated non-entry XYZ observation","INVERT_FALL_AND_GRADIENT"],
 PIPE_AXIS_POINT:["C","Measure outward pipe-axis XYZ","With a distinct compatible opening centre, derive a measured outward bearing for comparison with candidate chords.","Calibrated non-entry XYZ observation","OUTWARD_BEARING"],
 GROUND_SURFACE_POINT:["C","Measure ground at the invert XY","Enable co-located depth to the scoped invert in the same frame. An independent ground observation is required.","Total Station from a permitted surface position","COLOCATED_INVERT_DEPTH"],
 SECTION:["C","Record the pipe cross-section","A supported documented vertical internal diameter with invert XYZ enables crown and centreline levels. External crown may also need a documented vertical wall offset.","Existing dimensions or safe calibrated non-entry observation","SECTION_CROWN_AND_CENTRELINE"],
 PIPE_INTERNAL_CROWN:["C","Measure internal crown XYZ","Provide the actual internal crown reference for elevation and co-located depth when ground is available.","Calibrated non-entry XYZ observation","INTERNAL_CROWN_REFERENCE"],
 PIPE_EXTERNAL_CROWN:["C","Record the visible external crown XYZ","Provide the external crown reference for cover depth where a compatible co-located surface is available.","Only an already visible reference from a permitted non-entry position","EXTERNAL_CROWN_REFERENCE"],
 CONTROL_POINT:["D","Document survey control","Establish compatible source, benchmark and setup metadata for the uncertainty assessment.","Review benchmark and field control records","TRACEABLE_CONTROL"],
 MATERIAL:["E","Document observed pipe material","Provide a soft attribute comparison while preserving plausible alternatives.","Attributable visible inspection record","MATERIAL_COMPARISON"],
 DIAMETER:["E","Document nominal diameter","Provide a soft comparison with another matching documented diameter basis.","Attributable documentation for nominal diameter","DIAMETER_COMPARISON"],
 CONTINUITY:["E","Obtain scoped endpoint continuity evidence","Provide reviewed endpoint support when the document connects these ports. It may leave directness unresolved.","Review an existing attributable non-entry inspection record","ENDPOINT_CONTINUITY"],
 DIRECT_SPAN:["B","Seek a conclusive direct-span finding","A scoped, attributable and effectively reviewed document can require or exclude this exact modeled physical edge.","Review existing non-entry inspection evidence for both physical openings","DIRECT_SPAN_MATCHING_PARTITION"],
 REVIEW:["A","Review existing evidence before further acquisition","Qualify or revoke the existing source for its supported scope before seeking duplicate evidence.","Documentary review with an attributable reviewer","EVIDENCE_QUALIFICATION"],
 TRACE:["E","Consider additional instrument-assisted trace","Collect attributable positions where the route between ports remains unresolved and the authorized method is suitable.","Georeferenced permitted non-entry instrument-assisted trace","CONDITIONAL_TRACE"],
 RECONCILE:["A","Reconcile the disputed candidate evidence","Review the conflicting scope or documented observation while preserving the original record.","Documentary reconciliation before new acquisition","CONFLICT_RECONCILIATION"]
});

function standardAction(row,env){
 const definition=definitions[row.kind];
 if(!definition||row.state==="COMPLETED")return null;
 const [defaultGroup,title,purpose,method,benefitId]=definition;
 const {network,candidate,edge,project,rows,analysis,declarations}=env,kind=row.kind;
 const current=end=>analysis?.geometry.endpoints.find(e=>e.assetId===end.assetId&&e.openingId===end.openingId);
 const level=kind==="PIPE_INTERNAL_CROWN"?"INTERNAL_CROWN":kind==="PIPE_EXTERNAL_CROWN"?"EXTERNAL_CROWN":null;
 const targetEnd=current(row.scope);
 if(row.state!=="CONFLICTING"&&level&&num(targetEnd?.references[level].level.value))return null;
 if(kind==="GROUND_SURFACE_POINT"&&row.state!=="CONFLICTING"&&num(targetEnd?.references.INTERNAL_INVERT.depth.value)&&
  ["COLOCATED_SURFACE_OBSERVATION","DOCUMENTED_LOCAL_COVER_GROUND_REFERENCE"].includes(targetEnd.references.INTERNAL_INVERT.ground.formula))return null;
 const direct=[...rows.values()].find(r=>r.kind==="DIRECT_SPAN"&&r.scope.candidateId===row.scope.candidateId);
 const pending=[...rows.values()].some(r=>r.kind==="REVIEW"&&r.scope.candidateId===row.scope.candidateId&&
  r.facts.sources?.some(s=>!s.revoked&&!s.reviewed&&row.evidence.some(e=>e.id===s.id)));
 if(kind==="CONTINUITY"&&row.state!=="CONFLICTING"&&direct?.state!=="NOT_APPLICABLE"&&
    (direct?.capture||direct?.facts.pendingReview?.length||pending))return null;
 // The direct-span row carries this conflict. The review/reconcile row owns the action.
 if(kind==="DIRECT_SPAN"&&row.state==="CONFLICTING")return null;
 if(kind==="CONTINUITY"&&row.state==="CONFLICTING"&&[...rows.values()].some(r=>r.kind==="RECONCILE"&&r.scope.candidateId===row.scope.candidateId))return null;

 const blockers=[],prerequisites=[];
 const asset=project.manholes.find(m=>m.id===row.scope.assetId);
 const pointKind=root.SubterraSurvey.POINTS.includes(kind);
 const conflicting=row.computedState==="CONFLICTING";
 const closed=row.state==="NOT_ACCESSIBLE"||row.decision?.status==="NOT_ACCESSIBLE"||row.state==="NOT_APPLICABLE";
 const why=conflicting?"Reconcile the conflicting record before using it. "+row.why:row.why;
 if(closed)blockers.push(prerequisite("CHECKLIST_DISPOSITION","RESTRICTED",row.decision?.reason??row.state));
 if(asset&&pointKind&&[...rows.values()].some(r=>r.kind==="OPENING_INVENTORY"&&r.scope.assetId===asset.id&&r.decision?.status==="NOT_ACCESSIBLE"))
  blockers.push(prerequisite("ASSET_ACCESS","RESTRICTED","Visible opening access is restricted for this asset. Reassess permitted non-entry access."));
 if(pointKind||kind==="COVER_ENTRY"||kind==="CONTROL_POINT")
  prerequisites.push(gate("REFERENCE_FRAME",!!network.frame,"A supported frame and vertical reference must be declared."));
 if(kind==="SURVEY_INVENTORY")prerequisites.push(gate("COMPATIBLE_COVERS",row.evidence.length>=2,"At least two compatible visible covers are needed."));
 const axisPort=row.scope.openingId?key("PORT",row.scope.assetId,row.scope.openingId):null;
 const axisAlternatives=kind==="PIPE_AXIS_POINT"?axesAlternative(network,candidate,axisPort):[];
 if(kind==="PIPE_AXIS_POINT"){
  const origin=[...rows.values()].find(r=>r.kind==="OPENING_CENTER"&&r.scope.assetId===row.scope.assetId&&r.scope.openingId===row.scope.openingId);
  prerequisites.push(gate("DISTINCT_OPENING_ORIGIN",origin?.state==="COMPLETED","Resolve the compatible opening centre before capturing its distinct outward axis reference."));
 }
 if(kind==="GROUND_SURFACE_POINT")prerequisites.push(gate("COMPATIBLE_INVERT_XY",!!row.facts.target,"Ground must be measured independently at the specific compatible invert XY."));
 if(kind==="SECTION")prerequisites.push(gate("COMPATIBLE_INVERT_REFERENCE",!!row.facts.invertId,"Tie the supported section to its scoped invert."));
 let matching=null,trace=null;
 if(kind==="DIRECT_SPAN"||kind==="CONTINUITY"){
  prerequisites.push(gate("EXACT_PHYSICAL_SCOPE",!!edge,"Both registered physical openings must be identified."));
  prerequisites.push(prerequisite("ATTRIBUTABLE_REVIEW","REQUIRED_AT_ACCEPTANCE","Only an attributable and effectively reviewed finding can change the model."));
  if(kind==="DIRECT_SPAN"){
   if(row.facts.pendingReview.length)blockers.push(prerequisite("REVIEW_CURRENT_FINDING","MISSING","Review the existing scoped finding first."));
   if(project.simulationFlag)blockers.push(prerequisite("FIELD_DOCUMENTARY_CONTEXT","MISSING","Simulated evidence does not impose field connectivity constraints."));
   matching=documentaryValue(network,edge?.id);
  }
 }
 if(kind==="TRACE"){
  const available=project.checklist?.methods??[];
  const authorizations=declarations.traceAuthorizations.filter(r=>r.edgeId===edge?.id&&available.includes(r.method));
  const discussed=[...rows.values()].some(r=>r.scope.candidateId===row.scope.candidateId&&r.kind==="RECONCILE"&&r.computedState==="CONFLICTING");
  const unresolved=!!edge&&candidate.physicalContinuity!=="VERIFIED"&&edge.feasibility.locallyEligible&&
   edge.feasibility.globallyFeasible!==false&&edge.feasibility.status!=="DOCUMENTARY_CONFLICT"&&!discussed&&network.search.status!=="CONFLICT";
  prerequisites.push(gate("UNRESOLVED_AND_ADMISSIBLE_QUESTION",unresolved,"Only consider trace for an unresolved admissible route question after evidence conflicts are reconciled."));
  prerequisites.push(gate("EQUIPMENT_AVAILABLE",available.length>0,"Declare the method available in the checklist."));
  prerequisites.push(gate("SUITABLE_AND_AUTHORIZED_NON_ENTRY",authorizations.length>0,
   "A suitability reference and non-entry authorization are required for this exact candidate and available method."));
  prerequisites.push(gate("CHECKLIST_TRACE_PREREQUISITES",!!row.capture,"The existing checklist must permit a trace acquisition at the scoped physical openings."));
  trace={edgeId:edge?.id??null,availableMethods:sorted(available),qualifyingMethods:authorizations.map(r=>r.method),authorizations};
 }
 if(conflicting&&kind==="TRACE")blockers.push(prerequisite("RECONCILE_PRIOR_TRACE","MISSING","Resolve conflicting trace before adding another acquisition."));
 const missing=prerequisites.filter(p=>p.status==="MISSING");
 const group=conflicting?"A":axisAlternatives.length?"B":defaultGroup;
 const revision=conflicting&&pointKind;
 const capture=row.capture&&missing.length===0&&blockers.length===0?captureFor(row,revision?"correct":"capture"):null;
 const status=closed?"RESTRICTED":capture?"READY":"BLOCKED";
 const frame=row.facts.target?.frame;
 const scope=kind==="GROUND_SURFACE_POINT"&&row.facts.target?key("GROUND",frame?.id,frame?.version,row.facts.target.x,row.facts.target.y):scopeCode(row,edge);
 const ends=candidate&&row.scope.candidateId?[candidate.from,candidate.to]:[];
 return {id:key(POLICY,kind,scope),kind,group,status,title:conflicting?"Reconcile "+pointLabel(row.title):title,
  targets:[row.scope],exactXY:row.facts.target?{x:row.facts.target.x,y:row.facts.target.y,frame:frame??null}:null,
  candidateIds:candidate?[candidate.id]:[],candidateEndpoints:ends,reason:why,
  prerequisites:[...prerequisites,...blockers],capture,method:trace?.qualifyingMethods.length?trace.qualifyingMethods.join(" / "):method,
  benefit:{id:benefitId,description:conflicting?"Resolve the scope, compatibility or contradictory value before further engineering use.":purpose,
   axisAlternatives,matching},trace,evidenceReferences:ref(row),
  limitations:[kind==="DIRECT_SPAN"?"Inconclusive evidence gives zero guaranteed reduction. Counts describe the modeled scope only.":
   "The measurement may enable the stated calculation or comparison. Its outcome and accuracy improvement remain unestablished.",
   ...(row.capture==="SURVEY_LINK"?["Use existing survey records and scope controls."]:[]),
   ...(capture?["Use only a permitted non-entry position for any physical observation."]:[])],
  effort:null,benefitPerPersonMinute:null,checklistTaskIds:[row.id]};
}
function extraAction(env,{kind,identity,group="D",title,reason,benefit,scope={},method,capture=null,status=capture?"READY":"BLOCKED",
 prerequisiteList=[],evidenceReferences=[],checklistTaskIds=[]}){
 const {candidate}=env;
 return {id:key(POLICY,kind,identity),kind,group,status,title,targets:[scope],exactXY:null,candidateIds:candidate?[candidate.id]:[],
  candidateEndpoints:candidate&&scope.candidateId?[candidate.from,candidate.to]:[],reason,prerequisites:prerequisiteList,
  capture,method,benefit:{id:kind,description:benefit,axisAlternatives:[],matching:null},trace:null,evidenceReferences,
  limitations:["Use attributable records and retain unknowns. No numerical improvement is predicted."],effort:null,benefitPerPersonMinute:null,checklistTaskIds};
}
function extraMeasurements(env){
 const {candidate,rows,analysis,analysisIssue,project,network}=env,additional=[];
 for(const row of rows.values()){
  if(row.kind!=="PIPE_INVERT"||row.state==="COMPLETED"||[...rows.values()].some(other=>other.kind==="GROUND_SURFACE_POINT"&&same(other.scope,row.scope)))continue;
  const restricted=row.state==="NOT_ACCESSIBLE"||row.decision?.status==="NOT_ACCESSIBLE";
  additional.push(extraAction(env,{kind:"GROUND_WAITING_FOR_TARGET",identity:scopeCode(row,null),group:"C",title:"Establish the ground measurement target",
   reason:"The compatible internal invert XY is unresolved for this opening.",benefit:"Once the invert XY is established, survey the compatible co-located ground to enable invert depth.",
   scope:row.scope,method:"Total Station from a permitted surface position",status:restricted?"RESTRICTED":"BLOCKED",
   prerequisiteList:[prerequisite("COMPATIBLE_INVERT_XY",restricted?"RESTRICTED":"MISSING",row.decision?.reason??"Resolve the internal invert XYZ first.")],
   evidenceReferences:ref(row)}));
 }
 if(!candidate)return additional;
 const scope={candidateId:candidate.id},uncertaintyCapture={type:"UNCERTAINTY",selection:scope,candidateId:candidate.id};
 if(analysisIssue){
  additional.push(extraAction(env,{kind:"REVIEW_ASSESSMENT_INPUTS",identity:candidate.id,group:"A",title:"Resolve assessment input compatibility",
   reason:analysisIssue,benefit:"Re-establish a compatible geometry and uncertainty assessment.",scope,
   method:"Review the geometry and uncertainty declarations",capture:uncertaintyCapture}));
  return additional;
 }
 const uncertainty=analysis.result.measurementUncertainty,inputs=uncertainty.sourceInputs;
 const candidates=[...rows.values()].filter(row=>row.state==="COMPLETED"&&["PIPE_INVERT","PIPE_INTERNAL_CROWN","PIPE_EXTERNAL_CROWN","GROUND_SURFACE_POINT"].includes(row.kind)&&
  row.decision?.status!=="NOT_ACCESSIBLE"&&row.evidence.length===1);
 for(const row of candidates){
  const item=row.evidence[0],input=inputs.find(itemInput=>itemInput?.observationId===item.id);
  if(!input||input.issue||input.effectiveMarginal?.every((r,i)=>num(r[i])))continue;
  const point=project.points.find(p=>p.observationId===item.id);
  if(!observed(point)||!point.sourceFrame||point.assetId!==row.scope.assetId||!root.SubterraChecklist.POINT_METHODS.includes(point.method))continue;
  additional.push(extraAction(env,{kind:"DOCUMENT_POINT_UNCERTAINTY",identity:key(row.scope.assetId,row.scope.openingId,row.kind),title:"Document uncertainty for "+pointLabel(row.title),
   reason:"A compatible XYZ already exists. Required component variances are not established for full propagation.",
   benefit:"Qualify the documented measurement contribution to applicable lengths, levels, falls, bearings or depths without repeating XYZ.",
   scope:row.scope,method:"Review the original survey precision evidence",capture:captureFor(row,"uncertainty",item.id),
   prerequisiteList:[gate("EXISTING_COMPATIBLE_OBSERVATION",true,"Use the existing observation ID. The XYZ and physical reference will be retained.")],
   evidenceReferences:[item],checklistTaskIds:[row.id]}));
 }
 const missingJoint=[uncertainty.metrics.planChord,uncertainty.metrics.invertFall,uncertainty.metrics.gradient].some(result=>result.value!=null&&
  result.reason==="MISSING_VARIANCE_OR_CROSS_COVARIANCE"&&result.inputIds.length>1);
 if(missingJoint||uncertainty.diagnostics.some(d=>d.issue==="INVALID_JOINT_COVARIANCE"||d.issue==="INCONSISTENT_SCALAR_AND_COVARIANCE")){
  const invalid=uncertainty.diagnostics.some(d=>["INVALID_JOINT_COVARIANCE","INCONSISTENT_SCALAR_AND_COVARIANCE"].includes(d.issue));
  additional.push(extraAction(env,{kind:"JOINT_UNCERTAINTY",identity:candidate.id,group:invalid?"A":"D",title:invalid?"Reconcile inconsistent uncertainty inputs":"Document the joint measurement uncertainty",
   reason:invalid?"The current declared covariance or scalar uncertainty is inconsistent.":"At least one calculable quantity lacks required uncertainty or cross-observation covariance.",
   benefit:"Supply the sourced marginals, supported shared-control components or a justified independence declaration needed by the uncertainty engine.",
   scope,method:"Review the survey evidence and uncertainty declarations",capture:uncertaintyCapture,
   prerequisiteList:[prerequisite("COVARIANCE_SOURCE","REQUIRED_AT_ACCEPTANCE","A group identifier alone cannot establish correlation.")]}));
 }
 const sectionGap=uncertainty.endpoints.some(e=>Object.values(e.referenceLevels).some(r=>r.elevation.value!=null&&
  r.elevation.standard==null&&r.elevation.inputIds.some(id=>decoded(id)[0]==="SECTION")));
 if(sectionGap)additional.push(extraAction(env,{kind:"DOC_SECTION_UNCERTAINTY",identity:candidate.id,title:"Document section dimension uncertainty",
  reason:"A geometrically derived level lacks a required dimension variance or joint contribution.",
  benefit:"Support quantitative uncertainty for the applicable crown, centreline or depth if all required inputs are documented.",
  scope,method:"Review the measured section and its uncertainty declaration",capture:uncertaintyCapture}));
 const control=analysis.result.evidenceCoverage.requirements.find(r=>r.id==="CONTROL");
 if(control?.fraction<1&&[...rows.values()].some(r=>r.kind==="CONTROL_POINT"&&r.state==="COMPLETED"))
  additional.push(extraAction(env,{kind:"DOC_CONTROL_METADATA",identity:project.survey?.primaryFrameId,title:"Qualify existing survey control documentation",
   reason:control.slots[0].missing,benefit:"Link the applicable benchmark and attributable control metadata to the current assessment.",
   method:"Review benchmark and control records",capture:{type:"SURVEY",selection:{}},scope:{}}));
 return additional;
}

function mergeAction(a,b){
 const targets=sorted([...a.targets,...b.targets],I.canonical),blocked=[a,b].find(r=>r.status==="RESTRICTED")??[a,b].find(r=>r.status==="BLOCKED");
 return {...a,targets,status:blocked?.status??a.status,capture:blocked?null:a.capture,exactXY:a.exactXY??b.exactXY,
  reason:blocked?.reason??a.reason,prerequisites:sorted([...new Map([...a.prerequisites,...b.prerequisites].map(r=>[I.canonical(r),r])).values()],I.canonical),
  checklistTaskIds:unique([...a.checklistTaskIds,...b.checklistTaskIds]),
  evidenceReferences:sorted([...new Map([...a.evidenceReferences,...b.evidenceReferences].map(r=>[r.id,r])).values()],r=>r.id)};
}
function candidateSummary(network,candidate,analysis,rows){
 const edge=network.physicalEdges.find(e=>e.id===candidate?.edgeId);
 const uncertainty=analysis?.result;
 const support=uncertainty?.connectivitySupport;
 const invertConflict=[...rows.values()].some(r=>r.kind==="PIPE_INVERT"&&r.computedState==="CONFLICTING");
 return {id:candidate?.id??null,endpoints:candidate?[candidate.from,candidate.to]:[],
  modeledEdgeId:edge?.id??null,geometryCalculable:analysis?num(analysis.geometry.metrics.horizontal.value):false,
  geometry:{planChordM:analysis?.geometry.metrics.horizontal.value??null,
   spatialChordM:invertConflict&&analysis?.geometry.metrics.spatialReference==="INTERNAL_INVERT"?null:analysis?.geometry.metrics.spatial.value??null,
   signedInvertFallM:invertConflict?null:analysis?.geometry.metrics.signedInvertFall.value??null,
   signedGradientPercent:invertConflict?null:analysis?.geometry.metrics.signedGradient.value??null,
   invertStatus:invertConflict?"CONFLICTING":"CURRENT_ELIGIBLE_INPUTS",hiddenAlignment:"UNRESOLVED"},
  coverageIndex:uncertainty?.evidenceCoverage.display??null,
  uncertainty:{geometricFallSign:uncertainty?.measurementUncertainty.gravity.fall??"UNESTABLISHED",
   fallStandardM:uncertainty?.measurementUncertainty.metrics.invertFall.standard??null},
  support:support?.state??"UNRESOLVED",competition:support?.competitionStatus??"UNRESOLVED",probability:null,
  search:{status:network.search.status,hypothesisCount:network.search.status==="COMPLETE"?network.search.hypothesisCount:null},
  preference:edge?.feasibility.conditionallyRequired&&edge.connectivity.status==="DOCUMENTED_DIRECT_SPAN"&&network.search.status!=="CONFLICT"?
   {status:"CONDITIONALLY_PREFERRED_IN_MODELED_SCOPE",basis:"ATTRIBUTABLE_REVIEWED_DIRECT_SPAN_CONSTRAINT",
    evidenceReferences:edge.connectivity.documents.map(doc=>doc.ref),physicalVerification:"UNESTABLISHED"}:
   {status:"ABSTAIN",basis:"MEASUREMENT_PRIORITIES_DO_NOT_SELECT_A_PHYSICAL_ROUTE",evidenceReferences:[],physicalVerification:"UNESTABLISHED"},
  alternatives:(support?.alternatives??[]).map(a=>({candidateId:a.candidateId,edgeId:a.edgeId,endpoints:a.endpoints,status:a.status,
   documentaryStatus:a.evidence.documentaryStatus,feasibility:a.evidence.feasibility?.status??null,
   material:a.evidence.material.value,diameter:a.evidence.diameter.value,
   outwardAxisComparison:a.directionComparison,traceReviewedIds:a.evidence.trace.reviewedIds}))};
}
function evaluate(project,config){
 const E=root.SubterraV2,network=E.assessNetwork(project,config.search);
 const candidate=network.candidates.find(item=>item.id===config.selection.candidateId);
 const edge=network.physicalEdges.find(e=>e.id===candidate?.edgeId);
 let analysis=null,analysisIssue=null;
 if(candidate){
  try{
   analysis=E.assessUncertainty(project,{geometry:config.geometry,declarations:config.declarations},context=>context);
  }catch(error){analysisIssue=error.message;}
 }
 if(config.selection.candidateId&&!candidate)analysisIssue="The selected candidate is outside the currently enumerated set.";
 if(config.selection.assetId&&!project.manholes.some(m=>m.id===config.selection.assetId&&
    (!config.selection.openingId||m.openings.some(o=>o.id===config.selection.openingId))))
  analysisIssue="The selected asset or opening is unavailable in the current survey inventory.";
 const rows=sourceRows(project,config,network),declarations=settings(project);
 const env={project,network,candidate,edge,rows,analysis,analysisIssue,declarations};
 const byId=new Map();
 for(const row of rows.values()){
  const action=standardAction(row,env);
  if(!action)continue;
  byId.set(action.id,byId.has(action.id)?mergeAction(byId.get(action.id),action):action);
 }
 for(const action of extraMeasurements(env))byId.set(action.id,action);
 const actions=sorted(byId.values(),item=>item.group+"|"+item.id).map(item=>{
  const effort=declarations.effort.find(r=>r.actionId===item.id)??{
   personMinutes:null,crewSize:null,crewRequirements:null,cost:null,reference:null};
  const count=item.benefit.matching?.minimumConclusiveReduction;
  const rate=item.status==="READY"&&num(count)&&effort.personMinutes>0?count/effort.personMinutes:null;
  return {...item,effort,benefitPerPersonMinute:num(rate)?rate:null};
 });
 return {schema:VERSION,policy:POLICY,groups:GROUPS,projectId:project.id,selection:config.selection,simulation:project.simulationFlag===true,
  ordering:"GROUP_PRIORITY_WITH_NO_WITHIN_GROUP_SUPERIORITY",candidate:candidateSummary(network,candidate,analysis,rows),analysisIssue,
  actions,checklistStates:sorted([...rows.values()].map(r=>({id:r.id,state:r.state})),r=>r.id),
  limitations:["NO_INFERRED_MEASUREMENT_OUTCOME_OR_ACCURACY_GAIN","NO_ROUTE_SELECTION_FROM_MEASUREMENT_RANKING",
   "NON_ENTRY_AND_LOCAL_AUTHORIZATION_ARE_REQUIRED_FOR_FIELD_ACQUISITION","NO_EXCAVATION_CLEARANCE"]};
}
function assess(p,raw={}){
 return evaluate(root.SubterraV2.measurementInputs(p),options(raw));
}
function changes(before,after){
 if(!before||before.projectId!==after.projectId||!same(before.selection,after.selection))return [];
 const previous=new Map(before.actions.map(a=>[a.id,a])),current=new Map(after.actions.map(a=>[a.id,a]));
 const checklist=new Map(after.checklistStates.map(row=>[row.id,row.state]));
 const updates=[];
 for(const action of after.actions){
  const prior=previous.get(action.id);
  if(!prior)updates.push({id:action.id,title:action.title,state:"ADDED",reason:action.reason});
  else if(!same(prior,action)){
   const changed=[];
   if(prior.status!==action.status)changed.push("The current prerequisites changed to "+action.status.toLowerCase()+".");
   if(prior.group!==action.group)changed.push("Engineering priority group changed to "+action.group+".");
   if(!same(prior.benefit.matching,action.benefit.matching))changed.push("The modeled documentary outcome counts were reevaluated.");
   if(!same(prior.effort,action.effort))changed.push("The declared effort or cost changed.");
   updates.push({id:action.id,title:action.title,state:"REASSESSED",reason:changed.join(" ")||action.reason});
  }
 }
 for(const action of before.actions)if(!current.has(action.id)){
  const complete=action.checklistTaskIds.length>0&&action.checklistTaskIds.every(id=>checklist.get(id)==="COMPLETED");
  updates.push({id:action.id,title:action.title,state:complete?"SATISFIED":"WITHDRAWN_ON_REASSESSMENT",
   reason:complete?"Current eligible records satisfy the linked checklist requirement.":"Current engineering outputs, scope or modeled applicability no longer generate this action."});
 }
 return sorted(updates,item=>item.id);
}
function freeze(project,raw={},reuseIdentical=false){
 const data=root.SubterraV2.measurementInputs(project),config=options(raw);
 const history=project.measurementAssessments??[],last=history.at(-1);
 if(reuseIdentical&&last&&last.inputHash===I.hash([data,config,last.previousOutputHash]))return project;
 const result=evaluate(data,config),previousOutputHash=last?.outputHash??null;
 const snapshot={schema:SNAPSHOT,engine:VERSION,id:"MEASUREMENT-"+(history.length+1),config,data,result,previousOutputHash,
  inputHash:I.hash([data,config,previousOutputHash]),outputHash:I.hash(result)};
 return {...project,measurementAssessments:[...history,snapshot]};
}
function replay(snapshot){
 if(snapshot?.schema!==SNAPSHOT||snapshot.engine!==VERSION)throw Error("Unsupported measurement assessment snapshot");
 const config=options(snapshot.config);
 if(!same(config,snapshot.config)||I.hash([snapshot.data,config,snapshot.previousOutputHash])!==snapshot.inputHash||
  I.hash(snapshot.result)!==snapshot.outputHash)throw Error("Measurement assessment integrity check failed");
 const result=evaluate(snapshot.data,config);
 if(I.hash(result)!==snapshot.outputHash)throw Error("Measurement assessment replay differs");
 return result;
}
function validateProject(project){
 settings(project);
 const history=project.measurementAssessments??[];
 if(!Array.isArray(history))throw Error("Invalid measurement assessment history");
 let previous=null;
 for(const [i,snapshot] of history.entries()){
  if(snapshot?.id!=="MEASUREMENT-"+(i+1)||snapshot.data?.id!==project.id||snapshot.previousOutputHash!==previous)
   throw Error("Measurement assessment history link failed");
  replay(snapshot);
  previous=snapshot.outputHash;
 }
}
root.SubterraMeasurements=Object.freeze({VERSION,POLICY,GROUPS,settings,setEffort,setTraceAuthorization,authorizedMethods,
 documentaryValue,options,assess,changes,freeze,replay,validateProject});
})(window);
