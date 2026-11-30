/* Independent analytical and provenance fixtures for TASK 02. No site measurements. */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {execFileSync}=require("node:child_process");
const {frame,metric}=require("./survey-fixtures.cjs");
const root=path.resolve(__dirname,".."), read=file=>fs.readFileSync(path.join(root,file),"utf8");
const window={};
for(const file of ["v2-integrity.js","v2-survey.js","v2-network.js","v2-geometry.js","v2-engine.js"])
 new Function("window",read(file))(window);
const E=window.SubterraV2,G=window.SubterraGeometry,I=window.SubterraIntegrity;
const field={...metric,sourceClass:"FIELD_OBSERVED",method:"TOTAL_STATION",evidenceRef:"SYNTHETIC-ANALYTICAL-FIXTURE"};
const test=(id,title,run)=>{run();console.log("PASS AT-02-"+id+" — "+title);};
function point(p,id,kind,asset,x,y,z,extra={}){
 const openingId=["PIPE_INVERT","PIPE_CROWN","PIPE_INTERNAL_CROWN","PIPE_EXTERNAL_CROWN","PIPE_INTERNAL_CENTERLINE","OPENING_CENTER"].includes(kind)?"P":null;
 return E.addPoint(p,{...field,kind,observationId:id,manholeId:asset,openingId,x,y,z,...extra});
}
function project({a=[0,0],b=[3,4],invertA=100,invertB=99.5,crs=frame}={}){
 const sourceFrame={id:crs.id,version:crs.version};
 let p=E.project({name:"Analytical geometry fixture",frame:crs,targetXY:.03,targetZ:.025});
 for(const [asset,[x,y],z] of [["A",a,invertA],["B",b,invertB]]){
  p=E.addManhole(p,{...field,id:asset,observationId:"COVER-"+asset,x,y,z:103,sourceFrame});
  p=E.addOpening(p,asset,{...field,id:"P",role:asset==="A"?"OUTLET":"INLET",diameterMm:400});
  p=E.inventory(p,asset,true);
  if(z!=null)p=point(p,"INVERT-"+asset,"PIPE_INVERT",asset,x,y,z,{sourceFrame});
 }
 return E.setSurfaceSurveyComplete(E.setPair(p,"A","B"),true);
}
function candidate(p,reverse=false){
 return E.assessNetwork(p).candidates.find(c=>c.edgeId&&c.from.assetId===(reverse?"B":"A")).id;
}
function geometry(p,options={}){
 const {reverse=false,...config}=options;
 return E.assessGeometry(p,{candidateId:candidate(p,reverse),...config});
}
function ground(p,z=103){
 return point(p,"GROUND-A","GROUND_SURFACE_POINT","A",0,0,z);
}
const A=(result,ref)=>result.endpoints[0].references[ref];
const mid=result=>result.profile.rows.find(row=>row.t===.5);
const near=(value,expected)=>assert.ok(Number.isFinite(value)&&Math.abs(value-expected)<1e-10,
 "Expected "+expected+" and got "+value);
const section=(p,settings={})=>G.addSection(p,{invertId:"INVERT-A",shape:"CIRCULAR",diameterM:.4,
 diameterDefinition:"VERTICAL_INTERNAL",wallM:null,evidenceRef:"ANALYTICAL-VERTICAL-SECTION",sourceClass:"FIELD_OBSERVED",...settings});
const linear=(sampleIds=["GROUND-A","GROUND-B"])=>({mode:"LINEAR_PROFILE",sampleIds,documentationRef:"ANALYTICAL-PROFILE"});
const has=(items,value)=>assert.ok(items.includes(value),value);

test("01","3 m east and 4 m north give a 5 m plan chord",()=>{
 const r=geometry(project()); assert.equal(r.metrics.horizontal.value,5);
 assert.deepEqual(r.metrics.horizontal.observationIds,["INVERT-A","INVERT-B"]);
});
test("02","a 5 m horizontal chord and 12 m fall give a 13 m matching-reference spatial chord",()=>{
 const r=geometry(project({invertB:88}));
 assert.equal(r.metrics.spatial.value,13);
 assert.equal(r.metrics.spatialReference,"INTERNAL_INVERT");
 const p=point(project({invertB:null}),"OPEN-B","OPENING_CENTER","B",3,4,88);
 assert.equal(geometry(p).metrics.spatial.value,null);
});
test("03","a 0.5 m invert fall over 5 m gives positive 10 percent",()=>{
 const r=geometry(project()); assert.equal(r.metrics.signedInvertFall.value,.5);assert.equal(r.metrics.signedGradient.value,10);
});
test("04","reversed endpoints give reciprocal bearing and negative signed grade",()=>{
 const p=project(), r=geometry(p,{reverse:true}); near(r.metrics.bearing.value,216.86989764584402);
 near(geometry(p).metrics.bearing.value,36.86989764584402);assert.equal(r.metrics.signedGradient.value,-10);
 assert.equal(r.metrics.signedInvertFall.value,-.5);
});
test("05","unknown endpoint elevation leaves spatial chord and scenario unknown",()=>{
 const r=geometry(project({invertB:null}),{straight:true});assert.equal(r.metrics.spatial.value,null);
 assert.equal(r.scenario.status,"UNRESOLVED");assert.equal(mid(r).levels.INTERNAL_INVERT.value,null);
});
test("06","coincident XY leaves bearing and horizontal gradient undefined",()=>{
 const r=geometry(project({b:[0,0],invertB:98}),{straight:true});
 assert.equal(r.metrics.horizontal.value,0);assert.equal(r.metrics.spatial.value,2);
 assert.equal(r.metrics.bearing.value,null);assert.equal(r.metrics.signedGradient.value,null);assert.equal(r.scenario.status,"UNRESOLVED");
});
test("07","opening centre, invert, legacy crown and directional point stay distinct",()=>{
 let p=point(project(),"OPEN-A","OPENING_CENTER","A",.2,.4,101);
 p=point(p,"LEGACY-CROWN","PIPE_CROWN","A",0,0,101.5);
 const r=geometry(p);
 assert.deepEqual(A(r,"INTERNAL_INVERT").location,{x:0,y:0,z:100});
 assert.deepEqual(r.observations.find(o=>o.observation.observationId==="OPEN-A").value,{x:.2,y:.4,z:101});
 assert.equal(A(r,"INTERNAL_CROWN").level.value,null);
});
test("08","vertical internal diameter 0.4 m yields crown RL 100.4 m and centreline RL 100.2 m",()=>{
 const r=geometry(section(project()));
 near(A(r,"INTERNAL_CROWN").level.value,100.4);near(A(r,"INTERNAL_CENTERLINE").level.value,100.2);
 assert.equal(A(r,"INTERNAL_CROWN").level.geometryStatus,"CALCULATED_FROM_OBSERVATIONS");
 has(A(r,"INTERNAL_CROWN").level.evidenceRefs,"ANALYTICAL-VERTICAL-SECTION");
 const rectangle=geometry(section(project(),{shape:"NON_CIRCULAR"}));assert.equal(A(rectangle,"INTERNAL_CROWN").level.value,null);
});
test("09","unknown wall prevents derivation while a directly observed external crown remains eligible",()=>{
 const p=section(project());
 assert.equal(A(geometry(p),"EXTERNAL_CROWN").level.value,null);
 const r=geometry(point(p,"EC-A","PIPE_EXTERNAL_CROWN","A",0,0,100.5));
 assert.equal(A(r,"EXTERNAL_CROWN").level.value,100.5);assert.equal(A(r,"EXTERNAL_CROWN").level.geometryStatus,"OBSERVED");
 const wall=section(project(),{wallM:.1,wallDefinition:"VERTICAL_CROWN_OFFSET"});
 near(A(geometry(wall),"EXTERNAL_CROWN").level.value,100.5);
 const normal=section(project(),{wallM:.1,wallDefinition:"NORMAL_WALL_THICKNESS"});
 assert.equal(A(geometry(normal),"EXTERNAL_CROWN").level.value,null);
});
test("10","co-located ground RL 103 m and invert RL 100 m yield 3 m invert depth",()=>{
 const r=geometry(ground(project()));
 assert.equal(A(r,"INTERNAL_INVERT").depth.value,3);
 assert.deepEqual(A(r,"INTERNAL_INVERT").depth.observationIds,["GROUND-A","INVERT-A"]);
});
test("11","co-located external crown RL 100.5 m yields 2.5 m cover",()=>{
 const r=geometry(point(ground(project()),"EC-A","PIPE_EXTERNAL_CROWN","A",0,0,100.5));
 assert.equal(A(r,"EXTERNAL_CROWN").depth.value,2.5);
 assert.equal(A(r,"EXTERNAL_CROWN").depthDefinition,"EXTERNAL_CROWN_COVER");
});
test("12","missing compatible ground leaves depth unknown and cover ties are explicit and local",()=>{
 const p=project();assert.equal(A(geometry(p),"INTERNAL_INVERT").depth.value,null);
 const tied=geometry(p,{surface:{covers:[{id:"COVER-A",ref:"ANALYTICAL-COVER-GROUND-TIE"}]}});
 assert.equal(A(tied,"INTERNAL_INVERT").depth.value,3);
 assert.equal(tied.endpoints[1].references.INTERNAL_INVERT.depth.value,null);
 assert.equal(mid(tied).ground.value,null);
});
test("13","incompatible vertical benchmark cannot produce depth",()=>{
 const p=E.registerFrame(project(),{...frame,id:"FOREIGN",verticalReference:"FOREIGN-BM"});
 const r=geometry(point(p,"FOREIGN","GROUND_SURFACE_POINT","A",0,0,103,{sourceFrame:{id:"FOREIGN",version:"1"}}));
 assert.equal(A(r,"INTERNAL_INVERT").depth.value,null);
 has(r.observations.find(o=>o.observation.observationId==="FOREIGN").limitations,"INCOMPATIBLE_VERTICAL_REFERENCE");
});
test("14","a horizontally unrelated surface cannot directly establish depths",()=>{
 const p=point(project(),"SHIFTED","GROUND_SURFACE_POINT","A",0,.2,103);
 assert.equal(A(geometry(p),"INTERNAL_INVERT").depth.value,null);
 assert.equal(A(geometry(point(p,"EXT","PIPE_EXTERNAL_CROWN","A",0,.2,100.5)),"EXTERNAL_CROWN").depth.value,2.5);
});
test("15","negative depth is preserved and flagged and depths above 7 m remain geometric only",()=>{
 const r=geometry(ground(project(),99));
 assert.equal(A(r,"INTERNAL_INVERT").depth.value,-1);has(r.conflictFlags,"NEGATIVE_DEPTH_REQUIRES_RECONCILIATION");
 const deep=geometry(ground(project(),109));assert.equal(A(deep,"INTERNAL_INVERT").depth.value,9);
 has(deep.conflictFlags,"ABOVE_7_M_GEOMETRIC_DEPTH_ONLY");
 const conflict=geometry(point(ground(project()),"GROUND-DUP","GROUND_SURFACE_POINT","A",0,0,104));
 assert.equal(A(conflict,"INTERNAL_INVERT").depth.value,null);
 has(conflict.conflictFlags,"CONFLICTING_COLOCATED_SURFACE_ELEVATIONS");
});
test("16","linear and triangular surface evaluation reproduce independent elevation cases",()=>{
 const p=point(ground(project()),"GROUND-B","GROUND_SURFACE_POINT","B",3,4,105);
 const r=geometry(p,{surface:linear(),straight:true});
 near(mid(r).ground.value,104);near(mid(r).depths.INVERT_DEPTH.value,4.25);
 assert.equal(mid(r).ground.geometryStatus,"CALCULATED_FROM_OBSERVATIONS");
 let tin=point(project(),"TIN-1","GROUND_SURFACE_POINT","A",0,0,100);
 tin=point(tin,"TIN-2","GROUND_SURFACE_POINT","A",6,0,106);
 tin=point(tin,"TIN-3","GROUND_SURFACE_POINT","B",0,8,116);
 const surface={mode:"DECLARED_TIN",triangles:[["TIN-1","TIN-2","TIN-3"]],documentationRef:"ANALYTICAL-SURFACE"};
 const result=geometry(tin,{surface});near(mid(result).ground.value,105.5);
 assert.equal(result.profile.intervals[0].ground.length,2);
 const second=point(point(tin,"TIN-4","GROUND_SURFACE_POINT","B",7,0,106),"TIN-5","GROUND_SURFACE_POINT","B",1,8,116);
 const overlapping=geometry(second,{surface:{...surface,triangles:[...surface.triangles,["TIN-1","TIN-4","TIN-5"]]}});
 assert.equal(mid(overlapping).ground.value,null);has(overlapping.conflictFlags,"CONFLICTING_TERRAIN_CELLS");
});
test("17","surface evaluation outside supported interval remains unknown with explicit gaps",()=>{
 let p=point(project(),"INNER-1","GROUND_SURFACE_POINT","A",.75,1,103);
 p=point(p,"INNER-2","GROUND_SURFACE_POINT","B",2.25,3,105);
 const r=geometry(p,{surface:linear(["INNER-1","INNER-2"])});
 assert.equal(r.profile.rows[0].ground.value,null);assert.equal(r.profile.rows.at(-1).ground.value,null);
 near(mid(r).ground.value,104);assert.equal(r.profile.intervals.filter(i=>!i.ground).length,2);
});
test("18","explicit straight scenario gives XYZ (1.5, 2.0, 99.75) at 2.5 m plan chainage",()=>{
 const r=geometry(project(),{straight:true}); const row=mid(r);
 assert.deepEqual(row.xy,{x:1.5,y:2}); assert.equal(row.levels.INTERNAL_INVERT.value,99.75);
 assert.equal(row.chainageM,2.5); assert.equal(r.profile.actualPipeChainage,null);
});
test("19","nominal intermediate geometry carries hypotheses and cited inputs",()=>{
 const r=geometry(project(),{straight:true});const p=mid(r).levels.INTERNAL_INVERT;
 assert.equal(p.geometryStatus,"INFERRED_HYPOTHESIS");
 assert.deepEqual(p.observationIds,["INVERT-A","INVERT-B"]);assert.equal(p.candidateId,r.candidateId);
 has(p.assumptions,"USER_SELECTED_STRAIGHT_CONSTANT_GRADIENT");
});
test("20","underlying hidden alignment is unresolved even with a scenario",()=>{
 assert.equal(mid(geometry(project())).levels.INTERNAL_INVERT.value,null);
 const r=geometry(project(),{straight:true});assert.equal(r.hiddenAlignment.value,null);assert.equal(r.hiddenAlignment.geometryStatus,"UNRESOLVED");
 assert.ok(r.profile.unresolvedIntervals.every(i=>i.physicalContinuity==="UNRESOLVED"));
});
function traceProject(){
 let p=E.evidence(project(),{...field,type:"CCTV_TRACE",ref:"TEST-CCTV",originatorId:"TEST-ORIGINATOR",sampledPolylineRef:"TEST-ORDERED-XYZ",halfWidthM:.1});
 const source=p.evidence[0].id;
 for(const [id,asset,x,y,z,sequence] of [["TRACE-2","B",3,2,103,2],["TRACE-1","A",0,2,99,1]]){
  p=point(p,id,"PIPE_TRACE_POINT",asset,x,y,z,{method:"CCTV",evidenceSourceId:source,sequence,
   traceReference:"PIPE_INVERT",traceReferenceRef:"TEST-CALIBRATED-OPTICAL-INVERT-REFERENCE"});
 }
 return E.reviewEvidence(p,{evidenceSourceId:source,action:"REVIEW",reviewerId:"TEST-REVIEWER",reviewRef:"TEST-TRACE-QA"});
}
test("21","conflicting trace is retained in acquisition order without forcing a bend",()=>{
 const p=traceProject(), r=geometry(p,{straight:true});
 assert.deepEqual(r.trace.points.map(t=>t.observation.observationId),["TRACE-1","TRACE-2"]);
 assert.equal(r.trace.points[1].value.z,103);
 has(r.conflictFlags,"TRACE_DIFFERS_FROM_NOMINAL_PLAN");has(r.conflictFlags,"TRACE_DIFFERS_FROM_NOMINAL_ELEVATION_AT_PROJECTED_STATION");
 assert.equal(mid(r).levels.INTERNAL_INVERT.value,99.75);assert.equal(r.hiddenAlignment.value,null);
 const reversed=geometry(p,{straight:true,reverse:true});
 assert.deepEqual(reversed.trace.points.map(t=>t.sequence),[1,2]);
});
test("22","sampled trace polyline (5 m) is distinct from chord and installed length",()=>{
 const p=traceProject(), r=geometry(p);
 assert.equal(r.trace.sampledPolylines[0].value,5);assert.notEqual(r.metrics.spatial.value,5);
 assert.equal(r.trace.estimatedInstalledLength.value,null);assert.equal(r.trace.verifiedInstalledLength.value,null);
 const invalid={...p,points:p.points.map(pt=>pt.kind==="PIPE_TRACE_POINT"?{...pt,traceReference:null}:pt)};
 const withoutReference=geometry(invalid);assert.equal(withoutReference.trace.sampledPolylines.length,0);
 assert.ok(withoutReference.trace.points.every(t=>t.effectiveReference===null));
 let mixed=E.addOpening(p,"B",{...field,id:"Q",role:"INLET"});
 mixed=point(mixed,"TRACE-OTHER-OPENING","PIPE_TRACE_POINT","B",3,1,101,{openingId:"Q",method:"CCTV",
  evidenceSourceId:p.evidence[0].id,sequence:3,traceReference:"PIPE_INVERT",traceReferenceRef:"TEST-SECOND-OPENING"});
 mixed=E.reviewEvidence(mixed,{evidenceSourceId:p.evidence[0].id,action:"REVIEW",reviewerId:"TEST-REVIEWER",reviewRef:"TEST-QA-2"});
 const subset=geometry(mixed,{candidateId:candidate(p)});
 assert.equal(subset.trace.points.length,2);
 assert.equal(subset.trace.sampledPolylines.length,0);
});
test("23","unknown geometry, depths and uncertainty survive export and import as null",()=>{
 const p=project({invertB:null}),saved=E.saveGeometryAssessment(p,{candidateId:candidate(p),straight:true});
 const loaded=E.importProject(JSON.parse(JSON.stringify(saved))).geometryAssessments[0].result;
 assert.equal(loaded.metrics.spatial.value,null);assert.equal(loaded.observations[0].observation.uncertainty.horizontal,null);
 assert.equal(loaded.profile.rows[0].depths.INVERT_DEPTH.value,null);assert.equal(loaded.metrics.horizontal.propagatedUncertainty,null);
});
test("24","projected grid chord is distinct from physical ground length",()=>{
 const utm={...frame,id:"UTM",horizontalCrs:"EPSG:32637",horizontalDatum:"EPSG:6326",northReference:"GRID_NORTH"};
 const r=geometry(project({crs:utm,a:[500000,3600000],b:[500003,3600004]}));
 assert.equal(r.metrics.horizontal.value,5);assert.equal(r.metrics.distanceBasis,"PROJECTED_GRID_CHORD");
 assert.equal(r.metrics.physicalGroundLength.value,null);
});
test("25","versioned replay is canonical and preserves prior assessment hashes",()=>{
 let p=project();
 p=E.nextRound(E.saveNetworkAssessment(p));
 const archived=JSON.parse(JSON.stringify([p.rounds,p.networkAssessments]));
 const options={candidateId:candidate(p),straight:true};
 const first=E.saveGeometryAssessment(p,options);
 const snapshot=first.geometryAssessments[0],reordered={...p,points:[...p.points].reverse(),manholes:[...p.manholes].reverse()};
 const second=E.saveGeometryAssessment(reordered,options).geometryAssessments[0];
 assert.deepEqual(second,snapshot);assert.deepEqual(G.replay(snapshot),snapshot.result);
 const saved=E.saveGeometryAssessment(first,options);
 const exported=E.importProject(JSON.parse(JSON.stringify(saved)));
 assert.equal(exported.geometryAssessments[1].previousOutputHash,snapshot.outputHash);
 assert.deepEqual([exported.rounds,exported.networkAssessments],archived);
 const corrupt=structuredClone(exported);corrupt.geometryAssessments[0].result.metrics.horizontal.value=100;
 assert.throws(()=>E.importProject(corrupt),/integrity/);
});
test("26","prior deterministic TASK 00A, 00B and 01 checks pass; browser checks run separately",()=>{
 const run=file=>execFileSync(process.execPath,[file],{cwd:root,encoding:"utf8"});
 const task01=run("tests/test-task-01.js");
 assert.equal([...task01.matchAll(/^PASS AT-01-/gm)].length,32);has(task01,"AT-01-33");
 const task00B=run("tests/test-task-00b.js");
 assert.equal([...task00B.matchAll(/^PASS AT-00B-/gm)].length,19);
 const task00A=run("tests/test-task-00a.js"),ncsf=run("tests/test-ncsf-ui.js");
 assert.equal([...task00A.matchAll(/^PASS AT-00A-/gm)].length,18);has(ncsf,"PASS AT-00A-11");
});
test("28","all original dataset blobs match the approved digest manifest",()=>{
 const output=execFileSync(process.execPath,["tests/test-task-00b.js"],{cwd:root,encoding:"utf8"});
 has(output,"PASS AT-00B-20");
});
test("29","holdout alignment and depth cannot seed initial geometry",()=>{
 const p=E.importSimulationStage(read("data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json"),0);
 const sorted=E.assessNetwork(p), config={candidateId:sorted.candidates[0].id,straight:true};
 const base=E.assessGeometry(p,config);
 const historicalPipeHoldout=JSON.parse(read("data/demo/NCSF_103_Historical_Pipes_HOLDOUT.json"));
 const loaded=E.assessGeometry({...p,historicalPipeHoldout,observedPipes:historicalPipeHoldout.pipes,referenceDepth:8},config);
 assert.deepEqual(base,loaded);assert.equal(base.metrics.spatial.value,null);assert.equal(base.hiddenAlignment.value,null);
 const representedAsPoint=point(project({invertB:null}),"HISTORICAL-INVERT","PIPE_INVERT","B",30,40,70,{sourceClass:"HISTORICAL_RECORD"});
 const guarded=geometry(representedAsPoint,{straight:true});
 assert.equal(guarded.metrics.horizontal.value,5);assert.equal(guarded.metrics.spatial.value,null);
 assert.equal(guarded.endpoints[1].anchorObservationId,"COVER-B");
});
test("30","axis-normal circular diameter in an inclined pipe is never used as an exact vertical dimension",()=>{
 const p=section(project({invertB:88}),{diameterDefinition:"NORMAL_TO_AXIS"}), r=geometry(p);
 assert.equal(A(r,"INTERNAL_CROWN").level.value,null);assert.equal(A(r,"INTERNAL_CENTERLINE").level.value,null);
 has(r.conflictFlags,"NORMAL_DIAMETER_HAS_NO_JUSTIFIED_VERTICAL_EQUIVALENT");
});
