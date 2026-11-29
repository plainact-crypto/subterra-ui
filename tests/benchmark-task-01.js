/* Local computational benchmark. The clock covers assessment only, not fixture construction or snapshot serialization. */
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {performance}=require("node:perf_hooks"),{frame,metric}=require("./survey-fixtures.cjs");
const root=path.resolve(__dirname,".."),read=file=>fs.readFileSync(path.join(root,file),"utf8"),window={};
for(const file of ["v2-integrity.js","v2-survey.js","v2-network.js","v2-engine.js"])new Function("window",read(file))(window);
const E=window.SubterraV2;
function synthetic(count,ports){
 let p=E.project({name:"Synthetic performance fixture",frame,targetXY:.03,targetZ:.025});
 for(let i=0;i<count;i++){
  const asset="SITE-"+String(i).padStart(3,"0");
  p=E.addManhole(p,{...metric,id:asset,x:i*7,y:(i%5)*3,z:100+i,method:"TOTAL_STATION",sourceClass:"SIMULATED"});
  if(ports){
   for(let j=0;j<ports;j++)p=E.addOpening(p,asset,{id:"P"+j,role:i?"INLET":"OUTLET",sourceClass:"SIMULATED"});
   p=E.inventory(p,asset,true);
  }
 }
 return E.setSurfaceSurveyComplete(p,true);
}
const ncsf=E.importSimulationStage(read("data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json"),0);
const full={assetPairs:5000,candidates:10000};
const cases=[
 ["Synthetic 5 covers",synthetic(5,0),{}],
 ["Synthetic 25 covers",synthetic(25,0),full],
 ["Synthetic 50 covers",synthetic(50,0),full],
 ["Synthetic 2 assets x 4 ports",synthetic(2,4),{}],
 ["NCSF 87 covers default",ncsf,{}],
 ["NCSF 87 covers full pair universe",ncsf,full]
];
console.log(JSON.stringify({node:process.version,os:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model,
 availableLogicalCpus:os.availableParallelism(),warmups:1,samples:5,scope:"assessment wall clock, fixture construction and serialization excluded"}));
for(const [name,p,options] of cases){
 E.assessNetwork(p,options);
 const times=[];
 let result;
 for(let i=0;i<5;i++){
  const start=performance.now();
  result=E.assessNetwork(p,options);
  times.push(performance.now()-start);
 }
 times.sort((a,b)=>a-b);
 const search=result.search;
 console.log(JSON.stringify({name,assets:result.assets.length,universe:result.assetPairCount,visited:search.visitedAssetPairs,
  candidates:result.candidates.length,physicalEdges:result.physicalEdges.length,status:search.status,hypotheses:search.hypothesisCount,
  visitedSearchNodes:search.visitedNodes,limits:search.limits,
  ms:{min:Number(times[0].toFixed(2)),median:Number(times[2].toFixed(2)),max:Number(times[4].toFixed(2))}}));
}
