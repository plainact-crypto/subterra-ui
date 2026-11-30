#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {withPinnedEngine} = require('../pinned-engine.cjs');
const {connectivity, summarize} = require('../task-06/score.cjs');
const engine = require('../task-06/protocol-v2.json').engine;
const original = require('../task-07-correction/config.json');
const integrated = require('./config.json');

const root = path.resolve(__dirname, '../..');
const worker = path.join(__dirname, 'worker.cjs');
const cohorts = {
  original: {dir: path.join(__dirname, '../task-07-correction'), config: original, schema: 'subterra-corrective'},
  integrated: {dir: __dirname, config: integrated, schema: 'subterra-integrated'}
};
const originalGroups = {
  'closed-grade': 'IDENTIFIABLE', 'open-grade': 'AMBIGUOUS', boundary: 'AMBIGUOUS',
  'curved-unknown': 'MISSPECIFIED', 'legacy-advisory': 'AMBIGUOUS', 'pressure-exception': 'AMBIGUOUS',
  conflicting: 'AMBIGUOUS', 'bounded-limit': 'RESOURCE_LIMITED', 'wrong-required-model': 'MISSPECIFIED',
  acquisition: 'AMBIGUOUS'
};
const methods = ['task07', 'pr25', 'final', 'nearest'];
const correction = ['v2-inference-math.js', 'v2-inference.js'].map(path => ({path}));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const key = x => JSON.stringify(x);
const distinct = rows => [...new Map(rows.map(row => [key(row), row])).values()];
const share = (num, den) => den ? num / den : null;
const read = name => JSON.parse(fs.readFileSync(name, 'utf8'));
const write = (name, value) => fs.writeFileSync(name, JSON.stringify(value, null, 2) + '\n');
const has = (rows, edge) => rows?.some(row => key(row) === key(edge));
const datasetFile = (dir, name) => path.join(dir, name + '.json');

function readDatasets(name, hashField) {
  return Object.fromEntries(Object.entries(cohorts).map(([id, {dir, config, schema}]) => {
    const bytes = fs.readFileSync(datasetFile(dir, name));
    assert.equal(hash(bytes), config[hashField], id + ' ' + name);
    const contents = JSON.parse(bytes);
    assert.equal(contents.schema, schema + '-' + name + '/1');
    return [id, {stages: config.stages, [name]: contents}];
  }));
}

function startWorker(files, observations, sources) {
  const reads = [worker, path.join(__dirname, 'fixture.cjs'),
    ...['fixture.cjs', 'worker.cjs'].map(name => path.join(cohorts.original.dir, name)),
    path.join(root, 'benchmarks/task-06/assess.cjs'), ...files];
  const permissions = ['--permission', ...reads.map(file => '--allow-fs-read=' + file)];
  const env = {...process.env};
  delete env.NODE_PATH;
  delete env.NODE_OPTIONS;
  function child(command, input) {
    const result = spawnSync(process.execPath, [...permissions, ...command], {cwd: root, input, env,
      encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error(result.stderr || 'Assessment process exited unsuccessfully');
    return JSON.parse(result.stdout);
  }
  const answers = Object.values(cohorts).map(({dir}) => datasetFile(dir, 'reference'));
  const denied = child(['-e', `
    const fs = require('node:fs');
    process.stdout.write(JSON.stringify(process.argv.slice(1).map(file => {
      try { fs.readFileSync(file); return false; } catch (error) { return error.code === 'ERR_ACCESS_DENIED'; }
    })));
  `, ...answers]);
  assert.deepEqual(denied, [true, true], 'Reference permission guard');
  const request = key({files, version: engine.version, cohorts: observations});
  const first = child([worker], request);
  const second = child([worker], request);
  assert.deepEqual(first.engineering, second.engineering, 'Non-deterministic engineering outputs');
  assert.deepEqual(first.failures, second.failures);
  return {...first, sources, denied, replayHash: hash(key(second.engineering))};
}

function freeze() {
  assert.equal(process.versions.node.split('.')[0], '22', 'Use Node 22');
  const observations = readDatasets('observations', 'inputHash');
  const records = [...engine.files, ...correction];
  const compare = (commit, sources) => withPinnedEngine(commit, sources,
    (files, hashes) => startWorker(files, observations, {commit, files: hashes}));
  const files = records.map(record => path.join(root, record.path));
  const hashes = records.map((record, i) => ({path: record.path, sha256: hash(fs.readFileSync(files[i]))}));
  return {version: integrated.version, inputHashes: Object.values(cohorts).map(c => c.config.inputHash),
    methods: {task07: compare(integrated.task07, engine.files), pr25: compare(integrated.pr25, records),
      final: startWorker(files, observations, {files: hashes})},
    runtime: {node: process.version, platform: process.platform, arch: process.arch, release: os.release(),
      cpu: os.cpus()[0]?.model, logicalCpuAvailable: os.availableParallelism()}};
}

function geometry(result, reference) {
  const ends = distinct(result.geometry.filter(item => has(reference.edges, item.edge)).flatMap(item => item.ends ?? []));
  const location = port => ends.find(end => key(port) === key(end.port));
  const positions = (reference.positions ?? []).filter(point => point.reference === 'INTERNAL_INVERT' && location(point.port)?.invert);
  const depths = (reference.depths ?? []).filter(point =>
    point.reference === 'EXTERNAL_CROWN_COVER' && Number.isFinite(location(point.port)?.crownCoverM));
  return {horizontalM: positions.map(point => {
    const {x, y} = location(point.port).invert;
    return Math.hypot(x - point.xyz[0], y - point.xyz[1]);
  }), verticalM: positions.map(point => location(point.port).invert.z - point.xyz[2]),
  depthM: depths.map(point => location(point.port).crownCoverM - point.depthM)};
}

function scoreCase(result, reference, previous) {
  const edges = field => distinct(result.scopes.flatMap(scope => scope[field]));
  const predicted = edges('predictions'), prioritized = edges('priorities');
  const candidates = result.scopes[0].candidates === null ? null : edges('candidates');
  const survived = candidates === null ? null : edges('survivors');
  const excluded = distinct(result.scopes.flatMap(scope => scope.exclusions.map(row => row.edge)));
  const certificates = result.scopes.flatMap(scope => scope.exclusions.map(row => ({scope: scope.id, ...row,
    newlyRemoved: Boolean(previous?.scopes.find(s => s.id === scope.id)?.survivors?.some(e => key(e) === key(row.edge)))})));
  const rules = {}, newRules = {};
  for (const item of certificates) {
    for (const rule of new Set(item.certificates.map(c => c.rule))) {
      rules[rule] = (rules[rule] ?? 0) + 1;
      if (item.newlyRemoved) newRules[rule] = (newRules[rule] ?? 0) + 1;
    }
  }
  const absence = edges('physicalAbsence');
  return {...result, inference: connectivity(reference.edges, predicted, candidates),
    priority: connectivity(reference.edges, prioritized, null), survivors: survived?.length ?? null,
    survivorHits: survived?.filter(edge => has(reference.edges, edge)).length ?? null, excluded: excluded.length,
    modelFalseExclusions: excluded.filter(edge => has(reference.edges, edge)),
    physicalAbsenceAssertions: absence.length, incorrectPhysicalAbsence: absence.filter(edge => has(reference.edges, edge)),
    newlyExcludedCandidates: certificates.filter(item => item.newlyRemoved).length,
    ruleExclusions: rules, newRuleExclusions: newRules, geometryErrors: geometry(result, reference)};
}

function total(rows, method) {
  const values = rows.map(row => row.methods[method]);
  const sum = f => values.reduce((acc, val) => acc + f(val), 0);
  const metrics = field => {
    const [tp, fp, fn] = ['tp', 'fp', 'fn'].map(k => sum(x => x[field][k]));
    const predictions = field === 'inference' ? 'predictions' : 'priorities';
    return {tp, fp, fn, precision: share(tp, tp + fp), recall: share(tp, tp + fn), f1: share(2 * tp, 2 * tp + fp + fn),
      coverage: share(sum(x => Number(x.scopes.some(s => s[predictions].length))), values.length),
      sourceCoverage: share(sum(x => x.scopes.filter(s => s[predictions].length).length), sum(x => x.scopes.length)),
      abstained: sum(x => Number(x[field].abstained))};
  };
  const truth = rows.reduce((n, row) => n + row.truth.length, 0);
  const excluded = sum(x => x.excluded), falseExclusions = sum(x => x.modelFalseExclusions.length);
  const byRule = field => Object.fromEntries([...new Set(values.flatMap(x => Object.keys(x[field])))].sort().map(rule =>
    [rule, sum(x => x[field][rule] ?? 0)]));
  const hasSearch = values.some(x => x.search !== null);
  return {cases: values.length, truth, inference: metrics('inference'), priority: metrics('priority'),
    candidateRecall: method === 'nearest' ? null : share(sum(x => x.inference.candidateHits), truth),
    survivingRecall: method === 'nearest' ? null : share(sum(x => x.survivorHits), truth),
    candidateCount: method === 'nearest' ? null : sum(x => x.inference.candidateSize),
    survivingCount: method === 'nearest' ? null : sum(x => x.survivors),
    scopedExclusions: excluded, falseExclusions, falseExclusionPerTrue: share(falseExclusions, truth),
    falseExclusionPerExcluded: share(falseExclusions, excluded),
    physicalAbsenceAssertions: sum(x => x.physicalAbsenceAssertions), incorrectAbsence: sum(x => x.incorrectPhysicalAbsence.length),
    newlyExcludedCandidates: sum(x => x.newlyExcludedCandidates),
    ruleExclusions: byRule('ruleExclusions'), newRuleExclusions: byRule('newRuleExclusions'),
    search: hasSearch ? {candidateIncomplete: sum(x => Number(x.search?.candidateComplete === false)),
      matchingIncomplete: sum(x => Number(x.search?.candidateComplete &&
        x.search.reasons.some(r => r === 'PHYSICAL_EDGE_LIMIT' || r === 'SEARCH_NODE_LIMIT' || r === 'DOCUMENTED_CONSTRAINT_UNRESOLVED_IN_MODEL'))),
      visitedNodes: sum(x => x.search?.visitedNodes ?? 0),
      matchingEdges: sum(x => x.search?.matchingEdges ?? 0),
      statuses: Object.fromEntries([...new Set(values.map(x => x.search?.status))].map(status =>
        [status, sum(x => Number(x.search?.status === status))]))} : null,
    errors: Object.fromEntries(['horizontalM', 'verticalM', 'depthM'].map(k => [k, summarize(values.flatMap(x => x.geometryErrors[k]))]))};
}

function measurements(rows) {
  const at = (row, method, scopeId) => row.methods[method].scopes.find(s => s.id === scopeId);
  const eligible = (steps, method, scopeId, correct) => steps.find(row =>
    at(row, method, scopeId).predictions.some(edge => !correct || has(row.truth, edge)));
  const round = row => row ? {stage: row.stage, observations: row.observations} : null;
  return Object.fromEntries(Object.keys(cohorts).map(cohort => {
    const group = rows.filter(row => row.cohort === cohort);
    const cases = [...new Set(group.map(row => row.id))];
    return [cohort, cases.map(id => {
      const stages = group.filter(row => row.id === id);
      return {id, scopes: stages[0].methods.final.scopes.map(({id: scopeId}) => ({scopeId,
        methods: Object.fromEntries(methods.map(method => [method, {
          firstDeclared: round(eligible(stages, method, scopeId, false)),
          firstCorrect: round(eligible(stages, method, scopeId, true)),
          plans: stages.flatMap(row => {
            const plan = at(row, method, scopeId).measurement;
            return plan ? [{stage: row.stage, status: plan.status, kind: plan.kind ?? null,
              targets: plan.measureSource ?? [], review: plan.review ?? [], guaranteedReduction: plan.guaranteedReduction}] : [];
          })
        }]))}))};
    })];
  }));
}

function score(frozen) {
  assert.equal(frozen.version, integrated.version);
  assert.deepEqual(frozen.inputHashes, Object.values(cohorts).map(x => x.config.inputHash));
  const executionFailures = [];
  for (const [method, result] of Object.entries(frozen.methods)) {
    assert.deepEqual(result.denied, [true, true]);
    assert.equal(result.replayHash, hash(key(result.engineering)));
    executionFailures.push(...result.failures.map(failure => ({method, ...failure})));
  }
  if (executionFailures.length) return {version: frozen.version, executionFailures};
  const references = readDatasets('reference', 'referenceHash');
  const indices = Object.fromEntries(Object.entries(frozen.methods).map(([method, result]) =>
    [method, new Map(result.engineering.map(row => [key([row.cohort, row.id, row.stage]), row]))]));
  const rows = [];
  for (const [cohort, {stages, reference}] of Object.entries(references)) {
    for (const [id, truth] of Object.entries(reference.cases)) {
      for (const stage of stages) {
        const tag = key([cohort, id, stage]);
        const baseline = indices.task07.get(tag), pr25 = indices.pr25.get(tag), final = indices.final.get(tag);
        assert.ok(baseline && pr25 && final, 'Missing sealed assessment for ' + tag);
        assert.deepEqual(baseline.observations, pr25.observations);
        assert.deepEqual(baseline.observations, final.observations);
        const previous = rows.at(-1)?.cohort === cohort && rows.at(-1).id === id ? rows.at(-1).methods : {};
        const report = {task07: baseline.result, pr25: pr25.result, final: final.result, nearest: baseline.nearest};
        rows.push({cohort, id, stage, group: truth.cohort ?? originalGroups[id], truth: truth.edges,
          observations: final.observations, outputHashes: Object.fromEntries([baseline, pr25, final].map((r, i) => [methods[i], r.outputHash])),
          methods: Object.fromEntries(methods.map(method => [method, scoreCase(report[method], truth, previous[method])])),
          ...(pr25.replay || final.replay ? {measurementReplay: {pr25: pr25.replay, final: final.replay}} : {})});
      }
    }
  }
  assert.ok(Object.values(indices).every(index => index.size === rows.length), 'Extra assessments');
  const groups = ['ALL', 'IDENTIFIABLE', 'AMBIGUOUS', 'MISSPECIFIED', 'RESOURCE_LIMITED'];
  const summary = Object.entries(references).flatMap(([cohort, {stages}]) => stages.flatMap(stage => groups.map(group => {
    const cases = rows.filter(row => row.cohort === cohort && row.stage === stage && (group === 'ALL' || row.group === group));
    return cases.length ? {cohort, stage, group, methods: Object.fromEntries(methods.map(m => [m, total(cases, m)]))} : null;
  }).filter(Boolean)));
  const targets = summary.filter(x => x.stage === references[x.cohort].stages.at(-1)).map(item => {
    const {inference, errors} = item.methods.final;
    const test = (value, limit, passes) => ({value, limit, status: value === null ? 'NOT_EVALUABLE' : passes ? 'MET' : 'MISSED'});
    const thresholds = integrated.targets;
    return {cohort: item.cohort, group: item.group, coverage: inference.coverage,
      precision: test(inference.precision, thresholds.precision, inference.precision >= thresholds.precision),
      recall: test(inference.recall, thresholds.recall, inference.recall >= thresholds.recall),
      horizontalP95M: test(errors.horizontalM.p95, thresholds.horizontalP95M, errors.horizontalM.p95 <= thresholds.horizontalP95M),
      depthP95M: test(errors.depthM.p95, thresholds.depthP95M, errors.depthM.p95 <= thresholds.depthP95M)};
  });
  const timings = Object.fromEntries(Object.entries(frozen.methods).map(([method, {timings}]) => [method,
    Object.fromEntries(Object.entries(references).map(([cohort, {stages}]) => [cohort,
      Object.fromEntries(stages.map(stage => [stage, summarize(timings.filter(row => row.cohort === cohort && row.stage === stage)
        .map(row => row.elapsedMs))]))]))]));
  const sources = Object.fromEntries(Object.entries(frozen.methods).map(([method, {sources, denied, replayHash, timings}]) =>
    [method, {sources, denied, replayHash, timings}]));
  return {version: integrated.version, inputHashes: frozen.inputHashes,
    referenceHashes: Object.values(cohorts).map(x => x.config.referenceHash), runtime: frozen.runtime,
    sources, targets, summary, timings, measurements: measurements(rows), cases: rows, executionFailures};
}

function csv(report) {
  const columns = ['cohort','stage','group','method','cases','truth','tp','fp','fn','precision','recall','f1','coverage',
    'sourceCoverage','priorityTP','priorityFP','priorityCoverage','candidateRecall','survivingRecall','candidateCount',
    'survivingCount','newlyExcludedCandidates','falseExclusions','physicalAbsenceAssertions','visitedNodes',
    'horizontalSamples','horizontalP95M','depthSamples','depthP95M'];
  return [columns.join(','), ...report.summary.flatMap(({cohort, stage, group, methods}) =>
    Object.entries(methods).map(([method, data]) => {
      const row = {cohort, stage, group, method, ...data, ...data.inference, priorityTP: data.priority.tp,
        priorityFP: data.priority.fp, priorityCoverage: data.priority.coverage, visitedNodes: data.search?.visitedNodes,
        horizontalSamples: data.errors.horizontalM.n, horizontalP95M: data.errors.horizontalM.p95,
        depthSamples: data.errors.depthM.n, depthP95M: data.errors.depthM.p95};
      return columns.map(col => row[col] ?? '').join(',');
    }))].join('\n') + '\n';
}

const args = process.argv.slice(2);
const outFlag = args.indexOf('--out');
const out = outFlag === -1 ? '/tmp/subterra-task07-integration' : path.resolve(args[outFlag + 1]);
if (outFlag !== -1) args.splice(outFlag, 2);
assert.ok(args.length === 0 || args.length === 1 && ['--freeze', '--score'].includes(args[0]),
  'Usage: run.cjs [--out DIRECTORY] [--freeze | --score]');
fs.mkdirSync(out, {recursive: true});
const artifact = path.join(out, 'assessment-frozen.json'), seal = path.join(out, 'assessment-frozen.sha256');
if (!args.includes('--score')) {
  write(artifact, freeze());
  fs.writeFileSync(seal, hash(fs.readFileSync(artifact)) + '\n');
  console.log('Sealed observation-only assessment ' + fs.readFileSync(seal, 'utf8').trim());
}
if (!args.includes('--freeze')) {
  assert.equal(hash(fs.readFileSync(artifact)), fs.readFileSync(seal, 'utf8').trim(), 'Frozen assessment changed');
  const report = score(read(artifact));
  write(path.join(out, 'results.json'), report);
  assert.deepEqual(report.executionFailures, [], 'Execution failures were retained in results.json');
  fs.writeFileSync(path.join(out, 'summary.csv'), csv(report));
  for (const row of report.summary.filter(k => k.stage === cohorts[k.cohort].config.stages.at(-1) && k.group === 'ALL'))
    console.log(row.cohort, key(Object.fromEntries(Object.entries(row.methods).map(([method, x]) => [method, x.inference]))));
}
