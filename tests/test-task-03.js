/* TASK 03 deterministic catalog and workflow acceptance. All fixtures are analytical. */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {execFileSync}=require("node:child_process");
const {frame,metric}=require("./survey-fixtures.cjs");
const root=path.resolve(__dirname,".."),read=file=>fs.readFileSync(path.join(root,file),"utf8"),window={};
for(const file of ["v2-integrity.js","v2-survey.js","v2-network.js","v2-geometry.js","v2-engine.js","v2-checklist.js"])
 new Function("window",read(file))(window);
const {SubterraV2:E,SubterraChecklist:C,SubterraIntegrity:I}=window;
const original=read("data/field-catalog-v2.json"),catalog=JSON.parse(original),manifest=C.mapping(catalog);
const test=(id,title,run)=>{run();console.log("PASS AT-03-"+id+" — "+title);};
const observe={...metric,sourceClass:"FIELD_OBSERVED",method:"TOTAL_STATION",evidenceRef:"SYNTHETIC-ACCEPTANCE-FIXTURE"};
const A={assetId:"A"}, aPort={assetId:"A",openingId:"P"}, bPort={assetId:"B",openingId:"P"};
function newProject(){
 return E.project({name:"Synthetic checklist test",frame,targetXY:.03,targetZ:.025});
}
function covers({confirm=true}={}){
 let p=newProject();
 for(const [id,x,y] of [["A",0,0],["B",3,4]])p=E.addManhole(p,{...observe,id,x,y,z:105});
 p=E.setPair(p,"A","B");
 return confirm?E.setSurfaceSurveyComplete(p,true):p;
}
function twoPorts(p=covers()){
 for(const id of ["A","B"]){
  p=E.addOpening(p,id,{...observe,id:"P",role:id==="A"?"OUTLET":"INLET",condition:"OPEN"});
  p=E.inventory(p,id,true);
 }
 return p;
}
const point=(p,asset,kind,x,y,z,extra={})=>E.addPoint(p,{...observe,manholeId:asset,openingId:kind==="CHAMBER_CENTER"?null:"P",kind,x,y,z,...extra});
const physicalId=JSON.stringify(["PORT_HYPOTHESIS",JSON.stringify(["PORT","A","P"]),JSON.stringify(["PORT","B","P"])]);
const candidateScope={candidateId:physicalId};
const row=(p,scope,kind,asset)=>{
 const match=C.assess(p,scope).rows.find(row=>row.kind===kind&&(!asset||row.scope.assetId===asset));
 assert.ok(match,"Expected checklist row "+kind);return match;
};
const save=(p,scope,kind,raw,asset)=>C.capture(p,scope,row(p,scope,kind,asset).id,{...observe,...raw});
const initial=()=>point(point(twoPorts(),"A","PIPE_INVERT",0,0,100),"B","PIPE_INVERT",3,4,99.5);
const candidate=p=>E.assessNetwork(p).candidates.find(c=>c.id===physicalId);
const geometry=p=>E.assessGeometry(p,candidateScope);
const directive=(p,scope,kind,status,reason)=>C.setDecision(p,scope,row(p,scope,kind).id,status,reason);

test("01","all 430 original IDs have a versioned implementation record and the catalog bytes match the baseline",()=>{
 assert.equal(I.hashText(original),C.CATALOG_HASH);
 assert.equal(execFileSync("git",["hash-object","data/field-catalog-v2.json"],{cwd:root,encoding:"utf8"}).trim(),
  "61e3da3383edb08d0a287be21e56c27450ae3d53");
 assert.deepEqual(manifest.fields.map(f=>f.id),catalog.fields.map(f=>f.id));
 assert.equal(manifest.schema,"subterra-catalog-implementation/1");
 assert.ok(manifest.fields.every(f=>f.entity&&f.type&&f.unit&&f.sourceValidation&&f.applicability.length&&f.purpose));
 assert.equal(manifest.fields.find(f=>f.id==="DEF-022").status,"UNSUPPORTED");
 assert.deepEqual(manifest.fields.find(f=>f.id==="DEF-022").consumers,[]);
});
test("02","the 88 required, 324 conditional and 18 optional classifications remain exact",()=>{
 const counts={R:0,C:0,O:0};
 manifest.fields.forEach((f,i)=>{assert.equal(f.requirement,catalog.fields[i].requirement);counts[f.requirement]++;});
 assert.deepEqual(counts,{R:88,C:324,O:18});
});
test("03","cover-only projects receive focused R0 and selected-asset R1 requirements",()=>{
 const empty=C.assess(newProject(),{}),unconfirmed=C.assess(covers({confirm:false}),A);
 assert.ok(empty.rows.every(r=>r.round==="R0"));
 assert.ok(unconfirmed.rows.every(r=>r.round==="R0"));
 const result=C.assess(covers(),A);
 assert.ok(result.rows.length<10);
 assert.deepEqual(result.rows.filter(r=>r.round==="R1").map(r=>r.kind),["OPENING_INVENTORY","CHAMBER_CENTER"]);
 assert.ok(result.rows.every(r=>r.round!=="R3"));
});
test("04","applicability responds to parent scope, opening, candidate and compatible inputs",()=>{
 const p=twoPorts();
 const one=C.assess(p,aPort), both=C.assess(p,candidateScope);
 assert.equal(one.rows.filter(r=>r.kind==="PIPE_INVERT").length,1);
 assert.equal(both.rows.filter(r=>r.kind==="PIPE_INVERT").length,2);
 assert.ok(!both.rows.some(r=>r.kind==="GROUND_SURFACE_POINT"));
 assert.ok(C.assess(initial(),candidateScope).rows.some(r=>r.kind==="GROUND_SURFACE_POINT"));
 const reordered={...p,manholes:[...p.manholes].reverse()};
 assert.deepEqual(C.assess(reordered,candidateScope),both);
});
test("05","structured checklist capture reaches network and geometry without separate XYZ entry",()=>{
 let p=newProject();
 p=save(p,{},"COVER_ENTRY",{id:"A",x:0,y:0,z:103});
 p=save(p,{},"COVER_ENTRY",{id:"B",x:3,y:4,z:103});
 p=save(p,{},"SURVEY_INVENTORY",{confirm:true});
 p=save(p,A,"OPENING_INVENTORY",{id:"P",role:"OUTLET",condition:"OPEN"});
 p=save(p,{assetId:"B"},"OPENING_INVENTORY",{id:"P",role:"INLET",condition:"OPEN"});
 p=save(p,aPort,"OPENING_CENTER",{x:.2,y:.2,z:100.3});
 p=save(p,aPort,"PIPE_AXIS_POINT",{x:1.2,y:.2,z:100.3});
 p=save(p,aPort,"PIPE_INVERT",{x:0,y:0,z:100});
 p=save(p,bPort,"PIPE_INVERT",{x:3,y:4,z:99.5});
 assert.equal(candidate(p).features.openingDirectionFrom.value,90);
 assert.equal(candidate(p).features.chordGrade.value,10);
 p=save(p,aPort,"GROUND_SURFACE_POINT",{x:0,y:0,z:103});
 p=save(p,aPort,"PIPE_EXTERNAL_CROWN",{x:0,y:0,z:100.5});
 p=save(p,aPort,"SECTION",{shape:"CIRCULAR",diameterM:.4,diameterDefinition:"VERTICAL_INTERNAL"});
 assert.equal(geometry(p).endpoints[0].references.INTERNAL_INVERT.depth.value,3);
 assert.equal(geometry(p).endpoints[0].references.INTERNAL_CROWN.level.value,100.4);
 assert.equal(geometry(p).endpoints[0].references.EXTERNAL_CROWN.depth.value,2.5);
 for(const scope of [aPort,bPort])p=save(p,scope,"DIAMETER",{diameterMm:400});
 for(const scope of [aPort,bPort])p=save(p,scope,"MATERIAL",{material:"clay"});
 assert.equal(candidate(p).features.material.value,"MATCH");
 assert.equal(candidate(p).features.diameter.value,"MATCH");
 assert.equal(candidate(p).physicalContinuity,"UNVERIFIED");
 assert.equal(p.fieldValues.length,0);
});
test("06","eligible XYZ closes its item and the workflow rejects duplicate capture",()=>{
 const p=initial(),task=row(p,aPort,"PIPE_INVERT");
 assert.equal(task.state,"COMPLETED");
 assert.equal(task.capture,null);
 assert.equal(task.evidence.length,1);
 assert.throws(()=>save(p,aPort,"PIPE_INVERT",{x:0,y:0,z:100}),/closes/);
 assert.throws(()=>save(p,aPort,"PIPE_INVERT",{x:0,y:0,z:100,correctionReason:"Recheck"}),/already recorded/);
});
test("07","unknown, inaccessible and not applicable remain separate and create no numeric value",()=>{
 let p=twoPorts();
 p=directive(p,aPort,"PIPE_INVERT","UNKNOWN","");
 p=directive(p,aPort,"OPENING_CENTER","NOT_ACCESSIBLE","Submerged from the permitted viewing position");
 p=directive(p,aPort,"PIPE_AXIS_POINT","NOT_APPLICABLE","No visible outward segment in this inspection");
 assert.deepEqual(["PIPE_INVERT","OPENING_CENTER","PIPE_AXIS_POINT"].map(k=>row(p,aPort,k).state),
  ["UNKNOWN","NOT_ACCESSIBLE","NOT_APPLICABLE"]);
 assert.equal(p.points.length,0);
 assert.equal(candidate(p).features.chordGrade.value,null);
});
test("08","invalid values, units, frames and parent scope cannot drive engineering calculations",()=>{
 const p=twoPorts();
 assert.throws(()=>save(p,aPort,"PIPE_INVERT",{x:0,y:0,z:100,horizontalUnit:"ft"}),/UNSUPPORTED_OR_UNKNOWN_UNITS/);
 assert.throws(()=>save(p,aPort,"PIPE_INVERT",{x:0,y:0,z:Infinity}),/NONFINITE_XYZ/);
 assert.throws(()=>save(p,aPort,"PIPE_INVERT",{x:0,y:0,z:100,sourceFrame:{id:"WRONG",version:"1"}}),/UNKNOWN_REFERENCE_FRAME/);
 const task=row(p,aPort,"PIPE_INVERT");
 assert.throws(()=>C.capture(p,bPort,task.id,{...observe,x:0,y:0,z:100}),/outside/);
 assert.throws(()=>save(p,aPort,"DIAMETER",{diameterMm:-10}),/valid scoped opening attribute/);
 assert.equal(candidate(p).features.chordGrade.value,null);
});
test("09","contradictory XYZ is actionable and a documented correction updates grade while retaining source history",()=>{
 let p=point(initial(),"B","PIPE_INVERT",3,4,99);
 const conflict=row(p,bPort,"PIPE_INVERT");
 assert.equal(conflict.state,"CONFLICTING"); assert.equal(conflict.evidence.length,2);
 assert.match(conflict.why,/Confirm the point definition/);
 const inaccessible=directive(p,bPort,"PIPE_INVERT","NOT_ACCESSIBLE","No permitted sightline to reconcile the samples");
 assert.equal(row(inaccessible,bPort,"PIPE_INVERT").state,"CONFLICTING");
 assert.equal(row(inaccessible,bPort,"PIPE_INVERT").decision.status,"NOT_ACCESSIBLE");
 assert.equal(row(inaccessible,bPort,"PIPE_INVERT").capture,null);
 assert.throws(()=>save(p,bPort,"PIPE_INVERT",{x:3,y:4,z:98}),/Provide a reason/);
 p=save(p,bPort,"PIPE_INVERT",{x:3,y:4,z:98,correctionReason:"Corrected the internal bottom reference"});
 assert.equal(row(p,bPort,"PIPE_INVERT").state,"COMPLETED");
 assert.equal(p.points.filter(pt=>pt.assetId==="B").length,3);
 assert.deepEqual(p.points.at(-1).checklistCorrection.supersedes,conflict.evidence.map(e=>e.id).sort(I.order));
 assert.equal(candidate(p).features.chordGrade.value,40);
});
test("10","descriptive completion cannot alter route coverage or verification",()=>{
 const p=initial(),before=E.assess(p);
 const noted=C.saveDescriptive(p,"PRJ-003",{}, {...observe,value:"Example utility owner"});
 assert.equal(noted.fieldValues.at(-1).value,"Example utility owner");
 assert.equal(E.assess(noted).score,before.score);
 assert.deepEqual(E.assess(noted).route,before.route);
 assert.equal(candidate(noted).status,candidate(p).status);
 assert.throws(()=>C.saveDescriptive(p,"OPN-020",aPort,{...observe,value:"0"}),/supported descriptive/);
});
test("11","inaccessible items require a reason and never demand entry or fabricate an observation",()=>{
 let p=covers();
 assert.match(row(p,A,"CHAMBER_CENTER").instruction,/non-entry/);
 assert.throws(()=>directive(p,A,"CHAMBER_CENTER","NOT_ACCESSIBLE",""),/Provide a reason/);
 p=directive(p,A,"CHAMBER_CENTER","NOT_ACCESSIBLE","Locked cover, no permitted remote view");
 assert.equal(row(p,A,"CHAMBER_CENTER").capture,null);
 assert.equal(p.points.length,0);
 assert.throws(()=>save(p,A,"CHAMBER_CENTER",{x:0,y:0,z:0}),/disposition closes/);
});
test("12","advanced detection stays conditional and scoped evidence is reflected after review and revocation",()=>{
 let p=initial();
 assert.equal(row(p,candidateScope,"TRACE").capture,null);
 assert.match(row(p,candidateScope,"TRACE").why,/No advanced method/);
 let sectorOnly=E.evidence(p,{...observe,type:"SONDE_TRACE",ref:"SECTOR-ONLY",originatorId:"TEST-ORIGINATOR"});
 const sectorSource=sectorOnly.evidence[0].id;
 sectorOnly=point(sectorOnly,"A","PIPE_TRACE_POINT",1.5,2,99.75,{openingId:null,evidenceSourceId:sectorSource,method:"SONDE",sequence:1});
 sectorOnly=E.reviewEvidence(sectorOnly,{evidenceSourceId:sectorSource,action:"REVIEW",reviewerId:"TEST-REVIEWER",reviewRef:"TEST-REF"});
 assert.equal(row(sectorOnly,candidateScope,"TRACE").state,"CONDITIONAL");
 p=C.setMethods(p,["SONDE"]);
 assert.equal(row(p,candidateScope,"TRACE").state,"CONDITIONAL");
 assert.equal(row(twoPorts(),candidateScope,"CONTINUITY").capture,null);
 assert.throws(()=>save(p,candidateScope,"TRACE",{sourceOnly:true,method:"GPR",ref:"TEST-GPR"}),/unavailable/);
 p=save(p,candidateScope,"TRACE",{sourceOnly:true,method:"SONDE",ref:"TEST-SONDE",originatorId:"TEST-ORIGINATOR"});
 const traceId=p.evidence.at(-1).id;
 p=save(p,candidateScope,"TRACE",{evidenceSourceId:traceId,manholeId:"A",sequence:1,x:1.5,y:2,z:99.75});
 assert.equal(p.points.at(-1).openingId,"P");
 assert.throws(()=>save(p,candidateScope,"TRACE",{evidenceSourceId:traceId,manholeId:"A",sequence:1,x:1.5,y:2,z:99.75}),/Duplicate/);
 p=save(p,candidateScope,"CONTINUITY",{ref:"TEST-CCTV",originatorId:"TEST-ORIGINATOR"});
 const document=p.evidence.at(-1).id;
 const review={evidenceSourceId:document,action:"REVIEW",reviewerId:"TEST-REVIEWER",reviewRef:"TEST-REVIEW"};
 p=save(p,candidateScope,"REVIEW",review);
 assert.equal(row(p,candidateScope,"CONTINUITY").state,"COMPLETED");
 assert.equal(candidate(p).features.continuity.value,"DOCUMENTED_ENDPOINT_CONTINUITY");
 p=save(p,candidateScope,"REVIEW",{...review,action:"REVOKE"});
 assert.equal(row(p,candidateScope,"CONTINUITY").state,"CONDITIONAL");
 assert.equal(candidate(p).features.continuity.value,null);
});
test("13","scoped dispositions, settings, capture and previous hashes survive export/import and reassessment",()=>{
 let p=E.saveGeometryAssessment(E.saveNetworkAssessment(initial()),candidateScope);
 p=C.setSelection(C.setMethods(p,["CCTV"]),candidateScope);
 p=directive(p,candidateScope,"TRACE","NOT_APPLICABLE","No safe remote access to this span");
 p=save(p,bPort,"PIPE_INVERT",{x:3,y:4,z:99,correctionReason:"Reconciled the physical reference"});
 const restored=E.importProject(JSON.parse(JSON.stringify(p)));
 assert.deepEqual(restored.checklist,p.checklist);
 assert.deepEqual(restored.geometryAssessments,p.geometryAssessments);
 assert.deepEqual(restored.networkAssessments,p.networkAssessments);
 assert.deepEqual(C.assess(restored,candidateScope),C.assess(p,candidateScope));
 assert.equal(candidate(restored).features.chordGrade.value,20);
 const damaged=structuredClone(p);damaged.checklist.decisions[0].id='["TRACE",null,null,"BAD"]';
 assert.throws(()=>E.importProject(damaged),/scoped checklist disposition/);
});
test("14","previous deterministic acceptance remains operational; Chromium tests cover the prior browser gates",()=>{
 const run=file=>execFileSync(process.execPath,[file],{cwd:root,encoding:"utf8"});
 assert.equal([...run("tests/test-task-02.js").matchAll(/^PASS AT-02-/gm)].length,29);
 assert.match(run("tests/test-v2.js"),/SUBTERRA v2 QA passed/);
});
