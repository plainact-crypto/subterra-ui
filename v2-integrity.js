/* Canonical JSON and evidence provenance shared by import, assessment and replay. */
(function(root){
"use strict";
const SOURCE_CLASSES=Object.freeze(["FIELD_OBSERVED","HISTORICAL_RECORD","SIMULATED","UNKNOWN_SOURCE"]);
const VERSION="subterra-evidence/1";
const order=(a,b)=>a<b?-1:a>b?1:0;
const canonical=value=>{
 if(value===null||typeof value==="string"||typeof value==="boolean")return JSON.stringify(value);
 if(typeof value==="number"&&Number.isFinite(value))return JSON.stringify(value);
 if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
 if(value&&typeof value==="object")return "{"+Object.keys(value).filter(key=>value[key]!==undefined).sort(order)
  .map(key=>JSON.stringify(key)+":"+canonical(value[key])).join(",")+"}";
 throw Error("Assessment values must be finite JSON data");
};
// SHA-256 round constants and initial state, FIPS 180-4.
const K=[
 0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
 0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
 0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
 0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
 0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
 0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
 0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
 0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
];
const rotate=(n,k)=>(n>>>k)|(n<<(32-k));
function hashText(text){
 const raw=new TextEncoder().encode(text);
 const bytes=new Uint8Array(Math.ceil((raw.length+9)/64)*64);
 bytes.set(raw);bytes[raw.length]=128;
 const data=new DataView(bytes.buffer);
 data.setUint32(bytes.length-8,Math.floor(raw.length/0x20000000));
 data.setUint32(bytes.length-4,raw.length*8);
 const state=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
 const words=new Uint32Array(64);
 for(let offset=0;offset<bytes.length;offset+=64){
  for(let i=0;i<16;i++)words[i]=data.getUint32(offset+4*i);
  for(let i=16;i<64;i++){
   const a=words[i-15],b=words[i-2];
   words[i]=words[i-16]+(rotate(a,7)^rotate(a,18)^(a>>>3))+words[i-7]+(rotate(b,17)^rotate(b,19)^(b>>>10));
  }
  let [a,b,c,d,e,f,g,h]=state;
  for(let i=0;i<64;i++){
   const t1=(h+(rotate(e,6)^rotate(e,11)^rotate(e,25))+((e&f)^(~e&g))+K[i]+words[i])|0;
   const t2=((rotate(a,2)^rotate(a,13)^rotate(a,22))+((a&b)^(a&c)^(b&c)))|0;
   [a,b,c,d,e,f,g,h]=[(t1+t2)|0,a,b,c,(d+t1)|0,e,f,g];
  }
  [a,b,c,d,e,f,g,h].forEach((word,i)=>{state[i]=(state[i]+word)>>>0;});
 }
 return state.map(word=>word.toString(16).padStart(8,"0")).join("");
}
const hash=value=>hashText(canonical(value));
const text=value=>typeof value==="string"?value.trim():"";
const sectorId=(projectId,pair)=>pair.length===2?JSON.stringify([projectId,...pair]):null;
function sourceClass(record,simulation=false){
 if(simulation||record.method==="SURVEY_PEN_SIMULATED"||typeof record.sourceType==="string"&&record.sourceType.startsWith("SIMULAT")
   ||record.sourceType==="SYNTHETIC_INSPECTION_NOT_FIELD_SURVEY")return "SIMULATED";
 if(record.type==="AS_BUILT_LATER_ROUND")return "HISTORICAL_RECORD";
 return SOURCE_CLASSES.includes(record.sourceClass)?record.sourceClass:"UNKNOWN_SOURCE";
}
function captureSourceClass(record){
 if(!SOURCE_CLASSES.includes(record?.sourceClass))throw Error("Choose an explicit evidence source class");
 return sourceClass(record);
}
const unauthenticated=record=>Object.hasOwn(record,"identityAuthentication")?{...record,identityAuthentication:"UNAUTHENTICATED"}:record;
const classify=(record,simulation)=>({...unauthenticated(record),sourceClass:sourceClass(record,simulation),verificationStatus:"UNREVIEWED"});
function normalize(project){
 if(project?.schema!=="subterra-v2"||!text(project.id)||!text(project.name)||!project.control||!Array.isArray(project.pair)||project.pair.length>2
  ||!["manholes","points","fieldValues","evidence","rounds"].every(key=>Array.isArray(project[key])))
  throw Error("Invalid SUBTERRA v2 project");
 if(project.provenanceSchemaVersion&&project.provenanceSchemaVersion!==VERSION)throw Error("Unsupported evidence schema");
 const migration=!project.provenanceSchemaVersion;
 const knownSimulation=project.demo?.synthetic===true||project.simulationDeclared===true;
 function observation(record){
  if(!record||typeof record!=="object"||Array.isArray(record))throw Error("Invalid observation record");
  return classify(record,migration&&knownSimulation);
 }
 const manholes=project.manholes.map(man=>({
  ...observation(man),openings:man.openings.map(opening=>({...observation(opening),
   ...(Array.isArray(opening.attributeObservations)?{attributeObservations:opening.attributeObservations.map(observation)}:{})})),
  ...(man.cover?{cover:observation(man.cover)}:{})
 }));
 const points=project.points.map(observation);
 const fieldValues=project.fieldValues.map(observation);
 const evidence=project.evidence.map(observation);
 const survey=project.survey?{...project.survey,controls:project.survey.controls.map(observation)}:null;
 const evidenceReviews=project.evidenceReviews??[];
 if(!Array.isArray(evidenceReviews))throw Error("Invalid evidence review ledger");
 return {...project,provenanceSchemaVersion:VERSION,simulationDeclared:knownSimulation,
  simulationFlag:knownSimulation||[...manholes,...manholes.flatMap(man=>[...(man.cover?[man.cover]:[]),...man.openings,
   ...man.openings.flatMap(o=>Array.isArray(o.attributeObservations)?o.attributeObservations.filter(Boolean):[])]),
   ...points,...fieldValues,...evidence,...(survey?.controls??[])].some(record=>record.sourceClass==="SIMULATED"),
  manholes,points,fieldValues,evidence,evidenceReviews:evidenceReviews.map(unauthenticated),survey};
}
const metadataKeys=new Set(["at","observedAt","createdAt","updatedAt"]);
const withoutCaptureTimes=record=>Object.fromEntries(Object.entries(record).filter(([key])=>!metadataKeys.has(key)));
function orderedCalculationInputs(data){
 const {manholes,points,fieldValues,evidence,evidenceReviews,...scope}=data;
 return {...scope,manholes:manholes.map(man=>({...withoutCaptureTimes(man),openings:man.openings.map(withoutCaptureTimes)})),
  points:points.map(withoutCaptureTimes),fieldValues:fieldValues.map(withoutCaptureTimes),
  evidence:evidence.map(withoutCaptureTimes),evidenceReviews:evidenceReviews.map(withoutCaptureTimes)};
}
// Observation collections are sets. Sector endpoints and explicit acquisition order retain their meaning.
function sortRecords(records){
 return records.map(record=>[canonical(record),record]).sort((a,b)=>order(a[0],b[0])).map(([,record])=>record);
}
function priorCalculationInputs(data){
 const ordered=orderedCalculationInputs(data);
 return {...ordered,
  manholes:sortRecords(ordered.manholes.map(man=>({...man,openings:sortRecords(man.openings)}))),
  points:sortRecords(ordered.points.map((point,i)=>{
   const observedAt=data.points[i].observedAt;
   const captureTime=typeof observedAt==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(observedAt)
    ?Date.parse(observedAt):NaN;
   return point.kind!=="PIPE_TRACE_POINT"&&!(Number.isSafeInteger(point.captureRevision)&&point.captureRevision>0)&&Number.isFinite(captureTime)?{...point,captureTime}:point;
  })),
  fieldValues:sortRecords(ordered.fieldValues),evidence:sortRecords(ordered.evidence),
  evidenceReviews:sortRecords(ordered.evidenceReviews.map(review=>Array.isArray(review.observationHashes)
   ?{...review,observationHashes:[...review.observationHashes].sort(order)}:review))
 };
}
function calculationInputs(data){
 const inputs=priorCalculationInputs(data);
 if(!Object.hasOwn(data,"survey"))return inputs;
 const survey=inputs.survey;
 return {...inputs,survey:survey?{...survey,frames:sortRecords(survey.frames),benchmarks:sortRecords(survey.benchmarks),controls:sortRecords(survey.controls)}:null};
}
// Coordinates from the immutable, published synthetic CSV example.
const sampleRows=new Set([
 ["MH-101",640000,3310000,100.32,.015,.01],
 ["MH-102",640082.6,3310031.8,98.62,.015,.01],
 ["MH-103",640165.25,3310062.15,97.14,.02,.012]
].map(canonical));
function csvRows(body){
 if(typeof body!=="string")throw Error("CSV content must be text");
 const rows=[];
 let row=[],cell="",state="START";
 const finishCell=()=>{row.push(cell);cell="";state="START";};
 const finishRow=()=>{finishCell();if(row.length>1||row[0].trim())rows.push(row);row=[];};
 for(let i=0;i<body.length;i++){
  const c=body[i];
  if(state==="QUOTED"){
   if(c==='"'&&body[i+1]==='"'){cell+='"';i++;}
   else if(c==='"')state="CLOSED";
   else cell+=c;
   continue;
  }
  if(c===","){finishCell();continue;}
  if(c==="\n"||c==="\r"){if(c==="\r"&&body[i+1]==="\n")i++;finishRow();continue;}
  if(c==='"'&&state==="START"){state="QUOTED";continue;}
  if(c==='"'||state==="CLOSED")throw Error("Malformed CSV quoting");
  state="UNQUOTED";
  cell+=c;
 }
 if(state==="QUOTED")throw Error("Unterminated quoted CSV field");
 finishRow();
 return rows;
}
function surveyCsv(body){
 const rows=csvRows(body.replace(/^\uFEFF/,""));
 if(rows.length<2)throw Error("Empty CSV");
 const headers=rows.shift().map(header=>header.toLowerCase().replace(/[^a-z0-9]/g,""));
 const required=["id","x","y","z"];
 if(new Set(headers).size!==headers.length||!required.every(key=>headers.includes(key)))
  throw Error("Expected unique CSV columns id,x,y,z");
 const ids=new Set(),observationIds=new Set();
 return rows.map((values,i)=>{
  if(values.length!==headers.length)throw Error("Incorrect column count on CSV record "+(i+2));
  const at=key=>values[headers.indexOf(key)]??"";
  const numeric=(key,needed=false)=>{
   const value=at(key).trim();
   if(!value&&!needed)return null;
   if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)||!Number.isFinite(Number(value)))
    throw Error("Missing or invalid "+key+" on CSV record "+(i+2));
   return Number(value);
  };
  const id=at("id").trim(),declared=at("sourceclass").trim();
  if(!id||ids.has(id.toLowerCase()))throw Error("Missing or duplicate CSV identity on record "+(i+2));
  ids.add(id.toLowerCase());
  const observationId=at("observationid").trim()||id;
  if(observationIds.has(observationId))throw Error("Duplicate CSV observation identity on record "+(i+2));
  observationIds.add(observationId);
  if(declared&&!SOURCE_CLASSES.includes(declared))throw Error("Unknown evidence source class on CSV record "+(i+2));
  const [x,y,z]=["x","y","z"].map(k=>numeric(k,true)),sigmaXY=numeric("sigmaxy"),sigmaZ=numeric("sigmaz");
  const sourceClass=sampleRows.has(canonical([id,x,y,z,sigmaXY,sigmaZ]))?"SIMULATED":declared||"UNKNOWN_SOURCE";
  const frameId=at("sourceframeid").trim(),version=at("sourceframeversion").trim();
  const covariance=at("covariance").trim()?{matrix:JSON.parse(at("covariance")),unit:at("covarianceunit").trim()}:null;
  return {id,assetId:at("assetid").trim()||id,observationId,x,y,z,sigmaXY,sigmaZ,sourceClass,
   evidenceRef:at("evidenceref"),pointDefinition:at("pointdefinition").trim()||"COVER_CENTER",
   horizontalUnit:at("horizontalunit").trim()||null,verticalUnit:at("verticalunit").trim()||null,
   sourceFrame:frameId||version?{id:frameId,version}:null,observedAt:at("observedat").trim()||null,
   uncertaintyUnit:at("uncertaintyunit").trim()||null,horizontalUncertaintyDefinition:at("horizontaluncertaintydefinition").trim()||null,
   verticalUncertaintyDefinition:at("verticaluncertaintydefinition").trim()||null,covariance,covarianceGroupId:at("covariancegroupid").trim(),
   openingId:at("openingid").trim(),evidenceSourceId:at("evidencesourceid").trim(),sequence:numeric("sequence"),chainageM:numeric("chainagem"),
   ...(at("tracereference").trim()?{traceReference:at("tracereference").trim(),traceReferenceRef:at("tracereferenceref").trim()}:{}),
   method:at("method").trim()||(["FIELD_OBSERVED","SIMULATED"].includes(sourceClass)?"TOTAL_STATION":null)};
 });
}
root.SubterraIntegrity=Object.freeze({SOURCE_CLASSES,VERSION,order,canonical,hashText,hash,text,sectorId,
 sourceClass,captureSourceClass,normalize,calculationInputs,orderedCalculationInputs,withoutCaptureTimes,surveyCsv});
})(window);
