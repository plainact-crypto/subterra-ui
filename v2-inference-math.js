/* Conservative interval and finite geometric operations for declared inference models. */
(function(root){
"use strict";
const finite=Number.isFinite, sq=x=>x*x;
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const diff=(a,b)=>a.map((v,i)=>v-b[i]);
const along=(p,d,t)=>p.map((v,i)=>v+t*d[i]);
const norm=a=>Math.hypot(...a);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const guard=(...v)=>64*Number.EPSILON*Math.max(1,...v.map(Math.abs));
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
const band=v=>Array.isArray(v)&&v.length===2&&v.every(finite)&&v[0]<=v[1];
const box=v=>Array.isArray(v)&&v.length===2&&v.every(vec)&&v[0].every((x,i)=>x<=v[1][i]);
const exact=v=>!!v&&v[0].every((x,i)=>x===v[1][i]);
const contains=(b,v)=>b[0].every((x,i)=>v[i]>=x&&v[i]<=b[1][i]);
const ordered=(lo,hi,...inputs)=>{
 if(![lo,hi,...inputs].every(finite)||lo>hi)return null;
 const g=guard(lo,hi,...inputs),out=[lo-g,hi+g];
 return out.every(finite)?out:null;
};
const subtract=(a,b)=>a&&b?ordered(a[0]-b[1],a[1]-b[0],...a,...b):null;
const product=(a,b)=>{
 if(!a||!b)return null;
 const values=a.flatMap(x=>b.map(y=>x*y));
 return ordered(Math.min(...values),Math.max(...values));
};
function quotient(n,d){
 if(!n||!d||d[0]<=0)return null;
 const v=n.flatMap(x=>d.map(y=>x/y));
 return ordered(Math.min(...v),Math.max(...v));
}
function height(source,length,grade){
 return subtract(source,product(length,grade));
}
function distance(a,b,dimensions=3){
 if(!a||!b)return null;
 const deltas=a[0].slice(0,dimensions).map((_,i)=>subtract([a[0][i],a[1][i]],[b[0][i],b[1][i]]));
 if(deltas.some(d=>!d))return null;
 const min=deltas.map(([l,h])=>l<=0&&h>=0?0:Math.min(Math.abs(l),Math.abs(h)));
 const max=deltas.map(d=>Math.max(...d.map(Math.abs)));
 const v=ordered(norm(min),norm(max));
 return v?[Math.max(0,v[0]),v[1]]:null;
}
function compare(interval,lo,hi,strictLow=false){
 if(!interval)return {state:"UNKNOWN",violation:null};
 const [l,h]=interval;
 if((lo!=null&&(h<lo||strictLow&&h<=lo))||(hi!=null&&l>hi))
  return {state:"FAIL_BOUNDED",violation:violation(interval,lo,hi)};
 if((lo==null||(strictLow?l>lo:l>=lo))&&(hi==null||h<=hi))
  return {state:"PASS_BOUNDED",violation:violation(interval,lo,hi)};
 return {state:"OVERLAP",violation:violation(interval,lo,hi)};
}
function violation([l,h],lo,hi){
 const values=[...(lo==null?[]:[[lo-h,lo-l]]),...(hi==null?[]:[[l-hi,h-hi]])];
 return values.length?ordered(Math.max(...values.map(r=>r[0])),Math.max(...values.map(r=>r[1])),l,h):null;
}
function angle(a,b){
 if(!vec(a)||!vec(b))return null;
 const u=unit(a),v=unit(b);
 if(!u||!v)return null;
 return Math.atan2(norm(cross(u,v)),dot(u,v));
}
const unit=v=>{const d=norm(v);return d>0&&finite(d)?v.map(x=>x/d):null;};
const scatter=(b,p)=>b?norm(p.map((x,i)=>Math.max(Math.abs(x-b[0][i]),Math.abs(b[1][i]-x))))+guard(...p):null;
function direction(a,b,p,q){
 const d=diff(b.xyz,a.xyz),axis=diff(q.xyz,p.xyz),nominal=angle(d,axis);
 const errors=[scatter(a.box,a.xyz),scatter(b.box,b.xyz),scatter(p.box,p.xyz),scatter(q.box,q.xyz)];
 if(nominal==null||errors.some(x=>x==null))return {nominal,interval:null};
 const dr=(errors[0]+errors[1])/norm(d),ar=(errors[2]+errors[3])/norm(axis);
 if(!finite(dr)||!finite(ar)||dr>=1||ar>=1)return {nominal,interval:null};
 const spread=Math.asin(dr)+Math.asin(ar)+guard(nominal,dr,ar);
 return {nominal,interval:[Math.max(0,nominal-spread),Math.min(Math.PI,nominal+spread)]};
}
function pointResidual(x,p,q){
 const d=diff(q,p),length=norm(d);
 if(!length)return null;
 const u=unit(d),t=Math.max(0,Math.min(length,dot(diff(x,p),u)));
 return norm(diff(x,along(p,u,t)));
}
function skew(p,q,a,b){
 const u=unit(a),v=unit(b);
 if(!u||!v)return null;
 const n=cross(u,v),size=norm(n),delta=diff(q,p);
 if(size===0)return norm(cross(delta,u));
 return size<=guard(size)?null:Math.abs(dot(delta,n))/size;
}
function projectionBox(a,b,radius=0){
 if(!a||!b||!finite(radius)||radius<0)return null;
 const ranges=a[0].map((_,i)=>ordered(Math.min(a[0][i],b[0][i])-radius,Math.max(a[1][i],b[1][i])+radius));
 return ranges.every(Boolean)?[ranges.map(r=>r[0]),ranges.map(r=>r[1])]:null;
}
const miss=(reason)=>({state:"MISS",reason,hits:[]});
const unknown=reason=>({state:"UNKNOWN",reason,hits:[]});
function finiteWall(origin,vector,wall){
 const d=unit(vector);
 if(!d||!vec(origin)||!wall||!finite(wall.rayMaxM)||wall.rayMaxM<=0)return unknown("INVALID_RAY");
 const rz=wall.z;
 if(!band(rz)||rz[0]>=rz[1]||!Array.isArray(wall.center)||wall.center.length!==2||!wall.center.every(finite))
  return unknown("INVALID_FINITE_WALL");
 const rel=[origin[0]-wall.center[0],origin[1]-wall.center[1]];
 if(!rel.every(finite))return unknown("NUMERICAL_RANGE");
 const g=guard(...origin,...wall.center,...rel,...rz,wall.rayMaxM);
 let hits,inside=false,rangeGuard=g;
 if(wall.shape==="CYLINDER"){
  const r=wall.radiusM,a=sq(d[0])+sq(d[1]);
  if(!finite(r)||r<=0)return unknown("INVALID_CYLINDER_RADIUS");
  if(a<=guard(a))return unknown("RAY_PARALLEL_TO_CYLINDER_AXIS");
  const b=2*(rel[0]*d[0]+rel[1]*d[1]),c=sq(rel[0])+sq(rel[1])-sq(r);
  const disc=sq(b)-4*a*c,eps=guard(sq(b),4*a*c)+32*g*(Math.abs(b)+norm(rel)+r+1);
  if(!finite(disc))return unknown("NUMERICAL_RANGE");
  if(disc< -eps)return miss("NO_SIDE_ROOT");
  if(disc<=eps)return unknown("TANGENCY_OR_NUMERICAL_CONTACT");
  inside=c< -g;
  const root=Math.sqrt(disc),stable=-.5*(b+(b>=0?1:-1)*root);
  rangeGuard=Math.max(g,8*(g+eps/root)/a);
  hits=[stable/a,c/stable].sort((x,y)=>x-y).map((t,i)=>{
   const x=along(origin,d,t);
   return {t,xyz:x,normal:unit([x[0]-wall.center[0],x[1]-wall.center[1],0]),face:"CYLINDER_SIDE",entry:i===0};
  });
 }else if(wall.shape==="RECTANGLE"){
  const {halfM,rotationRad}=wall;
  if(!Array.isArray(halfM)||halfM.length!==2||!halfM.every(v=>finite(v)&&v>0)||!finite(rotationRad))
   return unknown("INVALID_RECTANGULAR_WALL");
  const u=[Math.cos(rotationRad),Math.sin(rotationRad),0],v=[-u[1],u[0],0];
  const basis=[u,v],p=basis.map(axis=>dot([...rel,0],axis)),rates=basis.map(axis=>dot(d,axis));
  const intervals=[];
  inside=p.every((x,i)=>Math.abs(x)<halfM[i]-g);
  for(const [i,r] of rates.entries()){
   const half=halfM[i],x=p[i];
   if(Math.abs(r)<=guard(r)){
    const movement=Math.abs(r)*wall.rayMaxM;
    if(Math.abs(x)>half+g+movement)return miss("PARALLEL_OUTSIDE_SLAB");
    if(Math.abs(x)+movement>=half-g)return unknown("COPLANAR_OR_NEAR_PARALLEL_CONTACT");
    continue;
   }
   rangeGuard=Math.max(rangeGuard,8*g/Math.abs(r));
   const near=r>0?-1:1,far=-near,axis=basis[i];
   const side=(s,entry)=>({t:(s*half-x)/r,normal:axis.map(y=>s*y),face:(i?"V":"U")+(s>0?"+":"-"),entry});
   intervals.push([side(near,true),side(far,false)]);
  }
  if(!intervals.length)return unknown("RAY_PARALLEL_TO_SIDE_PLANES");
  const from=intervals.map(a=>a[0]).sort((a,b)=>b.t-a.t),to=intervals.map(a=>a[1]).sort((a,b)=>a.t-b.t);
  if(from[0].t>to[0].t+rangeGuard)return miss("DISJOINT_SIDE_SLABS");
  if(Math.abs(from[0].t-to[0].t)<=rangeGuard||from[1]&&Math.abs(from[0].t-from[1].t)<=rangeGuard||to[1]&&Math.abs(to[0].t-to[1].t)<=rangeGuard)
   return unknown("CORNER_OR_TANGENCY");
  hits=[from[0],to[0]].map(hit=>({...hit,xyz:along(origin,d,hit.t)}));
 }else return unknown("UNSUPPORTED_WALL_SHAPE");
 if(hits.some(h=>!finite(h.t)||!vec(h.xyz)||!h.normal))return unknown("NUMERICAL_RANGE");
 const forward=hits.filter(h=>h.t>=-rangeGuard&&h.t<=wall.rayMaxM+rangeGuard);
 const onBoundary=forward.some(h=>
  Math.abs(h.t)<=rangeGuard||Math.abs(h.t-wall.rayMaxM)<=rangeGuard||rz.some(z=>Math.abs(z-h.xyz[2])<=rangeGuard));
 if(onBoundary)return unknown("RAY_OR_WALL_EXTENT_BOUNDARY");
 const eligible=forward.filter(h=>h.xyz[2]>rz[0]&&h.xyz[2]<rz[1]);
 return eligible.length?{state:"HIT",inside,hits:eligible,entry:inside?null:eligible.find(h=>h.entry)??null,
  reason:inside?"STARTS_INSIDE_NO_OUTSIDE_ENTRY":eligible.some(h=>h.entry)?"FINITE_SIDE_ENTRY":"SIDE_HIT_WITHOUT_OUTSIDE_ENTRY"}
  :miss(forward.length?"VERTICAL_EXTENT_MISS":"NO_FORWARD_CROSSING_IN_DOMAIN");
}
function aperture(radius,opening,offset,cosine,numericError=0){
 const rounded=guard(cosine)+numericError;
 if(![radius,opening,offset,cosine,numericError].every(finite)||radius<=0||opening<=0||offset<0||
  numericError<0||cosine<=rounded||cosine>1)
  return {state:"UNKNOWN",reach:null,reason:"INVALID_OR_GRAZING_APERTURE"};
 const a=radius/cosine,b=radius;
 const minAxis=radius/Math.min(1,cosine+rounded),maxAxis=radius/(cosine-rounded);
 const reach=ordered(Math.max(minAxis,Math.max(0,offset-numericError)+b),
  offset+numericError+maxAxis,radius,opening,offset,a);
 return {...compare(reach,null,opening),reach,semiaxes:[a,b],
  reason:"PLANAR_ELLIPSE_CONSERVATIVE_SUPPORT_BOUNDS"};
}
root.SubterraInferenceMath=Object.freeze({vec,band,box,exact,contains,guard,ordered,subtract,product,quotient,
 height,distance,compare,angle,direction,diff,unit,dot,norm,pointResidual,skew,projectionBox,finiteWall,aperture});
})(window);
