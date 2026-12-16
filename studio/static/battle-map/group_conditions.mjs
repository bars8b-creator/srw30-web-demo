import {mapGroups} from './battle_state.mjs';
const conditionGroups=w=>mapGroups(w).filter(g=>g.kind!=='opening');
function directStage(w,group){
  const refs=new Set([...(group.event_refs??[]),...w.battle.waves.filter(v=>group.wave_refs.includes(v.wave_id)).map(v=>v.event_ref)]);
  const stages=w.battle.condition_stages.filter(s=>(s.change_event_refs??[]).some(ref=>refs.has(ref)));
  return stages.length>1?{source_status:'ambiguous',victory_text:'',defeat_text:''}:stages.length===1?{stage:stages[0],source_status:'linked'}:null;
}
function sourceView(w,groups,index,original=false){
  for(let i=index;i>=0;i--){
    const found=directStage(w,groups[i]);if(!found)continue;
    if(!found.stage)return {...found,mode:'source'};
    const s=found.stage;
    return {mode:'source',source_status:'linked',source_group:groups[i].id,source_stage:s.condition_stage_id,
      victory_text:original?s.victory_original:s.victory_text,defeat_text:original?s.defeat_original:s.defeat_text};
  }
  return {mode:'source',source_status:'unlinked',victory_text:'',defeat_text:''};
}
export function groupConditionView(w,id){
  const groups=conditionGroups(w),index=groups.findIndex(g=>g.id===id);
  if(index<0)throw new Error('현재 구간을 선택하세요.');
  let previous=null;
  for(let i=0;i<=index;i++){
    const group=groups[i],setting=w.battle.group_conditions?.[group.id],direct=directStage(w,group);
    if(setting?.mode==='custom')previous={mode:'custom',source_status:'draft',victory_text:setting.victory_text,defeat_text:setting.defeat_text};
    else if(setting?.mode==='source')previous=sourceView(w,groups,i,true);
    else if(setting?.mode==='inherit'||(!setting&&!direct&&i>0))previous={...previous,mode:'inherit',inherited_from:groups[i-1].id};
    else previous=sourceView(w,groups,i);
  }
  return {...previous,group_id:id};
}
export function withGroupCondition(w,id,settings){
  const groups=conditionGroups(w),index=groups.findIndex(g=>g.id===id);
  if(index<0)throw new Error('없는 구간의 승패조건입니다.');
  if(!['source','inherit','custom'].includes(settings?.mode))throw new Error('승패조건 설정 방식을 선택하세요.');
  if(settings.mode==='inherit'&&index===0)throw new Error('첫 구간은 앞 구간 조건을 이어받을 수 없습니다.');
  const keys=settings.mode==='custom'?['mode','victory_text','defeat_text']:['mode'];
  if(Object.keys(settings).length!==keys.length||Object.keys(settings).some(k=>!keys.includes(k)))throw new Error('승패조건 항목 형식 오류');
  if(settings.mode==='custom'&&['victory_text','defeat_text'].some(k=>typeof settings[k]!=='string'||new TextEncoder().encode(settings[k]).length>4096))throw new Error('승패조건 문구는 각각 4096바이트 이내로 입력하세요.');
  const next=structuredClone(w);next.battle.group_conditions??={};next.battle.group_conditions[id]=structuredClone(settings);return next;
}
export async function saveGroupCondition({owner,id,settings,getDocument,api,onSaved}){
  if(getDocument()!==owner)throw new Error('다른 작업본으로 변경됐습니다. 현재 구간을 다시 여세요.');
  const next=structuredClone(owner);next.battle_workspace=withGroupCondition(owner.battle_workspace,id,settings);
  const result=await api('/api/battle/save',{document:next});
  if(getDocument()!==owner)throw new Error('저장 요청 뒤 작업본이 변경됐습니다. 요청 당시 작업본은 저장됐습니다.');
  onSaved(next,result,owner);return next;
}
