'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {engine,fixture,frame,geometryConfig}=require('./task-08-fixture.cjs');
const runtime=engine(),{SubterraV2:E,SubterraInference:H,SubterraDeliverables:D,SubterraProjectStorage:P,SubterraIntegrity:I}=runtime;
const plain=value=>JSON.parse(JSON.stringify(value));
const checked=(name,fn)=>{fn();console.log('PASS '+name);};
const p=fixture(runtime,{freeze:true});
const n=E.assessNetwork(p),h=H.assess(p),g=E.assessGeometry(p,geometryConfig(runtime,p));
const output=D.collect(p,n,h,g);
const entries=new Map();
let failKey=null;
const memory={getItem:k=>entries.get(k)??null,setItem(k,v){if(k===failKey)throw Error('Simulated quota limit');entries.set(k,v);},
  removeItem:k=>entries.delete(k)};
checked('AT08-01 native backup and versioned round trip bind the complete engineering content and histories',()=>{
  const raw=P.restore(JSON.stringify(p)),backup=P.restore(JSON.stringify(P.backup(p)));
  for(const restored of [raw,backup]){
    assert.deepEqual(plain(restored),plain(p));
    assert.equal(E.inputHash(restored),E.inputHash(p));
    assert.equal(I.hash(H.assess(restored)),I.hash(h));
    assert.equal(restored.geometryAssessments[0].outputHash,p.geometryAssessments[0].outputHash);
    assert.equal(restored.engineeringAssessments[0].resultHash,p.engineeringAssessments[0].resultHash);
  }
});
checked('AT08-04 unsupported, unknown and out-of-domain geographic transformations',()=>{
  for(const invalid of [null,{...frame,horizontalCrs:'LOCAL_METRIC'},{...frame,horizontalCrs:'EPSG:3857'},
    {...frame,horizontalCrs:'EPSG:4326'},{...frame,horizontalDatum:'UNKNOWN'},
    {...frame,horizontalCrs:'EPSG:32600'},{...frame,horizontalCrs:'EPSG:32761'}]){
    assert.equal(D.availability(invalid).available,false);
    assert.throws(()=>D.geojson({...output,frame:invalid}),/Geographic export requires/);
    assert.throws(()=>D.kml({...output,frame:invalid}),/Geographic export requires/);
  }
  assert.equal(D.wgs84([99999,4000000],frame),null);
  assert.equal(D.wgs84([500000,9999000],frame),null);
  const crossing={...output,frame:{...frame,horizontalCrs:'EPSG:32660'},
    features:[{id:'antimeridian',layer:'UNRESOLVED_ALTERNATIVES',properties:{},coordinates:[[600000,0,null],[890000,0,null]]}]};
  const c=D.geojson(crossing).features[0];
  assert.equal(c.geometry,null);
  assert.equal(c.properties.geographic_geometry_omission,'ANTIMERIDIAN_CROSSING');
});
checked('AT08-06 unresolved Z, disputed observations and historical record provenance are preserved',()=>{
  const related=output.connections.filter(f=>f.properties.to_asset_id==='E'||f.properties.from_asset_id==='E');
  assert.equal(related.length,8);
  assert.ok(related.every(f=>f.coordinates.some(v=>v[2]===null)));
  assert.ok(related.every(f=>f.properties.installed_alignment===null&&f.properties.physical_absence===null));
  const unresolved=E.assessGeometry(p,{...geometryConfig(runtime,p),straight:false});
  assert.ok(unresolved.profile.rows.slice(1,-1).every(row=>row.levels.INTERNAL_INVERT.value===null));
  assert.equal(unresolved.hiddenAlignment.value,null);
  const classified=output.features.filter(f=>['INVERT-A','HISTORY-E','DISPUTED-E-1'].includes(f.id));
  assert.deepEqual(plain(classified.map(f=>f.layer)),['SIMULATED_OPENINGS','HISTORICAL_RECORDS','CONFLICTS']);
  assert.equal(classified[1].coordinates,null);
});
checked('AT08-10 corrupt imports and interrupted writes preserve the active project and its recovery point',()=>{
  const first=P.write(memory,null,p);
  for(const payload of [{schema:'subterra-project-backup/2'},{schema:'subterra-v99'},
    {...P.backup(p),project:{...p,name:'Tampered'}},{...p,engineeringAssessments:[{id:'INVALID'}]}]){
    assert.throws(()=>P.restore(JSON.stringify(payload)),/schema|integrity|history/);
    assert.equal(memory.getItem(P.KEY),first);
  }
  assert.throws(()=>P.restore('{"schema":'),/Unexpected end/);
  memory.setItem(P.RECOVERY,JSON.stringify({...p,name:'Earlier recovery checkpoint'}));
  failKey=P.KEY;
  assert.throws(()=>P.write(memory,first,{...p,name:'New name'},{checkpoint:true}),/quota/);
  assert.equal(memory.getItem(P.KEY),first);
  assert.equal(P.previous(memory).name,'Earlier recovery checkpoint');
  failKey=null;
  const replacement=P.write(memory,first,{...p,name:'New name'},{checkpoint:true});
  assert.equal(P.load(memory).project.name,'New name');
  assert.equal(P.previous(memory).name,p.name);
  assert.throws(()=>P.write(memory,first,p),/Another tab/);
  memory.setItem(P.KEY,'{"interrupted":');
  assert.equal(P.load(memory).recovery,true);
  assert.equal(P.load(memory).project.name,p.name);
  assert.equal(memory.getItem(P.KEY),'{"interrupted":');
  P.write(memory,'{"interrupted":',p,{checkpoint:true,preserveActive:false});
  assert.equal(P.previous(memory).name,p.name);
  assert.notEqual(replacement,first);
});
checked('AT08-12 accepted equations, policy, datasets and benchmark files match the TASK 07 Git tree',()=>{
  const frozen=['v2-integrity.js','v2-survey.js','v2-engine.js','v2-network.js','v2-geometry.js','v2-inference.js','v2-inference-math.js',
    'v2-checklist.js','v2-uncertainty.js','v2-measurements.js','data','benchmarks'];
  execFileSync('git',['diff','--exit-code','455b4d323df67399c06fee1b440fa098e1591f22','--',...frozen],
    {cwd:path.resolve(__dirname,'..'),stdio:'inherit'});
});
const out=process.argv[2];
if(out){
  fs.mkdirSync(out,{recursive:true});
  const write=(name,body)=>fs.writeFileSync(path.join(out,name),body);
  const json=(name,value)=>write(name,JSON.stringify(value,null,2)+'\n');
  json('project-native.json',p);
  json('project-backup.json',P.backup(p));
  for(const register of ['assets','openings','observations','connections'])write(register+'.csv',D.csv(output,register));
  json('field-plan.geojson',D.geojson(output));
  write('field-plan.kml',D.kml(output));
  write('field-plan.dxf',D.dxf(output));
  write('longitudinal-profile.dxf',D.dxf(output,'profile'));
  const probes=[
    ['EPSG:32631',500000,0],['EPSG:32631',500000,4000000],['EPSG:32617',625420,4503210],
    ['EPSG:32756',334368.634,6250945.466],['EPSG:32731',500000,10000000],['EPSG:32660',890000,6500000],
    ['EPSG:32601',260000,8800000],['EPSG:32719',140000,2000000]
  ];
  json('transformation-probes.json',probes.map(([crs,x,y])=>({crs,x,y,result:D.wgs84([x,y],{...frame,horizontalCrs:crs})})));
}
