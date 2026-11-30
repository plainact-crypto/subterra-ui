'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {benchmarkProject, loadEngine} = require('../task-06/assess.cjs');
const {validateInput} = require('../task-06/run.cjs');
const {positiveAgreement} = require('../task-06/score.cjs');
const protocol = require('../task-06/protocol-v2.json');
const files = protocol.engine.files.map(file => path.resolve(__dirname, '../..', file.path));
const engine = loadEngine(files, protocol.engine.version);
const frame = {...protocol.analyticalFrame};
const qualified = {
  evidenceRef: 'SYNTHETIC-ADAPTER-CONTROL', physicalReference: 'COVER_CENTER',
  sourceFrame: {id: frame.id, version: frame.version}, horizontalUnit: 'm', verticalUnit: 'm'
};
const sourceValues = {
  ...qualified, method: 'GNSS_RTK', observedAt: '2020-09-11T12:30:00Z', sigmaXY: .142, sigmaZ: .28,
  uncertaintyUnit: 'm', horizontalUncertaintyDefinition: 'HORIZONTAL_RADIAL_STANDARD_UNCERTAINTY',
  verticalUncertaintyDefinition: 'VERTICAL_STANDARD_UNCERTAINTY'
};
const unknownFrame = {evidenceRef: 'SYNTHETIC-UNKNOWN-FRAME', physicalReference: 'COVER_CENTER'};
const input = {
  frame, sourceClass: 'HISTORICAL_RECORD', surveyComplete: true, inventory: ['A','B'],
  covers: [
    ['A',0,0,103,qualified], ['B',3,4,102,sourceValues],
    ['C',2,4,100,{evidenceRef: 'SYNTHETIC-UNKNOWN-POINT-TYPE'}],
    ['D',2,3,null,qualified], ['E',2,2,100,unknownFrame],
    ['F',2,1,100,{...qualified, observedAt: '2020-09-11'}],
    ['G',4,1,100,{...qualified, sigmaXY: .1}]
  ],
  openings: [['A','P','OUTLET',null,null,{evidenceRef: 'A-INVENTORY'}], ['B','P','INLET',null,null,{evidenceRef: 'B-INVENTORY'}]],
  points: [
    ['INVERT-A','PIPE_INVERT','A','P',0,0,100,null,{...qualified, physicalReference: 'PIPE_INVERT'}],
    ['UNDEFINED',null,'B','P',3,4,99,null,{evidenceRef: 'UNKNOWN-PHYSICAL-POINT'}],
    ['CONFLICT','PIPE_INVERT','B','P',3,4,99,null,{...qualified, physicalReference: 'EXTERNAL_CROWN'}]
  ],
  documents: [['A','P','B','P','ENDPOINT_ONLY',{evidence: {
    sourceClass: 'HISTORICAL_RECORD', ref: 'ARCHIVED-DOC', originatorId: 'SOURCE-A',
    inspectionObservedAt: '2020-09-11T12:30:00Z'
  }}]]
};
const envelope = item => ({schema: 'subterra-benchmark-observations/1', cases: {adapter: item}});
validateInput(envelope(input), 'published');
assert.throws(() => validateInput(envelope({...input, wireContract: 'true'}), 'published'));
const build = (item, index = 3) => benchmarkProject(engine, item, 'adapter', item.frame, index, protocol.search, true);
const {p, quarantined} = build(input);
const cover = id => p.manholes.find(m => m.id === id)?.cover;
const plain = value => JSON.parse(JSON.stringify(value));

assert.equal(p.control.method, null);
assert.equal(p.control.targetXY, null);
assert.equal(p.control.targetZ, null);
const a = cover('A');
assert.ok(a.normalized, 'Valid XYZ without precision or time remains usable as a position');
assert.equal(a.method, null);
assert.equal(a.observedAt, null);
assert.equal(a.sourceClass, 'HISTORICAL_RECORD');
assert.deepEqual(plain(a.uncertainty), {horizontal: null, vertical: null, covariance: null, groupId: null});

const b = cover('B');
assert.equal(b.method, sourceValues.method);
assert.equal(b.observedAt, sourceValues.observedAt);
assert.equal(b.uncertainty.horizontal.value, .142);
assert.equal(b.uncertainty.vertical.value, .28);
assert.equal(b.evidenceRef, sourceValues.evidenceRef);
assert.equal(b.sourceFrame.id, frame.id);

assert.equal(cover('C'), undefined);
assert.ok(quarantined.some(record => record.observationId === 'COVER:C'));
assert.equal(cover('D').raw.z, null);
assert.ok(cover('D').calculationIssues.includes('NONFINITE_XYZ'));
assert.equal(cover('E').sourceFrame, null);
assert.equal(cover('E').raw.verticalUnit, null);
assert.equal(cover('E').normalized, null);
assert.ok(cover('E').calculationIssues.includes('UNKNOWN_REFERENCE_FRAME'));
assert.equal(cover('F').observedAt, '2020-09-11');
assert.ok(cover('F').calculationIssues.includes('INVALID_OBSERVATION_TIME'));
assert.equal(cover('G').uncertainty.horizontal.unit, null);
assert.ok(cover('G').calculationIssues.includes('INVALID_UNCERTAINTY'));

assert.equal(p.points.length, 1);
assert.equal(p.points[0].method, null);
assert.equal(p.points[0].observedAt, null);
assert.equal(p.points[0].uncertainty.vertical, null);
assert.ok(quarantined.some(record => record.observationId === 'UNDEFINED'));
assert.ok(quarantined.some(record => record.observationId === 'CONFLICT'));
assert.equal(p.evidence.length, 1);
assert.equal(p.evidence[0].sourceClass, 'HISTORICAL_RECORD');
assert.equal(p.evidence[0].inspectionObservedAt, sourceValues.observedAt);
assert.equal(p.evidenceReviews.length, 0);

const badFrame = build({...input, frame: {...frame, verticalReference: null}}, 0);
assert.equal(badFrame.p.survey, null);
assert.match(badFrame.frameIssue, /vertical reference/i);
assert.equal(badFrame.p.surfaceSurveyComplete, false);
assert.equal(badFrame.p.manholes[0].cover.normalized, null);
assert.equal(engine.SubterraV2.assessNetwork(badFrame.p).candidates.length, 0);

const plan = {...input, frame: null, covers: [], openings: [], inventory: [], points: [], documents: [],
  surveyComplete: false, gisPlan: {horizontalCrs: 'EPSG:2272', horizontalUnit: 'us-ft', evidenceRef: 'SYNTHETIC-GIS',
    positions: [['A',0,0],['B',1,1]]}};
validateInput(envelope(plan), 'published');
assert.throws(() => validateInput(envelope({...plan, covers: input.covers}), 'published'));
assert.equal(build(plan, 0).p.manholes.length, 0);
const partial = positiveAgreement([['A','B'],['B','C']], [['A','B'],['A','D']], null);
assert.deepEqual([partial.tp,partial.fn,partial.unassessedDeclarations,partial.fp,partial.precision,partial.f1],
  [1,1,1,null,null,null]);

console.log('PASS published provenance, precision, dates, method, missing Z/frame/reference, GIS-only gate and partial-reference metrics');
