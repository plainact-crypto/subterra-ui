'use strict';

const fixed = require('../task-07-correction/fixture.cjs');

function project(engine, id, input, index, integrated) {
  let p = fixed.project(engine, id, integrated ? {...input, outlets: input.scopes.map(s => s.from[0])} : input, index);
  const records = [...(index >= 3 ? input.axisPoints ?? [] : []), ...(index >= 4 ? input.geometryPoints ?? [] : [])];
  for (const {kind, asset, id, xyz, port} of records)
    p = fixed.point(engine, p, kind, asset, id, xyz, kind === 'GROUND_SURFACE_POINT' ? null : port);
  return p;
}

function declaration(input, p, index) {
  const raw = fixed.declared(input, p);
  if (index < 4) return raw;
  const withFrame = record => ({...record, frame: fixed.observed.sourceFrame});
  return {...raw, walls: (input.walls ?? []).map(withFrame), sections: (input.sections ?? []).map(withFrame)};
}

module.exports = {project, declaration};
