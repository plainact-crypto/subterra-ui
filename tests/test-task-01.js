/* Analytical and synthetic TASK 01 network/solver acceptance tests. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {execFileSync}=require("node:child_process"),{frame,metric}=require("./survey-fixtures.cjs");
const root=path.resolve(__dirname,".."),read=file=>fs.readFileSync(path.join(root,file),"utf8"),window={};
for(const file of ["v2-integrity.js","v2-survey.js","v2-network.js","v2-engine.js"])new Function("window",read(file))(window);
const E=window.SubterraV2,I=window.SubterraIntegrity;
const bundle=read("data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json");
const historical=JSON.parse(read("data/demo/NCSF_103_Historical_Pipes_HOLDOUT.json"));
const test=(id,title,run)=>{run();console.log("PASS AT-01-"+id+" — "+title);};
const field={...metric,sourceClass:"FIELD_OBSERVED",method:"TOTAL_STATION",evidenceRef:"SYNTHETIC-TEST",sigmaXY:.02,sigmaZ:.01};
function sites(coords=[[0,0,100],[3,4,99]],complete=true){
 let p=E.project({name:"Synthetic network test",frame,targetXY:.03,targetZ:.025});
 coords.forEach(([x,y,z],i)=>{p=E.addManhole(p,{...field,id:String.fromCharCode(65+i),x,y,z});});
 return complete?E.setSurfaceSurveyComplete(p,true):p;
}
function openings(p,a,list){
 for(const [id,role,data] of list)p=E.addOpening(p,a,{...field,id,role,...data});
 return E.inventory(p,a,true);
}
function twoPorts(p=sites(),attrA={},attrB={}){
 return openings(openings(p,"A",[["P","OUTLET",attrA]]),"B",[["P","INLET",attrB]]);
}
const find=(result,from,to)=>result.candidates.find(c=>c.edgeId&&c.from.assetId===from&&c.to.assetId===to);
function record(p,pair,type,options={}){
 p=E.setPair(p,...pair);
 return E.evidence(p,{...field,type,ref:"TEST-REFERENCE-"+p.evidence.length,originatorId:"TEST-ORIGINATOR",...options});
}
function review(p,action="REVIEW",id=p.evidence.at(-1).id){
 return E.reviewEvidence(p,{evidenceSourceId:id,reviewRef:"TEST-REVIEW",reviewerId:"TEST-REVIEWER",action});
}
function point(p,asset,kind,x,y,z,options={}){
 return E.addPoint(p,{...field,manholeId:asset,openingId:"P",kind,x,y,z,...options});
}

test("01","two covers produce a provisional pair and both directions with unknown continuity",()=>{
 const p=sites(),n=E.assessNetwork(p);
 assert.deepEqual(p.pair,[]);
 assert.equal(n.assetPairCount,1);
 assert.equal(n.pairs.length,1);
 assert.equal(n.candidates.length,2);
 assert.equal(n.physicalEdges.length,0);
 assert.ok(n.candidates.every(c=>c.physicalContinuity==="UNVERIFIED"&&c.status==="UNRESOLVED"&&c.features.continuity.value===null));
 assert.equal(n.candidates[0].features.planLength.value,5);
 assert.deepEqual(n.candidates.map(c=>c.features.bearing.value).sort((a,b)=>a-b),[36.9,216.9]);
});
test("02","five cover assets produce ten pairs and twenty directions",()=>{
 const n=E.assessNetwork(sites(Array.from({length:5},(_,i)=>[i*5,0,100-i])));
 assert.equal(n.assetPairCount,10);
 assert.equal(n.pairs.length,10);
 assert.equal(n.candidates.length,20);
 assert.equal(n.search.candidateSearchComplete,true);
});
test("03","NCSF 87 covers have 3,741 unordered pairs before budget",()=>{
 const n=E.assessNetwork(E.importSimulationStage(bundle,0));
 assert.equal(n.assets.length,87);
 assert.equal(n.assetPairCount,3741);
 assert.equal(n.inventoryPairCount,3741);
 assert.equal(n.search.candidateSearchComplete,false);
});
test("04","candidate proximity never selects a physical connection",()=>{
 const n=E.assessNetwork(sites([[0,0,0],[1,0,0],[100,0,0]]));
 const out=n.candidates.filter(c=>c.from.assetId==="A");
 assert.deepEqual(out.map(c=>c.features.planLength.value).sort((a,b)=>a-b),[1,100]);
 assert.ok(out.every(c=>c.status==="UNRESOLVED"));
 assert.equal(n.comparison.selection,null);
 assert.deepEqual(n.knownConnections,[]);
});
test("05","cover elevations never infer flow direction or invert fall",()=>{
 const n=E.assessNetwork(sites([[0,0,10],[3,0,100]]));
 assert.equal(n.candidates.length,2);
 for(const c of n.candidates){
  assert.equal(c.features.invertDifference.value,null);
  assert.equal(c.features.chordGrade.value,null);
 }
});
const branching=()=>{
 let p=sites([[0,0,0],[10,0,0],[20,0,0]]);
 p=openings(p,"A",[["I","INLET"],["O","OUTLET"]]);
 p=openings(p,"B",[["P","OUTLET"]]);
 return openings(p,"C",[["P","INLET"]]);
};
test("06","one asset can have two incident edges through different ports",()=>{
 const n=E.assessNetwork(branching());
 const target=n.physicalEdges.filter(e=>[["A","I","B","P"],["A","O","C","P"]].some(([a,i,b,j])=>
  e.portIds.includes(JSON.stringify(["PORT",a,i]))&&e.portIds.includes(JSON.stringify(["PORT",b,j]))));
 assert.equal(target.length,2);
 assert.ok(n.search.hypotheses.some(h=>target.every(e=>h.edgeIds.includes(e.id))));
});
test("07","every enumerated hypothesis uses a port at most once",()=>{
 const n=E.assessNetwork(branching()),edges=new Map(n.physicalEdges.map(e=>[e.id,e.portIds]));
 assert.ok(n.search.hypotheses.length>1);
 for(const h of n.search.hypotheses){
  const ids=h.edgeIds.flatMap(id=>edges.get(id));
  assert.equal(new Set(ids).size,ids.length);
 }
});
test("08","unmatched ports are possible including the empty hypothesis",()=>{
 const n=E.assessNetwork(twoPorts());
 assert.ok(n.unresolvedPorts.every(p=>p.unmatchedAllowed));
 assert.ok(n.search.hypotheses.some(h=>h.edgeIds.length===0));
});
test("09","disconnected hypotheses remain feasible",()=>{
 const n=E.assessNetwork(branching());
 const one=n.search.hypotheses.find(h=>h.edgeIds.length===1);
 assert.ok(one);
 assert.equal(new Set(n.physicalEdges.find(e=>e.id===one.edgeIds[0]).portIds.map(id=>JSON.parse(id)[1])).size,2);
 assert.equal(n.assets.length,3);
});
test("10","equally supported alternatives stay ambiguous",()=>{
 let p=sites([[0,0,0],[-3,0,0],[3,0,0]]);
 p=openings(p,"A",[["P","OUTLET"]]);
 p=openings(openings(p,"B",[["P","INLET"]]),"C",[["P","INLET"]]);
 for(const to of ["B","C"])p=review(record(p,["A",to],"CCTV_CONTINUITY",{fromOpeningId:"P",toOpeningId:"P"}));
 const n=E.assessNetwork(p);
 for(const to of ["B","C"]){
  assert.equal(find(n,"A",to).status,"DOCUMENTARILY_SUPPORTED");
  assert.equal(find(n,"A",to).features.planLength.value,3);
 }
 assert.equal(n.unresolvedPorts.find(port=>port.assetId==="A").status,"ALTERNATIVES_UNRESOLVED");
 assert.equal(n.comparison.selection,null);
});
test("11","unknown material and diameter remain unknown",()=>{
 const c=find(E.assessNetwork(twoPorts(sites(),{material:"UNKNOWN"},{material:"PVC",diameterMm:200})),"A","B");
 assert.equal(c.features.material.value,null);
 assert.equal(c.features.diameter.value,null);
});
test("12","recorded material or diameter mismatch is soft evidence",()=>{
 const n=E.assessNetwork(twoPorts(sites(),{material:"PVC",diameterMm:150},{material:"CONCRETE",diameterMm:300}));
 const c=find(n,"A","B");
 assert.equal(c.features.material.value,"DIFFERENT");
 assert.equal(c.features.diameter.value,"DIFFERENT");
 assert.ok(n.search.hypotheses.some(h=>h.edgeIds.includes(c.edgeId)));
 const nongravity=E.assessNetwork(twoPorts(sites(),{flowRegime:"NON_GRAVITY"}));
 assert.equal(find(nongravity,"A","B").status,"DIRECT_MODEL_EXCLUDED");
 assert.ok(find(nongravity,"A","B").reasons.includes("OUTSIDE_GRAVITY_SCOPE"));
 assert.equal(find(nongravity,"A","B").physicalContinuity,"UNVERIFIED");
});
test("13","non-positive invert fall is soft and outward opening direction is analytical",()=>{
 let p=twoPorts();
 p=point(point(p,"A","PIPE_INVERT",0,0,88),"B","PIPE_INVERT",3,4,88.5);
 p=point(point(p,"A","OPENING_CENTER",0,0,89),"A","PIPE_AXIS_POINT",1,0,89);
 const n=E.assessNetwork(p),c=find(n,"A","B");
 assert.equal(c.features.invertDifference.value,-.5);
 assert.equal(c.features.chordGrade.value,-10);
 assert.equal(c.features.openingDirectionFrom.value,90);
 assert.ok(n.search.hypotheses.some(h=>h.edgeIds.includes(c.edgeId)));
});
test("14","incompatible observations do not contribute geometry",()=>{
 let p=twoPorts();
 p=point(p,"A","PIPE_INVERT",999,999,-99,{sourceFrame:{id:"FOREIGN",version:"1"}});
 const n=E.assessNetwork(p),c=find(n,"A","B");
 assert.ok(n.excludedObservations.some(o=>o.id===p.points[0].id));
 assert.equal(c.features.planLength.value,5);
 assert.equal(c.features.invertDifference.value,null);
 assert.ok(c.geometry.vertices.every(v=>v.observationId!==p.points[0].id));
});
test("15","missing buried Z, depth and intermediate geometry stay unknown",()=>{
 const n=E.assessNetwork(twoPorts()),c=find(n,"A","B");
 assert.deepEqual(c.geometry.vertices.map(v=>v.z),[null,null]);
 assert.equal(c.geometry.intermediateAlignment,null);
 assert.equal(c.geometry.depth,null);
 assert.equal(n.unknownIntermediateAssets.coordinates,null);
});
test("16","valid unexpected trace survives and flags reconciliation",()=>{
 let p=record(twoPorts(),["A","B"],"SONDE_TRACE",{halfWidthM:1});
 p=point(p,"A","PIPE_TRACE_POINT",2,20,90,{method:"SONDE",sequence:1,evidenceSourceId:p.evidence.at(-1).id});
 const n=E.assessNetwork(review(p)),c=find(n,"A","B");
 assert.equal(c.features.trace.value.retainedObservations.length,1);
 assert.equal(c.features.trace.value.retainedObservations[0].predictionStatus,"RECONCILIATION_REQUIRED");
 assert.equal(c.features.trace.value.retainedObservations[0].y,20);
 assert.equal(c.geometry.vertices.length,2);
 assert.equal(c.physicalContinuity,"UNVERIFIED");
});
test("17","conflicting document constraints are explicit",()=>{
 let p=review(record(twoPorts(),["A","B"],"CCTV_CONTINUITY",{fromOpeningId:"P",toOpeningId:"P",directSpan:true}));
 p=review(record(p,["A","B"],"PERMANENT_PORT_SEAL",{port:{assetId:"A",openingId:"P"}}));
 let n=E.assessNetwork(p);
 assert.equal(n.search.status,"CONFLICT");
 assert.ok(n.conflicts.some(c=>c.code==="DIRECT_SPAN_REQUIRED_AND_PROHIBITED"));
 assert.deepEqual(n.search.hypotheses,[]);
 let competing=branching();
 for(const to of ["B","C"])competing=review(record(competing,["A",to],"CCTV_CONTINUITY",{fromOpeningId:"O",toOpeningId:"P",directSpan:true}));
 n=E.assessNetwork(competing);
 assert.ok(n.conflicts.some(c=>c.code==="REQUIRED_DIRECT_SPANS_SHARE_PORT"));
});
test("18","canonical candidate results ignore input listing order and inspection selection",()=>{
 let p=review(record(branching(),["A","C"],"CCTV_CONTINUITY",{fromOpeningId:"O",toOpeningId:"P",directSpan:true}));
 p=record(p,["A","B"],"SPATIAL_CONSTRAINTS",{spatialConflict:true});
 p=review(p);
 const raw=structuredClone(p);
 for(const k of ["manholes","points","evidence","evidenceReviews"])raw[k].reverse();
 for(const m of raw.manholes)m.openings.reverse();
 raw.pair=["C","B"];
 assert.deepEqual(E.assessNetwork(raw),E.assessNetwork(p));
});
test("19","historical pipe reference changes cannot seed the network",()=>{
 const p=E.importSimulationStage(bundle,0),config={assetPairs:12};
 const changed={...p,historicalPipeHoldout:{...historical,pipes:[]},observedPipes:historical.pipes};
 assert.deepEqual(E.assessNetwork(changed,config),E.assessNetwork(p,config));
});
test("20","revocation removes document constraint and records reassessment change",()=>{
 let p=review(record(twoPorts(),["A","B"],"CCTV_CONTINUITY",{fromOpeningId:"P",toOpeningId:"P",directSpan:true}));
 p=E.saveNetworkAssessment(p);
 assert.equal(p.networkAssessments[0].result.search.hypothesisCount,1);
 p=E.saveNetworkAssessment(review(p,"REVOKE"));
 const r=p.networkAssessments[1].result;
 assert.equal(r.search.hypothesisCount,2);
 assert.equal(find(r,"A","B").status,"UNRESOLVED");
 assert.ok(r.changes.some(c=>c.change==="RETURNED_TO_UNRESOLVED"&&c.changedFeatures.includes("continuity")));
 assert.equal(p.networkAssessments[0].result.knownConnections.length,1);
});
test("21","K2,2 has exactly seven optional matchings",()=>{
 let p=openings(sites(),"A",[["P","OUTLET"],["Q","OUTLET"]]);
 p=openings(p,"B",[["P","INLET"],["Q","INLET"]]);
 const n=E.assessNetwork(p);
 assert.equal(n.physicalEdges.length,4);
 assert.equal(n.candidates.length,8);
 assert.equal(n.search.hypothesisCount,7);
 assert.deepEqual(n.search.hypotheses.map(h=>h.edgeIds.length).sort(),[0,1,1,1,1,2,2]);
});
test("22","candidate and solver limits report incomplete results",()=>{
 let n=E.assessNetwork(sites([[0,0,0],[1,0,0],[2,0,0]]),{assetPairs:1});
 assert.equal(n.assetPairCount,3);
 assert.equal(n.search.status,"INCOMPLETE");
 assert.equal(n.search.candidateTruncationReason,"ASSET_PAIR_LIMIT");
 assert.equal(n.search.hypothesisCount,null);
 n=E.assessNetwork(twoPorts(),{searchNodes:2});
 assert.equal(n.search.candidateSearchComplete,true);
 assert.equal(n.search.status,"INCOMPLETE");
 assert.ok(n.search.reasons.includes("SEARCH_NODE_LIMIT"));
 assert.equal(n.search.evaluatedHypotheses,1);
 assert.equal(n.search.hypotheses,null);
});
test("23","identically named openings retain parent-scoped identities",()=>{
 const n=E.assessNetwork(twoPorts());
 assert.equal(new Set(n.ports.map(p=>p.id)).size,2);
 assert.deepEqual(n.ports.map(p=>JSON.parse(p.id)),[["PORT","A","P"],["PORT","B","P"]]);
});
test("24","network snapshot replay, export and history preserve canonical results",()=>{
 let p=E.saveNetworkAssessment(sites());
 const initial=p.networkAssessments[0];
 p=E.saveNetworkAssessment(twoPorts(p));
 const final=p.networkAssessments[1],loaded=E.importProject(JSON.parse(JSON.stringify(p)));
 assert.deepEqual(loaded.networkAssessments,p.networkAssessments);
 assert.deepEqual(E.replayNetworkAssessment(final),final.result);
 assert.equal(final.previousOutputHash,initial.outputHash);
 const reordered=structuredClone(final);
 reordered.data.manholes.reverse();
 assert.deepEqual(E.replayNetworkAssessment(reordered),final.result);
 const corrupt=structuredClone(p);
 corrupt.networkAssessments[1].result.search.status="INVENTED";
 assert.throws(()=>E.importProject(corrupt),/integrity/);
 assert.equal(final.result.changes.filter(c=>c.change==="NOT_ENUMERATED").length,2);
 assert.deepEqual(initial.result.physicalEdges,[]);
});
const regress=()=>execFileSync(process.execPath,["tests/test-task-00b.js"],{cwd:root,encoding:"utf8"});
let regressionOutput;
test("25","TASK 00A and TASK 00B deterministic regression suites pass",()=>{
 regressionOutput=regress();
 assert.match(regressionOutput,/PASS AT-00B-17/);
 assert.equal([...regressionOutput.matchAll(/^PASS AT-00B-/gm)].length,19);
});
test("27","all original dataset blobs pass the approved digest manifest",()=>{
 assert.match(regressionOutput,/PASS AT-00B-20/);
});
