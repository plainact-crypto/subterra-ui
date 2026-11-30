'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {withPinnedEngine}=require('../benchmarks/pinned-engine.cjs');
const {loadEngine}=require('../benchmarks/task-06/assess.cjs');
const pinned=require('../benchmarks/task-06/protocol-v2.json');
const {project,declared,point,observed}=require('../benchmarks/task-07-correction/fixture.cjs');
const dataset=require('../benchmarks/task-07-correction/observations.json').cases;
const sources=[...pinned.engine.files,...['v2-inference-math.js','v2-inference.js'].map(path=>({path}))];
const archived=process.argv.includes('--archived');
const engine=archived?withPinnedEngine('2333c0e094cc79d1ee2ff4b80223b663885a2aad',sources,
  files=>loadEngine(files,pinned.engine.version)):
  loadEngine(sources.map(entry=>path.resolve(__dirname,'..',entry.path)),pinned.engine.version);
const {SubterraInference: H,SubterraInferenceMath:M,SubterraV2:E,SubterraChecklist:C}=engine;
const check=(name,test)=>{test(); console.log('PASS '+name);};
const plain=value=>JSON.parse(JSON.stringify(value));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,'Expected '+b+' got '+a);
const frame=observed.sourceFrame;
function build(id='closed-grade',index=2){
  const input=dataset[id],p=project(engine,id,input,index);
  return {p,input,d:declared(input,p)};
}
const verdict=(p,d,search)=>H.assess(p,d,search).scopes[0];
const destination=(scope,asset)=>scope.candidates.find(c=>c.to[0]===asset);
const grading=(row,id)=>row.models.flatMap(m=>m.rules).filter(r=>r.rule_id===id);
const display=(row,id)=>grading(row,id)[0];
const criterion=(value,unit='m',mode='REQUIRED')=>({value,unit,mode});
function authored(f,criteria,options={}){
  return {...f.d,...options,scopes:[{...f.d.scopes[0],criteria,...options.scope}]};
}
function rebind(f,p){
  return {input:f.input,p,d:declared(f.input,p)};
}

check('AT1 G01/G23 compatible reference and concurrent bounded conflicts',()=>{
  const f=build('conflicting');
  const row=destination(verdict(f.p,f.d),'C');
  const quality=display(row,'G01');
  assert.equal(quality.classification,'CONFLICT');
  assert.deepEqual(plain(quality.context.conflicts),['I-A','I-A-CONFLICT']);
  assert.equal(display(row,'G03').classification,'UNKNOWN');
  const good=build();
  const without=authored(good,good.d.scopes[0].criteria,{bounds:[]});
  const nominal=display(destination(verdict(good.p,without),'D'),'G03');
  assert.equal(nominal.classification,'NOMINAL_FAIL');
  assert.equal(nominal.certificate,null);
  assert.equal(nominal.admissible_interval,null);
  const invalid=structuredClone(good.d);
  invalid.bounds[0].domain=[[1,1,1],[0,1,1]];
  assert.throws(()=>H.declaration(invalid),/ordered XYZ/);
  const wrong=structuredClone(good.d);
  wrong.bounds[0].frame.version='obsolete';
  assert.notEqual(verdict(good.p,wrong).inference.status,'INFERRED_UNIQUE_WITHIN_MODEL');
});
check('AT1 and AT3 G02/G03 signed fall, all four grade corners, overlap and scopes',()=>{
  const f=build(),r=verdict(f.p,f.d);
  assert.equal(r.inference.status,'INFERRED_UNIQUE_WITHIN_MODEL');
  for(const [id,value,type] of [['B',-.1/60,'FAIL_BOUNDED'],['C',.01,'PASS_BOUNDED'],['D',.0025,'FAIL_BOUNDED']]){
    const row=display(destination(r,id),'G03');
    assert.equal(row.classification,type);
    close(row.nominal_value,value);
    if(type==='FAIL_BOUNDED')assert.equal(row.certificate.supportedBounds.length,2);
  }
  const [lo,hi]=M.quotient([-2,-1],[10,20]);
  assert.ok(lo<=-.2&&hi>=-.05);
  assert.equal(M.quotient([.5,.6],[0,10]),null);
  const [rlo,rhi]=M.height([97,97],[60,60],[.005,.02]);
  assert.ok(rlo<=95.8&&rhi>=96.7);
  const open=build('open-grade'),other=verdict(open.p,open.d);
  assert.equal(other.inference.status,'SINGLE_NAMED_CANDIDATE');
  assert.equal(other.unknownDestination,true);
  const overlap=build('boundary');
  assert.equal(display(destination(verdict(overlap.p,overlap.d),'D'),'G03').classification,'OVERLAP');
  assert.equal(M.compare([0,0],0,null).state,'PASS_BOUNDED');
  assert.equal(M.compare([0,0],0,null,true).state,'FAIL_BOUNDED');
  const advisory=build('legacy-advisory');
  assert.equal(destination(verdict(advisory.p,advisory.d),'D').status,'WITNESSED_MODEL');
  const bad=structuredClone(f.d);bad.scopes[0].criteria.grade.value=[.02,.005];
  assert.throws(()=>H.declaration(bad),/grade/);
});
check('AT1 and AT5 G04 surveyed legs, unsupported drop and other regimes',()=>{
  const f=build(),input={...f.input,scopes:[{...f.input.scopes[0],families:['SURVEYED_LEGS'],receivers:[['C','P']],criteria:{}}]};
  const d={...declared(input,f.p),routes:[{from:['A','P'],to:['C','P'],invertIds:['I-A','I-B','I-C'],
    reference:'Analytical surveyed witness legs'}]};
  const row=destination(verdict(f.p,d),'C');
  assert.equal(grading(row,'G04')[0].classification,'FAIL_BOUNDED');
  assert.equal(grading(row,'G04')[1].classification,'PASS_BOUNDED');
  const dropInput={...input,inverts:input.inverts.map(row=>row[0]==='B'?['B',0,0,96.8]:row),
    scopes:[{...input.scopes[0],families:['DROP']}]};
  const dropProject=project(engine,'drop-fixture',dropInput);
  const drop={...declared(dropInput,dropProject),routes:[{...d.routes[0],dropIndices:[0]}]};
  assert.equal(destination(verdict(dropProject,drop),'C').models[0].status,'UNRESOLVED');
  const fitting={index:0,unit:'m',frame,sourceClass:'SIMULATED',reference:'Declared analytical fitting envelope',
    outerEnvelope:[[-.1,-.1,96.7],[.1,.1,97.1]],allowedVolume:[[-.5,-.5,96],[.5,.5,98]]};
  const qualified={...drop,routes:[{...drop.routes[0],fittings:[fitting]}]};
  assert.equal(destination(verdict(dropProject,qualified),'C').models[0].status,'WITNESSED');
  for(const id of ['pressure-exception','conflicting','bounded-limit']){
    const k=build(id);
    assert.equal(verdict(k.p,k.d,k.input.search).inference.status,'UNRESOLVED');
  }
  const curved=build('curved-unknown');
  const disposition=verdict(curved.p,curved.d);
  assert.equal(disposition.inference.status,archived?'UNRESOLVED':'INFERRED_UNIQUE_WITHIN_MODEL');
  assert.equal(destination(disposition,'D').models.find(m=>m.family==='CURVED').status,archived?'UNRESOLVED':'MODEL_EXCLUDED');
  const unresolved=H.assess(f.p,f.d,{searchNodes:1});
  assert.equal(unresolved.search.count,null);
  assert.equal(unresolved.scopes[0].inference.status,'UNRESOLVED');
});
function axes(f,wrong=false,otherWrong=false){
  let p=f.p;
  for(const [kind,asset,id,xyz] of [
    ['OPENING_CENTER','A','O-A',[0,0,98]],['OPENING_CENTER','B','O-B',[60,0,98]],
    ['OPENING_CENTER','C','O-C',[0,60,98]],['PIPE_AXIS_POINT','A','AX-A',[1,0,98]],
    ['PIPE_AXIS_POINT','B','AX-B',[wrong?61:59,0,98]],['PIPE_AXIS_POINT','C','AX-C',[0,otherWrong?61:59,98]]
  ])p=point(engine,p,kind,asset,id,xyz);
  return rebind(f,p);
}
check('AT1 / AT4 G06 independent reciprocal 3D directions and G24 robust comparable residuals',()=>{
  const f=axes(build(),true);
  const d=authored(f,{direction:criterion(.2,'rad')},{scope:{receivers:[['B','P'],['C','P']]}});
  const rows=grading(destination(verdict(f.p,d),'B'),'G06');
  close(rows[0].nominal_value,0);
  close(rows[1].nominal_value,Math.PI);
  assert.equal(rows[1].classification,'FAIL_BOUNDED');
  assert.equal(M.angle([0,0,0],[1,0,0]),null);
  close(M.angle([1,0,1],[1,0,0]),Math.PI/4);
  const good=axes(build(),false,true);
  const alt=authored(good,{direction:criterion(.2,'rad','ADVISORY')},
    {scope:{regime:'OTHER',closed:false,obligation:false,receivers:[['B','P'],['C','P']]}});
  const ranked=verdict(good.p,alt);
  assert.equal(ranked.inference.status,'PRIORITIZED_WITHIN_MODEL');
  assert.equal(ranked.inference.candidateId,destination(ranked,'B').id);
  const noReceiver=structuredClone(alt);
  noReceiver.bounds=noReceiver.bounds.filter(r=>r.observationId!=='AX-C');
  assert.equal(verdict(good.p,noReceiver).prioritized,null);
  const tie=axes(build(),true);
  const same=authored(tie,{direction:criterion(3.14,'rad','ADVISORY')},{scope:{regime:'OTHER',closed:false,obligation:false,
    receivers:[['B','P'],['C','P']]}});
  assert.equal(verdict(tie.p,same).prioritized,null);
});
check('AT1 G07 finite trace residual and skew cannot prove support',()=>{
  close(M.pointResidual([5,.4,0],[0,0,0],[10,0,0]),.4);
  close(M.pointResidual([11,0,0],[0,0,0],[10,0,0]),1);
  close(M.skew([0,0,0],[0,2,0],[1,0,0],[1,0,0]),2);
  assert.equal(M.pointResidual([0,0,0],[1,1,1],[1,1,1]),null);
  const f=axes(build()),d=authored(f,{offset:criterion(.1)},{scope:{receivers:[['B','P']]}});
  assert.equal(display(destination(verdict(f.p,d),'B'),'G07').classification,'UNKNOWN');
  let p=E.setPair(f.p,'A','B');
  p=E.evidence(p,{...observed,type:'SONDE_TRACE',fromOpeningId:'P',toOpeningId:'P',
    ref:'Synthetic trace independent of candidate geometry',originatorId:'fixture',halfWidthM:1});
  const source=p.evidence.at(-1);
  p=point(engine,p,'PIPE_TRACE_POINT','A','trace-1',[30,.4,97],'P',
    {method:'SONDE',evidenceSourceId:source.id,sequence:1,traceReference:'PIPE_INVERT',traceReferenceRef:'Independent invert-defined fixture'});
  const traced=rebind(f,p);
  const scoped=authored(traced,{offset:criterion(.1)},{scope:{receivers:[['B','P']],regime:'OTHER'}});
  const row=display(destination(verdict(p,scoped),'B'),'G07');
  assert.ok(row.evidence_ids.includes('trace-1'));
  assert.equal(row.classification,'FAIL_BOUNDED');
});
check('AT1 / AT4 G08 finite cylinder, slab, tangency, vertical miss and domain boundaries',()=>{
  const cylinder={shape:'CYLINDER',center:[10,0],radiusM:1,z:[0,4],rayMaxM:20};
  const hit=M.finiteWall([0,0,2],[1,0,0],cylinder);
  assert.equal(hit.state,'HIT');assert.deepEqual(plain(hit.hits.map(r=>r.t)),[9,11]);
  assert.equal(M.finiteWall([0,0,5],[1,0,0],cylinder).reason,'VERTICAL_EXTENT_MISS');
  assert.equal(M.finiteWall([0,1,2],[1,0,0],cylinder).state,'UNKNOWN');
  assert.equal(M.finiteWall([10,0,2],[1,0,0],cylinder).entry,null);
  assert.equal(M.finiteWall([0,0,2],[0,0,1],cylinder).state,'UNKNOWN');
  const rectangle={shape:'RECTANGLE',center:[10,0],halfM:[1,2],rotationRad:0,z:[0,4],rayMaxM:19};
  assert.equal(M.finiteWall([0,0,2],[1,0,0],rectangle).entry.face,'U-');
  assert.equal(M.finiteWall([0,3,2],[1,0,0],rectangle).state,'MISS');
  assert.equal(M.finiteWall([0,0,2],[1,0,0],{...rectangle,rayMaxM:9}).state,'UNKNOWN');
});
function wallModel(angle=0,offset=.02,extras={}){
  const f=build(),theta=angle*Math.PI/180;
  const z=extras.originZ??2, p1=point(engine,f.p,'OPENING_CENTER','A','O-A',[0,0,z]);
  const p=point(engine,p1,'PIPE_AXIS_POINT','A','AX-A',[Math.cos(theta),Math.sin(theta),z]);
  const fresh=rebind(f,p),wall={port:['B','P'],shape:'RECTANGLE',center:[10,0],halfM:[1,100],rotationRad:0,
    z:[0,4],rayMaxM:100,completeSideCoverage:true,domain:'EXACT_MODEL',sourceClass:'SIMULATED',
    frame,reference:'Independent finite chamber wall fixture',aperture:{face:'U-',center:[9,9*Math.tan(theta)+offset,z],
      radiusM:.25,thicknessM:0},...extras.wall};
  const section={port:['A','P'],externalRadiusM:[.125,.125],uniformCircular:true,reference:'Measured synthetic external radius',
    sourceClass:'SIMULATED',frame};
  const d=authored(fresh,{wall:criterion(true,'1')},{scope:{regime:'OTHER',receivers:[['B','P']]},walls:[wall],sections:[section]});
  return {p,d,row:destination(verdict(p,d),'B')};
}
check('AT1 / AT4 G09/G10 independent normal and oblique aperture, incomplete wall and unsupported thickness',()=>{
  const c=wallModel(0,.15);
  assert.equal(display(c.row,'G08').classification,'PASS_BOUNDED');
  assert.equal(display(c.row,'G09').classification,'FAIL_BOUNDED');
  assert.equal(display(wallModel(30).row,'G10').classification,'PASS_BOUNDED');
  assert.equal(display(wallModel(65).row,'G10').classification,'FAIL_BOUNDED');
  assert.equal(display(wallModel(50,.08).row,'G10').classification,'UNKNOWN');
  assert.equal(M.aperture(.125,.25,0,0).state,'UNKNOWN');
  assert.equal(display(wallModel(0,0,{originZ:5}).row,'G08').classification,'FAIL_BOUNDED');
  assert.equal(display(wallModel(0,0,{originZ:5,wall:{completeSideCoverage:false}}).row,'G08').classification,'UNKNOWN');
  assert.equal(display(wallModel(0,0,{wall:{aperture:{face:'U-',center:[9,0,2],radiusM:.25,thicknessM:.3}}}).row,'G10').classification,'UNKNOWN');
  assert.equal(display(wallModel(0,0,{wall:{aperture:null,solidFaces:['U-']}}).row,'G09').classification,'FAIL_BOUNDED');
  assert.equal(display(wallModel(0,0,{wall:{aperture:null}}).row,'G09').classification,'UNKNOWN');
  const dual={...c.d,scopes:[{...c.d.scopes[0],families:['STRAIGHT','CURVED']}]};
  assert.equal(destination(verdict(c.p,dual),'B').status,'UNRESOLVED');
});
check('AT1 / AT5 G11 incomplete inventory and capped occupancy retain unknown alternatives',()=>{
  const f=build();
  const changed={...f.p,manholes:f.p.manholes.map(m=>m.id==='C'?{...m,inventoryComplete:false,
    openings:m.openings.map(o=>({...o,role:'CAPPED',condition:'CAPPED'}))}:m)};
  const r=verdict(changed,f.d), inventory=display(destination(r,'C'),'G11');
  assert.equal(inventory.context.capReported,true);
  assert.equal(inventory.classification,'UNKNOWN');
  assert.equal(r.inference.status,'SINGLE_NAMED_CANDIDATE');
  assert.equal(r.unknownDestination,true);
  assert.equal(destination(r,'C').possibleNoncompliantOrInactive,true);
});
check('AT1 G13 compatible sections and missing transition proof',()=>{
  const f=build();
  const type=(asset,id,m)=>({port:[asset,'P'],internalDiameterM:[id,id],wallM:[.05,.05],uniformCircular:true,
    material:m,frame,sourceClass:'SIMULATED',reference:'Synthetic measured section'});
  const d=authored(f,{section:criterion({diameterToleranceM:.02,constantMaterial:true})},
    {sections:[type('A',.30,'PVC'),type('C',.40,'PVC')]});
  const rules=grading(destination(verdict(f.p,d),'C'),'G13');
  assert.equal(rules[0].classification,'FAIL_BOUNDED');
  assert.equal(rules[1].classification,'PASS_BOUNDED');
  assert.ok(rules[2].admissible_interval[0]<=.40&&rules[2].admissible_interval[1]>=.40);
  const draft=structuredClone(d);draft.sections[1].material='UNKNOWN';
  assert.equal(grading(destination(verdict(f.p,draft),'C'),'G13')[1].classification,'UNKNOWN');
});
check('AT1 G15 compatible crown depth and continuous cover withheld',()=>{
  const f=build();
  const d=authored(f,{cover:criterion([2,3])});
  const rules=grading(destination(verdict(f.p,d),'C'),'G15');
  assert.equal(rules[0].classification,'PASS_BOUNDED');
  close(rules[0].nominal_value,2.7);
  assert.equal(rules[1].classification,'UNKNOWN');
  const comparison=structuredClone(d);comparison.scopes[0].criteria.cover.extent='CONTINUOUS';
  assert.equal(display(destination(verdict(f.p,comparison),'C'),'G15').classification,'UNKNOWN');
});
check('AT1 G17 length lower bound, corridor reference and G25 straight outer box',()=>{
  const f=build(),d=authored(f,{length:criterion([0,59])},{scope:{families:['STRAIGHT','CURVED']}});
  assert.equal(destination(verdict(f.p,d),'C').status,'EXCLUDED_WITHIN_DECLARED_MODELS');
  const a=authored(f,{corridor:{...criterion([[0,0,90],[100,10,110]]),frame}});
  assert.equal(destination(verdict(f.p,a),'C').status,'EXCLUDED_WITHIN_DECLARED_MODELS');
  const val=M.projectionBox([[-.1,-.1,-.1],[.1,.1,.1]],[[9.9,-.1,-.1],[10.1,.1,.1]]);
  assert.ok(val[0][1]<-.1&&val[1][1]>.1);
  const g=display(destination(verdict(f.p,f.d),'C'),'G25');
  assert.equal(g.context.reference,'STRAIGHT_INTERNAL_INVERT_OUTER_BOX');
  assert.equal(g.context.alignment,'CONDITIONAL_OUTER_ENVELOPE');
  const unknown=structuredClone(a);unknown.scopes[0].criteria.corridor.frame.version='other';
  assert.equal(display(destination(verdict(f.p,unknown),'C'),'G17').classification,'UNKNOWN');
});
check('AT1 / AT6 G18 exact mutual exclusion, open obligation and common witnessed edge',()=>{
  const f=build(),r=H.assess(f.p,f.d);
  assert.ok(r.search.count>1,'Unrelated physical matchings remain feasible');
  assert.equal(r.search.commonEdges.length,1);
  assert.equal(r.scopes[0].inference.status,'INFERRED_UNIQUE_WITHIN_MODEL');
  const open=structuredClone(f.d);open.scopes[0].closed=false;
  assert.ok(H.assess(f.p,open).search.count>r.search.count);
  assert.equal(verdict(f.p,open).inference.status,'SINGLE_NAMED_CANDIDATE');
  const none=structuredClone(f.d);none.scopes[0].obligation=false;
  assert.equal(verdict(f.p,none).inference.status,'SINGLE_NAMED_CANDIDATE');
  const dual=structuredClone(f.d);
  dual.scopes.push({...dual.scopes[0],id:'occupied',from:['B','P'],receivers:[['C','P']],criteria:{grade:criterion([.005,.02],'1')}});
  const conflict=H.assess(f.p,dual);
  assert.equal(conflict.search.count,0);
  assert.ok(conflict.scopes.every(s=>s.inference.status==='UNRESOLVED'));
});
check('AT1 G22 documentary evidence stays separate from geometric inference',()=>{
  const f=build(),r=verdict(f.p,f.d),row=destination(r,'C');
  assert.equal(display(row,'G22').classification,'UNRESOLVED');
  assert.equal(row.physicalVerification,'UNESTABLISHED');
  assert.equal(row.models[0].witness.status,'WITNESS_FOR_DECLARED_MODEL_ONLY');
  assert.equal(r.unknownBuriedAlignment,true);
});
check('AT1 / AT7 G26 planning, unavailable capture and inconclusive outcome',()=>{
  const f=build('acquisition'),r=verdict(f.p,f.d);
  assert.equal(r.measurement.status,'READY');
  assert.equal(r.measurement.kind,'PIPE_INVERT');
  assert.equal(r.measurement.guaranteedReduction,0);
  const c=r.measurement.capture;
  assert.ok(r.measurement.outcomes.some(x=>x.id==='INCONCLUSIVE_OR_UNOBSERVABLE'&&x.reduction===0));
  const restricted=C.setDecision(f.p,{...c.selection,measurementPlanning:true},c.taskId,'NOT_ACCESSIBLE','No permitted non-entry access');
  const held=verdict(restricted,f.d).measurement;
  assert.notEqual(held.status,'READY');
  assert.equal(held.capture,null);
  const newer=C.capture(f.p,{...c.selection,measurementPlanning:true},c.taskId,{...observed,observationId:'I-B',x:60,y:0,z:97.1});
  assert.equal(verdict(newer,declared(f.input,newer)).inference.status,'INFERRED_UNIQUE_WITHIN_MODEL');
});
check('AT1 G24/G27 structured rule status, provenance and validation firewall contract',()=>{
  const f=build(),report=H.assess(f.p,f.d),r=report.scopes[0];
  const grade=display(destination(r,'B'),'G03');
  for(const field of ['rule_id','version','candidate_id','route_model','evidence_ids','assumption_ids','dependency_group',
   'applicability','classification','nominal_value','value_units','admissible_interval','tolerance','residual',
   'certified_margin_interval','bound_method','certificate','limits','next_measurement_id'])
    assert.ok(Object.hasOwn(grade,field),field);
  assert.equal(r.candidates[0].models[0].satisfaction.percent,null);
  assert.ok(report.globalRules.some(x=>x.rule_id==='G27'&&!x.historicReferencesUsedAsObservations));
  assert.equal(report.conditional.filter(r=>r.classification==='UNSUPPORTED').length,6);
  assert.equal(report.conditional.find(r=>r.rule_id==='G21').classification,'DEFERRED');
});
check('AT2 deterministic snapshot and immutable previous revisions',()=>{
  const f=build(),declaredProject=H.declare(f.p,f.d);
  const first=H.freeze(declaredProject),repeated=H.freeze(first);
  assert.equal(repeated,first);
  const reversed={...declaredProject,points:[...declaredProject.points].reverse(),manholes:[...declaredProject.manholes].reverse()};
  assert.deepEqual(plain(H.freeze(reversed).engineeringAssessments),plain(first.engineeringAssessments));
  assert.equal(H.replay(first.engineeringAssessments[0]).scopes[0].inference.status,'INFERRED_UNIQUE_WITHIN_MODEL');
  assert.equal(H.importProject(plain(first)).engineeringAssessments.length,1);
  const changed=H.freeze(H.declare(first,{...f.d,revision:2,scopes:[{...f.d.scopes[0],closed:false,obligation:false}]}));
  assert.deepEqual(plain(changed.engineeringAssessments[0]),plain(first.engineeringAssessments[0]));
  assert.equal(changed.engineeringAssessments[1].result.scopes[0].inference.status,'SINGLE_NAMED_CANDIDATE');
  const corrupted=plain(changed);corrupted.engineeringAssessments[0].result.search.count=9999;
  assert.throws(()=>H.importProject(corrupted),/integrity/);
});
