import {anonymousDummyLabel,hiddenAnonymousDummy} from "./anonymous-dummy-labels.mjs";
// Presentation-only labels for locally verified SRW30 identities.
const tags = new Map([
  ['rid_T17_K1',[1098907663,'코우지 탑승형']],
  ['rid_T17_S1',[1098908175,'시로 기본형']],
  ['rid_T17_S2',[1098908431,'시로 강화형']],
  ['rid_GLDRO',[1283457045,'기본형']],
  ['rid_GLDRO_2',[1283457301,'강화형']],
  ['rid_LYNS_1',[1266679828,'기본형']],
  ['rid_LYNS_2',[1266680084,'강화형']],
  ['rid_LGIM_1',[1199570952,'다바 탑승형']],
  ['rid_LGIM_2',[1199571208,'암 탑승형']],
  ['rid_STAR_JMN',[1322254363,'기본형']],
  ['rid_STAR_JMN2',[1322254619,'「두 사람의 내일은 홈런」 강화형']],
  ['rid_STAR_SNJ',[1321205787,'기본형']],
  ['rid_STAR_SNJ2',[1321206043,'「두 사람의 내일은 홈런」 강화형']],
]);
import {auditTags, ambiguousRobotIds} from './robot-variant-audit.generated.mjs';
// A hand-verified label supersedes the audit for the same exact ID and handle.
const exactTags = new Map(auditTags.map(([id,handle,tag])=>[id+'@'+handle,{id,handle,tag}]));
for(const [id,[handle,tag]] of tags)exactTags.set(id+'@'+handle,{id,handle,tag});
const byHandle=new Map();
const byId=new Map();
const ambiguous=new Set(ambiguousRobotIds);
for(const item of exactTags.values()){
  const handle=String(item.handle);
  byHandle.set(handle,byHandle.has(handle)?null:item);
  byId.set(item.id,ambiguous.has(item.id)||byId.has(item.id)?null:item);
}
export function robotVariantTag(row){
  const choice=typeof row==='string'?row:row?.id;
  if(typeof choice!=='string'||choice.startsWith('pid_'))return '';
  const explicit=typeof row==='object'?row.robot_id:null;
  const handle=typeof row==='object'?row.handle??row.robot_handle:null;
  if(choice.startsWith('robot-handle:')){
    const key=choice.slice(13), hit=byHandle.get(key);
    return hit&&(!explicit||hit.id===explicit)&&(handle==null||String(handle)===key)?hit.tag:'';
  }
  if(explicit&&explicit!==choice)return '';
  return (handle==null?byId.get(choice):exactTags.get(choice+'@'+handle))?.tag??'';
}
export function robotVariantLabel(row,name){
  if(hiddenAnonymousDummy({...row,name}))return "???";
  const dummy=anonymousDummyLabel(row,name);
  if(dummy)return dummy;
  const tag=robotVariantTag(row);
  return tag?String(name)+' ['+tag+']':name;
}
