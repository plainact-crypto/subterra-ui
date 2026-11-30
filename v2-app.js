/* SUBTERRA v2 browser survey workspace. */
(() => {
  "use strict";
  const E=window.SubterraV2,I=window.SubterraIntegrity,S=window.SubterraSurvey,N=window.SubterraNetwork,C=window.SubterraChecklist,
    Storage=window.SubterraProjectStorage,D=window.SubterraDeliverables,Competition=window.SubterraCompetitionDemo;
  const NCSF={
    projectId:"NCSF-87-MH-PIPE56-SIM-V21",pair:["NCSF-MH-42","NCSF-MH-45"],stage:3,
    bundleHash:"eb5dbdccd7f5ed6947c8b38f9ed8832e6d3df8b21622ad9b817b78e4596470fc",
    holdoutHash:"0b126d0b6c6e9c024e4ced7f7ae24c9d1391995a7acfaf17228450f4fcf306ab"
  };
  const el=document.getElementById("app");
  const state={p:null,catalog:null,checklistMode:"focused",checklistOpen:null,tab:"survey",filter:"",section:"ALL",lastError:null,mapScope:"sector",demoBundle:null,historicalComparison:null,network:null,candidateId:null,networkLimits:{},
    geometry:null,geometryConfig:null,geometryForm:{},geometrySnapshotId:null,geometryYaw:35,geometryTilt:24,
    uncertainty:null,uncertaintyDraft:null,measurementPlan:null,engineeringArchive:null,engineeringCache:null,engineeringCapture:null,
    competition:null,formOpen:false,storedBytes:null,storageRecovery:false,storageDirty:false,offlineState:"Preparing offline workspace"};
  const safe=s=>String(s??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const n=(v,d=2)=>Number.isFinite(v)?Number(v).toFixed(d):"—";
  const color=score=>{
    const t=Math.min(1,Math.max(0,(score??0)/100));
    const a=[159,176,193],b=[27,71,151];
    return "rgb("+a.map((x,i)=>Math.round(x+(b[i]-x)*t)).join(",")+")";
  };
  const dataForm=(name,content,label)=>'<form data-form="'+name+'" class="form-panel">'+content+'<button class="btn btn-primary" type="submit">'+label+'</button></form>';
  const field=(label,input)=>'<label class="form-field"><span>'+label+'</span>'+input+'</label>';
  const txt=(name,placeholder="",req=true,value="")=>'<input name="'+name+'" type="text" placeholder="'+safe(placeholder)+'" value="'+safe(value)+'" '+(req?"required":"")+'/>';
  const number=(name,placeholder="",req=true,step="any",value="")=>'<input name="'+name+'" type="number" step="'+step+'" placeholder="'+placeholder+'" value="'+safe(value)+'" '+(req?"required":"")+'/>';
  const select=(name,opts,extra="",selected)=>'<select name="'+name+'" '+extra+'>'+opts.map(([v,l])=>
    '<option value="'+safe(v)+'"'+(v===selected?' selected':'')+'>'+safe(l)+'</option>').join("")+'</select>';
  const sourceField=()=>field("Evidence source class",select("sourceClass",[["","Choose classification"],...I.SOURCE_CLASSES.map(c=>[c,c.replaceAll("_"," ")])],"required"));
  const demoStage=p=>Number.isInteger(p.demo?.stage)&&p.demo.stage>=0&&p.demo.stage<=3?p.demo.stage:null;
  const PROJECT_FILE_LIMIT=64*1024*1024;
  function fieldStatus(){
    const bar=document.getElementById("field-status");
    const online=window.navigator?.onLine!==false;
    const status=[online?state.offlineState:"Offline · External basemap unavailable · Survey plan available"];
    if(!online&&state.offlineState!=="Offline workspace ready")status.push(state.offlineState);
    if(state.storageRecovery)status.push(state.p?"Previous project open for recovery":"Stored project requires recovery");
    if(state.storageDirty)status.push("Changes unsaved · Download a backup before leaving");
    bar.textContent=status.join(" · ");
    bar.hidden=false;
  }
  function offlineWorkspace(){
    const service=window.navigator?.serviceWorker;
    if(!service){state.offlineState="Offline workspace requires a secure origin or localhost";fieldStatus();return;}
    if(service.controller)state.offlineState="Offline workspace ready";
    fieldStatus();
    service.addEventListener("controllerchange",()=>{
      state.offlineState="Offline workspace ready";fieldStatus();
    });
    service.register("v2-field-worker.js").then(registration=>{
      const ready=()=>{
        if(registration.waiting)state.offlineState="Offline update ready · Close this app’s tabs to activate it";
        else if(service.controller)state.offlineState="Offline workspace ready";
        fieldStatus();
      };
      const observe=worker=>worker?.addEventListener("statechange",()=>{
        if(worker.state==="redundant"&&!service.controller){
          state.offlineState="Offline setup incomplete · Reopen online to retry";fieldStatus();
        }else ready();
      });
      registration.addEventListener("updatefound",()=>observe(registration.installing));
      observe(registration.installing);
      ready();
    }).catch(()=>{if(!service.controller)state.offlineState="Offline setup incomplete · Reopen online to retry";fieldStatus();});
  }
  window.addEventListener?.("online",fieldStatus);
  window.addEventListener?.("offline",fieldStatus);
  window.addEventListener?.("beforeunload",event=>{
    if(state.storageDirty){event.preventDefault();event.returnValue="";}
  });
  function notify(message){
    state.lastError=String(message||"");const p=document.getElementById("notification");
    if(p){p.textContent=state.lastError;p.hidden=false;}
  }
  function update(p,message,snapshot=null,uncertaintySnapshot=null,replacement=false){
    let storageError=null;
    if(!state.competition||replacement)try{
      state.storedBytes=Storage.write(localStorage,state.storedBytes,p,
        {checkpoint:replacement||!!state.p&&state.p.id!==p.id,preserveActive:!state.storageRecovery});
      state.storageDirty=false;
      state.storageRecovery=false;
    }catch(error){
      if(replacement)throw Error("The project was not replaced. "+error.message);
      storageError=error;
      state.storageDirty=true;
    }
    if(replacement){state.competition=null;state.formOpen=false;}
    if(state.p?.id!==p.id){state.networkLimits={};state.candidateId=null;state.geometryForm={};state.checklistOpen=null;state.checklistMode="focused";
      state.uncertaintyDraft=null;state.measurementPlan=null;state.engineeringArchive=null;state.engineeringCapture=null;}
    state.p=p;
    state.network=null;state.engineeringCache=null;
    if(!uncertaintySnapshot){state.geometry=snapshot?.result??null;state.geometryConfig=null;state.geometrySnapshotId=snapshot?.id??null;}
    state.uncertainty=uncertaintySnapshot?{config:uncertaintySnapshot.config,result:uncertaintySnapshot.result,archiveId:uncertaintySnapshot.id}:null;
    state.historicalComparison=null;
    render();fieldStatus();
    if(storageError)notify("Browser storage could not retain this update. Export the project before leaving this session. "+storageError.message);
    else if(message)notify(message);
  }
  const allVisible=p=>p?.manholes?.length||0;
  async function simulationBundle(){
    if(state.demoBundle)return state.demoBundle;
    const res=await fetch("data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json?v=2.1",{cache:"no-store"});
    if(!res.ok)throw Error("Cannot fetch NCSF simulation: HTTP "+res.status);
    const text=await res.text();
    if(I.hashText(text)!==NCSF.bundleHash)throw Error("NCSF simulation package digest differs from the frozen release");
    const bundle=JSON.parse(text);
    if(bundle.schema!=="subterra-ncsf-multiround-simulation/v1"||
       bundle.mode!=="SIMULATED_DEMO_ONLY"||
       !Array.isArray(bundle.stages)||bundle.stages.length!==4||
       bundle.stages[0].project.manholes.length!==87)
       throw Error("Unexpected NCSF simulation package");
    state.demoBundle={...bundle,originalText:text};
    return state.demoBundle;
  }
  const isNcsf=p=>p?.id===NCSF.projectId&&p.demo?.scenarioId==="NCSF-87-MH-PIPE56-R00-R03"&&p.demo.synthetic===true&&demoStage(p)!==null;
  async function loadSimulationStage(index,askBeforeReplace=false){
    const before=state.p,bundle=await simulationBundle();
    if(before!==state.p)throw Error("The active project changed while loading the NCSF demo.");
    if(!Number.isInteger(index)||index<0||index>=bundle.stages.length)throw Error("Invalid simulation round");
    if(state.storageDirty)throw Error("Export the unsaved project and reload before replacing it.");
    if(askBeforeReplace&&(state.storedBytes!==null||state.storageRecovery||before&&!state.competition)){
      if(!window.confirm("Open the NCSF simulation in place of the active local project? A valid saved project is retained as the previous copy."))return;
    }else if(isNcsf(before)&&!state.competition){
      const expected=E.importSimulationStage(bundle.originalText,demoStage(before));
      if(I.hash(before)!==I.hash(expected)&&!window.confirm("Replay replaces edits made to this NCSF round. Continue?"))return;
    }else if(state.competition&&before!==state.competition.baseline&&
      !window.confirm("Leave the competition demo and discard its unsaved edits?"))return;
    const project=E.importSimulationStage(bundle.originalText,index);
    if(!isNcsf(project))throw Error("Not a valid synthetic NCSF scenario");
    state.mapScope="sector";state.historicalComparison=null;
    state.tab=index===0?"survey":index===3?"rounds":"verify";
    update(project,"SIMULATION ONLY — "+bundle.stages[index].id+" loaded. "+bundle.stages[index].title+". No new site measurements exist.",null,null,true);
  }
  async function repairPinnedNcsf(){
    const before=state.p,index=demoStage(before);
    if(!isNcsf(before)||S.summary(before).frame)return;
    const bundle=await simulationBundle();
    const legacy=Storage.restore(JSON.stringify(bundle.stages[index].project));
    if(I.hash(before)!==I.hash(legacy)){
      state.lastError="This unframed NCSF copy contains edits. Export it to keep those edits, or confirm replacement with the pinned NCSF round.";
      return;
    }
    // The unmodified legacy stage has a pinned importer. Keep the old disk bytes until an explicit save.
    state.p=E.importSimulationStage(bundle.originalText,index);
    state.lastError="Opened the unmodified NCSF round in its pinned simulated survey frame.";
  }
  function clearCompetitionInspection(){
    state.network=null;state.engineeringCache=null;state.candidateId=null;state.geometry=null;state.geometryConfig=null;
    state.geometryForm={};state.geometrySnapshotId=null;state.historicalComparison=null;state.engineeringArchive=null;
    state.uncertainty=null;state.uncertaintyDraft=null;state.measurementPlan=null;
    state.checklistMode="focused";state.checklistOpen=null;state.engineeringCapture=null;
  }
  async function openCompetition(index,tab="competition"){
    const before=state.p,current=state.competition;
    if(state.storageDirty)throw Error("Export unsaved changes before opening the competition demo.");
    if(current&&before!==current.baseline&&!window.confirm("Switching this demo round discards edits made during the preview. Continue?"))return;
    const bundle=await Competition.load();
    if(before!==state.p||current!==state.competition)throw Error("The active view changed while loading the demo.");
    const project=Competition.project(bundle,index);
    state.competition={bundle,baseline:project,local:current?current.local:before,index,
      returnTab:current?current.returnTab:state.tab,returnLimits:current?current.returnLimits:state.networkLimits};
    clearCompetitionInspection();
    state.p=project;state.tab=tab;state.networkLimits=bundle.search;state.mapScope="site";state.formOpen=false;
    render();fieldStatus();
  }
  function returnFromCompetition(){
    const preview=state.competition;
    if(!preview)return;
    if(state.p!==preview.baseline&&!window.confirm("Return to the local workspace and discard edits in the demo preview?"))return;
    clearCompetitionInspection();
    state.p=preview.local;state.competition=null;state.tab=preview.returnTab;state.networkLimits=preview.returnLimits;
    state.mapScope="sector";state.formOpen=false;
    render();fieldStatus();
  }
  function exploreCompetitionGeometry(){
    const network=reportNetwork(state.p);
    const selected=Competition.review(network,engineeringResult(state.p,network)).focus;
    if(!selected)return;
    const config={candidateId:selected.id,reference:"INTERNAL_INVERT",straight:true,search:state.networkLimits};
    const ground=["RIM-GROUND-MH-07-OUT","RIM-GROUND-MH-09-W"];
    if(selected.from.assetId==="MH-07"&&selected.to.assetId==="MH-09"&&ground.every(id=>
      state.p.points.some(p=>p.observationId===id&&p.normalized)))
      config.surface={mode:"LINEAR_PROFILE",documentationRef:"Ridgeway synthetic ground survey · linear profile scenario",sampleIds:ground};
    state.geometry=E.assessGeometry(state.p,config);state.geometryConfig=config;state.geometrySnapshotId=null;
    state.geometryForm={candidateId:config.candidateId,reference:config.reference,scenario:"straight",
      ...(config.surface?{surfaceMode:config.surface.mode,sampleIds:JSON.stringify(ground),surfaceDoc:config.surface.documentationRef}:{})};
  }
  function openCompetitionNetwork(){
    const network=reportNetwork(state.p);
    const review=Competition.review(network,engineeringResult(state.p,network));
    state.candidateId=(review.focus??review.unresolved[0])?.id??null;
    state.tab="network";render();
  }
  function isPipe56Sector(p){
    return p?.id===NCSF.projectId&&p.demo?.synthetic===true&&demoStage(p)===NCSF.stage&&
      E.activeSector(p)===I.sectorId(NCSF.projectId,NCSF.pair);
  }
  async function compareHistoricalPipe56(){
    const p=state.p;
    if(!isPipe56Sector(p))throw Error("Historical comparison requires the original Pipe 56 sector at Round 03");
    const bundle=await simulationBundle();
    const expected=E.importSimulationStage(bundle.originalText,NCSF.stage);
    const frozen=expected.rounds.find(round=>round.id==="ROUND-03");
    const saved=p.rounds.find(round=>round.id===frozen.id);
    if(!saved||I.hash(saved)!==I.hash(frozen)||E.inputHash(p)!==E.inputHash(expected))
      throw Error("Replay the unedited Pipe 56 Round 03 before comparing its frozen assessment");
    const res=await fetch("data/demo/NCSF_103_Historical_Pipes_HOLDOUT.json?v=2.1",{cache:"no-store"});
    if(!res.ok)throw Error("Historical reference could not be loaded");
    const body=await res.text();
    if(I.hashText(body)!==NCSF.holdoutHash)throw Error("Historical reference digest differs from the pinned dataset");
    const ref=JSON.parse(body);
    if(ref.schema!=="subterra-ncsf-historical-pipe-holdout/v1")throw Error("Unexpected historic source format");
    const pipe=ref.pipes.find(x=>x.id==="NCSF-GIS-PIPE-56");
    const match=String(pipe?.source).match(/Shape__Length=([\d.]+) ft/);
    if(!match)throw Error("Source historic pipe length missing");
    if(state.p!==p)return;
    const historicalLengthM=Number(match[1])*.3048;
    const modeledFaceLengthM=frozen.result.route.lengthM;
    state.historicalComparison={pipeId:pipe.id,historicalLengthM,modeledFaceLengthM,
      deltaM:modeledFaceLengthM-historicalLengthM,
      disclaimer:"Frozen legacy Round 03 uses opening-face endpoints. The historical record uses centerline endpoints. Their length difference supplies reference context only. The legacy assessment cannot be reproduced by the current engine."};
    render();
  }
  const frameFields=()=>field("Horizontal CRS",txt("crs","LOCAL_METRIC or EPSG:32617"))+
    field("Frame ID",txt("frameId","Project frame ID"))+field("Frame revision",txt("frameVersion","",true,"1"))+
    field("Horizontal datum / local origin ID",txt("horizontalDatum","Local origin ID or EPSG:6326"))+
    field("Vertical reference type",select("verticalKind",[["LOCAL_BENCHMARK","Local benchmark"],["VERTICAL_DATUM","Vertical datum"],["SIMULATION_REFERENCE","Simulation reference"]]))+
    field("Vertical datum or benchmark ID",txt("verticalDatum","e.g. BM-01"))+
    field("North reference",select("northReference",[["LOCAL_NORTH","Local north"],["GRID_NORTH","Grid north (UTM)"]]))+
    field("Survey control ID",txt("surveyControlId","Control network ID"));
  const frameOptions=p=>[["","Unknown source frame"],...(p.survey?.frames??[]).map(f=>[JSON.stringify(S.identity(f)),f.id+" v"+f.version+" · "+f.horizontalCrs])];
  const frameChoice=p=>field("Source survey frame",select("sourceFrameChoice",frameOptions(p)));
  const unitOptions=[["m","Metres"],["","Unknown"],["ft","Feet"],["degree","Degrees"]];
  const observationFields=p=>frameChoice(p)+field("Raw horizontal units",select("horizontalUnit",unitOptions))+
    field("Raw vertical units",select("verticalUnit",unitOptions))+
    field("Observation time (UTC)",txt("observedAt","YYYY-MM-DDThh:mm:ssZ",false))+
    field("Horizontal radial standard uncertainty (m)",number("sigmaXY","Unknown if blank",false))+
    field("Vertical standard uncertainty (m)",number("sigmaZ","Unknown if blank",false))+
    field("XYZ covariance matrix (m²)",txt("covariance","3 × 3 JSON array, optional",false))+
    field("Shared control / covariance group",txt("covarianceGroupId","Optional group ID",false));
  const xyzFields=()=>field("Raw X / Easting",number("x"))+field("Raw Y / Northing",number("y"))+field("Raw Z / elevation",number("z"));
  const frameFromForm=data=>({id:data.frameId,version:data.frameVersion,horizontalCrs:data.crs,horizontalDatum:data.horizontalDatum,
    horizontalUnit:"m",verticalKind:data.verticalKind,verticalReference:data.verticalDatum,verticalUnit:"m",axes:S.AXES,
    northReference:data.northReference,surveyControlId:data.surveyControlId,simulation:data.verticalKind==="SIMULATION_REFERENCE"});
  const sourceIdentity=value=>value?JSON.parse(value):null;
  function observationFromForm(data){
    const raw=parseNums(data,["x","y","z","sigmaXY","sigmaZ"]);
    return {...raw,sourceFrame:sourceIdentity(data.sourceFrameChoice),uncertaintyUnit:"m",
      horizontalUncertaintyDefinition:S.HORIZONTAL,verticalUncertaintyDefinition:S.VERTICAL,
      covariance:data.covariance?.trim()?{matrix:JSON.parse(data.covariance),unit:"m²"}:null};
  }
  function surveyControls(p,r){
    const frame=r.survey.frame,controls=r.survey.control;
    const benchmarks=controls.benchmarks.map(b=>'<li>'+safe(b.id)+' · '+safe(b.frameId)+' · '+safe(b.status)+
      (b.documentationRef?' · '+safe(b.documentationRef):'')+'</li>').join("");
    const controlRows=controls.controls.map(c=>'<li>'+safe(c.controlPointId)+' · '+safe(c.calculationStatus)+
      ' · '+safe(c.calibrationStatus.replaceAll("_"," ").toLowerCase())+'</li>').join("");
    const declare=dataForm("frame",'<div class="form-grid">'+frameFields()+'</div>',frame?"Register source frame":"Declare primary project frame");
    const document=controls.benchmarks.length?dataForm("benchmark",'<div class="form-grid">'+
      field("Benchmark frame",select("frameId",controls.benchmarks.map(b=>[b.frameId,b.id+" · "+b.frameId])))+
      field("Supporting document reference",txt("documentRef"))+'</div>',"Record benchmark document"):"";
    const capture=frame?dataForm("control",'<div class="form-grid">'+field("Control point ID",txt("controlPointId"))+
      field("Benchmark ID",txt("benchmarkId"))+xyzFields()+observationFields(p)+
      field("Measurement method",txt("method","e.g. total station"))+field("Instrument reference",txt("instrumentRef","",false))+
      field("Observer reference",txt("observerRef","",false))+field("Calibration document reference",txt("calibrationRef","",false))+
      field("Survey session",txt("sessionRef","",false))+sourceField()+field("Evidence reference",txt("evidenceRef","",false))+
      '</div>',"Record control XYZ"):"";
    const gaps=r.survey.quarantined.map(o=>'<li>'+safe(o.observationId)+' · '+
      safe(o.reasons.map(reason=>reason.replaceAll("_"," ").toLowerCase()).join(", "))+'</li>').join("");
    const reconcile=frame&&gaps?dataForm("reconcile",'<div class="form-grid">'+
      field("Legacy observation ID",txt("observationId"))+frameChoice(p)+
      field("Document confirming original frame and metre units",txt("reference"))+'</div>',"Record legacy reference reconciliation"):"";
    return '<details '+(!frame?'open':'')+'><summary>Survey frames and control</summary>'+
      '<p class="muted">Project axes are Easting X, Northing Y and upward Z, in metres. Grid north is used for UTM. Survey control verification and closure are unestablished.</p>'+
      (frame?'<p>'+safe(frame.id)+' · '+safe(frame.horizontalCrs)+' · '+safe(frame.verticalReference)+'</p>':'')+
      (benchmarks?'<ul>'+benchmarks+'</ul>':'')+(controlRows?'<ul>'+controlRows+'</ul>':'')+declare+document+capture+'</details>'+
      (gaps?'<details class="caution" open><summary>Coordinate quarantine</summary><ul>'+gaps+'</ul>'+reconcile+'</details>':'');
  }
  const importControl=()=>'<label class="file-control">Import project or backup<input type="file" id="importProject" accept=".json,application/json"/></label>';
  const recoveryControl=()=>'<button class="btn secondary" data-action="restore-local">Restore Previous Local Project</button>';
  function demoControls(){
    return '<nav class="demo-controls" aria-label="Choose an engineering workspace">'+
      '<button class="btn btn-primary" data-action="competition-complete">Complete Engineering Demo</button>'+
      '<button class="btn secondary" data-action="competition-replay">Replay Survey Rounds</button>'+
      '<button class="btn secondary" data-action="load-ncsf-demo">NCSF 87-Manhole Demo</button>'+
      '<button class="btn secondary" data-action="start-real">Start Real Project</button></nav>';
  }
  function projectView(){
    return '<section class="start"><div class="eyebrow">SUBTERRA ENGINEERING / VERSION 2</div><h1>Start with what the surveyor actually measures.</h1>'+
      '<p class="intro">The first input is accurate <strong>Total Station X, Y, Z for every visible manhole</strong>. SUBTERRA proposes a low-evidence connection and asks for targeted measurements between at least two manholes. No historical GIS route is used in the first pass.</p>'+
      dataForm("create",'<div class="form-grid">'+field("Project name",txt("name","New Sewer Survey"))+
      field("Network",select("network",[["sanitary","Sanitary Sewer"],["storm","Stormwater Drainage"]]))+
      '<p class="muted">Frame axes are Easting, Northing and upward elevation in metres.</p>'+frameFields()+
      field("Project XY target σ (m)",number("targetXY","Specify target",true,"any",".03"))+
      field("Project Z target σ (m)",number("targetZ","Specify target",true,"any",".025"))+
      field("Total Station instrument / serial",txt("instrumentId","Instrument identifier",false))+
      field("Surveyor",txt("surveyor","Survey team",false))+'</div>','Create Field Survey Project')+
      '<div class="demo-cta"><div class="demo-label">READY COMPETITION PROJECT · SIMULATED</div><h2>NC State Fairgrounds · 87 manholes · Pipe 56</h2><p>Four preserved synthetic survey rounds with a live evaluation under the current rubric. Historical manhole records anchor a <strong>fictional</strong> Total Station survey. All pen, CCTV and sonde measurements are generated; no field visit occurred.</p><button type="button" class="btn btn-primary" data-action="load-ncsf-demo">Open NCSF Project & Start Simulation</button></div>'+
      '<div class="header-actions">'+importControl()+recoveryControl()+
      (state.p?'<button class="btn secondary" data-action="cancel-real">Return to Current Workspace</button>':"")+
      '</div>'+demoControls()+'<div class="start-foot">Old application data are not imported. This is a new survey-first product. No AI is used for geometry or scoring.</div></section>';
  }
  function mapSvg(p,r,candidate=null,networkMode=false){
    const all=p.manholes.filter(m=>m.cover.normalized).map(m=>({id:m.id,...m.cover.normalized}));
    if(!all.length)return '<div class="map-empty">Survey visible manholes with Total Station XYZ to see the plan.</div>';
    const route=networkMode?(candidate?{geometry:candidate.geometry.vertices,lengthM:candidate.features.planLength.value,bearingDeg:candidate.features.bearing.value}:null):r.route;
    const focus=isNcsf(p)&&state.mapScope!=="site"&&route&&p.pair?.length===2;
    const a=all.find(m=>m.id===p.pair?.[0]),b=all.find(m=>m.id===p.pair?.[1]);
    const mid=focus&&a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:null;
    const radius=focus&&a&&b?Math.max(145,Math.hypot(b.x-a.x,b.y-a.y)*1.4):Infinity;
    const shown=mid?all.filter(m=>p.pair.includes(m.id)||Math.hypot(m.x-mid.x,m.y-mid.y)<radius):all;
    const xs=shown.map(m=>m.x),ys=shown.map(m=>m.y);
    if(route)for(const q of route.geometry){xs.push(q.x);ys.push(q.y);}
    const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
    const sx=Math.max(maxX-minX,18),sy=Math.max(maxY-minY,18);
    const scale=Math.min(750/sx,300/sy);
    if(!Number.isFinite(sx)||!Number.isFinite(sy))return '<div class="map-empty">Coordinate span exceeds the supported display range.</div>';
    const mx=minX/2+maxX/2,my=minY/2+maxY/2;
    const xy=q=>[(450+(q.x-mx)*scale),(210-(q.y-my)*scale)];
    const grid='<path d="M0 105H900 M0 210H900 M0 315H900 M225 0V420 M450 0V420 M675 0V420" fill="none" stroke="#e5edf2" stroke-width="1"/>';
    const line=route&&route.geometry.length>1?
      '<polyline points="'+route.geometry.map(q=>xy(q).map(v=>v.toFixed(1)).join(",")).join(" ")+'" fill="none" stroke="'+(networkMode?'#456578':color(r.score))+'" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" '+(networkMode||r.route.hiddenAlignmentUnquantified?'stroke-dasharray="10 7"':'')+'/>' : "";
    const markers=shown.map(m=>{
      const c=xy(m),selected=p.pair?.includes(m.id);
      return '<g><circle cx="'+c[0]+'" cy="'+c[1]+'" r="'+(selected?9:4)+'" fill="'+(selected?'#fff':'#aec6d2')+'" stroke="#173d59" stroke-width="'+(selected?3:1)+'"/>'+
      (selected?'<text x="'+(c[0]+14)+'" y="'+(c[1]-12)+'" fill="#183d57" font-size="15" font-weight="700">'+safe(m.id)+'</text>':'')+'</g>';
    }).join("");
    const stamp=networkMode?'<text x="18" y="392" font-size="12" fill="#667b89">'+
      (candidate?'Nominal connector · '+n(route.lengthM,2)+' m plan · Hidden alignment and depth unknown':'Select a candidate to inspect its nominal connector')+'</text>':
      route?'<text x="18" y="392" font-size="12" fill="#667b89">'+safe(r.status.replaceAll("_"," "))+' · '+n(route.lengthM,2)+' m plan · Bearing '+n(route.bearingDeg,1)+(route.bearingDeg==null?'':'°')+' · Buried endpoint Z '+(route.geometry.some(v=>v.z===null)?"UNKNOWN":"Invert observations")+'</text>':
      '<text x="18" y="392" font-size="13" fill="#687e91">Add at least two manholes and select a pair</text>';
    return '<svg class="plan-svg" viewBox="0 0 900 420" role="img" aria-label="Surveyed manholes and one active hypothetical confidence-colored route"><rect width="900" height="420" fill="#f7fafb"/>'+grid+line+markers+stamp+'</svg>';
  }
  function dashboard(p,r){
    const points=r.score===null?"—":n(r.score,1),pct=r.score===null?0:r.score;
    const bars=r.factors?.length?r.factors.map(f=>'<div class="score-factor"><div><span>'+safe(f.label)+'</span><b>'+n(f.score,1)+' / '+f.max+'</b></div><div class="track"><i style="width:'+(100*f.score/f.max)+'%;background:'+color(pct)+'"></i></div></div>').join(""):"";
    return '<aside class="confidence-col"><div class="panel-head">ROUTE CONFIDENCE'+(p.simulationFlag?' · SIMULATED':'')+'</div><div class="score-big" style="color:'+color(pct)+'">'+points+'<span>/100</span></div>'+
      '<p class="score-sub">Verification coverage · not probability'+(p.simulationFlag?' · SIMULATED DATA':'')+'</p><div class="track track-main"><i style="width:'+pct+'%;background:'+color(pct)+'"></i></div>'+
      '<div class="metric-line"><span>Key field survey progress</span><b>'+((r.completeness===null)?"—":n(r.completeness,0)+"%")+'</b></div>'+
      '<div class="metric-line"><span>Active route</span><b>'+safe(r.status.replaceAll("_"," "))+'</b></div>'+
      '<div class="metric-line"><span>Surveyed manholes</span><b>'+p.manholes.length+'</b></div>'+
      '<div class="metric-line"><span>Checklist fields available</span><b>'+state.catalog.fields.length+'</b></div>'+
      '<div class="metric-line"><span>Checklist observations</span><b>'+p.fieldValues.length+'</b></div>'+
      '<hr/><div class="factors">'+bars+'</div>'+
      (p.simulationFlag?'<div class="sim-score-alert">This project contains simulated evidence. Its score cannot establish physical pipe geometry.</div>':'')+
      '<p class="technical-note">Score is based on declared evidence conditions and measurement availability. Total Station cover Z is NOT pipe invert Z. Buried path uncertainty remains unquantified until traced.</p>'+
      (r.warnings.length?'<details class="technical-note"><summary>Assessment warnings</summary><ul>'+
        r.warnings.map(warning=>'<li>'+safe(warning)+'</li>').join("")+'</ul></details>':'')+
      (p.accepted?'<div class="accepted"><strong>USER ACCEPTED</strong><p>Score '+n(p.accepted.score,1)+'/100 with '+
        (Array.isArray(p.accepted.remaining)?p.accepted.remaining.length:0)+' unresolved evidence tasks.</p>'+
        (p.accepted.assessmentId?'<small>'+safe(p.accepted.reason)+'</small>':'<small>Legacy acceptance has no verifiable assessment reference.</small>')+'</div>':'')+
      '<div class="side-actions"><button class="btn secondary" data-action="export">Export Project JSON</button><button class="btn subtle" data-action="reset">Start Another Project</button></div></aside>';
  }
  function surveyTab(p,r){
    const rows=p.manholes.map(m=>'<tr><td><strong>'+safe(m.id)+'</strong></td><td>'+n(m.cover.raw.x,3)+
      '</td><td>'+n(m.cover.raw.y,3)+'</td><td>'+n(m.cover.raw.z,3)+'</td><td>'+safe(m.cover.raw.horizontalUnit??"UNKNOWN")+
      ' / '+safe(m.cover.raw.verticalUnit??"UNKNOWN")+'</td><td>'+safe(m.cover.sourceClass)+'</td><td>'+safe(m.cover.calculationStatus)+'</td></tr>').join("");
    const stationImport='<div class="station-import">'+
      field("Source frame for unlabelled CSV rows",select("csvSourceFrame",frameOptions(p),'id="csvSourceFrame"'))+
      '<label><input type="checkbox" id="csvMetricDeclaration"/> I confirm unlabelled XYZ is in metres, and supplied σXY and σZ are horizontal radial and vertical standard uncertainties in metres.</label>'+
      '<label class="file-control">Import survey CSV<input type="file" id="importStation" accept=".csv,text/csv"/></label>'+
      '<a href="data/SUBTERRA_Synthetic_Total_Station_Example.csv" download class="sample-link">Sample CSV (SIMULATED)</a>'+
      '<small>Required columns id, x, y, z. Include source-frame identity, units and uncertainty definitions in the file, or declare the missing references here.</small></div>';
    const surveyForm=dataForm("manhole",'<div class="form-grid five">'+field("Manhole ID",txt("id","MH-01"))+
      xyzFields()+observationFields(p)+sourceField()+field("Source reference",txt("evidenceRef","Field record ID",false))+'</div>','Add Cover XYZ');
    const pairForm=p.manholes.length>1?dataForm("pair",'<div class="form-grid">'+
      field("From manhole",select("from",p.manholes.map(m=>[m.id,m.id])))+
      field("To manhole",'<select name="to">'+p.manholes.map((m,i)=>'<option value="'+safe(m.id)+'" '+((p.pair[1]||p.manholes[1].id)===m.id?'selected':'')+'>'+safe(m.id)+'</option>').join("")+'</select>')+'</div>','Select Sector / Recompute'):"";
    const ready=p.manholes.length>=2;const complete=!!p.surfaceSurveyComplete;
    return '<div class="block"><div class="step">01 · REQUIRED SURVEY FIRST</div><h2>Total Station XYZ — All Visible Manholes</h2>'+
      '<p class="muted">Record each visible manhole cover position and RL from a total station. Coordinates must be in the declared projected system. Other internal points come later via calibrated detail survey.</p>'+surveyControls(p,r)+surveyForm+stationImport+
      '<div class="table-scroll"><table><thead><tr><th>Asset</th><th>Raw X</th><th>Raw Y</th><th>Raw Z</th><th>XY / Z units</th><th>Source class</th><th>Calculation status</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
      '<h3>Initial sector hypothesis</h3><p class="muted">Select at least two manholes. The line is provisional and starts with low verification coverage. Its buried Z and alignment are unknown until field evidence is added.</p>'+pairForm+
      '<div class="step-note">'+(ready?(complete?'Total Station visible-manhole inventory confirmed. Select one sector and proceed.':'Before a provisional route can be generated, explicitly confirm ALL visible manholes have been surveyed.'):'At least two total-station manholes required before route reconstruction.')+'</div>'+
      (ready&&!complete?'<button class="btn btn-primary" data-action="surface-complete">Confirm All Visible Manholes Surveyed</button>':'')+
      (complete?'<button class="btn btn-primary" data-tab="network">Assess Network Candidates</button>':'')+
      (r.route?'<button class="btn secondary" data-tab="verify">Continue to Field Checklist →</button>':'')+'</div>';
  }
  const mhOptions=p=>p.manholes.map(m=>[m.id,m.id]);
  function verifyTab(p,r){
    const mhSelect=select("manholeId",mhOptions(p));
    const openingForm=dataForm("opening",'<div class="form-grid">'+field("Manhole",mhSelect)+field("Opening ID",txt("id","OUT-01"))+
      field("Observed role",select("role",[["UNKNOWN","Unknown"],["OUTLET","Outlet"],["INLET","Inlet"],["LATERAL","Lateral"],["BRANCH","Branch"],["DROP","Drop"],["CAPPED","Capped"]]))+
      field("Condition",select("condition",[["UNKNOWN","Unknown"],["OPEN","Open"],["CAPPED","Capped"],["BLOCKED","Blocked"]]))+
      field("Declared flow regime",select("flowRegime",[["UNKNOWN","Unknown"],["GRAVITY","Gravity"],["NON_GRAVITY","Non-gravity"]]))+
      field("Diameter (mm)",number("diameterMm","If known",false))+field("Material",txt("material","If observed",false))+sourceField()+field("Source reference",txt("evidenceRef","Field record ID",false))+'</div>','Register Visible Opening');
    const list=p.manholes.map(m=>'<div class="opening-group"><div class="opening-group-head"><strong>'+safe(m.id)+'</strong><small>'+m.openings.length+' documented openings</small></div>'+
      '<div class="opening-pills">'+(m.openings.map(o=>'<span>'+safe(o.id)+' · '+safe(o.role)+'</span>').join("")||'<small>No openings captured</small>')+'</div>'+
      '<button class="btn secondary small" data-action="inventory" data-id="'+safe(m.id)+'">'+(m.inventoryComplete?'✓ Inventory Complete':'Mark All Visible Openings Recorded')+'</button></div>').join("");
    const openingRefs=p.manholes.flatMap(m=>m.openings.map(o=>[JSON.stringify([m.id,o.id]),m.id+" / "+o.id]));
    const sourceOptions=p.evidence.filter(source=>source.sectorId===E.activeSector(p)).map(source=>[source.id,source.type+" · "+source.ref]);
    const pointForm=dataForm("point",'<div class="form-grid">'+
      field("Point type",select("kind",[
        ["OPENING_CENTER","Pipe opening center XYZ"],["PIPE_INVERT","Pipe invert XYZ"],["PIPE_CROWN","Legacy pipe crown, physical definition unspecified"],
        ["PIPE_INTERNAL_CROWN","Internal pipe crown / soffit XYZ"],["PIPE_EXTERNAL_CROWN","External pipe crown XYZ"],
        ["PIPE_INTERNAL_CENTERLINE","Internal pipe centreline XYZ"],["PIPE_AXIS_POINT","Outward pipe-axis reference XYZ"],
        ["GROUND_SURFACE_POINT","Ground surface XYZ"],["CHAMBER_CENTER","Chamber center XYZ"],["CHANNEL_POINT","Channel XYZ"],["BENCH_POINT","Bench XYZ"],["STEP_POINT","Step / ladder XYZ"],["PIPE_TRACE_POINT","Intermediate pipe trace XYZ"],["OTHER_POINT","Other visible feature XYZ"]]))+
      field("Manhole",select("manholeId",mhOptions(p)))+
      field("Associated opening",select("openingRef",[["","Not applicable / choose if opening point"],...openingRefs]))+
      field("Measurement method",select("method",[["TOTAL_STATION","Total Station"],["SURVEY_PEN_SIMULATED","Simulated Pen Click (DEMO)"],["PEN_CALIBRATED","Calibrated Pen"],["LASER_SCAN","Laser Scan"],["SONDE","Sonde / trace"],["EM","EM trace"],["CCTV","CCTV trace"],["GPR","GPR trace"],["DIRECT_EXPOSURE","Direct exposure"],["OTHER","Other"]]))+
      xyzFields()+observationFields(p)+
      field("Evidence / calibration ref",txt("evidenceRef","e.g. TS-2026-BM01",false))+sourceField()+
      field("Trace evidence source",select("evidenceSourceId",[["","Required for trace points"],...sourceOptions]))+
      field("Trace sequence",number("sequence","Sequence or chainage",false,"1"))+
      field("Trace chainage (m)",number("chainageM","Optional if sequence supplied",false))+
      field("Trace physical reference",select("traceReference",[["","Undefined"],...(window.SubterraGeometry?.TRACE_REFERENCES??[]).map(ref=>[ref,human(ref)])]))+
      field("Trace physical reference document",txt("traceReferenceRef","Georeference and measured point definition",false))+'</div>' ,'Record XYZ Observation');
    const ev=dataForm("evidence",'<div class="form-grid">'+
      field("Evidence type",select("type",[["CCTV_CONTINUITY","Endpoint-to-endpoint CCTV"],["OBSERVED_HYDRAULIC_FLOW","Observed hydraulic flow"],["PERMANENT_PORT_SEAL","Permanent port seal"],["DIRECT_SPAN_CONTRADICTION","Contradictory direct-span evidence"],["DIRECT_EXPOSURE","Local point exposure"],["SONDE_TRACE","Sonde trace"],["CCTV_TRACE","Georeferenced CCTV trace"],["EM_TRACE","EM trace"],["GPR_TRACE","GPR trace"],["SPATIAL_CONSTRAINTS","Spatial constraints"],["TECHNICAL_QA","Technical QA"],["AS_BUILT_LATER_ROUND","Historical as-built"]]))+
      field("Document / evidence ID",txt("ref","Attributable record"))+sourceField()+
      field("Source originator ID",txt("originatorId","Required for technical review",false))+
      field("Predicted chord half-width (m)",number("halfWidthM","Optional comparison tolerance",false))+
      field("Sampled trace polyline document",txt("sampledPolylineRef","Only where the evidence documents ordered XYZ",false))+
      field("First inspection opening ID",txt("fromOpeningId","Opening on first asset in inspection order",false))+
      field("Second inspection opening ID",txt("toOpeningId","Opening on second asset in inspection order",false))+
      field("Inspection observed at UTC",txt("inspectionObservedAt","ISO UTC time, if known",false))+
      field("Observed flow origin",select("flowFrom",[["","Unspecified"],["FIRST_PORT","First opening"],["SECOND_PORT","Second opening"]]))+
      field("Flow observation method",select("flowMethod",[["","Select for observed hydraulic flow"],...N.FLOW_METHODS.map(method=>[method,human(method)])]))+
      field("Hydraulic flow observed at UTC",txt("flowObservedAt","ISO UTC time for observed hydraulic flow",false))+
      field("Documented scope",select("directSpan",[["","Continuity only or other evidence"],["yes","Single direct span without intermediate junction"]]))+
      field("Permanently sealed opening",select("portRef",[["","Select for permanent seal only"],...openingRefs]))+
      field("Spatial document finding",select("spatialConflict",[["","No conflict asserted"],["yes","Conflict recorded in supporting document"]]))+
      '</div>','Attach Evidence Record');
    const reviews=p.evidenceReviews.filter(review=>review.sectorId===E.activeSector(p));
    const reviewLog=reviews.length?'<ul>'+reviews.map(review=>'<li>'+safe(review.action)+' · '+safe(review.reviewerId)+
      ' (declared) · '+safe(review.reviewRef)+'</li>').join("")+'</ul>':"";
    const quick=sourceOptions.length?dataForm("review",'<div class="form-grid">'+
      field("Evidence source",select("evidenceSourceId",sourceOptions))+
      field("Action",select("action",[["REVIEW","Record documented technical review"],["REVOKE","Revoke evidence"]]))+
      field("Declared reviewer ID",txt("reviewerId","Different from source originator"))+
      field("Review or revocation reference",txt("reviewRef","Supporting record ID"))+'</div>','Record Evidence Decision'):"";
    const disagreements=r.traceEvidence.retainedObservations.filter(point=>point.reasons.length);
    const reconciliation=disagreements.length?'<div class="caution"><strong>Trace reconciliation required</strong>'+
      '<p>These observations are retained. The predicted chord and its tolerance serve only to flag disagreements.</p><ul>'+
      disagreements.map(point=>'<li>'+safe(point.observationId)+' · '+[point.x,point.y,point.z].map(v=>n(v,3)).join(', ')+
        ' m · '+safe(point.reasons.map(reason=>reason.replaceAll("_"," ").toLowerCase()).join(', '))+'</li>').join("")+'</ul></div>':"";
    return '<div class="block"><div class="step">02 · TARGETED FIELD VERIFICATION</div><h2>Inspect the sector between '+safe(p.pair[0]||"?")+' and '+safe(p.pair[1]||"?")+'</h2>'+
      '<p class="muted">Survey all visible connections in both manholes. Every measured geometric point must be XYZ, with capture method and uncertainty. Record roles and material only if actually observed.</p>'+
      '<h3>Every opening — no exceptions</h3>'+openingForm+'<div class="opening-list">'+list+'</div>'+
      '<h3>Survey actual point XYZ</h3>'+pointForm+
      '<h3>Connection and trace evidence</h3>'+ev+reconciliation+(r.survey.quarantined.length?'<p class="caution">Coordinate quarantine contains observations excluded from geometry. Review their reasons in Total Station.</p>':'')+
      '<p class="caution">Collect trace XYZ before documenting its review. The review links a named reviewer and supporting record to the submitted data. Field source and reviewer identities are user-declared. Independent verification is unestablished.</p>'+
      '<h3>Evidence review and revocation</h3>'+quick+reviewLog+
      '<div class="next-footer"><button class="btn btn-primary" data-action="next-round">Recalculate and Save Verification Round</button><button class="btn secondary" data-tab="catalog">Open Field Survey Checklist</button></div></div>';
  }
  const checklistSelection=p=>p.checklist?.selection??(p.manholes.length?{assetId:p.manholes[0].id}:{});
  const checklistContext=p=>({...checklistSelection(p),search:state.networkLimits,measurementPlanning:!!state.engineeringCapture||!!state.measurementPlan&&!state.measurementPlan.archive});
  function measurementConfig(p){
    const selection=checklistSelection(p),id=selection.candidateId;
    const frozen=id?p.uncertaintyAssessments?.findLast(s=>s.config.geometry.candidateId===id):null;
    const live=state.uncertainty?.config;
    const previous=live?.geometry.candidateId===id?live:frozen?.config;
    return window.SubterraMeasurements.options({selection,search:state.networkLimits,
      geometry:previous?.geometry,declarations:state.uncertaintyDraft?.id===id?state.uncertaintyDraft?.value:previous?.declarations});
  }
  function currentMeasurements(p){
    const P=window.SubterraMeasurements,s=state.measurementPlan;
    if(!s||s.archive)return s;
    const config=P.options({...s.config,search:state.networkLimits});
    if(s.project===p&&I.canonical(config)===I.canonical(s.config))return s;
    const result=P.assess(p,config),diff=P.changes(s.result,result);
    return state.measurementPlan={...s,config,project:p,result,changes:diff.length?diff:s.changes??[]};
  }
  function recommendedAction(p,id){
    const plan=currentMeasurements(p),action=!plan?.archive&&plan?.result.actions.find(item=>item.id===id);
    if(!action)throw Error("This recommendation is no longer in the current assessment");
    return action;
  }
  function moveToCapture(taskId){
    const card=[...el.querySelectorAll("[data-checklist-task]")].find(node=>node.dataset.checklistTask===taskId);
    if(card){card.setAttribute("tabindex","-1");card.focus();card.scrollIntoView({block:"start"});}
  }
  function catalogTab(p){
    const view=window.SubterraChecklistView,T={safe,field,txt,number,select,form:dataForm,sourceField,xyzFields,observationFields,human};
    if(state.checklistMode==="full")return view.catalog(p,state.catalog,{query:state.filter,section:state.section},T);
    const network=reportNetwork(p);
    const panel=window.SubterraMeasurementsView.render(p,currentMeasurements(p),T);
    return view.focused(p,checklistSelection(p),network,C.assess(p,checklistContext(p),network),state.checklistOpen,T,panel);
  }
  function downloadFile(name,body,type){
    const a=document.createElement("a"),blob=new Blob([body],{type});
    a.href=URL.createObjectURL(blob);a.download=name;
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }
  const downloadJson=(name,value,indent=0)=>downloadFile(name,JSON.stringify(value,null,indent),"application/json");
  const projectName=p=>"SUBTERRA_"+p.name.replace(/[^a-z0-9_-]+/gi,"_").slice(0,32);
  function engineeringExports(p){
    const availability=D.availability(D.primary(p)),hasFrame=!!D.primary(p);
    const button=(format,label,enabled=true)=>'<button class="btn secondary" data-action="deliverable" data-format="'+format+'"'+
      (enabled?"":" disabled")+'>'+label+'</button>';
    return '<section class="block" data-deliverables><h2>Engineering deliverables</h2>'+
      '<h3>Project backup</h3><div class="export-actions">'+button("backup","Download Versioned Backup")+recoveryControl()+'</div>'+
      '<p>Import validates the complete project before replacing the active copy. A local recovery copy is retained when storage permits replacement.</p>'+
      '<h3>Registers</h3><div class="export-actions">'+button("assets","Assets CSV")+button("openings","Openings CSV")+
      button("observations","Observations CSV")+button("connections","Connections CSV")+'</div>'+
      '<h3>Spatial files</h3><div class="export-actions">'+button("geojson","GeoJSON",availability.available)+button("kml","KML",availability.available)+
      button("dxf","Plan and 3D DXF",hasFrame)+button("profile","Profile DXF",hasFrame&&!!state.geometry)+'</div>'+
      (availability.reason?'<p data-geographic-status>'+safe(availability.reason)+'</p>':
        '<p>GeoJSON and KML use WGS 84 longitude and latitude. Native elevations and their reference are preserved as attributes.</p>')+
      (!hasFrame?'<p>DXF requires a registered metric frame.</p>':'')+
      '<h3>Print</h3><div class="export-actions">'+button("print","Print Plan and Profile",!!state.geometry)+'</div>'+
      (state.geometry?'<p>Geometry source · '+safe(state.geometrySnapshotId??"current calculation")+'</p>':
        '<p>Calculate a candidate in Geometry &amp; Depth to enable a printable sheet and profile DXF.</p>')+'</section>';
  }
  function exportDeliverable(p,format){
    const name=projectName(p);
    if(format==="backup"){
      const value=JSON.stringify(Storage.backup(p));
      if(new Blob([value]).size>PROJECT_FILE_LIMIT)throw Error("Versioned backup exceeds the 64 MiB import limit. Use the native project JSON export.");
      downloadFile(name+"_backup.json",value,"application/json");return;
    }
    const geometry=state.geometry;
    const network=reportNetwork(p);
    // Live registers always use the active declaration and search. Frozen geometry has its own profile and print basis.
    const live=state.engineeringArchive?null:engineeringResult(p,network);
    const engineering=state.engineeringArchive&&p.engineeringDeclarations?.length?
      window.SubterraInference.assess(p,p.engineeringDeclarations.at(-1),network.search.limits):live;
    const data=D.collect(p,network,engineering,state.geometrySnapshotId?null:geometry);
    if(format==="print"){
      if(!geometry)throw Error("Calculate geometry before printing a plan and profile.");
      const sheet=document.getElementById("engineering-print");
      const connection=state.geometrySnapshotId?null:data.connections.find(f=>f.id===geometry.candidateId);
      sheet.innerHTML=D.printSheet(p,geometry,connection,state.geometrySnapshotId?
        "Frozen geometry "+state.geometrySnapshotId+" · Live inference separate":"Current calculation");
      window.print();return;
    }
    if(format==="dxf"||format==="profile"){
      const drawing=format==="profile"?{...data,frame:geometry?.frame??data.frame,geometry}:data;
      downloadFile(name+(format==="profile"?"_profile":"_plan")+".dxf",D.dxf(drawing,format==="profile"?"profile":"plan"),"application/dxf");return;
    }
    if(format==="geojson"){downloadFile(name+".geojson",JSON.stringify(D.geojson(data),null,2),"application/geo+json");return;}
    if(format==="kml"){downloadFile(name+".kml",D.kml(data),"application/vnd.google-earth.kml+xml");return;}
    downloadFile(name+"_"+format+".csv",D.csv(data,format),"text/csv;charset=utf-8");
  }
  function roundsTab(p,r){
    const rows=p.rounds.slice().reverse().map(x=>
      '<article class="round-card"><b>'+safe(x.id)+'</b><span>'+safe(new Date(x.at).toLocaleString())+
      '</span><strong>'+n(x.result.score,1)+'/100</strong><small>'+safe(x.result.status)+' · '+safe(E.snapshotStatus(x))+'</small></article>').join("");
    let demo="";
    if(isNcsf(p)){
      demo='<section class="demo-round-buttons"><h3>Replay the four simulated rounds</h3>'+
        '<p class="muted">Select a frozen synthetic snapshot. The 103 historical GIS pipe lines were not used in the calculations.</p>'+
        [0,1,2,3].map(i=>'<button class="btn '+(p.demo.stage===i?'btn-primary':'secondary')+
          '" data-action="demo-stage" data-index="'+i+'">ROUND-0'+i+(p.demo.stage===i?' · CURRENT':'')+'</button>').join("")+
        '</section>';
      if(isPipe56Sector(p)){
        demo+='<section class="historical-review"><h3>Historical GIS: late validation only</h3>'+
          '<p>Historical Pipe 56 reference unlocks only after Round 03 and is not drawn as a competing route.</p>'+
          '<button class="btn secondary" data-action="historic-compare">Compare with held-out GIS Pipe 56</button></section>';
      }
      if(state.historicalComparison){
        const x=state.historicalComparison;
        demo+='<section class="historical-result"><b>HISTORICAL RECORD / NOT GROUND TRUTH</b>'+
          '<div>2004 recorded GIS centerline length: '+n(x.historicalLengthM,3)+' m</div>'+
          '<div>Frozen simulated opening-face length: '+n(x.modeledFaceLengthM,3)+' m</div>'+
          '<div>Length-definition difference: '+n(x.deltaM,3)+' m</div>'+
          '<p>'+safe(x.disclaimer)+'</p></section>';
      }
    }
    return '<div class="block"><div class="step">04 · EVIDENCE-BASED ITERATION</div><h2>Reconstruction Rounds</h2>'+
      '<p class="muted">Each round freezes its raw XYZ and attribute observations. Demo evidence is SIMULATED, not independently verified field truth.</p>'+
      (state.competition?Competition.roundPicker(state.competition.bundle,state.competition.index):"")+
      '<div class="rounds">'+(rows||'<p>No completed verification rounds.</p>')+'</div>'+demo+
      '<div class="next-footer"><button class="btn btn-primary" data-action="next-round">Save Next Assessment Round</button>'+
      '<button class="btn secondary" data-tab="verify">Add more observations</button></div></div>';
  }
  function tasks(p,r){
    if(!r.route)return '<section class="block tasks"><h2>What to measure next</h2><p>First record all visible manholes with Total Station XYZ.</p></section>';
    if(p.accepted)return '<section class="block tasks"><div class="step">USER ACCEPTANCE</div><h2>Accepted at '+
      n(p.accepted.score,1)+'/100</h2><p class="muted">Accepted with '+(Array.isArray(p.accepted.remaining)?p.accepted.remaining.length:0)+
      ' outstanding requirements. This is not a field certificate.</p><button class="btn secondary" data-action="resume">Resume Verification</button></section>';
    let demo="";
    if(isNcsf(p)){
      demo='<div class="demo-next"><b>SIMULATED · ROUND-0'+p.demo.stage+' / ROUND-03</b>'+
        '<p>No contemporary Total Station, smart pen, CCTV or sonde fieldwork occurred.</p>';
      if(p.demo.stage<3){
        demo+='<button class="btn btn-primary" data-action="demo-next">▶ Run Next Simulated Survey Round</button>';
      }else{
        demo+='<div class="sim-finished">All 4 demonstration rounds completed. The live score uses the current evidence rules.</div>';
      }
      demo+='<button class="btn secondary" data-tab="rounds">Replay / inspect saved rounds</button></div>';
    }
    return '<section class="block tasks">'+demo+'<div class="step">NEXT BEST MEASUREMENTS</div><h2>Raise confidence with evidence</h2>'+
      '<p class="muted">Missing field tasks ranked by unfulfilled rubric and indicative effort, not by a validated accuracy-gain model.</p>'+
      '<div class="task-list">'+r.tasks.slice(0,5).map((t,i)=>
        '<div class="task"><span class="task-index">'+(i+1).toString().padStart(2,"0")+
        '</span><div><strong>'+safe(t.label)+'</strong><small>'+safe(t.method)+' · up to '+
        n(t.maxMissing,1)+' remaining points</small></div></div>').join("")+'</div>'+
      '<button class="btn btn-primary" data-tab="verify">Collect next measurement</button>'+
      '<button class="btn secondary" data-action="accept">Accept current confidence & stop</button>'+
      '<div class="footnote">User acceptance is not verification of concealed pipe position.</div></section>';
  }
  const human=value=>String(value??"unknown").replaceAll("_"," ").toLowerCase();
  const reportNetwork=p=>state.network??(state.network=E.assessNetwork(p,state.networkLimits));
  function uncertaintyPanel(p,requested){
    const geometry=window.SubterraGeometry.options(requested),canonical=I.canonical;
    const active=canonical(state.uncertainty?.config.geometry??null)===canonical(geometry)?state.uncertainty:null;
    const draft=state.uncertaintyDraft?.id===geometry.candidateId?state.uncertaintyDraft.value:null;
    return window.SubterraUncertaintyView.render(p,geometry,active,draft,{safe,human,field,txt,number,select,dataForm,canonical});
  }
  function engineeringResult(p,network){
    if(state.engineeringArchive)return state.engineeringArchive.result;
    const declaration=p.engineeringDeclarations?.at(-1);
    if(!declaration)return null;
    const cache=state.engineeringCache;
    if(cache?.project===p&&cache.network===network)return cache.result;
    const result=window.SubterraInference.assess(p,declaration,network.search.limits);
    state.engineeringCache={project:p,network,result};return result;
  }
  function engineeringPanel(p,network,candidate){
    if(!window.SubterraInferenceView)return "";
    try{
      return window.SubterraInferenceView.render(p,engineeringResult(p,network),state.engineeringArchive?.id,
        candidate?.id,network,{safe,human,field,txt,number,select,form:dataForm});
    }catch(error){
      return '<section class="block" data-engineering-panel><h2>Engineering inference</h2><p>'+safe(error.message)+'</p></section>';
    }
  }
  function freezeEngineering(p){
    const next=window.SubterraInference.freeze(p,reportNetwork(p).search.limits);
    if(new Blob([JSON.stringify(next)]).size>PROJECT_FILE_LIMIT)
      throw Error("Engineering snapshot exceeds the project interchange limit");
    return next;
  }
  function networkTab(p,result,candidate){
    const portLabels=new Map(result.ports.map(port=>[port.id,port.assetId+" / "+port.openingId]));
    const endpoint=end=>end.portId?portLabels.get(end.portId):end.assetId;
    const options=[["","Choose a candidate"],...result.candidates.map(c=>[c.id,endpoint(c.from)+" → "+endpoint(c.to)+" · "+human(c.status)])];
    const supported=result.candidates.filter(c=>c.status==="DOCUMENTARILY_SUPPORTED").length;
    const unresolved=result.candidates.filter(c=>c.status==="UNRESOLVED").length;
    const excluded=result.candidates.filter(c=>c.status==="DIRECT_MODEL_EXCLUDED").length;
    const conflicted=result.candidates.filter(c=>c.status==="DOCUMENTARY_CONFLICT").length;
    const search=result.search,coverOnly=search.limits.mode==="COVER_PAIRS_ONLY";
    const count=value=>Number(value).toLocaleString("en-US");
    const scanControls=(result.calculationStatus==="AWAITING_SURVEY"?"":'<button type="button" class="btn btn-primary" data-action="full-cover-scan">Scan All Cover Pairs</button>')+
      (coverOnly?'<button type="button" class="btn secondary" data-action="port-candidate-scan">Return to Port Candidate Scan</button>':"");
    const control=dataForm("network",'<div class="form-grid">'+
      field("Asset pair budget",number("assetPairs","",true,"1",search.limits.assetPairs))+
      field("Directed candidate budget",number("candidates","",true,"1",search.limits.candidates))+
      field("Physical edges for exact search",number("physicalEdges","",true,"1",search.limits.physicalEdges))+
      field("Matching search node budget",number("searchNodes","",true,"1",search.limits.searchNodes))+
      '</div>',"Reassess and Save Network");
    const selectCandidate=dataForm("candidate",field("Candidate for inspection",select("candidateId",options)),"Inspect Candidate");
    const edge=candidate?.edgeId?result.physicalEdges.find(e=>e.id===candidate.edgeId):null;
    const incident=edge?new Set(result.unresolvedPorts.filter(port=>edge.portIds.includes(port.id))
      .flatMap(port=>port.locallyEligibleEdgeIds).filter(id=>id!==edge.id)).size:null;
    const inspections=edge?[...new Map([...edge.connectivity.documents,...(edge.connectivity.conflictDocuments??[]),...edge.hydraulicFlow.documents]
      .filter(doc=>doc.inspection).map(doc=>[doc.id,doc])).values()]:[];
    const inspectionDetails=inspections.length?'<details><summary>Original inspection records</summary><ul>'+
      inspections.map(doc=>'<li>'+safe(doc.ref)+' · '+safe(doc.inspection.portIds.map(id=>portLabels.get(id)).join(" → "))+
        ' · observed '+safe(doc.inspection.observedAt??doc.observedAt??"time unknown")+
        ' · recorded '+safe(doc.inspection.recordedAt??"time unknown")+'</li>').join("")+'</ul></details>':"";
    const details=candidate?'<h3>'+safe(endpoint(candidate.from))+' → '+safe(endpoint(candidate.to))+'</h3>'+
      (incident===null?'':'<p>'+incident+' other locally eligible edges share a physical port with this candidate.</p>')+
      (edge?'<p>Local eligibility '+(edge.feasibility.locallyEligible?'eligible':'excluded')+' · modeled feasibility '+
        safe(human(edge.feasibility.status))+' · hydraulic flow '+safe(human(edge.hydraulicFlow.status))+'</p>'+
        '<p>Global participation '+(edge.feasibility.feasibleMatchingCount==null?'unresolved':count(edge.feasibility.feasibleMatchingCount)+' of '+count(search.hypothesisCount)+' exact matchings')+'</p>':'')+inspectionDetails+
      '<p>Physical continuity is unverified. Intermediate alignment, junction coordinates and depth are unknown.</p><ul>'+
      candidate.reasons.map(reason=>'<li>'+safe(human(reason))+'</li>').join("")+'</ul>'+
      '<div class="table-scroll"><table><thead><tr><th>Feature</th><th>Value</th><th>Evidence and assumptions</th></tr></thead><tbody>'+
      Object.entries(candidate.features).map(([name,feature])=>'<tr><td>'+safe(name.replace(/([A-Z])/g," $1"))+'</td><td>'+
       (feature.value==null?"Unknown":safe(typeof feature.value==="object"?JSON.stringify(feature.value):feature.value))+' '+safe(feature.units)+
       '</td><td>'+safe(human(feature.conflictStatus))+
       '<small>'+safe([...feature.observationIds,...feature.evidenceRefs,...feature.assumptions].join(" · "))+'</small></td></tr>').join("")+
      '</tbody></table></div>'+(candidate.features.trace.conflictStatus==="UNRESOLVED_CONFLICT"?'<p class="caution">Trace reconciliation required. Measurements remain separate from the connector.</p>':'')+
      '<button type="button" class="btn secondary" data-action="inspect-network-sector">Open This Sector for Field Verification</button> '+
      '<button type="button" class="btn secondary" data-action="checklist-candidate">Open Checklist for Candidate</button>'+
      uncertaintyPanel(p,state.measurementPlan?.uncertaintyCapture===candidate.id?
        currentMeasurements(p).config.geometry:{candidateId:candidate.id,search:result.search.limits}):"";
    const archived=p.networkAssessments??[];
    const history=archived.length?'<h3>Frozen network assessments</h3><ul>'+archived.map(snapshot=>'<li>'+safe(snapshot.id)+' · '+
      snapshot.result.candidates.length+' candidates · '+safe(human(snapshot.result.search.status))+' · '+snapshot.result.changes.length+' candidate changes'+
      (E.networkSnapshotStatus(snapshot)==="ARCHIVED_VERSION"?' · archived v1 result':'')+'</li>').join("")+'</ul>':"";
    return '<div class="block"><div class="step">NETWORK RECONSTRUCTION</div><h2>Connection hypotheses</h2>'+
      '<p>Candidate connectors are provisional. Multiple plausible or incomparable alternatives remain unresolved.</p>'+
      '<p><strong>'+count(result.candidates.length)+' directed candidates</strong> across '+count(search.visitedAssetPairs)+' of '+count(result.assetPairCount)+
      ' compatible asset pairs. Inventory universe '+count(result.inventoryPairCount)+' pairs.</p>'+
      (search.unassessedAssetPairs?'<p>'+count(search.unassessedAssetPairs)+' unvisited pairs remain unassessed. Scan order follows canonical identifiers.</p>':'')+
      (search.partiallyAssessedAssetPairs?'<p>'+count(search.partiallyAssessedAssetPairs)+' visited pair is only partially assessed.</p>':'')+
      '<p>'+count(supported)+' documentarily supported · '+count(unresolved)+' unresolved · '+count(excluded)+' outside the direct model · '+
      count(conflicted)+' directed documentary conflicts · '+count(result.conflicts.length)+' constraint conflicts.</p>'+
      '<p>Candidate search '+(search.candidateSearchComplete?"complete":"incomplete")+' · '+
      (coverOnly?'cover-only scan · physical-port matching omitted':'physical-port hypotheses '+safe(human(search.status))+
       (search.hypothesisCount==null?"":' · '+count(search.hypothesisCount)+' feasible')+' · '+count(search.evaluatedHypotheses)+' evaluated.')+'</p>'+
      scanControls+
      (search.reasons.length?'<ul>'+search.reasons.map(reason=>'<li>'+safe(human(reason))+'</li>').join("")+'</ul>':"")+
      (result.conflicts.length?'<ul>'+result.conflicts.map(c=>'<li>'+safe(human(c.code))+'</li>').join("")+'</ul>':"")+
      control+(result.candidates.length?selectCandidate:"")+details+history+'</div>'+engineeringPanel(p,result,candidate);
  }
  function geometryTab(p,network){
    const G=window.SubterraGeometry,values=state.geometryForm;
    const labels=new Map(network.ports.map(port=>[port.id,port.assetId+" / "+port.openingId]));
    const endName=end=>end.portId?labels.get(end.portId):end.assetId+" / cover";
    const selection=(key,entries,fallback)=>select(key,entries,"",values[key]??fallback);
    const candidates=network.candidates.map(c=>[c.id,endName(c.from)+" → "+endName(c.to)]);
    const history=(p.geometryAssessments??[]).map(frozen=>'<button class="btn secondary small" data-action="load-frozen-geometry" data-id="'+safe(frozen.id)+'">'+safe(frozen.id)+'</button>').join(" ");
    const input=dataForm("geometry",'<div class="form-grid">'+field("Network candidate",selection("candidateId",[["","Choose a candidate"],...candidates],state.candidateId??""))+
      field("Physical endpoint reference",selection("reference",Object.keys(G.REF).map(ref=>[ref,human(ref)]),"INTERNAL_INVERT"))+
      field("Buried alignment scenario",selection("scenario",[["","Unresolved between observations"],["straight","Assume straight pipe and constant gradient"]],""))+
      field("Ground surface evaluation",selection("surfaceMode",[["DIRECT","Co-located surface points only"],["LINEAR_PROFILE","Declared linear profile"],
        ["DECLARED_TIN","Declared terrain triangles"]],"DIRECT"))+
      field("Surface model document",txt("surfaceDoc","Required for interpolation",false,values.surfaceDoc))+
      field("Linear profile observation IDs",txt("sampleIds","JSON array of two ground IDs",false,values.sampleIds))+
      field("Terrain triangle observation IDs",txt("triangles","JSON array of three-ID triangles",false,values.triangles))+
      field("Documented local cover-ground ties",txt("coverTies","JSON array of objects with id and ref",false,values.coverTies))+
      '</div>',"Calculate Geometry");
    const sections=new Set((p.geometrySections??[]).map(section=>section.invertId));
    const inverts=p.points.filter(pt=>pt.kind==="PIPE_INVERT"&&pt.normalized&&!sections.has(pt.observationId)&&
      (pt.sourceClass==="FIELD_OBSERVED"||pt.sourceClass==="SIMULATED")).map(pt=>[pt.observationId,pt.assetId+" / "+pt.openingId+" · "+pt.observationId]);
    const sectionForm=inverts.length?'<details><summary>Record a documented cross-section</summary>'+
      dataForm("geometry-section",'<div class="form-grid">'+field("Section invert observation",select("invertId",inverts))+
       field("Section shape",select("shape",[["CIRCULAR","Circular"],["NON_CIRCULAR","Non-circular"],["UNKNOWN","Unknown"]]))+
       field("Internal diameter (m)",number("diameterM","Unknown if blank",false))+
       field("Diameter definition",select("diameterDefinition",[["","Choose definition"],["VERTICAL_INTERNAL","Explicit vertical internal diameter"],["NORMAL_TO_AXIS","Diameter measured normal to pipe axis"]]))+
       field("Wall measurement (m)",number("wallM","Unknown if blank",false))+
       field("Wall relationship",select("wallDefinition",[["","Choose relationship"],["VERTICAL_CROWN_OFFSET","Explicit vertical offset between crowns"],["NORMAL_WALL_THICKNESS","Thickness normal to wall"]]))+
       field("Section evidence reference",txt("evidenceRef","Supporting document ID"))+sourceField()+'</div>',"Record Cross-Section")+'</details>':"";
    const settings=p.points.filter(pt=>pt.kind==="GROUND_SURFACE_POINT"&&pt.normalized).map(pt=>[pt.observationId,"Ground · "+pt.assetId]);
    const coverIds=p.manholes.filter(m=>m.cover.normalized).map(m=>[m.cover.observationId,"Cover · "+m.id]);
    const ids=settings.concat(coverIds);
    const references=ids.length?'<details><summary>Ground and cover observation IDs</summary><ul>'+
      ids.map(([id,label])=>'<li>'+safe(label)+' · <code>'+safe(id)+'</code></li>').join("")+'</ul></details>':"";
    return '<div class="block"><h2>Geometry &amp; Depth</h2>'+
      (candidates.length?input:'<p>Confirm the visible inventory and survey two compatible covers to assess geometry.</p>')+
      references+sectionForm+
      (history?'<h3>Frozen geometry assessments</h3><div>'+history+'</div>':"")+
      (state.geometrySnapshotId?'<p>Viewing immutable snapshot '+safe(state.geometrySnapshotId)+'.</p>':"")+
      (state.geometryConfig?'<button class="btn secondary" data-action="freeze-geometry">Freeze Geometry Assessment</button>':"")+
      (state.geometry?window.SubterraGeometryView.render(state.geometry,state.geometryYaw,state.geometryTilt):"")+
      (state.geometryConfig?uncertaintyPanel(p,state.geometryConfig):"")+'</div>';
  }
  function tabs(networkMode,geometryMode){
    return '<div class="tabs"><button data-tab="survey" class="'+(state.tab==="survey"?"active":"")+'">1 · Total Station</button>'+
      '<button data-tab="verify" class="'+(state.tab==="verify"?"active":"")+'">2 · Field Verification</button>'+
      '<button data-tab="catalog" class="'+(state.tab==="catalog"?"active":"")+'">3 · Field Survey Checklist</button>'+
      '<button data-tab="rounds" class="'+(state.tab==="rounds"?"active":"")+'">4 · Rounds</button>'+
      '<button data-tab="network" class="'+(networkMode?"active":"")+'">5 · Network</button>'+
      '<button data-tab="geometry" class="'+(geometryMode?"active":"")+'">6 · Geometry &amp; Depth</button>'+
      '<button data-tab="exports" class="'+(state.tab==="exports"?"active":"")+'">7 · Deliverables</button></div>';
  }
  function competitionHeader(p){
    return '<header class="demo-masthead"><div class="demo-hero-inner"><div>'+
      '<div class="eyebrow">COMPETITION DEMONSTRATION · SIMULATED SURVEY</div><h1>'+safe(p.name)+'</h1>'+
      '<p>Explore a gravity sewer survey from cover XYZ to bounded connection hypotheses, profiles and engineering deliverables.</p></div>'+
      '<div class="demo-hero-actions">'+demoControls()+'<div class="demo-supplement">'+
      (state.competition.local?'<button class="btn secondary" data-action="return-local">Return to Local Project</button>':"")+
      '<button class="btn secondary" data-action="export">Export JSON</button>'+importControl()+
      '</div></div></div></header>';
  }
  function main(p,r){
    const preview=state.competition;
    if(preview&&state.tab==="competition"){
      const network=reportNetwork(p);
      return competitionHeader(p)+'<main class="demo-overview-layout">'+tabs(false,false)+
        Competition.render(p,preview.bundle,network,engineeringResult(p,network),r.score,preview.index)+'</main>';
    }
    const networkMode=state.tab==="network",geometryMode=state.tab==="geometry",checklistMode=state.tab==="catalog";
    const network=networkMode||geometryMode?reportNetwork(p):null;
    const candidate=network?.candidates.find(c=>c.id===state.candidateId)??null;
    const mapProject=candidate?{...p,pair:[candidate.from.assetId,candidate.to.assetId]}:p;
    const status=r.score===null?"Awaiting ≥ 2 surveyed manholes":
      r.route?.hiddenAlignmentUnquantified?"Hidden alignment unresolved — hypothesis":"Trace evidence recorded — check provenance";
    const sim=p.simulationFlag;
    const simBanner=sim?'<div class="sim-banner"><strong>SIMULATED — NOT A REAL FIELD SURVEY</strong><span>'+
      (isNcsf(p)?'NCSF · 87 historical manhole coordinates · ROUND-0'+demoStage(p)+'/03. ':'')+
      (r.survey.historicalVerticalDatum?.status==='UNCONFIRMED'?' Historical vertical datum unconfirmed. Working elevation reference is simulated. ':'')+
      'Simulated evidence cannot establish field accuracy.</span></div>':'';
    const mapToggle=isNcsf(p)?'<button class="btn secondary small" data-action="map-scope">'+
      (state.mapScope==="sector"?"View All 87 Manholes":"Zoom to Pipe 56")+'</button>':'';
    const header='<header class="app-header"><div><div class="eyebrow">SANITARY / STORMWATER · XYZ RECONSTRUCTION ENGINE</div>'+
      '<h1>'+safe(p.name)+'</h1><p>'+safe(p.network.toUpperCase())+' · '+safe(r.survey.frame?.horizontalCrs??'FRAME REQUIRED')+' · '+
      safe(r.survey.frame?.verticalReference)+' · '+(sim?'SYNTHETIC TS DATA':'Total Station First')+'</p></div>'+
      '<div class="header-actions">'+demoControls()+
      '<button class="btn secondary" data-action="export">Export JSON</button>'+
      importControl()+'</div></header>';
    return (preview?competitionHeader(p):header)+simBanner+
      '<div class="workspace'+(checklistMode?' workspace-checklist':'')+'"><div class="confidence-wrapper">'+(networkMode||geometryMode?
        '<aside class="confidence-col"><div class="panel-head">NETWORK INVENTORY</div><p>'+network.assets.length+
        ' surveyed assets · '+network.ports.length+' recorded ports</p><p class="technical-note">Initial candidates remain provisional until supported by attributable evidence.</p></aside>':
        dashboard(p,r))+'</div>'+
      '<main class="workspace-main">'+(geometryMode||checklistMode?"":'<div class="map-panel"><div class="map-title"><strong>'+(networkMode?'NETWORK CANDIDATE':'RECONSTRUCTED ROUTE')+'</strong>'+
      '<span>'+safe(networkMode?"Provisional inspection":status)+'</span>'+mapToggle+'</div>'+mapSvg(mapProject,r,candidate,networkMode)+
      (networkMode?'':'<div class="map-legend"><span><i style="background:'+color(r.score)+'"></i>One active route · score '+
      (r.score===null?"—":n(r.score,1))+'</span><span>'+safe(r.status.replaceAll("_"," "))+'</span></div>')+'</div>')+
      tabs(networkMode,geometryMode)+
      (state.tab==="exports"?engineeringExports(p):geometryMode?geometryTab(p,network):networkMode?networkTab(p,network,candidate):state.tab==="verify"?(r.route?verifyTab(p,r):surveyTab(p,r)):
      state.tab==="catalog"?catalogTab(p):state.tab==="rounds"?roundsTab(p,r):surveyTab(p,r))+
      '<footer class="application-footer">SUBTERRA v2.8 · Deterministic calculations · No AI · Simulation is NOT a real survey. Live mobile sync is not implemented.</footer></main>'+
      '<aside class="tasks-wrapper">'+(networkMode||geometryMode?'':tasks(p,r))+'</aside></div>';
  }
  function render(){
    if(!state.p||state.formOpen){el.innerHTML=projectView()+'<div class="notification" id="notification" hidden></div>';return;}
    let r;try{r=E.assess(state.p);}catch(err){el.innerHTML='<div class="start"><h1>Input validation error</h1><p>'+safe(err.message)+'</p><button data-action="reset">Start new project</button></div>';return;}
    el.innerHTML=main(state.p,r)+'<div class="notification" id="notification" hidden></div>';
  }
  function toData(form){return Object.fromEntries(new FormData(form).entries());}
  function parseNums(obj,keys){
    const out={...obj};for(const k of keys)out[k]=obj[k]==null||obj[k]===""?null:Number(obj[k]);return out;
  }
  function doForm(name,data){
    const p=state.p;
    if(name==="create"){
      if(state.storageDirty)throw Error("Export unsaved changes before creating a project.");
      if(state.storedBytes!==null&&!window.confirm("Replace the active local project with this new project? A valid prior copy is kept for recovery."))return;
      if(state.storedBytes===null&&state.competition&&p!==state.competition.baseline&&
         !window.confirm("Discard edits to the demo preview and create a real project?"))return;
      const a=E.project({...data,frame:frameFromForm(data),targetXY:Number(data.targetXY),targetZ:Number(data.targetZ)});state.tab="survey";update(a,"New v2 project created. Survey ALL visible manholes first.",null,null,true);return;}
    if(!p)throw Error("Create a project first");
    if(name==="frame"){update(E.registerFrame(p,frameFromForm(data)),"Survey frame registered.");return;}
    if(name==="benchmark"){update(E.documentBenchmark(p,data.frameId,data.documentRef),"Benchmark document reference recorded.");return;}
    if(name==="control"){update(E.addControl(p,observationFromForm(data)),"Control observation recorded. Independent verification remains unestablished.");return;}
    if(name==="reconcile"){update(E.reconcileReference(p,data.observationId,{ref:data.reference,sourceFrame:sourceIdentity(data.sourceFrameChoice),horizontalUnit:"m",verticalUnit:"m"}),"Reference reconciliation documented.");return;}
    if(name==="manhole"){
      let next=E.addManhole(p,{...observationFromForm(data),method:"TOTAL_STATION"});
      if(next.manholes.length===2&&p.pair.length!==2)next=E.setPair(next,next.manholes[0].id,next.manholes[1].id);
      update(next,"Cover XYZ recorded with its source classification.");return;
    }
    if(name==="pair"){update(E.setPair(p,data.from,data.to),"Active sector selected; Round 0 remains a hypothesis.");return;}
    if(name==="opening"){update(E.addOpening(p,data.manholeId,parseNums(data,["diameterMm"])),"Physical opening registered.");return;}
    if(name==="point"){
      const raw=observationFromForm(data);
      if(raw.openingRef){const [m,o]=JSON.parse(raw.openingRef);raw.manholeId=m;raw.openingId=o;}
      update(E.addPoint(p,raw),"XYZ measurement recorded with method and precision.");return;
    }
    if(name==="evidence"){
      const [assetId,openingId]=data.portRef?JSON.parse(data.portRef):[];
      update(E.evidence(p,{...data,directSpan:data.directSpan==="yes",spatialConflict:data.spatialConflict==="yes",port:{assetId,openingId}}),
        "Evidence source registered and awaiting documented review.");return;
    }
    if(name==="engineering-declaration"){
      const next=window.SubterraInference.declare(p,JSON.parse(data.declaration));
      window.SubterraInference.assess(next,next.engineeringDeclarations.at(-1),state.networkLimits);
      state.engineeringArchive=null;update(next,"Engineering declaration recorded.");return;
    }
    if(name==="engineering-bound"){
      const declaration=p.engineeringDeclarations?.at(-1);
      const point=reportNetwork(p).observations.find(r=>r.observationId===data.observationId);
      if(!declaration||!point||!point.normalized||!String(data.reference||"").trim())
        throw Error("Select a compatible observation and document the bound");
      const domain=["Low","High"].map(end=>["X","Y","Z"].map(axis=>Number(data[axis+end])));
      if(["Low","High"].some(end=>["X","Y","Z"].some(axis=>!String(data[axis+end]??"").trim())))
        throw Error("Supply all bound coordinates");
      if(!["x","y","z"].every((axis,i)=>point.normalized[axis]>=domain[0][i]&&point.normalized[axis]<=domain[1][i]))
        throw Error("The declared bound must contain the observed point");
      const next={...declaration,revision:declaration.revision+1,date:new Date().toISOString(),author:data.author,
        bounds:[...declaration.bounds.filter(b=>b.observationId!==point.observationId),
          {observationId:point.observationId,domain,unit:"m",frame:point.normalized.frame,reference:data.reference}]};
      state.engineeringArchive=null;update(window.SubterraInference.declare(p,next),"Bound documented and inference reassessed.");return;
    }
    if(name==="network"){
      const applied=N.limits({...parseNums(data,Object.keys(N.LIMITS)),mode:reportNetwork(p).search.limits.mode});
      const next=E.saveNetworkAssessment(p,applied);
      if(new Blob([JSON.stringify(next)]).size>PROJECT_FILE_LIMIT)
       throw Error("This snapshot would exceed the project export/import limit. Reduce network search limits before freezing.");
      state.networkLimits=applied;
      update(next,"Network assessment frozen with its search limits and change record.");return;
    }
    if(name==="candidate"){state.candidateId=data.candidateId||null;render();return;}
    if(name==="geometry-section"){
      update(window.SubterraGeometry.addSection(p,parseNums(data,["diameterM","wallM"])),"Documented cross-section recorded.");return;
    }
    if(name==="geometry"){
      const readList=value=>value?.trim()?JSON.parse(value):[];
      const options={candidateId:data.candidateId,reference:data.reference,straight:data.scenario==="straight",search:reportNetwork(p).search.limits,
       surface:{mode:data.surfaceMode,documentationRef:data.surfaceDoc,covers:readList(data.coverTies),
        ...(data.surfaceMode==="LINEAR_PROFILE"?{sampleIds:readList(data.sampleIds)}:{}),
        ...(data.surfaceMode==="DECLARED_TIN"?{triangles:readList(data.triangles)}:{})}};
      state.geometry=E.assessGeometry(p,options);state.geometryConfig=options;state.geometryForm=data;state.geometrySnapshotId=null;render();return;
    }
    if(name==="uncertainty"){
      const advanced=data.advanced?.trim()?JSON.parse(data.advanced):{};
      if(!advanced||typeof advanced!=="object"||Array.isArray(advanced))throw Error("Supply additional declarations as one JSON object");
      const config=window.SubterraUncertainty.options({geometry:JSON.parse(data.geometry),acquisitionRound:data.acquisitionRound||null,
        declarations:{...advanced,independenceRef:data.independence.trim()||null,isotropyRef:data.isotropy.trim()||null,
          axisIndependenceRef:data.axisIndependence.trim()||null,jointNormalRef:data.jointNormal.trim()||null,
          coverageFactor:Number(data.coverageFactor)}});
      const result=E.assessUncertainty(p,config);
      state.uncertainty={config,result,archiveId:null};
      state.uncertaintyDraft={id:config.geometry.candidateId,value:config.declarations};
      if(state.measurementPlan?.config.selection.candidateId===config.geometry.candidateId&&!state.measurementPlan.archive){
        state.measurementPlan.config=window.SubterraMeasurements.options({...state.measurementPlan.config,geometry:config.geometry,declarations:config.declarations});
        state.measurementPlan.project=null;
        state.measurementPlan.uncertaintyCapture=null;
      }
      render();return;
    }
    if(name==="review"){update(E.reviewEvidence(p,data),"Evidence decision recorded.");return;}
    if(name==="filter"){state.filter=String(data.query||"");state.section=String(data.section||"ALL");render();return;}
    if(name==="checklist-scope"){
      state.checklistOpen=null;state.measurementPlan=null;update(C.setSelection(p,JSON.parse(data.selection)));return;
    }
    if(name==="checklist-methods"){
      update(C.setMethods(p,Object.keys(C.METHODS).filter(method=>data["method_"+method]==="on")),"Available methods recorded.");return;
    }
    if(name==="checklist-disposition"){
      const next=C.setDecision(p,checklistContext(p),data.taskId,data.disposition,data.reason);
      state.checklistOpen=null;update(next,"Checklist disposition recorded.");return;
    }
    if(name==="checklist-capture"){
      const raw=parseNums(observationFromForm(data),["diameterM","wallM","diameterMm"]);
      const recommended=state.measurementPlan?.captureTaskId===data.taskId;
      const engineering=state.engineeringCapture===data.taskId;
      const next=C.capture(p,checklistContext(p),data.taskId,{...raw,directSpan:data.directSpan==="yes",
        sourceOnly:data.sourceOnly==="true",confirm:data.confirm==="on",documentUncertainty:data.documentUncertainty==="yes"});
      const kind=JSON.parse(data.taskId)[0];
      if(!["TRACE","OPENING_INVENTORY"].includes(kind)||data.confirm==="on")state.checklistOpen=null;
      if(recommended){state.measurementPlan.captureTaskId=null;state.checklistOpen=null;}
      if(engineering){state.engineeringCapture=null;state.tab="network";state.checklistOpen=null;}
      update(next,engineering?"Observation captured. Document its independent bound if available.":
        "Checklist record saved. Current assessments will use eligible evidence.");
      if(recommended)el.querySelector("[data-measurement-panel]")?.scrollIntoView({block:"start"});
      return;
    }
    if(name==="checklist-description"){
      update(C.saveDescriptive(p,data.fieldId,JSON.parse(data.scope),data),"Descriptive note recorded.");return;
    }
    if(name==="measurement-effort"){
      const action=recommendedAction(p,data.actionId),numbers=parseNums(data,["personMinutes","crewSize","incrementalCost"]);
      const cost=numbers.incrementalCost==null?null:{amount:numbers.incrementalCost,currency:data.currency};
      update(window.SubterraMeasurements.setEffort(p,action.id,{...numbers,cost}),"Scoped effort and cost declaration saved.");return;
    }
    if(name==="measurement-trace"){
      const action=recommendedAction(p,data.actionId);
      if(!action.trace?.edgeId)throw Error("Select a current physical trace candidate");
      update(window.SubterraMeasurements.setTraceAuthorization(p,{...data,edgeId:action.trace.edgeId}),
        "Trace suitability and non-entry authorization recorded.");return;
    }
  }
  document.addEventListener("submit",e=>{
    const form=e.target.closest("form[data-form]");if(!form)return;
    e.preventDefault();
    try{doForm(form.dataset.form,toData(form));}catch(err){notify(err.message||String(err));}
  });
  document.addEventListener("click",e=>{
    const target=e.target.closest("[data-tab],[data-action]");if(!target)return;
    const action=target.dataset.action,p=state.p;
    try{
      if(target.dataset.tab){
        state.tab=target.dataset.tab;
        if(state.tab==="catalog")state.checklistMode="focused";
        if(state.competition&&["geometry","exports"].includes(state.tab)&&!state.geometry)exploreCompetitionGeometry();
        render();return;
      }
      if(action==="competition-complete"||action==="competition-replay"||action==="competition-stage"){
        const index=action==="competition-stage"?Number(target.dataset.index):action==="competition-replay"?0:3;
        void openCompetition(index).catch(err=>notify(err.message||String(err)));return;
      }
      if(action==="competition-geometry"){exploreCompetitionGeometry();state.tab="geometry";render();return;}
      if(action==="competition-inspect"){openCompetitionNetwork();return;}
      if(action==="return-local"){returnFromCompetition();return;}
      if(action==="start-real"){state.formOpen=true;render();return;}
      if(action==="cancel-real"){state.formOpen=false;render();return;}
      if(action==="checklist-item"){
        const {item:id,mode}=target.dataset;
        state.checklistOpen=state.checklistOpen?.id===id&&state.checklistOpen.mode===mode?null:{id,mode};
        render();return;
      }
      if(action==="checklist-candidate"){
        const selected=reportNetwork(p).candidates.find(candidate=>candidate.id===state.candidateId);
        if(!selected)throw Error("Select a current network candidate");
        state.tab="catalog";state.checklistMode="focused";state.checklistOpen=null;state.measurementPlan=null;
        update(C.setSelection(p,{candidateId:selected.id}));return;
      }
      if(action==="engineering-freeze"){
        update(freezeEngineering(p),"Engineering assessment frozen.");return;
      }
      if(action==="engineering-replay"){
        const snapshot=p.engineeringAssessments?.find(s=>s.id===target.dataset.id);
        if(!snapshot)throw Error("Engineering assessment not found");
        state.engineeringArchive={id:snapshot.id,result:window.SubterraInference.replay(snapshot)};
        render();return;
      }
      if(action==="engineering-live"){
        state.engineeringArchive=null;render();return;
      }
      if(action==="engineering-capture"){
        if(state.engineeringArchive)throw Error("A frozen assessment cannot authorize acquisition");
        const recommendation=engineeringResult(p,reportNetwork(p))?.scopes.find(s=>s.id===target.dataset.id)?.measurement;
        const capture=recommendation?.capture;
        if(recommendation?.status!=="READY"||!capture||capture.type!=="CHECKLIST")
          throw Error("Current access and measurement prerequisites are unmet");
        const saved=freezeEngineering(p);
        state.tab="catalog";state.checklistMode="focused";state.measurementPlan=null;
        state.engineeringCapture=capture.taskId;state.checklistOpen={id:capture.taskId,mode:capture.mode,observationId:capture.observationId};
        update(C.setSelection(saved,capture.selection));
        moveToCapture(capture.taskId);return;
      }
      if(action==="assess-measurements"){
        const prior=state.measurementPlan,config=prior&&!prior.archive?prior.config:measurementConfig(p);
        state.measurementPlan={config,result:prior?.archive?null:prior?.result,project:null,archive:null};
        currentMeasurements(p);render();return;
      }
      if(action==="measurement-capture"){
        const recommendation=recommendedAction(p,target.dataset.id),capture=recommendation.capture;
        if(recommendation.status!=="READY"||!capture)throw Error("The prerequisites for this action are not satisfied");
        const frozen=window.SubterraMeasurements.freeze(p,state.measurementPlan.config,true);
        const canRetain=frozen===p||new Blob([JSON.stringify(frozen)]).size<=PROJECT_FILE_LIMIT;
        const captureProject=canRetain?frozen:p;
        const openCapture=next=>{
          if(next===p)render();
          else update(next);
          if(!canRetain)notify("The starting assessment exceeds the project interchange limit. Capture remains available.");
        };
        if(capture.type==="SURVEY"){
          state.tab="survey";openCapture(captureProject);
          const controls=el.querySelector(".survey-controls details")??[...el.querySelectorAll("summary")]
            .find(s=>s.textContent==="Survey frames and control")?.parentElement;
          if(controls){controls.open=true;controls.scrollIntoView({block:"start"});}
          return;
        }
        if(capture.type==="UNCERTAINTY"){
          state.measurementPlan.uncertaintyCapture=capture.candidateId;
          state.uncertaintyDraft={id:capture.candidateId,value:state.measurementPlan.config.declarations};
          state.tab="network";state.candidateId=capture.candidateId;state.uncertainty=null;openCapture(captureProject);
          el.querySelector("[data-uncertainty-panel]")?.scrollIntoView({block:"start"});return;
        }
        state.checklistOpen={id:capture.taskId,mode:capture.mode,observationId:capture.observationId};
        state.measurementPlan.captureTaskId=capture.taskId;
        openCapture(I.canonical(capture.selection)===I.canonical(checklistSelection(p))?
          captureProject:C.setSelection(captureProject,capture.selection));
        moveToCapture(capture.taskId);return;
      }
      if(action==="freeze-measurements"){
        const plan=currentMeasurements(p);
        if(!plan||plan.archive)throw Error("Calculate the current recommendations first");
        const next=window.SubterraMeasurements.freeze(p,plan.config);
        if(new Blob([JSON.stringify(next)]).size>PROJECT_FILE_LIMIT)throw Error("The snapshot would exceed the 64 MiB project interchange limit");
        update(next,"Measurement assessment frozen in the project JSON.");return;
      }
      if(action==="load-measurements"){
        const record=p.measurementAssessments?.find(item=>item.id===target.dataset.id);
        if(!record)throw Error("Frozen measurement assessment not found");
        state.measurementPlan={project:p,config:record.config,result:window.SubterraMeasurements.replay(record),archive:record.id,changes:[]};
        render();return;
      }
      if(action==="checklist-clear"){
        state.checklistOpen=null;update(C.clearDecision(p,target.dataset.item),"Checklist disposition cleared.");return;
      }
      if(action==="checklist-full"||action==="checklist-focused"||action==="checklist-catalog-ref"){
        state.checklistMode=action==="checklist-focused"?"focused":"full";
        state.filter=action==="checklist-catalog-ref"?target.dataset.id:"";
        state.section="ALL";render();return;
      }
      if(action==="checklist-download-mapping"){
        if(!state.catalog)throw Error("The catalog mapping is unavailable");
        downloadJson("SUBTERRA_Catalog_Implementation_v1.json",state.catalog,2);return;
      }
      if(action==="load-ncsf-demo"){void loadSimulationStage(isNcsf(p)&&!S.summary(p).frame?demoStage(p):0,true).catch(err=>notify(err.message||String(err)));return;}
      if(action==="demo-next"){
        if(!isNcsf(p))throw Error("No NCSF demonstration project is active");
        void loadSimulationStage(demoStage(p)+1,false).catch(err=>notify(err.message||String(err)));return;
      }
      if(action==="demo-stage"){
        if(!isNcsf(p))throw Error("No NCSF demonstration project is active");
        void loadSimulationStage(Number(target.dataset.index),false).catch(err=>notify(err.message||String(err)));return;
      }
      if(action==="historic-compare"){void compareHistoricalPipe56().catch(err=>notify(err.message||String(err)));return;}
      if(action==="map-scope"){state.mapScope=state.mapScope==="sector"?"site":"sector";render();return;}
      if(action==="rotate-geometry"||action==="tilt-geometry"){
        if(!state.geometry)return;
        if(action==="rotate-geometry")state.geometryYaw=(state.geometryYaw+Number(target.dataset.angle)+360)%360;
        else state.geometryTilt=state.geometryTilt>=60?12:state.geometryTilt+12;
        el.querySelector('[data-geometry="three-d"]').outerHTML=window.SubterraGeometryView.threeD(state.geometry,state.geometryYaw,state.geometryTilt);
        return;
      }
      if(action==="freeze-geometry"){
        if(!state.geometryConfig)throw Error("Calculate the current geometry first");
        const next=E.saveGeometryAssessment(p,state.geometryConfig);
        if(new Blob([JSON.stringify(next)]).size>PROJECT_FILE_LIMIT)throw Error("The snapshot would exceed the 64 MiB project interchange limit");
        const saved=next.geometryAssessments.at(-1);
        update(next,"Geometry assessment frozen and available in the project JSON.",saved);
        return;
      }
      if(action==="load-frozen-geometry"){
        const snapshot=p.geometryAssessments?.find(item=>item.id===target.dataset.id);
        if(!snapshot)throw Error("Frozen geometry assessment not found");
        state.geometry=window.SubterraGeometry.replay(snapshot);state.geometryConfig=null;state.geometrySnapshotId=snapshot.id;render();return;
      }
      if(action==="freeze-uncertainty"){
        if(!state.uncertainty||state.uncertainty.archiveId)throw Error("Calculate a current assessment first");
        const next=E.saveUncertaintyAssessment(p,state.uncertainty.config);
        if(new Blob([JSON.stringify(next)]).size>PROJECT_FILE_LIMIT)throw Error("The snapshot would exceed the 64 MiB project interchange limit");
        update(next,"Uncertainty assessment frozen and available in the project JSON.",null,next.uncertaintyAssessments.at(-1));return;
      }
      if(action==="load-uncertainty"){
        const record=p.uncertaintyAssessments?.find(item=>item.id===target.dataset.id);
        if(!record)throw Error("Frozen uncertainty assessment not found");
        state.uncertainty={config:record.config,result:window.SubterraUncertainty.replay(record),archiveId:record.id};
        state.uncertaintyDraft={id:record.config.geometry.candidateId,value:record.config.declarations};
        render();return;
      }
      if(action==="full-cover-scan"){
        const applied=N.completeCoverScanOptions(reportNetwork(p).assetPairCount);
        state.network=E.assessNetwork(p,applied);
        state.networkLimits=applied;state.candidateId=null;render();
        notify("Complete cover-pair scan prepared for inspection.");return;
      }
      if(action==="port-candidate-scan"){
        state.networkLimits=state.competition?.bundle.search??{};state.network=null;state.candidateId=null;render();return;
      }
      if(action==="inspect-network-sector"){
        const candidate=reportNetwork(p).candidates.find(c=>c.id===state.candidateId);
        if(!candidate)throw Error("Select a current network candidate");
        state.tab="verify";
        update(E.setPair(p,candidate.from.assetId,candidate.to.assetId),"Sector opened for field verification.");return;
      }
      if(action==="surface-complete"){
        if(window.confirm("Confirm the visible manhole inventory for this assessment. For field work, use Total Station XYZ for every visible manhole.")){const next=E.setSurfaceSurveyComplete(p,true);
          if(E.assess(next).route)update(E.nextRound(next),"Assessment round saved as a provisional hypothesis.");
          else update(next,"Inventory recorded. Resolve coordinate quarantine before calculating the route.");}
        return;
      }
      if(action==="inventory"){
        const mh=p.manholes.find(x=>x.id===target.dataset.id);
        update(E.inventory(p,target.dataset.id,!mh.inventoryComplete),"Opening inventory status updated.");return;
      }
      if(action==="next-round"){update(E.nextRound(p),"New immutable verification round saved; score recalculated.");return;}
      if(action==="accept"){
        const value=window.prompt("Reason for accepting the current evidence score (remaining risks will be recorded):","Current evidence accepted for preliminary planning");
        if(value===null)return;
        update(E.accept(p,value),"Accepted with outstanding verification limitations; resume whenever needed.");return;
      }
      if(action==="resume"){update({...p,accepted:null},"Verification rounds resumed.");return;}
      if(action==="reset"){
        if(state.competition){state.formOpen=true;render();return;}
        if(window.confirm("Replace this local v2 project? Export a JSON copy first if required.")){
          if(state.storageDirty)throw Error("Export the unsaved project and reload before replacing it.");
          state.storedBytes=Storage.write(localStorage,state.storedBytes,null,{checkpoint:true,preserveActive:!state.storageRecovery});
          state.storageRecovery=false;fieldStatus();state.p=null;state.network=null;state.networkLimits={};state.candidateId=null;state.tab="survey";render();
        }return;
      }
      if(action==="export"){
        if(!p)return;
        downloadJson("SUBTERRA_v2_"+p.name.replace(/[^a-z0-9_-]+/gi,"_").slice(0,32)+".json",p);return;
      }
      if(action==="deliverable"){if(p)exportDeliverable(p,target.dataset.format);return;}
      if(action==="restore-local"){
        const recovered=Storage.previous(localStorage);
        if(!recovered)throw Error("No previous local project is available. Choose a project JSON or backup.");
        if(state.storageDirty)throw Error("Export the unsaved project and reload before replacing it.");
        if(p&&!state.storageRecovery&&!window.confirm("Restore the previous local project and keep the current saved project as recovery?"))return;
        state.tab="survey";update(recovered,"Previous local project restored.",null,null,true);return;
      }
    }catch(err){notify(err.message||String(err));}
  });
  document.addEventListener("change",async e=>{
    if(e.target.id==="importStation"){
      const file=e.target.files?.[0];if(!file||!state.p)return;
      try{
        if(file.size>3*1024*1024)throw Error("CSV exceeds 3 MB");
        let next=state.p;
        const declaredFrame=sourceIdentity(document.getElementById("csvSourceFrame")?.value);
        const declaredMetres=document.getElementById("csvMetricDeclaration")?.checked;
        const rows=I.surveyCsv(await file.text());
        if(state.p!==next)throw Error("The active project changed while reading the CSV");
        for(const row of rows){
          const raw={...row,sourceFrame:row.sourceFrame??declaredFrame,
            horizontalUnit:row.horizontalUnit??(declaredMetres?"m":null),verticalUnit:row.verticalUnit??(declaredMetres?"m":null),
            uncertaintyUnit:row.uncertaintyUnit??(declaredMetres?"m":null),
            horizontalUncertaintyDefinition:row.horizontalUncertaintyDefinition??(declaredMetres?S.HORIZONTAL:null),
            verticalUncertaintyDefinition:row.verticalUncertaintyDefinition??(declaredMetres?S.VERTICAL:null)};
          next=row.pointDefinition==="COVER_CENTER"?E.addManhole(next,{...raw,id:row.assetId}):
            E.addPoint(next,{...raw,kind:row.pointDefinition,manholeId:row.assetId});
        }
        const count=rows.length;
        if(next.manholes.length>=2&&next.pair.length!==2)next=E.setPair(next,next.manholes[0].id,next.manholes[1].id);
        update(next,count+" survey observations imported. Review coordinate quarantine and confirm the visible inventory.");
      }catch(err){notify("Station CSV rejected: "+String(err.message||err));}
      return;
    }
    if(e.target.id!=="importProject")return;
    const file=e.target.files?.[0];if(!file)return;
    try{
      if(file.size>PROJECT_FILE_LIMIT)throw Error("Project JSON file larger than 64 MiB");
      const before=state.p;
      const p=Storage.restore(await file.text());
      if(state.p!==before)throw Error("The active project changed while reading the backup. Select the file again.");
      if(state.storageDirty)throw Error("Export the unsaved project and reload before replacing it.");
      if(state.competition&&state.storedBytes!==null&&!window.confirm("Replace the saved local project with this validated project file?"))return;
      state.tab="survey";update(p,"SUBTERRA v2 project imported",null,null,true);
    }catch(err){notify(err.message||String(err));}
    finally{e.target.value="";}
  });
  async function init(){
    try{
      const saved=Storage.load(localStorage);
      state.p=saved.project;state.storedBytes=saved.active;state.storageRecovery=saved.recovery||!!saved.error;
      state.lastError=saved.error;
    }catch(error){state.lastError="Browser storage is unavailable. "+error.message;}
    offlineWorkspace();
    try{
      const res=await fetch("data/field-catalog-v2.json?v=2.0",{cache:"no-store"});
      if(!res.ok)throw Error("Checklist could not be loaded: HTTP "+res.status);
      const bytes=await res.text();
      if(I.hashText(bytes)!==C.CATALOG_HASH)throw Error("Field catalog digest differs from the versioned implementation mapping");
      state.catalog=C.mapping(JSON.parse(bytes));
    }catch(err){state.lastError=String(err.message||err);}
    const directDemo=/(?:[?&])demo=ncsf(?:&|$)/i.test(window.location?.search||"");
    try{
      if(isNcsf(state.p)){
        await repairPinnedNcsf();
        state.mapScope="sector";state.tab=state.p.demo.stage>0?"rounds":"survey";
      }else if(directDemo){
        await loadSimulationStage(0,!!state.p||state.storageRecovery);
      }else if(Competition&&!state.p&&!state.storageRecovery&&state.storedBytes===null&&!localStorage.getItem(Storage.RECOVERY)){
        await openCompetition(3);
        return;
      }
    }catch(error){state.lastError=String(error.message||error);}
    render();if(state.lastError)notify(state.lastError);
  }
  init();
})();
