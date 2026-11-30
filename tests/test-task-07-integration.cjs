'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {loadEngine} = require('../benchmarks/task-06/assess.cjs');
const {withPinnedEngine} = require('../benchmarks/pinned-engine.cjs');
const {project, declaration} = require('../benchmarks/task-07-integration/fixture.cjs');
const inputs = require('../benchmarks/task-07-integration/observations.json').cases;
const original = require('../benchmarks/task-07-correction/observations.json').cases;
const protocol = require('../benchmarks/task-07-integration/config.json');
const approved = require('../benchmarks/task-06/protocol-v2.json').engine;
const sources = [...approved.files, {path: 'v2-inference-math.js'}, {path: 'v2-inference.js'}];
const engine = loadEngine(sources.map(source => path.resolve(__dirname, '..', source.path)), approved.version);
const {SubterraV2: E, SubterraInference: H, SubterraIntegrity: I} = engine;
const plain = x => JSON.parse(JSON.stringify(x));
const check = (title, verify) => { verify(); console.log('PASS ' + title); };

function build(id, stage, data = inputs[id], runtime = engine) {
  const p = project(runtime, id, data, stage, Boolean(inputs[id]));
  return {data, p, raw: declaration(data, p, stage), search: {...data.search, mode: stage ? 'NETWORK' : 'COVER_PAIRS_ONLY'}};
}
function assess(fixture) {
  return H.assess(fixture.p, fixture.raw, fixture.search);
}
const rule = (scope, end, family, id) => scope.candidates.find(c => c.to[0] === end).models.find(m => m.family === family)
  .rules.find(r => r.rule_id === id);

check('screening and rule geometry run before the reused exact matcher', () => {
  const f = build('interacting-ports', 4);
  const {generateNetwork, assessNetwork, geometryForCandidate} = E;
  assert.equal(assessNetwork(f.p, f.search).search.reasons[0], 'PHYSICAL_EDGE_LIMIT');
  let invoked = 0, geometry = 0;
  try {
    E.generateNetwork = (...args) => {
      const generated = generateNetwork(...args);
      assert.equal(generated.network.search.status, 'NOT_RUN');
      return {...generated, match(...constraints) {
        assert.ok(geometry > 0);
        invoked++;
        return generated.match(...constraints);
      }};
    };
    E.assessNetwork = (...args) => {
      assert.equal(invoked, 1, 'Legacy matching attempted before feasibility was established');
      return assessNetwork(...args);
    };
    E.geometryForCandidate = (...args) => {
      assert.equal(invoked, 0);
      geometry++;
      return geometryForCandidate(...args);
    };
    // Include the existing compatible endpoint depth rule to exercise the pre-matching geometry path.
    f.raw.scopes[0].criteria = {...f.raw.scopes[0].criteria, cover: {mode: 'ADVISORY', unit: 'm', value: [1, 10]}};
    const result = assess(f);
    const {audit} = result.search;
    assert.equal(invoked, 1);
    assert.equal(result.search.status, 'COMPLETE');
    assert.equal(result.search.originalPhysicalEdges, 21);
    assert.equal(audit.matchingEdgeCount, 13);
    assert.equal(audit.modelExclusions.length, 4);
    assert.equal(audit.obligationOmissions.length, 4);
    assert.equal(result.search.count, 4);
    assert.deepEqual(plain(result.scopes.map(scope => scope.candidates.find(c => c.id === scope.inference.candidateId).to)),
      [['B', 'P'], ['C', 'P']]);
    for (const scope of result.scopes) {
      assert.equal(scope.inference.status, 'INFERRED_UNIQUE_WITHIN_MODEL');
      assert.deepEqual(plain(scope.conclusions.conditionalInference.conditions.matchingObligations), ['A', 'E']);
      assert.equal(scope.conclusions.physicalVerification.status, 'UNESTABLISHED');
      assert.equal(scope.conclusions.physicalVerification.physicalAbsenceAssertions.length, 0);
      assert.ok(scope.conclusions.physicalVerification.recommendation);
    }
    assert.equal(result.scopes[1].retainedCount, 2);
    assert.equal(result.scopes[1].conclusions.namedSurvivors.filter(row => row.inExactAssignment).length, 1);
  } finally {
    Object.assign(E, {generateNetwork, assessNetwork, geometryForCandidate});
  }
});

check('finite horizontal and vertical misses, solid wall, normal fit, oblique fit and section carry evidence', () => {
  const {scopes: [main]} = assess(build('interacting-ports', 4));
  for (const [asset, id] of [['C', 'G10'], ['D', 'G08'], ['F', 'G09'], ['G', 'G13']]) {
    const row = rule(main, asset, 'STRAIGHT', id);
    assert.equal(row.classification, 'FAIL_BOUNDED');
    assert.ok(row.certificate.references.length);
  }
  assert.equal(rule(main, 'B', 'STRAIGHT', 'G10').classification, 'PASS_BOUNDED');
  const {scopes: [oblique]} = assess(build('oblique-apertures', 4));
  assert.equal(rule(oblique, 'B', 'STRAIGHT', 'G10').classification, 'PASS_BOUNDED');
  assert.equal(rule(oblique, 'C', 'STRAIGHT', 'G10').classification, 'FAIL_BOUNDED');
});

check('curve elimination requires a compatible favorable upper grade and leaves design alternatives visible', () => {
  const f = build('curve-upper-bound', 4);
  const scoped = assess(f).scopes[0];
  const proof = rule(scoped, 'C', 'CURVED', 'G03');
  assert.equal(proof.classification, 'FAIL_BOUNDED');
  assert.ok(proof.context.maximumAverageGrade > 0.15 / 60 && proof.context.maximumAverageGrade < .005);
  assert.deepEqual(plain(proof.evidence_ids), ['I-A', 'I-C']);
  assert.equal(scoped.inference.status, 'INFERRED_UNIQUE_WITHIN_MODEL');
  assert.ok(scoped.conclusions.unknownAlternatives.unresolvedRouteFamilies.some(row =>
    row.candidateId === scoped.inference.candidateId && row.family === 'CURVED'));
  f.raw.scopes[0] = {...f.raw.scopes[0], criteria: {grade: {mode: 'REQUIRED', unit: '1', value: [.0025, .02]}}};
  assert.equal(rule(assess(f).scopes[0], 'C', 'CURVED', 'G03').classification, 'UNKNOWN');
  f.raw.scopes[0] = {...f.raw.scopes[0], regime: 'OTHER'};
  assert.equal(rule(assess(f).scopes[0], 'C', 'CURVED', 'G03').classification, 'UNKNOWN');
  f.raw.scopes[0] = {...f.raw.scopes[0], regime: 'MONOTONE_GRAVITY', families: ['CURVED', 'DROP'],
    criteria: {grade: {mode: 'ADVISORY', unit: '1', value: [.005, .02]}}};
  const advisory = assess(f).scopes[0];
  assert.equal(rule(advisory, 'C', 'DROP', 'G03').classification, 'UNKNOWN');
  assert.equal(advisory.excludedCount, 0);
  assert.ok(advisory.conclusions.designNoncompliance.some(row => row.family === 'CURVED'));
});

check('separate candidate and matching limits preserve alternatives and never declare uniqueness', () => {
  const cut = assess(build('bounded-limit', 2, original['bounded-limit']));
  assert.equal(cut.search.candidateComplete, false);
  assert.ok(cut.search.candidateTruncationReason);
  assert.equal(cut.search.count, null);
  assert.equal(cut.scopes[0].conclusions.conditionalInference, null);
  const partial = assess(build('matching-budget', 4));
  assert.equal(partial.search.candidateComplete, true);
  assert.deepEqual(plain(partial.search.reasons), ['SEARCH_NODE_LIMIT']);
  assert.equal(partial.search.audit.visitedNodes, 1);
  assert.equal(partial.search.count, null);
  assert.equal(partial.scopes[0].conclusions.namedSurvivors[0].inExactAssignment, null);
});

check('missing and contradictory evidence abstain, and round-specific survey requirements are explicit', () => {
  const at = (id, round) => assess(build(id, round)).scopes[0];
  assert.equal(at('missing-invert', 4).measurement.kind, 'PIPE_INVERT');
  assert.equal(at('missing-invert', 4).measurement.guaranteedReduction, 0);
  assert.equal(at('conflicting-invert', 4).inference.status, 'UNRESOLVED');
  assert.ok(at('interacting-ports', 3).measurement.review.some(item => item.rule === 'G08'));
  for (const id of ['identical-evidence-a', 'identical-evidence-b', 'noncompliant-advisory'])
    assert.equal(at(id, 4).conclusions.conditionalInference, null);
});

check('exact previous-version results replay and new archives preserve the old chain', () => {
  const old = withPinnedEngine(protocol.pr25, sources, files => {
    const runtime = loadEngine(files, approved.version);
    const caseId = 'closed-grade';
    const {p, raw, search} = build(caseId, 2, original[caseId], runtime);
    const prior = runtime.SubterraInference;
    return plain(prior.freeze(prior.declare(p, raw), search));
  });
  const frozen = old.engineeringAssessments[0];
  assert.equal(frozen.engineVersion, 'subterra-engineering-inference/1');
  assert.equal(I.hash(H.replay(frozen)), frozen.resultHash);
  const imported = H.importProject(old);
  const updated = H.freeze(imported, frozen.search);
  assert.equal(updated.engineeringAssessments.length, 2);
  assert.equal(updated.engineeringAssessments[1].previousResultHash, frozen.resultHash);
  assert.deepEqual(plain(updated.engineeringAssessments[0]), frozen);
  assert.equal(I.hash(H.replay(updated.engineeringAssessments[1])), updated.engineeringAssessments[1].resultHash);
});
