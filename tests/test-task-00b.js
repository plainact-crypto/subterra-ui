/* Software acceptance cases with independently specified geometry and covariance examples. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {createHash}=require("node:crypto"),{execFileSync}=require("node:child_process");
const {frame,metric}=require("./survey-fixtures.cjs");
const root=path.resolve(__dirname,".."),read=file=>fs.readFileSync(path.join(root,file),"utf8"),window={};
for(const file of ["v2-integrity.js","v2-survey.js","v2-engine.js"])new Function("window",read(file))(window);
const {SubterraV2:E,SubterraIntegrity:I,SubterraSurvey:S}=window;
const test=(n,description,fn)=>{fn();console.log("PASS AT-00B-"+n+" — "+description);};
const wgs={...frame,id:"UTM-17",horizontalCrs:"EPSG:32617",horizontalDatum:"EPSG:6326",northReference:"GRID_NORTH"};
const field={...metric,sourceClass:"FIELD_OBSERVED",method:"TOTAL_STATION",evidenceRef:"TEST-ONLY",sigmaXY:.02,sigmaZ:.01};
const create=(surveyFrame=frame)=>E.project({name:"Synthetic software test",frame:surveyFrame,targetXY:.03,targetZ:.025});
const source=f=>({id:f.id,version:f.version});
function pair(project=create(),a=[0,0,110],b=[3,4,109]){
 const ref={sourceFrame:source(project.survey.frames[0])};
 for(const [id,[x,y,z]] of [["A",a],["B",b]])project=E.addManhole(project,{...field,...ref,id,x,y,z});
 project=E.setPair(project,"A","B");
 return E.setSurfaceSurveyComplete(project,true);
}
function portals(p){
 p=E.addOpening(p,"A",{...field,id:"OUT",role:"OUTLET"});
 return E.addOpening(p,"B",{...field,id:"IN",role:"INLET"});
}
function measure(p,manholeId,kind,x,y,z,options={}){
 return E.addPoint(p,{...field,sourceFrame:source(p.survey.frames[0]),manholeId,
  openingId:manholeId==="A"?"OUT":"IN",kind,x,y,z,...options});
}
const hasIssue=(obs,issue)=>assert.ok(obs.calculationIssues.includes(issue),obs.calculationIssues.join(", "));
const bundle=read("data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json");

test("01","explicit local metric XYZ is accepted",()=>{
 const p=pair(),r=E.assess(p),cover=p.manholes[0].cover;
 assert.equal(r.survey.frame.horizontalCrs,"LOCAL_METRIC");
 assert.deepEqual(cover.raw,{x:0,y:0,z:110,horizontalUnit:"m",verticalUnit:"m"});
 assert.equal(cover.calculationStatus,"METRIC_COMPATIBLE");
 assert.equal(cover.pointDefinition,"COVER_CENTER");
 assert.equal(cover.assetId,"A");
 assert.equal(cover.projectId,p.id);
 assert.equal(r.route.lengthM,5);
});
test("02","supported WGS 84 UTM requires explicit datum and frame metadata",()=>{
 const p=pair(create(wgs),[500000,3900000,80],[500003,3900004,79]);
 const r=E.assess(p);
 assert.equal(r.route.lengthM,5);
 assert.equal(r.route.northReference,"GRID_NORTH");
 assert.equal(r.survey.frame.horizontalDatum,"EPSG:6326");
 assert.equal(r.survey.frame.registry,S.REGISTRY);
 assert.throws(()=>create({...wgs,horizontalDatum:"OTHER"}),/EPSG:6326/);
 assert.equal(create({...wgs,horizontalCrs:"EPSG:32760"}).survey.frames[0].horizontalCrs,"EPSG:32760");
});
test("03","geographic EPSG:4326 and degree-like UTM XY are barred from metric geometry",()=>{
 assert.throws(()=>create({...wgs,horizontalCrs:"EPSG:4326"}),/Geographic longitude and latitude/);
 const p=pair(create(wgs),[-78.65,35.79,80],[500003,3900004,79]);
 hasIssue(p.manholes[0].cover,"OUTSIDE_SUPPORTED_UTM_COORDINATE_RANGE");
 assert.equal(E.assess(p).route,null);
});
test("04","unsupported CRS, unknown units and missing version cannot enter metric calculations",()=>{
 assert.throws(()=>create({...wgs,horizontalCrs:"EPSG:32661"}),/Unsupported horizontal CRS/);
 assert.throws(()=>create({...frame,horizontalUnit:"ft"}),/metre units/);
 let p=E.addManhole(create(),{...field,id:"A",x:0,y:0,z:0,horizontalUnit:null});
 hasIssue(p.manholes[0].cover,"UNSUPPORTED_OR_UNKNOWN_UNITS");
 p=E.addManhole(p,{...field,id:"B",x:3,y:4,z:0,sourceFrame:{id:frame.id}});
 hasIssue(p.manholes[1].cover,"UNKNOWN_REFERENCE_FRAME");
 p=E.setSurfaceSurveyComplete(E.setPair(p,"A","B"),true);
 assert.equal(E.assess(p).route,null);
});
test("05","registered incompatible horizontal frames are retained and quarantined",()=>{
 let p=E.registerFrame(create(),wgs);
 p=E.addManhole(p,{...field,id:"A",x:0,y:0,z:50});
 p=E.addManhole(p,{...field,id:"B",sourceFrame:source(wgs),x:500000,y:3900000,z:51});
 p=E.setSurfaceSurveyComplete(E.setPair(p,"A","B"),true);
 const cover=p.manholes[1].cover;
 hasIssue(cover,"INCOMPATIBLE_HORIZONTAL_FRAME");
 assert.equal(cover.raw.x,500000);
 assert.equal(cover.normalized,null);
 assert.equal(E.assess(p).route,null);
});
test("06","a second vertical benchmark cannot supply compatible invert fall",()=>{
 const other={...frame,id:"OTHER-Z",verticalReference:"OTHER-BM"};
 let p=E.registerFrame(portals(pair()),other);
 p=measure(p,"A","PIPE_INVERT",0,0,100);
 p=measure(p,"B","PIPE_INVERT",3,4,99,{sourceFrame:source(other)});
 hasIssue(p.points[1],"INCOMPATIBLE_VERTICAL_REFERENCE");
 const r=E.assess(p);
 assert.equal(r.route.invertFromZ,100);
 assert.equal(r.route.invertToZ,null);
 assert.equal(r.route.gradePercent,null);
 assert.equal(r.route.geometry[1].z,null);
});
test("07","three-four-five plan chord and half-metre fall reproduce 5 m, 36.9 degrees and 10 percent",()=>{
 let p=portals(pair());
 p=E.documentBenchmark(p,frame.id,"TEST-BENCHMARK-DOCUMENT");
 p=measure(measure(p,"A","PIPE_INVERT",0,0,100),"B","PIPE_INVERT",3,4,99.5);
 const r=E.assess(p);
 assert.equal(r.route.lengthM,5);
 assert.equal(r.route.bearingDeg,36.9);
 assert.equal(r.route.gradePercent,10);
 assert.deepEqual(E.assess(E.importProject(JSON.parse(JSON.stringify(p)))),r);
 assert.equal(E.inputHash({...p,points:p.points.slice().reverse()}),E.inputHash(p));
});
test("08","opening, invert, crown and surface remain physically distinct observations",()=>{
 let p=portals(pair());
 p=measure(p,"A","OPENING_CENTER",1,0,101);
 p=measure(p,"A","PIPE_INVERT",1.5,0,100);
 p=measure(p,"A","PIPE_CROWN",1,0,102);
 p=measure(p,"B","GROUND_SURFACE_POINT",3,4,109,{openingId:null});
 assert.equal(new Set(p.points.map(pt=>pt.observationId)).size,4);
 assert.deepEqual(p.points.map(pt=>pt.pointDefinition),["OPENING_CENTER","PIPE_INVERT","PIPE_CROWN","GROUND_SURFACE_POINT"]);
 assert.equal(p.points[0].normalized.x,1);
 const v=E.assess(p).route.geometry[0];
 assert.deepEqual([v.x,v.y,v.z],[1.5,0,100]);
 assert.deepEqual(v.observationIds,[p.points[1].observationId]);
 assert.equal(v.formula,"IDENTITY_INVERT_XYZ");
 assert.equal(v.geometryStatus,"CONNECTOR_ENDPOINT");
});
test("09","opening center contributes XY only when buried Z is unknown",()=>{
 const p=measure(portals(pair()),"A","OPENING_CENTER",.5,0,101);
 const r=E.assess(p);
 assert.deepEqual(r.route.geometry.map(v=>v.z),[null,null]);
 assert.equal(r.route.geometry[0].formula,"PLAN_XY_WITH_UNKNOWN_BURIED_Z");
 assert.equal(r.route.geometry[0].x,.5);
 assert.equal(r.route.gradePercent,null);
});
test("10","coincident XY yields zero plan length and null bearing and grade",()=>{
 let p=portals(pair(create(),[0,0,103],[0,0,102]));
 p=measure(measure(p,"A","PIPE_INVERT",0,0,100),"B","PIPE_INVERT",0,0,99);
 const r=E.assess(p);
 assert.equal(r.route.lengthM,0);
 assert.equal(r.route.bearingDeg,null);
 assert.equal(r.route.gradePercent,null);
});
test("11","uncertainty units and covariance are validated using independent matrix examples",()=>{
 const make=matrix=>({matrix,unit:"m²"});
 const rankOne=make([[1,1,1],[1,1,1],[1,1,1]]);
 const twoPositiveOneNegative=make([[1,0,2],[0,1,0],[2,0,1]]);
 const positiveMinorsNegativeDet=make([[1,.9,.9],[.9,1,-.9],[.9,-.9,1]]);
 const asymmetric=make([[1,.1,0],[.2,1,0],[0,0,1]]);
 assert.equal(S.covarianceValid(rankOne),true); // eigenvalues 3, 0, 0
 assert.equal(S.covarianceValid(twoPositiveOneNegative),false); // eigenvalues 3, 1, -1
 assert.equal(S.covarianceValid(positiveMinorsNegativeDet),false); // eigenvalues 1.9, 1.9, -0.8
 assert.equal(S.covarianceValid(asymmetric),false);
 assert.equal(S.covarianceValid(make([[1,0,0],[0,0,1e-9],[0,1e-9,0]])),false);
 assert.equal(S.covarianceValid(make([[1,0,0],[0,1,0],[0,0,-1e-13]])),true);
 assert.equal(S.covarianceValid({...rankOne,unit:"ft²"}),false);
 let p=portals(pair());
 p=measure(p,"A","PIPE_INVERT",0,0,100,{covariance:positiveMinorsNegativeDet});
 p=measure(p,"B","PIPE_INVERT",3,4,99,{uncertaintyUnit:"ft"});
 p=measure(p,"B","PIPE_INVERT",3,4,99,{sigmaZ:-1});
 p=measure(p,"A","PIPE_INVERT",0,0,100,{covariance:rankOne,sigmaXY:null,sigmaZ:null});
 assert.ok(p.points.slice(0,3).every(pt=>pt.calculationStatus==="QUARANTINED"));
 assert.equal(p.points[3].calculationStatus,"METRIC_COMPATIBLE");
 assert.equal(E.assess(p).route.gradePercent,null);
});
test("12","unknown uncertainty and covariance are preserved as null",()=>{
 const p=measure(portals(pair()),"A","PIPE_INVERT",0,0,100,{sigmaXY:null,sigmaZ:null});
 assert.deepEqual(p.points[0].uncertainty,{horizontal:null,vertical:null,covariance:null,groupId:null});
 assert.ok(p.points[0].normalized);
 assert.equal(E.assess(p).route.xyInputSigmaM,null);
});
test("13","benchmark, calibration and control declarations cannot authenticate control or closure",()=>{
 let p=pair();
 assert.equal(p.survey.benchmarks[0].status,"DECLARED");
 p=E.addControl(p,{...field,controlPointId:"CP-X",benchmarkId:frame.verticalReference,x:1,y:2,z:3,
  instrumentRef:"TEST-INSTRUMENT",observerRef:"TEST-OBSERVER",calibrationRef:"TEST-REFERENCE",sessionRef:"TEST-SESSION",
  verificationStatus:"INDEPENDENTLY_VERIFIED",calibrationStatus:"VALIDATED"});
 assert.equal(p.survey.controls[0].calibrationStatus,"DOCUMENT_REFERENCE_RECORDED");
 assert.equal(p.survey.controls[0].benchmarkStatus,"DECLARED");
 p=E.documentBenchmark(p,frame.id,"TEST-BENCHMARK-DOCUMENT");
 const r=E.assess(p);
 assert.equal(r.survey.control.benchmarks[0].status,"DOCUMENTED");
 assert.equal(r.survey.control.benchmarks[0].independentCheck,"NOT_ESTABLISHED");
 assert.equal(r.survey.control.verificationStatus,"INDEPENDENT_VERIFICATION_NOT_ESTABLISHED");
 assert.equal(r.survey.control.controls[0].verificationStatus,"UNREVIEWED");
 assert.equal(r.survey.control.closureStatus,"NOT_ESTABLISHED");
});
test("14","quoted CSV round-trips fields and rejects malformed and duplicate records",()=>{
 const row=I.surveyCsv('id,x,y,z,evidenceRef,pointDefinition,sourceFrameId,sourceFrameVersion,horizontalUnit,verticalUnit\r\n"A,1",1,2,3,"One ""quoted""\nreference",COVER_CENTER,TEST-FRAME,1,m,m\r\n')[0];
 assert.equal(row.id,"A,1");
 assert.equal(row.evidenceRef,'One "quoted"\nreference');
 assert.equal(row.pointDefinition,"COVER_CENTER");
 assert.deepEqual(row.sourceFrame,metric.sourceFrame);
 assert.throws(()=>I.surveyCsv('id,x,y,z\nA,NaN,2,3'),/invalid x/);
 assert.throws(()=>I.surveyCsv('id,x,y,z\nA,0x10,2,3'),/invalid x/);
 assert.throws(()=>I.surveyCsv('id,x,y,z\nA,1,2,3\na,2,3,4'),/duplicate/i);
 assert.throws(()=>I.surveyCsv('id,x,y,z,observationId\nA,1,2,3,SAME\nB,2,3,4,SAME'),/duplicate/i);
 assert.throws(()=>I.surveyCsv('id,x,y,z\n"A"x,1,2,3'),/quoting/);
});
test("15","JSON round-trip retains raw, normalized and quarantined observations and their provenance",()=>{
 let p=portals(pair());
 p=measure(p,"A","PIPE_INVERT",1,2,99,{covarianceGroupId:"TEST-GROUP"});
 p=measure(p,"B","PIPE_INVERT",2,3,98,{verticalUnit:"ft",sourceClass:"HISTORICAL_RECORD"});
 const loaded=E.importProject(JSON.parse(JSON.stringify(p)));
 assert.deepEqual(loaded,p);
 assert.equal(loaded.points[0].normalized.verticalUnit,"m");
 assert.equal(loaded.points[0].uncertainty.groupId,"TEST-GROUP");
 assert.equal(loaded.points[0].evidenceRef,"TEST-ONLY");
 assert.equal(loaded.points[1].raw.verticalUnit,"ft");
 assert.equal(loaded.points[1].sourceClass,"HISTORICAL_RECORD");
 assert.equal(loaded.points[1].normalized,null);
 assert.equal(loaded.points[1].calculationStatus,"QUARANTINED");
 const legacy=E.importProject({...p,survey:null,manholes:p.manholes.map(m=>({id:m.id,x:m.cover.raw.x,y:m.cover.raw.y,z:m.cover.raw.z,openings:m.openings})),points:[]});
 assert.equal(E.assess(legacy).route,null);
 let declared=E.registerFrame(legacy,frame);
 assert.equal(E.assess(declared).route,null);
 for(const m of declared.manholes)declared=E.reconcileReference(declared,m.cover.observationId,{ref:"TEST-DOCUMENT",
  sourceFrame:metric.sourceFrame,horizontalUnit:"m",verticalUnit:"m"});
 assert.equal(E.assess(declared).route.lengthM,5);
 assert.equal(declared.manholes[0].cover.raw.horizontalUnit,null);
});
test("16","pinned NCSF has a synthetic working frame and unconfirmed original datum",()=>{
 const p=E.importSimulationStage(bundle,3),r=E.assess(p),original=JSON.parse(bundle).stages[3].project;
 assert.deepEqual(p.rounds,original.rounds);
 assert.equal(r.survey.frame.horizontalCrs,"EPSG:32617");
 assert.equal(r.survey.frame.verticalKind,"SIMULATION_REFERENCE");
 assert.equal(r.survey.historicalVerticalDatum.status,"UNCONFIRMED");
 assert.equal(r.simulationFlag,true);
 assert.ok(p.manholes.every(m=>m.cover.sourceClass==="SIMULATED"));
 assert.equal(E.assess(E.importProject(original)).route,null);
 assert.throws(()=>E.importSimulationStage(bundle+" ",3),/pinned original/);
});
test("17","the complete TASK 00A acceptance suite still passes",()=>{
 const messages=["tests/test-task-00a.js","tests/test-ncsf-ui.js"].map(file=>execFileSync(process.execPath,[file],{cwd:root,encoding:"utf8"})).join("\n");
 const passes=[...messages.matchAll(/^PASS AT-00A-(\d\d) /gm)].map(m=>Number(m[1])).sort((a,b)=>a-b);
 assert.deepEqual(passes,Array.from({length:19},(_,i)=>i+1));
});
test("18","full snapshot replay binds frame, raw coordinates and uncertainty metadata",()=>{
 let p=portals(pair());
 p=measure(p,"A","PIPE_INVERT",0,0,105,{covariance:{unit:"m²",matrix:[[.04,0,0],[0,.01,0],[0,0,.01]]},covarianceGroupId:"TEST-GROUP"});
 p=measure(p,"B","PIPE_INVERT",3,4,104);
 const saved=E.nextRound(p).rounds[0],reordered=structuredClone(saved);
 reordered.data.points.reverse();
 assert.equal(saved.engineVersion,"2.3.0");
 assert.deepEqual(E.replaySnapshot(reordered),saved.result);
 assert.deepEqual(saved.result.survey.frame,E.assess(p).survey.frame);
 assert.equal(saved.data.points[0].uncertainty.covariance.unit,"m²");
 assert.equal(saved.result.route.geometry[0].observationUncertainty.groupId,"TEST-GROUP");
 const altered=structuredClone(saved);
 altered.data.points[0].raw.z=104;
 assert.throws(()=>E.replaySnapshot(altered),/integrity/);
 const wrongFrame=structuredClone(saved);
 wrongFrame.data.survey.frames[0].verticalReference="OTHER";
 assert.throws(()=>E.replaySnapshot(wrongFrame),/benchmark|integrity/i);
});
test("20","all original datasets match the approved baseline Git blob identities",()=>{
 const baseline={
  "NC_State_Fairgrounds_All_87_Manholes_103_GIS_Pipes.json":"da7f1c6fce1a4ada619a7fbd97e9a852a8f0e8f9",
  "SUBTERRA_Synthetic_Total_Station_Example.csv":"0eeea9f361ca52954c5f577fde6c9b74bad90e78",
  "demo/NCSF_103_Historical_Pipes_HOLDOUT.json":"4c57d976f6752eb8ec7bd26461e49851ac7dfef4",
  "demo/NCSF_87_MH_Pipe56_Four_Rounds.json":"d577539aabf15c2628decfc92ddb34b90c14d6b3",
  "demo/NCSF_87_Manholes_Historical_Source.json":"54d658fee9ab2c27d00579149a6f4b70cc144448",
  "field-catalog-v2.json":"61e3da3383edb08d0a287be21e56c27450ae3d53",
  "independent-evidence/NCSF_PIPE56_phase2c_sources_v1.json":"7251ff97835f25c8962550e12c5b1a551f4c2937",
  "independent-evidence/README_PIPE56_Phase2C.md":"93847c61af152023c1999788476afae67dce66f4",
  "validation-protocol/NCSF_PIPE56_phase1_protocol_v1.json":"6a52754e4d31bba322fe3b2c17839924488ba409",
  "validation-protocol/NCSF_PIPE56_phase2a_method_v1.json":"7f288a6c1e38a4483bda781769a4140d863a51dd",
  "validation-reference/NCSF_PIPE56_reference_v1.json":"1fdecae8ef09b12e7474bd08fa3e704dc1bd8d72"
 };
 const dir=path.join(root,"data");
 const files=fs.readdirSync(dir,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
  .map(e=>path.relative(dir,path.join(e.parentPath,e.name))).sort();
 assert.deepEqual(files,Object.keys(baseline).sort());
 for(const [file,hash] of Object.entries(baseline)){
  const bytes=fs.readFileSync(path.join(dir,file));
  assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),hash,file);
 }
});
