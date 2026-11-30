'use strict';
const path = require('node:path');
const {loadEngine} = require('../benchmarks/task-06/assess.cjs');
const {files, version} = require('../benchmarks/task-06/protocol-v2.json').engine;
const date = '2026-11-30T08:00:00.000Z';
const frame = {id:'TASK08-ANALYTICAL',version:'1',horizontalCrs:'EPSG:32631',horizontalDatum:'EPSG:6326',
  horizontalUnit:'m',verticalKind:'SIMULATION_REFERENCE',verticalReference:'TASK08-SYNTHETIC-LEVEL',verticalUnit:'m',
  axes:'EAST_NORTH_UP',northReference:'GRID_NORTH',surveyControlId:'TASK08-SYNTHETIC-CONTROL',simulation:true};
const sourceFrame = {id:frame.id,version:frame.version};
const observed = {sourceClass:'SIMULATED', sourceFrame, horizontalUnit:'m',verticalUnit:'m',uncertaintyUnit:'m',
  method:'TOTAL_STATION', observedAt:date, evidenceRef:'Analytical "synthetic" fixture, no site observations', sigmaXY:.03, sigmaZ:.02,
  horizontalUncertaintyDefinition:'HORIZONTAL_RADIAL_STANDARD_UNCERTAINTY',verticalUncertaintyDefinition:'VERTICAL_STANDARD_UNCERTAINTY'};
const covers = {A:[500000,4000000,101],B:[500060,4000000,101.1],C:[500000,4000060,100.8],D:[499940,4000000,101.2],
  E:[500080,4000080,102]};
const inverts = {A:[500000,4000000,97], B:[500060,4000000,97.1], C:[500000,4000060,96.4], D:[499940,4000000,96.85]};
function engine(){
  const paths=[...files.map(r=>r.path),'v2-inference-math.js','v2-inference.js','v2-geometry-view.js',
    'v2-project-storage.js','v2-deliverables.js'];
  return loadEngine(paths.map(f=>path.resolve(__dirname,'..',f)),version);
}
function point(runtime,p,asset,kind,id,[x,y,z],openingId='P',metadata={}){
  return runtime.SubterraV2.addPoint(p,{...observed,...metadata,manholeId:asset,openingId,kind,observationId:id,x,y,z});
}
function declaration(p,revision=1){
  return {schema:'subterra-engineering-declarations/1', id:'TASK08-ANALYTICAL-DECLARATION',revision,date,
    author:'Analytical fixture steward', source:'Synthetic declared regime for software interoperability checks',
    scopes:[{id:'main',from:['A','P'],receivers:[['B','P'],['C','P'],['D','P']],families:['STRAIGHT'],
      regime:'MONOTONE_GRAVITY',closed:true,obligation:true,criteria:{grade:{mode:'REQUIRED',unit:'1',value:[.005,.02],basis:'GRID_CHORD'}}}],
    bounds:p.points.filter(pt=>pt.normalized&&pt.sourceClass==='SIMULATED').map(pt=>{
      const q=[pt.normalized.x,pt.normalized.y,pt.normalized.z];
      return {observationId:pt.observationId,unit:'m',frame:sourceFrame,reference:'Declared exact synthetic bound',domain:[q,q]};
    })};
}
function fixture(runtime,{acquired=true,freeze=false}={}){
  const {SubterraV2:E,SubterraInference:H,SubterraGeometry:G}=runtime;
  let p=E.project({name:'TASK 08 Synthetic UTM',frame,targetXY:.03,targetZ:.02});
  p={...p,id:'TASK08-ANALYTICAL-PROJECT'};
  for(const [id,[x,y,z]] of Object.entries(covers)){
    p=E.addManhole(p,{...observed,id,observationId:'COVER-'+id,x,y,z});
    p=E.addOpening(p,id,{...observed,id:'P',role:id==='A'?'OUTLET':'INLET',material:'PVC',diameterMm:250});
    p=E.inventory(p,id,true);
  }
  p=E.setSurfaceSurveyComplete(E.setPair(p,'A','C'),true);
  for(const [id,q] of Object.entries(inverts)){
    if(id!=='B'||acquired)p=point(runtime,p,id,'PIPE_INVERT','INVERT-'+id,q);
  }
  p=point(runtime,p,'A','OPENING_CENTER','CENTER-A',[500000,4000000,97.125]);
  p=point(runtime,p,'C','OPENING_CENTER','CENTER-C',[500000,4000060,96.525]);
  p=point(runtime,p,'A','GROUND_SURFACE_POINT','GROUND-A',[500000,4000000,101],null);
  p=point(runtime,p,'C','GROUND_SURFACE_POINT','GROUND-C',[500000,4000060,100.8],null);
  p=point(runtime,p,'E','OTHER_POINT','HISTORY-E',[500081,4000081,93],null,
    {sourceClass:'HISTORICAL_RECORD',evidenceRef:'Synthetic quarantine test for historical records'});
  // Concurrent as-captured values are kept separate and never averaged.
  p=point(runtime,p,'E','OPENING_CENTER','DISPUTED-E-1',[500080,4000080,97.2]);
  p=point(runtime,p,'E','OPENING_CENTER','DISPUTED-E-2',[500080,4000080,97.3]);
  p=G.addSection(p,{invertId:'INVERT-A',shape:'CIRCULAR',diameterM:.25,diameterDefinition:'VERTICAL_INTERNAL',
    wallM:.03,wallDefinition:'VERTICAL_CROWN_OFFSET',evidenceRef:'Synthetic section record',sourceClass:'SIMULATED'});
  p=H.declare(p,declaration(p));
  if(freeze){
    p=E.nextRound(p);
    p=E.saveNetworkAssessment(p);
    p=E.saveGeometryAssessment(p,geometryConfig(runtime,p));
    p=H.freeze(p);
  }
  return p;
}
function geometryConfig(runtime,p){
  const network=runtime.SubterraV2.assessNetwork(p),a='["PORT","A","P"]',c='["PORT","C","P"]';
  const candidate=network.candidates.find(r=>r.from.portId===a&&r.to.portId===c);
  return {candidateId:candidate.id,reference:'INTERNAL_INVERT',straight:true,
    surface:{mode:'LINEAR_PROFILE',documentationRef:'Analytically prescribed terrain interpolation',sampleIds:['GROUND-A','GROUND-C']}};
}
module.exports={date,frame,observed,engine,fixture,declaration,geometryConfig};
