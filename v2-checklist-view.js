/* Focused task and full catalog views share the survey workspace. */
(function(root){
"use strict";
const C=root.SubterraChecklist;
const status={
 REQUIRED_NOW:"Required now",CONDITIONAL:"Conditional",COMPLETED:"Completed",UNKNOWN:"Unknown",
 NOT_ACCESSIBLE:"Not accessible",NOT_APPLICABLE:"Not applicable",CONFLICTING:"Conflicting",UNSUPPORTED:"Unsupported"
};
const names={R0:"Visible covers and control",R1:"Chambers and essential port XYZ",R2:"Targeted geometry and attributes",R3:"Documentary and instrument-assisted evidence"};
const correctionKinds=new Set(["CHAMBER_CENTER","OPENING_CENTER","PIPE_INVERT","PIPE_INTERNAL_CROWN","PIPE_EXTERNAL_CROWN","PIPE_AXIS_POINT",
 "GROUND_SURFACE_POINT","DIAMETER","MATERIAL"]);
function scopeOptions(p,network){
 const assetOptions=p.manholes.flatMap(m=>[[JSON.stringify({assetId:m.id}),"Asset "+m.id],
  ...m.openings.map(o=>[JSON.stringify({assetId:m.id,openingId:o.id}),"Opening "+m.id+" / "+o.id])]);
 const portLabels=new Map(network.ports.map(port=>[port.id,port.assetId+" / "+port.openingId]));
 const endpoint=end=>end.portId?portLabels.get(end.portId):end.assetId;
 return [["{}","Project"],...assetOptions,...network.candidates.map(c=>[JSON.stringify({candidateId:c.id}),
  "Candidate "+endpoint(c.from)+" → "+endpoint(c.to)])];
}
function scopedLabel(row){
 const {assetId,openingId,candidateId}=row.scope;
 return assetId?assetId+(openingId?" / "+openingId:""):candidateId?"Selected candidate":"Project";
}
function forms(p,row,open,T){
 const {safe,field,txt,number,select,form,sourceField,xyzFields,observationFields,human}=T;
 let mode=open.mode;
 const id='<input type="hidden" name="taskId" value="'+safe(row.id)+'">';
 const grid=body=>'<div class="form-grid">'+body+'</div>';
 const save=(body,label)=>form("checklist-capture",id+body,label);
 const hidden=(name,value)=>'<input type="hidden" name="'+safe(name)+'" value="'+safe(value)+'">';
 const refs=()=>field("Evidence reference",txt("evidenceRef","Field record or source ID",false));
 const observation=xyzFields()+observationFields(p)+sourceField()+refs();
 const taskStatus=row.computedState;
 if(mode==="disposition"){
  const choices=row.computedState==="CONFLICTING"?["NOT_ACCESSIBLE"]:C.DISPOSITIONS;
  return form("checklist-disposition",id+grid(field("Checklist disposition",select("disposition",choices.map(s=>[s,status[s]])))+
   field("Reason",txt("reason","Required for inaccessible or not applicable",false,row.decision?.reason??""))),"Save Checklist Disposition");
 }
 if(mode==="uncertainty"){
  const current=row.evidence.find(e=>e.id===open.observationId);
  if(!current?.xyz||row.state!=="COMPLETED"||row.decision?.status==="NOT_ACCESSIBLE")return "";
  return save(hidden("documentUncertainty","yes")+hidden("sourceObservationId",current.id)+
   '<p class="checklist-target">Retained XYZ · '+safe(current.xyz.join(", "))+' m · observation <code>'+safe(current.id)+
   '</code>. Blank entries preserve the original uncertainty fields.</p>'+grid(
    field("Documented horizontal radial standard uncertainty (m)",number("sigmaXY","Optional",false))+
    field("Documented vertical standard uncertainty (m)",number("sigmaZ","Optional",false))+
    field("Documented XYZ covariance (m² JSON)",txt("covariance","Optional 3 × 3 matrix",false))+
    field("Covariance group ID",txt("covarianceGroupId","Optional",false))+
    field("Supporting survey record",txt("evidenceRef"))+field("Uncertainty revision reason",txt("correctionReason"))),
   "Save Documented Point Uncertainty");
 }
 if(mode==="correct"||row.capture==="POINT"){
  if(row.facts.target)mode="ground";
  const correction=row.state==="CONFLICTING"||row.state==="COMPLETED";
  const target=mode==="ground"?'<p class="checklist-target">Target XY '+safe(row.facts.target.x)+' m East, '+safe(row.facts.target.y)+' m North.</p>':"";
  const methods=C.POINT_METHODS.filter(method=>method!=="SURVEY_PEN_SIMULATED"||p.simulationFlag);
  return save(target+grid(observation+field("Measurement method",select("method",methods.map(m=>[m,human(m)])))+
   (correction?field("Correction reason",txt("correctionReason","Cite the corrected physical definition or source")):"")),
   correction?"Record Corrected XYZ":"Record Checklist XYZ");
 }
 if(row.capture==="COVER")return save(grid(field("Manhole ID",txt("id","Unique visible asset ID"))+observation),"Record Checklist Cover");
 if(row.capture==="CONTROL"){
  const benchmark=p.survey?.benchmarks?.find(item=>item.frameId===p.survey.primaryFrameId);
  return save(grid(field("Control point ID",txt("controlPointId"))+
   field("Benchmark ID",txt("benchmarkId","Survey control reference",true,benchmark?.id??""))+observation+
   field("Control method",select("method",["TOTAL_STATION","DIFFERENTIAL_LEVEL","GNSS"].map(m=>[m,human(m)])))+
   field("Instrument reference",txt("instrumentRef","If recorded",false))+field("Observer reference",txt("observerRef","If recorded",false))+
   field("Calibration document",txt("calibrationRef","If available",false))+field("Survey session",txt("sessionRef","If recorded",false))),"Record Checklist Control");
 }
 if(row.capture==="CONFIRM_SURFACE")return save('<label class="check-row"><input type="checkbox" name="confirm" required/> All visible covers in scope have been surveyed.</label>',"Confirm Checklist Cover Inventory");
 if(row.capture==="OPENING"){
  const opening=save(grid(field("Opening ID",txt("id"))+
   field("Observed role",select("role",C.roleValues.map(x=>[x,human(x)])))+
   field("Physical condition",select("condition",C.conditionValues.map(x=>[x,human(x)])))+sourceField()+refs()),"Register Checklist Opening");
  const confirm=row.facts.canConfirm?save('<label class="check-row"><input type="checkbox" name="confirm" required/> All visible openings for this asset are recorded.</label>',
   "Confirm Checklist Opening Inventory"):"";
  return opening+confirm;
 }
 if(row.capture==="SECTION")return save(grid(field("Section shape",select("shape",[["CIRCULAR","Circular"],["NON_CIRCULAR","Non-circular"],["UNKNOWN","Unknown"]]))+
  field("Internal diameter (m)",number("diameterM","Optional",false))+
  field("Diameter definition",select("diameterDefinition",[["","Unknown"],["VERTICAL_INTERNAL","Explicit vertical internal diameter"],["NORMAL_TO_AXIS","Normal to pipe axis"]]))+
  field("Wall measurement (m)",number("wallM","Optional",false))+
  field("Wall relationship",select("wallDefinition",[["","Unknown"],["VERTICAL_CROWN_OFFSET","Documented vertical crown offset"],["NORMAL_WALL_THICKNESS","Normal wall thickness"]]))+
  sourceField()+field("Section evidence reference",txt("evidenceRef"))),"Record Checklist Cross-Section");
 if(row.capture==="ATTRIBUTE"||mode==="correct-attribute"){
  return save(grid((row.kind==="MATERIAL"?field("Observed material",txt("material")):field("Documented nominal diameter (mm)",number("diameterMm")))+
   sourceField()+field("Attribute evidence reference",txt("evidenceRef"))+
   (taskStatus==="COMPLETED"?field("Correction reason",txt("correctionReason")):"")),"Record Checklist Attribute");
 }
 if(row.capture==="CONTINUITY")return save(grid(field("Continuity document ID",txt("ref"))+sourceField()+
  field("Source originator ID",txt("originatorId"))+field("Inspection observed at UTC",txt("inspectionObservedAt","ISO UTC if known",false))+
  field("Documented scope",select("directSpan",[["","Endpoint continuity"],["yes","Single direct span without intermediate junction"]]))),"Attach Checklist Continuity");
 if(row.capture==="DIRECT_SPAN")return save(grid(field("Scoped direct-span document",txt("ref"))+sourceField()+
  field("Source originator ID",txt("originatorId"))+field("Inspection observed at UTC",txt("inspectionObservedAt","Optional",false))+
  field("Documented finding",select("finding",[["INCONCLUSIVE","Inconclusive"],["PRESENT","Conclusive direct span at these openings"],
   ["ABSENT","Conclusive exclusion of this direct span"]]))),
  "Attach Checklist Direct-Span Finding");
 if(row.capture==="TRACE"){
  const sources=row.facts.availableSources;
  const sourceForm=save(hidden("sourceOnly","true")+grid(field("Available trace method",select("method",row.facts.methods.map(m=>[m,m])))+
   field("Trace acquisition reference",txt("ref"))+sourceField()+field("Source originator ID",txt("originatorId"))+
   field("Predicted chord half-width (m)",number("halfWidthM","Optional comparison tolerance",false))+
   field("Sampled polyline document",txt("sampledPolylineRef","Optional",false))),"Attach Checklist Trace Source");
  const traceForm=sources.length?save(grid(field("Trace source",select("evidenceSourceId",sources.map(s=>[s.id,s.ref+" · "+human(s.type)])))+
   field("Attributed asset",select("manholeId",p.manholes.filter(m=>JSON.parse(row.scope.candidateId).slice(1).some(k=>JSON.parse(k)[1]===m.id)).map(m=>[m.id,m.id])))+
   observation+field("Trace sequence",number("sequence","Sequence or chainage",false,"1"))+
   field("Acquisition chainage (m)",number("chainageM","Optional if sequence supplied",false))+
   field("Physical reference",select("traceReference",[["","Undefined"],...root.SubterraGeometry.TRACE_REFERENCES.map(ref=>[ref,human(ref)])]))+
   field("Physical reference document",txt("traceReferenceRef","Georeference evidence",false))),"Record Checklist Trace XYZ"):"";
  return sourceForm+traceForm;
 }
 if(row.capture==="REVIEW"){
  const sources=row.facts.sources?.filter(s=>!s.revoked)??[];
  return sources.length?save(grid(field("Evidence source",select("evidenceSourceId",sources.map(s=>[s.id,s.ref])))+
   field("Evidence decision",select("action",[["REVIEW","Technical review"],["REVOKE","Revoke evidence"]]))+
   field("Declared reviewer ID",txt("reviewerId"))+field("Review or revocation reference",txt("reviewRef"))),"Record Checklist Evidence Decision"):
   '<p>All referenced sources are revoked.</p>';
 }
 return "";
}

function taskCard(p,row,open,T){
 const {safe}=T, action=(mode,label)=>'<button type="button" class="btn secondary small" data-action="checklist-item" data-item="'+safe(row.id)+
  '" data-mode="'+safe(mode)+'" aria-expanded="'+String(open?.id===row.id&&open.mode===mode)+'">'+label+'</button>';
 const canMark=row.state!=="COMPLETED";
 const capture=row.capture==="SURVEY_LINK"?'<button class="btn secondary small" type="button" data-tab="survey">Open Survey Controls</button>':
  row.capture?action("capture",row.capture==="REVIEW"?"Review or revoke":row.capture==="CONFIRM_SURFACE"?"Confirm inventory":"Open capture"):"";
 const correction=!row.capture&&row.state==="COMPLETED"&&correctionKinds.has(row.kind)?
  action(row.kind==="MATERIAL"||row.kind==="DIAMETER"?"correct-attribute":"correct","Record a correction"):"";
 const clear=row.decision?'<button type="button" class="btn secondary small" data-action="checklist-clear" data-item="'+safe(row.decision.id)+'">Clear disposition</button>':"";
 const ids=row.catalogIds.map(id=>'<button type="button" class="checklist-ref" data-action="checklist-catalog-ref" data-id="'+safe(id)+'">'+safe(id)+'</button>').join("");
 const evidence=row.evidence.length?'<details><summary>'+row.evidence.length+' linked record'+(row.evidence.length===1?"":"s")+'</summary><ul>'+
  row.evidence.map(e=>'<li><code>'+safe(e.id)+'</code> '+safe([e.sourceClass,e.verificationStatus,e.reference,e.attribute,
   e.xyz?[e.xyz.x,e.xyz.y,e.xyz.z].join(", ")+" m":null].filter(Boolean).join(" · "))+'</li>').join("")+'</ul></details>':"";
 return '<article class="checklist-card" data-checklist-task="'+safe(row.id)+'" data-checklist-kind="'+safe(row.kind)+'" data-checklist-state="'+safe(row.state)+'"><header><div><small>'+
  safe(scopedLabel(row))+'</small><h4>'+safe(row.title)+'</h4></div><span class="checklist-state">'+safe(status[row.state])+'</span></header>'+
  (row.state==="COMPLETED"?"":'<p>'+safe(row.instruction)+'</p>')+
  '<p class="muted">'+safe(row.why)+'</p>'+evidence+
  (row.decision?.reason?'<p class="checklist-reason">Recorded reason · '+safe(row.decision.reason)+'</p>':"")+
  '<div class="checklist-controls">'+capture+correction+(canMark?action("disposition","Record disposition"):"")+clear+'</div>'+
  '<div class="checklist-refs">'+ids+'</div>'+
  (open?.id===row.id?forms(p,row,open,T):"")+'</article>';
}
function focused(p,selection,network,result,open,T,panel=""){
 const {safe,field,form,select}=T;
 const scope=form("checklist-scope",field("Checklist target",select("selection",scopeOptions(p,network),"",JSON.stringify(selection))),"Apply Checklist Target");
 const methods=Object.keys(C.METHODS).map(m=>'<label class="check-row"><input type="checkbox" name="method_'+m+'" '+
  (result.availableMethods.includes(m)?"checked":"")+"/> "+m+"</label>").join("");
 const enabled=form("checklist-methods",'<fieldset><legend>Available advanced methods</legend>'+methods+'</fieldset>',"Save Available Methods");
 const counts={};
 for(const row of result.rows)counts[row.state]=(counts[row.state]??0)+1;
 const summaries=Object.keys(status).filter(key=>counts[key]).map(key=>'<span><b>'+counts[key]+'</b> '+safe(status[key])+'</span>').join("");
 const groups=Object.entries(names).map(([round,name])=>{
  const rows=result.rows.filter(row=>row.round===round);
  if(!rows.length)return "";
  return '<section class="checklist-round" data-round="'+round+'"><h3>'+round+' · '+name+'</h3><div class="checklist-grid">'+
   rows.map(row=>taskCard(p,row,open,T)).join("")+'</div></section>';
 }).join("");
 return '<div class="block checklist-workspace"><h2>Field Survey Checklist</h2>'+
  '<p>Use permitted surface or remote observation. Record an access limitation whenever a measurement cannot safely be obtained. Checklist completion gives no access clearance or independent verification.</p>'+
  '<div class="checklist-toolbar">'+scope+'<button type="button" class="btn secondary" data-action="checklist-full">Search the complete catalog</button></div>'+
  '<div class="checklist-overview">'+summaries+'</div>'+
  (selection.candidateId&&!result.selectedCandidate?'<p class="caution">This candidate is outside the current enumerated set. Select a current candidate or an asset.</p>':"")+
  (result.selectedCandidate?'<p class="muted">Modeled candidate · '+safe(T.human(result.candidateStatus))+
   (result.sourceSearchStatus==="INCOMPLETE"?' · Search incomplete. Other alternatives may remain unassessed.':'')+'</p>':"")+
  '<details class="checklist-methods"><summary>Declare available advanced methods</summary>'+enabled+'</details>'+panel+groups+'</div>';
}
function catalog(p,mapping,filters,T){
 const {safe,field,txt,select,form,human,sourceField}=T;
 if(!mapping)return '<div class="block"><h2>Complete 430-Field Checklist</h2><p>The catalog mapping could not be loaded.</p></div>';
 const query=filters.query.trim().toLowerCase();
 const sections=["ALL",...new Set(mapping.fields.map(row=>row.section))];
 const list=mapping.fields.filter(row=>(filters.section==="ALL"||row.section===filters.section)&&
  (!query||[row.id,row.key,row.entity,row.purpose,row.status].join(" ").toLowerCase().includes(query)));
 const show=list.map(row=>'<tr><td><code>'+safe(row.id)+'</code><small>'+safe(row.requirement)+'</small></td>'+
  '<td><strong>'+safe(row.key)+'</strong><small>'+safe(row.purpose)+'</small></td><td>'+safe(row.entity)+'</td>'+
  '<td>'+safe(row.type)+' · '+safe(row.unit)+'</td><td>'+safe(human(row.status))+'<small>'+safe(row.sourceValidation)+'</small>'+
  '<details><summary>Implementation</summary><small>'+safe(row.applicability.join(" "))+'</small><small>'+safe(row.implementedValidation.join(" "))+
  '</small><small>'+safe(row.records.map(record=>record.path).join(" · "))+'</small><small>'+
  safe(row.consumers.join(" · ")||row.limitation||"Descriptive context only")+'</small></details></td></tr>').join("");
 const descriptive=list.filter(row=>row.status==="DESCRIPTIVE_ONLY"||row.id==="OPN-030");
 const scopes=[["{}","Project"],...p.manholes.flatMap(m=>[[JSON.stringify({assetId:m.id}),m.id],
  ...m.openings.map(o=>[JSON.stringify({assetId:m.id,openingId:o.id}),m.id+" / "+o.id])])];
 const notes=descriptive.length?form("checklist-description",'<div class="form-grid">'+field("Descriptive field",select("fieldId",descriptive.map(row=>[row.id,row.id+" · "+row.key])))+
  field("Applicable existing scope",select("scope",scopes))+field("Descriptive note",txt("value"))+sourceField()+
  field("Evidence reference",txt("evidenceRef","Optional",false))+'</div>',"Record Descriptive Note"):"";
 const earlier=p.fieldValues.slice(-12).reverse().map(row=>'<tr><td>'+safe(row.fid)+'</td><td>'+safe(row.scope)+'</td><td>'+safe(row.value)+'</td></tr>').join("");
 return '<div class="block checklist-workspace"><h2>Complete 430-Field Checklist</h2><p>Original catalog · 88 required, 324 conditional, 18 optional. Applicability and implementation are shown separately.</p>'+
  '<div class="checklist-controls"><button type="button" class="btn secondary" data-action="checklist-focused">Back to focused checklist</button>'+
  '<button type="button" class="btn secondary" data-action="checklist-download-mapping">Download implementation mapping</button></div>'+
  form("filter",'<div class="form-grid">'+field("Search field ID, description or name",txt("query","e.g. OPN-020",false,filters.query))+
   field("Section",select("section",sections.map(s=>[s,s==="ALL"?"All sections":s]),"",filters.section))+'</div>',"Filter Fields")+
  '<p>Showing '+list.length+' matching fields.</p><div class="table-scroll catalog-table"><table><thead><tr><th>ID / class</th><th>Definition</th><th>Entity</th><th>Type / unit</th><th>Mapping</th></tr></thead><tbody>'+
  show+'</tbody></table></div>'+notes+
  (earlier?'<h3>Recent catalog notes and legacy values</h3><div class="table-scroll"><table><thead><tr><th>Field</th><th>Scope</th><th>Value</th></tr></thead><tbody>'+earlier+'</tbody></table></div>':"")+'</div>';
}
root.SubterraChecklistView=Object.freeze({focused,catalog});
})(window);
