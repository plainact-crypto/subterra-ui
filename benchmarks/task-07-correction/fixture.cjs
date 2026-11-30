'use strict';

const date = '2026-11-30T06:00:00.000Z';
const frame = {
  id: 'CORRECTIVE-FRAME', version: '1', horizontalCrs: 'LOCAL_METRIC',
  horizontalDatum: 'Synthetic plan origin', horizontalUnit: 'm',
  verticalKind: 'SIMULATION_REFERENCE', verticalReference: 'Synthetic local level', verticalUnit: 'm',
  axes: 'EAST_NORTH_UP', northReference: 'LOCAL_NORTH', surveyControlId: 'CORRECTIVE-SYNTHETIC', simulation: true
};
const observed = {
  sourceClass: 'SIMULATED', sourceFrame: {id: frame.id, version: frame.version}, horizontalUnit: 'm',
  verticalUnit: 'm', method: 'TOTAL_STATION', observedAt: date, evidenceRef: 'SYNTHETIC-CONTROL-OBSERVATION',
  sigmaXY: .03, sigmaZ: .03, uncertaintyUnit: 'm',
  horizontalUncertaintyDefinition: 'HORIZONTAL_RADIAL_STANDARD_UNCERTAINTY',
  verticalUncertaintyDefinition: 'VERTICAL_STANDARD_UNCERTAINTY'
};
function point(engine, project, kind, asset, id, xyz, openingId = 'P', extra = {}) {
  const [x, y, z] = xyz;
  return engine.SubterraV2.addPoint(project, {...observed, ...extra, kind, manholeId: asset,
    openingId, observationId: id, x, y, z});
}
function declared(input, project, revision=1) {
  return {
    schema: 'subterra-engineering-declarations/1', id: 'SYNTHETIC-DECLARATION', revision,
    author: 'Analytical fixture steward', date, source: 'Frozen synthetic engineering protocol',
    scopes: input.scopes,
    bounds: project.points.map(obs => ({
      observationId: obs.observationId, unit: 'm', frame: observed.sourceFrame,
      reference: 'Exact analytical realization or declared synthetic interval',
      domain: input.bounds?.[obs.observationId] ?? [[obs.normalized.x, obs.normalized.y, obs.normalized.z],
        [obs.normalized.x, obs.normalized.y, obs.normalized.z]]
    }))
  };
}
function project(engine, id, input, index = 2) {
  const E = engine.SubterraV2;
  let p = E.project({name: id, targetXY: .03, targetZ: .03, frame});
  p = {...p, id: 'CORRECTIVE:' + id};
  for (const [asset, x, y, z] of input.covers) {
    p = E.addManhole(p, {...observed, id: asset, observationId: 'COVER-' + asset, x, y, z});
    if (index) {
      p = E.addOpening(p, asset, {...observed, id: 'P', role: (input.outlets ?? ['A']).includes(asset) ? 'OUTLET' : 'INLET'});
      p = E.inventory(p, asset, true);
    }
  }
  p = E.setSurfaceSurveyComplete(E.setPair(p, input.covers[0][0], input.covers[1][0]), true);
  if (index >= 2) {
    for (const [asset, ...xyz] of input.inverts)
      p = point(engine, p, 'PIPE_INVERT', asset, 'I-' + asset, xyz);
    for (const [id, asset, ...xyz] of input.extraInverts ?? [])
      p = point(engine, p, 'PIPE_INVERT', asset, id, xyz);
    if (input.coverDepth) {
      p = point(engine, p, 'GROUND_SURFACE_POINT', 'A', 'G-A', [0,0,100], null);
      p = point(engine, p, 'PIPE_EXTERNAL_CROWN', 'A', 'CR-A', [0,0,97.3]);
    }
  }
  return p;
}
module.exports = {date, frame, observed, point, declared, project};
