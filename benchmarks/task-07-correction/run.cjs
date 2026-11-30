#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {connectivity, summarize} = require('../task-06/score.cjs');
const protocol = require('./config.json');
const approved = require('../task-06/protocol-v2.json');
const root = path.resolve(__dirname,'../..');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const read = name => JSON.parse(fs.readFileSync(name,'utf8'));
const json = (name,value) => fs.writeFileSync(name,JSON.stringify(value,null,2)+'\n');
const worker = path.join(__dirname,'worker.cjs');
const answer = path.join(__dirname,'reference.json');
const methods = ['base','corrective','nearest'];
const key = x => JSON.stringify(x);
const share = (a,b) => b ? a/b : null;

function args(rest) {
  const options = {mode:'all',out:'/tmp/subterra-task07-corrective'};
  for(let i=0;i<rest.length;i++){
    if(rest[i]==='--out'&&rest[i+1])options.out=path.resolve(rest[++i]);
    else if(['--freeze','--score'].includes(rest[i])&&options.mode==='all')options.mode=rest[i].slice(2);
    else throw Error('Usage: run.cjs [--freeze | --score] [--out DIRECTORY]');
  }
  return options;
}
function assess(){
  assert.equal(process.versions.node.split('.')[0],'22','Use the pinned Node 22 runtime');
  const input = fs.readFileSync(path.join(__dirname,'observations.json'));
  assert.equal(hash(input),protocol.inputHash);
  const files = approved.engine.files.map(record => {
    const name = path.join(root,record.path);
    assert.equal(hash(fs.readFileSync(name)),record.sha256,'Original engine file changed: '+record.path);
    return name;
  });
  files.push(...['v2-inference-math.js','v2-inference.js'].map(name=>path.join(root,name)));
  const sources = files.map(file=>({path:path.relative(root,file),sha256:hash(fs.readFileSync(file))}));
  const reads = [worker,path.join(__dirname,'fixture.cjs'),path.join(root,'benchmarks/task-06/assess.cjs'),...files];
  const permissions = ['--permission',...reads.map(file=>'--allow-fs-read='+file)];
  const env = {...process.env};
  delete env.NODE_OPTIONS;
  delete env.NODE_PATH;
  function child(command,stdin) {
    const r = spawnSync(process.execPath,[...permissions,...command],{env,input:stdin,encoding:'utf8',
      cwd:root,timeout:120_000,maxBuffer:64*1024*1024});
    if (r.error) throw r.error;
    if (r.status!==0) throw Error(r.stderr||'Assessment worker failed');
    return r.stdout;
  }
  const deny = child(['-e',"try {require('node:fs').readFileSync(process.argv[1]);} catch(e) {process.stdout.write(e.code);}",answer]);
  assert.equal(deny,'ERR_ACCESS_DENIED');
  const request = key({files,version:approved.engine.version,observations:JSON.parse(input)});
  const primary = JSON.parse(child([worker],request));
  const replay = JSON.parse(child([worker],request));
  assert.deepEqual(primary.engineering,replay.engineering,'Deterministic replay differs');
  return {...primary,sources,schema:'subterra-corrective-frozen/1',version:protocol.version,referenceReadDenied:true,
    inputHash:protocol.inputHash,replayHash:hash(key(replay.engineering)),trialHash:hash(key(primary.engineering)),
    runtime:{node:process.version,arch:process.arch,platform:process.platform,cpu:os.cpus()[0]?.model,
      logicalCpus:os.availableParallelism()}};
}
function errors(result,reference){
  const h=[],z=[],d=[];
  if(!result.geometry||!result.predictions.some(edge=>reference.edges.some(actual=>key(edge)===key(actual))))
    return {h,z,d};
  const ends=new Map(result.geometry.map(end=>[key(end.port),end]));
  for(const item of reference.positions??[]){
    const found=ends.get(key(item.port));
    if(item.reference!=='INTERNAL_INVERT'||!found?.invert)continue;
    h.push(Math.hypot(found.invert.x-item.xyz[0],found.invert.y-item.xyz[1]));
    z.push(found.invert.z-item.xyz[2]);
  }
  for(const item of reference.depths??[]){
    const found=ends.get(key(item.port));
    if(item.reference==='EXTERNAL_CROWN_COVER'&&Number.isFinite(found?.crownCoverM))d.push(found.crownCoverM-item.depthM);
  }
  return {h,z,d};
}
function caseScore(row,anchor){
  const {id,stage,observations,replay}=row;
  const evaluation={id,stage,observations,replay,truth:anchor.edges};
  for(const method of methods){
    const result=row[method],truth=new Set(anchor.edges.map(key));
    const metric=connectivity(anchor.edges,result.predictions,method==='nearest'?null:result.candidates);
    const falseExclusions=result.excluded.filter(e=>truth.has(key(e))).length;
    const retained=method==='nearest'?null:result.retained??result.candidates;
    evaluation[method]={...result,metrics:metric,falseExclusions,
      survivingRecall:retained?share(retained.filter(e=>truth.has(key(e))).length,truth.size):null,
      falseExclusionPerTrue:share(falseExclusions,truth.size),falseExclusionPerExcluded:share(falseExclusions,result.excluded.length),
      error:errors(result,anchor)};
  }
  return evaluation;
}
function aggregate(cases,method){
  const total=(fn)=>cases.reduce((sum,row)=>sum+fn(row[method],row),0);
  const tp=total(x=>x.metrics.tp),fp=total(x=>x.metrics.fp),fn=total(x=>x.metrics.fn);
  const n=cases.length,truth=total((_x,row)=>row.truth.length),excluded=total(x=>x.excluded.length);
  const missed=total(x=>x.falseExclusions);
  return {tp,fp,fn,precision:share(tp,tp+fp),recall:share(tp,tp+fn),f1:share(2*tp,2*tp+fp+fn),
    coverage:share(total(x=>Number(x.predictions.length>0)),n),abstentions:total(x=>Number(x.predictions.length===0)),
    candidateRecall:method==='nearest'?null:share(total(x=>x.metrics.candidateHits),truth),
    survivingRecall:method==='nearest'?null:share(total((x,row)=>x.survivingRecall*row.truth.length),truth),
    enumerated:method==='nearest'?null:total(x=>x.candidates.length),truth,excluded,falseExclusions:missed,
    falseExclusionPerTrue:share(missed,truth),falseExclusionPerExcluded:share(missed,excluded),
    error:Object.fromEntries([['horizontalM','h'],['verticalM','z'],['depthM','d']].map(([k,j])=>
      [k,summarize(cases.flatMap(row=>row[method].error[j]))]))};
}
function score(frozen){
  assert.equal(frozen.inputHash,protocol.inputHash);
  assert.equal(frozen.schema,'subterra-corrective-frozen/1');
  assert.equal(frozen.version,protocol.version);
  assert.equal(frozen.referenceReadDenied,true);
  assert.equal(hash(key(frozen.engineering)),frozen.replayHash);
  assert.equal(frozen.trialHash,frozen.replayHash);
  const truth=fs.readFileSync(answer);
  assert.equal(hash(truth),protocol.referenceHash);
  const reference=JSON.parse(truth);
  assert.equal(reference.schema,'subterra-corrective-reference/1');
  const pairs=new Set(frozen.engineering.map(row=>key([row.id,row.stage])));
  assert.equal(pairs.size,frozen.engineering.length);
  assert.equal(pairs.size,Object.keys(reference.cases).length*protocol.stages.length);
  const cases=frozen.engineering.map(row=>caseScore(row,reference.cases[row.id]));
  const summary=Object.fromEntries(protocol.stages.map(stage=>[stage,Object.fromEntries(methods.map(method=>
    [method,aggregate(cases.filter(row=>row.stage===stage),method)]))]));
  const final=summary.R2.corrective;
  const replays=cases.filter(row=>row.replay).map(row=>({id:row.id,...row.replay}));
  const matched=replays.filter(row=>row.reduction!==null);
  const target=(value,threshold,maximum=false)=>({value,threshold,
    status:value==null?'NOT_EVALUABLE':(maximum?value<=threshold:value>=threshold)?'MET':'MISSED'});
  const thresholds=protocol.targets;
  const targets={precision:target(final.precision,thresholds.precision),recall:target(final.recall,thresholds.recall),
    coverage:final.coverage,horizontalP95M:target(final.error.horizontalM.p95,thresholds.horizontalP95M,true),
    depthP95M:target(final.error.depthM.p95,thresholds.depthP95M,true),
    observationReduction:target(share(matched.reduce((n,r)=>n+r.fixed.required-r.adaptive.required,0),
      matched.reduce((n,r)=>n+r.fixed.required,0)),thresholds.observationReduction)};
  const timing=Object.fromEntries(protocol.stages.map(stage=>[stage,Object.fromEntries(methods.map(method=>
    [method,summarize(frozen.timings.filter(row=>row.stage===stage).map(row=>row[method+'Ms']))]))]));
  const failures=cases.flatMap(row=>methods.flatMap(method=>row[method].falseExclusions>0?
    [{id:row.id,stage:row.stage,method,kind:'TRUE_EDGE_EXCLUDED_BY_DECLARED_MODEL'}]:[]));
  return {schema:'subterra-corrective-results/1',version:protocol.version,inputHash:protocol.inputHash,referenceHash:protocol.referenceHash,
    referenceAccessDenied:frozen.referenceReadDenied,engineeringHash:frozen.trialHash,replayHash:frozen.replayHash,
    sources:frozen.sources,runtime:frozen.runtime,cases,summary,timing,replays,targets,failures};
}
function csv(results) {
  const columns=['stage','method','tp','fp','fn','precision','recall','f1','coverage','abstentions','candidateRecall',
    'survivingRecall','enumerated','truth','excluded','falseExclusions','falseExclusionPerTrue','falseExclusionPerExcluded'];
  const rows=Object.entries(results.summary).flatMap(([stage,methods])=>Object.entries(methods).map(([method,val])=>({stage,method,...val})));
  return [columns.join(','),...rows.map(row=>columns.map(col=>row[col]??'').join(','))].join('\n')+'\n';
}
const options=args(process.argv.slice(2));
fs.mkdirSync(options.out,{recursive:true});
const artifact=path.join(options.out,'assessment-frozen.json'),seal=path.join(options.out,'assessment-frozen.sha256');
if(options.mode!=='score'){
  json(artifact,assess());
  fs.writeFileSync(seal,hash(fs.readFileSync(artifact))+'\n');
  console.log('Frozen assessment '+fs.readFileSync(seal,'utf8').trim());
}
if(options.mode!=='freeze'){
  assert.equal(hash(fs.readFileSync(artifact)),fs.readFileSync(seal,'utf8').trim(),'Frozen assessment changed');
  const report=score(read(artifact));
  json(path.join(options.out,'results.json'),report);
  fs.writeFileSync(path.join(options.out,'summary.csv'),csv(report));
  for(const [name,result] of Object.entries(report.summary.R2))
    console.log(name,JSON.stringify({TP:result.tp,FP:result.fp,FN:result.fn,coverage:result.coverage,falseExclusions:result.falseExclusions}));
  console.log(JSON.stringify(report.targets));
}
