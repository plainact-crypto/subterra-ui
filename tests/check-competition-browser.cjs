'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

const root=path.resolve(__dirname,'..'),mount='/subterra-competition/';
const outcome=process.env.SUBTERRA_COMPETITION_ARTIFACTS??'/tmp/subterra-competition-browser';
const jsonMime='application/json';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':jsonMime};
const launch={executablePath:process.env.SUBTERRA_CHROMIUM_PATH,args:['--no-sandbox']};
const KEY='subterra_v2_survey_first', previous=KEY+'_previous';
const title='Ridgeway Gravity Sewer';
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const bytes=(page,name=KEY)=>page.evaluate(key=>localStorage.getItem(key),name);
const overview=page=>page.locator('[data-competition-overview]');
const screenshot=(page,name,fullPage=false)=>page.screenshot({path:path.join(outcome,name),animations:'disabled',fullPage});
const loadStage=async(page,round)=>{
  await overview(page).waitFor();
  assert.equal(await overview(page).getAttribute('data-stage'),String(round));
  assert.equal(await page.locator('[data-demo-manhole]').count(),15);
};
async function main(){
  await fs.mkdir(outcome,{recursive:true});
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'subterra-competition-'));
  let disconnected=false, session, browser;
  const requests=[], errors=[];
  const server=http.createServer(async(req,res)=>{
    const {pathname}=new URL(req.url,'http://localhost');
    requests.push(pathname);
    if(disconnected){req.socket.destroy();return;}
    const file=pathname.startsWith(mount)?path.resolve(root,pathname.slice(mount.length)||'index.html'):'';
    if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
    try{const data=await fs.readFile(file);
      res.writeHead(200,{'Content-Type':types[path.extname(file)]??'text/plain','Cache-Control':'no-store'}).end(data);
    }catch{res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+mount;
  const watch=page=>page.on('pageerror',e=>errors.push(e.message));
  const start=async options=>chromium.launchPersistentContext(profile,{...launch,acceptDownloads:true,...options});
  try{
    session=await start({viewport:{width:1440,height:1000}});
    let page=session.pages()[0];
    watch(page);
    await page.goto(url);
    await page.getByRole('heading',{name:title,exact:true}).waitFor();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await loadStage(page,3);
    assert.equal(await bytes(page),null,'The fresh demo must not become a local field project');
    assert.equal(await page.locator('.demo-edge-inferred').count(),5);
    assert.equal(await page.locator('.demo-edge-unresolved').count(),2);
    await screenshot(page,'desktop-completed-demo.png',true);
    await button(page,'Replay Survey Rounds').click();
    await page.locator('[data-competition-overview][data-stage="0"]').waitFor();
    assert.equal(await page.locator('.demo-edge').count(),0);
    for(const [round,lines] of [[1,0],[2,4],[3,5]]){
      await page.locator('.demo-rounds [data-index="'+round+'"]').click();
      await page.locator('[data-competition-overview][data-stage="'+round+'"]').waitFor();
      await loadStage(page,round);
      assert.equal(await page.locator('.demo-edge-inferred').count(),lines);
    }
    await button(page,'Inspect Network & Candidates').click();
    await page.locator('[data-engineering-panel]').waitFor();
    assert.equal(await page.getByText('inferred unique within model',{exact:true}).count(),5);
    assert.equal(await page.locator('[data-engineering-scope="downstream"] [data-engineering-state]').getByText('unresolved',{exact:true}).count(),1);
    await button(page,'Open recommended capture').click();
    await page.locator('[data-form="checklist-capture"]').waitFor();
    assert.equal(await bytes(page),null,'A guided capture must stay in the preview');
    page.once('dialog',dialog=>dialog.accept());
    await button(page,'Complete Engineering Demo').click();
    await loadStage(page,3);
    await button(page,'Explore 3D & Profile').click();
    const geometry=page.locator('.geometry-result');
    await geometry.locator('[data-geometry="three-d"]').waitFor();
    await geometry.locator('[data-geometry="profile"]').waitFor();
    await button(page,'Rotate left').click();
    assert.match(await geometry.locator('[data-geometry="three-d"]').textContent(),/rotation 5°/);
    await button(page,'7 · Deliverables').click();
    for(const [name,extension] of [['Export JSON','.json'],['Observations CSV','_observations.csv'],['GeoJSON','.geojson'],
      ['KML','.kml'],['Plan and 3D DXF','_plan.dxf'],['Profile DXF','_profile.dxf']]){
      const downloaded=page.waitForEvent('download');
      await button(page,name).click();
      const result=await downloaded;
      assert.ok(result.suggestedFilename().endsWith(extension));
      const contents=await fs.readFile(await result.path());
      assert.ok(contents.length>100);
      if(name==='Export JSON')assert.equal(JSON.parse(contents).rounds.length,4);
      if(name==='GeoJSON')assert.equal(JSON.parse(contents).type,'FeatureCollection');
    }
    await page.evaluate(()=>{window.print=()=>{};});
    await button(page,'Print Plan and Profile').click();
    await page.emulateMedia({media:'print'});
    assert.match(await page.locator('.engineering-sheet').innerText(),/conditional inferences/);
    await page.pdf({path:path.join(outcome,'ridgeway-plan-and-profile.pdf'),preferCSSPageSize:true,printBackground:true});
    await page.emulateMedia({media:'screen'});
    assert.ok(requests.every(path=>!path.includes('competition-reference')&&!path.includes('HOLDOUT')), 'Reference layers cannot feed the default demo');
    assert.equal(await bytes(page),null);

    await session.close();
    session=null;
    disconnected=true;
    session=await start({viewport:{width:412,height:915},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    await session.setOffline(true);
    page=session.pages()[0];watch(page);
    await page.goto(url);
    await loadStage(page,3);
    assert.match(await page.getByRole('status').first().innerText(),/External basemap unavailable/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await screenshot(page,'mobile-offline-completed-demo.png',true);
    await button(page,'NCSF 87-Manhole Demo').click();
    await button(page,'View All 87 Manholes').waitFor();
    await button(page,'View All 87 Manholes').click();
    assert.equal(await page.locator('.plan-svg circle').count(),87);
    assert.equal(JSON.parse(await bytes(page)).survey.frames[0].horizontalCrs,'EPSG:32617');
    await session.close();
    session=null;
    disconnected=false;

    browser=await chromium.launch(launch);
    const guards=await browser.newContext();
    const legacy=JSON.parse(await fs.readFile(path.join(root,'data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json'),'utf8')).stages[3].project;
    const real=await guards.newPage();watch(real);
    await real.goto(url);
    await loadStage(real,3);
    const original=await real.evaluate(()=>{
      const frame={id:'LOCAL-OWNER',version:'1',horizontalCrs:'LOCAL_METRIC',horizontalDatum:'SURVEY-ORIGIN',horizontalUnit:'m',
        verticalKind:'LOCAL_BENCHMARK',verticalReference:'BM-1',verticalUnit:'m',axes:'EAST_NORTH_UP',northReference:'LOCAL_NORTH',
        surveyControlId:'OWNER-CONTROL'};
      const project=window.SubterraV2.project({name:'Existing saved field project',targetXY:.03,targetZ:.02,frame});
      localStorage.setItem(window.SubterraProjectStorage.KEY,JSON.stringify(project));
      localStorage.setItem(window.SubterraProjectStorage.RECOVERY,JSON.stringify({...project,name:'Earlier recovery copy'}));
      return JSON.stringify(project);
    });
    await real.reload();
    await real.getByRole('heading',{name:'Existing saved field project',exact:true}).waitFor();
    const recovery=await bytes(real,previous);
    await button(real,'Complete Engineering Demo').click();
    await loadStage(real,3);
    assert.equal(await bytes(real),original);
    assert.equal(await bytes(real,previous),recovery);
    await button(real,'Return to Local Project').click();
    await real.getByRole('heading',{name:'Existing saved field project',exact:true}).waitFor();
    const decline=()=>real.waitForEvent('dialog').then(dialog=>dialog.dismiss());
    await Promise.all([decline(),button(real,'NCSF 87-Manhole Demo').click()]);
    await real.getByRole('heading',{name:'Existing saved field project',exact:true}).waitFor();
    assert.equal(await bytes(real),original);
    assert.equal(await bytes(real,previous),recovery);
    await button(real,'Start Real Project').click();
    const form=real.locator('[data-form="create"]');
    await form.waitFor();
    for(const [name,value] of Object.entries({name:'Replacement would require confirmation',crs:'LOCAL_METRIC',frameId:'B',
      horizontalDatum:'LOCAL-ORIGIN',verticalDatum:'BM-1',surveyControlId:'B-CONTROL'}))
      await form.locator('[name="'+name+'"]').fill(value);
    await Promise.all([decline(),button(real,'Create Field Survey Project').click()]);
    assert.equal(await bytes(real),original);
    await button(real,'Return to Current Workspace').click();
    await real.getByRole('heading',{name:'Existing saved field project',exact:true}).waitFor();

    for(const edited of [false,true]){
      const context=await browser.newContext(),p=await context.newPage();watch(p);
      const saved=JSON.stringify(edited?{...legacy,name:'Edited legacy NCSF survey'}:legacy);
      await p.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:KEY,value:saved});
      await p.goto(url);
      await button(p,'View All 87 Manholes').waitFor();
      if(edited){
        await p.getByText(/unframed NCSF copy contains edits/).waitFor();
        assert.equal(await p.locator('.plan-svg').count(),0);
        p.once('dialog',dialog=>dialog.accept());
        await button(p,'NCSF 87-Manhole Demo').click();
        await p.locator('.plan-svg').waitFor();
        assert.equal(await bytes(p,previous),saved);
      }else{
        await p.getByText(/Opened the unmodified NCSF round/).waitFor();
        assert.equal(await bytes(p),saved,'Frame repair must preserve the original saved bytes');
      }
      await button(p,'View All 87 Manholes').click();
      assert.equal(await p.locator('.plan-svg circle').count(),87);
      await context.close();
    }
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(outcome,'competition-browser-verification.json'),JSON.stringify({
      browser:browser.version(),defaultRound:3,manholes:15,conditionalMatches:5,modelExclusions:5,unresolvedScopes:1,
      roundsReplayed:[0,1,2,3],offlineRelaunch:true,offlineNcsfManholes:87,protectedLocalProject:true,
      legacyRepairPreservedOriginal:true,editedNcsfRequiresConfirmation:true,referenceRequestedBeforeAssessment:false,pageErrors:errors
    },null,2)+'\n');
    console.log('PASS competition demo fresh start, four rounds, candidate inspection, guided capture, 3D, profile, exports and PDF');
    console.log('PASS desktop and mobile offline restarts, pinned NCSF repair, and local project protection');
  }finally{
    if(session)await session.close();
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
    await fs.rm(profile,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
