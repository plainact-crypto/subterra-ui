'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright');
const {loadEngine} = require('../benchmarks/task-06/assess.cjs');
const {project,declared,observed} = require('../benchmarks/task-07-correction/fixture.cjs');
const integratedFixture = require('../benchmarks/task-07-integration/fixture.cjs');
const {cases:{'interacting-ports': interacting}} = require('../benchmarks/task-07-integration/observations.json');
const {cases:{acquisition}} = require('../benchmarks/task-07-correction/observations.json');
const approved = require('../benchmarks/task-06/protocol-v2.json');

const repo=path.resolve(__dirname,'..');
const files=approved.engine.files.map(entry=>path.join(repo,entry.path));
const engine=loadEngine(files,approved.engine.version);
const fixture=project(engine,'corrective-browser',acquisition);
const projectKey='subterra_v2_survey_first';
const contentTypes={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'};
const snapshotDirectory=process.env.SUBTERRA_CORRECTIVE_SCREENSHOTS;

async function run(){
  const server=http.createServer(async (req,res)=>{
    try {
      const route=new URL(req.url,'http://localhost').pathname;
      const file=path.resolve(repo,'.'+(route==='/'?'/index.html':route));
      if(!file.startsWith(repo+path.sep))throw Error('Outside project');
      const bytes=await fs.readFile(file);
      res.writeHead(200,{'Content-Type':contentTypes[path.extname(file)]??'text/plain',
        'Cache-Control':'no-store'}).end(bytes);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.SUBTERRA_CHROMIUM_PATH,args:['--no-sandbox']});
    const page=await browser.newPage({viewport:{width:1440,height:1000}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),projectKey);
    const button=name=>page.getByRole('button',{name,exact:true});
    const panel=page.locator('[data-engineering-panel]');
    const current=panel.locator('[data-engineering-state]');
    async function screen(name,wholePanel=false){
      if(!snapshotDirectory)return;
      await fs.mkdir(snapshotDirectory,{recursive:true});
      await panel.evaluate(el=>el.scrollIntoView({block:'start'}));
      const region=wholePanel?panel:page;
      await region.screenshot({path:path.join(snapshotDirectory,name),animations:'disabled'});
    }
    await page.addInitScript(({key,serialized})=>localStorage.setItem(key,serialized),{key:projectKey,serialized:JSON.stringify(fixture)});
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    await button('5 · Network').click();
    await panel.getByText('Project engineering declarations',{exact:true}).click();
    await panel.getByLabel('Versioned engineering declaration JSON').fill(JSON.stringify(declared(acquisition,fixture)));
    await button('Record engineering declaration').click();
    await current.getByText('unresolved',{exact:true}).waitFor();
    assert.match(await current.innerText(),/2 retained · 1 model exclusions/);
    await screen('task-07-corrective-before.png');
    await button('Open recommended capture').click();
    const capture=page.locator('[data-form="checklist-capture"]');
    await capture.waitFor();
    const fields={x:'60',y:'0',z:'97.1',sigmaZ:'0.03',sigmaXY:'0.03',sourceClass:'SIMULATED',
      evidenceRef:'Synthetic controlled follow-up invert',method:'TOTAL_STATION'};
    for(const [name,value] of Object.entries(fields)){
      const input=capture.locator('[name="'+name+'"]');
      const type=await input.evaluate(el=>el.tagName);
      if(type==='SELECT')await input.selectOption(value);
      else await input.fill(value);
    }
    const frameControl=capture.locator('[name="sourceFrameChoice"]');
    const frameValue=await frameControl.locator('option').evaluateAll((options,id)=>
      options.find(o=>o.value.includes(id))?.value,observed.sourceFrame.id);
    await frameControl.selectOption(frameValue);
    await capture.locator('button[type="submit"]').click();
    await page.getByText('Observation captured. Document its independent bound if available.',{exact:true}).waitFor();
    const afterCapture=await read();
    const captured=afterCapture.points.find(p=>p.mhId==='B'&&p.kind==='PIPE_INVERT');
    assert.ok(captured);
    assert.equal(captured.sourceClass,'SIMULATED');
    await current.getByText('unresolved',{exact:true}).waitFor();
    await panel.getByText('Document an observation bound',{exact:true}).click();
    const bounds=panel.locator('[data-form="engineering-bound"]');
    await bounds.getByLabel('Observation for bound').selectOption(captured.observationId);
    for(const [axis,value] of [['X','60'],['Y','0'],['Z','97.1']]){
      await bounds.getByLabel(axis+' lower (m)').fill(value);
      await bounds.getByLabel(axis+' upper (m)').fill(value);
    }
    await bounds.getByLabel('Bound author').fill('Analytical fixture steward');
    await bounds.getByLabel('Bound source and assumptions').fill('Exact declaration only for the controlled simulation');
    await button('Record bounded domain').click();
    await current.getByText('inferred unique within model',{exact:true}).waitFor();
    assert.match(await current.innerText(),/1 retained · 2 model exclusions/);
    await screen('task-07-corrective-after.png');
    await button('Freeze engineering assessment').click();
    const frozen=(await read()).engineeringAssessments;
    assert.equal(frozen.length,2);
    assert.deepEqual(frozen[0],afterCapture.engineeringAssessments[0]);
    await button('Replay ENGINEERING-1').click();
    await panel.getByText('Frozen assessment ENGINEERING-1',{exact:true}).waitFor();
    await current.getByText('unresolved',{exact:true}).waitFor();
    assert.equal(await button('Open recommended capture').count(),0);
    await screen('task-07-corrective-replay.png');
    const download=page.waitForEvent('download');
    await button('Export JSON').click();
    const exported=await fs.readFile(await (await download).path());
    await page.locator('#importProject').setInputFiles({name:'corrective-roundtrip.json',mimeType:'application/json',buffer:exported});
    await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();
    assert.deepEqual((await read()).engineeringAssessments,frozen);
    assert.deepEqual(errors,[]);
    console.log('PASS AT9 Chromium '+browser.version()+' declaration, exclusion, capture, bound, inference, replay and JSON round trip');

    const integratedEngine=loadEngine([...files,...['v2-inference-math.js','v2-inference.js'].map(name=>path.join(repo,name))],approved.engine.version);
    async function importRound(round){
      const p=integratedFixture.project(integratedEngine,'integrated-browser',interacting,round,true);
      const record=integratedEngine.SubterraInference.declare(p,integratedFixture.declaration(interacting,p,round));
      await page.locator('#importProject').setInputFiles({name:'integrated-r'+round+'.json',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify(record))});
      await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();
      if(!(await panel.isVisible()))await button('5 · Network').click();
    }
    // The default workspace matching limit is 24. The benchmark explicitly freezes 16.
    await importRound(2);
    await current.first().getByText('unresolved',{exact:true}).waitFor();
    assert.match(await panel.locator('[data-engineering-search]').innerText(),/21 enumerated physical edges · 17 edges/);
    await screen('task-07-inference-round2.png');
    await importRound(4);
    await current.first().getByText('inferred unique within model',{exact:true}).waitFor();
    assert.equal(await current.getByText('inferred unique within model',{exact:true}).count(),2);
    assert.match(await panel.locator('[data-engineering-search]').innerText(),/21 enumerated physical edges · 13 edges/);
    const firstScope=panel.locator('[data-engineering-scope="A"]');
    await firstScope.getByText('Model assumptions, alternatives and verification',{exact:true}).click();
    await firstScope.getByText('Conditional connection · B / P',{exact:true}).waitFor();
    await firstScope.getByText(/Obtain attributable continuity or direct physical verification/).waitFor();
    const secondScope=panel.locator('[data-engineering-scope="E"]');
    await secondScope.getByText('Model assumptions, alternatives and verification',{exact:true}).click();
    await secondScope.getByText('Conditional connection · C / P',{exact:true}).waitFor();
    await screen('task-07-inference-round4.png',true);
    assert.deepEqual(errors,[]);
    console.log('PASS Chromium integrated two-source exact matching, conditional assumptions and physical verification status');
  } finally {
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
