'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {loadEngine} = require('../benchmarks/task-06/assess.cjs');
const protocol = require('../benchmarks/task-06/protocol-v2.json');
const root = path.resolve(__dirname, '..');
const files = [...protocol.engine.files.map(x => x.path), 'v2-inference-math.js', 'v2-inference.js',
  'v2-project-storage.js', 'v2-deliverables.js', 'v2-competition-demo.js'].map(x => path.join(root, x));
const runtime = loadEngine(files, protocol.engine.version);
const {SubterraV2: E, SubterraInference: H, SubterraProjectStorage: S, SubterraDeliverables: D, SubterraCompetitionDemo: Demo} = runtime;
const fixture = path.join(root, Demo.url.split('?')[0]);
const bundle = JSON.parse(fs.readFileSync(fixture));
const fresh = execFileSync(process.execPath, ['scripts/build-competition-demo.cjs'], {cwd: root, maxBuffer: 8 * 1024 * 1024});
assert.deepEqual(fresh, fs.readFileSync(fixture), 'The builder must reproduce the exact demo observations');
let previous = [];
const results = [];
for(const [index,item] of bundle.stages.entries()){
  const p = Demo.project(bundle, index);
  assert.equal(p.manholes.length, 15);
  assert.ok(p.manholes.every(m => m.cover.sourceClass === 'SIMULATED' && m.cover.normalized));
  assert.ok(p.points.every(pt => pt.sourceClass === 'SIMULATED' && pt.normalized));
  assert.ok(p.points.length >= previous.length && previous.every(id => p.points.some(pt => pt.observationId === id)));
  previous = p.points.map(pt => pt.observationId);
  assert.equal(p.rounds.length, index + 1);
  const network = E.assessNetwork(p, bundle.search), inference = index ? H.assess(p, undefined, bundle.search) : null;
  const data = Demo.review(network, inference);
  results.push([data.inferred.length, data.exclusions, data.unresolvedScopes, p.points.length]);
}
assert.deepEqual(results, [[0,0,0,0],[0,0,6,28],[4,3,2,65],[5,5,1,76]]);
const p = Demo.project(bundle, 3);
const network = E.assessNetwork(p,bundle.search), inference = H.assess(p,undefined,bundle.search);
const view = Demo.review(network,inference);
assert.equal(inference.search.status,'COMPLETE');
assert.equal(view.next.status,'READY');
assert.equal(view.next.kind,'PIPE_INVERT');
assert.equal(view.unresolved.length,2);
assert.deepEqual(Array.from(view.unresolved.map(v=>v.to.assetId)).sort(),['MH-13','MH-14']);
assert.ok(!p.points.some(q=>q.kind==='PIPE_INVERT'&&['MH-13','MH-14'].includes(q.assetId)));
assert.ok(p.fieldValues.some(v=>v.fid==='CHM-002'&&v.sourceClass==='SIMULATED'));
assert.ok(p.engineeringDeclarations.at(-1).bounds.length>70);
assert.equal(inference.unmodeled.physicalVerification,'UNESTABLISHED');
const g = E.assessGeometry(p,{candidateId:view.focus.id,reference:'INTERNAL_INVERT',straight:true,search:bundle.search});
assert.equal(g.scenario.status,'INFERRED_HYPOTHESIS');
assert.equal(g.hiddenAlignment.value,null);
const output = D.collect(p,network,inference,g);
assert.equal(D.geojson(output).type,'FeatureCollection');
assert.match(D.dxf(output,'profile'),/MEASUREMENT/);
assert.equal(S.restore(JSON.stringify(S.backup(p))).rounds.at(-1).outputHash,p.rounds.at(-1).outputHash);
// Open the reference only after all staged inference outputs are produced.
const reference = require('./fixtures/competition-reference.json');
assert.equal(reference.edges.length,14);
assert.ok(reference.edges.every(([, ,z1,z2])=>z1>z2));
const downstream=new Map(reference.edges.map(([a,b])=>[a,b]));
for(const {id} of p.manholes){
  let at=id;
  const visited=new Set();
  while(downstream.has(at)){
    assert.ok(!visited.has(at));
    visited.add(at);at=downstream.get(at);
  }
  assert.equal(at,'MH-15');
}
assert.ok(view.inferred.every(c=>downstream.get(c.from.assetId)===c.to.assetId));
const frozen = ['v2-integrity.js','v2-survey.js','v2-network.js','v2-engine.js','v2-geometry.js','v2-inference*.js',
  'v2-uncertainty.js','v2-measurements.js','v2-checklist.js','v2-deliverables.js','v2-project-storage.js','benchmarks',
  'data',':(exclude)data/demo/Ridgeway_Gravity_15.json'];
execFileSync('git',['diff','--exit-code','65bf0e08fea11914fb2a8c6e808bfa85c02be9d8','--',...frozen],{cwd:root,stdio:'inherit'});
console.log('PASS deterministic Ridgeway bundle, four archived rounds, 5 conditional matches, 5 exclusions and 1 unresolved scope; accepted sources and data unchanged');
