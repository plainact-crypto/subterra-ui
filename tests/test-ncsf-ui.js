/* NCSF browser-workflow smoke test against the REAL 4-stage JSON fixture. */
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const bundlePath="data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json";
const catalog=read("data/field-catalog-v2.json");
const holdoutPath="data/demo/NCSF_103_Historical_Pipes_HOLDOUT.json";
const requests=[];
const page={innerHTML:""},notification={hidden:true,textContent:""};
const handlers={},memory={};
const window={location:{search:"?demo=ncsf&v=2.1"},confirm:()=>true,prompt:()=>"Accepted simulated demonstration"};
const document={
 getElementById:(id)=>id==="app"?page:notification,
 addEventListener:(type,callback)=>handlers[type]=callback,
 createElement:()=>({click(){}})
};
const localStorage={
 getItem:key=>memory[key]??null,
 setItem:(key,val)=>memory[key]=val,
 removeItem:key=>delete memory[key]
};
const fetch=async url=>{
 requests.push(url);
 return {ok:true,json:async()=>catalog,text:async()=>{
  const file=url.split("?")[0];
  assert.ok([bundlePath,holdoutPath,"data/field-catalog-v2.json"].includes(file));
  return fs.readFileSync(path.join(root,file),"utf8");
 }};
};
const FormData=class{constructor(form){this.items=Object.entries(form.values||{});}entries(){return this.items;}};
const Blob=class{};
const URL={createObjectURL:()=>"#",revokeObjectURL:()=>{}};
new Function("window",fs.readFileSync(path.join(root,"v2-integrity.js"),"utf8"))(window);
new Function("window",fs.readFileSync(path.join(root,"v2-survey.js"),"utf8"))(window);
new Function("window",fs.readFileSync(path.join(root,"v2-network.js"),"utf8"))(window);
const code=fs.readFileSync(path.join(root,"v2-engine.js"),"utf8");
new Function("window",code)(window);
new Function("window",fs.readFileSync(path.join(root,"v2-checklist.js"),"utf8"))(window);
new Function("window",fs.readFileSync(path.join(root,"v2-project-storage.js"),"utf8"))(window);
const app=fs.readFileSync(path.join(root,"v2-app.js"),"utf8");
new Function("window","document","localStorage","fetch","FormData","Blob","URL","setTimeout",app)
 (window,document,localStorage,fetch,FormData,Blob,URL,setTimeout);
const tick=async()=>{await new Promise(resolve=>setTimeout(resolve,0));await new Promise(resolve=>setTimeout(resolve,0));};
const project=()=>JSON.parse(memory.subterra_v2_survey_first||"null");
const click=(action,additional={})=>{
 const attrs={action,...additional},target={dataset:attrs};
 handlers.click({target:{closest:()=>target}});
};
const tab=name=>handlers.click({target:{closest:()=>({dataset:{tab:name}})}});
(async()=>{
 await tick();
 assert.equal(project()?.demo?.stage,0,"Direct deep link must open Round 00");
 assert.equal(project().manholes.length,87);
 assert.ok(page.innerHTML.includes("SIMULATED — NOT A REAL FIELD SURVEY"));
 assert.ok(page.innerHTML.includes("14.0"));
 assert.ok(page.innerHTML.includes("Run Next Simulated Survey Round"));
 for(const [i,expected] of [[1,49],[2,66],[3,66]]){
  click("demo-next");await tick();
  assert.equal(project()?.demo.stage,i);
  assert.equal(window.SubterraV2.assess(project()).score,expected);
  assert.ok(page.innerHTML.includes(expected.toFixed(1)));
 }
 assert.ok(page.innerHTML.includes("All 4 demonstration rounds completed"));
 click("map-scope");
 assert.ok(page.innerHTML.includes("Zoom to Pipe 56"));
 tab("rounds");
 assert.ok(page.innerHTML.includes("Replay the four simulated rounds"));
 assert.ok(page.innerHTML.includes("Compare with held-out GIS Pipe 56"));
 assert.equal(requests.filter(url=>url.includes("HOLDOUT")).length,0);
 const before=project();
 click("historic-compare");await tick();
 assert.deepEqual(project(),before);
 assert.equal(requests.filter(url=>url.includes("HOLDOUT")).length,1);
 assert.ok(page.innerHTML.includes("HISTORICAL RECORD / NOT GROUND TRUTH"));
 assert.ok(page.innerHTML.includes("2004 recorded GIS centerline length"));
 const form={dataset:{form:"pair"},values:{from:"NCSF-MH-1",to:"NCSF-MH-45"}};
 handlers.submit({target:{closest:()=>form},preventDefault(){}});
 assert.ok(!page.innerHTML.includes("Compare with held-out GIS Pipe 56"));
 assert.ok(!page.innerHTML.includes("HISTORICAL RECORD / NOT GROUND TRUTH"));
 click("historic-compare");await tick();
 assert.equal(requests.filter(url=>url.includes("HOLDOUT")).length,1);
 console.log("PASS AT-00A-11 — sector switch clears comparison and blocks holdout access");
 click("demo-stage",{index:"1"});await tick();
 assert.equal(project().demo.stage,1);
 assert.ok(!page.innerHTML.includes("HISTORICAL RECORD / NOT GROUND TRUTH"));
 click("accept");
 assert.equal(project().accepted?.status,"USER_ACCEPTED_WITH_UNRESOLVED_RISK");
 console.log("NCSF UI validated: deep link, real 87-MH fixture, 14→49→66→66 live round buttons, 87-site zoom, deferred holdout comparison, replay and acceptance.");
})().catch(error=>{console.error(error);process.exitCode=1;});
