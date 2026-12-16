import {unitDisplayData} from './battle-map/unit_display_data.mjs';
import {referenceNames} from './reference-names-data.mjs';
import {validReferenceNames} from './reference-name-reload.mjs';
// Presentation only: never change source records, IDs, search keys or dialogue.
let names=referenceNames;
const updates=typeof window!=='undefined'&&typeof BroadcastChannel==='function'?new BroadcastChannel('srw30-reference-names'):null;
const changes=new EventTarget();
export function onReferenceNamesChanged(listener){
 const changed=()=>listener(names);
 changes.addEventListener('change',changed);
 return ()=>changes.removeEventListener('change',changed);
}
export function setReferenceNames(next,{announce=false}={}){
 if(!validReferenceNames(next))return false;
 const changed=next.revision!==names.revision||next.status!==names.status;
 // A second confirmation may arrive before the first connection has finished loading.
 if(!changed&&next.status!=='PENDING')return false;
 names=next;
 if(announce)updates?.postMessage(next);
 changes.dispatchEvent(new Event('change'));
 return changed;
}
updates?.addEventListener('message',event=>setReferenceNames(event.data));
export const hasJapaneseText=value=>/[\u3040-\u30ff\u31f0-\u31ff\u3400-\u9fff\uf900-\ufaff\uff66-\uff9f]/u.test(String(value??''));
export function koreanMenuText(value,fallback='한국어 표시 미연결'){
 const text=String(value??'');return hasJapaneseText(text)?fallback:text;
}
export function resolveNameKey(row){
 const choice=row.choice_id??row.id??'', handleChoice=/^robot-handle:(\d+)$/.exec(choice);
 const id=handleChoice?row.robot_id??row.rid??row.id:/^(?:pid_|rid_)/.test(choice)?choice:row.pilot_id??row.pid??row.binding_candidate?.pid??row.robot_id??row.rid??row.id;
 const handle=handleChoice?.[1]??row.robot_handle??row.handle??row.binding_candidate?.key;
 const nw=row.binding_candidate?.nw??row.nw_row;
 return {id,handle,nw};
}
function reference({id,handle,nw}){
 if(typeof id!=='string')return undefined;
 const pool=id?.startsWith('rid_')?names.robots:id?.startsWith('pid_')?names.pilots:null;
 if(!pool)return undefined;
 if(names.status==='PENDING'||names.status==='UNAVAILABLE')return null;
 const variant=nw!=null&&id.startsWith('pid_')?names.variants[id+':nw:'+nw]:
   handle!=null?names.variants[id+':'+handle]:undefined;
 if(variant!==undefined)return variant;
 if(handle!=null&&id.startsWith('rid_')&&names.revision)return null;
 return pool[id]??(names.revision?null:undefined);
}
export function koreanMenuName(row={},raw=row.name??row.label??''){
 const key=resolveNameKey(row);
 return displayName(row,raw,key.id,reference(key));
}
function displayName(row,raw,id,found){
 if(found)return found.name;
 if(found===null&&names.status==='PENDING')return '이름 자료 준비 중';
 if(found===null)return id?.startsWith('pid_')?'파일럿 이름 미연결':'기체 이름 미연결';
 const current=String(raw??'');
 const known=[row.name_ko,row.label_ko,hasJapaneseText(current)?unitDisplayData.names[id]:current].find(value=>value&&!hasJapaneseText(value)&&value!=='???');
 if(!known)return current==='???'?'???':hasJapaneseText(current)?'한국어 이름 미연결':current||'이름 미확인';
 // Keep exact PID derivative identity visible without guessing what its suffix means.
 const suffix=hasJapaneseText(current)&&/^pid_/.test(id??'')?/^pid_[A-Z0-9]+_(.+)$/.exec(id)?.[1]:null;
 return known+(suffix?' · 구분 '+suffix:'');
}
export function referenceSearchNames(row={},raw=row.name??row.label??row.name_ko??''){
 const key=resolveNameKey(row),found=reference(key);
 return [raw,row.name_ko,row.label_ko,displayName(row,raw,key.id,found),...(found?.aliases??[]),unitDisplayData.names[key.id],key.id].filter(Boolean).join(' ');
}
export function createKoreanMenuNameCache(){
 const rows=new WeakMap();
 return row=>{
  const key=resolveNameKey(row);
  const values=[names,key.id,key.handle,key.nw,row.name,row.label,row.name_ko,row.label_ko],old=rows.get(row);
  if(old&&values.every((value,index)=>value===old.values[index]))return old.name;
  const name=displayName(row,row.name??row.label??'',key.id,reference(key));
  rows.set(row,{values,name});return name;
 };
}
