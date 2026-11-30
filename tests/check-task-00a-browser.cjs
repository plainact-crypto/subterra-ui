/* Real-browser regression for TASK 00A through TASK 05. */
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), key='subterra_v2_survey_first';
const types={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.csv':'text/csv'};
async function run(){
 const server=http.createServer(async(req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+(route==='/'?'/index.html':route));
  try{
   if(!file.startsWith(root+'/'))throw Error('Outside source root');
   const bytes=await fs.readFile(file);
   res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'}).end(bytes);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.SUBTERRA_CHROMIUM_PATH,args:['--no-sandbox']});
  console.log('Chromium '+browser.version());
  const base='http://127.0.0.1:'+server.address().port+'/';
  const demo=await browser.newPage(), requests=[], errors=[];
  const button=(page,name)=>page.getByRole('button',{name,exact:true});
  const stored=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const assess=page=>page.evaluate(key=>window.SubterraV2.assess(JSON.parse(localStorage.getItem(key))),key);
  demo.on('request',request=>requests.push(request.url()));
  demo.on('pageerror',error=>errors.push(error.message));
  demo.on('dialog',dialog=>dialog.accept());
  await demo.goto(base+'?demo=ncsf&v=2.1');
  await demo.locator('.sim-banner').waitFor();
  assert.equal((await assess(demo)).simulationFlag,true);
  const beforeCoverScan=await stored(demo);
  await button(demo,'5 · Network').click();
  await demo.getByText(/256 of 3,741 compatible asset pairs/).waitFor();
  await demo.getByText(/3,485 unvisited pairs remain unassessed/).waitFor();
  await button(demo,'Scan All Cover Pairs').click();
  await demo.getByText('7,482 directed candidates',{exact:true}).waitFor();
  await demo.getByText(/3,741 of 3,741 compatible asset pairs/).waitFor();
  await demo.getByText(/cover-only scan · physical-port matching omitted/).waitFor();
  assert.deepEqual(await stored(demo),beforeCoverScan);
  assert.ok(!requests.some(url=>/HOLDOUT|GIS_Pipes|validation-reference/.test(url)));
  console.log('PASS AT-01-33 browser — explicit complete scan visits 3,741 pairs, emits 7,482 candidates, and makes no historical pipe request');
  await button(demo,'Return to Port Candidate Scan').click();
  await demo.getByText(/256 of 3,741 compatible asset pairs/).waitFor();
  await button(demo,'6 · Geometry & Depth').click();
  await demo.locator('[data-form=geometry] [name=candidateId]').selectOption({index:1});
  await button(demo,'Calculate Geometry').click();
  await demo.locator('[data-geometry=plan]').waitFor();
  assert.equal(await demo.locator('[data-geometry=three-d] .geo-hypothesis').count(),0);
  await button(demo,'Calculate Evidence and Uncertainty').click();
  await demo.locator('[data-uncertainty-hidden]').waitFor();
  await button(demo,'3 · Field Survey Checklist').click();
  await button(demo,'Assess Next Measurements').click();
  await demo.locator('[data-measurement-panel]').getByText('Simulation. The measurements and modeled counts are illustrative.',{exact:true}).waitFor();
  assert.ok(!requests.some(url=>/HOLDOUT|GIS_Pipes|validation-reference/.test(url)));
  await button(demo,'1 · Total Station').click();
  for(const [stage,score] of [[1,49],[2,66],[3,66]]){
   await demo.getByRole('button',{name:/Run Next Simulated Survey Round/}).click();
   await demo.waitForFunction(([key,stage])=>JSON.parse(localStorage.getItem(key))?.demo.stage===stage,[key,stage]);
   assert.equal((await assess(demo)).score,score);
  }
  assert.equal(requests.filter(url=>url.includes('HOLDOUT')).length,0);
  const frozen=await stored(demo);
  await button(demo,'Compare with held-out GIS Pipe 56').click();
  await demo.getByText('Frozen simulated opening-face length: 83.542 m',{exact:true}).waitFor();
  assert.deepEqual(await stored(demo),frozen);
  await button(demo,'1 · Total Station').click();
  await demo.locator('[name=from]').selectOption('NCSF-MH-1');
  await demo.locator('[name=to]').selectOption('NCSF-MH-45');
  await button(demo,'Select Sector / Recompute').click();
  await button(demo,'4 · Rounds').click();
  assert.equal(await button(demo,'Compare with held-out GIS Pipe 56').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS real browser: demo provenance, stage progression, pinned comparison, sector invalidation.');
  await demo.close();

  const page=await browser.newPage({acceptDownloads:true});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  await page.goto(base);
  await button(page,'Start Real Project').click();
  const fill=async(form,values)=>{
   const container=page.locator('[data-form='+form+']');
   for(const [field,value] of Object.entries(values)){
    const target=container.locator('[name='+field+']');
    if(await target.evaluate(el=>el.tagName)==='SELECT')await target.selectOption(value);
    else await target.fill(value);
   }
  };
  const frameFields={crs:'LOCAL_METRIC',frameId:'TEST-FRAME',horizontalDatum:'TEST-ORIGIN',
   verticalDatum:'TEST-BM',surveyControlId:'TEST-NETWORK'};
  const primary=JSON.stringify({id:'TEST-FRAME',version:'1'});
  async function declareCsv(){
   await page.locator('#csvSourceFrame').selectOption(primary);
   await page.locator('#csvMetricDeclaration').check();
  }
  await fill('create',{name:'Synthetic browser test',...frameFields});
  await button(page,'Create Field Survey Project').click();
  await declareCsv();
  await page.locator('#importStation').setInputFiles(path.join(root,'data/SUBTERRA_Synthetic_Total_Station_Example.csv'));
  await button(page,'Confirm All Visible Manholes Surveyed').click();
  assert.ok((await stored(page)).manholes.every(m=>m.sourceClass==='SIMULATED'));
  assert.equal((await stored(page)).rounds[0].result.simulationFlag,true);
  console.log('PASS real browser: bundled CSV becomes simulated and its frozen result retains provenance.');
  const fieldCsv='id,x,y,z,sigmaXY,sigmaZ,sourceClass,evidenceRef\nA,0,0,11,.02,.02,FIELD_OBSERVED,TEST-ONLY\nB,100,0,11,.02,.02,FIELD_OBSERVED,TEST-ONLY';
  await button(page,'Start Another Project').click();
  await fill('create',{name:'Synthetic test of field capture',...frameFields});
  await button(page,'Create Field Survey Project').click();
  await declareCsv();
  await page.locator('#importStation').setInputFiles({name:'audit.csv',mimeType:'text/csv',buffer:Buffer.from(fieldCsv)});
  await button(page,'Confirm All Visible Manholes Surveyed').click();
  await button(page,'2 · Field Verification').click();
  await fill('evidence',{type:'SONDE_TRACE',ref:'TEST-SOURCE',sourceClass:'FIELD_OBSERVED',originatorId:'TEST-AUTHOR',halfWidthM:'2'});
  await button(page,'Attach Evidence Record').click();
  const sourceId=(await stored(page)).evidence.at(-1).id;
  for(const [x,sequence] of [['25','1'],['75','2']]){
   await fill('point',{kind:'PIPE_TRACE_POINT',manholeId:'A',method:'SONDE',x,y:'0',z:'9',sourceFrameChoice:primary,sourceClass:'FIELD_OBSERVED',evidenceSourceId:sourceId,sequence});
   await button(page,'Record XYZ Observation').click();
  }
  await fill('review',{evidenceSourceId:sourceId,action:'REVIEW',reviewerId:'TEST-REVIEWER',reviewRef:'TEST-REPORT'});
  await button(page,'Record Evidence Decision').click();
  assert.equal((await assess(page)).traceEvidence.supportedPoints.length,2);
  assert.equal((await assess(page)).route.hiddenAlignmentUnquantified,true);
  await fill('point',{kind:'PIPE_TRACE_POINT',manholeId:'A',method:'SONDE',x:'85',y:'5',z:'9',
   sourceFrameChoice:primary,sourceClass:'FIELD_OBSERVED',evidenceSourceId:sourceId,sequence:'3'});
  await button(page,'Record XYZ Observation').click();
  await page.getByText('Trace reconciliation required',{exact:true}).waitFor();
  const conflict=await assess(page);
  assert.equal(conflict.traceEvidence.coverage,false);
  assert.ok(conflict.traceEvidence.retainedObservations.some(point=>point.y===5&&point.reasons.includes('OUTSIDE_PREDICTED_CORRIDOR')));
  assert.equal(conflict.traceEvidence.quarantined.length,0);
  assert.equal(conflict.route.geometry.length,2);
  assert.equal(conflict.identityAuthentication,'UNAUTHENTICATED');
  await fill('review',{evidenceSourceId:sourceId,action:'REVOKE',reviewerId:'TEST-REVIEWER',reviewRef:'TEST-REVOCATION'});
  await button(page,'Record Evidence Decision').click();
  assert.equal((await assess(page)).traceEvidence.coverage,false);
  await button(page,'1 · Total Station').click();
  await page.getByText('Survey frames and control',{exact:true}).click();
  await fill('frame',{...frameFields,frameId:'ALTERNATE',verticalDatum:'OTHER-BM'});
  await button(page,'Register source frame').click();
  await button(page,'2 · Field Verification').click();
  await fill('point',{kind:'GROUND_SURFACE_POINT',manholeId:'A',method:'TOTAL_STATION',x:'50',y:'2',z:'12',
   sourceClass:'FIELD_OBSERVED',sourceFrameChoice:JSON.stringify({id:'ALTERNATE',version:'1'}),evidenceRef:'TEST-INCOMPATIBLE'});
  await button(page,'Record XYZ Observation').click();
  await page.getByText(/Coordinate quarantine contains observations excluded/).waitFor();
  await button(page,'1 · Total Station').click();
  await page.getByText(/incompatible vertical reference/).waitFor();
  const quarantine=(await stored(page)).points.at(-1);
  assert.equal(quarantine.calculationStatus,'QUARANTINED');
  assert.equal(quarantine.normalized,null);
  assert.equal(quarantine.raw.z,12);
  assert.equal((await stored(page)).points[0].calculationStatus,'METRIC_COMPATIBLE');
  await button(page,'2 · Field Verification').click();
  await button(page,'Recalculate and Save Verification Round').click();
  const snapshot=await stored(page);
  const ready=page.waitForEvent('download');
  await button(page,'Export JSON').click();
  const download=await ready;
  const exported=await fs.readFile(await download.path());
  await page.locator('#importProject').setInputFiles({name:'round-trip.json',mimeType:'application/json',buffer:exported});
  await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();
  assert.deepEqual(await stored(page),snapshot);
  assert.deepEqual(errors,[]);
  console.log('PASS real browser: linked trace, reconciliation, review and revocation, saved round, JSON download and import.');
  console.log('PASS AT-00B-19 — real browser preserves compatible capture and incompatible-frame warnings through export/import');
  await button(page,'Start Another Project').click();
  await fill('create',{name:'Synthetic network workflow',...frameFields});
  await button(page,'Create Field Survey Project').click();
  await declareCsv();
  const networkCsv='id,x,y,z,sourceClass\nA,0,0,13,FIELD_OBSERVED\nB,3,4,12,FIELD_OBSERVED\nC,20,0,11,FIELD_OBSERVED';
  await page.locator('#importStation').setInputFiles({name:'network.csv',mimeType:'text/csv',buffer:Buffer.from(networkCsv)});
  await button(page,'Confirm All Visible Manholes Surveyed').click();
  await button(page,'Assess Network Candidates').click();
  await page.getByText('6 directed candidates',{exact:true}).waitFor();
  assert.equal(await page.locator('.plan-svg polyline').count(),0);
  const initialId=JSON.stringify(['ASSET_HYPOTHESIS','A','B']);
  await fill('candidate',{candidateId:initialId});
  await button(page,'Inspect Candidate').click();
  await page.getByText('A → B',{exact:true}).waitFor();
  await page.getByText(/Physical continuity is unverified/).waitFor();
  assert.equal(await page.locator('.plan-svg polyline[stroke-dasharray]').count(),1);
  await button(page,'Reassess and Save Network').click();
  const first=(await stored(page)).networkAssessments[0];
  assert.equal(first.result.search.candidateSearchComplete,true);
  assert.equal(first.result.candidates.length,6);
  await button(page,'Open This Sector for Field Verification').click();
  for(const [manholeId,role] of [['A','OUTLET'],['B','INLET']]){
   await fill('opening',{manholeId,id:'P',role,condition:'OPEN',sourceClass:'FIELD_OBSERVED'});
   await button(page,'Register Visible Opening').click();
   const scope=page.locator('.opening-group').filter({has:page.getByText(manholeId,{exact:true})});
   await scope.getByRole('button',{name:'Mark All Visible Openings Recorded',exact:true}).click();
  }
  await fill('evidence',{type:'CCTV_CONTINUITY',ref:'TEST-CCTV',sourceClass:'FIELD_OBSERVED',originatorId:'TEST-AUTHOR',
   fromOpeningId:'P',toOpeningId:'P',inspectionObservedAt:'2026-11-21T12:00:00Z'});
  await button(page,'Attach Evidence Record').click();
  const continuitySource=(await stored(page)).evidence.at(-1).id;
  await fill('review',{evidenceSourceId:continuitySource,action:'REVIEW',reviewerId:'TEST-REVIEWER',reviewRef:'TEST-CCTV-REVIEW'});
  await button(page,'Record Evidence Decision').click();
  await button(page,'5 · Network').click();
  const portCandidate=JSON.stringify(['PORT_HYPOTHESIS',JSON.stringify(['PORT','A','P']),JSON.stringify(['PORT','B','P'])]);
  await fill('candidate',{candidateId:portCandidate});
  await button(page,'Inspect Candidate').click();
  await page.getByText('A / P → B / P',{exact:true}).waitFor();
  await page.getByText(/hydraulic flow unresolved/).waitFor();
  await page.getByText(/DOCUMENTED_ENDPOINT_CONTINUITY/).waitFor();
  const reverseId=JSON.stringify(['PORT_HYPOTHESIS',JSON.stringify(['PORT','B','P']),JSON.stringify(['PORT','A','P'])]);
  await fill('candidate',{candidateId:reverseId});
  await button(page,'Inspect Candidate').click();
  await page.getByText('B / P → A / P',{exact:true}).waitFor();
  await page.getByText(/hydraulic flow unresolved/).waitFor();
  await page.getByText(/DOCUMENTED_ENDPOINT_CONTINUITY/).waitFor();
  await page.getByText('Original inspection records',{exact:true}).click();
  await page.getByText(/TEST-CCTV · A \/ P → B \/ P · observed 2026-11-21T12:00:00Z/).waitFor();
  console.log('PASS browser connectivity — both directed views share CCTV evidence and preserve inspection order with unresolved hydraulic flow');
  await button(page,'Reassess and Save Network').click();
  const after=(await stored(page)).networkAssessments;
  assert.equal(after.length,2);
  assert.deepEqual(after[0],first);
  assert.ok(after[1].result.changes.some(change=>change.id===initialId&&change.change==='NOT_ENUMERATED'));
  assert.ok(after[1].result.changes.some(change=>change.id===portCandidate&&change.change==='ADDED'));
  const readyNetwork=page.waitForEvent('download');
  await button(page,'Export JSON').click();
  const netBody=await fs.readFile(await (await readyNetwork).path());
  await page.locator('#importProject').setInputFiles({name:'network.json',mimeType:'application/json',buffer:netBody});
  await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();
  assert.deepEqual((await stored(page)).networkAssessments,after);
  assert.deepEqual(errors,[]);
  console.log('PASS AT-01-26 — browser network generation, ambiguity inspection, progressive reassessment and snapshot round-trip');

  await button(page,'Start Another Project').click();
  await fill('create',{name:'Synthetic geometry acceptance case',...frameFields});
  await button(page,'Create Field Survey Project').click();
  await declareCsv();
  const geometryCsv='id,x,y,z,sourceClass\nA,0,0,103.25,SIMULATED\nB,3,4,105.25,SIMULATED';
  await page.locator('#importStation').setInputFiles({name:'geometry.csv',mimeType:'text/csv',buffer:Buffer.from(geometryCsv)});
  await button(page,'Confirm All Visible Manholes Surveyed').click();
  await button(page,'2 · Field Verification').click();
  for(const [manholeId,role] of [['A','OUTLET'],['B','INLET']]){
   await fill('opening',{manholeId,id:'P',role,sourceClass:'SIMULATED'});
   await button(page,'Register Visible Opening').click();
   const scope=page.locator('.opening-group').filter({has:page.getByText(manholeId,{exact:true})});
   await scope.getByRole('button',{name:'Mark All Visible Openings Recorded',exact:true}).click();
  }
  for(const [asset,x,y,invert,ground] of [['A','0','0','100','103'],['B','3','4','99.5','105']]){
   for(const [kind,z] of [['PIPE_INVERT',invert],['GROUND_SURFACE_POINT',ground]]){
    await fill('point',{kind,manholeId:asset,x,y,z,sourceFrameChoice:primary,sourceClass:'SIMULATED',
     openingRef:kind==='PIPE_INVERT'?JSON.stringify([asset,'P']):'',evidenceRef:'SYNTHETIC-GEOMETRY-'+asset});
    await button(page,'Record XYZ Observation').click();
   }
  }
  await button(page,'6 · Geometry & Depth').click();
  const groundIds=(await stored(page)).points.filter(pt=>pt.kind==='GROUND_SURFACE_POINT').map(pt=>pt.observationId);
  const invertIds=(await stored(page)).points.filter(pt=>pt.kind==='PIPE_INVERT').map(pt=>pt.observationId);
  for(const invertId of invertIds){
   await page.getByText('Record a documented cross-section',{exact:true}).click();
   await fill('geometry-section',{invertId,diameterM:'0.4',diameterDefinition:'VERTICAL_INTERNAL',
    sourceClass:'SIMULATED',evidenceRef:'SYNTHETIC-VERTICAL-SECTION'});
   await button(page,'Record Cross-Section').click();
  }
  await fill('geometry',{candidateId:portCandidate});
  await button(page,'Calculate Geometry').click();
  await page.locator('[data-geometry=plan]').waitFor();
  assert.equal(await page.locator('[data-geometry=three-d] .geo-hypothesis').count(),0);
  await page.getByText(/Physical continuity and intermediate hidden alignment are unresolved/).waitFor();
  assert.ok(await page.locator('.geometry-result td').getByText('Unknown',{exact:true}).count()>0);
  await fill('geometry',{candidateId:portCandidate,scenario:'straight',surfaceMode:'LINEAR_PROFILE',
   surfaceDoc:'SYNTHETIC-GROUND-PROFILE',sampleIds:JSON.stringify(groundIds)});
  await button(page,'Calculate Geometry').click();
  assert.ok(await page.locator('[data-geometry=profile] .geo-hypothesis').count()>0);
  assert.ok(await page.locator('[data-geometry=profile] .geo-surface').count()>0);
  assert.ok(await page.locator('[data-geometry=plan] .geo-simulated').count()>0);
  await page.getByText(/user selected straight constant gradient/).waitFor();
  await page.getByText('100.200',{exact:true}).first().waitFor();
  const threeD=page.locator('[data-geometry=three-d]');
  const beforeRotate=await threeD.innerHTML();
  await button(page,'Rotate right').click();
  assert.notEqual(await threeD.innerHTML(),beforeRotate);
  assert.equal(await threeD.locator('.geo-hypothesis').count(),1);
  await button(page,'Freeze Geometry Assessment').click();
  const frozenGeometry=(await stored(page)).geometryAssessments[0];
  assert.equal(frozenGeometry.result.metrics.horizontal.value,5);
  assert.equal(frozenGeometry.result.profile.rows.find(row=>row.t===.5).depths.INVERT_DEPTH.value,4.25);
  assert.equal(frozenGeometry.result.profile.rows[0].depths.EXTERNAL_CROWN_COVER.value,null);
  if(process.env.SUBTERRA_GEOMETRY_SCREENSHOTS){
   const out=process.env.SUBTERRA_GEOMETRY_SCREENSHOTS;
   await button(page,'GEOMETRY-1').click();
   await fs.mkdir(out,{recursive:true});
   await page.locator('[data-geometry-panel=profile]').screenshot({path:path.join(out,'task-02-longitudinal-profile.png')});
   await page.locator('[data-geometry-panel=three-d]').screenshot({path:path.join(out,'task-02-3d-inspection.png')});
  }
  const geometryDownload=page.waitForEvent('download');
  await button(page,'Export JSON').click();
  const geometryJson=await fs.readFile(await (await geometryDownload).path());
  await page.locator('#importProject').setInputFiles({name:'geometry.json',mimeType:'application/json',buffer:geometryJson});
  await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();
  assert.deepEqual((await stored(page)).geometryAssessments[0],frozenGeometry);
  await button(page,'6 · Geometry & Depth').click();
  await button(page,'GEOMETRY-1').click();
  await page.getByText('Viewing immutable snapshot GEOMETRY-1.',{exact:true}).waitFor();
  await page.locator('[data-geometry=profile] .geo-hypothesis').first().waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS AT-02-27 — Chromium verified plan, section, rotatable 3D, assumptions, unknowns and frozen JSON replay');

  await page.setViewportSize({width:1440,height:980});
  await button(page,'3 · Field Survey Checklist').click();
  await page.getByRole('heading',{name:'Field Survey Checklist',exact:true}).waitFor();
  assert.ok(await page.locator('[data-checklist-kind]').count()<12);
  const selection=JSON.stringify({candidateId:portCandidate});
  await fill('checklist-scope',{selection});
  await button(page,'Apply Checklist Target').click();
  const task=(kind,asset)=>page.locator('[data-checklist-kind="'+kind+'"]').filter(asset?{
   has:page.getByText(asset,{exact:true})}:{});
  const opening=task('OPENING_CENTER','A / P');
  assert.equal(await opening.getAttribute('data-checklist-state'),'REQUIRED_NOW');
  await opening.getByRole('button',{name:'Open capture',exact:true}).click();
  await fill('checklist-capture',{x:'0.2',y:'0.2',z:'100.3',sourceFrameChoice:primary,
   sourceClass:'SIMULATED',evidenceRef:'SYNTHETIC-CHECKLIST-OPENING'});
  await button(page,'Record Checklist XYZ').click();
  await opening.locator('.checklist-state').getByText('Completed',{exact:true}).waitFor();
  assert.equal(await opening.getByRole('button',{name:'Open capture',exact:true}).count(),0);
  const chamber=task('CHAMBER_CENTER','A');
  await chamber.getByRole('button',{name:'Record disposition',exact:true}).click();
  await fill('checklist-disposition',{disposition:'NOT_ACCESSIBLE',reason:'Synthetic case: no safe non-entry line of sight'});
  await button(page,'Save Checklist Disposition').click();
  await chamber.locator('.checklist-state').getByText('Not accessible',{exact:true}).waitFor();
  assert.equal(await chamber.getByRole('button',{name:'Open capture',exact:true}).count(),0);
  const invert=task('PIPE_INVERT','B / P');
  await invert.getByRole('button',{name:'Record a correction',exact:true}).click();
  await fill('checklist-capture',{x:'3',y:'4',z:'99',sourceFrameChoice:primary,sourceClass:'SIMULATED',
   evidenceRef:'SYNTHETIC-CHECKLIST-INVERT',correctionReason:'Analytical recheck of the internal invert reference'});
  await button(page,'Record Corrected XYZ').click();
  await invert.locator('.checklist-state').getByText('Completed',{exact:true}).waitFor();
  const fresh=await page.evaluate(([key,id])=>window.SubterraV2.assessNetwork(JSON.parse(localStorage.getItem(key))).candidates.find(c=>c.id===id),
   [key,portCandidate]);
  assert.equal(fresh.features.chordGrade.value,20);
  assert.equal(fresh.physicalContinuity,'UNVERIFIED');
  assert.equal(await task('TRACE').getByRole('button',{name:'Open capture',exact:true}).count(),0);
  await page.getByText('Declare available advanced methods',{exact:true}).click();
  await page.locator('[name=method_SONDE]').check();
  await button(page,'Save Available Methods').click();
  assert.equal(await task('TRACE').getAttribute('data-checklist-state'),'CONDITIONAL');
  await task('TRACE').getByRole('button',{name:'Open capture',exact:true}).waitFor();
  if(process.env.SUBTERRA_CHECKLIST_SCREENSHOTS){
   const out=process.env.SUBTERRA_CHECKLIST_SCREENSHOTS;
   await fs.mkdir(out,{recursive:true});
   await button(page,'3 · Field Survey Checklist').click();
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.screenshot({path:path.join(out,'task-03-focused-checklist.png')});
   await page.locator('[data-round=R1]').screenshot({path:path.join(out,'task-03-capture-and-access.png')});
  }
  await button(page,'Search the complete catalog').click();
  assert.equal(await page.locator('.catalog-table tbody tr').count(),430);
  await fill('filter',{query:'OPN-020'});
  await button(page,'Filter Fields').click();
  assert.equal(await page.locator('.catalog-table tbody tr').count(),1);
  const mappingDownload=page.waitForEvent('download');
  await button(page,'Download implementation mapping').click();
  const implementation=JSON.parse(await fs.readFile(await (await mappingDownload).path(),'utf8'));
  assert.equal(implementation.fields.length,430);
  assert.equal(implementation.schema,'subterra-catalog-implementation/1');
  await button(page,'Back to focused checklist').click();
  const surveyDownload=page.waitForEvent('download');
  await button(page,'Export JSON').click();
  const checklistJson=await fs.readFile(await (await surveyDownload).path());
  await page.locator('#importProject').setInputFiles({name:'checklist.json',mimeType:'application/json',buffer:checklistJson});
  await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();
  await button(page,'3 · Field Survey Checklist').click();
  await chamber.locator('.checklist-state').getByText('Not accessible',{exact:true}).waitFor();
  assert.equal(await page.locator('[data-form=checklist-scope] select').inputValue(),selection);
  assert.deepEqual((await stored(page)).geometryAssessments[0],frozenGeometry);
  assert.deepEqual(errors,[]);
  console.log('PASS AT-03-15 — Chromium verified scoped adaptation, XYZ capture, safe disposition, candidate reassessment, catalog and JSON replay');

  const inspect=async()=>{
   await button(page,'5 · Network').click();
   await fill('candidate',{candidateId:portCandidate});
   await button(page,'Inspect Candidate').click();
  };
  const evaluateUncertainty=async()=>{
   await button(page,'Calculate Evidence and Uncertainty').click();
   await page.locator('[data-uncertainty-coverage]').waitFor();
  };
  await inspect();
  await evaluateUncertainty();
  const beforeEvidence=parseFloat(await page.locator('[data-uncertainty-coverage]').innerText());
  assert.match(await page.locator('[data-uncertainty-gravity]').innerText(),/insufficient uncertainty inputs/i);
  await button(page,'3 · Field Survey Checklist').click();
  await task('OPENING_CENTER','B / P').getByRole('button',{name:'Open capture',exact:true}).click();
  await fill('checklist-capture',{x:'3',y:'4',z:'100.1',sourceFrameChoice:primary,
   sourceClass:'SIMULATED',evidenceRef:'SYNTHETIC-UNCERTAINTY-OPENING'});
  await button(page,'Record Checklist XYZ').click();
  for(const [asset,x,y,z,sigmaZ] of [['A','0','0','100.001','0.03'],['B','3','4','99.98','0.04']]){
   await task('PIPE_INVERT',asset+' / P').getByRole('button',{name:'Record a correction',exact:true}).click();
   await fill('checklist-capture',{x,y,z,sigmaZ,sigmaXY:String(.1*Math.SQRT2),sourceFrameChoice:primary,sourceClass:'SIMULATED',
    evidenceRef:'SYNTHETIC-UNCERTAINTY-'+asset,correctionReason:'Analytical replacement fixture with recorded standard uncertainties'});
   await button(page,'Record Corrected XYZ').click();
   await task('PIPE_INVERT',asset+' / P').locator('.checklist-state').getByText('Completed',{exact:true}).waitFor();
  }
  const declarations={independence:'Analytical independent residual inputs',isotropy:'Analytical isotropic XY',
   axisIndependence:'Analytical independent horizontal and vertical components',jointNormal:'Analytical joint normal errors only'};
  await inspect();
  await fill('uncertainty',declarations);
  await evaluateUncertainty();
  assert.ok(parseFloat(await page.locator('[data-uncertainty-coverage]').innerText())>beforeEvidence);
  assert.match(await page.locator('[data-uncertainty-metric=invertFall]').innerText(),/0\.050/);
  assert.match(await page.locator('[data-uncertainty-gravity]').innerText(),/sign unresolved within interval/i);
  await page.getByText('Endpoint positional uncertainty and regions',{exact:true}).click();
  assert.equal(await page.locator('.task04-ellipse').count(),2);
  await button(page,'Freeze Uncertainty Assessment').click();
  const frozenUncertainty=(await stored(page)).uncertaintyAssessments[0];
  assert.equal(frozenUncertainty.result.hiddenAlignmentUncertainty.status,'UNESTABLISHED');
  await button(page,'6 · Geometry & Depth').click();
  await fill('geometry',{candidateId:portCandidate,scenario:'straight'});
  await button(page,'Calculate Geometry').click();
  await evaluateUncertainty();
  await page.getByText('Fixed-fraction straight-span measurement uncertainty',{exact:true}).waitFor();
  await page.getByText('Endpoint positional uncertainty and regions',{exact:true}).click();
  if(process.env.SUBTERRA_UNCERTAINTY_SCREENSHOTS){
   const dir=process.env.SUBTERRA_UNCERTAINTY_SCREENSHOTS;
   await fs.mkdir(dir,{recursive:true});
   await page.locator('[data-uncertainty-panel]').screenshot({path:path.join(dir,'task-04-assessment-and-regions.png')});
  }
  await button(page,'2 · Field Verification').click();
  await fill('point',{kind:'PIPE_INVERT',manholeId:'B',openingRef:JSON.stringify(['B','P']),x:'3',y:'4',z:'98',
   sigmaXY:String(.1*Math.SQRT2),sigmaZ:'0.04',sourceFrameChoice:primary,sourceClass:'SIMULATED',evidenceRef:'SYNTHETIC-CONFLICT'});
  await button(page,'Record XYZ Observation').click();
  await inspect();
  await evaluateUncertainty();
  assert.match(await page.locator('[data-uncertainty-support]').innerText(),/conflicting evidence/i);
  assert.match(await page.locator('[data-uncertainty-conflicts]').innerText(),/contradictory point/i);
  assert.match(await page.locator('[data-uncertainty-metric=invertFall]').innerText(),/unknown.*unknown/is);
  if(process.env.SUBTERRA_UNCERTAINTY_SCREENSHOTS){
   await page.locator('[data-uncertainty-panel] .task04-results').screenshot({path:path.join(process.env.SUBTERRA_UNCERTAINTY_SCREENSHOTS,'task-04-conflicting-evidence.png')});
  }
  const readyUncertainty=page.waitForEvent('download');
  await button(page,'Export JSON').click();
  const uncertaintyJson=await fs.readFile(await (await readyUncertainty).path());
  await page.locator('#importProject').setInputFiles({name:'uncertainty.json',mimeType:'application/json',buffer:uncertaintyJson});
  await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();
  await inspect();
  await button(page,'UNCERTAINTY-1').click();
  await page.getByText('Frozen assessment UNCERTAINTY-1.',{exact:true}).waitFor();
  assert.deepEqual((await stored(page)).uncertaintyAssessments[0],frozenUncertainty);
  assert.deepEqual(errors,[]);
  console.log('PASS AT-04-19 — Chromium verified progressive evidence, uncertainty regions, conflicting observations, limitations and frozen replay');

  await button(page,'3 · Field Survey Checklist').click();
  const panel=page.locator('[data-measurement-panel]');
  await button(page,'Assess Next Measurements').click();
  const invertRecommendation=panel.locator('[data-measurement-kind=PIPE_INVERT]').filter({hasText:'B / P'});
  await invertRecommendation.waitFor();
  assert.match(await invertRecommendation.innerText(),/reconcile|conflict/i);
  assert.match(await panel.locator('[data-measurement-fall]').innerText(),/unknown/i);
  const screenshots=process.env.SUBTERRA_MEASUREMENT_SCREENSHOTS;
  async function capturePanel(name){
   if(!screenshots)return;
   await fs.mkdir(screenshots,{recursive:true});
   await panel.evaluate(el=>el.scrollIntoView({block:'start'}));
   await page.screenshot({path:path.join(screenshots,name),animations:'disabled'});
  }
  await capturePanel('task-05-recommendation-before.png');
  await invertRecommendation.getByRole('button',{name:'Open Recommended Capture',exact:true}).click();
  await task('PIPE_INVERT','B / P').locator('[data-form=checklist-capture]').waitFor();
  const beforeMeasurement=(await stored(page)).measurementAssessments[0];
  assert.ok(beforeMeasurement.result.actions.some(action=>action.kind==='PIPE_INVERT'&&action.group==='A'));
  await fill('checklist-capture',{x:'3',y:'4',z:'99.501',sigmaZ:'0.04',sigmaXY:String(.1*Math.SQRT2),
   sourceFrameChoice:primary,sourceClass:'SIMULATED',evidenceRef:'SYNTHETIC-RECOMMENDATION-RECONCILIATION',
   correctionReason:'Synthetic fixture reconciles B invert and retains the conflicting record in history'});
  await button(page,'Record Corrected XYZ').click();
  await panel.locator('[data-measurement-change=SATISFIED]').filter({hasText:/invert/i}).waitFor();
  assert.equal(await invertRecommendation.count(),0);
  assert.match(await panel.locator('[data-measurement-fall]').innerText(),/signed fall 0\.5 m/i);
  assert.match(await panel.innerText(),/Fall standard uncertainty 0\.05 m/);
  assert.match(await panel.innerText(),/physical route selection remains unresolved/i);
  await capturePanel('task-05-recommendation-after.png');
  await button(page,'Freeze Measurement Assessment').click();
  const measured=(await stored(page)).measurementAssessments;
  assert.equal(measured.length,2);
  assert.deepEqual(measured[0],beforeMeasurement);
  const measurementDownload=page.waitForEvent('download');
  await button(page,'Export JSON').click();
  const measurementJson=await fs.readFile(await (await measurementDownload).path());
  await page.locator('#importProject').setInputFiles({name:'measurement-assessments.json',mimeType:'application/json',buffer:measurementJson});
  await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();
  await button(page,'3 · Field Survey Checklist').click();
  await button(page,'MEASUREMENT-1').click();
  await panel.getByText('Frozen assessment MEASUREMENT-1.',{exact:true}).waitFor();
  assert.equal(await panel.getByRole('button',{name:'Open Recommended Capture',exact:true}).count(),0);
  assert.match(await panel.locator('[data-measurement-fall]').innerText(),/unknown/i);
  assert.deepEqual((await stored(page)).measurementAssessments,measured);
  assert.deepEqual(errors,[]);
  console.log('PASS AT-05-15 — Chromium assessed a conflict, opened its exact checklist capture, reassessed geometry and uncertainty, and replayed JSON history');

 }finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
 }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
