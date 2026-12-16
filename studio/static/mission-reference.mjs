// The campaign attachment is immutable. Only the selected document owns this reference.
export function missionBadge(project,node){
 const id=node.logical_id??node.id,state=project.state,entry=state.authoring?.created?.[id]
 if(entry)return entry.template_id?'복제':entry.pending_delete?'삭제대상':'신규'
 return node.edited||Object.keys(state.missions?.[id]??{}).length?'수정':''
}
export function missionReference(doc,selected){
 const c=doc?.campaign_workspace,p=c?.project
 if(!p||!selected||selected.project!==p.project_id||selected.context!==doc.mission_id||p.story_protagonist!==doc.story_protagonist)return null
 const id=selected.id,entry=p.state.authoring?.created?.[id],binding=doc.source_context?.generated_mission
 if(entry&&(!entry.template_id||binding?.draft_id!==id||binding.template_id!==entry.template_id))return null
 if(!entry&&(binding||!Object.keys(p.state.missions?.[id]??{}).length&&!selected.edited))return null
 const key=entry?.template_id??id
 function record(owner,hash){
   const src=owner?.source??c.sources?.[hash]
   if(src?.story_protagonist!==p.story_protagonist)return
   const row=src.source?.missions?.[key]
   if(!row||!row.contexts?.includes(entry?binding.template_context:doc.mission_id))return
   return row
 }
 const current=record(c,p.source_sha256),uid=p.source_update?.update_id,backup=uid&&c.source_updates?.[uid],prior=backup?.project
 const previous=prior?.project_id===p.project_id&&prior.story_protagonist===p.story_protagonist&&(!entry||prior.state?.authoring?.created?.[id]?.template_id===key)&&(!backup.source_sha256||backup.source_sha256===prior.source_sha256)?record(backup,prior.source_sha256):null
 const enabled=Boolean(current&&previous&&JSON.stringify(current)!==JSON.stringify(previous))
 const pointer={project:p.project_id,hero:p.story_protagonist,mission:id,context:doc.mission_id,key,update:uid,hash:prior?.source_sha256}
 const restored=enabled&&Object.entries(pointer).every(([k,v])=>doc.editor_state?.mission_reference?.[k]===v)
 return {record:restored?previous:current,restored,enabled,pointer,previous}
}
export function restoreReference(doc,selection){
 const info=missionReference(doc,selection)
 if(!info?.enabled||info.restored)throw Error('복원할 미션별 갱신 기록이 없습니다.')
 return {...doc,editor_state:{...doc.editor_state,mission_reference:info.pointer}}
}
