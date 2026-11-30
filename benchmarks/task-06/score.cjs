'use strict';

const pair = (a, b) => a < b ? [a, b] : [b, a];
const portEdge = ([a, ap, b, bp]) => a < b ? [a, ap, b, bp] : [b, bp, a, ap];
const edgeKeys = values => new Set(values.map(value => JSON.stringify(value)));
const share = (n, d) => d > 0 ? n / d : null;
const difference = (a, b) => Number.isFinite(a) && Number.isFinite(b) ? a - b : null;

function connectivity(actual, declared, candidates) {
  if (actual === null || declared === null) return {
    tp: null, fp: null, fn: null, precision: null, recall: null, f1: null,
    candidateRecall: null, candidateSize: candidates?.length ?? null,
    abstained: declared === null ? null : !declared.length, unresolved: null
  };
  const truth = edgeKeys(actual), prediction = edgeKeys(declared);
  const tp = [...prediction].filter(id => truth.has(id)).length;
  const fp = prediction.size - tp, fn = truth.size - tp;
  const candidateKeys = candidates === null ? null : edgeKeys(candidates);
  const candidateHits = candidateKeys ? [...truth].filter(id => candidateKeys.has(id)).length : null;
  return {tp, fp, fn, precision: share(tp, tp + fp), recall: share(tp, tp + fn), f1: share(2 * tp, 2 * tp + fp + fn),
    candidateHits, candidateTruth: candidateKeys ? truth.size : null, candidateRecall: candidateKeys ? share(candidateHits, truth.size) : null,
    candidateSize: candidateKeys?.size ?? null, abstained: prediction.size === 0, unresolved: fn > 0 || prediction.size === 0};
}

function positiveAgreement(actual, declared, candidates) {
  const result = connectivity(actual, declared, candidates);
  return {...result, fp: null, precision: null, f1: null,
    unassessedDeclarations: declared ? edgeKeys(declared).size - result.tp : null,
    referenceCompleteness: 'POSITIVE_LINKS_ONLY'};
}

function totals(rows) {
  const comparable = rows.filter(row => row.tp !== null);
  const add = key => comparable.reduce((total, row) => total + row[key], 0);
  const tp = comparable.length ? add('tp') : null;
  const partial = comparable.some(row => row.referenceCompleteness === 'POSITIVE_LINKS_ONLY');
  const fp = comparable.length && !partial ? add('fp') : null;
  const fn = comparable.length ? add('fn') : null;
  const declarations = rows.filter(row => row.abstained !== null);
  const candidates = rows.filter(row => row.candidateSize !== null);
  return {
    cases: rows.length, scoredCases: comparable.length, tp, fp, fn,
    precision: partial ? null : share(tp, tp + fp), recall: share(tp, tp + fn),
    f1: partial ? null : share(2 * tp, 2 * tp + fp + fn),
    ...(partial ? {unassessedDeclarations: comparable.reduce((sum, row) => sum + (row.unassessedDeclarations ?? 0), 0), referenceCompleteness: 'POSITIVE_LINKS_ONLY'} : {}),
    candidateRecall: share(add('candidateHits'), add('candidateTruth')),
    candidateSize: candidates.length ? candidates.reduce((sum, row) => sum + row.candidateSize, 0) : null,
    abstainedCases: declarations.length ? declarations.filter(row => row.abstained).length : null,
    unresolvedCases: comparable.length ? comparable.filter(row => row.unresolved).length : null,
    predictionCoverage: share(declarations.filter(row => !row.abstained).length, declarations.length)
  };
}

const errorNames = ['horizontalM', 'verticalM', 'depthM', 'chordM', 'routeM'];
function summarize(values) {
  const usable = values.filter(Number.isFinite), n = usable.length;
  if (n === 0) return {n, meanSigned: null, mae: null, rmse: null, median: null, p95: null, max: null};
  const absolute = usable.map(Math.abs).sort((a, b) => a - b);
  const quantile = q => {
    const index = q * (n - 1), low = Math.floor(index), high = Math.ceil(index);
    return absolute[low] + (index - low) * (absolute[high] - absolute[low]);
  };
  return {
    n, meanSigned: usable.reduce((sum, value) => sum + value, 0) / n,
    mae: absolute.reduce((sum, value) => sum + value, 0) / n,
    rmse: Math.sqrt(usable.reduce((sum, value) => sum + value ** 2, 0) / n),
    median: quantile(.5), p95: quantile(.95), max: absolute.at(-1)
  };
}

function geometryReport(row, truth, method) {
  const {geometry, chord} = row;
  const estimate = method === 'chordBaseline' ? chord : geometry;
  const endpoints = method === 'endpoints';
  const sameScope = estimate && JSON.stringify(estimate.scope) === JSON.stringify(truth.scope);
  const compatible = sameScope && estimate.frame === truth.frame && estimate.distanceBasis === truth.horizontalBasis;
  const likeChord = compatible && estimate.planReference === truth.reference;
  const chordM = likeChord ? difference(estimate.chordM, truth.chordM) : null;
  const routeM = method === 'chordBaseline' && likeChord ? difference(estimate.chordM, truth.routeM)
    : endpoints && likeChord ? difference(estimate.routeM, truth.routeM) : null;
  const samples = truth.samples.map(({t, xyz, depthM: expectedDepth, depthDefinition}) => {
    const index = t === 0 ? 0 : t === 1 ? 1 : null;
    let xyzEstimate = null, depthM = null;
    if (compatible && endpoints && index !== null) {
      const ref = geometry.endpoints[index][truth.reference];
      xyzEstimate = ref?.location;
      depthM = ref?.depthDefinition === depthDefinition ? difference(ref?.depth.value, expectedDepth) : null;
    }
    if (likeChord && !endpoints) {
      if (method === 'engineStraightScenario') {
        const sample = geometry.scenario.find(row => row.t === t && Number.isFinite(row.z));
        if (sample) xyzEstimate = {...sample.xy, z: sample.z};
      } else {
        const [a, b] = chord.endpoints;
        xyzEstimate = Object.fromEntries(['x', 'y', 'z'].map(axis => [axis, a[axis] + t * (b[axis] - a[axis])]));
      }
    }
    const dx = difference(xyzEstimate?.x, xyz[0]), dy = difference(xyzEstimate?.y, xyz[1]);
    return {t, depthDefinition: depthDefinition ?? null, horizontalM: dx !== null && dy !== null ? Math.hypot(dx, dy) : null,
      verticalM: difference(xyzEstimate?.z, xyz[2]), depthM};
  });
  return {status: compatible ? 'COMPATIBLE_SCOPE' : estimate ? 'INCOMPATIBLE_SCOPE_OR_FRAME' : 'NO_SCOPED_ESTIMATE',
    reference: truth.reference, chordM, routeM, samples};
}

const geometryMethods = ['endpoints', 'engineStraightScenario', 'chordBaseline'];
function geometryTotals(rows) {
  return Object.fromEntries(geometryMethods.map(method => {
    const valid = rows.map(row => row.geometry?.[method]).filter(Boolean);
    return [method, Object.fromEntries(errorNames.map(error => [error, summarize(valid.flatMap(comparison =>
      ['chordM', 'routeM'].includes(error) ? [comparison[error]] : comparison.samples.map(sample => sample[error])))]))];
  }));
}

function validateReference(reference, kind) {
  if (reference.schema !== 'subterra-benchmark-reference/1' || !reference.cases || typeof reference.cases !== 'object')
    throw Error('Unsupported benchmark reference schema');
  const text = value => typeof value === 'string' && value.trim().length > 0;
  const isEdge = edge => Array.isArray(edge) && edge.length === 4 && edge.every(text) && edge[0] !== edge[2];
  const isOptionalFinite = value => value == null || Number.isFinite(value);
  for (const [id, ref] of Object.entries(reference.cases)) {
    if (!ref || typeof ref !== 'object') throw Error('Invalid reference case ' + id);
    if (ref.edges !== null && (!Array.isArray(ref.edges) || ref.edges.some(edge => !isEdge(edge))))
      throw Error('Invalid reference edge set ' + id);
    if (kind === 'published' && ref.edges !== null && ref.connectivityComplete !== true)
      throw Error('A published topology must explicitly declare a complete evaluation scope: ' + id);
    if (ref.assetEdges !== undefined && (kind !== 'published' || ref.edges !== null ||
        !['CLOSED_PUBLISHED_GIS_SCOPE', 'PARTIAL_PUBLISHED_GIS_POSITIVES'].includes(ref.assetReferenceScope) || !Array.isArray(ref.assetEdges) ||
        ref.assetEdges.some(edge => !Array.isArray(edge) || edge.length !== 2 || !edge.every(text) || edge[0] === edge[1])))
      throw Error('Invalid published GIS-only asset reference: ' + id);
    const geometry = ref.geometry;
    if (!geometry) continue;
    if (!isEdge(geometry.scope) || !text(geometry.frame) || !text(geometry.horizontalBasis) ||
        !['INTERNAL_INVERT', 'INTERNAL_CROWN', 'EXTERNAL_CROWN', 'INTERNAL_CENTERLINE'].includes(geometry.reference) ||
        ![geometry.chordM, geometry.routeM].every(value => isOptionalFinite(value) && (value == null || value >= 0)) ||
        !Array.isArray(geometry.samples) || geometry.samples.some(sample =>
          !Number.isFinite(sample.t) || sample.t < 0 || sample.t > 1 ||
          !Array.isArray(sample.xyz) || sample.xyz.length !== 3 || !sample.xyz.every(isOptionalFinite) ||
          !isOptionalFinite(sample.depthM) || (Number.isFinite(sample.depthM) && !text(sample.depthDefinition))) ||
        new Set(geometry.samples.map(sample => sample.t)).size !== geometry.samples.length)
      throw Error('Invalid compatible-geometry declaration ' + id);
  }
}

function scoreOpeningRanking(ranking, actual) {
  const {ports} = ranking;
  const truth = new Map();
  for (const edge of actual ?? []) {
    for (const i of [0, 2]) {
      const key = JSON.stringify([edge[i], edge[i + 1]]);
      if (!truth.has(key)) truth.set(key, new Set());
      truth.get(key).add(JSON.stringify(edge));
    }
  }
  const portsWithAnswers = ports.filter(p => truth.has(JSON.stringify([p.assetId, p.openingId])));
  const leaders = portsWithAnswers.filter(p => p.leader);
  const eligibleTruthPortKeys = new Set(portsWithAnswers.map(p => JSON.stringify([p.assetId, p.openingId])));
  const agreements = leaders.filter(p => truth.get(JSON.stringify([p.assetId, p.openingId])).has(JSON.stringify(p.leader))).length;
  return {
    ...ranking, observedPorts: ports.length, comparablePorts: ports.filter(p => p.groups.length > 0).length,
    allLocalLeaders: ports.filter(p => p.leader).length,
    observedPortsWithReference: actual ? portsWithAnswers.length : null,
    referencePortsOutsideObservedScope: actual ? [...truth.keys()].filter(key => !eligibleTruthPortKeys.has(key)).length : null,
    leadersWithReference: actual ? leaders.length : null, agreements: actual ? agreements : null,
    abstainedPortsWithReference: actual ? portsWithAnswers.length - leaders.length : null,
    leaderAgreement: actual ? share(agreements, leaders.length) : null,
    leaderCoverage: actual ? share(leaders.length, portsWithAnswers.length) : null
  };
}

function scoreDataset(dataset, assessment, reference, provenance, protocol) {
  const failures = [...assessment.failures], cases = [], checks = [];
  const tape = new Map(assessment.timings.map(timing => [JSON.stringify([timing.id, timing.round]), timing.elapsedMs]));
  const historical = dataset.kind === 'ncsf';
  if (!historical) validateReference(reference, dataset.kind);
  for (const row of assessment.rows) {
    const ref = historical ? null : reference.cases[row.id];
    const actual = ref?.edges?.map(portEdge) ?? null;
    const assets = ref?.assetEdges?.map(([a, b]) => pair(a, b)) ?? (actual
      ? [...edgeKeys(actual.map(([a, , b]) => pair(a, b)))].map(JSON.parse) : null);
    const assetScore = ref?.assetReferenceScope === 'PARTIAL_PUBLISHED_GIS_POSITIVES'
      ? positiveAgreement : connectivity;
    const predictions = [...edgeKeys(row.predictions.map(([a, , b]) => pair(a, b)))].map(JSON.parse);
    cases.push({
      id: row.id, round: row.round, cohort: row.cohort, sourceClasses: row.sourceClasses, simulation: row.simulation,
      assets: row.assets, ports: row.ports, observations: row.observations,
      ...(row.publishedAudit ? {publishedAudit: row.publishedAudit, assetReferenceScope: ref?.assetReferenceScope ?? null} : {}),
      elapsedMs: tape.get(JSON.stringify([row.id, row.round])) ?? null,
      directedCandidates: row.directedCandidates, search: {
        candidateSearchComplete: row.search.candidateSearchComplete, matchingStatus: row.search.status,
        visitedAssetPairs: row.search.visitedAssetPairs, unassessedAssetPairs: row.search.unassessedAssetPairs,
        visitedNodes: row.search.visitedNodes, hypothesisCount: row.search.hypothesisCount,
        candidateTruncationReason: row.search.candidateTruncationReason, reasons: row.search.reasons
      },
      connectivity: {
        asset: assetScore(assets, predictions, row.assetCandidates),
        port: connectivity(actual, row.predictions, row.physicalCandidates),
        nearest: assetScore(assets, row.nearest, null)
      },
      geometry: ref?.geometry ? Object.fromEntries(geometryMethods.map(method =>
        [method, geometryReport(row, ref.geometry, method)])) : null,
      ...(row.openingRanking ? {openingRanking: scoreOpeningRanking(row.openingRanking, actual)} : {}),
      declaredEdges: row.predictions, nearestEdges: row.nearest, conflicts: row.conflicts, scoped: row.summary
    });
  }
  if (!historical) {
    for (const {id} of assessment.rows.filter(row => row.round === 'R0')) {
      if (!Object.hasOwn(reference.cases, id)) failures.push({id, round: 'REFERENCE', message: 'Missing case reference declaration'});
    }
    for (const [id, ref] of Object.entries(reference.cases)) {
      const rows = assessment.rows.filter(row => row.id === id);
      if (rows.length === 0) failures.push({id, round: 'REFERENCE', message: 'No frozen observations found for reference case'});
      for (const {round, values} of ref.expected ?? []) {
        const row = rows.find(item => item.round === round);
        const scored = cases.find(item => item.id === id && item.round === round);
        const available = row ? {
          ...(row.openingRanking ? {localLeaders: row.openingRanking.ports.filter(port => port.leader)
            .map(port => [port.assetId, port.openingId, port.leader]),
            localRankingAgreement: scored.openingRanking.agreements} : {}),
          ...row.summary, predictions: row.predictions, assetCandidates: row.assetCandidates.length,
          physicalCandidates: row.physicalCandidates.length, hypotheses: row.search.hypothesisCount,
          candidateComplete: row.search.candidateSearchComplete, matchingStatus: row.search.status
        } : {};
        for (const [field, expected] of Object.entries(values)) {
          const actual = available[field];
          const pass = Number.isFinite(expected) ? Number.isFinite(actual) && Math.abs(actual - expected) <= protocol.tolerance
            : actual !== undefined && JSON.stringify(actual) === JSON.stringify(expected);
          checks.push({id, round, field, expected, actual: actual ?? null, pass});
          if (!pass) failures.push({id, round, field, expected, actual: actual ?? null, message: 'Analytical expectation failed'});
        }
      }
    }
  }
  const summary = {};
  for (const cohort of [...new Set(cases.map(row => row.cohort))]) {
    summary[cohort] = Object.fromEntries(protocol.rounds.map(round => {
      const rows = cases.filter(row => row.cohort === cohort && row.round === round);
      return [round, {
        connectivity: Object.fromEntries(['asset', 'port', 'nearest'].map(type =>
          [type, totals(rows.map(row => row.connectivity[type]))])),
        geometry: geometryTotals(rows), timingMs: summarize(rows.map(row => row.elapsedMs))
      }];
    }));
  }
  const acquisitions = Object.entries(assessment.acquisitions).map(([id, row]) => ({id, ...row}));
  const matched = acquisitions.filter(row => row.reduction !== null);
  const fixedTotal = matched.reduce((sum, row) => sum + row.fixed.required, 0);
  const adaptiveTotal = matched.reduce((sum, row) => sum + row.adaptive.required, 0);
  let retrospective = null;
  if (historical) {
    const historicalPipe = reference.pipes?.find(pipe => pipe.id === dataset.recordedPipeId);
    const [historicalCovers, recorded] = provenance;
    if (!historicalPipe || !Number.isFinite(recorded?.length?.recorded) || recorded.length.unit !== 'ft' ||
        !Array.isArray(historicalCovers?.manholes) || !Array.isArray(historicalPipe.coordinatesWGS84))
      throw Error('Missing pinned NCSF retrospective comparison inputs');
    retrospective = {
      historicalSourceCommit: historicalCovers.sourceCommit, gisFeatures: reference.pipes.length,
      historicManholes: historicalCovers.manholes.length, historicalFeature: historicalPipe.id,
      referenceDescription: recorded.source, referenceCrs: recorded.geometry.crs,
      historicalVerticalDatum: historicalCovers.historicalVerticalDatum, scopedPorts: dataset.scopedPorts,
      archivedFixtureGenerationProvenance: null, independentlyVerifiedFieldTrial: false,
      recordedGisLengthM: recorded.length.recorded * .3048,
      scopedChordByRoundM: Object.fromEntries(cases.map(row => [row.round, row.scoped.chordM ?? null])),
      lengthComparability: 'PROJECTED_NOMINAL_CHORD_VS_HISTORICAL_GIS_LENGTH_NO_ERROR_SCORE'
    };
  }
  return {id: dataset.id, cases, summary, acquisitions, checks, failures, retrospective,
    matchedAcquisitionReduction: fixedTotal > 0 ? (fixedTotal - adaptiveTotal) / fixedTotal : null};
}

function compareTargets(report, deterministic, targets) {
  const choose = (value, target, comparison) => ({value: value ?? null, target,
    status: value == null ? 'NOT_EVALUABLE' : comparison(value, target) ? 'MET' : 'MISSED'});
  const up = (a, b) => a >= b, down = (a, b) => a <= b;
  const gisOnly = report.cases.some(row => row.assetReferenceScope?.endsWith('PUBLISHED_GIS_SCOPE') ||
    row.assetReferenceScope === 'PARTIAL_PUBLISHED_GIS_POSITIVES');
  const {geometry, connectivity: {asset}} = report.summary.ANALYTICAL_SYNTHETIC?.R3 ??
    (!gisOnly && report.summary.PUBLISHED?.R3 || {geometry: null, connectivity: {asset: null}});
  return {
    horizontalP95M: choose(geometry?.endpoints.horizontalM.p95, targets.horizontalP95M, down),
    depthP95M: choose(geometry?.endpoints.depthM.p95, targets.depthP95M, down),
    precision: choose(asset?.precision, targets.precision, up), recall: choose(asset?.recall, targets.recall, up),
    predictionCoverage: asset?.predictionCoverage ?? null,
    observationReduction: choose(report.matchedAcquisitionReduction, targets.observationReduction, up),
    deterministic: choose(deterministic, targets.deterministic, (a, b) => a === b),
    applicability: 'COHORT_AND_REFERENCE_SPECIFIC_NO_FIELD_CERTIFICATION'
  };
}

module.exports = {compareTargets, connectivity, geometryReport, positiveAgreement, scoreDataset, summarize};
