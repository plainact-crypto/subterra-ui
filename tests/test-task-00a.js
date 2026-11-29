/* Deterministic, synthetic-only evidence-integrity regression fixtures. */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const root=path.resolve(__dirname,"..");
const text=file=>fs.readFileSync(path.join(root,file),"utf8");
const window={};
for(const f of ["v2-integrity.js","v2-engine.js"])new Function("window",text(f))(window);
const {SubterraV2:E,SubterraIntegrity:I}=window;
const demo=JSON.parse(text("data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json"));
const historical=JSON.parse(text("data/demo/NCSF_103_Historical_Pipes_HOLDOUT.json"));
const clone=structuredClone;
const scope={sourceClass:"FIELD_OBSERVED",method:"TOTAL_STATION"};
const test=(n,title,fn)=>{fn();console.log("PASS AT-00A-"+n+" — "+title);};
function project({complete=true,ports=true}={}){
 let p=E.project({name:"Controlled synthetic test",crs:"LOCAL_METRES",verticalDatum:"TEST_BM",targetXY:.03,targetZ:.025});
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
 return E.addPoint(p,{sourceClass:"FIELD_OBSERVED",manholeId:"A",kind:"PIPE_TRACE_POINT",x,y:0,z:105,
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
 for(const row of rows)p=E.addManhole(p,row);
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
 const raw=demo.stages[0].project,p=E.importProject(raw);
 assert.ok(p.manholes.every(m=>m.sourceClass==="SIMULATED"));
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
 p.points[1].id=p.points[0].id;
 assert.equal(factor(p,"trace"),0);
});
test("04","unrelated, outside-width, out-of-sector and inconsistent points cannot qualify",()=>{
 let p=withSource(project());
 assert.throws(()=>tracePoint(p,25,1,{manholeId:"C"}),/matching evidence/);
 p=tracePoint(tracePoint(p,120,1),25,2,{y:6});
 assert.equal(factor(decision(p),"trace"),0);
 assert.ok(E.assess(p).traceEvidence.quarantined.every(x=>x.reason==="OUT_OF_SCOPE"));
 p=E.setPair(supported(),"A","C");
 assert.equal(factor(p,"trace"),0);
 p=withSource(project());
 p=tracePoint(tracePoint(p,75,1),25,2);
 assert.equal(factor(decision(p),"trace"),0);
});
test("05","trace requires a linked source, a frame and reviewed point content",()=>{
 let p=withSource(project());
 assert.throws(()=>tracePoint(p,25,1,{evidenceSourceId:"missing"}),/matching evidence/);
 assert.throws(()=>tracePoint(p,25,1,{crs:"OTHER"}),/must match/);
 p=decision(p);
 p=tracePoint(tracePoint(p,25,1),75,2);
 assert.equal(factor(p,"trace"),0);
 p=decision(p);
 assert.equal(factor(p,"trace"),12);
 assert.equal(E.assess(p).traceEvidence.supportedPoints.length,2);
 p.points[0].x=26;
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
 const p=E.importProject(demo.stages[0].project),r=E.assess(p);
 const extra={...p,historicalGIS:historical,observedPipes:historical.pipes};
 assert.deepEqual(E.assess(extra),r);
 assert.equal(E.inputHash(extra),E.inputHash(p));
 assert.equal(r.route.hiddenAlignmentUnquantified,true);
});
test("13","unclassified legacy provenance cannot qualify for verified status",()=>{
 const raw=project();
 delete raw.provenanceSchemaVersion;
 for(const m of raw.manholes){delete m.sourceClass;for(const o of m.openings)delete o.sourceClass;}
 raw.evidence=[{id:"LEGACY",pair:"A|B",type:"DIRECT_EXPOSURE",ref:"LEGACY",reviewed:true}];
 const p=E.importProject(raw);
 assert.ok(p.manholes.every(m=>m.sourceClass==="UNKNOWN_SOURCE"));
 assert.equal(p.evidence[0].sourceClass,"UNKNOWN_SOURCE");
 assert.equal(p.evidence[0].verificationStatus,"UNREVIEWED");
 assert.equal(factor(p,"control"),0);
 assert.equal(factor(p,"continuity"),0);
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
