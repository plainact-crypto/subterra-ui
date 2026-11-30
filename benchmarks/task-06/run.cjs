#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {withPinnedEngine} = require('../pinned-engine.cjs');
const {compareTargets, connectivity, geometryReport, scoreDataset, summarize} = require('./score.cjs');

const root = path.resolve(__dirname, '../..');
const file = relative => path.resolve(root, relative);
const defaults = {protocol: path.join(__dirname, 'protocol-v2.json'), out: '/tmp/subterra-task-06'};
const hash = value => createHash('sha256').update(value).digest('hex');
const digest = value => hash(JSON.stringify(value));
const sources = ['SIMULATED', 'FIELD_OBSERVED', 'HISTORICAL_RECORD', 'UNKNOWN_SOURCE'];
const worker = path.join(__dirname, 'assess.cjs');

function args(raw) {
  const config = {...defaults, mode: 'run'};
  for (let i = 0; i < raw.length; i++) {
    const arg = raw[i];
    if (arg === '--freeze' || arg === '--score') {
      if (config.mode !== 'run') throw Error('Choose one phase');
      config.mode = arg.slice(2);
    } else if (['--protocol', '--out'].includes(arg) && raw[i + 1] && !raw[i + 1].startsWith('--')) {
      config[arg.slice(2)] = path.resolve(raw[++i]);
    } else {
      throw Error('Usage: node benchmarks/task-06/run.cjs [--protocol FILE] [--out DIRECTORY] [--freeze | --score]');
    }
  }
  return config;
}

function readPinned(record) {
  const bytes = fs.readFileSync(file(record.path));
  if (!/^[a-f0-9]{64}$/.test(record.sha256) || hash(bytes) !== record.sha256)
    throw Error('SHA-256 mismatch: ' + record.path);
  return bytes.toString('utf8');
}

function readProtocol(filename) {
  const bytes = fs.readFileSync(filename);
  const protocol = JSON.parse(bytes);
  assert.equal(protocol.schema, 'subterra-benchmark/1');
  assert.deepEqual(protocol.rounds, ['R0', 'R1', 'R2', 'R3']);
  assert.ok(protocol.evaluationVersion && /^[a-f0-9]{40}$/.test(protocol.engine.commit));
  assert.equal(new Set(protocol.datasets.map(dataset => dataset.id)).size, protocol.datasets.length);
  const inputs = new Set(protocol.datasets.map(dataset => file(dataset.input.path)));
  const references = protocol.datasets.flatMap(dataset => [dataset.reference, ...(dataset.provenance ?? [])]);
  const engine = new Set(protocol.engine.files.map(entry => file(entry.path)));
  for (const reference of references) assert.ok(!inputs.has(file(reference.path)) && !engine.has(file(reference.path)),
    'Reference path also declared as assessment input');
  return {protocol, protocolHash: hash(bytes)};
}

function validateInput(input, kind) {
  assert.equal(input.schema, 'subterra-benchmark-observations/1');
  const knownKeys = new Set(['description', 'covers', 'openings', 'points', 'documents', 'selection', 'search', 'frame',
    'surveyComplete', 'inventory', 'declarations', 'inaccessible', 'acquisition', 'wireContract', 'sourceClass', 'gisPlan']);
  const text = value => typeof value === 'string' && value.trim().length > 0;
  const metadataKeys = new Set(['sourceClass', 'evidenceRef', 'observedAt', 'sigmaXY', 'sigmaZ',
    'sourceFrame', 'horizontalUnit', 'verticalUnit', 'uncertaintyUnit', 'method', 'sequence',
    'chainageM', 'traceReference', 'traceReferenceRef', 'physicalReference', 'horizontalUncertaintyDefinition',
    'verticalUncertaintyDefinition', 'covariance', 'covarianceGroupId']);
  const metadata = value => value == null || value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => metadataKeys.has(key)) &&
    (value.sourceClass == null || sources.includes(value.sourceClass));
  const published = kind === 'published';
  const availableCoordinate = value => Number.isFinite(value) || published && value === null;
  const pointRow = row => Array.isArray(row) && [8, 9].includes(row.length) &&
    text(row[0]) && (text(row[1]) || published && row[1] === null) && text(row[2]) && (row[3] === null || text(row[3])) &&
    row.slice(4, 7).every(availableCoordinate) && (row[7] === null || Number.isFinite(row[7])) && metadata(row[8]);
  assert.ok(input.cases && typeof input.cases === 'object' && !Array.isArray(input.cases) &&
    Object.keys(input.cases).length > 0, 'Observation cases are required');
  for (const [id, inputCase] of Object.entries(input.cases)) {
    assert.ok(text(id) && inputCase && Object.keys(inputCase).every(key => knownKeys.has(key)),
      'Unexpected observation fields in ' + id);
    assert.ok(Array.isArray(inputCase.covers) && inputCase.covers.every(row =>
      Array.isArray(row) && [4, 5].includes(row.length) && text(row[0]) &&
      row.slice(1, 4).every(availableCoordinate) && metadata(row[4])), 'Invalid cover observations in ' + id);
    assert.ok((inputCase.openings ?? []).every(row => Array.isArray(row) && row.length >= 3 && row.length <= 6 &&
      row.slice(0, 3).every(text) && (row[3] == null || Number.isFinite(row[3])) &&
      (row[4] == null || text(row[4])) && metadata(row[5])), 'Invalid opening observations in ' + id);
    assert.ok((inputCase.points ?? []).every(pointRow), 'Invalid point observations in ' + id);
    assert.ok(!inputCase.selection || Array.isArray(inputCase.selection) &&
      inputCase.selection.length === 4 && inputCase.selection.every(text), 'Invalid observation scope in ' + id);
    assert.ok(inputCase.sourceClass == null || sources.includes(inputCase.sourceClass), 'Invalid observation provenance in ' + id);
    assert.ok(kind === 'published' || !inputCase.sourceClass || inputCase.sourceClass === 'SIMULATED',
      'Analytical input must remain simulated');
    if (published) {
      assert.ok((inputCase.wireContract == null || inputCase.wireContract === false) && typeof inputCase.surveyComplete === 'boolean' &&
        Array.isArray(inputCase.inventory) && sources.includes(inputCase.sourceClass), 'Published inputs need explicit provenance and scope');
      for (const records of [inputCase.covers.map(row => row[4]), (inputCase.openings ?? []).map(row => row[5]),
        (inputCase.points ?? []).map(row => row[8])]) {
        assert.ok(records.every(record => text(record?.evidenceRef) &&
          (record.observedAt == null || text(record.observedAt))), 'Published observations require a traceable source');
      }
      const gis = inputCase.gisPlan;
      if (gis) {
        assert.ok(inputCase.sourceClass === 'HISTORICAL_RECORD' && inputCase.frame === null &&
          !inputCase.surveyComplete && [inputCase.covers, inputCase.inventory, inputCase.openings, inputCase.points,
            inputCase.documents].every(records => !records?.length), 'GIS-only inputs cannot enter the surveyed XYZ workflow');
        assert.ok(Object.keys(gis).every(key => ['horizontalCrs', 'horizontalUnit', 'evidenceRef', 'positions'].includes(key)) &&
          gis.horizontalCrs === 'EPSG:2272' && gis.horizontalUnit === 'us-ft' && text(gis.evidenceRef) &&
          Array.isArray(gis.positions) && gis.positions.length >= 2 && gis.positions.length <= 5000 &&
          gis.positions.every(row => Array.isArray(row) && row.length === 3 && text(row[0]) &&
            row.slice(1).every(Number.isFinite)) &&
          new Set(gis.positions.map(row => row[0])).size === gis.positions.length, 'Invalid municipal GIS plan input');
      }
      for (const row of inputCase.documents ?? []) {
        assert.ok(text(row[5]?.evidence?.ref) && text(row[5]?.evidence?.originatorId) &&
          sources.includes(row[5]?.evidence?.sourceClass), 'Published documents require attributable provenance');
        assert.ok(!row[5].review || text(row[5].review.reviewerId) && text(row[5].review.reviewRef),
          'A published review requires an attributable review record');
        assert.ok((row[5].tracePoints ?? []).every(point =>
          pointRow(point) && text(point[8]?.evidenceRef)),
          'Published trace points require a traceable source');
      }
    } else assert.ok(inputCase.gisPlan == null, 'GIS plans are only accepted for published inputs');
  }
}

function launch(permissions, command, input) {
  const env = {...process.env};
  delete env.NODE_OPTIONS;
  delete env.NODE_PATH;
  const result = spawnSync(process.execPath, [...permissions, ...command], {
    env, cwd: root, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('Isolated process failed: ' + result.status + '\n' + result.stderr);
  return result.stdout;
}

function assess(protocol, protocolHash) {
  return withPinnedEngine(protocol.engine.commit, protocol.engine.files, (files) =>
    assessWithSources(protocol, protocolHash, files));
}

function assessWithSources(protocol, protocolHash, files) {
  assert.ok(process.versions.node.split('.')[0] === '22', 'Run with Node.js 22, matching the frozen CI toolchain');
  const permissions = ['--permission', ...[worker, ...files].map(name => '--allow-fs-read=' + name)];
  // Check the same permission policy against every actual reference, without giving the assessment worker a reference path.
  const denied = JSON.parse(launch(permissions, ['-e', `
    const fs = require('node:fs');
    const paths = process.argv.slice(1);
    process.stdout.write(JSON.stringify(paths.map(path => {
      try { fs.readFileSync(path); return false; }
      catch (error) { return error.code === 'ERR_ACCESS_DENIED'; }
    })));
  `, ...protocol.datasets.flatMap(d => [d.reference, ...(d.provenance ?? [])]).map(entry => file(entry.path))]));
  assert.ok(denied.length && denied.every(Boolean), 'Reference filesystem isolation check failed');
  const results = [];
  for (const dataset of protocol.datasets) {
    assert.ok(['analytical', 'published', 'ncsf'].includes(dataset.kind), 'Unknown dataset kind');
    const {id, kind, scopedPorts, rankOpeningDirections} = dataset;
    const bytes = readPinned(dataset.input);
    const input = kind === 'ncsf' ? bytes : JSON.parse(bytes);
    if (kind !== 'ncsf') validateInput(input, kind);
    const options = {rounds: protocol.rounds, search: protocol.search, analyticalFrame: protocol.analyticalFrame};
    const request = JSON.stringify({files, engineVersion: protocol.engine.version, options,
      dataset: {id, kind, scopedPorts, rankOpeningDirections: rankOpeningDirections === true, input}});
    const first = JSON.parse(launch(permissions, [worker], request));
    const second = JSON.parse(launch(permissions, [worker], request));
    const {timings, ...engineering} = first;
    const replay = {rows: second.rows, failures: second.failures, acquisitions: second.acquisitions};
    results.push({id, inputHash: dataset.input.sha256, engineeringHash: digest(engineering),
      replayHash: digest(replay), timings, ...engineering});
  }
  return {
    schema: 'subterra-benchmark-frozen/1', evaluationVersion: protocol.evaluationVersion,
    protocolHash, engine: protocol.engine, isolation: {referenceReadAttemptsDenied: denied.length, denied},
    runtime: {node: process.version, platform: process.platform, arch: process.arch, release: os.release(),
      cpu: os.cpus()[0]?.model ?? null, logicalCpuAvailable: os.availableParallelism()},
    datasets: results
  };
}

function score(protocol, protocolHash, frozen) {
  assert.equal(frozen.schema, 'subterra-benchmark-frozen/1');
  assert.equal(frozen.protocolHash, protocolHash, 'Frozen assessment protocol does not match');
  assert.equal(frozen.datasets.length, protocol.datasets.length);
  // Verify every assessment before reading any reference bytes.
  for (const [i, dataset] of protocol.datasets.entries()) {
    const item = frozen.datasets[i], {rows, failures, acquisitions} = item;
    assert.equal(item.id, dataset.id);
    assert.equal(item.inputHash, dataset.input.sha256);
    assert.equal(digest({rows, failures, acquisitions}), item.engineeringHash, 'Frozen engineering content changed');
  }
  const datasets = protocol.datasets.map((dataset, i) => {
    const item = frozen.datasets[i];
    const deterministic = item.replayHash === item.engineeringHash;
    const reference = JSON.parse(readPinned(dataset.reference));
    const provenance = (dataset.provenance ?? []).map(record => JSON.parse(readPinned(record)));
    const report = scoreDataset(dataset, item, reference, provenance, protocol);
    if (!deterministic) report.failures.push({id: dataset.id, round: 'REPLAY', message: 'Engineering digest differs on repeated input'});
    const expectedRows = (dataset.kind === 'ncsf' ? 1 : Object.keys(reference.cases).length) * protocol.rounds.length;
    if (item.rows.length !== expectedRows)
      report.failures.push({id: dataset.id, round: 'ASSESSMENT', message: 'Missing or extra case rounds'});
    return {...report, engineeringHash: item.engineeringHash, replayHash: item.replayHash, deterministic,
      targets: compareTargets(report, deterministic, protocol.targets)};
  });
  const guardChecks = metricChecks();
  const pass = frozen.isolation.denied.length > 0 && frozen.isolation.denied.every(Boolean) &&
    guardChecks.every(check => check.pass) && datasets.every(dataset => !dataset.failures.length) &&
    datasets.every(dataset => dataset.cases.length > 0) &&
    (!['TASK06-v1', 'TASK06-v2'].includes(protocol.evaluationVersion) || datasets.some(dataset => dataset.checks.length > 0));
  return {schema: 'subterra-benchmark-results/1', evaluationVersion: protocol.evaluationVersion,
    protocolHash, approvedEngine: frozen.engine, runtime: frozen.runtime, isolation: frozen.isolation,
    softwareValidation: pass ? 'PASS' : 'FAIL', guardChecks, datasets};
}

function metricChecks() {
  const actual = [['A','B'], ['B','C']], declared = [['A','B'], ['A','C']];
  const score = connectivity(actual, declared, [...actual, ['A','C']]);
  const abstain = connectivity(actual, [], actual);
  const noTruth = connectivity(null, declared, actual);
  const wrongDepth = geometryReport({geometry: {frame: 'TEST/1', distanceBasis: 'TEST', scope: ['A','P','B','P'],
    endpoints: [{INTERNAL_INVERT: {location: {x: 0, y: 0, z: 10}, depth: {value: 3}, depthDefinition: 'INVERT_DEPTH'}}]}},
  {frame: 'TEST/1', horizontalBasis: 'TEST', scope: ['A','P','B','P'], reference: 'INTERNAL_INVERT',
    samples: [{t: 0, xyz: [0, 0, 10], depthM: 2.5, depthDefinition: 'EXTERNAL_CROWN_COVER'}]}, 'endpoints');
  const stats = summarize([0, -3, null, 4]);
  return [
    {id: 'prediction-vs-candidate', pass: score.tp === 1 && score.fp === 1 && score.fn === 1 &&
      score.precision === .5 && score.recall === .5 && score.f1 === .5 && score.candidateRecall === 1},
    {id: 'abstention-and-undefined-ratios', pass: abstain.abstained && abstain.tp === 0 && abstain.precision === null &&
      abstain.recall === 0 && abstain.candidateRecall === 1 && noTruth.fp === null},
    {id: 'depth-definition-isolation', pass: wrongDepth.samples[0].depthM === null && wrongDepth.samples[0].verticalM === 0},
    {id: 'signed-errors-and-quantile', pass: stats.n === 3 && stats.median === 3 &&
      Math.abs(stats.rmse - Math.sqrt(25 / 3)) < 1e-12 && Math.abs(stats.p95 - 3.9) < 1e-12}
  ];
}

const csvCell = value => value == null ? '' : '"' + String(value).replaceAll('"', '""') + '"';
function csv(columns, rows) {
  return [columns.join(','), ...rows.map(row => columns.map(column => csvCell(row[column])).join(','))].join('\n') + '\n';
}

function writeOutputs(out, report) {
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(report, null, 2) + '\n');
  const result = [], acquisition = [], geometry = [];
  const connKeys = ['tp','fp','fn','precision','recall','f1','candidateRecall','candidateSize','abstained','unresolved'];
  const meta = ['dataset','cohort','caseId','round','method'];
  for (const dataset of report.datasets) {
    for (const row of dataset.cases) {
      const scope = {dataset: dataset.id, caseId: row.id, cohort: row.cohort, round: row.round};
      for (const [method, metrics] of Object.entries(row.connectivity)) {
        result.push({...scope, method, ...metrics, elapsedMs: row.elapsedMs, assets: row.assets, ports: row.ports,
          directedCandidates: row.directedCandidates, ...row.search});
      }
      for (const [method, metrics] of Object.entries(row.geometry ?? {})) {
        for (const sample of metrics.samples)
          geometry.push({...scope, method, reference: metrics.reference, status: metrics.status, ...sample});
        geometry.push({...scope, method, reference: metrics.reference, status: metrics.status,
          chordM: metrics.chordM, routeM: metrics.routeM});
      }
    }
    for (const row of dataset.acquisitions) {
      for (const method of ['adaptive','fixed']) {
        const details = row[method];
        acquisition.push({dataset: dataset.id, caseId: row.id, method, ...details,
          requested: details.requested.length, acquired: details.acquired.length, reduction: row.reduction});
      }
    }
  }
  fs.writeFileSync(path.join(out, 'connectivity.csv'), csv([...meta, ...connKeys, 'assets','ports','directedCandidates',
    'elapsedMs','candidateSearchComplete','matchingStatus','visitedAssetPairs','unassessedAssetPairs','visitedNodes','hypothesisCount',
    'candidateTruncationReason'], result));
  fs.writeFileSync(path.join(out, 'geometry.csv'), csv([...meta,'reference','status','t','depthDefinition','horizontalM','verticalM',
    'depthM','chordM','routeM'], geometry));
  fs.writeFileSync(path.join(out, 'acquisition.csv'), csv(['dataset','caseId','method','available','requested','acquired',
    'required','unresolved','reduction'], acquisition));
}

function main() {
  const options = args(process.argv.slice(2));
  const {protocol, protocolHash} = readProtocol(options.protocol);
  fs.mkdirSync(options.out, {recursive: true});
  const freezeFile = path.join(options.out, 'assessment-frozen.json');
  const sealFile = path.join(options.out, 'assessment-frozen.sha256');
  if (options.mode !== 'score') {
    const frozen = assess(protocol, protocolHash);
    const bytes = JSON.stringify(frozen);
    fs.writeFileSync(freezeFile, bytes);
    fs.writeFileSync(sealFile, hash(bytes) + '\n');
    console.log('Frozen assessment ' + hash(bytes));
  }
  if (options.mode === 'freeze') return;
  const bytes = fs.readFileSync(freezeFile);
  assert.equal(hash(bytes), fs.readFileSync(sealFile, 'utf8').trim(), 'Frozen assessment seal differs');
  const report = score(protocol, protocolHash, JSON.parse(bytes));
  writeOutputs(options.out, report);
  console.log(report.softwareValidation + ' TASK 06 software validation');
  for (const dataset of report.datasets) {
    console.log(dataset.id + ' ' + dataset.cases.length + ' case-rounds, ' +
      dataset.checks.filter(check => check.pass).length + '/' + dataset.checks.length + ' analytical assertions, ' +
      dataset.failures.length + ' failures; deterministic: ' + dataset.deterministic);
  }
  if (report.softwareValidation !== 'PASS') process.exitCode = 1;
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.stack);
    process.exitCode = 1;
  }
}

module.exports = {validateInput};
