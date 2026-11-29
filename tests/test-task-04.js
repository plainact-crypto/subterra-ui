/* TASK 04 analytical fixtures. These values are synthetic and make no field accuracy claim. */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {execFileSync}=require("node:child_process");
const {frame,metric}=require("./survey-fixtures.cjs");
const root=path.resolve(__dirname,".."),read=file=>fs.readFileSync(path.join(root,file),"utf8");
const window={};
for(const file of ["v2-integrity.js","v2-survey.js","v2-network.js","v2-geometry.js","v2-engine.js","v2-checklist.js","v2-uncertainty.js"])
 new Function("window",read(file))(window);
const {SubterraV2:E,SubterraChecklist:C,SubterraGeometry:G,SubterraUncertainty:U}=window;
const FIELD={...metric,sourceClass:"FIELD_OBSERVED",method:"TOTAL_STATION",evidenceRef:"ANALYTICAL-TASK-04-FIXTURE"};
const INDEP={independenceRef:"Analytical independent residuals"};
const ISOTROPIC={...INDEP,isotropyRef:"Analytical isotropic horizontal components",axisIndependenceRef:"Analytical independent horizontal and vertical errors"};
const portId=(asset,id="P")=>JSON.stringify(["PORT",asset,id]);
const candidateId=JSON.stringify(["PORT_HYPOTHESIS",portId("A"),portId("B")]);
const geom={candidateId};
const test=(id,title,run)=>{run();console.log("PASS AT-04-"+id+" — "+title);};
const near=(value,expected,tol=1e-11)=>assert.ok(Number.isFinite(value)&&Math.abs(value-expected)<=tol,"Expected "+expected+" but got "+value);
function capture(p,id,kind,asset,x,y,z,raw={}){
 const noPort=kind==="GROUND_SURFACE_POINT"||kind==="CHAMBER_CENTER";
 return E.addPoint(p,{...FIELD,observationId:id,kind,manholeId:asset,openingId:noPort?null:"P",x,y,z,...raw});
}
function project({xy=[3,4],z=99.5,A={},B={},third=false}={}){
 let p=E.project({name:"TASK 04 synthetic reference case",frame,targetXY:.03,targetZ:.025});
 const end=[["A",0,0,100,A],["B",...xy,z,B],...(third?[["C",5,8,99,{}]]:[])];
 for(const [asset,x,y] of end){
  p=E.addManhole(p,{...FIELD,id:asset,observationId:"cover-"+asset,x,y,z:103});
  p=E.addOpening(p,asset,{...FIELD,id:"P",role:asset==="A"?"OUTLET":"INLET"});
  p=E.inventory(p,asset,true);
 }
 p=E.setSurfaceSurveyComplete(E.setPair(p,"A","B"),true);
 for(const [asset,x,y,rl,raw] of end)if(rl!=null)p=capture(p,"invert-"+asset,"PIPE_INVERT",asset,x,y,rl,raw);
 return p;
}
function document(p){
 p=E.evidence(p,{...FIELD,type:"CCTV_CONTINUITY",fromOpeningId:"P",toOpeningId:"P",ref:"TEST-CCTV",originatorId:"TEST-CCTV-OPERATOR"});
 return review(p,p.evidence.at(-1).id);
}
function review(p,id,action="REVIEW"){
 return E.reviewEvidence(p,{evidenceSourceId:id,reviewerId:"TEST-DIFFERENT-REVIEWER",reviewRef:"TEST-REVIEW",action});
}
function complete(p=project()){
 p=E.documentBenchmark(p,frame.id,"TEST-BENCHMARK-REFERENCE");
 p=E.addControl(p,{...FIELD,observationId:"control",controlPointId:"CTL",benchmarkId:frame.verticalReference,x:0,y:2,z:103,
  instrumentRef:"TEST-INSTRUMENT",observerRef:"TEST-OBSERVER",sessionRef:"TEST-SESSION"});
 for(const [asset,x,y,rl,t] of [["A",0,0,100,1],["B",3,4,99.5,-1]]){
  p=capture(p,"opening-"+asset,"OPENING_CENTER",asset,x,y,rl+.2);
  p=capture(p,"axis-"+asset,"PIPE_AXIS_POINT",asset,x+t*3,y+t*4,rl+.2);
  p=capture(p,"ground-"+asset,"GROUND_SURFACE_POINT",asset,x,y,rl+3);
 }
 return document(p);
}
const assess=(p,decl={},geometry={},round=null)=>E.assessUncertainty(p,{geometry:{...geom,...geometry},declarations:decl,acquisitionRound:round});
const M=(p,decl={},geometry={})=>assess(p,decl,geometry).measurementUncertainty;
const requirement=(r,id)=>r.evidenceCoverage.requirements.find(item=>item.id===id);
const covariance=matrix=>({unit:"m²",matrix});
const diag=(x,y,z)=>covariance([[x,0,0],[0,y,0],[0,0,z]]);
const zblock=(zz)=>({a:"invert-A",b:"invert-B",unit:"m²",reference:"Analytical cross block",
 matrix:[[null,null,null],[null,null,null],[null,null,zz]]});

test("01","applicable weighted requirements and individual slots make coverage reproducible",()=>{
 const p=project(),first=assess(p),copy=assess({...p,points:[...p.points].reverse(),manholes:[...p.manholes].reverse()});
 assert.deepEqual(first,copy);
 assert.equal(first.evidenceCoverage.weightedSatisfied,56);
 assert.equal(first.evidenceCoverage.weightSum,108);
 near(first.evidenceCoverage.value,100*56/108);
 assert.equal(first.evidenceCoverage.display,51.8);
 assert.equal(requirement(first,"INVERTS").fraction,1);
 assert.equal(requirement(first,"CONTINUITY").fraction,0);
 assert.match(requirement(first,"CONTINUITY").slots[0].missing,/missing/);
 assert.equal(requirement(first,"SCOPED_TRACE").applicable,false);
});
test("02","coverage reaches exactly 100 in every acquisition round only for complete applicable evidence",()=>{
 const p=complete();
 for(const round of ["R0","R1","R2","R3"]){
  const r=assess(p,{}, {},round);
  assert.equal(r.evidenceCoverage.value,100);
  assert.equal(r.evidenceCoverage.display,100);
  assert.equal(r.evidenceCoverage.complete,true);
  assert.equal(r.connectivitySupport.physicalVerification,"UNESTABLISHED");
 }
 const missing={...p,points:p.points.filter(pt=>pt.observationId!=="ground-B")};
 const r=assess(missing,{}, {},"R3");
 assert.equal(r.evidenceCoverage.complete,false);
 assert.ok(r.evidenceCoverage.display<100);
 assert.equal(requirement(r,"GROUND_AT_INVERT").fraction,.5);
 let traced=E.evidence(p,{...FIELD,type:"SONDE_TRACE",fromOpeningId:"P",toOpeningId:"P",
  ref:"ANALYTICAL TRACE SOURCE",originatorId:"TEST-TRACE-ORIGINATOR",halfWidthM:.1});
 const source=traced.evidence.at(-1).id;
 for(const [id,x,y,z,sequence] of [["trace-1",.75,1,99.875,1],["trace-2",2.25,3,99.625,2]])
  traced=capture(traced,id,"PIPE_TRACE_POINT","A",x,y,z,{method:"SONDE",sequence,evidenceSourceId:source});
 assert.equal(requirement(assess(traced),"SCOPED_TRACE").applicable,true);
 assert.ok(assess(traced).evidenceCoverage.display<100);
 assert.equal(assess(review(traced,source)).evidenceCoverage.display,100);
});
test("03","descriptive notes, duplicate evidence and access dispositions add no coverage credit",()=>{
 const p=project(),original=assess(p).evidenceCoverage;
 let changed=C.saveDescriptive(p,"PRJ-003",{}, {...FIELD,value:"Example client"});
 changed=capture(changed,"duplicate-invert-A","PIPE_INVERT","A",0,0,100);
 const scope={assetId:"A",openingId:"P"};
 const opening=C.assess(changed,scope).rows.find(r=>r.kind==="OPENING_CENTER");
 changed=C.setDecision(changed,scope,opening.id,"NOT_ACCESSIBLE","No safe non-entry line of sight");
 const axis=C.assess(changed,scope).rows.find(r=>r.kind==="PIPE_AXIS_POINT");
 changed=C.setDecision(changed,scope,axis.id,"NOT_APPLICABLE","Fixture disposition");
 const a=assess(changed).evidenceCoverage;
 assert.equal(a.value,original.value);
 assert.equal(requirement({evidenceCoverage:a},"PORT_CENTRES").fraction,0);
 assert.equal(requirement({evidenceCoverage:a},"INVERTS").requiredCount,2);
 const covered=complete();
 const more=document(covered);
 assert.equal(assess(covered).evidenceCoverage.value,assess(more).evidenceCoverage.value);
});
test("04","conflict, justified correction and revocation update coverage, support and fall",()=>{
 let p=complete(project({A:{sigmaZ:.03},B:{sigmaZ:.04}}));
 assert.equal(assess(p,INDEP).connectivitySupport.state,"DOCUMENTED_ENDPOINT_CONTINUITY");
 const documentId=p.evidence.at(-1).id;
 p=capture(p,"competing-invert-B","PIPE_INVERT","B",3,4,99,{sigmaZ:.04});
 const conflict=assess(p,INDEP);
 assert.equal(conflict.connectivitySupport.state,"CONFLICTING_EVIDENCE");
 assert.equal(conflict.measurementUncertainty.metrics.invertFall.status,"INVALID_INPUT");
 assert.equal(requirement(conflict,"INVERTS").fraction,.5);
 const scope={assetId:"B",openingId:"P"},task=C.assess(p,scope).rows.find(r=>r.kind==="PIPE_INVERT");
 p=C.capture(p,scope,task.id,{...FIELD,x:3,y:4,z:98.5,sigmaZ:.04,correctionReason:"Reconciled the physical reference"});
 const corrected=assess(p,INDEP);
 assert.equal(corrected.measurementUncertainty.metrics.invertFall.value,1.5);
 assert.equal(corrected.evidenceCoverage.value,100);
 const revoked=assess(review(p,documentId,"REVOKE"),INDEP);
 assert.equal(requirement(revoked,"CONTINUITY").fraction,0);
 assert.equal(revoked.connectivitySupport.documentaryStatus,"UNRESOLVED");
 assert.equal(revoked.measurementUncertainty.metrics.invertFall.value,1.5);
});
test("05","unknown, unresolved group correlation and explicit null entries remain unknown",()=>{
 const unprovided=M(project(),INDEP);
 assert.equal(unprovided.metrics.invertFall.standard,null);
 const grouped=project({A:{sigmaZ:.03,covarianceGroupId:"SHARED"},B:{sigmaZ:.04,covarianceGroupId:"SHARED"}});
 assert.equal(M(grouped,INDEP).metrics.invertFall.standard,null);
 const measured=project({A:{sigmaZ:.03,sigmaXY:.12},B:{sigmaZ:.04}});
 assert.equal(M(measured).metrics.invertFall.variance,null);
 assert.equal(M(measured,{...INDEP,crossBlocks:[zblock(null)]}).metrics.invertFall.variance,null);
 assert.equal(M(measured).endpoints[0].assessmentPosition.horizontalRadialStandardM,.12);
 assert.equal(M(measured).endpoints[0].assessmentPosition.horizontalCovarianceM2,null);
});
test("06","declared independent .03 m and .04 m elevations give .05 m fall standard uncertainty",()=>{
 const report=M(project({A:{sigmaZ:.03},B:{sigmaZ:.04}}),INDEP);
 near(report.metrics.invertFall.standard,.05);
 near(report.metrics.invertFall.variance,.0025);
 assert.equal(report.metrics.gradient.standard,null);
 assert.equal(report.scalarIntervalProbability,null);
});
test("07","total elevation variances .01 with covariance .008 produce .004 m² difference variance",()=>{
 const p=project({A:{sigmaZ:.1},B:{sigmaZ:.1}});
 const u=M(p,{crossBlocks:[zblock(.008)]},{straight:true});
 near(u.metrics.invertFall.variance,.004);
 near(u.conditionalProfile.find(r=>r.t===.5).position.elevation.variance,.009);
});
test("08","a documented identical vertical offset cancels, with independent residuals retained",()=>{
 const p=project({A:{sigmaZ:Math.hypot(.05,.03),covarianceGroupId:"SETUP"},B:{sigmaZ:Math.hypot(.05,.04),covarianceGroupId:"SETUP"}});
 const common={id:"VERTICAL-TIE",standardM:.05,reference:"Analytical common benchmark offset",
  members:[{observationId:"invert-A",gain:[0,0,1]},{observationId:"invert-B",gain:[0,0,1]}]};
 const u=M(p,{...INDEP,sharedComponents:[common]});
 near(u.metrics.invertFall.standard,.05);
 assert.equal(M(p,{sharedComponents:[common]}).metrics.invertFall.standard,null);
 const invalid=M(p,{...INDEP,sharedComponents:[{...common,standardM:.25}]});
 assert.equal(invalid.metrics.invertFall.status,"INVALID_INPUT");
});
test("09","scalar-covariance inconsistency and indefinite joint blocks prevent propagation",()=>{
 const x=M(project({A:{sigmaXY:.1,sigmaZ:.1,covariance:diag(.01,.01,.01)},B:{sigmaZ:.1}}),INDEP);
 assert.equal(x.metrics.invertFall.status,"INVALID_INPUT");
 assert.ok(x.diagnostics.some(d=>d.issue==="INCONSISTENT_SCALAR_AND_COVARIANCE"));
 const p=project({A:{covariance:diag(.01,.01,.01)},B:{covariance:diag(.01,.01,.01)}});
 const bad={...zblock(.008),matrix:[[.008,.008,0],[.008,.008,0],[0,0,.008]]};
 const j=M(p,{crossBlocks:[bad]});
 assert.equal(j.metrics.invertFall.status,"INVALID_INPUT");
 assert.ok(j.diagnostics.some(d=>d.issue==="INVALID_JOINT_COVARIANCE"));
});
test("10","independent isotropic .10 m horizontal components give .141421 m chord uncertainty",()=>{
 const p=project({A:{sigmaXY:.1*Math.SQRT2},B:{sigmaXY:.1*Math.SQRT2}});
 near(M(p,ISOTROPIC).metrics.planChord.standard,Math.sqrt(.02));
 assert.equal(M(p,INDEP).metrics.planChord.standard,null);
});
test("11","analytical spatial chord, bearing, grade and first-order degeneracy checks",()=>{
 const p=project({z:88,A:{covariance:diag(.01,.01,.01)},B:{covariance:diag(.01,.01,.01)}});
 const u=M(p,INDEP);
 assert.equal(u.metrics.spatialChord.value,13);
 near(u.metrics.spatialChord.standard,Math.sqrt(.02));
 near(u.metrics.bearing.value,Math.atan2(3,4)*180/Math.PI);
 near(u.metrics.bearing.standard,180/Math.PI*Math.sqrt(.02)/5);
 near(u.metrics.gradient.standard,52*Math.sqrt(.02));
 const correlated=covariance([[.01,0,.006],[0,.01,0],[.006,0,.01]]);
 const crossAxes=M(project({A:{covariance:correlated},B:{covariance:correlated}}),INDEP);
 near(crossAxes.metrics.gradient.variance,8.656);
 const nearSingular=M(project({xy:[1e-6,0],A:{covariance:diag(.01,.01,.01)},B:{covariance:diag(.01,.01,.01)}}),INDEP);
 assert.equal(nearSingular.metrics.bearing.standard,null);
 assert.match(nearSingular.metrics.bearing.reason,/LINEARIZATION_UNSUPPORTED/);
});
test("12","derived levels and co-located depth include diameter, wall and elevation uncertainties",()=>{
 let p=project({A:{sigmaZ:.03},B:{sigmaZ:.04}});
 p=G.addSection(p,{invertId:"invert-A",shape:"CIRCULAR",diameterM:.4,diameterDefinition:"VERTICAL_INTERNAL",
  wallM:.1,wallDefinition:"VERTICAL_CROWN_OFFSET",sourceClass:"FIELD_OBSERVED",evidenceRef:"Analytical section"});
 p=capture(p,"ground-A","GROUND_SURFACE_POINT","A",0,0,103,{sigmaZ:.04});
 const sectionDimensions=[{invertId:"invert-A",kind:"DIAMETER",standardM:.01,reference:"Documented vertical diameter uncertainty"},
  {invertId:"invert-A",kind:"WALL",standardM:.02,reference:"Documented vertical wall uncertainty"}];
 const e=M(p,{...INDEP,sectionDimensions}).endpoints[0].referenceLevels;
 near(e.INTERNAL_CROWN.elevation.variance,.001);near(e.INTERNAL_CENTERLINE.elevation.variance,.000925);
 near(e.INTERNAL_INVERT.depth.variance,.0025);near(e.INTERNAL_CROWN.depth.variance,.0026);
 near(e.EXTERNAL_CROWN.depth.variance,.003);
 near(e.EXTERNAL_CROWN.depth.value,2.5);
 assert.equal(M(p,INDEP).endpoints[0].referenceLevels.INTERNAL_CROWN.elevation.variance,null);
 assert.equal(M(p,{sectionDimensions}).endpoints[0].referenceLevels.INTERNAL_INVERT.depth.variance,null);
});
test("13","expanded intervals spanning zero leave fall sign unresolved without excluding the connection",()=>{
 const p=project({z:99.98,A:{sigmaZ:.03},B:{sigmaZ:.04}});
 const r=assess(p,INDEP);
 assert.equal(r.measurementUncertainty.gravity.fall,"SIGN_UNRESOLVED_WITHIN_INTERVAL");
 assert.ok(r.measurementUncertainty.metrics.invertFall.interval[0]<0);
 assert.equal(r.connectivitySupport.hydraulicFlow.status,"UNRESOLVED");
 assert.equal(r.connectivitySupport.measuredDimensions.feasibility.locallyEligible,true);
 assert.equal(M(project({z:100.5,A:{sigmaZ:.03},B:{sigmaZ:.04}}),INDEP).gravity.fall,"GEOMETRICALLY_NEGATIVE");
 assert.equal(M(project({A:{sigmaZ:.03},B:{sigmaZ:.04}}),INDEP).gravity.fall,"GEOMETRICALLY_POSITIVE");
});
test("14","a declared full-rank normal model yields .244775 m semiaxes; singular covariance stays separate",()=>{
 const p=project({A:{covariance:diag(.01,.01,.01)}});
 const region=M(p,{jointNormalRef:"Analytical bivariate normal model"}).endpoints[0].assessmentPosition.region;
 near(region.ellipse95.semimajorM,.24477468306808165);
 near(region.ellipse95.semiminorM,.24477468306808165);
 assert.equal(region.orientationDegFromEast,null);
 assert.equal(M(p).endpoints[0].assessmentPosition.region.ellipse95,null);
 const singular=project({A:{covariance:covariance([[.01,.01,0],[.01,.01,0],[0,0,.01]])}});
 const line=M(singular,{jointNormalRef:"Analytical normal model"}).endpoints[0].assessmentPosition.region;
 assert.equal(line.status,"SINGULAR");assert.equal(line.ellipse95,null);near(line.orientationDegFromEast,45);
});
test("15","fixed-fraction straight-span uncertainty remains separate from actual hidden-route accuracy",()=>{
 const p=project({A:{covariance:diag(.0001,.0001,.0001)},B:{covariance:diag(.0001,.0001,.0001)}});
 const r=assess(p,{...INDEP,discrepancy:{reference:"Analytical assumed discrepancy sensitivity",horizontalAllowanceM:.3,verticalAllowanceM:.1}},{straight:true});
 const mid=r.measurementUncertainty.conditionalProfile.find(s=>s.t===.5);
 near(mid.position.elevation.standard,Math.sqrt(.00005));
 near(mid.sensitivity.horizontalEnvelopeM,.3+2*Math.sqrt(.00005));
 assert.equal(r.hiddenAlignmentUncertainty.status,"UNESTABLISHED");
 assert.equal(r.hiddenAlignmentUncertainty.verifiedRegion,null);
 assert.equal(r.hiddenAlignmentUncertainty.positionalAccuracyM,null);
 assert.equal(r.connectivitySupport.intermediateAlignment,"UNRESOLVED");
 assert.equal(assess(p,INDEP).measurementUncertainty.conditionalProfile.length,0);
});
test("16","competing and incomplete matches remain unresolved without connection probabilities",()=>{
 const p=project({third:true});
 const r=assess(p);
 assert.ok(r.connectivitySupport.alternatives.length>=2);
 assert.equal(r.connectivitySupport.competitionStatus,"UNRESOLVED_COMPETING_OR_INCOMPARABLE_ALTERNATIVES");
 assert.equal(r.connectivitySupport.probability,null);
 const limit=assess(p,{}, {search:{assetPairs:1}});
 assert.equal(limit.connectivitySupport.competitionStatus,"SEARCH_INCOMPLETE");
 assert.equal(limit.connectivitySupport.probability,null);
 assert.equal(limit.connectivitySupport.physicalVerification,"UNESTABLISHED");
});
test("17","canonical snapshots bind assumptions, joint inputs, unknowns and historical hashes",()=>{
 const p=project({A:{sigmaZ:.1},B:{sigmaZ:.1}});
 const old=E.saveGeometryAssessment(E.saveNetworkAssessment(E.nextRound(p)),geom);
 const options={geometry:geom,declarations:{crossBlocks:[zblock(.008)]}};
 const saved=E.saveUncertaintyAssessment(old,options),frozen=saved.uncertaintyAssessments[0];
 const reversed=zblock(.008);
 [reversed.a,reversed.b]=[reversed.b,reversed.a];
 const reordered={...old,points:[...old.points].reverse(),manholes:[...old.manholes].reverse()};
 assert.deepEqual(E.saveUncertaintyAssessment(reordered,{...options,declarations:{crossBlocks:[reversed]}}).uncertaintyAssessments[0],frozen);
 const again=E.saveUncertaintyAssessment(saved,options),restored=E.importProject(JSON.parse(JSON.stringify(again)));
 assert.deepEqual(restored.uncertaintyAssessments,again.uncertaintyAssessments);
 assert.deepEqual(U.replay(frozen),frozen.result);
 assert.equal(frozen.result.measurementUncertainty.metrics.spatialChord.variance,null);
 assert.deepEqual(restored.rounds,old.rounds);
 assert.deepEqual(restored.networkAssessments,old.networkAssessments);
 assert.deepEqual(restored.geometryAssessments,old.geometryAssessments);
 const bad=structuredClone(again);bad.uncertaintyAssessments[0].result.evidenceCoverage.value=99;
 assert.throws(()=>E.importProject(bad),/integrity/);
});
test("18","previous deterministic acceptance remains operational; Chromium exercises the prior browser gates",()=>{
 const output=execFileSync(process.execPath,["tests/test-task-03.js"],{cwd:root,encoding:"utf8"});
 assert.equal([...output.matchAll(/^PASS AT-03-/gm)].length,14);
});
test("20","original dataset digests match and historical alignment or reference depth cannot seed assessment",()=>{
 const output=execFileSync(process.execPath,["tests/test-task-00b.js"],{cwd:root,encoding:"utf8"});
 assert.match(output,/PASS AT-00B-20/);
 const p=E.importSimulationStage(read("data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json"),0);
 const candidateId=E.assessNetwork(p).candidates[0].id;
 const before=E.assessUncertainty(p,{geometry:{candidateId}});
 const holdout=JSON.parse(read("data/demo/NCSF_103_Historical_Pipes_HOLDOUT.json"));
 const after=E.assessUncertainty({...p,historicalPipeHoldout:holdout,observedPipes:holdout.pipes,referenceDepth:9},{geometry:{candidateId}});
 assert.deepEqual(after,before);
 assert.equal(after.connectivitySupport.probability,null);
 assert.equal(after.hiddenAlignmentUncertainty.status,"UNESTABLISHED");
});
