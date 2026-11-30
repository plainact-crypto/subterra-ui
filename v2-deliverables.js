/* Read-only engineering deliverables from the accepted survey and assessment outputs. */
(function(root){
"use strict";
const I=root.SubterraIntegrity,S=root.SubterraSurvey;
const VERSION="subterra-deliverables/1";
const num=Number.isFinite;
const xyz=p=>p&&num(p.x)&&num(p.y)?[p.x,p.y,num(p.z)?p.z:null]:null;
const readXYZ=v=>Array.isArray(v)&&v.length===3&&v.every(num);
const primary=p=>p.survey?.frames.find(f=>f.id===p.survey.primaryFrameId)??null;
const xml=s=>Array.from(String(s??"")).filter(c=>c!=="\ufffe"&&c!=="\uffff"&&(c>=" "||"\r\n\t".includes(c))).join("")
 .replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const key=x=>JSON.stringify(x);
const gap="Installed continuity, intermediate alignment and elevations between observations remain unresolved.";
const fmt=s=>xml(String(s??"unknown").replaceAll("_"," ").toLowerCase());
const feature=(id,layer,coordinates,properties)=>({id,layer,coordinates,properties});
const obsLayer=(o,base)=>o.sourceClass==="HISTORICAL_RECORD"?"HISTORICAL_RECORDS":
 o.sourceClass==="SIMULATED"?base.replace("OBSERVED","SIMULATED"):
 o.sourceClass==="FIELD_OBSERVED"?base:"UNCLASSIFIED_RECORDS";
const obsProperties=(o,frames)=>({asset_id:o.assetId??null,opening_id:o.openingId??null,observation_id:o.observationId??null,
 point_definition:o.pointDefinition,source_class:o.sourceClass,method:o.method??null,evidence_ref:o.evidenceRef??null,
 evidence_source_id:o.evidenceSourceId??null,observed_at:o.observedAt??null,recorded_at:o.recordedAt??null,
 raw_xyz:o.raw?[o.raw.x??null,o.raw.y??null,o.raw.z??null]:null,raw_xy_unit:o.raw?.horizontalUnit??null,raw_z_unit:o.raw?.verticalUnit??null,
 source_frame:o.sourceFrame??null,source_frame_definition:frames.find(f=>f.id===o.sourceFrame?.id&&f.version===o.sourceFrame?.version)??null,
 reference_reconciliation:o.referenceReconciliation??null,uncertainty:o.uncertainty??null,
 calculation_status:o.calculationStatus,calculation_issues:o.calculationIssues??[]});
function pointGroups(p){
 const index=new Map(),conflicts=new Set();
 for(const pt of p.points){
  if(pt.kind==="PIPE_TRACE_POINT")continue;
  const id=key([pt.kind,pt.assetId,pt.openingId]);
  if(!index.has(id))index.set(id,[]);
  index.get(id).push(pt);
 }
 const known=new Map();
 for(const [id,points] of index){
  const active=S.activePoints(points,p.points);
  const usable=active.filter(pt=>pt.normalized&&["SIMULATED","FIELD_OBSERVED"].includes(pt.sourceClass));
  const values=new Set(usable.map(pt=>key(xyz(pt.normalized))));
  if(values.size>1)for(const pt of usable)conflicts.add(pt.observationId);
  if(values.size===1)known.set(id,usable[0]);
 }
 return {known,conflicts};
}
function networkRows(network,engineering,conflicts){
 const byCandidate=new Map();
 for(const scope of engineering?.scopes??[]){
  for(const c of scope.candidates){
   const views=byCandidate.get(c.id)??[];
   views.push({scope,c});
   byCandidate.set(c.id,views);
  }
 }
 const ports=new Map(network.ports.map(p=>[p.id,p.openingId]));
 const edges=new Map(network.physicalEdges.map(e=>[e.id,e]));
 return network.candidates.map(c=>{
  const views=byCandidate.get(c.id)??[],edge=edges.get(c.edgeId);
  const conditional=views.find(({scope})=>scope.conclusions?.conditionalInference?.candidateId===c.id);
  const priority=views.find(({scope})=>scope.conclusions?.provisionalPriority?.candidateId===c.id);
  const conflicted=c.status==="DOCUMENTARY_CONFLICT"||c.geometry.vertices.some(v=>conflicts.has(v.observationId))||
   views.some(({c})=>c.models.some(m=>m.rules.some(r=>r.rule_id==="G01"&&r.classification==="CONFLICT")));
  const excluded=c.status==="DIRECT_MODEL_EXCLUDED"||views.length>0&&views.every(({c})=>c.status==="EXCLUDED_WITHIN_DECLARED_MODELS");
  const layer=conflicted?"CONFLICTS":conditional?"CONDITIONAL_INFERENCES":excluded?"MODEL_EXCLUDED":"UNRESOLVED_ALTERNATIVES";
  const references=[...new Set([...Object.values(c.features).flatMap(f=>f.evidenceRefs),...(edge?.connectivity.documents??[]).map(d=>d.ref)])];
  return {feature:feature(c.id,layer,c.geometry.vertices.map(xyz),{
   candidate_id:c.id,physical_edge_id:c.edgeId,from_asset_id:c.from.assetId,from_opening_id:ports.get(c.from.portId)??null,
   to_asset_id:c.to.assetId,to_opening_id:ports.get(c.to.portId)??null,
   endpoint_observation_ids:c.geometry.vertices.map(v=>v.observationId),endpoint_formulas:c.geometry.vertices.map(v=>v.formula),
   geometry_status:c.geometry.status,network_status:c.status,classification:layer,review_status:c.reviewStatus,
   documentary_status:edge?.connectivity.status??null,evidence_refs:references,provisional_priority:priority?"COMPARABLE_BOUNDED_ANGULAR_DOMINANCE":null,
   physical_verification:"UNESTABLISHED",physical_absence:null,installed_alignment:null,intermediate_depth_m:null,
   assumptions:conditional?.scope.conclusions.conditionalInference.conditions??null,
   verification_recommendation:conditional?.scope.conclusions.physicalVerification.recommendation??null,
   model_status:views.map(({scope,c})=>({scope:scope.id,status:c.status,
    exclusions:c.models.flatMap(m=>m.rules.filter(r=>r.certificate).map(r=>({mode:r.applicability,assumptions:r.assumption_ids,...r.certificate})))})),
   reason_codes:c.reasons,uncertainty_inputs:c.features.uncertaintyInputs.value
  }),views};
 });
}
function boxSegments(domain){
 if(!Array.isArray(domain)||domain.length!==2||!domain.every(readXYZ))return [];
 const corners=Array.from({length:8},(_,i)=>[0,1,2].map(j=>domain[(i>>j)&1][j]));
 return corners.flatMap((a,i)=>[1,2,4].flatMap(mask=>i<(i^mask)&&key(a)!==key(corners[i^mask])?[[a,corners[i^mask]]]:[]));
}
function geometryFeatures(geometry){
 if(!geometry)return [];
 const frame=geometry.frame,reference=geometry.scenario.reference;
 const provenance={candidate_id:geometry.candidateId,frame,physical_reference:reference,simulation:geometry.simulationFlag};
 const ends=geometry.endpoints.flatMap(e=>Object.entries(e.references).flatMap(([ref,r])=>
  r.level.geometryStatus==="CALCULATED_FROM_OBSERVATIONS"&&xyz(r.location)?.every(num)?
   [feature(key(["DERIVED",e.portId,ref]),"CALCULATED_GEOMETRY",xyz(r.location),{...provenance,physical_reference:r.definition,
    asset_id:e.assetId,opening_id:e.openingId,derivation:r.level})]:[]));
 const rows=geometry.profile.rows;
 const segments=geometry.profile.intervals.filter(i=>i.ground).map(i=>{
  const from=rows.find(r=>r.t===i.tStart),to=rows.find(r=>r.t===i.tEnd);
  return feature(key(["CALCULATED_SURFACE",geometry.candidateId,i.tStart,i.tEnd]),"CALCULATED_GEOMETRY",
   [{...from.xy,z:i.ground[0].value},{...to.xy,z:i.ground[1].value}].map(xyz),
   {...provenance,physical_reference:"GROUND_SURFACE_POINT",derivations:i.ground});
 });
 if(geometry.scenario.status==="INFERRED_HYPOTHESIS"){
  segments.push(feature(key(["STRAIGHT_SCENARIO",geometry.candidateId]),"CONDITIONAL_SCENARIOS",
   [rows[0],rows.at(-1)].map(r=>xyz({...r.xy,z:r.levels[reference].value})),
   {...provenance,scenario:geometry.scenario,physical_verification:"UNESTABLISHED",installed_alignment:null}));
 }
 return ends.concat(segments);
}
function collect(project,network,engineering=null,geometry=null){
 const p=S.prepare(I.normalize(project)),frame=primary(p),frames=p.survey?.frames??[];
 const {known,conflicts}=pointGroups(p);
 const selectedTrace=new Map((geometry?.trace.points??[]).map(pt=>[pt.observation.observationId,pt]));
 const observations=[...p.manholes.map(m=>m.cover),...p.points,...(p.survey?.controls??[])].map(o=>{
  const base=o.pointDefinition==="COVER_CENTER"?"OBSERVED_ASSETS":o.openingId?"OBSERVED_OPENINGS":
   o.pointDefinition==="CONTROL_POINT"?"OBSERVED_CONTROL":"OBSERVED_POINTS";
  const trace=selectedTrace.get(o.observationId);
  const reviewed=trace?.verificationStatus==="DOCUMENTED_TECHNICAL_REVIEW"&&o.sourceClass==="FIELD_OBSERVED";
  return feature(o.observationId,conflicts.has(o.observationId)?"CONFLICTS":reviewed?"VERIFICATION_EVIDENCE":obsLayer(o,base),
   xyz(o.normalized),{...obsProperties(o,frames),verified_reference:reviewed?trace.effectiveReference:null,
    review_status:trace?.verificationStatus??o.verificationStatus??null});
 });
 const assets=p.manholes.map(m=>({asset_id:m.id,asset_name:m.name??null,inventory_complete:m.inventoryComplete,
  ...obsProperties(m.cover,frames),coordinates:xyz(m.cover.normalized)}));
 const openings=p.manholes.flatMap(m=>m.openings.map(o=>{
  const center=known.get(key(["OPENING_CENTER",m.id,o.id])),invert=known.get(key(["PIPE_INVERT",m.id,o.id]));
  return {asset_id:m.id,opening_id:o.id,port_id:key(["PORT",m.id,o.id]),role:o.role,condition:o.condition,
   material:o.material??null,diameter_mm:o.diameterMm??null,source_class:o.sourceClass,evidence_ref:o.evidenceRef??null,
   attribute_observations:o.attributeObservations??[],center_observation_id:center?.observationId??null,
   invert_observation_id:invert?.observationId??null,center_xyz_m:xyz(center?.normalized),invert_xyz_m:xyz(invert?.normalized)};
 }));
 const connectionRows=networkRows(network,engineering,conflicts);
 const bounds=connectionRows.flatMap(({feature:f,views})=>["CONFLICTS","MODEL_EXCLUDED"].includes(f.layer)?[]:views.flatMap(({scope,c})=>
  c.models.filter(m=>m.envelope&&m.status!=="MODEL_EXCLUDED").flatMap(m=>boxSegments(m.envelope.domain).map((line,i)=>
   feature(key(["ENVELOPE",c.id,scope.id,m.family,i]),"UNCERTAINTY_ENVELOPES",line,{candidate_id:c.id,scope_id:scope.id,
    envelope:m.envelope,assumption_ids:[...new Set(m.rules.flatMap(r=>r.assumption_ids))],physical_verification:"UNESTABLISHED"})))));
 const documents=p.evidence.map(e=>{
  const reviews=root.SubterraV2.effectiveReviews(p,e);
  const layer=e.sourceClass==="HISTORICAL_RECORD"?"HISTORICAL_RECORDS":reviews.length&&!p.simulationFlag?
   "VERIFICATION_EVIDENCE":"EVIDENCE_REGISTER";
  return feature(key(["EVIDENCE",e.id]),layer,null,{evidence:e,effective_reviews:reviews,physical_verification:"UNESTABLISHED"});
 });
 const features=[...observations,...connectionRows.map(x=>x.feature),...geometryFeatures(geometry),...bounds,...documents];
 return {schema:VERSION,projectId:p.id,frame,simulation:p.simulationFlag,assets,openings,observations,
  connections:connectionRows.map(x=>x.feature),features,search:{candidate_complete:network.search.candidateSearchComplete,
   candidate_truncation_reason:network.search.candidateTruncationReason,matching_status:network.search.status,
   engineering_matching_status:engineering?.search.status??null},geometry};
}

const columns={assets:["asset_id","asset_name","inventory_complete","observation_id","point_definition","source_class","evidence_ref",
 "raw_xyz","raw_xy_unit","raw_z_unit","calculation_status","calculation_issues","uncertainty","source_frame","source_frame_definition",
 "reference_reconciliation","method","observed_at","recorded_at","x_m","y_m","z_m"],
 openings:["asset_id","opening_id","port_id","role","condition","material","diameter_mm","source_class","evidence_ref","attribute_observations",
 "center_observation_id","invert_observation_id","center_xyz_m","invert_xyz_m"],
 observations:["asset_id","opening_id","observation_id","point_definition","layer","source_class","method","evidence_ref","evidence_source_id",
 "verified_reference","review_status","observed_at","recorded_at","raw_xyz","raw_xy_unit","raw_z_unit","source_frame","source_frame_definition",
 "reference_reconciliation","uncertainty","calculation_status","calculation_issues","x_m","y_m","z_m"],
 connections:["candidate_id","physical_edge_id","from_asset_id","from_opening_id","to_asset_id","to_opening_id","classification",
 "network_status","geometry_status","review_status","documentary_status","endpoint_observation_ids","endpoint_formulas","vertices_m",
 "evidence_refs","reason_codes","assumptions","verification_recommendation","provisional_priority","model_status","uncertainty_inputs",
 "physical_verification","physical_absence","installed_alignment","intermediate_depth_m","candidate_complete","candidate_truncation_reason",
 "matching_status","engineering_matching_status"]};
const csvCell=v=>{
 const cell=v==null?"":typeof v==="object"?key(v):String(v);
 return /[",\r\n]/.test(cell)?'"'+cell.replaceAll('"','""')+'"':cell;
};
function csv(data,register){
 if(!Object.hasOwn(columns,register))throw Error("Unknown engineering register");
 const locations=(row,q)=>({...row,x_m:q?.[0],y_m:q?.[1],z_m:q?.[2]});
 let records=data[register];
 if(register==="assets")records=records.map(o=>locations(o,o.coordinates));
 if(register==="observations")records=records.map(o=>locations({...o.properties,layer:o.layer},o.coordinates));
 if(register==="connections")records=records.map(o=>({...o.properties,...data.search,vertices_m:o.coordinates}));
 const f=data.frame;
 const base={project_id:data.projectId,frame_id:f?.id,frame_version:f?.version,horizontal_crs:f?.horizontalCrs,
  horizontal_datum:f?.horizontalDatum,vertical_kind:f?.verticalKind,vertical_reference:f?.verticalReference,
  xy_unit:f?.horizontalUnit,z_unit:f?.verticalUnit,simulation:data.simulation};
 const headers=[...Object.keys(base),...columns[register]];
 return [headers.join(","),...records.map(row=>headers.map(k=>csvCell({...base,...row}[k])).join(","))].join("\r\n")+"\r\n";
}

const utmCode=f=>f?.horizontalDatum==="EPSG:6326"&&f.horizontalUnit==="m"&&f.axes==="EAST_NORTH_UP"&&
 f.northReference==="GRID_NORTH"?/^EPSG:32([67])(0[1-9]|[1-5][0-9]|60)$/.exec(f.horizontalCrs):null;
const availability=f=>utmCode(f)?{available:true,reason:null}:{available:false,reason:f?
 "Geographic export requires a registered WGS 84 UTM frame. The current frame has no supported transformation to longitude and latitude.":
 "Geographic export requires a registered survey frame."};
// EPSG 9807 inverse Transverse Mercator using the series in third flattening.
const a=6378137,flattening=1/298.257223563,e=Math.sqrt(flattening*(2-flattening)),n=flattening/(2-flattening);
const B=a/(1+n)*(1+n*n/4+n**4/64);
const h=[n/2-2*n*n/3+37*n**3/96-n**4/360,n*n/48+n**3/15-437*n**4/1440,
 17*n**3/480-37*n**4/840,4397*n**4/161280];
function wgs84(p,f){
 const code=utmCode(f);
 if(!code)throw Error(availability(f).reason);
 if(!Array.isArray(p)||!num(p[0])||!num(p[1])||p[0]<100000||p[0]>900000||p[1]<0||p[1]>10000000)return null;
 const eta=(p[0]-500000)/(B*.9996),xi=(p[1]-(code[1]==="7"?10000000:0))/(B*.9996);
 const etaP=eta-h.reduce((s,k,i)=>s+k*Math.cos(2*(i+1)*xi)*Math.sinh(2*(i+1)*eta),0);
 const xiP=xi-h.reduce((s,k,i)=>s+k*Math.sin(2*(i+1)*xi)*Math.cosh(2*(i+1)*eta),0);
 const chi=Math.asin(Math.sin(xiP)/Math.cosh(etaP));
 const q0=Math.asinh(Math.tan(chi));
 let q=q0;
 for(let i=0;i<8;i++)q=q0+e*Math.atanh(e*Math.tanh(q));
 const lat=Math.atan(Math.sinh(q))*180/Math.PI;
 const lon=6*Number(code[2])-183+Math.atan2(Math.sinh(etaP),Math.cos(xiP))*180/Math.PI;
 if(!num(lat)||!num(lon)||lat<-80.000001||lat>84.000001||(code[1]==="7"?lat>1e-9:lat<-1e-9))return null;
 return [((lon+180)%360+360)%360-180,Math.max(-80,Math.min(84,lat))];
}
const isLine=coordinates=>Array.isArray(coordinates?.[0]);
function toGeography(c,frame){
 if(!c)return {geometry:null,omission:"NO_COMPATIBLE_GEOMETRY"};
 if(!isLine(c)){
  const point=wgs84(c,frame);
  return {geometry:point?{type:"Point",coordinates:point}:null,omission:point?null:"OUTSIDE_SUPPORTED_UTM_DOMAIN"};
 }
 const line=c.map(p=>wgs84(p,frame));
 if(line.some(p=>!p))return {geometry:null,omission:"OUTSIDE_SUPPORTED_UTM_DOMAIN"};
 if(line.some((p,i)=>i&&Math.abs(p[0]-line[i-1][0])>180))return {geometry:null,omission:"ANTIMERIDIAN_CROSSING"};
 return {geometry:{type:"LineString",coordinates:line},omission:null};
}
function geojson(data){
 if(!availability(data.frame).available)throw Error(availability(data.frame).reason);
 return {type:"FeatureCollection",subterra:{schema:VERSION,projectId:data.projectId,sourceFrame:data.frame,
  outputCrs:"OGC:CRS84",horizontalUnit:"degree",coordinates:"LONGITUDE_LATITUDE_ONLY",simulation:data.simulation,search:data.search},
  features:data.features.map(f=>{
   const {geometry,omission}=toGeography(f.coordinates,data.frame);
   return {type:"Feature",id:f.id,geometry,properties:{...f.properties,layer:f.layer,native_coordinates_m:f.coordinates,
    native_frame:data.frame,geographic_geometry_omission:omission}};
  })};
}
function kml(data){
 const collection=geojson(data),folders=new Map();
 for(const f of collection.features){
  const content=folders.get(f.properties.layer)??[];
  const c=f.geometry?.coordinates,coords=tuple=>tuple.join(",");
  const location=f.geometry?.type==="Point"?'<Point><altitudeMode>clampToGround</altitudeMode><coordinates>'+coords(c)+'</coordinates></Point>':
   f.geometry?.type==="LineString"?'<LineString><altitudeMode>clampToGround</altitudeMode><coordinates>'+
    c.map(coords).join(" ")+'</coordinates></LineString>':"";
  content.push("<Placemark><name>"+xml(f.id)+"</name><ExtendedData><Data name=\"subterra\"><value>"+
   xml(key(f.properties))+"</value></Data></ExtendedData>"+location+"</Placemark>");
  folders.set(f.properties.layer,content);
 }
 return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>'+
  xml(data.projectId)+'</name><description>Horizontal WGS 84 only. Native elevations and references are in ExtendedData.</description>'+
  [...folders].map(([layer,features])=>"<Folder><name>"+layer+"</name>"+features.join("")+"</Folder>").join("")+"</Document></kml>\n";
}

const layerColors={OBSERVED_ASSETS:3,OBSERVED_OPENINGS:4,OBSERVED_POINTS:5,OBSERVED_CONTROL:6,SIMULATED_ASSETS:92,
 SIMULATED_OPENINGS:142,SIMULATED_POINTS:151,SIMULATED_CONTROL:161,UNCLASSIFIED_RECORDS:8,HISTORICAL_RECORDS:9,
 CONFLICTS:1,MODEL_EXCLUDED:11,UNRESOLVED_ALTERNATIVES:30,CONDITIONAL_INFERENCES:150,CONDITIONAL_SCENARIOS:160,
 CALCULATED_GEOMETRY:140,VERIFICATION_EVIDENCE:200,UNCERTAINTY_ENVELOPES:210};
function dxf(data,mode="plan"){
 if(!data.frame)throw Error("DXF requires a registered metric frame.");
 if(!["plan","profile"].includes(mode))throw Error("Unsupported DXF drawing type");
 if(mode==="profile"&&!data.geometry)throw Error("Calculate a longitudinal profile before exporting its DXF.");
 const fs=mode==="profile"?profileFeatures(data.geometry):data.features;
 const out=[],pair=(code,value)=>out.push(code,String(value)),rec=(...values)=>{
  for(let i=0;i<values.length;i+=2)pair(values[i],values[i+1]);
 };
 let id=256;
 const handle=()=> (++id).toString(16).toUpperCase();
 const comment=s=>pair(999,String(s).replace(/[\u0000-\u001f]/g," "));
 const coord=(code,p)=>rec(code,p[0],code+10,p[1],code+20,p[2]);
 const entity=(type,subtype,f)=>rec(0,type,5,handle(),100,"AcDbEntity",8,f.layer,100,subtype);
 const meta=f=>{
  const base={schema:VERSION,id:f.id,layer:f.layer,mode,project_id:data.projectId,frame:data.frame};
  const ascii=value=>key(value).replace(/[\u007f-\uffff]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
  const full=ascii({...base,...f.properties});
  // DXF limits extended data per entity. Keep the identity and link to the full register.
  const text=full.length<=12000?full:ascii({...base,metadata_in:"PROJECT_AND_COMPANION_REGISTERS",
   candidate_id:f.properties.candidate_id,observation_id:f.properties.observation_id,
   point_definition:f.properties.point_definition,source_class:f.properties.source_class,
   physical_verification:f.properties.physical_verification});
  rec(1001,"SUBTERRA");
  for(let i=0;i<text.length;i+=220)pair(1000,text.slice(i,i+220));
 };
 const safeText=s=>String(s).replace(/[\u0000-\u001f]/g," ").slice(0,220);
 comment(VERSION+" "+mode+" · metres · "+data.frame.horizontalCrs+" · "+data.frame.verticalReference);
 comment("Unknown elevations are omitted. Conditional and unresolved geometry require separate interpretation.");
 if(mode==="profile")comment("X is nominal plan chainage, Y is the section plane and Z is native elevation.");
 rec(0,"SECTION",2,"HEADER",9,"$ACADVER",1,"AC1021",9,"$INSUNITS",70,6,9,"$MEASUREMENT",70,1,0,"ENDSEC");
 rec(0,"SECTION",2,"TABLES",0,"TABLE",2,"LTYPE",5,handle(),100,"AcDbSymbolTable",70,2);
 rec(0,"LTYPE",5,handle(),100,"AcDbSymbolTableRecord",100,"AcDbLinetypeTableRecord",2,"CONTINUOUS",70,0,3,"Solid",72,65,73,0,40,0);
 rec(0,"LTYPE",5,handle(),100,"AcDbSymbolTableRecord",100,"AcDbLinetypeTableRecord",2,"HYPOTHESIS",70,0,3,"Conditional connector",
  72,65,73,2,40,1.5,49,1,74,0,49,-.5,74,0,0,"ENDTAB");
 rec(0,"TABLE",2,"LAYER",5,handle(),100,"AcDbSymbolTable",70,Object.keys(layerColors).length+1);
 for(const [layer,color] of [["0",7],...Object.entries(layerColors)]){
  const stroke=/CONDITIONAL|UNRESOLVED|EXCLUDED|ENVELOPES/.test(layer)?"HYPOTHESIS":"CONTINUOUS";
  rec(0,"LAYER",5,handle(),100,"AcDbSymbolTableRecord",100,"AcDbLayerTableRecord",2,layer,70,0,62,color,6,stroke);
 }
 rec(0,"ENDTAB",0,"TABLE",2,"APPID",5,handle(),100,"AcDbSymbolTable",70,1,
  0,"APPID",5,handle(),100,"AcDbSymbolTableRecord",100,"AcDbRegAppTableRecord",2,"SUBTERRA",70,0,
  0,"ENDTAB",0,"ENDSEC",0,"SECTION",2,"ENTITIES");
 for(const f of fs){
  const c=f.coordinates;
  if(isLine(c)){
   for(let i=1;i<c.length;i++){
    if(!readXYZ(c[i-1])||!readXYZ(c[i])||key(c[i-1])===key(c[i]))continue;
    entity("LINE","AcDbLine",f);coord(10,c[i-1]);coord(11,c[i]);meta(f);
   }
  }else if(readXYZ(c)){
   entity("POINT","AcDbPoint",f);coord(10,c);meta(f);
   if(f.properties.observation_id||f.properties.label){
    entity("TEXT","AcDbText",f);coord(10,c);rec(40,.35,1,safeText(f.properties.label??[
     f.properties.asset_id,f.properties.opening_id,f.properties.point_definition,f.properties.observation_id
    ].filter(Boolean).join(" / ")),100,"AcDbText");meta(f);
   }
  }
 }
 rec(0,"ENDSEC",0,"EOF");
 return out.join("\r\n")+"\r\n";
}
function profileFeatures(g){
 const id=g.candidateId,ref=g.scenario.reference;
 const section=(row,z)=>[row.chainageM,0,z];
 const items=[];
 for(const row of g.profile.rows){
  for(const [reference,entry] of [["GROUND_SURFACE_POINT",row.ground],...Object.entries(row.levels)]){
   if(!num(entry.value)||!num(row.chainageM)||entry.geometryStatus==="INFERRED_HYPOTHESIS")continue;
   const layer=entry.geometryStatus==="CALCULATED_FROM_OBSERVATIONS"?"CALCULATED_GEOMETRY":
    entry.geometryStatus==="SIMULATED"?"SIMULATED_POINTS":"OBSERVED_POINTS";
   items.push(feature(key([id,reference,row.chainageM]),layer,section(row,entry.value),
    {candidate_id:id,reference,profile_status:entry.geometryStatus,derivation:entry,label:reference+" / "+row.chainageM+" m"}));
  }
 }
 for(const i of g.profile.intervals.filter(i=>i.ground)){
  items.push(feature(key([id,"GROUND",i.fromM,i.toM]),"CALCULATED_GEOMETRY",
   [[i.fromM,0,i.ground[0].value],[i.toM,0,i.ground[1].value]],{candidate_id:id,reference:"GROUND_SURFACE_POINT",derivations:i.ground}));
 }
 if(g.scenario.status==="INFERRED_HYPOTHESIS"){
  const rows=g.profile.rows;
  items.push(feature(key([id,"SCENARIO",ref]),"CONDITIONAL_SCENARIOS",
   [rows[0],rows.at(-1)].map(row=>section(row,row.levels[ref].value)),
   {candidate_id:id,reference:ref,scenario:g.scenario,physical_verification:"UNESTABLISHED"}));
 }
 return items;
}
function printSheet(project,geometry,connection,geometryBasis){
 const render=root.SubterraGeometryView;
 const f=geometry.frame,p=connection?.properties;
 return '<article class="engineering-sheet"><header><h1>'+xml(project.name)+'</h1><p>Engineering plan and longitudinal profile</p>'+
  '<p>'+xml(geometry.endpoints.map(e=>[e.assetId,e.openingId].filter(Boolean).join(" / ")).join(" → "))+
  ' · '+xml(f.horizontalCrs)+' · '+xml(f.id)+' / '+xml(f.version)+' · vertical reference '+xml(f.verticalReference)+' · metres</p>'+
  '<p>'+xml(geometryBasis)+' · '+(geometry.simulationFlag?"SIMULATED EVIDENCE":"Source classifications apply per observation")+'</p></header>'+
  '<p>Connection classification · '+fmt(p?.classification??"UNRESOLVED_ALTERNATIVE")+
  ' · alignment scenario · '+fmt(geometry.scenario.status)+'</p>'+
  '<p>Observed points · calculated levels and surface · dashed conditional geometry · unresolved gaps</p>'+
  '<figure><figcaption>Plan · Easting and Northing</figcaption>'+render.plan(geometry)+'</figure>'+
  '<figure><figcaption>Longitudinal profile · nominal chainage and elevation</figcaption>'+render.profile(geometry)+'</figure>'+
  '<p>'+xml(gap)+'</p>'+
  '<p>'+xml(geometry.scenario.assumptions.map(s=>s.replaceAll("_"," ")).join(" · "))+'</p>'+
  (p?.verification_recommendation?'<p>'+xml(p.verification_recommendation)+'</p>':"")+
  '<p>Endpoint observation IDs · '+xml(geometry.endpoints.map(e=>e.anchorObservationId??"unknown").join(" · "))+'</p></article>';
}
root.SubterraDeliverables=Object.freeze({VERSION,primary,availability,wgs84,collect,csv,geojson,kml,dxf,printSheet});
})(window);
