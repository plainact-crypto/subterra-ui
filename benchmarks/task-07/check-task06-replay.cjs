'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const approved = require('../task-06/results/results.json');
const current = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const evidence = report => ({
  protocol: report.protocolHash,
  validation: report.softwareValidation,
  guards: report.guardChecks,
  datasets: report.datasets.map(({engineeringHash, replayHash, checks, targets}) =>
    ({engineeringHash, replayHash, checks, targets}))
});
assert.deepEqual(evidence(current), evidence(approved));
console.log('PASS approved TASK06-v2 digests, assertions, metric guards and targets reproduced');
