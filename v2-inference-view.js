/* Minimal engineering declarations and model results in the existing network workspace. */
(function(root){
"use strict";
function render(project,result,archive,candidateId,network,T){
 const {safe,human,field,txt,number,select,form}=T;
 const current=project.engineeringDeclarations?.at(-1);
 const next=current?{...current,revision:current.revision+1,date:""}:
  {schema:root.SubterraInference.DECLARATION,id:"",revision:1,author:"",date:"",source:"",scopes:[],bounds:[]};
 const editor=form("engineering-declaration",field("Versioned engineering declaration JSON",
  '<textarea name="declaration" rows="12" spellcheck="false" required>'+safe(JSON.stringify(next,null,2))+'</textarea>'),
  "Record engineering declaration");
 const observed=network.observations.filter(p=>["FIELD_OBSERVED","SIMULATED"].includes(p.sourceClass)&&p.evidenceRef);
 const observationChoices=[["","Choose a compatible observation"],...observed.map(p=>[
  p.observationId,p.assetId+" · "+human(p.pointDefinition)+" · "+p.observationId])];
 const boundForm=current&&observed.length?'<details><summary>Document an observation bound</summary>'+
  form("engineering-bound",field("Observation for bound",select("observationId",observationChoices,"required"))+
   '<div class="form-grid">'+["X","Y","Z"].map(axis=>
    field(axis+" lower (m)",number(axis+"Low"))+field(axis+" upper (m)",number(axis+"High"))).join("")+'</div>'+
   field("Bound author",txt("author","Declaring engineer"))+field("Bound source and assumptions",txt("reference","Independent source and assumptions")),
   "Record bounded domain")+'</details>':"";
 const snapshots=project.engineeringAssessments??[];
 const history=snapshots.length?'<h3>Frozen engineering assessments</h3><ul>'+
  snapshots.map(s=>'<li><button class="btn secondary small" data-action="engineering-replay" data-id="'+safe(s.id)+'">Replay '+safe(s.id)+
   '</button> · revision '+s.declaration.revision+' · '+safe(s.resultHash.slice(0,12))+'</li>').join("")+'</ul>':"";
 const controls=archive?'<p data-engineering-archive>Frozen assessment '+safe(archive)+'</p>'+
  '<button type="button" class="btn secondary" data-action="engineering-live">View live engineering assessment</button>':
  '<details><summary>Project engineering declarations</summary>'+
  '<p>Enter the source port, receiving inventory, admitted route families, and each required or advisory criterion. Record closure and obligation separately.</p>'+
  editor+'</details>'+boundForm+
  (current?'<button type="button" class="btn secondary" data-action="engineering-freeze">Freeze engineering assessment</button>':"");
 const scopePanel=scope=>{
  const chosen=scope.candidates.find(c=>c.id===candidateId)??scope.candidates.find(c=>c.id===scope.inference.candidateId);
  const numbers=scope.candidates.map(c=>'<tr><td>'+safe(c.to.join(" / "))+'</td><td>'+safe(human(c.status))+'</td><td>'+
   safe(c.reasons.map(human).join(" · "))+'</td></tr>').join("");
  const rules=chosen?'<details open><summary>Selected route rules · '+safe(chosen.to.join(" / "))+'</summary>'+
   chosen.models.map(model=>'<h4>'+safe(human(model.family))+' · '+safe(human(model.status))+'</h4>'+
    (model.satisfaction.percent?'<p>Group satisfaction '+model.satisfaction.percent.map(n=>n.toFixed(1)).join("–")+'%.</p>':"")+
    '<div class="table-scroll"><table><thead><tr><th>Rule</th><th>Disposition</th><th>Residual or bounded value</th><th>Evidence and reason</th></tr></thead><tbody>'+
    model.rules.map(row=>'<tr><td>'+safe(row.rule_id)+' · '+safe(human(row.applicability))+'</td><td>'+
     safe(human(row.classification))+'</td><td>'+safe(row.admissible_interval?row.admissible_interval.map(n=>n.toPrecision(5)).join(" to "):
      row.residual??row.nominal_value??"Unknown")+' '+safe(row.value_units??"")+'</td><td>'+
     safe([...row.evidence_ids,...row.limits.map(human)].join(" · "))+'</td></tr>').join("")+'</tbody></table></div>'+
    (model.envelope?'<p>'+safe(human(model.envelope.reference))+' · '+safe(JSON.stringify(model.envelope.domain))+'</p>':"")).join("")+
   '</details>':"";
  const conclusions=scope.conclusions;
  const findPort=id=>scope.candidates.find(c=>c.id===id)?.to.join(" / ");
  const conditional=conclusions?.conditionalInference,conditions=conditional?.conditions;
  const assumptions=conditions?'<p>Conditional connection · '+safe(findPort(conditional.candidateId))+'</p>'+
   '<p>'+safe(human(conditions.regime))+' · closed receiving inventory · required occupancy · '+
   'witness '+safe(conditions.witnessFamilies.map(human).join(", "))+' · dependent scopes '+
   safe(conditions.involvedScopes.join(", "))+'</p>':"";
  const detail=conclusions?'<details><summary>Model assumptions, alternatives and verification</summary>'+
   assumptions+(conclusions.provisionalPriority?'<p>Bounded angular priority · '+safe(findPort(conclusions.provisionalPriority.candidateId))+'</p>':"")+
   (conclusions.designNoncompliance.length?'<ul>'+conclusions.designNoncompliance.map(item=>
    '<li>Design noncompliance · '+safe(findPort(item.candidateId))+' · '+safe(item.family)+' · '+safe(item.rule)+'</li>').join("")+'</ul>':"")+
   '<p>Unknown intermediate assets, buried alignment and installed alternatives outside the declared model remain possible.</p>'+
   '<p>Physical verification '+safe(human(conclusions.physicalVerification.status))+'. '+
   safe(conclusions.physicalVerification.recommendation??"")+'</p>'+
   (conditions?'<details><summary>Exact criteria and declaration provenance</summary><pre>'+
    safe(JSON.stringify(conditions,null,2))+'</pre></details>':"")+'</details>':"";
  const plan=scope.measurement;
  const action=plan?'<p>Next measurement · '+safe(plan.title)+' · '+safe(human(plan.status))+
   (plan.guaranteedReduction===0?' · guaranteed reduction 0 including inconclusive outcomes':"")+'</p>'+
   (plan.capture&&!archive?'<button type="button" class="btn secondary" data-action="engineering-capture" data-id="'+safe(scope.id)+
    '">Open recommended capture</button>':"")+
   (plan.review?.length?'<details><summary>Review possible follow-up observations</summary><ul>'+
    plan.review.map(item=>'<li>'+safe(item.receivingPort.join(" / "))+' · '+safe(item.observation)+'</li>').join("")+'</ul></details>':""):"";
  return '<section data-engineering-scope="'+safe(scope.id)+'"><h3>'+safe(scope.source.join(" / "))+'</h3>'+
   '<p data-engineering-state><strong>'+safe(human(scope.inference.status))+'</strong> · '+scope.retainedCount+
   ' retained · '+scope.excludedCount+' model exclusions · '+scope.candidateCount+' named</p>'+
   (scope.unknownDestination?'<p>An unknown destination remains admissible.</p>':"")+
   '<p>Buried alignment and physical verification remain unresolved.</p>'+
   (numbers?'<div class="table-scroll"><table><thead><tr><th>Receiving port</th><th>Model status</th><th>Reasons</th></tr></thead><tbody>'+
    numbers+'</tbody></table></div>':"")+detail+rules+action+'</section>';
 };
 return '<section class="block" data-engineering-panel><h2>Engineering inference</h2>'+
  (!current?'<p>Record the model and bounded evidence for a scoped comparison.</p>':"")+
  controls+(result?'<p>Declaration revision '+result.declaration.revision+' · exact assignments '+
   safe(result.search.count??"unresolved")+' · '+safe(human(result.search.status))+'</p>'+
   (result.search.audit?'<p data-engineering-search>'+result.search.originalPhysicalEdges+' enumerated physical edges · '+
    result.search.audit.matchingEdgeCount+' edges submitted to exact matching · '+result.search.audit.visitedNodes+' states visited.'+
    (result.search.reasons.length?' '+safe(result.search.reasons.map(human).join(" · ")):"")+'</p>':"")+
   result.scopes.map(scopePanel).join(""):"")+history+'</section>';
}
root.SubterraInferenceView=Object.freeze({render});
})(window);
