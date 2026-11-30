'use strict';

const fs = require('node:fs');
const {performance} = require('node:perf_hooks');
const {loadEngine} = require('../task-06/assess.cjs');
const {observed, project, point, declared} = require('./fixture.cjs');

const edge = ([a, ap], [b, bp]) => a < b ? [a, ap, b, bp] : [b, bp, a, ap];
const key = x => JSON.stringify(x);
const port = pair => key(['PORT', ...pair]);
const same = (a,b) => key(a) === key(b);
const timed = run => {
  const start = performance.now(), result = run();
  return {result, elapsedMs: performance.now() - start};
};
function aimed(network, scope) {
  return network.candidates.filter(c => c.from.portId === port(scope.from) &&
    scope.receivers.some(end => port(end) === c.to.portId));
}
function pair(candidate) {
  return edge(JSON.parse(candidate.from.portId).slice(1), JSON.parse(candidate.to.portId).slice(1));
}
function nearest(input) {
  const from = input.scopes[0].from;
  const [,x,y] = input.covers.find(row => row[0] === from[0]);
  const rows = input.scopes[0].receivers.map(end => {
    const [,a,b] = input.covers.find(row => row[0] === end[0]);
    return {end, distance: Math.hypot(x-a,y-b)};
  }).sort((a,b) => a.distance-b.distance || (key(a.end)<key(b.end)?-1:1));
  return rows.length ? [edge(from,rows[0].end)] : [];
}
function nominalGeometry(engine, p, candidate, search) {
  if (!candidate) return null;
  const result = engine.SubterraV2.assessGeometry(p,{candidateId:candidate.id,search,reference:'INTERNAL_INVERT'});
  return result.endpoints.map(end => ({port:[end.assetId,end.openingId],
    invert:end.references.INTERNAL_INVERT.location,
    crownCoverM:end.references.EXTERNAL_CROWN.depth.value}));
}
function followUp(engine, p, input, search, initial) {
  if (!input.followUp) return null;
  if (initial.scopes[0].inference.status === 'INFERRED_UNIQUE_WITHIN_MODEL')
    throw Error('Matched replay must start with an unresolved distinction');
  const {SubterraInference: inference, SubterraChecklist: C} = engine;
  const candidate = initial.scopes[0].measurement;
  const [asset,...xyz] = input.followUp.points[0];
  const [x,y,z] = xyz;
  const capture = candidate?.capture;
  if (candidate?.status !== 'READY' || candidate.kind !== 'PIPE_INVERT' ||
      !candidate.measureSource.some(t => t.assetId === asset) || !capture)
    throw Error('Adaptive recommendation did not identify the frozen missing invert');
  const captured = C.capture(p,{...capture.selection,search,measurementPlanning:true},capture.taskId,
    {...observed,observationId:'I-' + asset,x,y,z});
  const after = inference.assess(captured,declared(input,captured),search).scopes[0].inference;
  let fixed = p, fixedOutcome = initial.scopes[0].inference;
  const fixedAcquired = [];
  for(const id of input.followUp.fixedOrder){
    fixed = id === 'RECHECK-A'
      ? point(engine,fixed,'PIPE_INVERT','A',id,input.inverts.find(p=>p[0]==='A').slice(1),'P',
        {observedAt:'2026-11-30T06:01:00.000Z'})
      : point(engine,fixed,'PIPE_INVERT',asset,id,xyz);
    fixedAcquired.push(id);
    fixedOutcome = inference.assess(fixed,declared(input,fixed),search).scopes[0].inference;
    if(fixedOutcome.status==='INFERRED_UNIQUE_WITHIN_MODEL')break;
  }
  const reached = after.status === 'INFERRED_UNIQUE_WITHIN_MODEL';
  const fixedReached = fixedOutcome.status === 'INFERRED_UNIQUE_WITHIN_MODEL';
  const comparable = reached && fixedReached && after.edgeId === fixedOutcome.edgeId;
  return {adaptive:{requested:[capture.taskId],acquired:['I-' + asset],required:reached?1:null,outcome:after},
    fixed:{requested:fixedAcquired,acquired:fixedAcquired,required:fixedReached?fixedAcquired.length:null,outcome:fixedOutcome},
    guaranteedReduction:candidate.guaranteedReduction,outcomes:candidate.outcomes,
    reduction:comparable?(fixedAcquired.length-1)/fixedAcquired.length:null};
}
function assess(engine, dataset) {
  const engineering = [], timings = [];
  const E = engine.SubterraV2, inference = engine.SubterraInference;
  for (const [id,input] of Object.entries(dataset.cases)) {
    for (const [index,stage] of ['R0','R1','R2'].entries()) {
      const p = project(engine,id,input,index);
      const search = {...input.search,mode:index?'NETWORK':'COVER_PAIRS_ONLY'};
      const before = timed(() => E.assessNetwork(p,search));
      const after = timed(() => inference.assess(p,declared(input,p),search));
      const legacy = before.result, scope = after.result.scopes[0];
      const priorNamed = aimed(legacy,input.scopes[0]);
      const priorPredicted = legacy.search.status==='COMPLETE'
        ? priorNamed.filter(c => c.feasibility.conditionallyRequired && c.features.continuity.value==='DOCUMENTED_DIRECT_SPAN') : [];
      const corrected = ['INFERRED_UNIQUE_WITHIN_MODEL','DOCUMENTED_DIRECT_SPAN'].includes(scope.inference.status)
        ? scope.candidates.filter(c=>c.id===scope.inference.candidateId) : [];
      const nearestMeasure=timed(()=>index?nearest(input):[]);
      const closest=nearestMeasure.result;
      const chosenCandidate = priorNamed.find(row=>row.id===scope.inference.candidateId);
      const closestCandidate = priorNamed.find(row=>closest.some(edge=>same(pair(row),edge)));
      engineering.push({id,stage,observations:{visible:p.manholes.length,inventory:p.manholes.reduce((n,a)=>n+a.openings.length,0),xyz:p.points.length},
        base:{candidates:priorNamed.map(pair),predictions:priorPredicted.map(pair),excluded:[],status:legacy.search.status,
          geometry:nominalGeometry(engine,p,priorPredicted[0],search)},
        corrective:{candidates:scope.candidates.map(c=>edge(c.from,c.to)),
          retained:scope.candidates.filter(c=>scope.eligible.includes(c.id)).map(c=>edge(c.from,c.to)),
          excluded:scope.candidates.filter(c=>c.status==='EXCLUDED_WITHIN_DECLARED_MODELS').map(c=>edge(c.from,c.to)),
          predictions:corrected.map(c=>edge(c.from,c.to)),status:scope.inference.status,
          geometry:nominalGeometry(engine,p,corrected.length?chosenCandidate:null,search),
          search:after.result.search,measurement:scope.measurement,originalAlignedRouteUnknown:scope.unknownBuriedAlignment},
        nearest:{candidates:[],excluded:[],predictions:closest,status:'NEAREST_VISIBLE_COVER_ASSUMPTION',
          geometry:nominalGeometry(engine,p,closestCandidate,search)},
        replay:index===2?followUp(engine,p,input,search,after.result):null});
      timings.push({id,stage,baseMs:before.elapsedMs,correctiveMs:after.elapsedMs,nearestMs:nearestMeasure.elapsedMs});
    }
  }
  return {engineering,timings};
}
if (require.main === module) {
  const request = JSON.parse(fs.readFileSync(0,'utf8'));
  const engine = loadEngine(request.files,request.version);
  process.stdout.write(JSON.stringify(assess(engine,request.observations)));
}
module.exports = {aimed, edge, followUp, pair};
