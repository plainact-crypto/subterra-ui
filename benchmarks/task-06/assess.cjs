'use strict';

const fs = require('node:fs');
const vm = require('node:vm');
const {performance} = require('node:perf_hooks');

const orderedPair = (a, b) => a < b ? [a, b] : [b, a];
const port = (asset, opening) => JSON.stringify(['PORT', asset, opening]);
const properties = (record, keys) => Object.fromEntries(keys.map(key => [key, record[key]]));
const stageOf = kind => ['OPENING_CENTER', 'CHAMBER_CENTER'].includes(kind) ? 1 : 2;
const clock = '2026-11-21T12:00:00.000Z';

function loadEngine(files, version) {
  // Keep generated fixture IDs and audit times stable without editing the engine.
  const context = vm.createContext({window: {}, TextEncoder});
  vm.runInContext(`
    const Clock = Date;
    Date = class extends Clock {
      constructor(...args) { super(...(args.length ? args : [${JSON.stringify(clock)}])); }
      static now() { return Clock.parse(${JSON.stringify(clock)}); }
    };
    let state = 173;
    Math.random = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
  `, context);
  for (const file of files) vm.runInContext(fs.readFileSync(file, 'utf8'), context, {filename: file});
  const engine = context.window;
  if (engine.SubterraV2.VERSIONS.engineVersion !== version) throw Error('Engine version does not match protocol');
  return engine;
}

function benchmarkProject(E, C, input, id, frame, index, search) {
  const source = input.wireContract ? 'FIELD_OBSERVED' : input.sourceClass ?? 'SIMULATED';
  const metadata = {
    horizontalUnit: 'm', verticalUnit: 'm', sourceFrame: {id: frame.id, version: frame.version},
    horizontalUncertaintyDefinition: 'HORIZONTAL_RADIAL_STANDARD_UNCERTAINTY',
    verticalUncertaintyDefinition: 'VERTICAL_STANDARD_UNCERTAINTY', uncertaintyUnit: 'm',
    sigmaXY: .03, sigmaZ: .03, observedAt: clock, method: 'TOTAL_STATION', sourceClass: source,
    evidenceRef: 'BENCHMARK:' + id
  };
  let p = E.project({
    name: id, frame, targetXY: .03, targetZ: .025,
    simulationDeclared: source === 'SIMULATED'
  });
  p = {...p, id: 'BENCHMARK:' + id};
  for (const [asset, x, y, z, captured] of input.covers)
    p = E.addManhole(p, {...metadata, ...captured, id: asset, observationId: 'COVER:' + asset, x, y, z});
  if (input.selection) p = E.setPair(p, input.selection[0], input.selection[2]);
  p = E.setSurfaceSurveyComplete(p, input.surveyComplete ?? true);
  const addPoint = (project, [observationId, kind, manholeId, openingId, x, y, z, sigmaZ, captured]) =>
    E.addPoint(project, {...metadata, sigmaZ, ...captured, observationId, kind, manholeId, openingId, x, y, z});
  if (index === 0) return {p, addPoint};
  const openings = input.openings ?? [];
  for (const [asset, opening, role, diameterMm, material, captured] of openings)
    p = E.addOpening(p, asset, {...metadata, ...captured, id: opening, role,
      ...(index >= 2 ? {diameterMm, material} : {})});
  for (const asset of input.inventory ?? new Set(openings.map(opening => opening[0])))
    p = E.inventory(p, asset, true);
  for (const record of input.points ?? []) {
    if (stageOf(record[1]) <= index) p = addPoint(p, record);
  }
  for (const [assetId, openingId, kind] of input.inaccessible ?? []) {
    const selection = {assetId, openingId, search, measurementPlanning: true};
    const row = C.assess(p, selection).rows.find(task => task.kind === kind && task.scope.openingId === openingId);
    if (!row) throw Error('Inaccessible observation has no matching checklist task');
    p = C.setDecision(p, selection, row.id, 'NOT_ACCESSIBLE', 'No permitted access in benchmark input');
  }
  const pair = p.pair;
  if (index === 3) {
    for (const [a, fromOpeningId, b, toOpeningId, finding, captured] of input.documents ?? []) {
      p = E.setPair(p, a, b);
      const types = {ABSENT: 'DIRECT_SPAN_CONTRADICTION', ENDPOINT_ONLY: 'CCTV_CONTINUITY', PRESENT: 'CCTV_CONTINUITY',
        SONDE_TRACE: 'SONDE_TRACE', CCTV_TRACE: 'CCTV_TRACE', EM_TRACE: 'EM_TRACE', GPR_TRACE: 'GPR_TRACE'};
      const type = types[finding];
      if (!type) throw Error('Unsupported documentary finding ' + finding);
      p = E.evidence(p, {
        ...metadata, ...captured?.evidence, type, fromOpeningId, toOpeningId, directSpan: finding === 'PRESENT',
        ref: captured?.evidence?.ref ?? 'BENCHMARK-DOCUMENT:' + p.evidence.length,
        originatorId: captured?.evidence?.originatorId ?? 'SYNTHETIC-ORIGINATOR'
      });
      const evidenceSourceId = p.evidence.at(-1).id;
      for (const point of captured?.tracePoints ?? []) {
        p = addPoint(p, [...point.slice(0, 8), {...point[8], evidenceSourceId}]);
      }
      if (captured?.review || input.wireContract || !input.sourceClass && source === 'SIMULATED')
        p = E.reviewEvidence(p, {evidenceSourceId, reviewerId: 'SYNTHETIC-REVIEWER',
          reviewRef: 'SYNTHETIC-REVIEW', ...captured?.review, action: 'REVIEW'});
    }
    p = {...p, pair};
  }
  return {p, addPoint};
}

const endTuple = end => [end.assetId, end.portId ? JSON.parse(end.portId)[2] : null];
const scopeTuple = ({from, to}) => [...endTuple(from), ...endTuple(to)];

function edgeTuple({from, to}) {
  return from.assetId < to.assetId ? [...endTuple(from), ...endTuple(to)] : [...endTuple(to), ...endTuple(from)];
}

function uniqueEdges(edges) {
  return [...new Map(edges.map(edge => [JSON.stringify(edge), edge])).entries()]
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([, edge]) => edge);
}

function findScope(network, selection, index) {
  if (!selection) return null;
  const [a, aPort, b, bPort] = selection;
  return network.candidates.find(c => c.from.assetId === a && c.to.assetId === b &&
    c.from.portId === (index ? port(a, aPort) : null) && c.to.portId === (index ? port(b, bPort) : null)) ?? null;
}

function nearest(network) {
  const covers = network.observations.filter(record => record.pointDefinition === 'COVER_CENTER');
  const edges = [];
  for (const {assetId, normalized: a} of covers) {
    let best = null;
    for (const {assetId: id, normalized: b} of covers) {
      if (id === assetId) continue;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (!Number.isFinite(distance)) continue;
      if (!best || distance < best.distance || distance === best.distance && id < best.id)
        best = {id, distance};
    }
    if (best) edges.push(orderedPair(assetId, best.id));
  }
  return uniqueEdges(edges);
}

function scopeResults(E, P, p, network, selected, search, declarations, round, historical) {
  if (!selected) return {summary: {}, geometry: null, chord: null};
  const candidateId = selected.id;
  const geometryConfig = {candidateId, search, straight: true, reference: 'INTERNAL_INVERT',
    surface: {mode: 'DIRECT'}};
  const analysis = historical ? null : E.assessUncertainty(p,
    {geometry: geometryConfig, declarations, acquisitionRound: round}, info => info);
  const geometry = analysis?.geometry ?? E.assessGeometry(p, geometryConfig);
  const plan = historical ? null : P.assess(p, {selection: {candidateId}, search, declarations});
  if (plan?.analysisIssue) throw Error(plan.analysisIssue);
  const {metrics, endpoints} = geometry;
  const frame = geometry.frame ? geometry.frame.id + '/' + geometry.frame.version : null;
  const scoped = {
    frame, scope: scopeTuple(selected), distanceBasis: metrics.distanceBasis,
    planReference: metrics.spatialReference, chordM: metrics.horizontal.value, routeM: null,
    endpoints: endpoints.map(e => Object.fromEntries(Object.entries(e.references).map(([ref, row]) =>
      [ref, properties(row, ['location', 'depthDefinition', 'depth'])]))),
    scenario: geometry.profile.rows.map(row =>
      ({t: row.t, xy: row.xy, z: row.levels.INTERNAL_INVERT.value, status: row.levels.INTERNAL_INVERT.geometryStatus})),
    trace: properties(geometry.trace, ['sampledPolylines', 'estimatedInstalledLength', 'verifiedInstalledLength']),
    conflictFlags: geometry.conflictFlags
  };
  const index = new Map(network.observations.map(obs => [obs.observationId, obs]));
  const invert = selected.edgeId
    ? [selected.from, selected.to].map(end => network.ports.find(row => row.id === end.portId)?.invertId)
    : [null, null];
  const anchorIds = invert.every(Boolean) ? invert : endpoints.map(row => row.anchorObservationId);
  const points = anchorIds.map(id => index.get(id)?.normalized);
  const chord = points.every(Boolean) ? {
    frame, scope: scoped.scope, distanceBasis: metrics.distanceBasis,
    planReference: invert.every(Boolean) ? 'INTERNAL_INVERT' : null,
    chordM: Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y),
    endpoints: points.map(({x, y, z}) => ({x, y, z: invert.every(Boolean) ? z : null}))
  } : null;
  const summary = {
    chordM: metrics.horizontal.value, fallM: plan ? plan.candidate.geometry.signedInvertFallM : metrics.signedInvertFall.value,
    gradePercent: plan ? plan.candidate.geometry.signedGradientPercent : metrics.signedGradient.value,
    firstInvertDepthM: endpoints[0].references.INTERNAL_INVERT.depth.value,
    firstCrownCoverM: endpoints[0].references.EXTERNAL_CROWN.depth.value,
    hiddenAlignmentM: geometry.hiddenAlignment.value, routeM: null,
    fallStandardM: analysis?.result.measurementUncertainty.metrics.invertFall.standard ?? null,
    fallSign: analysis?.result.measurementUncertainty.gravity.fall ?? null,
    restrictedInvertB: plan?.actions.some(action => action.kind === 'PIPE_INVERT' &&
      action.status === 'RESTRICTED' && !action.capture && action.targets.some(target => target.assetId === selected.to.assetId)) ?? null,
    coverageIndex: analysis?.result.evidenceCoverage.display ?? null, preference: plan?.candidate.preference.status ?? null
  };
  return {summary, geometry: scoped, chord};
}

function efficiency(engine, input, id, frame, search) {
  if (!input.acquisition) return null;
  const {SubterraV2: E, SubterraChecklist: C, SubterraMeasurements: P} = engine;
  const {p: initial, addPoint} = benchmarkProject(E, C, input, id, frame, 1, search);
  const selected = findScope(E.assessNetwork(initial, search), input.selection, 1);
  if (!selected) throw Error('Acquisition scenario lacks an enumerated scoped candidate');
  const {fixedOrder, expectedResult} = input.acquisition;
  const pool = fixedOrder.map(obs => input.points.find(point => point[0] === obs));
  if (expectedResult !== 'FINITE_SCOPED_INVERT_FALL_AND_GRADE' || !pool.every(Boolean) ||
      new Set(fixedOrder).size !== fixedOrder.length || pool.some(row => stageOf(row[1]) !== 2))
    throw Error('Invalid frozen acquisition pool or stopping rule');
  function run(adaptive) {
    let project = initial;
    const remaining = pool.slice(), requested = [], acquired = [];
    let reached = false, unavailableActions = [];
    while (true) {
      const plan = P.assess(project, {selection: {candidateId: selected.id}, search});
      if (plan.analysisIssue) throw Error(plan.analysisIssue);
      const {signedInvertFallM: fall, signedGradientPercent: grade} = plan.candidate.geometry;
      reached = Number.isFinite(fall) && Number.isFinite(grade);
      if (reached) break;
      const matches = (action, [, kind, asset, opening, x, y]) => action.kind === kind &&
        action.targets.some(target => target.assetId === asset && (opening === null || target.openingId === opening)) &&
        (!action.exactXY || action.exactXY.x === x && action.exactXY.y === y);
      const ready = plan.actions.filter(action => action.status === 'READY' && action.capture?.mode === 'capture');
      // TASK 05 already orders by group then stable action ID. Pool order breaks any residual tie.
      const action = ready.find(item => remaining.some(row => matches(item, row)));
      unavailableActions = ready.filter(item => !remaining.some(row => matches(item, row))).map(item => item.id);
      const restricted = row => (input.inaccessible ?? []).some(([asset, opening, kind]) =>
        asset === row[2] && opening === row[3] && kind === row[1]);
      const index = adaptive ? remaining.findIndex(row => action && matches(action, row))
        : remaining.findIndex(row => !restricted(row));
      if (index < 0) break;
      const [observation] = remaining.splice(index, 1);
      requested.push({observationId: observation[0], actionId: adaptive ? action.id : null});
      project = addPoint(project, observation);
      acquired.push(observation[0]);
    }
    return {available: pool.length, requested, acquired, required: reached ? acquired.length : null,
      unresolved: !reached, remaining: remaining.map(row => row[0]), unavailableActions};
  }
  const adaptive = run(true), fixed = run(false);
  return {adaptive, fixed, reduction: adaptive.required !== null && fixed.required > 0
    ? (fixed.required - adaptive.required) / fixed.required : null};
}

function evaluate(engine, dataset, options) {
  const {SubterraV2: E, SubterraChecklist: C, SubterraMeasurements: P} = engine;
  const rows = [], timings = [], failures = [];
  const historical = dataset.kind === 'ncsf';
  const entries = historical ? [[dataset.id, {selection: dataset.scopedPorts}]] : Object.entries(dataset.input.cases);
  for (const [id, input] of entries) {
    for (const [index, round] of options.rounds.entries()) {
      try {
        const search = {...options.search, ...input.search, mode: index ? 'NETWORK' : 'COVER_PAIRS_ONLY'};
        const p = historical
          ? {...E.importSimulationStage(dataset.input, index), rounds: [], accepted: null, demo: null}
          : benchmarkProject(E, C, input, id, input.frame ?? options.analyticalFrame, index, search).p;
        const start = performance.now();
        const network = E.assessNetwork(p, search);
        timings.push({id, round, elapsedMs: performance.now() - start});
        const predictions = [];
        if (network.search.candidateSearchComplete && network.search.status === 'COMPLETE') {
          for (const edge of network.physicalEdges.filter(e =>
            e.feasibility.conditionallyRequired && e.connectivity.status === 'DOCUMENTED_DIRECT_SPAN')) {
            const candidate = network.candidates.find(c => c.id === edge.directionCandidateIds[0]);
            const plan = P.assess(p, {search, selection: {candidateId: candidate.id}});
            if (plan.analysisIssue) throw Error(plan.analysisIssue);
            if (plan.candidate.preference.status === 'CONDITIONALLY_PREFERRED_IN_MODELED_SCOPE')
              predictions.push(edgeTuple(candidate));
          }
        }
        const selected = findScope(network, input.selection, index);
        const scoped = scopeResults(E, P, p, network, selected, search, index >= 2 ? input.declarations : undefined, round, historical);
        const assetCandidates = uniqueEdges(network.candidates.map(c => orderedPair(c.from.assetId, c.to.assetId)));
        const physicalCandidates = uniqueEdges(network.candidates.filter(c => c.edgeId).map(edgeTuple));
        rows.push({
          id, round, cohort: historical ? 'RETROSPECTIVE' : input.wireContract ? 'SYNTHETIC_WIRE_CONTRACT'
            : dataset.kind === 'published' ? 'PUBLISHED' : 'ANALYTICAL_SYNTHETIC',
          sourceClasses: [...new Set([...p.manholes.map(asset => asset.cover.sourceClass), ...p.points.map(point => point.sourceClass),
            ...p.manholes.flatMap(asset => asset.openings.map(opening => opening.sourceClass)), ...p.evidence.map(doc => doc.sourceClass)])].sort(),
          simulation: historical || Boolean(input.wireContract) || network.simulationFlag,
          assets: network.assets.length, ports: network.ports.length,
          observations: {available: p.manholes.length + p.points.length + p.manholes.reduce((n, m) => n + m.openings.length, 0) +
            p.evidence.length, excludedCoordinates: network.excludedObservations.length},
          directedCandidates: network.candidates.length, assetCandidates, physicalCandidates,
          predictions: uniqueEdges(predictions), nearest: nearest(network), search: network.search,
          conflicts: network.conflicts.map(c => c.code), ...scoped,
          engineNetworkHash: engine.SubterraIntegrity.hash(network)
        });
      } catch (error) {
        failures.push({id, round, message: error.message});
      }
    }
  }
  const acquisitions = {};
  for (const [id, input] of entries) {
    if (!input.acquisition) continue;
    try {
      acquisitions[id] = efficiency(engine, input, id, input.frame ?? options.analyticalFrame,
        {...options.search, ...input.search, mode: 'NETWORK'});
    } catch (error) {
      failures.push({id, round: 'ACQUISITION', message: error.message});
    }
  }
  return {rows, timings, failures, acquisitions};
}

const request = JSON.parse(fs.readFileSync(0, 'utf8'));
const engine = loadEngine(request.files, request.engineVersion);
const result = evaluate(engine, request.dataset, request.options);
process.stdout.write(JSON.stringify(result));
