'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const {engine,fixture,frame,geometryConfig}=require('./task-08-fixture.cjs');
const {KEY}=engine().SubterraProjectStorage;
const root=path.resolve(__dirname,'..');
const mount='/subterra-test/';
const output=process.env.SUBTERRA_TASK08_ARTIFACTS??'/tmp/subterra-task08-browser';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const runtime=engine();
const project=fixture(runtime,{acquired:false,freeze:true});
const candidate=geometryConfig(runtime,project).candidateId;
const launch={executablePath:process.env.SUBTERRA_CHROMIUM_PATH,args:['--no-sandbox'],
  viewport:{width:1400,height:1000},acceptDownloads:true};
const storageBytes=page=>page.evaluate(key=>localStorage.getItem(key),KEY);
const storage=async page=>JSON.parse(await storageBytes(page));
const button=(page,name)=>page.getByRole('button',{name,exact:true});

async function main(){
  await fs.mkdir(output,{recursive:true});
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'subterra-field-profile-'));
  const workerSource=await fs.readFile(path.join(root,"v2-field-worker.js"),"utf8");
  const shellRelease=/const release=namespace\+"([^"]+)"/.exec(workerSource)[1];
  let networkClosed=false,workerRelease=shellRelease,rejectInstallAsset=false;
  const server=http.createServer(async (req,res)=>{
    if(networkClosed){req.socket.destroy();return;}
    const url=new URL(req.url,'http://localhost');
    const file=url.pathname.startsWith(mount)?path.resolve(root,url.pathname.slice(mount.length)||'index.html'):'';
    if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
    try {
      if(rejectInstallAsset&&file.endsWith("field-catalog-v2.json")){res.writeHead(503).end();return;}
      let data=await fs.readFile(file);
      if(file.endsWith("v2-field-worker.js"))data=data.toString().replace(shellRelease,workerRelease);
      res.writeHead(200,{'Content-Type':types[path.extname(file)]??'text/plain','Cache-Control':'no-store'}).end(data);
    }catch{res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+mount;
  let context;
  const failures=[];
  const watch=page=>page.on('pageerror',err=>failures.push(err.message));
  const media=async(page,element,name)=>{
    await element.scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(output,name),animations:'disabled'});
  };
  try{
    context=await chromium.launchPersistentContext(profile,launch);
    let page=context.pages()[0];
    watch(page);
    await page.goto(url);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.getByRole('status').getByText('Offline workspace ready',{exact:true}).waitFor();
    const engineVersion=await page.evaluate(()=>window.SubterraInference.VERSION);
    const browserVersion=context.browser()?.version()??await page.evaluate(()=>navigator.userAgent);
    const download=async(name,at=page)=>{
      const event=at.waitForEvent('download');
      await button(at,name).click();
      const item=await event;
      return {name:item.suggestedFilename(),data:await fs.readFile(await item.path())};
    };
    await page.locator('#importProject').setInputFiles({name:'synthetic-survey.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify(project))});
    await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();

    // The browser reports offline, and the server independently denies every network request.
    networkClosed=true;
    await context.setOffline(true);
    await page.reload({waitUntil:'load'});
    await page.getByText('External basemap unavailable',{exact:false}).waitFor();
    await page.getByRole('heading',{name:project.name,exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    const catalogCount=page.locator('.metric-line').filter({hasText:'Checklist fields available'}).locator('b');
    assert.equal(await catalogCount.innerText(),'430');
    await page.screenshot({path:path.join(output,'offline-project-open.png'),animations:'disabled'});
    await assert.rejects(page.evaluate(x=>fetch(x),url+'network-proof'),/Failed to fetch/);
    await button(page,'5 · Network').click();
    await page.locator('[data-engineering-state]').getByText('unresolved',{exact:true}).waitFor();
    await button(page,'Open recommended capture').click();
    const capture=page.locator('[data-form="checklist-capture"]');
    await capture.waitFor();
    const fields={x:'500060',y:'4000000',z:'97.1',sigmaZ:'0.02',sigmaXY:'0.03',sourceClass:'SIMULATED',
      evidenceRef:'Synthetic bounded follow-up invert',method:'TOTAL_STATION'};
    for(const [name,value] of Object.entries(fields)){
      const field=capture.locator('[name="'+name+'"]');
      if(await field.evaluate(el=>el.tagName)==='SELECT')await field.selectOption(value);
      else await field.fill(value);
    }
    const source=capture.locator('[name="sourceFrameChoice"]');
    const frameValue=await source.locator('option').evaluateAll((items,id)=>items.find(o=>o.value.includes(id))?.value,frame.id);
    await source.selectOption(frameValue);
    await media(page,capture,'offline-checklist-capture.png');
    await capture.locator('button[type="submit"]').click();
    await page.getByText('Observation captured. Document its independent bound if available.',{exact:true}).waitFor();
    const captured=(await storage(page)).points.find(p=>p.assetId==='B'&&p.pointDefinition==='PIPE_INVERT');
    assert.equal(captured.normalized.z,97.1);
    const domain=page.locator('[data-form="engineering-bound"]');
    await page.getByText('Document an observation bound',{exact:true}).click();
    await domain.getByLabel('Observation for bound').selectOption(captured.observationId);
    for(const [axis,value] of [['X','500060'],['Y','4000000'],['Z','97.1']]){
      await domain.getByLabel(axis+' lower (m)').fill(value);
      await domain.getByLabel(axis+' upper (m)').fill(value);
    }
    await domain.getByLabel('Bound author').fill('Analytical fixture steward');
    await domain.getByLabel('Bound source and assumptions').fill('Synthetic exact reference for offline test');
    await button(page,'Record bounded domain').click();
    await page.locator('[data-engineering-state]').getByText('inferred unique within model',{exact:true}).waitFor();
    await button(page,'Freeze engineering assessment').click();
    const complete=await storage(page);
    assert.deepEqual(complete.engineeringAssessments[0],JSON.parse(JSON.stringify(project.engineeringAssessments[0])));
    await media(page,page.locator('[data-engineering-panel]'),'offline-inference.png');
    await button(page,'3 · Field Survey Checklist').click();
    await page.locator('[data-measurement-panel]').waitFor();

    async function calculateGeometry(straight){
      await button(page,'6 · Geometry & Depth').click();
      const input=page.locator('[data-form="geometry"]');
      await input.locator('[name="candidateId"]').selectOption(candidate);
      await input.locator('[name="scenario"]').selectOption(straight?'straight':'');
      await input.locator('[name="surfaceMode"]').selectOption('LINEAR_PROFILE');
      await input.locator('[name="surfaceDoc"]').fill('Synthetic declared surface profile');
      await input.locator('[name="sampleIds"]').fill('["GROUND-A","GROUND-C"]');
      await button(page,'Calculate Geometry').click();
      for(const id of ['plan','profile','three-d'])await page.locator('#app [data-geometry="'+id+'"]').waitFor();
    }
    await calculateGeometry(true);
    await button(page,'Rotate left').click();
    assert.match(await page.locator('[data-geometry="three-d"]').textContent(),/rotation 5°/);
    await media(page,page.locator('[data-geometry="three-d"]'),'offline-3d.png');
    await button(page,'7 · Deliverables').click();
    const panel=page.locator('[data-deliverables]');
    await media(page,panel,'offline-exports.png');
    const files=[];
    for(const [label,extension] of [['Export JSON','.json'],['Download Versioned Backup','_backup.json'],['Assets CSV','_assets.csv'],
      ['Openings CSV','_openings.csv'],['Observations CSV','_observations.csv'],['Connections CSV','_connections.csv'],
      ['GeoJSON','.geojson'],['KML','.kml'],['Plan and 3D DXF','_plan.dxf'],['Profile DXF','_profile.dxf']]){
      const file=await download(label);
      assert.ok(file.name.endsWith(extension)&&file.data.length>20);
      files.push(file);
    }
    assert.deepEqual(JSON.parse(files[0].data),complete);
    assert.deepEqual(JSON.parse(files[1].data).project,complete);
    assert.equal(JSON.parse(files[6].data).type,'FeatureCollection');
    assert.match(files[5].data.toString(),/CONDITIONAL_INFERENCES/);

    await page.evaluate(()=>{window.print=()=>{document.body.dataset.printOpened='true';};});
    await button(page,'Print Plan and Profile').click();
    assert.equal(await page.locator('body').getAttribute('data-print-opened'),'true');
    const sheet=page.locator('#engineering-print');
    await page.emulateMedia({media:'print'});
    await sheet.waitFor();
    assert.match(await sheet.innerText(),/conditional inferences/);
    assert.match(await sheet.innerText(),/Observed points · calculated levels and surface · dashed conditional geometry · unresolved gaps/);
    assert.ok(await sheet.locator('.geo-hypothesis.geo-invert').count()>0);
    const pdf=await page.pdf({path:path.join(output,'engineering-plan-profile.pdf'),preferCSSPageSize:true,printBackground:true});
    assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
    await page.screenshot({path:path.join(output,'engineering-print-preview.png'),animations:'disabled'});
    await page.emulateMedia({media:'screen'});
    await calculateGeometry(false);
    await button(page,'7 · Deliverables').click();
    await button(page,'Print Plan and Profile').click();
    await page.emulateMedia({media:'print'});
    assert.equal(await sheet.locator('.geo-hypothesis.geo-invert').count(),0);
    assert.match(await sheet.innerText(),/alignment scenario · unresolved/);
    await page.emulateMedia({media:'screen'});
    console.log('PASS AT08-07 engineering print PDF shows separate observed, calculated, conditional and unresolved geometry');
    console.log('PASS AT08-08 offline project, adaptive checklist, capture, inference, next measurement, geometry and ten downloads');

    for(const data of ['{"schema":',JSON.stringify({schema:'subterra-project-backup/2'}),
      JSON.stringify({...JSON.parse(files[1].data),projectSha256:'invalid'})]){
      await page.locator('#notification').evaluate(el=>{el.hidden=true;});
      await page.locator('#importProject').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(data)});
      await page.locator('#notification').filter({hasText:/JSON|schema|integrity/}).waitFor();
      assert.deepEqual(await storage(page),complete);
    }
    await page.locator('#importProject').setInputFiles({name:'valid-backup.json',mimeType:'application/json',buffer:files[1].data});
    await page.getByText('SUBTERRA v2 project imported',{exact:true}).waitFor();
    assert.deepEqual(await storage(page),complete);
    console.log('PASS AT08-10 invalid and tampered imports preserve the active project; valid backup restores offline');
    const bytesBeforeRestart=await storageBytes(page);

    await context.close();
    context=null;
    context=await chromium.launchPersistentContext(profile,launch);
    await context.setOffline(true);
    page=context.pages()[0];
    watch(page);
    await page.goto(url);
    await page.getByRole('heading',{name:project.name,exact:true}).waitFor();
    await page.getByText('External basemap unavailable',{exact:false}).waitFor();
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    assert.equal(await storageBytes(page),bytesBeforeRestart);
    await button(page,'5 · Network').click();
    await page.locator('[data-engineering-state]').getByText('inferred unique within model',{exact:true}).waitFor();
    await media(page,page.locator('[data-engineering-panel]'),'offline-restart.png');
    console.log('PASS AT08-09 full Chromium relaunch offline retains observation, project bytes and inference snapshots');

    await context.setOffline(false);
    networkClosed=false;
    async function updateState(){
      return page.evaluate(async()=>{
        const registration=await navigator.serviceWorker.getRegistration();
        return new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(Error('Service worker update did not reach a terminal install state')),15000);
          const inspect=()=>{
            const worker=registration.installing??registration.waiting;
            if(!worker)return;
            const check=()=>{
              if(['installed','redundant'].includes(worker.state)){
                clearTimeout(timeout);
                resolve(worker.state);
              }
            };
            worker.addEventListener('statechange',check);
            check();
          };
          registration.addEventListener('updatefound',inspect);
          registration.update().then(inspect,reject);
        });
      });
    }
    workerRelease='task08.failed-test';
    rejectInstallAsset=true;
    assert.equal(await updateState(),'redundant');
    assert.ok((await page.evaluate(()=>caches.keys())).some(name=>name.endsWith(shellRelease)));
    assert.deepEqual(await storage(page),complete);
    workerRelease='task08.successful-test';
    rejectInstallAsset=false;
    assert.equal(await updateState(),'installed');
    assert.ok(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting));
    assert.deepEqual(await storage(page),complete);
    await context.close();
    context=null;
    networkClosed=true;
    context=await chromium.launchPersistentContext(profile,launch);
    await context.setOffline(true);
    page=context.pages()[0];
    watch(page);
    await page.goto(url);
    await page.getByRole('heading',{name:project.name,exact:true}).waitFor();
    await page.waitForFunction(async old=> (await caches.keys()).every(name=>!name.endsWith(old)),shellRelease);
    assert.ok((await page.evaluate(()=>caches.keys())).some(name=>name.endsWith('task08.successful-test')));
    assert.equal(await storageBytes(page),bytesBeforeRestart);
    assert.deepEqual(failures,[]);
    await fs.writeFile(path.join(output,'offline-validation.json'),JSON.stringify({browser:browserVersion,engine:engineVersion,
      offlineBrowserContext:true,serverDisconnected:true,downloadCount:files.length,captureId:captured.observationId,
      restart:'FULL_CHROMIUM_RELAUNCH_SAME_PROFILE',snapshotCount:complete.engineeringAssessments.length,
      invalidImportsRejected:3,failedUpdatePreservedProject:true,activatedUpdatePreservedProject:true,
      printPdfBytes:pdf.length,pageErrors:failures},null,2)+'\n');
    console.log('PASS AT08-09 failed shell update rolls back, successful update activates on close and preserves the project offline');
  }finally{
    if(context)await context.close();
    await new Promise(resolve=>server.close(resolve));
    await fs.rm(profile,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
