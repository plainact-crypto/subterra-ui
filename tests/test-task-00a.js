/* Deterministic, synthetic-only evidence-integrity regression fixtures. */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {frame,metric}=require("./survey-fixtures.cjs");
const crypto=require("node:crypto");
const root=path.resolve(__dirname,"..");
const text=file=>fs.readFileSync(path.join(root,file),"utf8");
const window={};
for(const f of ["v2-integrity.js","v2-survey.js","v2-engine.js"])new Function("window",text(f))(window);
const {SubterraV2:E,SubterraIntegrity:I}=window;
const bundle=text("data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json");
const demo=JSON.parse(bundle);
const historical=JSON.parse(text("data/demo/NCSF_103_Historical_Pipes_HOLDOUT.json"));
const clone=structuredClone;
const scope={...metric,sourceClass:"FIELD_OBSERVED",method:"TOTAL_STATION"};
const test=(n,title,fn)=>{fn();console.log("PASS AT-00A-"+n+" — "+title);};
function project({complete=true,ports=true}={}){
 let p=E.project({name:"Controlled synthetic test",frame,targetXY:.03,targetZ:.025});
 for(const [id,x] of [["A",0],["B",100],["C",200]])p=E.addManhole(p,{...scope,id,x,y:0,z:110,sigmaXY:.02,sigmaZ:.02,evidenceRef:"LAB-TEST-ONLY"});
 p=E.setPair(p,"A","B");
 if(ports){
  for(const [id,role] of [["A","OUTLET"],["B","INLET"]]){
   p=E.addOpening(p,id,{...scope,id:role,role,material:"PVC",diameterMm:300});
   p=E.inventory(p,id,true);
  }
 }
 return complete?E.setSurfaceSurveyComplete(p,true):p;
}
function withSource(p,type="SONDE_TRACE",raw={}){
 return E.evidence(p,{...scope,type,ref:"TEST-EVIDENCE",originatorId:"TEST-ORIGINATOR",halfWidthM:5,...raw});
}
function tracePoint(p,x,sequence,raw={}){
 return E.addPoint(p,{...metric,sourceClass:"FIELD_OBSERVED",manholeId:"A",kind:"PIPE_TRACE_POINT",x,y:0,z:105,
  sigmaXY:.02,sigmaZ:.02,method:"SONDE",sequence,evidenceSourceId:p.evidence.at(-1).id,...raw});
}
function decision(p,action="REVIEW",id=p.evidence.at(-1).id){
 return E.reviewEvidence(p,{evidenceSourceId:id,action,reviewerId:"TEST-REVIEWER",reviewRef:"TEST-REVIEW"});
}
const factor=(p,name)=>E.assess(p).factors.find(f=>f.key===name).score;
function supported(){
 let p=withSource(project());
 p=tracePoint(tracePoint(p,25,1),75,2);
 return decision(p);
}

test("01","synthetic source survives station CSV uptake",()=>{
 const sample=text("data/SUBTERRA_Synthetic_Total_Station_Example.csv");
 const rows=I.surveyCsv(sample);
 assert.ok(rows.every(row=>row.sourceClass==="SIMULATED"));
 const forged=sample.trimEnd().split("\n").map((line,i)=>line+","+(!i?"sourceClass":"FIELD_OBSERVED")).join("\n");
 assert.ok(I.surveyCsv(forged).every(row=>row.sourceClass==="SIMULATED"));
 let p=project();
 for(const row of rows)p=E.addManhole(p,{...row,...metric});
 p=E.setSurfaceSurveyComplete(p,true);
 assert.equal(p.simulationFlag,true);
 assert.equal(E.assess(p).simulationFlag,true);
 const unknown=I.surveyCsv("id,x,y,z,sigmaXY,sigmaZ\nDIFFERENT,1,2,3,0.1,0.1")[0];
 assert.equal(unknown.sourceClass,"UNKNOWN_SOURCE");
 assert.equal(unknown.method,null);
 const field=I.surveyCsv("id,x,y,z,sigmaXY,sigmaZ,sourceClass,evidenceRef\nFIELD,1,2,3,0.1,0.1,FIELD_OBSERVED,TEST-REF")[0];
 assert.equal(field.sourceClass,"FIELD_OBSERVED");
 assert.equal(field.evidenceRef,"TEST-REF");
});
test("02","cover-only Round 00 is simulated across project, assessment and export",()=>{
 const raw=demo.stages[0].project,p=E.importSimulationStage(bundle,0);
 assert.ok(p.manholes.every(m=>m.cover.sourceClass==="SIMULATED"));
 assert.equal(p.points.length,0);
 assert.equal(p.simulationFlag,true);
 assert.equal(E.assess(p).simulationFlag,true);
 assert.equal(E.nextRound(p).rounds.at(-1).result.simulationFlag,true);
 assert.equal(E.importProject(JSON.parse(JSON.stringify(p))).simulationFlag,true);
 assert.deepEqual(p.rounds,raw.rounds);
});
test("03","duplicate coordinates or IDs cannot establish trace coverage",()=>{
 let p=withSource(project());
 p=tracePoint(tracePoint(p,25,1),25,2);
 assert.equal(factor(decision(p),"trace"),0);
 assert.equal(E.assess(p).traceEvidence.quarantined.length,2);
 p=supported();
 p.points[1].observationId=p.points[1].id=p.points[0].id;
 assert.equal(factor(p,"trace"),0);
});
test("04","unrelated, out-of-project, malformed and incorrectly referenced trace points cannot qualify",()=>{
 let p=withSource(project());
 assert.throws(()=>tracePoint(p,25,1,{manholeId:"C"}),/matching evidence/);
 assert.throws(()=>tracePoint(p,25,1,{openingId:"another opening"}),/registered opening/);
 p=supported();
 p.points[0].projectId="unrelated project";
 p.points[1].uncertainty.vertical.value=0;
 assert.equal(factor(p,"trace"),0);
 assert.equal(E.assess(p).traceEvidence.quarantined.length,2);
 p=E.setPair(supported(),"A","C");
 assert.equal(factor(p,"trace"),0);
 assert.equal(E.assess(p).traceEvidence.quarantined.length,2);
});
test("05","trace requires a linked source, a frame and reviewed point content",()=>{
 let p=withSource(project());
 assert.throws(()=>tracePoint(p,25,1,{evidenceSourceId:"missing"}),/matching evidence/);
 assert.equal(tracePoint(p,25,1,{sourceFrame:{id:"OTHER",version:"1"}}).points[0].calculationStatus,"QUARANTINED");
 p=decision(p);
 p=tracePoint(tracePoint(p,25,1),75,2);
 assert.equal(factor(p,"trace"),0);
 p=decision(p);
 assert.equal(factor(p,"trace"),12);
 assert.equal(E.assess(p).traceEvidence.supportedPoints.length,2);
 p.points[0].raw.x=26;
 assert.equal(factor(p,"trace"),0);
 delete p.points[1].evidenceSourceId;
 assert.equal(factor(p,"trace"),0);
});
test("06","a checkbox, point exposure or sparse trace cannot verify alignment",()=>{
 let p=withSource(project(),"DIRECT_EXPOSURE",{reviewed:true});
 assert.equal(factor(p,"continuity"),0);
 p=decision(p);
 assert.equal(factor(p,"continuity"),0);
 assert.equal(factor(p,"trace"),0);
 p=withSource(p,"CCTV_CONTINUITY",{fromOpeningId:"OUTLET",toOpeningId:"INLET",reviewed:true});
 assert.equal(factor(p,"continuity"),0);
 p=decision(p);
 assert.equal(factor(p,"continuity"),12);
 assert.equal(factor(p,"trace"),0);
 const r=E.assess(supported());
 assert.equal(r.traceEvidence.coverage,true);
 assert.equal(r.route.geometry.length,2);
 assert.equal(r.route.hiddenAlignmentUnquantified,true);
 assert.equal(r.verificationStatus,"UNVERIFIED_ALIGNMENT");
});
test("07","review is separate, attributed and revoked sources lose credit",()=>{
 let p=supported();
 assert.equal(factor(p,"trace"),12);
 p=decision(p,"REVOKE");
 p=decision(p);
 assert.equal(factor(p,"trace"),0);
 p=withSource(p,"TECHNICAL_QA");
 assert.throws(()=>E.reviewEvidence(p,{evidenceSourceId:p.evidence.at(-1).id,reviewerId:"TEST-ORIGINATOR",reviewRef:"TEST",action:"REVIEW"}),/different reviewer/);
 p=decision(p);
 assert.equal(factor(p,"qa"),6);
 p=decision(p,"REVOKE");
 assert.equal(factor(p,"qa"),0);
 p=E.field(p,"A|B","SFP-QA","INDEPENDENT_REVIEWED",{...scope,evidenceRef:"CLAIM-ONLY"});
 assert.equal(factor(p,"qa"),0);
 assert.equal(p.fieldValues.at(-1).evidenceRef,"CLAIM-ONLY");
});
test("08","UNKNOWN materials and unknown-source attributes cannot earn matching credit",()=>{
 const p=project();
 assert.equal(factor(p,"attributes"),6);
 p.manholes[0].openings[0].material=" Unknown ";
 p.manholes[1].openings[0].material="UNKNOWN";
 assert.equal(factor(p,"attributes"),0);
 p.manholes[0].openings[0].material=p.manholes[1].openings[0].material="PVC";
 p.manholes[0].openings[0].sourceClass="UNKNOWN_SOURCE";
 assert.equal(factor(p,"attributes"),0);
});
test("09","versioned snapshots replay full results and preserve legacy rounds exactly",()=>{
 let p=supported();
 for(const [manholeId,openingId,x,z] of [["A","OUTLET",0,108],["B","INLET",100,106]])
  p=E.addPoint(p,{...scope,manholeId,openingId,kind:"PIPE_INVERT",x,y:0,z,sigmaXY:.02,sigmaZ:.02});
 const round=E.nextRound(p).rounds[0];
 for(const [key,value] of Object.entries(E.VERSIONS))assert.equal(round[key],value);
 assert.deepEqual(round.result.route.geometry.map(pt=>pt.z),[108,106]);
 assert.deepEqual(E.replaySnapshot(round),round.result);
 const reordered=clone(round);
 reordered.data.control=Object.fromEntries(Object.entries(reordered.data.control).reverse());
 reordered.data.points[0].observedAt="2020-01-01T00:00:00Z";
 assert.deepEqual(E.replaySnapshot(reordered),round.result);
 const changed=clone(round);
 changed.result.route.geometry[0].z=null;
 assert.throws(()=>E.replaySnapshot(changed),/integrity/);
 assert.equal(I.hashText("أé"),crypto.createHash("sha256").update("أé").digest("hex"));
 for(const stage of demo.stages){
  const imported=E.importProject(stage.project);
  assert.deepEqual(imported.rounds,stage.project.rounds);
  assert.equal(E.snapshotStatus(imported.rounds.at(-1)),"LEGACY_NON_REPRODUCIBLE");
  assert.equal(imported.legacyRoundStatuses.at(-1).status,"LEGACY_NON_REPRODUCIBLE");
 }
});
test("10","JSON round trip preserves provenance, references and canonical inputs",()=>{
 let p=supported();
 p=E.field(p,"A","OPN-020","105",{sourceClass:"HISTORICAL_RECORD",evidenceRef:"ARCHIVE-TEST"});
 p=E.nextRound(p);
 const imported=E.importProject(JSON.parse(JSON.stringify(p)));
 assert.deepEqual(imported,p);
 assert.deepEqual(E.assess(imported),E.assess(p));
 assert.equal(E.inputHash(imported),E.inputHash(p));
 assert.equal(imported.fieldValues.at(-1).evidenceRef,"ARCHIVE-TEST");
 assert.equal(imported.fieldValues.at(-1).sourceClass,"HISTORICAL_RECORD");
});
test("12","historical pipe alignment never enters initial calculation",()=>{
 const p=E.importSimulationStage(bundle,0),r=E.assess(p);
 const extra={...p,historicalGIS:historical,observedPipes:historical.pipes};
 assert.deepEqual(E.assess(extra),r);
 assert.equal(E.inputHash(extra),E.inputHash(p));
 assert.equal(r.route.hiddenAlignmentUnquantified,true);
});
test("13","unclassified legacy provenance cannot qualify for verified status",()=>{
 const raw=project();
 delete raw.provenanceSchemaVersion;
 delete raw.survey;
 for(const m of raw.manholes){Object.assign(m,m.cover.raw);delete m.cover;delete m.sourceClass;for(const o of m.openings)delete o.sourceClass;}
 raw.evidence=[{id:"LEGACY",pair:"A|B",type:"DIRECT_EXPOSURE",ref:"LEGACY",reviewed:true}];
 const p=E.importProject(raw);
 assert.ok(p.manholes.every(m=>m.sourceClass==="UNKNOWN_SOURCE"));
 assert.equal(p.evidence[0].sourceClass,"UNKNOWN_SOURCE");
 assert.equal(p.evidence[0].verificationStatus,"UNREVIEWED");
 assert.equal(E.assess(p).route,null);
 assert.ok(p.manholes.every(m=>m.cover.calculationStatus==="QUARANTINED"));
});
test("14","acceptance binds the assessment, warnings, conflict and reason without certification",()=>{
 let p=project();
 for(const [manholeId,openingId,x,z] of [["A","OUTLET",0,106],["B","INLET",100,108]])
  p=E.addPoint(p,{...scope,manholeId,openingId,kind:"PIPE_INVERT",x,y:0,z,sigmaXY:.02,sigmaZ:.02});
 assert.throws(()=>E.accept(p,"  "),/reason/);
 p=E.accept(p,"Controlled test, preliminary use");
 const a=p.accepted;
 assert.deepEqual(a.warnings,E.assess(p).warnings);
 assert.deepEqual(a.conflicts,["NON_POSITIVE_GRAVITY_FALL"]);
 assert.equal(a.status,"USER_ACCEPTED_WITH_UNRESOLVED_RISK");
 assert.equal(a.assessment.result.verificationStatus,"UNVERIFIED_ALIGNMENT");
 assert.equal(E.importProject(JSON.parse(JSON.stringify(p))).accepted.assessmentId,a.assessmentId);
 const tampered=clone(p);
 tampered.accepted.warnings=[];
 assert.throws(()=>E.importProject(tampered),/exact assessment/);
});
test("15","surface-first, catalog, XYZ, snapshot, import and replay remain operational",()=>{
 assert.equal(E.assess(project({complete:false})).status,"AWAITING_SURVEY");
 let p=project();
 p=E.field(p,"A","OPN-020","105",{...scope,evidenceRef:"LAB-REF"});
 p=E.addPoint(p,{...scope,kind:"CHAMBER_CENTER",manholeId:"A",x:0,y:0,z:109,sigmaXY:.02,sigmaZ:.02});
 p=E.nextRound(p);
 assert.equal(E.importProject(JSON.parse(JSON.stringify(p))).rounds.length,1);
 assert.deepEqual(E.replaySnapshot(p.rounds[0]),E.assess(p));
});

test("16","source-linked observations outside the predicted corridor are retained for reconciliation",()=>{
 let p=withSource(project());
 p=tracePoint(tracePoint(tracePoint(p,25,1,{y:6}),110,2),75,3);
 p=decision(p);
 const r=E.assess(p);
 assert.equal(r.traceEvidence.quarantined.length,0);
 assert.equal(r.traceEvidence.retainedObservations.length,3);
 const [side,beyond,reversed]=r.traceEvidence.retainedObservations;
 assert.deepEqual([side.x,side.y,side.z],[25,6,105]);
 assert.equal(side.verificationStatus,"DOCUMENTED_TECHNICAL_REVIEW");
 assert.equal(side.predictionStatus,"RECONCILIATION_REQUIRED");
 assert.deepEqual(side.reasons,["OUTSIDE_PREDICTED_CORRIDOR"]);
 assert.deepEqual(beyond.reasons,["BEYOND_PREDICTED_ENDPOINTS"]);
 assert.deepEqual(reversed.reasons,["ACQUISITION_ORDER_DISAGREES_WITH_PREDICTION"]);
 const round=E.nextRound(p).rounds[0];
 assert.deepEqual(round.conflicts,["TRACE_PREDICTION_DISAGREEMENT"]);
 assert.deepEqual(round.result.traceEvidence.retainedObservations,r.traceEvidence.retainedObservations);
 assert.ok(round.warnings.some(warning=>warning.includes("reconciliation")));
 p=withSource(project(),"SONDE_TRACE",{halfWidthM:""});
 p=tracePoint(p,110,1);
 assert.deepEqual(E.assess(p).traceEvidence.retainedObservations[0].reasons,["BEYOND_PREDICTED_ENDPOINTS"]);
});
test("17","conflicting trace earns no route credit and leaves continuity and geometry unresolved",()=>{
 const start=withSource(project()),baseline=E.assess(start);
 let p=tracePoint(tracePoint(tracePoint(start,20,1),50,2,{y:15}),80,3);
 assert.equal(factor(p,"trace"),0);
 p=decision(p);
 const result=E.assess(p);
 assert.equal(result.score,baseline.score);
 assert.equal(result.traceEvidence.coverage,false);
 assert.equal(result.traceEvidence.reconciliationRequired,true);
 assert.equal(result.continuityStatus,"UNREVIEWED");
 assert.equal(factor(p,"continuity"),0);
 assert.deepEqual(result.route,baseline.route);
 assert.equal(result.verificationStatus,"UNVERIFIED_ALIGNMENT");
 const existing=supported();
 assert.equal(factor(existing,"trace"),12);
 const withConflict=tracePoint(existing,90,3,{y:15});
 assert.equal(factor(withConflict,"trace"),0);
});
test("18","declared field sources and review identities remain unauthenticated",()=>{
 const p=supported();
 assert.equal(p.points[0].sourceClass,"FIELD_OBSERVED");
 assert.equal(p.points[0].identityAuthentication,"UNAUTHENTICATED");
 assert.equal(p.evidence[0].identityAuthentication,"UNAUTHENTICATED");
 assert.equal(p.evidenceReviews[0].identityAuthentication,"UNAUTHENTICATED");
 p.evidenceReviews[0].identityAuthentication="AUTHENTICATED_INDEPENDENT_REVIEWER";
 p.points[0].identityAuthentication="AUTHENTICATED";
 p.points[0].verificationStatus="INDEPENDENTLY_VERIFIED";
 const loaded=E.importProject(p);
 assert.equal(loaded.evidenceReviews[0].identityAuthentication,"UNAUTHENTICATED");
 assert.equal(loaded.points[0].identityAuthentication,"UNAUTHENTICATED");
 assert.equal(loaded.points[0].verificationStatus,"UNREVIEWED");
 const r=E.assess(loaded);
 assert.equal(r.identityAuthentication,"UNAUTHENTICATED");
 assert.equal(r.verificationStatus,"UNVERIFIED_ALIGNMENT");
 assert.equal(r.traceEvidence.supportedPoints[0].verificationStatus,"DOCUMENTED_TECHNICAL_REVIEW");
 assert.equal(r.traceEvidence.supportedPoints[0].identityAuthentication,"UNAUTHENTICATED");
});
test("19","permuting record collections preserves canonical input, replay, and acquisition semantics",()=>{
 let p=supported();
 p=withSource(p,"SONDE_TRACE",{ref:"SECOND-TEST-SOURCE"});
 p=tracePoint(tracePoint(p,20,2),90,1); // Acquisition order runs back along the predicted chord.
 p=decision(p);
 p=withSource(p,"TECHNICAL_QA");
 p=decision(decision(p),"REVOKE");
 p=E.addOpening(p,"A",{...scope,id:"LATERAL-A",role:"LATERAL"});
 for(const [manholeId,openingId,x,z] of [["A","OUTLET",0,109],["A","OUTLET",0,108],["B","INLET",100,106]])
  p=E.addPoint(p,{...scope,manholeId,openingId,kind:"PIPE_INVERT",x,y:0,z,sigmaXY:.02,sigmaZ:.02});
 p=E.field(E.field(p,"A","OPN-020","105",scope),"B","OPN-020","106",scope);
 const reorder=data=>{
  for(const key of ["manholes","points","fieldValues","evidence","evidenceReviews"])data[key].reverse();
  for(const manhole of data.manholes)manhole.openings.reverse();
  for(const event of data.evidenceReviews)event.observationHashes.reverse();
 };
 const r=E.assess(p),permuted=clone(p);
 assert.equal(r.route.invertFromZ,108);
 assert.equal(r.traceEvidence.reconciliationRequired,true);
 reorder(permuted);
 assert.deepEqual(E.assess(permuted),r);
 assert.equal(E.inputHash(permuted),E.inputHash(p));
 const first=E.nextRound(p).rounds[0], second=E.nextRound(permuted).rounds[0];
 assert.equal(second.outputHash,first.outputHash);
 reorder(first.data);
 assert.deepEqual(E.replaySnapshot(first),r);
 const reversedSector=E.setPair(p,"B","A");
 assert.notEqual(E.inputHash(reversedSector),E.inputHash(p));
 const ambiguous=E.addOpening(p,"A",{...scope,id:"OTHER-OUTLET",role:"OUTLET"});
 const ambiguousPermuted=clone(ambiguous);
 reorder(ambiguousPermuted);
 assert.deepEqual(E.assess(ambiguousPermuted),E.assess(ambiguous));
 assert.equal(E.assess(ambiguous).route.invertFromZ,null);
 assert.ok(E.assess(ambiguous).warnings.some(warning=>warning.includes("Multiple candidate openings")));
});
