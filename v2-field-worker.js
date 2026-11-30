/* Same-origin offline field workspace. Change the release for every shell revision. */
"use strict";
const scope=new URL(self.registration.scope);
const namespace="subterra-field-"+scope.pathname+"-";
const release=namespace+"competition.1";
const paths=[
 "index.html","v2.css?v=2.11",
 ...["integrity","survey","network","geometry","engine","geometry-view","checklist","checklist-view","uncertainty","uncertainty-view",
  "measurements","measurements-view"].map(name=>"v2-"+name+".js?v=2.8"),
 ...["inference-math","inference","inference-view"].map(name=>"v2-"+name+".js?v=2.9"),
 ...["project-storage","deliverables"].map(name=>"v2-"+name+".js?v=2.10"),
 "v2-app.js?v=2.11","v2-competition-demo.js?v=1",
 "data/demo/Ridgeway_Gravity_15.json?v=1","data/demo/NCSF_87_MH_Pipe56_Four_Rounds.json?v=2.1",
 "data/field-catalog-v2.json?v=2.0"
];
const urls=new Set(paths.map(path=>new URL(path,scope).href));
const entry=new URL("index.html",scope).href;
self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(release);
  try{
   await cache.addAll([...urls].map(url=>new Request(url,{cache:"reload"})));
  }catch(error){
   await caches.delete(release);
   throw error;
  }
 })());
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(key=>key.startsWith(namespace)&&key!==release).map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==scope.origin)return;
 const navigation=request.mode==="navigate"&&(url.pathname===scope.pathname||url.pathname===new URL(entry).pathname);
 const key=navigation?entry:url.href;
 if(urls.has(key))event.respondWith(caches.open(release).then(async cache=>(await cache.match(key))??fetch(request)));
});
