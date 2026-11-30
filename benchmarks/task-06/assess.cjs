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

function benchmarkProject(engine, input, id, frame, index, search, published = false) {
  const {SubterraV2: E, SubterraChecklist: C, SubterraSurvey: S} = engine;
  const quarantined = [];
  const source = !published && input.wireContract ? 'FIELD_OBSERVED' : input.sourceClass ?? 'SIMULATED';
  const metadata = published ? {sourceClass: source} : {
    horizontalUnit: 'm', verticalUnit: 'm', sourceFrame: {id: frame.id, version: frame.version},
    horizontalUncertaintyDefinition: 'HORIZONTAL_RADIAL_STANDARD_UNCERTAINTY',
    verticalUncertaintyDefinition: 'VERTICAL_STANDARD_UNCERTAINTY', uncertaintyUnit: 'm',
    sigmaXY: .03, sigmaZ: .03, observedAt: clock, method: 'TOTAL_STATION', sourceClass: source,
    evidenceRef: 'BENCHMARK:' + id
  };
  // Keep an unusable published frame as source metadata, separate from the engine registry.
  let survey = null, frameIssue = null;
  if (published) {
    if (!frame) frameIssue = 'NO_DECLARED_COMPUTATION_FRAME';
    else {
      try { survey = S.start(frame); }
      catch (error) { frameIssue = error.message; }
    }
  }
  // Published captures have no assumed instrument, frame, precision target or study date.
  let p = published ? E.importProject({
    schema: 'subterra-v2', id: 'BENCHMARK:' + id, name: id, network: 'sanitary',
    simulationDeclared: source === 'SIMULATED', survey,
    control: {method: null, targetXY: null, targetZ: null},
    manholes: [], points: [], fieldValues: [], evidence: [], pair: [], rounds: [],
    surfaceSurveyComplete: false
  }) : E.project({
    name: id, frame, targetXY: .03, targetZ: .025,
    simulationDeclared: source === 'SIMULATED'
  });
  p = {...p, id: 'BENCHMARK:' + id};
  for (const [asset, x, y, z, captured] of input.covers) {
    const observationId = 'COVER:' + asset;
    if (published && captured?.physicalReference !== 'COVER_CENTER') {
      quarantined.push({observationId, reason: 'UNKNOWN_COVER_PHYSICAL_REFERENCE'});
      continue;
    }
    p = E.addManhole(p, {...metadata, ...captured, id: asset, observationId, x, y, z});
  }
  const assetExists = (project, assetId) => project.manholes.some(asset => asset.id === assetId);
  if (input.selection && (!published || [input.selection[0], input.selection[2]].every(asset => assetExists(p, asset))))
    p = E.setPair(p, input.selection[0], input.selection[2]);
  p = E.setSurfaceSurveyComplete(p, published ? Boolean(survey) && p.manholes.length >= 2 && input.surveyComplete === true : input.surveyComplete ?? true);
  const addPoint = (project, [observationId, kind, manholeId, openingId, x, y, z, sigmaZ, captured]) => {
    if (published && (!kind || captured?.physicalReference && captured.physicalReference !== kind ||
        !assetExists(project, manholeId))) {
      quarantined.push({observationId, reason: 'UNKNOWN_PHYSICAL_REFERENCE_OR_PARENT'});
      return project;
    }
    return E.addPoint(project, {...metadata, sigmaZ, ...captured, observationId, kind, manholeId, openingId, x, y, z});
  };
  if (index === 0) return {p, addPoint, quarantined, frameIssue};
  const openings = input.openings ?? [];
  for (const [asset, opening, role, diameterMm, material, captured] of openings) {
    if (published && !assetExists(p, asset)) {
      quarantined.push({observationId: JSON.stringify([asset, opening]), reason: 'UNKNOWN_PARENT_ASSET'});
      continue;
    }
    p = E.addOpening(p, asset, {...metadata, ...captured, id: opening, role,
      ...(index >= 2 ? {diameterMm, material} : {})});
  }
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
      if (published && ![a, b].every(asset => assetExists(p, asset))) {
        quarantined.push({observationId: captured.evidence.ref, reason: 'UNKNOWN_PARENT_ASSET'});
        continue;
      }
      p = E.setPair(p, a, b);
      const types = {ABSENT: 'DIRECT_SPAN_CONTRADICTION', ENDPOINT_ONLY: 'CCTV_CONTINUITY', PRESENT: 'CCTV_CONTINUITY',
        SONDE_TRACE: 'SONDE_TRACE', CCTV_TRACE: 'CCTV_TRACE', EM_TRACE: 'EM_TRACE', GPR_TRACE: 'GPR_TRACE'};
      const type = types[finding];
      if (!type) throw Error('Unsupported documentary finding ' + finding);
      p = E.evidence(p, {
        ...metadata, ...captured?.evidence, type, fromOpeningId, toOpeningId, directSpan: finding === 'PRESENT',
        ref: published ? captured.evidence.ref : captured?.evidence?.ref ?? 'BENCHMARK-DOCUMENT:' + p.evidence.length,
        originatorId: published ? captured.evidence.originatorId : captured?.evidence?.originatorId ?? 'SYNTHETIC-ORIGINATOR'
      });
      const evidenceSourceId = p.evidence.at(-1).id;
      for (const point of captured?.tracePoints ?? []) {
        p = addPoint(p, [...point.slice(0, 8), {...point[8], evidenceSourceId}]);
      }
      if (captured?.review || !published && (input.wireContract || !input.sourceClass && source === 'SIMULATED'))
        p = E.reviewEvidence(p, {...(published ? {} : {reviewerId: 'SYNTHETIC-REVIEWER', reviewRef: 'SYNTHETIC-REVIEW'}),
          ...captured?.review, evidenceSourceId, action: 'REVIEW'});
    }
    p = {...p, pair};
  }
  return {p, addPoint, quarantined, frameIssue};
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

function rankOpeningDirections(network, synthetic) {
  const observations = new Map(network.observations.map(observation => [observation.observationId, observation]));
  const ports = new Map(network.ports.map(item => [item.id, {portId: item.id, assetId: item.assetId,
    openingId: item.openingId, alternatives: []}]));
  const eligible = observation => observation?.normalized && observation.evidenceRef && observation.method &&
    observation.sourceClass === (synthetic ? 'SIMULATED' : 'FIELD_OBSERVED');
  const physicalAnchor = observation => eligible(observation) &&
    ['OPENING_CENTER', 'PIPE_INVERT'].includes(observation.pointDefinition);
  for (const candidate of network.candidates) {
    const port = ports.get(candidate.from.portId);
    if (!candidate.edgeId || !port) continue;
    const {bearing, openingDirectionFrom: outward, invertDifference, openingRoles, material, diameter} = candidate.features;
    const [anchor, remote] = candidate.geometry.vertices.map(point => observations.get(point.observationId));
    const axis = outward.observationIds.map(id => observations.get(id));
    const evidence = axis.length === 2 && axis.every(eligible) &&
      axis.map(item => item.pointDefinition).sort().join(',') === 'OPENING_CENTER,PIPE_AXIS_POINT';
    const excluded = !candidate.feasibility.locallyEligible || candidate.feasibility.globallyFeasible === false;
    const comparable = !excluded && evidence && physicalAnchor(anchor) && physicalAnchor(remote) &&
      Number.isFinite(outward.value) && Number.isFinite(bearing.value);
    const residual = comparable ? Math.round(10 * Math.abs(((outward.value - bearing.value + 540) % 360) - 180)) / 10 : null;
    port.alternatives.push({
      edge: edgeTuple(candidate), nominalDeg: bearing.value, outwardDeg: evidence ? outward.value : null,
      residualDeg: residual, anchorGroup: comparable ? JSON.stringify([anchor.observationId, remote.pointDefinition]) : null,
      state: excluded ? 'ENGINE_EXCLUDED' : comparable ? 'COMPARABLE' : 'UNSCORED',
      context: {roles: openingRoles.value, signedFallM: invertDifference.value, material: material.value, diameter: diameter.value}
    });
  }
  const complete = network.search.candidateSearchComplete && network.search.status === 'COMPLETE';
  for (const port of ports.values()) {
    const active = port.alternatives.filter(item => item.state !== 'ENGINE_EXCLUDED');
    const groups = new Map();
    for (const alternative of active.filter(item => item.state === 'COMPARABLE')) {
      if (!groups.has(alternative.anchorGroup)) groups.set(alternative.anchorGroup, []);
      groups.get(alternative.anchorGroup).push(alternative);
    }
    port.groups = [...groups].map(([anchorGroup, group]) => ({
      anchorGroup, ranked: [...new Set(group.map(item => item.residualDeg))].sort((a, b) => a - b)
        .map(residualDeg => ({residualDeg, tiedEdges: group.filter(item => item.residualDeg === residualDeg).map(item => item.edge)}))
    }));
    const first = port.groups[0]?.ranked[0];
    const allComparable = groups.size === 1 && [...groups.values()][0].length === active.length;
    port.leader = complete && active.length >= 2 && allComparable && first.tiedEdges.length === 1 ? first.tiedEdges[0] : null;
    port.status = port.leader ? 'LOCAL_ANGULAR_LEADER' : !complete ? 'SEARCH_OR_DOCUMENT_CONFLICT'
      : active.length < 2 ? 'FEWER_THAN_TWO_ACTIVE_ALTERNATIVES' : !allComparable ? 'EVIDENCE_MISSING_OR_INCOMPARABLE' : 'TIED';
  }
  return {
    policy: 'TASK07-LOCAL-OUTWARD-ANGLE-v1', possibleUnobservedAssets: true,
    declaresConnection: false, ports: [...ports.values()]
  };
}

function findScope(network, selection, index) {
  if (!selection) return null;
  const [a, aPort, b, bPort] = selection;
  return network.candidates.find(c => c.from.assetId === a && c.to.assetId === b &&
    c.from.portId === (index ? port(a, aPort) : null) && c.to.portId === (index ? port(b, bPort) : null)) ?? null;
}

function nearest(covers) {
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

function efficiency(engine, input, id, frame, search, published) {
  if (!input.acquisition) return null;
  const {SubterraV2: E, SubterraMeasurements: P} = engine;
  const {p: initial, addPoint} = benchmarkProject(engine, input, id, frame, 1, search, published);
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
  const {SubterraV2: E, SubterraMeasurements: P} = engine;
  const rows = [], timings = [], failures = [];
  const historical = dataset.kind === 'ncsf', published = dataset.kind === 'published';
  const frame = input => published ? input.frame : input.frame ?? options.analyticalFrame;
  const entries = historical ? [[dataset.id, {selection: dataset.scopedPorts}]] : Object.entries(dataset.input.cases);
  for (const [id, input] of entries) {
    for (const [index, round] of options.rounds.entries()) {
      try {
        const search = {...options.search, ...input.search, mode: index ? 'NETWORK' : 'COVER_PAIRS_ONLY'};
        const {p, quarantined, frameIssue} = historical
          ? {p: {...E.importSimulationStage(dataset.input, index), rounds: [], accepted: null, demo: null}}
          : benchmarkProject(engine, input, id, frame(input), index, search, published);
        const gisPlan = input.gisPlan ?? null;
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
            ...p.manholes.flatMap(asset => asset.openings.map(opening => opening.sourceClass)), ...p.evidence.map(doc => doc.sourceClass),
            ...(gisPlan ? ['HISTORICAL_RECORD'] : [])])].sort(),
          simulation: historical || Boolean(input.wireContract) || network.simulationFlag,
          assets: network.assets.length, ports: network.ports.length,
          observations: {available: p.manholes.length + p.points.length + p.manholes.reduce((n, m) => n + m.openings.length, 0) +
            p.evidence.length + (gisPlan?.positions.length ?? 0), excludedCoordinates: network.excludedObservations.length +
              (gisPlan?.positions.length ?? 0) + (quarantined?.length ?? 0)},
          directedCandidates: network.candidates.length, assetCandidates, physicalCandidates,
          predictions: uniqueEdges(predictions),
          nearest: nearest(gisPlan ? gisPlan.positions.map(([assetId, x, y]) => ({assetId, normalized: {x, y}})) :
            network.observations.filter(record => record.pointDefinition === 'COVER_CENTER')),
          search: network.search,
          ...(published ? {publishedAudit: {quarantined, frameIssue, declaredFrame: input.frame ?? null,
            excludedObservations: network.excludedObservations,
            gisPlanOnly: gisPlan ? {records: gisPlan.positions.length, source: gisPlan.evidenceRef,
              crs: gisPlan.horizontalCrs, unit: gisPlan.horizontalUnit, physicalReference: null, verticalDatum: null} : null}} : {}),
          ...(dataset.rankOpeningDirections ? {openingRanking: rankOpeningDirections(network, !published)} : {}),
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
      acquisitions[id] = efficiency(engine, input, id, frame(input),
        {...options.search, ...input.search, mode: 'NETWORK'}, published);
    } catch (error) {
      failures.push({id, round: 'ACQUISITION', message: error.message});
    }
  }
  return {rows, timings, failures, acquisitions};
}

if (require.main === module) {
  const request = JSON.parse(fs.readFileSync(0, 'utf8'));
  const engine = loadEngine(request.files, request.engineVersion);
  const result = evaluate(engine, request.dataset, request.options);
  process.stdout.write(JSON.stringify(result));
}

module.exports = {benchmarkProject, evaluate, loadEngine, rankOpeningDirections};
