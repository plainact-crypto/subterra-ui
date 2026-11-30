/* TASK 05 analytical recommendation fixtures. They are not field validation. */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {execFileSync}=require("node:child_process");
const {frame,metric}=require("./survey-fixtures.cjs");
const root=path.resolve(__dirname,".."),read=file=>fs.readFileSync(path.join(root,file),"utf8");
const window={};
for(const file of ["v2-integrity.js","v2-survey.js","v2-network.js","v2-geometry.js","v2-engine.js","v2-checklist.js","v2-uncertainty.js","v2-measurements.js"])
 new Function("window",read(file))(window);
const {SubterraV2:E,SubterraChecklist:C,SubterraMeasurements:P}=window;
const FIELD={...metric,sourceClass:"FIELD_OBSERVED",method:"TOTAL_STATION",evidenceRef:"SYNTHETIC-ANALYTICAL-FIXTURE"};
const test=(id,title,run)=>{run();console.log("PASS AT-05-"+id+" — "+title);};
const port=(a,o="P")=>JSON.stringify(["PORT",a,o]);
const candidate=(a,b)=>JSON.stringify(["PORT_HYPOTHESIS",port(a),port(b)]);
const ab=candidate("A","B"),select={candidateId:ab};
const context=(scope=select,search)=>({...scope,search,measurementPlanning:true});
function project({ports=[],bInvert=null,aInvert=null,third=false,confirm=true}={}){
 let p=E.project({name:"Task 05 analytical fixture",frame,targetXY:.03,targetZ:.025});
 for(const [id,x,y] of [["A",0,0],["B",3,4],...(third?[["C",7,1]]:[])]){
  p=E.addManhole(p,{...FIELD,id,observationId:"cover-"+id,x,y,z:103});
  for(const oid of ports)p=E.addOpening(p,id,{...FIELD,id:oid,role:id==="A"?"OUTLET":"INLET"});
  if(ports.length)p=E.inventory(p,id,true);
 }
 p=E.setSurfaceSurveyComplete(E.setPair(p,"A","B"),confirm);
 for(const [a,x,y,z] of [["A",0,0,aInvert],["B",3,4,bInvert]])
  if(z!=null)p=point(p,a,"PIPE_INVERT",x,y,z,{sigmaZ:a==="A"?.03:.04});
 return p;
}
function point(p,asset,kind,x,y,z,extra={}){
 return E.addPoint(p,{...FIELD,kind,manholeId:asset,openingId:kind==="GROUND_SURFACE_POINT"?null:"P",x,y,z,...extra});
}
const plan=(p,selection=select,extra={})=>P.assess(p,{selection,...extra});
const byKind=(r,kind,asset)=>r.actions.find(a=>a.kind===kind&&(!asset||a.targets.some(t=>t.assetId===asset)));
const task=(p,kind,scope=select)=>C.assess(p,context(scope)).rows.find(t=>t.kind===kind);
const near=(actual,expected)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-12);
const capture=(p,a,raw)=>C.capture(p,context(a.capture.selection),a.capture.taskId,{...FIELD,...raw});
const declarations={independenceRef:"Analytical independently surveyed residuals"};
const fieldScope=p=>E.assessNetwork(p).candidates.find(c=>c.id===ab).edgeId;
const report=(p,type="REVIEW")=>E.reviewEvidence(p,{evidenceSourceId:p.evidence.at(-1).id,reviewerId:"TEST-DIFFERENT-REVIEWER",reviewRef:"TEST-REVIEW",action:type});
const branched=()=>project({ports:["P","Q"],aInvert:100,bInvert:99.5});

test("01","cover-only projects recommend visible survey, completion and scoped opening inventories",()=>{
 const before=plan(project({confirm:false}),{});
 assert.equal(byKind(before,"COVER_ENTRY").kind,"COVER_ENTRY");
 assert.equal(byKind(before,"SURVEY_INVENTORY").status,"READY");
 const after=plan(project(),{});
 assert.deepEqual(after.actions.filter(a=>a.kind==="OPENING_INVENTORY").map(a=>a.targets[0].assetId),["A","B"]);
 assert.ok(after.actions.every(a=>a.kind!=="PIPE_INVERT"));
});
test("02","invert, axis and co-located ground actions name their calculation and prerequisites",()=>{
 const p=project({ports:["P"],aInvert:100});
 const r=plan(p);
 assert.match(byKind(r,"PIPE_INVERT","B").benefit.description,/signed fall and gradient/);
 const axis=byKind(r,"PIPE_AXIS_POINT","A");
 assert.equal(axis.status,"BLOCKED");
 assert.match(axis.benefit.description,/outward bearing/);
 assert.ok(axis.prerequisites.some(x=>x.id==="DISTINCT_OPENING_ORIGIN"&&x.status==="MISSING"));
 const ground=byKind(r,"GROUND_SURFACE_POINT","A");
 assert.deepEqual([ground.exactXY.x,ground.exactXY.y],[0,0]);
 assert.match(ground.benefit.description,/co-located depth/);
 assert.equal(byKind(r,"GROUND_WAITING_FOR_TARGET","B").status,"BLOCKED");
});
test("03","eligible evidence suppresses duplicate acquisition and co-located requests merge",()=>{
 let p=project({ports:["P"],aInvert:100,bInvert:99.5});
 p=point(p,"A","OPENING_CENTER",0,0,100.2);
 p=point(p,"A","PIPE_AXIS_POINT",.6,.8,100.1);
 p=point(p,"A","GROUND_SURFACE_POINT",0,0,103);
 const result=plan(p);
 for(const kind of ["PIPE_INVERT","OPENING_CENTER","PIPE_AXIS_POINT","GROUND_SURFACE_POINT"])
  assert.equal(byKind(result,kind,"A"),undefined);
 const reverse=plan(p,{candidateId:candidate("B","A")});
 assert.equal(byKind(result,"DIRECT_SPAN").id,byKind(reverse,"DIRECT_SPAN").id);
 let sameStation=project({ports:["P"],aInvert:100});
 sameStation=point(sameStation,"B","PIPE_INVERT",0,0,99.5);
 const ground=plan(sameStation).actions.filter(a=>a.kind==="GROUND_SURFACE_POINT");
 assert.equal(ground.length,1);assert.equal(ground[0].targets.length,2);
});
test("04","conflicts and blocking prerequisites lead without promoting access-restricted work",()=>{
 let p=project({ports:["P"],aInvert:100,bInvert:99.5});
 p=point(p,"B","PIPE_INVERT",3,4,98,{sigmaZ:.04});
 const r=plan(p);
 const conflict=byKind(r,"PIPE_INVERT","B");
 assert.equal(conflict.group,"A");
 assert.match(conflict.title,/Reconcile/);
 assert.equal(conflict.capture.mode,"correct");
 assert.equal(r.candidate.support,"CONFLICTING_EVIDENCE");
 assert.equal(r.candidate.geometry.signedInvertFallM,null);
 assert.equal(r.candidate.geometry.signedGradientPercent,null);
 assert.equal(r.candidate.preference.status,"ABSTAIN");
 assert.ok(r.actions.findIndex(a=>a.id===conflict.id)<r.actions.findIndex(a=>a.group==="C"));
});
test("05","actual seven-match set partitions into two and five with minimum conclusive reduction two",()=>{
 const p=branched(),action=byKind(plan(p),"DIRECT_SPAN");
 assert.equal(action.status,"READY");
 assert.equal(E.assessNetwork(p).search.hypothesisCount,7);
 const value=action.benefit.matching;
 assert.equal(value.totalHypotheses,7);
 assert.deepEqual(value.conclusive.map(o=>[o.outcome,o.remainingHypotheses,o.reduction]),[
  ["DOCUMENTED_PRESENT",2,5],["DOCUMENTED_EXCLUDED",5,2]
 ]);
 assert.equal(value.minimumConclusiveReduction,2);
 assert.equal(value.probability,null);
 assert.equal(byKind(plan(p),"PIPE_AXIS_POINT","A").benefit.matching,null);
});
test("06","inconclusive documentary capture yields no constraint or guaranteed reduction",()=>{
 let p=branched(),action=byKind(plan(p),"DIRECT_SPAN");
 const inconclusive=action.benefit.matching.inconclusive;
 assert.equal(inconclusive.guaranteedReduction,0);
 assert.equal(inconclusive.remainingHypotheses,7);
 p=capture(p,action,{finding:"INCONCLUSIVE",ref:"TEST-INCONCLUSIVE",originatorId:"TEST-SOURCE"});
 assert.equal(E.assessNetwork(p).search.hypothesisCount,7);
 assert.equal(p.evidence.at(-1).type,"DIRECT_SPAN_INCONCLUSIVE");
 for(const [finding,expected] of [["ABSENT",5],["PRESENT",2]]){
  let revised=capture(p,byKind(plan(p),"DIRECT_SPAN"),{finding,ref:"TEST-"+finding,originatorId:"TEST-SOURCE"});
  assert.equal(E.assessNetwork(revised).search.hypothesisCount,7);
  assert.equal(byKind(plan(revised),"DIRECT_SPAN").status,"BLOCKED");
  assert.equal(byKind(plan(revised),"REVIEW").group,"A");
  revised=report(revised);
  assert.equal(E.assessNetwork(revised).search.hypothesisCount,expected);
  assert.equal(byKind(plan(revised),"DIRECT_SPAN"),undefined);
  if(finding==="PRESENT")assert.equal(plan(revised).candidate.preference.status,"CONDITIONALLY_PREFERRED_IN_MODELED_SCOPE");
  assert.equal(byKind(plan(report(revised,"REVOKE")),"DIRECT_SPAN").status,"READY");
 }
});
test("07","incomplete enumeration withholds exact global counts and reduction",()=>{
 const action=byKind(plan(branched(),select,{search:{searchNodes:2}}),"DIRECT_SPAN");
 assert.equal(action.benefit.matching.status,"WITHHELD");
 assert.equal(action.benefit.matching.totalHypotheses,null);
 assert.equal(action.benefit.matching.minimumConclusiveReduction,null);
 assert.deepEqual(action.benefit.matching.conclusive,[]);
 assert.equal(action.benefit.matching.inconclusive.guaranteedReduction,0);
});
test("08","unknown effort and cost stay null; declared comparable value uses only positive person-minutes",()=>{
 const p=branched(),action=byKind(plan(p),"DIRECT_SPAN");
 assert.deepEqual(action.effort,{personMinutes:null,crewSize:null,crewRequirements:null,cost:null,reference:null});
 assert.equal(action.benefitPerPersonMinute,null);
 const declared=P.setEffort(p,action.id,{personMinutes:40,crewSize:2,crewRequirements:"Existing documentary review team",
  cost:{amount:12,currency:"USD"},reference:"Analytical declaration, not an estimate of field productivity"});
 const result=byKind(plan(declared),"DIRECT_SPAN");
 near(result.benefitPerPersonMinute,.05);
 assert.deepEqual(result.effort.cost,{amount:12,currency:"USD"});
 assert.equal(byKind(plan(declared,select,{search:{searchNodes:2}}),"DIRECT_SPAN").benefitPerPersonMinute,null);
 assert.equal(byKind(plan(P.setEffort(p,action.id,{personMinutes:0,reference:"Analytical zero"})),"DIRECT_SPAN").benefitPerPersonMinute,null);
});
test("09","inaccessible observations lack executable capture, also for the reverse view of the same edge",()=>{
 let p=project({ports:["P"],aInvert:100,bInvert:99.5});
 const open={assetId:"A",openingId:"P"};
 p=C.setDecision(p,context(open),task(p,"OPENING_CENTER",open).id,"NOT_ACCESSIBLE","Unsafe from permitted position");
 const restricted=byKind(plan(p),"OPENING_CENTER","A");
 assert.equal(restricted.status,"RESTRICTED");assert.equal(restricted.capture,null);
 p=C.setDecision(p,context(),task(p,"DIRECT_SPAN").id,"NOT_ACCESSIBLE","Document acquisition unavailable");
 const d=byKind(plan(p,{candidateId:candidate("B","A")}),"DIRECT_SPAN");
 assert.equal(d.status,"RESTRICTED");assert.equal(d.capture,null);
});
test("10","trace escalation needs suitability, availability, scoped authorization and an unresolved question",()=>{
 let p=branched(),action=byKind(plan(p),"TRACE");
 assert.equal(action.capture,null);
 assert.ok(action.prerequisites.some(t=>t.id==="EQUIPMENT_AVAILABLE"&&t.status==="MISSING"));
 p=C.setMethods(p,["SONDE"]);
 assert.equal(byKind(plan(p),"TRACE").capture,null);
 assert.throws(()=>P.setTraceAuthorization(p,{edgeId:fieldScope(p),method:"SONDE",suitabilityRef:"TEST"}),/authorization/);
 p=P.setTraceAuthorization(p,{edgeId:fieldScope(p),method:"SONDE",suitabilityRef:"SYNTHETIC SUITABILITY",authorizationRef:"SYNTHETIC NON-ENTRY AUTHORIZATION"});
 action=byKind(plan(p),"TRACE");
 assert.equal(action.status,"READY");
 assert.deepEqual(action.trace.qualifyingMethods,["SONDE"]);
 assert.ok(action.prerequisites.some(t=>t.id==="UNRESOLVED_AND_ADMISSIBLE_QUESTION"&&t.status==="SATISFIED"));
 assert.equal(byKind(plan(C.setMethods(p,[])),"TRACE").status,"BLOCKED");
 const disputed=point(p,"B","PIPE_INVERT",3,4,97,{sigmaZ:.04});
 assert.equal(byKind(plan(disputed),"TRACE").status,"BLOCKED");
});
test("11","checklist capture retires satisfied work and updates geometry, uncertainty and explanations",()=>{
 let p=project({ports:["P"],aInvert:100});
 const before=plan(p,select,{declarations}),measure=byKind(before,"PIPE_INVERT","B");
 assert.equal(before.candidate.geometry.signedInvertFallM,null);
 p=capture(p,measure,{x:3,y:4,z:99.5,sigmaZ:.04});
 const after=plan(p,select,{declarations});
 assert.equal(after.candidate.geometry.signedInvertFallM,.5);
 near(after.candidate.uncertainty.fallStandardM,.05);
 assert.equal(byKind(after,"PIPE_INVERT","B"),undefined);
 assert.ok(P.changes(before,after).some(c=>c.id===measure.id&&c.state==="SATISFIED"));
 assert.ok(byKind(after,"GROUND_SURFACE_POINT","B"));
 const metadata=byKind(after,"DOCUMENT_POINT_UNCERTAINTY","B");
 const id=metadata.capture.observationId;
 const original=p.points.find(pt=>pt.observationId===id);
 p=capture(p,metadata,{documentUncertainty:true,sourceObservationId:id,sigmaXY:.12,correctionReason:"Source survey confidence report"});
 assert.deepEqual(p.points.at(-1).raw,original.raw);
 assert.ok(p.points.some(pt=>pt.observationId===id));
 assert.deepEqual(p.points.at(-1).checklistCorrection.supersedes,[id]);
});
test("12","same-group measurements retain ties or incomparability and compete on measured axes only where justified",()=>{
 let p=project({ports:["P"],aInvert:100,bInvert:99.5,third:true});
 p=point(p,"A","OPENING_CENTER",0,0,100.2);
 const r=plan(p);
 assert.equal(r.ordering,"GROUP_PRIORITY_WITH_NO_WITHIN_GROUP_SUPERIORITY");
 const axis=byKind(r,"PIPE_AXIS_POINT","A");
 assert.equal(axis.group,"B");assert.ok(axis.benefit.axisAlternatives.length);
 assert.equal(axis.benefit.matching,null);assert.equal(axis.benefitPerPersonMinute,null);
 assert.ok(r.candidate.alternatives.some(a=>a.endpoints.some(e=>e.assetId==="C")));
 assert.equal(r.candidate.preference.status,"ABSTAIN");
});
test("13","reordered equivalent inputs and project JSON replay retain stable recommendations and history",()=>{
 let p=branched();
 p=P.setEffort(p,byKind(plan(p),"DIRECT_SPAN").id,{personMinutes:25,reference:"Analytical effort declaration"});
 p=P.setTraceAuthorization(C.setMethods(p,["SONDE"]),{edgeId:fieldScope(p),method:"SONDE",suitabilityRef:"TEST-SUIT",authorizationRef:"TEST-AUTH"});
 p=E.saveUncertaintyAssessment(p,{geometry:{candidateId:ab},declarations});
 const reordered={...p,manholes:p.manholes.slice().reverse().map(m=>({...m,openings:[...m.openings].reverse()})),points:p.points.slice().reverse()};
 const raw={selection:select,declarations};
 assert.deepEqual(P.assess(p,raw),P.assess(reordered,raw));
 const first=P.freeze(p,raw,true);
 assert.equal(first.measurementAssessments.length,1);
 assert.equal(P.freeze(first,raw,true),first);
 const saved=P.freeze(P.freeze(p,raw),raw),restored=E.importProject(JSON.parse(JSON.stringify(saved)));
 assert.deepEqual(restored.measurementAssessments,saved.measurementAssessments);
 assert.deepEqual(restored.uncertaintyAssessments,p.uncertaintyAssessments);
 assert.deepEqual(P.replay(restored.measurementAssessments[0]),P.assess(p,raw));
 const bad=structuredClone(saved);bad.measurementAssessments[0].result.actions[0].status="INVALID";
 assert.throws(()=>E.importProject(bad),/integrity/);
});
test("14","prior deterministic checks and original dataset digests remain valid",()=>{
 const output=execFileSync(process.execPath,["tests/test-task-04.js"],{cwd:root,encoding:"utf8"});
 assert.equal([...output.matchAll(/^PASS AT-04-/gm)].length,19);
 assert.match(output,/PASS AT-04-20/);
});
