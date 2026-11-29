/* Compact TASK 05 panel within the focused field checklist. */
(function(root){
"use strict";
const fmt=value=>Number.isFinite(value)?String(Number(value.toFixed(4))):"Unknown";
const metres=value=>Number.isFinite(value)?fmt(value)+" m":"Unknown";
const portLabel=end=>end.assetId+(end.portId?" / "+JSON.parse(end.portId)[2]:"");
const targetText=(action,T)=>{
 const {safe}=T;
 const targets=action.candidateEndpoints.length?action.candidateEndpoints.map(portLabel).join(" ↔ "):
  action.targets.map(t=>t.assetId?t.assetId+(t.openingId?" / "+t.openingId:""):"Project survey").join(" · ");
 const xy=action.exactXY;
 return safe(targets)+(xy?' · '+safe([xy.x,xy.y].join(", "))+' m in '+safe(xy.frame?.id??"the compatible frame"):"");
};
function branchCounts(result,T){
 if(!result)return "";
 const {safe,human}=T;
 if(result.status!=="EXACT_MODELED_COUNTS")
  return '<p class="measurement-calculation" data-measurement-counts>Exact reduction withheld. A complete feasible matching set is required. Inconclusive evidence gives no guaranteed reduction.</p>';
 const list=result.conclusive.map(item=>'<li>'+safe(human(item.outcome))+' · '+(item.feasible?
  item.remainingHypotheses+' remain, '+item.reduction+' removed':"No feasible modeled branch")+'</li>').join("");
 return '<div class="measurement-calculation" data-measurement-counts><strong>'+result.totalHypotheses+
  ' feasible modeled matchings · minimum conclusive reduction '+result.minimumConclusiveReduction+'</strong><ul>'+list+
  '<li>Inconclusive · '+result.inconclusive.remainingHypotheses+' remain, zero guaranteed reduction</li></ul>'+
  '<small>These are modeled counts. Connection probability is unestablished.</small></div>';
}
function effortForm(action,T){
 const {safe,field,txt,number,form}=T,e=action.effort;
 const hidden='<input type="hidden" name="actionId" value="'+safe(action.id)+'">';
 return '<details><summary>Declare effort or cost</summary>'+form("measurement-effort",hidden+'<div class="form-grid">'+
  field("Person-minutes",number("personMinutes","Unknown if blank",false,"any",e.personMinutes??""))+
  field("Crew size",number("crewSize","Unknown if blank",false,"1",e.crewSize??""))+
  field("Crew requirements",txt("crewRequirements","Optional",false,e.crewRequirements??""))+
  field("Incremental cost",number("incrementalCost","Unknown if blank",false,"any",e.cost?.amount??""))+
  field("Currency",txt("currency","Three-letter code",false,e.cost?.currency??""))+
  field("Supporting declaration reference",txt("reference","Required",true,e.reference??""))+'</div>',"Save Declared Effort")+'</details>';
}
function traceForm(action,T){
 const {safe,field,txt,select,form}=T,edge=action.trace?.edgeId;
 if(!edge)return "";
 const hidden='<input type="hidden" name="actionId" value="'+safe(action.id)+'">';
 return '<details><summary>Declare trace suitability and non-entry authorization</summary>'+form("measurement-trace",hidden+'<div class="form-grid">'+
  field("Instrument method",select("method",Object.keys(root.SubterraChecklist.METHODS).map(m=>[m,m])))+
  field("Suitability evidence reference",txt("suitabilityRef"))+
  field("Scoped non-entry authorization reference",txt("authorizationRef"))+'</div>',"Save Trace Prerequisites")+'</details>';
}
function row(action,archived,T){
 const {safe,human}=T,e=action.effort;
 const label=action.capture?.type==="SURVEY"?"Open Survey Controls":action.capture?.type==="UNCERTAINTY"?"Open Uncertainty Inputs":"Open Recommended Capture";
 const allowed=action.status==="READY"&&action.capture&&!archived;
 const references=action.evidenceReferences.map(r=>r.reference?r.id+" · "+r.reference:r.id).join(" | ");
 const effort=(e.personMinutes==null?"Time unknown":fmt(e.personMinutes)+" person-min")+
  (e.crewSize==null?" · Crew size unknown":" · Crew "+e.crewSize)+(e.crewRequirements?" · "+e.crewRequirements:"")+
  (e.cost==null?" · Cost unknown":" · "+fmt(e.cost.amount)+" "+e.cost.currency);
 const rate=action.benefitPerPersonMinute;
 const blockers=action.prerequisites.filter(p=>["MISSING","RESTRICTED"].includes(p.status));
 const prerequisites=action.prerequisites.length?'<details><summary>Prerequisites and evidence</summary><ul>'+
  action.prerequisites.map(p=>'<li>'+safe(human(p.status))+' · '+safe(p.detail)+'</li>').join("")+'</ul>'+
  (references?'<p>Linked records · '+safe(references)+'</p>':"")+'</details>':
  references?'<small>Linked records · '+safe(references)+'</small>':"";
 return '<article class="measurement-row" data-measurement-kind="'+safe(action.kind)+'" data-measurement-status="'+safe(action.status)+'">'+
  '<header><h4>'+safe(action.title)+'</h4><span>'+safe(human(action.status))+'</span></header>'+
  '<p class="measurement-target">'+targetText(action,T)+'</p><p>'+safe(action.reason)+'</p><p><strong>Expected benefit</strong> '+
  safe(action.benefit.description)+'</p><p><strong>Method</strong> '+safe(action.method)+'</p>'+
  (action.benefit.axisAlternatives.length?'<small>Modeled alternatives have different nominal bearings at this same port. Any comparison depends on a measured outward axis.</small>':"")+
  branchCounts(action.benefit.matching,T)+
  '<div class="measurement-effort">'+safe(effort)+(e.reference?' · '+safe(e.reference):"")+
  (rate!=null?'<small>'+safe(fmt(rate))+' modeled matchings removed per declared person-minute, conditional on a conclusive finding.</small>':"")+'</div>'+
  (blockers.length?'<p><strong>Before capture</strong> '+safe(blockers[0].detail)+'</p>':"")+
  prerequisites+'<small>'+safe(action.limitations.join(" "))+'</small>'+
  (allowed?'<button type="button" class="btn btn-primary small" data-action="measurement-capture" data-id="'+safe(action.id)+'">'+label+'</button>':"")+
  (!archived?effortForm(action,T)+traceForm(action,T):"")+'</article>';
}
function summary(item,T){
 const {safe,human}=T;
 if(!item.id)return "";
 const status=item.preference.status==="CONDITIONALLY_PREFERRED_IN_MODELED_SCOPE"?
  "Conditionally preferred by a reviewed direct-span constraint: "+item.preference.evidenceReferences.join(", "):
  "Physical route selection remains unresolved.";
 const competition=human(item.competition);
 return '<div class="measurement-summary"><strong>'+safe(item.endpoints.map(portLabel).join(" ↔ "))+'</strong>'+
  '<span>Plan chord '+safe(metres(item.geometry.planChordM))+'</span><span data-measurement-fall>Signed fall '+safe(metres(item.geometry.signedInvertFallM))+
  (item.geometry.invertStatus==="CONFLICTING"?' · reconcile invert observations':'')+'</span>'+
  '<span>Fall standard uncertainty '+safe(metres(item.uncertainty.fallStandardM))+'</span><span>'+safe(human(item.support))+'</span>'+
  '<p>'+safe(status)+' '+safe(competition.charAt(0).toUpperCase()+competition.slice(1))+'. Measurement priorities do not establish physical continuity.</p></div>'+
  (item.alternatives.length?'<details><summary>Candidate alternatives · '+item.alternatives.length+'</summary><ul>'+
   item.alternatives.slice(0,16).map(a=>'<li>'+safe(a.endpoints.map(portLabel).join(" ↔ "))+' · '+safe(human(a.status))+
    ' · '+safe(human(a.documentaryStatus))+' · '+safe(human(a.feasibility))+' · material '+safe(human(a.material))+
    ' · diameter '+safe(human(a.diameter))+' · '+a.traceReviewedIds.length+' reviewed trace point(s)</li>').join("")+'</ul>'+
   (item.alternatives.length>16?'<p>Showing 16 in stable order. The frozen assessment retains the full evaluated set.</p>':'')+'</details>':"");
}
function render(project,session,T){
 const {safe,human}=T;
 const history=(project.measurementAssessments??[]).map(item=>'<button class="btn secondary small" type="button" data-action="load-measurements" data-id="'+safe(item.id)+'">'+safe(item.id)+'</button>').join(" ");
 const result=session?.result,archived=session?.archive??null;
 let content="";
 if(result){
  const grouped=Object.entries(result.groups).filter(([id])=>result.actions.some(a=>a.group===id));
  const sections=grouped.map(([id,label],index)=>{
   const items=result.actions.filter(a=>a.group===id);
   return '<details class="measurement-group" data-measurement-group="'+id+'" '+(index===0?"open":"")+
    '><summary><strong>'+id+' · '+safe(label)+'</strong><span>'+items.length+'</span></summary>'+
    '<div class="measurement-grid">'+items.map(a=>row(a,archived,T)).join("")+'</div></details>';
  }).join("");
  const changes=session.changes??[];
  content=(archived?'<p>Frozen assessment '+safe(archived)+'.</p>':"")+
   (result.simulation?'<p class="caution">Simulation. The measurements and modeled counts are illustrative.</p>':"")+summary(result.candidate,T)+
   (result.analysisIssue?'<p class="caution">'+safe(result.analysisIssue)+'</p>':"")+
   (changes.length?'<details class="measurement-changes" open><summary>Recommendation changes · '+changes.length+'</summary><ul>'+
    changes.slice(0,12).map(c=>'<li data-measurement-change="'+safe(c.state)+'"><strong>'+safe(c.title)+'</strong> · '+safe(human(c.state))+' · '+safe(c.reason)+'</li>').join("")+
    '</ul></details>':"")+
   '<p>Groups express engineering priority. Items within a group are tied or incomparable.</p>'+
   (sections||'<p>Current evidence closes the applicable measurement requests for this scope.</p>')+
   (!archived?'<button class="btn secondary" type="button" data-action="freeze-measurements">Freeze Measurement Assessment</button>':"");
 }
 return '<section class="measurement-panel" data-measurement-panel><h3>Recommended Next Measurements</h3>'+
  '<p>Assess current evidence, open a scoped capture, then review the updated measurements and limitations.</p>'+
  '<button class="btn btn-primary" type="button" data-action="assess-measurements">'+(result?"Reassess Next Measurements":"Assess Next Measurements")+'</button>'+
  (history?'<div class="measurement-history"><strong>Frozen assessments</strong> '+history+'</div>':'')+content+'</section>';
}
root.SubterraMeasurementsView=Object.freeze({render});
})(window);
