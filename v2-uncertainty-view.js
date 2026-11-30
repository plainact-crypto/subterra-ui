/* Compact TASK 04 review in the existing candidate and geometry views. */
(function(root){
"use strict";
const fmt=(value,places=3)=>Number.isFinite(value)?value.toFixed(places):"Unknown";
const metrics=[
 ["planChord","Plan chord","m"],["spatialChord","Spatial chord","m"],["bearing","Bearing","°"],
 ["invertFall","Signed invert fall","m"],["gradient","Signed gradient","percentage points"]
];
function form(geometry,report,draft,T){
 const {safe,field,txt,number,select,dataForm}=T;
 const supplied=draft??report?.declarations??{};
 const {crossBlocks=[],sharedComponents=[],sectionDimensions=[],discrepancy=null}=supplied;
 const extra={...(crossBlocks.length?{crossBlocks}:{}),...(sharedComponents.length?{sharedComponents}:{}),
  ...(sectionDimensions.length?{sectionDimensions}:{}),...(discrepancy?{discrepancy}:{})};
 const controls='<div class="form-grid">'+
  field("Independent residual inputs reference",txt("independence","Blank leaves cross-observation covariance unknown",false,supplied.independenceRef??""))+
  field("Horizontal isotropy reference",txt("isotropy","Blank preserves radial uncertainty without splitting axes",false,supplied.isotropyRef??""))+
  field("Horizontal / vertical independence reference",txt("axisIndependence","Optional within-observation assumption",false,supplied.axisIndependenceRef??""))+
  field("Joint normal measurement model reference",txt("jointNormal","Optional for conditional 95% horizontal ellipses",false,supplied.jointNormalRef??""))+
  field("Scalar coverage factor k",number("coverageFactor","",true,"any",supplied.coverageFactor??2))+
  field("Acquisition round label",select("acquisitionRound",[["","Unspecified"],...["R0","R1","R2","R3"].map(r=>[r,r])],
   "",report?.acquisitionRound??""))+
  '</div><details class="task04-advanced"><summary>Covariance and discrepancy declarations</summary>'+
  '<p>Use documented observation IDs and JSON keys <code>crossBlocks</code>, <code>sharedComponents</code>, <code>sectionDimensions</code>, and <code>discrepancy</code>. '+
  'Use total marginal variances. Unknown block entries can be entered as null.</p>'+
  field("Additional uncertainty declarations (JSON)",'<textarea name="advanced" rows="6" spellcheck="false" placeholder="{}">'+
    safe(Object.keys(extra).length?JSON.stringify(extra,null,2):"")+'</textarea>')+'</details>';
 const selected='<input type="hidden" name="geometry" value="'+safe(JSON.stringify(geometry))+'">';
 return dataForm("uncertainty",selected+controls,"Calculate Evidence and Uncertainty");
}
function table(headings,rows){
 return '<div class="table-scroll"><table><thead><tr>'+headings.map(h=>'<th>'+h+'</th>').join("")+
  '</tr></thead><tbody>'+rows+'</tbody></table></div>';
}
function conditionalEllipse(ellipse,angle,T){
 if(!ellipse)return "";
 const {safe}=T,ratio=ellipse.semiminorM/ellipse.semimajorM;
 return '<svg class="task04-ellipse" viewBox="0 0 164 105" role="img" aria-label="'+
  safe("Conditional 95% measurement ellipse. Semiaxes "+fmt(ellipse.semimajorM)+" and "+fmt(ellipse.semiminorM)+" metres.")+'">'+
  '<path d="M20 54 H153 M82 98 V6" fill="none" stroke="#8aa3b2"/>'+
  '<ellipse cx="82" cy="54" rx="38" ry="'+safe(38*ratio)+'" transform="rotate('+safe(-(angle??0))+' 82 54)"/>'+
  '<text x="145" y="69">E</text><text x="90" y="15">N</text></svg>';
}
function positionRow(end,T,observed=false){
 const {safe,human}=T, point=observed?end.observedAnchor.position:end.assessmentPosition,region=point.region;
 const shape=region?.ellipse95?conditionalEllipse(region.ellipse95,region.orientationDegFromEast,T)+
  '<small>Conditional 95% measurement semiaxes '+safe(fmt(region.ellipse95.semimajorM))+' × '+safe(fmt(region.ellipse95.semiminorM))+' m</small>':
  region?'<small>'+safe(human(region.status))+' covariance · principal variances '+
   region.eigenvaluesM2.map(v=>safe(fmt(v,5))).join(" / ")+' m²</small>':
  '<small>'+safe(human(point.horizontalCovarianceReason))+'</small>';
 const one=value=>Number.isFinite(value)?fmt(value)+" m":"Unknown";
 return '<tr><td>'+safe(end.assetId)+(observed?'<small>Observed '+safe(human(end.observedAnchor.definition))+'</small>':"")+
  '</td><td>'+safe(one(point.horizontalRadialStandardM))+'</td><td>'+
  safe(one(point.elevation.standard))+'</td><td>'+shape+'</td></tr>';
}
function breakdown(result,T){
 const {safe}=T;
 const rows=result.requirements.map(r=>'<tr><td>'+safe(r.name)+'<small>'+safe(r.rationale)+'</small></td><td>'+r.weight+'</td><td>'+
  (r.applicable?r.satisfiedCount+' of '+r.requiredCount:'Excluded')+'</td><td>'+safe(r.exclusion??
  r.slots.map(slot=>slot.label+" · "+(slot.satisfied?slot.recordIds.join(", "):slot.missing)).join(" | "))+'</td></tr>').join("");
 return '<details><summary>Coverage breakdown</summary>'+
  table(["Requirement","Weight","Satisfied","Records and missing requirements"],rows)+'</details>';
}
function alternatives(result,T){
 const {safe,human}=T;
 const labels=entry=>entry.endpoints.map(e=>e.assetId+(e.portId?" / "+JSON.parse(e.portId)[2]:"")).join(" ↔ ");
 const evidence=(summary)=>summary.material.value??"Unknown";
 if(!result.alternatives.length)return "";
 const rows=result.alternatives.slice(0,16).map(a=>'<tr><td>'+safe(labels(a))+'</td><td>'+safe(human(a.status))+'</td><td>'+
  safe(human(a.evidence.feasibility?.status??"UNRESOLVED"))+'</td><td>'+safe(human(a.evidence.documentaryStatus))+'</td><td>'+
  safe(evidence(a.evidence))+' / '+safe(a.evidence.diameter.value??"Unknown")+'</td><td>'+
  safe(a.directionComparison.map(d=>d.differenceDeg==null?"Incomparable":fmt(d.differenceDeg,1)+"°").join(" · ")||"Unknown")+'</td></tr>').join("");
 return '<details><summary>Competing hypotheses · '+result.alternatives.length+'</summary>'+
  '<p>Angular comparison uses the same measured outward axis at a shared port. Other evidence and matching feasibility remain separate.</p>'+
  table(["Candidate","Modeled inclusion","Feasibility","Documents","Material / diameter","Alternative minus selected residual"], rows)+
  (result.alternatives.length>16?'<p>Showing 16 alternatives. The frozen project export retains the evaluated set.</p>':'')+'</details>';
}
function values(report,T){
 const {safe,human}=T,U=report.measurementUncertainty,C=report.evidenceCoverage,S=report.connectivitySupport;
 const metricRows=metrics.map(([key,label,unit])=>{
  const item=U.metrics[key];
  return '<tr data-uncertainty-metric="'+safe(key)+'"><td>'+label+'<small>'+unit+'</small></td><td>'+safe(fmt(item.value))+'</td><td>'+
   safe(fmt(item.standard))+'</td><td>'+safe(item.interval?.map(v=>fmt(v)).join(" to ")??"Unknown")+'</td><td>'+
   safe(human(item.reason??item.status))+'</td></tr>';
 }).join("");
 const referenceRows=U.endpoints.flatMap(end=>Object.entries(end.referenceLevels).map(([name,level])=>
  '<tr><td>'+safe(end.assetId)+'</td><td>'+safe(human(name))+'</td><td>'+safe(fmt(level.elevation.standard))+
  '</td><td>'+safe(fmt(level.depth.standard))+'</td><td>'+safe(human(level.depth.reason??level.elevation.reason??"ESTABLISHED"))+'</td></tr>')).join("");
 const partial=U.conditionalProfile.length?'<details><summary>Fixed-fraction straight-span measurement uncertainty</summary><p>Coordinates describe the conditional scenario between endpoints.</p>'+
  table(["Fraction","Horizontal radial std (m)","Elevation std (m)","Sensitivity allowance H / Z (m)"],U.conditionalProfile.map(row=>
   '<tr><td>'+row.t+'</td><td>'+safe(fmt(row.position.horizontalRadialStandardM))+'</td><td>'+safe(fmt(row.position.elevation.standard))+'</td><td>'+
   safe(row.sensitivity?[fmt(row.sensitivity.horizontalEnvelopeM),fmt(row.sensitivity.verticalEnvelopeM)].join(" / "):"—")+'</td></tr>').join(""))+'</details>':"";
 return '<div class="task04-results"><div class="task04-dimensions">'+
  '<div><small>Evidence Coverage Index</small><strong data-uncertainty-coverage>'+safe(C.display.toFixed(1))+'%</strong><p>'+
  safe(C.scope==="SIMULATION_EVIDENCE_CONTEXT"?"Simulation evidence context.":"Applicable engineering evidence acquired.")+
  ' This index assigns no detection probability.</p></div>'+
  '<div><small>Engineering connectivity support</small><strong data-uncertainty-support>'+safe(human(S.state))+'</strong><p>'+
  safe(human(S.competitionStatus))+' · Connection probability unestablished.</p></div>'+
  '<div><small>Quantitative measurement uncertainty</small><strong data-uncertainty-gravity>'+safe(human(U.gravity.fall))+'</strong><p>'+
  'Geometric fall · hydraulic flow '+safe(human(S.hydraulicFlow.status))+'</p></div></div>'+
  '<p class="task04-limit" data-uncertainty-hidden><strong>Actual buried-route uncertainty is unestablished.</strong> Measurement uncertainty describes the observed or explicitly conditional geometry. This assessment grants no excavation clearance.</p>'+
  (S.conflicts.length?'<p class="caution" data-uncertainty-conflicts>'+safe(S.conflicts.map(human).join(" · "))+'</p>':'')+
  breakdown(C,T)+alternatives(S,T)+
  '<h4>Propagated quantities</h4><p>Expanded intervals use k = '+safe(U.coverageFactor)+'. Scalar interval probabilities are unassigned.</p>'+
  table(["Quantity","Nominal","Standard uncertainty","Expanded interval","Status"],metricRows)+
  '<details><summary>Endpoint positional uncertainty and regions</summary>'+
  table(["Asset","Horizontal radial std","Elevation std","Horizontal covariance region"],U.endpoints.map(e=>positionRow(e,T)+
   (e.observedAnchor&&e.assessmentPosition.elevation.value===null?positionRow(e,T,true):"")).join(""))+'</details>'+
  '<details><summary>Reference elevations and co-located depths</summary>'+table(["Asset","Physical reference","Elevation std (m)","Depth std (m)","Limitation"],referenceRows)+'</details>'+
  partial+
  (U.diagnostics.length?'<details open><summary>Input diagnostics</summary><ul>'+U.diagnostics.map(d=>
   '<li>'+safe(human(d.issue))+' · '+safe(d.observationIds.join(", "))+'</li>').join("")+'</ul></details>':'')+'</div>';
}
function render(project,geometry,current,draft,T){
 const {safe}=T;
 const history=(project.uncertaintyAssessments??[]).filter(record=>T.canonical(record.config.geometry)===T.canonical(geometry));
 return '<section class="task04-card" data-uncertainty-panel><h3>Evidence and uncertainty</h3>'+
  (current?.archiveId?'<p>Frozen assessment '+safe(current.archiveId)+'.</p>':'')+
  (current?values(current.result,T):'<p>Use the applicable evidence and documented measurement inputs for this candidate.</p>')+
  '<details '+(current?"":"open")+'><summary>Measurement assumptions and calculation</summary>'+form(geometry,current?.result,draft,T)+'</details>'+
  (current&&!current.archiveId?'<button type="button" class="btn secondary" data-action="freeze-uncertainty">Freeze Uncertainty Assessment</button>':'')+
  (history.length?'<div class="task04-history"><strong>Frozen assessments</strong> '+history.map(record=>
   '<button type="button" class="btn secondary small" data-action="load-uncertainty" data-id="'+safe(record.id)+'">'+safe(record.id)+'</button>').join(" ")+'</div>':'')+
  '</section>';
}
root.SubterraUncertaintyView=Object.freeze({render});
})(window);
