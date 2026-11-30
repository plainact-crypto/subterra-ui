/* Chart rendering for the TASK 02 geometry workspace. */
(function(root){
"use strict";
const G=root.SubterraGeometry, W=720, H=300, PAD=58;
const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const name=value=>String(value??"").replaceAll("_"," ").toLowerCase();
const number=value=>Number.isFinite(value)?value.toFixed(3):"Unknown";
const observations=result=>[...result.observations,...result.trace.points].filter(item=>item.value);
const extent=values=>{
 const min=values.length?values.reduce((a,b)=>Math.min(a,b)):0;
 const max=values.length?values.reduce((a,b)=>Math.max(a,b)):1;
 return min===max?[min-.5,max+.5]:[min,max];
};
const tick=(n,d=1)=>n.toFixed(d);
function viewport(pairs,equal){
 const [x0,x1]=extent(pairs.map(p=>p[0])),[y0,y1]=extent(pairs.map(p=>p[1]));
 const xs=(W-2*PAD)/(x1-x0),ys=(H-2*PAD)/(y1-y0),scale=Math.min(xs,ys);
 return ([x,y])=>[W/2+(x-(x0+(x1-x0)/2))*(equal?scale:xs),H/2-(y-(y0+(y1-y0)/2))*(equal?scale:ys)];
}
const line=([x1,y1],[x2,y2],kind)=>'<line class="'+kind+'" x1="'+tick(x1,3)+'" y1="'+tick(y1,3)+'" x2="'+tick(x2,3)+'" y2="'+tick(y2,3)+'"/>';
const circle=([x,y],kind,label)=>'<circle class="'+kind+'" cx="'+tick(x,3)+'" cy="'+tick(y,3)+'" r="4"><title>'+escape(label)+'</title></circle>';
const label=(x,y,text)=>'<text x="'+x+'" y="'+y+'">'+escape(text)+'</text>';
const mark=item=>item.effectiveReference!==undefined?"geo-trace":item.geometryStatus==="SIMULATED"?
  "geo-simulated"+(item.pointDefinition==="COVER_CENTER"?" geo-simulated-cover":""):
  item.pointDefinition==="GROUND_SURFACE_POINT"?"geo-ground-point":"geo-observed";
const observationLabel=item=>item.observation.observationId+" · "+item.pointDefinition+" · "+name(item.geometryStatus);
const svg=(id,labelText,body)=>'<svg data-geometry="'+id+'" class="geometry-svg" role="img" aria-label="'+escape(labelText)+'" viewBox="0 0 '+W+' '+H+'">'+body+'</svg>';
function plan(result){
 const items=observations(result), endpoints=result.planEndpoints.map(p=>[p.x,p.y]);
 const points=items.map(item=>[item.value.x,item.value.y]);
 const plot=viewport([...endpoints,...points],true);
 return svg("plan","Plan view, metres in the declared frame",
  line(plot(endpoints[0]),plot(endpoints[1]),"geo-hypothesis")+points.map((point,i)=>circle(plot(point),mark(items[i]),observationLabel(items[i]))).join("")+
  label(16,25,"Easting →  /  Northing ↑  ·  metres"));
}
const classByRef={INTERNAL_INVERT:"geo-invert",INTERNAL_CROWN:"geo-crown",EXTERNAL_CROWN:"geo-external",INTERNAL_CENTERLINE:"geo-axis"};
const legends={INTERNAL_INVERT:"Internal invert",INTERNAL_CROWN:"Internal crown",EXTERNAL_CROWN:"External crown",INTERNAL_CENTERLINE:"Internal centreline / axis"};
function profile(result){
 const length=result.metrics.horizontal.value, [a,b]=result.planEndpoints;
 const dots=observations(result).flatMap(item=>{
  if(!(length>0))return [];
  const {x,y,z}=item.value,ux=(b.x-a.x)/length,uy=(b.y-a.y)/length;
  const station=(x-a.x)*ux+(y-a.y)*uy,offset=Math.abs((x-a.x)*uy-(y-a.y)*ux);
  if(station<0||station>length)return [];
  return [{xy:[station,z],kind:mark(item),title:observationLabel(item)+(offset>1e-8?" · projected from off profile":"")}];
 });
 const located=result.profile.rows.filter(row=>row.chainageM!=null);
 const values=located.flatMap(row=>[row.ground,...Object.values(row.levels)].flatMap(v=>v.value==null?[]:[[row.chainageM,v.value]]));
 const plot=viewport([[0,0],[length??0,0]].map(p=>[p[0],values[0]?.[1]??dots[0]?.xy[1]??0]).concat(values,dots.map(p=>p.xy)),false);
 const ground=result.profile.intervals.filter(i=>i.ground).map(i=>
  line(plot([i.fromM,i.ground[0].value]),plot([i.toM,i.ground[1].value]),"geo-surface")).join("");
 const pipe=Object.keys(legends).map(ref=>located.slice(1).map((row,i)=>{
  const before=located[i],a=before.levels[ref],b=row.levels[ref];
  if(result.scenario.status!=="INFERRED_HYPOTHESIS"||a.value==null||b.value==null)return "";
  return line(plot([before.chainageM,a.value]),plot([row.chainageM,b.value]),"geo-hypothesis "+classByRef[ref]);
 }).join("")).join("");
 const levels=located.flatMap(row=>[row.ground,...Object.values(row.levels)].flatMap(v=>v.value!=null&&v.geometryStatus!=="INFERRED_HYPOTHESIS"?
  [circle(plot([row.chainageM,v.value]),v.geometryStatus==="CALCULATED_FROM_OBSERVATIONS"?"geo-derived":
   v.geometryStatus==="SIMULATED"?"geo-simulated":"geo-observed",name(v.formula)+" · RL "+number(v.value))]:[])).join("");
 const positions=values.concat(dots.map(p=>p.xy));
 const [lo,hi]=extent(positions.map(p=>p[1]));
 const axes=label(16,25,"Elevation / RL (m)")+
  (length>0?[0,.25,.5,.75,1].map(t=>label(plot([length*t,lo])[0]-10,H-35,tick(length*t,2))).join(""):"")+
  (positions.length?[lo,lo+(hi-lo)/2,hi].map(y=>label(8,plot([0,y])[1]+4,tick(y,2))).join(""):"")+
  label(W/2-115,H-12,"Nominal plan chainage (m)");
 return svg("profile","Longitudinal section with separate elevation and nominal plan chainage axes",axes+ground+pipe+levels+
  dots.map(p=>circle(plot(p.xy),p.kind,p.title)).join(""));
}
function threeD(result,yaw,tilt){
 const points=observations(result);
 const scenario=result.scenario.status==="INFERRED_HYPOTHESIS";
 const values=scenario?[result.profile.rows[0],result.profile.rows.at(-1)].map(r=>({...r.xy,z:r.levels[result.scenario.reference].value})):[];
 const origin=points[0]?.value??values[0]??{x:0,y:0,z:0};
 const angle=yaw*Math.PI/180, elevation=tilt*Math.PI/180;
 function project(q){
  const x=q.x-origin.x,y=q.y-origin.y,z=q.z-origin.z;
  const at=Math.sin(angle)*x+Math.cos(angle)*y;
  return [Math.cos(angle)*x-Math.sin(angle)*y,Math.sin(elevation)*at+Math.cos(elevation)*z];
 }
 const plot=viewport(points.map(p=>project(p.value)).concat(values.map(project)),true);
 const axesOrigin=[W-76,H-62];
 const triad=[["E",{x:1,y:0,z:0}],["N",{x:0,y:1,z:0}],["Z",{x:0,y:0,z:1}]].map(([name,axis])=>{
  const local=project({x:origin.x+axis.x,y:origin.y+axis.y,z:origin.z+axis.z});
  const endpoint=[axesOrigin[0]+local[0]*31,axesOrigin[1]-local[1]*31];
  return line(axesOrigin,endpoint,"geo-orientation")+label(endpoint[0]+2,endpoint[1]-3,name);
 }).join("");
 return svg("three-d","Rotatable three-dimensional inspection, orthographic metres",
  (scenario?line(...values.map(q=>plot(project(q))),"geo-hypothesis"):"")+
  points.map(item=>circle(plot(project(item.value)),mark(item),observationLabel(item))).join("")+
  triad+label(16,25,"Orthographic XYZ · shared metre scale · rotation "+yaw+"° · tilt "+tilt+"°"));
}
function tables(result){
 const depthValues=Object.values(G.DEPTH);
 const headings=["Station (m)","Ground RL",...Object.values(legends),...depthValues.map(name)];
 const heads=items=>'<thead><tr>'+items.map(s=>'<th>'+escape(s)+'</th>').join("")+'</tr></thead>';
 const table=(items,rows)=>'<div class="table-scroll"><table>'+heads(items)+'<tbody>'+rows+'</tbody></table></div>';
 const cell=item=>'<td><span>'+number(item.value)+'</span><small>'+escape(name(item.geometryStatus))+
  (item.flags.length?' · '+escape(item.flags.map(name).join(", ")):'')+'</small></td>';
 const rows=result.profile.rows.map(row=>'<tr><td>'+number(row.chainageM)+'</td>'+cell(row.ground)+
  Object.values(row.levels).map(cell).join("")+Object.values(row.depths).map(cell).join("")+'</tr>').join("");
 const references=result.endpoints.flatMap(end=>Object.values(end.references).map(ref=>'<tr><td>'+escape(end.assetId+" / "+(end.openingId??"unknown opening"))+
  '</td><td>'+escape(name(ref.depthDefinition))+'</td>'+cell(ref.ground)+cell(ref.level)+cell(ref.depth)+
  '<td>'+escape(ref.depth.observationIds.join(", ")||"—")+'</td></tr>')).join("");
 const observationRows=[...result.observations,...result.trace.points].map(item=>'<tr><td>'+escape(item.observation.observationId)+'</td><td>'+
  escape(name(item.pointDefinition))+'</td><td>'+escape(item.value?[item.value.x,item.value.y,item.value.z].map(number).join(", "):
   item.observation.normalized?"Reference unresolved":"Quarantined")+'</td><td>'+
  escape(name(item.observation.sourceClass))+' · '+escape(name(item.geometryStatus))+'</td><td>'+
  escape(item.evidenceRefs.join(", ")||"—")+'</td></tr>').join("");
 return '<h3>Profile elevations and depth (m)</h3>'+table(headings,rows)+
  '<details><summary>Endpoint depth by physical reference</summary>'+table(["Endpoint","Depth type","Ground RL","Pipe RL","Depth (m)","Observation IDs"],references)+'</details>'+
  '<details><summary>Geometry observations and IDs</summary>'+table(["Observation ID","Physical definition","XYZ (m)","Source and geometry status","References"],observationRows)+'</details>';
}
function render(result,yaw,tilt){
 const m=result.metrics;
 return '<section class="geometry-result">'+
  '<h3>'+escape(result.endpoints.map(end=>end.assetId+(end.openingId?" / "+end.openingId:"")).join(" → "))+'</h3>'+
  '<div class="geo-metrics"><span>Nominal plan chord (m)<strong>'+number(m.horizontal.value)+'</strong></span>'+
  '<span>Spatial chord (m)<strong>'+number(m.spatial.value)+'</strong></span><span>Signed invert grade (%)<strong>'+number(m.signedGradient.value)+'</strong></span>'+
  '<span>Chord bearing (°)<strong>'+number(m.bearing.value)+'</strong></span>'+
  '<span>Physical ground length <strong>Unknown</strong></span></div>'+
  '<p>'+escape(name(m.distanceBasis))+' · Physical continuity and intermediate hidden alignment are unresolved.</p>'+
  '<p class="caution"><strong>'+escape(name(result.scenario.status))+'</strong> · '+escape(result.scenario.assumptions.length?
   result.scenario.assumptions.map(name).join(" · "):name(result.scenario.limitation))+'</p>'+
  (result.conflictFlags.length?'<p class="caution">Reconciliation flags · '+escape(result.conflictFlags.map(name).join(" · "))+'</p>':'')+
  '<div class="geo-key"><span>● Survey XYZ</span><span class="legend-simulated">● Simulated XYZ</span><span class="legend-trace">● Trace XYZ</span>'+
  '<span>○ Calculated elevation</span><span class="legend-nominal">┄ Nominal pipe / endpoint connector</span><span class="legend-surface">┄ Interpolated ground</span></div>'+
  '<figure><figcaption>Plan</figcaption>'+plan(result)+'</figure>'+
  '<figure data-geometry-panel="profile"><figcaption>Longitudinal section</figcaption>'+profile(result)+
  '<div class="geo-key"><span class="legend-nominal">Invert</span><span class="legend-crown">Internal crown</span><span class="legend-external">External crown</span>'+
  '<span class="legend-axis">Internal centreline</span><span>Elevations and chainage use separate scales. Dots can include projected off-profile observations.</span></div></figure>'+
  '<figure data-geometry-panel="three-d"><figcaption>3D inspection</figcaption>'+
  '<div class="geo-rotate"><button type="button" class="btn secondary small" data-action="rotate-geometry" data-angle="-30">Rotate left</button>'+
  '<button type="button" class="btn secondary small" data-action="rotate-geometry" data-angle="30">Rotate right</button>'+
  '<button type="button" class="btn secondary small" data-action="tilt-geometry">Cycle tilt</button></div>'+threeD(result,yaw,tilt)+
  '<div class="geo-key"><span>● Survey XYZ</span><span class="legend-simulated">● Simulated XYZ · ○ Simulated cover</span><span class="legend-trace">● Trace XYZ</span>'+
  '<span class="legend-nominal">┄ Conditional alignment</span></div></figure>'+
  (result.trace.sampledPolylines.length?'<p>Sampled trace polyline length · '+
   result.trace.sampledPolylines.map(line=>number(line.value)+' m').join(" · ")+'</p>':'')+
  '<p>Estimated and independently verified installed pipe lengths are unresolved.</p>'+tables(result)+'</section>';
}
root.SubterraGeometryView=Object.freeze({render,plan,profile,threeD});
})(window);
