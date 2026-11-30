'use strict';

const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {performance} = require('node:perf_hooks');
const {loadEngine} = require('../task-06/assess.cjs');
const {aimed, edge, pair, followUp} = require('../task-07-correction/worker.cjs');
const {project, declaration} = require('./fixture.cjs');

const key = value => JSON.stringify(value);
const hash = value => createHash('sha256').update(key(value)).digest('hex');
const distinct = rows => [...new Map(rows.map(row => [key(row), row])).values()];
const selected = status => ['INFERRED_UNIQUE_WITHIN_MODEL', 'DOCUMENTED_DIRECT_SPAN'].includes(status);

function captureGeometry(engine, p, candidate, search) {
  const options = {candidateId: candidate.id, search, reference: 'INTERNAL_INVERT'};
  const E = engine.SubterraV2;
  const geometry = E.geometryForCandidate ? E.geometryForCandidate(p, candidate, options) : E.assessGeometry(p, options);
  return geometry.endpoints.map(end => ({port: [end.assetId, end.openingId],
    invert: end.references.INTERNAL_INVERT.location, crownCoverM: end.references.EXTERNAL_CROWN.depth.value}));
}

function reportNetwork(output, input) {
  const {status, reasons, candidateSearchComplete, candidateTruncationReason, physicalEdges, visitedNodes,
    hypothesisCount, evaluatedHypotheses} = {...output.search, physicalEdges: output.physicalEdges.length};
  const scopes = input.scopes.map(declared => {
    const alternatives = aimed(output, declared);
    const predictions = status === 'COMPLETE' ? alternatives.filter(c => c.feasibility.conditionallyRequired &&
      c.features.continuity.value === 'DOCUMENTED_DIRECT_SPAN').map(pair) : [];
    return {id: declared.id, from: declared.from, candidates: alternatives.map(pair),
      survivors: alternatives.filter(c => c.feasibility.locallyEligible).map(pair), predictions, priorities: [],
      exclusions: [], physicalAbsence: [], status: predictions.length ? 'DOCUMENTED_DIRECT_SPAN' : 'UNRESOLVED', measurement: null};
  });
  return {scopes, search: {status, reasons, candidateComplete: candidateSearchComplete, candidateTruncationReason,
    physicalEdges, matchingEdges: output.physicalEdges.filter(e => !e.constraints.length).length,
    visitedNodes, assignments: hypothesisCount, evaluatedAssignments: evaluatedHypotheses}};
}

function reportEngineering(output) {
  const scopes = output.scopes.map(scope => {
    const named = scope.candidates.find(c => c.id === scope.inference.candidateId);
    const chosen = selected(scope.inference.status) && named ? [edge(named.from, named.to)] : [];
    const priorityId = scope.conclusions?.provisionalPriority?.candidateId ??
      (scope.inference.status === 'PRIORITIZED_WITHIN_MODEL' ? scope.prioritized : null);
    const priorities = scope.candidates.filter(c => c.id === priorityId).map(c => edge(c.from, c.to));
    const exclusion = scope.candidates.filter(c => c.status === 'EXCLUDED_WITHIN_DECLARED_MODELS').map(c => ({
      edge: edge(c.from, c.to), certificates: c.models.flatMap(m => m.rules.filter(r =>
        r.applicability === 'REQUIRED' && r.certificate).map(r => ({
        rule: r.rule_id, family: m.family, assumptions: r.assumption_ids, ...r.certificate
      })))
    }));
    return {id: scope.id, from: scope.source, candidates: scope.candidates.map(c => edge(c.from, c.to)),
      survivors: scope.candidates.filter(c => scope.eligible.includes(c.id)).map(c => edge(c.from, c.to)),
      predictions: chosen, priorities, exclusions: exclusion, physicalAbsence: scope.conclusions?.physicalVerification.physicalAbsenceAssertions ?? [],
      status: scope.inference.status, measurement: scope.measurement, conclusions: scope.conclusions ?? null};
  });
  const s = output.search, a = s.audit;
  return {scopes, search: {status: s.status, reasons: s.reasons, candidateComplete: s.candidateComplete,
    candidateTruncationReason: s.candidateTruncationReason ?? null, physicalEdges: s.originalPhysicalEdges,
    matchingEdges: a?.matchingEdgeCount ?? s.originalPhysicalEdges, assignments: s.count, audit: a ?? null,
    visitedNodes: a?.visitedNodes ?? null, evaluatedAssignments: a?.evaluatedAssignments ?? null}};
}

function reportNearest(network, input, index) {
  const scopes = input.scopes.map(scope => {
    const [, x, y] = input.covers.find(row => row[0] === scope.from[0]);
    const distance = ([asset]) => {
      const [, a, b] = input.covers.find(row => row[0] === asset);
      return Math.hypot(x - a, y - b);
    };
    const receivers = scope.receivers.filter(end => index && network.ports.some(p => p.assetId === end[0] && p.openingId === end[1]));
    const nearest = receivers.sort((a, b) => distance(a) - distance(b) || (key(a) < key(b) ? -1 : 1))[0];
    return {id: scope.id, from: scope.from, candidates: null, survivors: null, predictions: nearest ? [edge(scope.from, nearest)] : [],
      priorities: [], exclusions: [], physicalAbsence: [], status: 'NEAREST_VISIBLE_COVER_ASSUMPTION', measurement: null};
  });
  return {scopes, search: null};
}

function assess(engine, request) {
  const engineering = [], timings = [], failures = [];
  const E = engine.SubterraV2, H = engine.SubterraInference;
  for (const [cohort, {stages, observations}] of Object.entries(request.cohorts)) {
    for (const [id, input] of Object.entries(observations.cases)) {
      for (const [index, stage] of stages.entries()) {
        try {
          const p = project(engine, id, input, index, cohort === 'integrated');
          const raw = H ? declaration(input, p, index) : null;
          const search = {...input.search, mode: index ? 'NETWORK' : 'COVER_PAIRS_ONLY'};
          const started = performance.now();
          const output = H ? H.assess(p, raw, search) : E.assessNetwork(p, search);
          const elapsedMs = performance.now() - started;
          const result = H ? reportEngineering(output) : reportNetwork(output, input);
          // The old corrective code did a legacy solve over this same input before screening.
          // Read its visit counts separately, outside the timed assessment, to expose that cost.
          const network = H ? (E.generateNetwork ? E.generateNetwork(p, search).network : E.assessNetwork(p, search)) : output;
          if (H && !E.generateNetwork) {
            result.search.visitedNodes = network.search.visitedNodes;
            result.search.evaluatedAssignments = network.search.evaluatedHypotheses;
            result.search.matchingEdges = network.physicalEdges.filter(e => !e.constraints.length).length;
            result.search.legacyMatchingStatus = network.search.status;
            result.search.candidateTruncationReason = network.search.candidateTruncationReason;
          }
          const nearest = H ? null : reportNearest(network, input, index);
          for (const assessment of [result, nearest].filter(Boolean)) {
            const predictions = distinct(assessment.scopes.flatMap(s => s.predictions));
            assessment.geometry = predictions.map(prediction => {
              const candidate = network.candidates.find(c => c.edgeId && key(pair(c)) === key(prediction));
              return {edge: prediction, ends: candidate ? captureGeometry(engine, p, candidate, search) : null};
            });
          }
          const replay = H && index === 2 && cohort === 'original' ? followUp(engine, p, input, search, output) : null;
          engineering.push({cohort, id, stage, result, nearest, replay, outputHash: hash(output),
            observations: {covers: p.manholes.length, openingInventory: p.manholes.reduce((n, a) => n + a.openings.length, 0),
              xyz: p.points.length, chamberModels: index >= 4 ? input.walls?.length ?? 0 : 0,
              sections: index >= 4 ? input.sections?.length ?? 0 : 0}});
          timings.push({cohort, id, stage, elapsedMs});
        } catch (error) {
          failures.push({cohort, id, stage, message: error.message});
        }
      }
    }
  }
  return {engineering, timings, failures};
}

const request = JSON.parse(fs.readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(assess(loadEngine(request.files, request.version), request)));
