/* Browser-local project persistence and native project interchange. */
(function(root){
"use strict";
const KEY="subterra_v2_survey_first",RECOVERY=KEY+"_previous",BACKUP="subterra-project-backup/1";
const I=root.SubterraIntegrity;
function project(raw){
 if(raw?.schema!=="subterra-v2")throw Error("Unsupported project schema. Choose a SUBTERRA v2 project or a supported versioned backup.");
 if(!["sanitary","storm"].includes(raw.network))throw Error("Invalid project network type");
 return (root.SubterraInference??root.SubterraV2).importProject(raw);
}
function restore(text){
 const raw=JSON.parse(text);
 if(raw?.schema!==BACKUP)return project(raw);
 if(raw.projectSchema!=="subterra-v2"||typeof raw.projectSha256!=="string"||
    I.hash(raw.project)!==raw.projectSha256)
  throw Error("Project backup integrity check failed");
 return project(raw.project);
}
function backup(p){
 return {schema:BACKUP,projectSchema:p.schema,projectSha256:I.hash(p),project:p};
}
function load(store){
 const active=store.getItem(KEY);
 try{
  if(active!==null)return {active,project:restore(active),recovery:false,error:null};
  return {active,project:null,recovery:false,error:null};
 }catch(error){
  try{
   const p=previous(store);
   if(p)return {active,project:p,recovery:true,error:"The active local project could not be opened. The previous valid copy is open for recovery."};
  }catch{}
  return {active,project:null,recovery:false,error:"The active local project could not be opened. Its stored copy is retained. Restore a valid project backup."};
 }
}
function previous(store){
 const bytes=store.getItem(RECOVERY);
 return bytes===null?null:restore(bytes);
}
function write(store,expected,p,{checkpoint=false,preserveActive=true}={}){
 if(store.getItem(KEY)!==expected)throw Error("Another tab changed the saved project. Export your current work and reload before saving.");
 const bytes=p===null?null:JSON.stringify(p);
 if(bytes===expected)return expected;
 // The active write is atomic. Keep a valid previous active file before a replacement.
 const saveRecovery=checkpoint&&preserveActive&&expected!==null;
 const older=saveRecovery?store.getItem(RECOVERY):null;
 if(saveRecovery)store.setItem(RECOVERY,expected);
 try{
  if(bytes===null)store.removeItem(KEY);
  else store.setItem(KEY,bytes);
 }catch(error){
  if(saveRecovery){
   try{
    if(older===null)store.removeItem(RECOVERY);
    else store.setItem(RECOVERY,older);
   }catch(rollback){
    throw Error("The active project was retained. The previous checkpoint could not be restored: "+rollback.message);
   }
  }
  throw error;
 }
 return bytes;
}
root.SubterraProjectStorage=Object.freeze({KEY,RECOVERY,backup,restore,load,previous,write});
})(window);
