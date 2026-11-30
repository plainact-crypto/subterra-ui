'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {loadEngine} = require('../benchmarks/task-06/assess.cjs');
const engineFiles = require('../benchmarks/task-06/protocol-v2.json').engine;
const root = path.resolve(__dirname, '..');
const files = [...engineFiles.files.map(({path}) => path), 'v2-inference-math.js', 'v2-inference.js'];
const {SubterraV2: E, SubterraInference: H, SubterraGeometry: G, SubterraIntegrity: I} =
  loadEngine(files.map(name => path.join(root, name)), engineFiles.version);
const frame = {id: 'RIDGEWAY-GRID', version: '1', horizontalCrs: 'EPSG:32631', horizontalDatum: 'EPSG:6326',
  horizontalUnit: 'm', verticalKind: 'SIMULATION_REFERENCE', verticalReference: 'RIDGEWAY-LEVEL',
  verticalUnit: 'm', axes: 'EAST_NORTH_UP', northReference: 'GRID_NORTH', surveyControlId: 'RIDGEWAY-SYNTHETIC', simulation: true};
const identity = {id: frame.id, version: frame.version};
const search = {assetPairs: 105, candidates: 800, physicalEdges: 40, searchNodes: 100000};
const scenarioId = 'RIDGEWAY-GRAVITY-15';
const date = round => '2026-11-21T0' + (8 + Number(round > 1)) + ':0' + round + ':00.000Z';
const ref = (id, kind) => 'RIDGEWAY-R' + (kind === 'COVER_CENTER' ? '0' : kind === 'OPENING_CENTER' ? '1' :
  kind === 'PIPE_AXIS_POINT' ? '3' : '2') + '/' + id + '/' + kind;
const evidence = (id, type, round) => ({
  sourceClass: 'SIMULATED', sourceFrame: identity, horizontalUnit: 'm', verticalUnit: 'm', uncertaintyUnit: 'm',
  method: 'TOTAL_STATION', observedAt: date(round), evidenceRef: ref(id, type),
  sigmaXY: .025, sigmaZ: .012, horizontalUncertaintyDefinition: 'HORIZONTAL_RADIAL_STANDARD_UNCERTAINTY',
  verticalUncertaintyDefinition: 'VERTICAL_STANDARD_UNCERTAINTY'
});
const pt = (x, y, z) => ({x: 500000 + x, y: 4000000 + y, z});
const mh = i => 'MH-' + String(i).padStart(2, '0');

// Survey fixture inputs. Offsets and axes are separate synthetic observations.
// The builder never reads the held-out pipe graph.
const covers = [
  [10,140,112.1], [70,232,115.0], [12,38,111.5], [80,142,112.0], [110,195,113.2],
  [119,61,110.4], [153,135,109.7], [177,32,109.0], [233,117,108.2], [236,40,107.2],
  [232,214,111.3], [300,192,109.4], [307,112,106.4], [310,65,106.0], [367,103,105.5]
];
// Manhole, port, role, local opening XY, invert RL, diameter, material, surveyed outward ΔXYZ.
const ports = [
  [1,'OUT','OUTLET',11,140,106.4,250,'PVC',[1,.03,-.014]],
  [2,'OUT','OUTLET',70.1,231,109.42,300,'CONCRETE',[.11,-1,-.021]],
  [4,'W','INLET',79,142,105.37,250,'PVC',[-1,-.03,.015]],
  [4,'N','INLET',80,143,107.6,300,'CONCRETE',[-.11,1,.021]],
  [4,'OUT','OUTLET',81,142,104.96,300,'VITRIFIED CLAY',[1,-.1,-.017]],
  [7,'W','INLET',152,135,103.72,300,'VITRIFIED CLAY',[-1,.1,.017]],
  [7,'OUT','OUTLET',154,135,103.28,450,'CONCRETE',[1,-.23,-.017]],
  [9,'W','INLET',232,117,101.95,450,'CONCRETE',[-1,.23,.017]],
  [9,'N','INLET',233,118,103.55,300,'PVC',[-.01,1,.021]],
  [9,'OUT','OUTLET',234,117,101.4,450,'CONCRETE',[1,-.18,-.016]],
  [11,'OUT','OUTLET',232,213,105.62,300,'PVC',[.01,-1,-.022]],
  [13,'IN','INLET',306,112,null,450,'CONCRETE',null],
  [14,'IN','INLET',309,66,null,450,'CONCRETE',null]
];
const surveyRounds = [
  ['Surface survey', 'Cover XYZ establishes the visible inventory. Buried connections remain hypotheses.'],
  ['Chambers and openings', 'Opening locations and chamber dimensions narrow the survey scope. Invert elevations are still missing.'],
  ['Invert and ground survey', 'Measured levels support gravity screening, nominal chords and reference-specific profiles.'],
  ['Bounded engineering assessment', 'Outward axes, pipe sections and documented measurement bounds support conditional matches. The downstream outlet remains unresolved.']
];
const port = (asset, id) => [mh(asset), id];
const scopes = [
  ['west',port(1,'OUT'),[port(4,'W'),port(4,'N')]],
  ['north',port(2,'OUT'),[port(4,'N'),port(7,'W')]],
  ['central',port(4,'OUT'),[port(7,'W'),port(9,'W')]],
  ['trunk',port(7,'OUT'),[port(9,'W'),port(9,'N')]],
  ['upper',port(11,'OUT'),[port(9,'N'),port(13,'IN')]],
  ['downstream',port(9,'OUT'),[port(13,'IN'),port(14,'IN')]]
];
const criterion = (value, unit, extra = {}) => ({value, unit, mode: 'REQUIRED', ...extra});
const noted = (p, asset, kind, id, coordinates, round, openingId = null) => E.addPoint(p, {
  ...evidence(id, kind, round), ...coordinates, kind, observationId: id, manholeId: asset, openingId
});
function declaration(p, round) {
  const box = (q, error) => [-1, 1].map(sign => q.map((v, i) => Number((v + sign * error[i]).toFixed(6))));
  return {
    schema: 'subterra-engineering-declarations/1', id: 'RIDGEWAY-MODEL', revision: round,
    date: date(round), author: 'Ridgeway synthetic survey',
    source: 'Declared local receiving-port sets and synthetic survey bounds. Hypotheses remain subject to independent continuity evidence.',
    scopes: scopes.map(([id, from, receivers]) => ({
      id, from, receivers, families: id === 'downstream' ? ['STRAIGHT','CURVED'] : ['STRAIGHT'],
      regime: 'MONOTONE_GRAVITY', strictFall: true, closed: true, obligation: true,
      criteria: {grade: criterion([.005,.035], '1', {basis:'GRID_CHORD'}),
        ...(round === 3 && id !== 'downstream' ? {direction: criterion(.19,'rad'),
          section: criterion({diameterToleranceM:.015,constantMaterial:true,constantExternalSection:false},'m')} : {})}
    })),
    bounds: p.points.filter(q => q.normalized).map(o => ({
      observationId:o.observationId, frame:identity, unit:'m',
      reference:'Synthetic survey control log · declared bounded intervals, independent of reported standard uncertainty',
      domain:box([o.raw.x,o.raw.y,o.raw.z],o.kind==='PIPE_AXIS_POINT'?[.003,.003,.003]:[.002,.002,.004])
    })),
    sections: round < 3 ? [] : ports.map(([i,id,,, , ,mm,material]) => ({
      port:port(i,id), internalDiameterM:[mm / 1000 - .002, mm / 1000 + .002], wallM:[.02,.025],
      externalRadiusM:[mm / 2000 + .020, mm / 2000 + .025], uniformCircular:true, material,
      sourceClass:'SIMULATED', frame:identity, reference:'RIDGEWAY-R3/' + mh(i) + '/' + id + '/SECTION'
    }))
  };
}
function build() {
  let project = E.project({name:'Ridgeway Gravity Sewer', network:'sanitary', frame, targetXY:.03, targetZ:.02});
  project = {...project,id:scenarioId};
  for (const [i,[x,y,z]] of covers.entries()) {
    const id = mh(i+1), observationId='COVER-'+id;
    project = E.addManhole(project, {...evidence(observationId,'COVER_CENTER',0),...pt(x,y,z),id,observationId});
  }
  project = E.setSurfaceSurveyComplete(E.setPair(project,'MH-07','MH-09'),true);
  const stages=[];
  for(let round=0;round<4;round++){
    if(round===1){
      for (const [i,[x,y,z]] of covers.entries()){
        const asset=mh(i+1), survey={...evidence(asset,'CHAMBER',1),evidenceRef:'RIDGEWAY-R1/'+asset+'/CHAMBER-DIMENSIONS'};
        for(const [id,value] of [['CHM-001','CIRCULAR'],['CHM-002',i===3||i===8?1.6:1.2],['CHM-005',.15],['CHM-009',z]])
          project=E.field(project,asset,id,value,survey);
        project=noted(project,asset,'CHAMBER_CENTER','CHAMBER-'+asset,pt(x,y,z-.18),round);
      }
      for (const [i,id,role,x,y,z,mm] of ports){
        const asset=mh(i);
        project=E.addOpening(project,asset,{...evidence(asset+'/'+id,'OPENING_INVENTORY',1),id,role,condition:'OPEN'});
        // Opening center Z comes from the opening survey. Downstream inverts remain unmeasured.
        project=noted(project,asset,'OPENING_CENTER','CENTER-'+asset+'-'+id,pt(x,y,z===null?(i===13?100.55:101.08):z+mm/2000),round,id);
        project=E.inventory(project,asset,true);
      }
      // The seven context manholes retain incomplete port inventories.
    }
    if(round===2){
      for(const [i,id,,x,y,z] of ports){
        if(z!==null)project=noted(project,mh(i),'PIPE_INVERT','INVERT-'+mh(i)+'-'+id,pt(x,y,z),round,id);
      }
      for(const [i,[x,y,z]] of covers.entries()){
        const asset=mh(i+1);
        project=noted(project,asset,'GROUND_SURFACE_POINT','GROUND-'+asset,pt(x,y,z),round);
      }
      for(const [i,id,,x,y,z] of ports){
        if(z!==null)project=noted(project,mh(i),'GROUND_SURFACE_POINT','RIM-GROUND-'+mh(i)+'-'+id,
          pt(x,y,covers[i-1][2]-.04),round);
      }
    }
    if(round===3){
      for(const [i,id,,x,y,z,mm,material,axis] of ports){
        const asset=mh(i), scope=asset+'/'+id;
        project=E.addOpeningAttribute(project,asset,id,'MATERIAL',{...evidence(scope,'MATERIAL',round),material});
        project=E.addOpeningAttribute(project,asset,id,'DIAMETER',{...evidence(scope,'DIAMETER',round),diameterMm:mm});
        if(axis){
          project=noted(project,asset,'PIPE_AXIS_POINT','AXIS-'+asset+'-'+id,
            pt(x+axis[0],y+axis[1],z+mm/2000+axis[2]),round,id);
          project=G.addSection(project,{invertId:'INVERT-'+asset+'-'+id,shape:'CIRCULAR',diameterM:mm/1000,
            diameterDefinition:'VERTICAL_INTERNAL',wallM:.022,wallDefinition:'VERTICAL_CROWN_OFFSET',
            sourceClass:'SIMULATED',evidenceRef:'RIDGEWAY-R3/'+scope+'/SECTION'});
        }
      }
    }
    const [title,summary]=surveyRounds[round];
    project={...project,demo:{scenarioId,stage:round,total:4,synthetic:true,fieldVisitPerformed:false}};
    if(round)project=H.declare(project,declaration(project,round));
    project=E.nextRound(project);
    stages.push({title,summary,project});
  }
  return {schema:'subterra-competition-demo/1',scenarioId,search,stages};
}
const data=build();
const output=process.argv[2];
if(output)fs.writeFileSync(path.resolve(output),JSON.stringify(data)+'\n');
else process.stdout.write(JSON.stringify(data)+'\n');
if(process.env.SUBTERRA_REPORT_DEMO==='1'){
  for(const {project:p,title} of data.stages){
    const a=E.assess(p),n=E.assessNetwork(p,search),h=p.engineeringDeclarations?H.assess(p,undefined,search):null;
    console.error(title,{points:p.points.length,assets:n.assets.length,ports:n.ports.length,networkCandidates:n.candidates.length,
      score:a.score,matching:h?.search.status,visits:h?.search.audit.visitedNodes,
      outcomes:h?.scopes.map(s=>[s.id,s.inference.status,s.retainedCount,s.excludedCount,s.measurement?.status])});
  }
  console.error('Bundle SHA-256',I.hashText(JSON.stringify(data)+'\n'));
}
