/* TASK 04 first-order propagation and versioned engineering evidence assessments. */
(function(root){
"use strict";
const I=root.SubterraIntegrity;
const VERSION="subterra-uncertainty/1", SNAPSHOT="subterra-uncertainty-snapshot/1";
const AXES=["E","N","Z"], RAD=180/Math.PI, R95=Math.sqrt(-2*Math.log(.05));
const PSD_TOL=1e-10, CONSISTENCY_TOL=1e-8;
const MIN_CHORD=1e-9, MAX_LINEARIZATION_RATIO=.1;
const num=Number.isFinite, text=I.text, key=(...args)=>JSON.stringify(args);
const sorted=(items,by=x=>x)=>[...items].sort((a,b)=>I.order(by(a),by(b)));
const distinct=items=>sorted(new Set(items.filter(Boolean)));
const obsKey=(id,axis)=>key("OBS",id,axis);
const sectionKey=(id,kind)=>key("SECTION",id,kind);
const term=(id,coefficient=1)=>[[id,coefficient]];
function linear(...forms){
 const terms=new Map();
 for(const [id,coefficient] of forms.flat())terms.set(id,(terms.get(id)??0)+coefficient);
 return sorted([...terms].filter(([,coefficient])=>coefficient!==0),([id])=>id);
}
const scale=(form,k)=>form.map(([id,c])=>[id,k*c]);
const subtract=(a,b)=>linear(a,scale(b,-1));

function documented(raw,label){
 if(raw==null)return null;
 if(!text(raw))throw Error(label+" requires a document or explicit assumption reference");
 return text(raw);
}
function records(raw,limit,format,identity){
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>limit)throw Error("Invalid or oversized uncertainty declaration collection");
 const result=raw.map(format);
 if(new Set(result.map(identity)).size!==result.length)throw Error("Duplicate uncertainty declaration");
 return sorted(result,identity);
}
const named=(id,label)=>{
 if(!text(id))throw Error(label+" requires a stable reference");
 return text(id);
};
function assumptions(raw={}){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Supply a structured uncertainty declaration");
 const validFields=["independenceRef","isotropyRef","axisIndependenceRef","jointNormalRef","coverageFactor",
  "crossBlocks","sharedComponents","sectionDimensions","discrepancy"];
 if(Object.keys(raw).some(k=>!validFields.includes(k)))throw Error("Unknown uncertainty declaration field");
 const coverageFactor=raw.coverageFactor??2;
 if(!num(coverageFactor)||coverageFactor<=0)throw Error("Coverage factor must be positive and finite");
 const crossBlocks=records(raw.crossBlocks,512,row=>{
  const a=named(row.a,"Cross block"),b=named(row.b,"Cross block"),reference=named(row.reference,"Cross block");
  if(a===b||row.unit!=="m²"||!Array.isArray(row.matrix)||row.matrix.length!==3||
     row.matrix.some(r=>!Array.isArray(r)||r.length!==3||r.some(v=>v!==null&&!num(v))))
   throw Error("Supply a referenced 3×3 cross block in m² between distinct observations. Null denotes unknown.");
  const forward=I.order(a,b)<0;
  return {a:forward?a:b,b:forward?b:a,unit:"m²",matrix:forward?row.matrix.map(r=>r.slice()):transpose(row.matrix),reference};
 },r=>key(r.a,r.b));
 const sharedComponents=records(raw.sharedComponents,128,row=>{
  const id=named(row.id,"Shared component"),reference=named(row.reference,"Shared component");
  const standardM=row.standardM;
  if(!validStandard(standardM)||standardM===0)throw Error("Shared component requires a documented positive standard uncertainty in metres");
  const members=records(row.members,512,member=>{
   const observationId=named(member.observationId,"Shared component member"),gain=member.gain;
   if(!Array.isArray(gain)||gain.length!==3||!gain.every(num)||gain.every(x=>x===0))
    throw Error("Supply finite E/N/Z sensitivities for the common offset");
   return {observationId,gain:[...gain]};
  },r=>r.observationId);
  if(members.length<2)throw Error("A shared component requires at least two distinct observations");
  return {id,reference,standardM,members};
 },r=>r.id);
 const sectionDimensions=records(raw.sectionDimensions,256,row=>{
  if(!["DIAMETER","WALL"].includes(row.kind)||!validStandard(row.standardM))
   throw Error("Section uncertainty requires a finite standard uncertainty in metres and a diameter or wall definition");
  return {invertId:named(row.invertId,"Section uncertainty"),kind:row.kind,standardM:row.standardM,
   reference:named(row.reference,"Section uncertainty")};
 },r=>key(r.invertId,r.kind));
 let discrepancy=null;
 if(raw.discrepancy!=null){
  const {horizontalAllowanceM,verticalAllowanceM}=raw.discrepancy;
  if(!validStandard(horizontalAllowanceM)||!validStandard(verticalAllowanceM))throw Error("Discrepancy allowances must be finite and nonnegative");
  discrepancy={horizontalAllowanceM,verticalAllowanceM,reference:named(raw.discrepancy.reference,"Discrepancy assumption")};
 }
 return {independenceRef:documented(raw.independenceRef,"Independent residuals"),
  isotropyRef:documented(raw.isotropyRef,"Horizontal isotropy"),
  axisIndependenceRef:documented(raw.axisIndependenceRef,"Horizontal/vertical independence"),
  jointNormalRef:documented(raw.jointNormalRef,"Joint normal measurement model"),
  coverageFactor,crossBlocks,sharedComponents,sectionDimensions,discrepancy};
}
const validStandard=value=>num(value)&&value>=0&&num(value*value);
const transpose=m=>m[0].map((_,i)=>m.map(row=>row[i]));
const zeros=n=>Array.from({length:n},()=>Array(n).fill(0));
const close=(a,b,tol=CONSISTENCY_TOL)=>Math.abs(a-b)<=tol*Math.max(Math.abs(a),Math.abs(b));
const average=(a,b)=>a===b?a:a/2+b/2;
function positiveSemidefinite(matrix){
 // Congruence to a correlation matrix, followed by pivoted PSD elimination.
 const n=matrix.length;
 if(!n||matrix.some((row,i)=>row.length!==n||!row.every(num)||row[i]<0))return false;
 const diagonal=matrix.map((row,i)=>Math.sqrt(row[i]));
 const m=zeros(n);
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const x=matrix[i][j],y=matrix[j][i];
  if(!close(x,y,PSD_TOL))return false;
  if(!diagonal[i]||!diagonal[j]){if(x!==0)return false;continue;}
  m[i][j]=(average(x,y)/diagonal[i])/diagonal[j];
  if(!num(m[i][j])||Math.abs(m[i][j])>1+PSD_TOL)return false;
 }
 for(let p=0;p<n;p++){
  let best=p;
  for(let j=p+1;j<n;j++)if(m[j][j]>m[best][best])best=j;
  if(best!==p){
   [m[p],m[best]]=[m[best],m[p]];
   for(const row of m)[row[p],row[best]]=[row[best],row[p]];
  }
  const d=m[p][p];
  if(d<=PSD_TOL)return m.slice(p).every(row=>row.slice(p).every(x=>Math.abs(x)<=PSD_TOL));
  for(let i=p+1;i<n;i++)for(let j=i;j<n;j++)m[i][j]=m[j][i]=m[i][j]-m[i][p]*(m[j][p]/d);
 }
 return true;
}
function partialPSD(matrix){
 // Every specified 2×2 principal minor must be possible. Fully specified blocks are tested jointly.
 const n=matrix.length;
 for(let i=0;i<n;i++){
  const v=matrix[i][i];
  if(v!=null&&(!num(v)||v<0))return false;
  for(let j=0;j<i;j++){
   const w=matrix[j][j],c=matrix[i][j];
   if(v!=null&&w!=null&&c!=null&&!positiveSemidefinite([[v,c],[c,w]]))return false;
  }
 }
 const known=matrix.map((_,i)=>i).filter(i=>matrix[i][i]!=null);
 // At most six variables in input preflight. Check all specified principal submatrices.
 for(let mask=1;mask<1<<known.length;mask++){
  const indexes=known.filter((_,i)=>mask&(1<<i));
  if(indexes.length<3)continue;
  const sub=indexes.map(i=>indexes.map(j=>matrix[i][j]));
  if(sub.every(row=>row.every(num))&&!positiveSemidefinite(sub))return false;
 }
 return true;
}
function marginal(obs,policy){
 const raw=obs.uncertainty;
 const h=raw?.horizontal?.value??null,z=raw?.vertical?.value??null;
 const vh=h==null?null:h*h,vz=z==null?null:z*z;
 const matrix=raw?.covariance?.matrix;
 if(vh!=null&&!num(vh)||vz!=null&&!num(vz))return {matrix:null,issue:"INPUT_VARIANCE_OUT_OF_RANGE"};
 if(matrix){
  if(raw.covariance.unit!=="m²"||!positiveSemidefinite(matrix))return {matrix:null,issue:"INVALID_MARGINAL_XYZ_COVARIANCE"};
  if((vh!=null&&!close(vh,matrix[0][0]+matrix[1][1]))||(vz!=null&&!close(vz,matrix[2][2])))
   return {matrix:null,issue:"INCONSISTENT_SCALAR_AND_COVARIANCE"};
  return {matrix:matrix.map((row,i)=>row.map((value,j)=>average(value,matrix[j][i]))),issue:null,basis:"REPORTED_TOTAL_XYZ_COVARIANCE"};
 }
 const iso=policy.isotropyRef&&vh!=null?h/Math.SQRT2:null;
 const xy=iso==null?null:iso*iso,xz=policy.axisIndependenceRef?0:null;
 return {matrix:[[xy,xy==null?null:0,xz],[xy==null?null:0,xy,xz],[xz,xz,vz]],issue:null,
  basis:xy!=null?"RADIAL_UNCERTAINTY_WITH_DECLARED_HORIZONTAL_ISOTROPY":"REPORTED_SCALAR_UNCERTAINTY_ONLY"};
}
function model(project,policy,contested){
 const observations=[...project.manholes.map(m=>m.cover),...project.points,...(project.survey?.controls??[])];
 const byId=new Map(observations.map(o=>[o.observationId,o]));
 for(const id of [...policy.crossBlocks.flatMap(b=>[b.a,b.b]),...policy.sharedComponents.flatMap(s=>s.members.map(m=>m.observationId))])
  if(!byId.has(id))throw Error("Uncertainty declaration references an unknown observation: "+id);
 const sectionById=new Map(project.geometrySections.map(s=>[s.invertId,s]));
 for(const row of policy.sectionDimensions){
  const section=sectionById.get(row.invertId);
  const valid=row.kind==="DIAMETER"?section?.diameterDefinition==="VERTICAL_INTERNAL":section?.wallDefinition==="VERTICAL_CROWN_OFFSET";
  if(!valid||section.shape!=="CIRCULAR")throw Error("Dimension uncertainty must reference a supported section dimension");
 }
 const variables=new Map(), marginalById=new Map(), badObservations=new Map(), diagnostics=[];
 for(const obs of observations){
  if(!usable(obs)){
   if(obs.calculationIssues?.includes("INVALID_UNCERTAINTY"))
    diagnostics.push({observationIds:[obs.observationId],issue:"INVALID_TASK_00B_UNCERTAINTY_RECORD"});
   continue;
  }
  const computed=marginal(obs,policy);
  marginalById.set(obs.observationId,computed);
  if(computed.issue)badObservations.set(obs.observationId,computed.issue);
  if(contested.has(obs.observationId))badObservations.set(obs.observationId,"UNRESOLVED_CONTRADICTORY_POINT_OBSERVATIONS");
  for(const [axis,index] of AXES.map((axis,i)=>[axis,i])){
   const id=obsKey(obs.observationId,axis);
   variables.set(id,{id,observationId:obs.observationId,index,variance:computed.matrix?.[index][index]??null,
    groupId:obs.uncertainty?.groupId??null});
  }
 }
 const sections=new Map(policy.sectionDimensions.map(s=>[sectionKey(s.invertId,s.kind),s]));
 for(const section of project.geometrySections)
  for(const kind of ["DIAMETER","WALL"]){
   const id=sectionKey(section.invertId,kind),declared=sections.get(id);
   variables.set(id,{id,observationId:null,variance:declared?declared.standardM**2:null,groupId:null});
  }
 const sharedByObservation=new Map();
 const blocks=new Map(policy.crossBlocks.map(b=>[key(b.a,b.b),b]));
 for(const component of policy.sharedComponents){
  for(const member of component.members){
   if(!sharedByObservation.has(member.observationId))sharedByObservation.set(member.observationId,new Map());
   sharedByObservation.get(member.observationId).set(component.id,{gain:member.gain,standardM:component.standardM});
  }
 }
 function shared(a,b){
  if(a.observationId==null||b.observationId==null)return {value:0,documented:false};
  let value=0,documented=false;
  const left=sharedByObservation.get(a.observationId)??[];
  for(const [id,component] of left){
   const other=sharedByObservation.get(b.observationId)?.get(id);
   if(other){
    documented=true;
    value+=component.standardM**2*component.gain[a.index]*other.gain[b.index];
   }
  }
  return {value,documented};
 }
 function covariance(a,b){
  if(a.id===b.id)return a.variance;
  if(a.observationId!==null&&a.observationId===b.observationId)return marginalById.get(a.observationId)?.matrix?.[a.index][b.index]??null;
  const forward=I.order(a.observationId??"",b.observationId??"")<0;
  const block=blocks.get(forward?key(a.observationId,b.observationId):key(b.observationId,a.observationId));
  const explicit=block?.matrix[forward?a.index:b.index][forward?b.index:a.index];
  if(block)return explicit;
  const component=shared(a,b);
  if(!policy.independenceRef||a.groupId&&a.groupId===b.groupId&&!component.documented)return null;
  return component.value;
 }
 const variableList=id=>AXES.map(axis=>variables.get(obsKey(id,axis))).filter(Boolean);
 function getMatrix(items,residual=false){
  return items.map(a=>items.map(b=>{
   const total=covariance(a,b);
   if(!residual||total==null)return total;
   const sys=shared(a,b).value;
   const difference=total-sys;
   return Math.abs(difference)<=PSD_TOL*Math.max(Math.abs(total),Math.abs(sys))?0:difference;
  }));
 }
 for(const id of sharedByObservation.keys()){
  const items=variableList(id);
  if(!items.length){diagnostics.push({observationIds:[id],issue:"SHARED_COMPONENT_OBSERVATION_INELIGIBLE"});continue;}
  if(!partialPSD(getMatrix(items,true)))badObservations.set(id,"SHARED_COMPONENT_EXCEEDS_OR_CONFLICTS_WITH_MARGINAL");
 }
 for(const block of policy.crossBlocks){
  const items=[...variableList(block.a),...variableList(block.b)];
  if(items.length!==6){diagnostics.push({observationIds:[block.a,block.b],issue:"CROSS_BLOCK_OBSERVATION_INELIGIBLE"});continue;}
  if(!partialPSD(getMatrix(items))||!partialPSD(getMatrix(items,true))){
   diagnostics.push({observationIds:[block.a,block.b],issue:"INVALID_JOINT_COVARIANCE"});
  }
 }
 for(const [id,issue] of badObservations)diagnostics.push({observationIds:[id],issue});
 function propagate(forms){
  const ids=distinct(forms.flatMap(f=>f?.map(([id])=>id)??[]));
  const items=ids.map(id=>variables.get(id));
  const issue=items.map(item=>badObservations.get(item?.observationId)).find(Boolean);
  if(issue)return {status:"INVALID_INPUT",reason:issue,inputIds:ids,covariance:null};
  if(forms.some(f=>f==null)||items.some(item=>!item))return {status:"UNESTABLISHED",reason:"REQUIRED_INPUT_UNRESOLVED",inputIds:ids,covariance:null};
  if(forms.some(f=>f.some(([,coefficient])=>!num(coefficient))))return {status:"UNESTABLISHED",reason:"JACOBIAN_OUT_OF_RANGE",inputIds:ids,covariance:null};
  const joint=getMatrix(items),residual=getMatrix(items,true);
  if(diagnostics.some(d=>d.issue==="INVALID_JOINT_COVARIANCE"&&d.observationIds.every(id=>items.some(v=>v.observationId===id))))
   return {status:"INVALID_INPUT",reason:"INVALID_JOINT_COVARIANCE",inputIds:ids,covariance:null};
  if(joint.some(row=>row.some(v=>v==null)))return {status:"UNESTABLISHED",reason:"MISSING_VARIANCE_OR_CROSS_COVARIANCE",inputIds:ids,covariance:null};
  if(items.length&&(!positiveSemidefinite(joint)||!positiveSemidefinite(residual)))
   return {status:"INVALID_INPUT",reason:"INVALID_JOINT_COVARIANCE",inputIds:ids,covariance:null};
  const J=forms.map(f=>{const coefficients=new Map(f);return ids.map(id=>coefficients.get(id)??0);});
  const matrix=zeros(forms.length);
  for(let i=0;i<forms.length;i++)for(let j=i;j<forms.length;j++){
   let value=0,sum=0;
   for(let a=0;a<ids.length;a++)for(let b=0;b<ids.length;b++){
    const term=J[i][a]*joint[a][b]*J[j][b];
    value+=term;sum+=Math.abs(term);
   }
   if(!num(sum)||!num(value))return {status:"UNESTABLISHED",reason:"PROPAGATED_VARIANCE_OUT_OF_RANGE",inputIds:ids,covariance:null};
   if(value<0&&i===j&&Math.abs(value)<=64*Number.EPSILON*sum)value=0;
   matrix[i][j]=matrix[j][i]=value;
  }
  if(!positiveSemidefinite(matrix))return {status:"UNESTABLISHED",reason:"PROPAGATED_COVARIANCE_NUMERICALLY_UNRESOLVED",inputIds:ids,covariance:null};
  return {status:"ESTABLISHED",reason:null,inputIds:ids,covariance:matrix};
 }
 const rawInput=id=>{
  const obs=byId.get(id),item=marginalById.get(id);
  return obs?{observationId:id,frame:obs.normalized?.frame??null,sourceClass:obs.sourceClass,uncertainty:obs.uncertainty,
   effectiveMarginal:item?.matrix??null,marginalBasis:item?.basis??null,issue:badObservations.get(id)??null}:null;
 };
 return {propagate,rawInput,diagnostics:sorted(diagnostics,I.canonical)};
}

const unknown=(value=null,reason="REQUIRED_GEOMETRY_UNRESOLVED",inputIds=[])=>({
 value, status:"UNESTABLISHED",reason,inputIds,variance:null,standard:null,expanded:null,interval:null
});
function scalar(propagate,form,value,k){
 if(!num(value)||form==null)return unknown(value??null);
 const output=propagate([linear(form)]);
 if(!output.covariance)return {...unknown(value,output.reason,output.inputIds),status:output.status};
 const variance=output.covariance[0][0],standard=Math.sqrt(variance),expanded=k*standard;
 const lower=value-expanded,upper=value+expanded;
 if(!num(lower)||!num(upper))return unknown(value,"EXPANDED_INTERVAL_OUT_OF_RANGE",output.inputIds);
 return {value,status:"ESTABLISHED",reason:null,inputIds:output.inputIds,variance,standard,expanded,interval:[lower,upper]};
}
function horizontalRegion(matrix,policy){
 if(!matrix)return null;
 const [[xx,xy],[,yy]]=matrix,scale=Math.max(xx,yy,Math.abs(xy));
 if(scale===0)return {status:"SINGULAR",eigenvaluesM2:[0,0],orientationDegFromEast:null,ellipse95:null};
 const a=xx/scale,b=yy/scale,c=xy/scale;
 const gap=Math.hypot(a-b,2*c),major=(a+b+gap)/2;
 const minor=Math.max(0,(a*b-c*c)/major);
 const eigenvaluesM2=[major*scale,minor*scale];
 const orientationDegFromEast=gap<=PSD_TOL*major?null:(Math.atan2(2*c,a-b)*RAD/2+180)%180;
 const fullRank=minor>PSD_TOL*major;
 const axes=eigenvaluesM2.map(v=>R95*Math.sqrt(v));
 return {status:fullRank?"FULL_RANK":"SINGULAR",eigenvaluesM2,orientationDegFromEast,
  ellipse95:fullRank&&policy.jointNormalRef&&axes.every(num)?
   {semimajorM:axes[0],semiminorM:axes[1],multiplier:R95,probability:.95,assumptionRef:policy.jointNormalRef,
    scope:"CONDITIONAL_MEASUREMENT_ERROR_ONLY"}:null};
}
function position(propagate,forms,values,policy,radialInput=null){
 const faithful=forms.map((form,i)=>scalar(propagate,form,values[i],policy.coverageFactor));
 const horizontal=propagate(forms.slice(0,2)),xyz=propagate(forms);
 const matrix=horizontal.covariance;
 const radialVariance=matrix?matrix[0][0]+matrix[1][1]:null;
 return {easting:faithful[0],northing:faithful[1],elevation:faithful[2],
  xyzCovarianceM2:xyz.covariance,xyzCovarianceStatus:xyz.status,xyzCovarianceReason:xyz.reason,
  horizontalCovarianceM2:matrix,horizontalCovarianceStatus:horizontal.status,horizontalCovarianceReason:horizontal.reason,
  horizontalRadialStandardM:num(radialVariance)?Math.sqrt(radialVariance):radialInput,
  horizontalRadialBasis:matrix?"TRACE_OF_HORIZONTAL_COVARIANCE":radialInput!=null?"REPORTED_RADIAL_UNCERTAINTY_ONLY":null,
  region:horizontalRegion(matrix,policy)};
}
const xyzForms=id=>id?AXES.map(axis=>term(obsKey(id,axis))):[null,null,null];
const zForm=id=>id?term(obsKey(id,"Z")):null;
const coordinates=q=>q?[q.x,q.y,q.z]:[null,null,null];
const weighted=(a,b,t)=>a!=null&&b!=null?linear(scale(a,1-t),scale(b,t)):null;
const difference=(from,to)=>from.map((f,i)=>f!=null&&to[i]!=null?subtract(to[i],f):null);

function levelForm(endpoint,ref){
 const record=endpoint.references[ref].level;
 const invert=endpoint.section?.invertId;
 if(!num(record.value))return null;
 if(record.formula.startsWith("OBSERVED_")&&record.observationIds.length===1)return zForm(record.observationIds[0]);
 if(record.formula==="Z_INVERT_PLUS_VERTICAL_DIAMETER"||record.formula==="Z_INVERT_PLUS_HALF_VERTICAL_DIAMETER")
  return invert?linear(zForm(invert),term(sectionKey(invert,"DIAMETER"),ref==="INTERNAL_CENTERLINE"?.5:1)):null;
 if(record.formula==="Z_INTERNAL_CROWN_PLUS_DOCUMENTED_VERTICAL_WALL_OFFSET"){
  const crown=levelForm(endpoint,"INTERNAL_CROWN");
  return invert&&crown?linear(crown,term(sectionKey(invert,"WALL"))):null;
 }
 return null;
}
function endpointXYObservation(endpoint,ref){
 const record=endpoint.references[ref].level;
 return !num(record.value)?null:record.formula.startsWith("OBSERVED_")?record.observationIds[0]:endpoint.section?.invertId;
}
function endpointForms(endpoint,ref){
 return [...xyzForms(endpointXYObservation(endpoint,ref)).slice(0,2),levelForm(endpoint,ref)];
}
function groundForm(ground){
 if(!num(ground?.value))return {form:null,reason:"COMPATIBLE_GROUND_UNRESOLVED"};
 if(!["DOCUMENTED_LOCAL_COVER_GROUND_REFERENCE","COLOCATED_SURFACE_OBSERVATION"].includes(ground.formula))
  return {form:null,reason:"INTERPOLATED_SURFACE_JACOBIAN_AND_MODEL_UNCERTAINTY_UNESTABLISHED"};
 if(ground.observationIds.length!==1)return {form:null,reason:"MULTIPLE_COLOCATED_GROUND_SAMPLES_WITHOUT_DECLARED_ESTIMATOR"};
 return {form:zForm(ground.observationIds[0]),reason:null};
}
function depthResult(propagate,ground,pipe,value,k){
 if(!num(value))return unknown();
 const surface=groundForm(ground);
 if(!surface.form)return unknown(value,surface.reason,ground.observationIds);
 return scalar(propagate,pipe?subtract(surface.form,pipe):null,value,k);
}

function nonlinear(propagate,form,value,k,deltas,drivers,length){
 if(!num(length)||length<=MIN_CHORD)return unknown(value??null,"NEAR_SINGULAR_NOMINAL_CHORD");
 const axis=drivers.map((row,i)=>scalar(propagate,row,deltas[i],k));
 const missing=axis.find(v=>v.status!=="ESTABLISHED");
 if(missing)return {...unknown(value,missing.reason,missing.inputIds),status:missing.status};
 const radius=Math.hypot(...axis.map(row=>row.standard));
 if(radius/length>MAX_LINEARIZATION_RATIO)
  return unknown(value,"FIRST_ORDER_LINEARIZATION_UNSUPPORTED_AT_STATED_UNCERTAINTY",distinct(axis.flatMap(row=>row.inputIds)));
 return scalar(propagate,form,value,k);
}
function referenceCoordinates(project,geometry){
 const byId=new Map([...project.manholes.map(m=>m.cover),...project.points].map(p=>[p.observationId,p]));
 const ref=geometry.metrics.spatialReference;
 return geometry.endpoints.map(endpoint=>ref?
  {forms:endpointForms(endpoint,ref),values:coordinates(endpoint.references[ref].location),observationId:endpointXYObservation(endpoint,ref)}:
  {forms:[...xyzForms(endpoint.anchorObservationId).slice(0,2),null],
   values:[...coordinates(byId.get(endpoint.anchorObservationId)?.normalized).slice(0,2),null],observationId:endpoint.anchorObservationId});
}
const finite=value=>num(value)?value:null;
function quantitative(project,geometry,policy,contested){
 const M=model(project,policy,contested),{propagate}=M,k=policy.coverageFactor;
 const [a,b]=referenceCoordinates(project,geometry);
 const delta=difference(a.forms,b.forms),values=b.values.map((value,i)=>value==null||a.values[i]==null?null:finite(value-a.values[i]));
 const [dx,dy]=values,L=geometry.metrics.horizontal.value,D=geometry.metrics.spatial.value;
 const dxy=delta.slice(0,2),planForm=L>0&&dxy.every(Boolean)?linear(scale(delta[0],dx/L),scale(delta[1],dy/L)):null;
 const spatialForm=D>0&&delta.every(Boolean)?linear(...delta.map((f,i)=>scale(f,values[i]/D))):null;
 const bearingForm=L>0&&dxy.every(Boolean)?linear(scale(delta[0],RAD*(dy/L)/L),scale(delta[1],-RAD*(dx/L)/L)):null;
 const [invertA,invertB]=geometry.endpoints.map(e=>e.references.INTERNAL_INVERT);
 const [ia,ib]=geometry.endpoints.map(e=>endpointForms(e,"INTERNAL_INVERT"));
 const invDelta=difference(ia,ib),fall=geometry.metrics.signedInvertFall.value;
 const invValues=coordinates(invertB.location).map((z,i)=>z==null||!invertA.location?null:z-coordinates(invertA.location)[i]);
 const invLength=invertA.location&&invertB.location?Math.hypot(invValues[0],invValues[1]):null;
 const invFall=invDelta[2]?scale(invDelta[2],-1):null;
 const gradient=geometry.metrics.signedGradient.value;
 const gradientForm=invLength>0&&invDelta.every(Boolean)?linear(
  scale(invDelta[0],-(gradient/invLength)*(invValues[0]/invLength)),
  scale(invDelta[1],-(gradient/invLength)*(invValues[1]/invLength)),scale(invFall,100/invLength)):null;
 const metrics={
  endpointDifference:position(propagate,delta,values,policy),
  planChord:nonlinear(propagate,planForm,L,k,values.slice(0,2),dxy,L),
  spatialChord:num(D)?nonlinear(propagate,spatialForm,D,k,values,delta,D):unknown(D),
  bearing:nonlinear(propagate,bearingForm,geometry.metrics.bearing.value,k,values.slice(0,2),dxy,L),
  invertFall:scalar(propagate,invFall,fall,k),
  gradient:num(gradient)?nonlinear(propagate,gradientForm,gradient,k,invValues.slice(0,2),invDelta.slice(0,2),invLength):unknown(gradient)
 };
 const gravity={
  fall:sign(metrics.invertFall),gradient:sign(metrics.gradient),coverageFactor:k,
  intervalInterpretation:"EXPANDED_UNCERTAINTY_INTERVAL_WITH_NO_ASSIGNED_PROBABILITY",
  hydraulicDirection:"SEPARATE_FROM_GEOMETRIC_FALL",
 };
 const endpointResults=geometry.endpoints.map((endpoint,i)=>{
  const pos=i===0?a:b,raw=M.rawInput(pos.observationId);
  const radial=raw=>!raw?.issue&&raw?.marginalBasis?raw?.uncertainty?.horizontal?.value??null:null;
  const anchor=geometry.observations.find(o=>o.observation.observationId===endpoint.anchorObservationId);
  const anchorInput=M.rawInput(endpoint.anchorObservationId);
  return {assetId:endpoint.assetId,portId:endpoint.portId,
   assessmentPosition:position(propagate,pos.forms,pos.values,policy,radial(raw)),
   observedAnchor:anchor?.value?{observationId:endpoint.anchorObservationId,definition:anchor.pointDefinition,
    position:position(propagate,xyzForms(endpoint.anchorObservationId),coordinates(anchor.value),policy,radial(anchorInput))}:null,
   referenceLevels:Object.fromEntries(Object.entries(endpoint.references).map(([ref,r])=>{
    const form=levelForm(endpoint,ref);
    return [ref,{elevation:scalar(propagate,form,r.level.value,k),depth:depthResult(propagate,r.ground,form,r.depth.value,k),
     sectionReference:endpoint.section?.evidenceRef??null,physicalDefinition:r.definition}];
   }))};
 });
 const activeScenario=geometry.scenario.status==="INFERRED_HYPOTHESIS";
 const profile=activeScenario?geometry.profile.rows.filter(r=>r.t===0||r.t===.25||r.t===.5||r.t===.75||r.t===1).map(row=>{
  const forms=a.forms.map((f,i)=>weighted(f,b.forms[i],row.t));
  const pos=position(propagate,forms,coordinates(row.position.value),policy);
  const levels=Object.fromEntries(Object.entries(row.levels).map(([ref,record])=>{
   const endpoint=geometry.endpoints;
   const form=row.t===0?levelForm(endpoint[0],ref):row.t===1?levelForm(endpoint[1],ref):
    weighted(levelForm(endpoint[0],ref),levelForm(endpoint[1],ref),row.t);
   return [ref,{elevation:scalar(propagate,form,record.value,k),depth:depthResult(propagate,row.ground,form,
    row.depths[root.SubterraGeometry.DEPTH[ref]].value,k)}];
  }));
  return {t:row.t,scope:"FIXED_FRACTION_CONDITIONAL_STRAIGHT_SPAN",position:pos,levels,sensitivity:sensitivity(pos,policy)};
 }):[];
 const requiredInputs=[
  ...metrics.planChord.inputIds,...metrics.spatialChord.inputIds,...metrics.bearing.inputIds,...metrics.invertFall.inputIds,...metrics.gradient.inputIds,
  ...endpointResults.flatMap(e=>Object.values(e.referenceLevels).flatMap(r=>[...r.elevation.inputIds,...r.depth.inputIds])),
  ...[a,b].flatMap(e=>e.forms.flatMap(row=>row?.map(([id])=>id)??[])),
  ...endpointResults.flatMap(e=>e.observedAnchor?[obsKey(e.observedAnchor.observationId,"Z")]:[])
 ];
 const used=distinct(requiredInputs.map(id=>JSON.parse(id)).filter(k=>k[0]==="OBS").map(k=>k[1]));
 const inputs=used.map(M.rawInput);
 return {measurementUncertainty:{coverageFactor:k,scalarIntervalProbability:null,metrics,gravity,endpoints:endpointResults,
  conditionalProfile:profile,sourceInputs:inputs,diagnostics:M.diagnostics},
  hiddenAlignmentUncertainty:{status:"UNESTABLISHED",positionalAccuracyM:null,verifiedRegion:null,
   discrepancy:policy.discrepancy?{...policy.discrepancy,status:"ENGINEERING_SENSITIVITY_ASSUMPTION_ONLY"}:null,
   meaning:"MEASUREMENT_UNCERTAINTY_DOES_NOT_ESTABLISH_ACTUAL_INTERMEDIATE_ALIGNMENT"}};
}
function sign(result){
 if(!result.interval)return "INSUFFICIENT_UNCERTAINTY_INPUTS";
 const [lower,upper]=result.interval;
 if(lower>0)return "GEOMETRICALLY_POSITIVE";
 if(upper<0)return "GEOMETRICALLY_NEGATIVE";
 return "SIGN_UNRESOLVED_WITHIN_INTERVAL";
}
function sensitivity(position,policy){
 if(!policy.discrepancy)return null;
 const {horizontalAllowanceM,verticalAllowanceM}=policy.discrepancy;
 const horizontal=position.region?policy.coverageFactor*Math.sqrt(position.region.eigenvaluesM2[0])+horizontalAllowanceM:null;
 const vertical=position.elevation.expanded==null?null:position.elevation.expanded+verticalAllowanceM;
 return {horizontalEnvelopeM:num(horizontal)?horizontal:null,verticalEnvelopeM:num(vertical)?vertical:null,
  meaning:"ADDITIVE_ASSUMED_DISCREPANCY_PLUS_EXPANDED_MEASUREMENT_BUDGET_WITHOUT_PROBABILITY"};
}

const RUBRIC="subterra-engineering-coverage/1";
const WEIGHTS=Object.freeze({FRAME:8,CONTROL:10,COVERS:14,INVENTORY:10,PORT_SCOPE:8,PORT_CENTRES:10,
 INVERTS:16,OUTWARD_AXIS:8,GROUND_AT_INVERT:8,CONTINUITY:16,SCOPED_TRACE:10});
const usable=obs=>!!obs?.normalized&&["FIELD_OBSERVED","SIMULATED"].includes(obs.sourceClass);
const claimId=obs=>obs?.observationId??obs?.id;
const slot=(label,ids,missing)=>({label,satisfied:ids.length>0,recordIds:distinct(ids),missing:ids.length?null:missing});
function coverage(project,geometry,candidate,edge){
 const C=root.SubterraChecklist;
 const p=project,ends=geometry.endpoints,requirements=[];
 const add=(id,name,rationale,slots,exclusion=null)=>{
  const satisfiedCount=slots.filter(s=>s.satisfied).length;
  requirements.push({id,name,weight:WEIGHTS[id],rationale,applicable:exclusion==null,exclusion,
   satisfiedCount,requiredCount:slots.length,fraction:slots.length?satisfiedCount/slots.length:null,
   contribution:slots.length?WEIGHTS[id]*(satisfiedCount/slots.length):0,slots});
 };
 const assets=ends.map(end=>p.manholes.find(m=>m.id===end.assetId));
 const pointSlot=(end,kind)=>{
  const r=C.pointResult(p,kind,end.assetId,end.openingId);
  return slot(end.assetId+" / "+end.openingId,r.status==="COMPLETED"?[r.point.observationId]:[],
   r.issue??"Compatible uniquely resolved "+kind+" is missing.");
 };
 const frame=geometry.frame;
 add("FRAME","Coordinate reference frame","A declared frame is necessary for compatible XYZ and vertical references.",
  [slot("Primary frame",[frame.id],"Primary frame is missing.")]);
 const controls=(p.survey?.controls??[]).filter(obs=>usable(obs)&&[obs.instrumentRef,obs.observerRef,obs.sessionRef,obs.evidenceRef].every(text)&&
  (frame.verticalKind!=="LOCAL_BENCHMARK"||obs.benchmarkStatus==="DOCUMENTED"));
 add("CONTROL","Traceable survey control","Attributable reference and setup context support audit without establishing independent calibration or closure.",
  [slot("Reference and control observation",controls.map(claimId),"Need a compatible control with instrument, observer, session, evidence reference and a documented local benchmark where used.")]);
 add("COVERS","Visible endpoint covers","Both visible asset locations support the provisional candidate.",
  assets.map(m=>slot(m.id,usable(m.cover)&&m.cover.method==="TOTAL_STATION"?[m.cover.observationId]:[],
   "Compatible Total Station cover XYZ is missing.")));
 add("INVENTORY","Visible opening inventory","The candidate depends on the completeness of visible port inventory at both assets.",
  assets.map(m=>slot(m.id,m.inventoryComplete&&m.openings.some(o=>["FIELD_OBSERVED","SIMULATED"].includes(o.sourceClass))?[m.id]:[],
   "A documented visible-opening inventory is incomplete or unavailable.")));
 add("PORT_SCOPE","Selected physical endpoint ports","Unscoped intermediate geometry and documentation cannot substitute for a defined physical candidate.",
  ends.map(e=>slot(e.assetId,e.portId?[e.portId]:[],"Select a candidate with a registered physical port.")));
 const noPorts="Physical ports have not been selected. PORT_SCOPE remains outstanding. The record is assessed only at asset level.";
 const portRule=(id,name,rationale,measure)=>add(id,name,rationale,edge?ends.map(measure):[],edge?null:noPorts);
 portRule("PORT_CENTRES","Opening centre XYZ","Measured physical openings separate provisional cover connectors from surveyed endpoints.",
  e=>pointSlot(e,"OPENING_CENTER"));
 portRule("INVERTS","Internal pipe invert XYZ","Independent evidence slots at each endpoint support the signed fall and gradient.",
  e=>pointSlot(e,"PIPE_INVERT"));
 portRule("OUTWARD_AXIS","Measured outward opening bearings","An outward axis is geometrically useful only when measured from a separate eligible opening centre.",
  (e,i)=>{
   const axis=pointSlot(e,"PIPE_AXIS_POINT"),feature=i?candidate.features.openingDirectionTo:candidate.features.openingDirectionFrom;
   const center=pointSlot(e,"OPENING_CENTER");
   return slot(axis.label,axis.satisfied&&center.satisfied&&num(feature.value)?[...axis.recordIds,...center.recordIds]:[],
    axis.missing??center.missing??"Outward direction is unresolved or coincident.");
  });
 portRule("GROUND_AT_INVERT","Co-located ground at each invert","Depth evidence requires a compatible ground surface at the referenced pipe position.",
  e=>{
   const ground=e.references.INTERNAL_INVERT.ground;
   const direct=ground.formula==="COLOCATED_SURFACE_OBSERVATION"||ground.formula==="DOCUMENTED_LOCAL_COVER_GROUND_REFERENCE";
   return slot(e.assetId+" / "+e.openingId,direct&&num(ground.value)?ground.observationIds:[],
    "Co-located compatible ground is missing, conflicting, or only conditionally interpolated.");
  });
 const documented=String(edge?.connectivity.status).startsWith("DOCUMENTED_")&&!edge.constraints.some(c=>c.category==="DOCUMENTED_PHYSICAL_CONFLICT");
 add("CONTINUITY","Reviewed endpoint connectivity evidence","An attributable, effectively reviewed document supports the physical port pair without establishing hydraulic direction.",
  edge?[slot("Unordered physical port pair",documented?edge.connectivity.documents.map(claimId):[],
   "Scoped attributable endpoint evidence is missing, revoked or in conflict.")]:[],edge?null:noPorts);
 const trace=geometry.trace.points.filter(item=>ends.some(e=>e.assetId===item.observation.assetId&&e.openingId!=null&&e.openingId===item.observation.openingId));
 const quarantinedIds=new Set(geometry.trace.quarantined.map(q=>q.id));
 const scopedQuarantine=p.points.some(o=>quarantinedIds.has(o.observationId)&&ends.some(e=>e.assetId===o.assetId&&e.openingId===o.openingId));
 const traceApplicable=!!edge&&(trace.length>0||scopedQuarantine);
 const groups=new Map();
 for(const point of trace){
  if(point.verificationStatus!=="DOCUMENTED_TECHNICAL_REVIEW"||point.flags.length)continue;
  if(!groups.has(point.source.id))groups.set(point.source.id,[]);
  groups.get(point.source.id).push(point.observation.observationId);
 }
 const supportedTrace=!scopedQuarantine&&trace.every(t=>!t.flags.length);
 const traceIds=supportedTrace?[...groups.values()].filter(ids=>ids.length>=2).flat():[];
 add("SCOPED_TRACE","Review of captured trace","When attributed trace is submitted, review its source-linked observations and resolve flagged disagreement.",
  traceApplicable?[slot("Scoped trace acquisition",traceIds,"Need two consistent, effectively reviewed observations within one attributable acquisition and no unresolved trace conflict.")]:[],
  traceApplicable?null:!edge?noPorts:"No attributed trace observations have been submitted for this physical candidate.");
 const applicable=requirements.filter(r=>r.applicable);
 const weight=applicable.reduce((sum,r)=>sum+r.weight,0),credit=applicable.reduce((sum,r)=>sum+r.contribution,0);
 const complete=applicable.length>0&&applicable.every(r=>r.satisfiedCount===r.requiredCount);
 const value=complete?100:100*(credit/weight),display=complete?100:Math.min(99.9,Math.floor(value*10)/10);
 return {schema:RUBRIC,value,display,complete,weightSum:weight,weightedSatisfied:credit,requirements,
  scope:project.simulationFlag?"SIMULATION_EVIDENCE_CONTEXT":"ENGINEERING_EVIDENCE_IN_MODEL_SCOPE",
  interpretation:"ACQUISITION_COVERAGE_INDEX_WITHOUT_DETECTION_PROBABILITY_OR_ACCESS_CLEARANCE"};
}
function angularResidual(direction,expected){
 return num(direction)&&num(expected)?Math.abs(((direction-expected+540)%360)-180):null;
}
const reverseBearing=bearing=>num(bearing)?(bearing+180)%360:null;
function dimensionSummary(candidate,edge){
 const f=candidate.features;
 const pair=[
  {portId:candidate.from.portId,measuredDeg:f.openingDirectionFrom.value,nominalDeg:f.bearing.value,
   observationIds:f.openingDirectionFrom.observationIds,residualDeg:angularResidual(f.openingDirectionFrom.value,f.bearing.value)},
  {portId:candidate.to.portId,measuredDeg:f.openingDirectionTo.value,nominalDeg:reverseBearing(f.bearing.value),
   observationIds:f.openingDirectionTo.observationIds,residualDeg:angularResidual(f.openingDirectionTo.value,reverseBearing(f.bearing.value))}
 ];
 return {openingDirections:pair,material:f.material,diameter:f.diameter,nominalInvertFall:f.invertDifference,
  nominalGradient:f.chordGrade,trace:{reviewedIds:(f.trace.value?.retainedObservations??[])
   .filter(r=>r.verificationStatus==="DOCUMENTED_TECHNICAL_REVIEW").map(r=>r.observationId),conflictStatus:f.trace.conflictStatus},
  documentaryStatus:edge?.connectivity.status??"UNRESOLVED",feasibility:edge?.feasibility??null};
}
function compareDirections(selected,alternative){
 return selected.openingDirections.filter(a=>a.portId&&alternative.openingDirections.some(b=>a.portId===b.portId)).map(a=>{
  const b=alternative.openingDirections.find(row=>row.portId===a.portId);
  const comparable=num(a.residualDeg)&&num(b.residualDeg)&&a.observationIds.length>0&&I.canonical(a.observationIds)===I.canonical(b.observationIds);
  return {portId:a.portId,selectedResidualDeg:a.residualDeg,alternativeResidualDeg:b.residualDeg,
   differenceDeg:comparable?b.residualDeg-a.residualDeg:null};
 });
}
function support(network,candidate,geometry,edge,gravity,contested){
 const dim=dimensionSummary(candidate,edge),flags=[];
 const trace=geometry.trace.points;
 const attributableTrace=trace.some(t=>t.verificationStatus==="DOCUMENTED_TECHNICAL_REVIEW"&&t.observation.openingId&&
  t.flags.length===0);
 const traceConflict=trace.some(t=>t.flags.some(f=>f!=="PREDICTION_UNAVAILABLE"&&f!=="ACQUISITION_ORDER_UNRESOLVED"));
 if(traceConflict)flags.push("TRACE_DISAGREEMENT_REQUIRES_RECONCILIATION");
 if(edge?.connectivity.status==="DOCUMENTARY_CONFLICT"||edge?.constraints.some(c=>c.category==="DOCUMENTED_PHYSICAL_CONFLICT"))
  flags.push("DOCUMENTARY_CONFLICT_OR_CONSTRAINT");
 if(dim.material.conflictStatus==="UNRESOLVED_CONFLICT"||dim.diameter.conflictStatus==="UNRESOLVED_CONFLICT")
  flags.push("SOFT_ATTRIBUTE_DISAGREEMENT");
 if(candidate.features.spatialConflict?.conflictStatus==="UNRESOLVED_CONFLICT")flags.push("DOCUMENTED_SPATIAL_DISAGREEMENT");
 if(contested.size)flags.push("UNRESOLVED_CONTRADICTORY_POINT_OBSERVATIONS");
 const geometryConflict=geometry.conflictFlags.filter(f=>f.startsWith("MEASURED_")||f==="CONFLICTING_COLOCATED_SURFACE_ELEVATIONS");
 flags.push(...geometryConflict);
 const documentary=dim.documentaryStatus.startsWith("DOCUMENTED_");
 const state=flags.length?"CONFLICTING_EVIDENCE":documentary?dim.documentaryStatus:attributableTrace?
  "SUPPORTED_BY_ATTRIBUTABLE_EVIDENCE":edge&&geometry.metrics.spatial.value!=null?"GEOMETRICALLY_CONSISTENT":"UNRESOLVED";
 const searchIncomplete=network.search.status==="INCOMPLETE"||!network.search.candidateSearchComplete;
 const alternatives=[];
 const membership=item=>edge?item.portIds.some(id=>edge.portIds.includes(id)):
  item.directionCandidateIds.some(id=>candidate.assetPairId===byId.get(id)?.assetPairId);
 const byId=new Map(network.candidates.map(c=>[c.id,c]));
 for(const item of network.physicalEdges.filter(x=>x.id!==edge?.id&&membership(x))){
  const other=byId.get(item.directionCandidateIds[0]);
  if(!other)continue;
  const summary=dimensionSummary(other,item);
  const excluded=!item.feasibility.locallyEligible||item.feasibility.globallyFeasible===false;
  alternatives.push({candidateId:other.id,edgeId:item.id,endpoints:[other.from,other.to],status:excluded?"MODELED_CONDITIONAL_EXCLUSION":"REMAINS_IN_CONSIDERATION",
   evidence:summary,directionComparison:compareDirections(dim,summary),
   comparison:"SEPARATE_DIMENSIONS_WITHOUT_COMPOSITE_RANK"});
 }
 const endpoints=new Set([candidate.from.assetId,candidate.to.assetId]),placeholders=new Set();
 for(const other of network.candidates){
  if(other.id===candidate.id||other.edgeId||(!edge&&other.assetPairId===candidate.assetPairId)||placeholders.has(other.assetPairId)||
     ![other.from.assetId,other.to.assetId].some(id=>endpoints.has(id)))continue;
  placeholders.add(other.assetPairId);
  alternatives.push({candidateId:other.id,edgeId:null,endpoints:[other.from,other.to],status:"REMAINS_IN_CONSIDERATION",
   evidence:dimensionSummary(other,null),directionComparison:[],comparison:"ASSET_PLACEHOLDER_NO_PHYSICAL_PORT_ASSERTION"});
 }
 const retained=alternatives.filter(a=>a.status==="REMAINS_IN_CONSIDERATION");
 const meaning=searchIncomplete?"SEARCH_INCOMPLETE":network.search.status==="CONFLICT"?"DOCUMENTARY_MODEL_CONFLICT":
  retained.length?"UNRESOLVED_COMPETING_OR_INCOMPARABLE_ALTERNATIVES":!edge?"PHYSICAL_PORT_SCOPE_UNRESOLVED":"NO_OTHER_RETAINED_ALTERNATIVE_IN_MODELED_SCOPE";
 return {state,documentaryStatus:dim.documentaryStatus,probability:null,probabilityStatus:"UNESTABLISHED_NO_CALIBRATION",
  physicalVerification:"UNESTABLISHED",hydraulicFlow:edge?.hydraulicFlow??{status:"UNRESOLVED",direction:null,documents:[]},
  intermediateAlignment:"UNRESOLVED",effectiveDocuments:edge?.connectivity.documents??[],conflicts:distinct(flags),geometryFallSign:gravity.fall,
  measuredDimensions:dim,alternatives,competitionStatus:meaning,search:{status:network.search.status,incomplete:searchIncomplete,
   visitedAssetPairs:network.search.visitedAssetPairs,unassessedAssetPairs:network.search.unassessedAssetPairs,
   matchingCountsMeaning:"EXACT_MODELED_ENUMERATION_COUNTS_WITHOUT_PROBABILITY"},
  interpretation:"NO_MODELED_MATCHING_OR_GEOMETRIC_FEATURE_CONFIRMS_UNOBSERVED_PHYSICAL_ALIGNMENT"};
}
function options(raw){
 const round=raw?.acquisitionRound??null;
 if(round!==null&&!["R0","R1","R2","R3"].includes(round))throw Error("Invalid acquisition round");
 return {geometry:root.SubterraGeometry.options(raw?.geometry),acquisitionRound:round,
  declarations:assumptions(raw?.declarations)};
}
function calculate(data,config,inspect=null){
 const E=root.SubterraV2;
 return E.geometryResult(data,config.geometry,({project,network,candidate,geometry})=>{
  const edge=network.physicalEdges.find(e=>e.id===candidate.edgeId)??null;
  const contested=new Set();
  for(const endpoint of geometry.endpoints.filter(e=>e.openingId!=null)){
   for(const kind of ["OPENING_CENTER","PIPE_AXIS_POINT",...Object.values(root.SubterraGeometry.REF)]){
    const item=root.SubterraChecklist.pointResult(project,kind,endpoint.assetId,endpoint.openingId);
    if(item.status==="CONFLICTING")for(const observation of item.records)contested.add(observation.observationId);
   }
  }
  const uncertainty=quantitative(project,geometry,config.declarations,contested);
  const result={schema:VERSION,projectId:project.id,candidateId:candidate.id,frame:geometry.frame,
   acquisitionRound:config.acquisitionRound,geometryReference:config.geometry.reference,scenario:geometry.scenario,
   simulationFlag:project.simulationFlag,declarations:config.declarations,
   evidenceCoverage:coverage(project,geometry,candidate,edge),
   connectivitySupport:support(network,candidate,geometry,edge,uncertainty.measurementUncertainty.gravity,contested),...uncertainty,
   limitations:["FIRST_ORDER_QUALIFIED_MEASUREMENT_UNCERTAINTY","NO_PHYSICAL_ACCURACY_OR_FORMAL_CERTIFICATION",
    "NO_EXCAVATION_AUTHORIZATION"]};
  return inspect?inspect({project,network,candidate,geometry,result}):result;
 });
}
function freeze(project,data,raw){
 const config=options(raw),history=project.uncertaintyAssessments??[],previousOutputHash=history.at(-1)?.outputHash??null;
 const canonicalData=root.SubterraGeometry.canonicalData(data),result=calculate(canonicalData,config);
 const record={schema:SNAPSHOT,engine:VERSION,id:"UNCERTAINTY-"+(history.length+1),config,data:canonicalData,result,previousOutputHash,
  inputHash:I.hash([canonicalData,config,previousOutputHash]),outputHash:I.hash(result)};
 return {...project,uncertaintyAssessments:[...history,record]};
}
function replay(snapshot){
 if(snapshot?.schema!==SNAPSHOT||snapshot.engine!==VERSION)throw Error("Unsupported uncertainty snapshot version");
 const config=options(snapshot.config),data=root.SubterraGeometry.canonicalData(snapshot.data);
 if(I.canonical(config)!==I.canonical(snapshot.config)||I.hash([data,config,snapshot.previousOutputHash])!==snapshot.inputHash||
    I.hash(snapshot.result)!==snapshot.outputHash)throw Error("Uncertainty snapshot integrity check failed");
 const result=calculate(data,config);
 if(I.hash(result)!==snapshot.outputHash)throw Error("Uncertainty snapshot replay differs");
 return result;
}
function validateProject(p){
 if(!Array.isArray(p.uncertaintyAssessments))throw Error("Invalid uncertainty assessment history");
 let previous=null;
 for(const [i,record] of p.uncertaintyAssessments.entries()){
  if(record?.id!=="UNCERTAINTY-"+(i+1)||record.data?.id!==p.id||record.previousOutputHash!==previous)
   throw Error("Uncertainty snapshot history link failed");
  replay(record);
  previous=record.outputHash;
 }
}
root.SubterraUncertainty=Object.freeze({VERSION,RUBRIC,options,calculate,freeze,replay,validateProject});
})(window);
