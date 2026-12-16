import {mapGroups} from './battle_state.mjs';
import {waveRepeatAudit} from './wave_repeat_data.mjs';
export function waveEventName(w,group){
  if(group?.kind)return group.label;
  if(group?.id==='@initial')return '초기배치';
  const index=mapGroups(w).filter(g=>g.id!=='@initial').findIndex(g=>g.id===group?.id);
  return index<0?'증원 이벤트':`${index+1}차 증원 이벤트`;
}
export function waveRepeatInfo(w,group,audits=waveRepeatAudit){
  if(group?.kind&&group.kind!=='enemy_reinforcement'&&group.kind!=='ally_join')return null;
  if(!group||group.id==='@initial')return null;
  const unknown={status:'unknown',label:'반복 여부 미확인',reason:'이 이벤트의 반복 여부는 원본 확인이 필요합니다.'};
  const eventRefs=[...new Set(w.battle.waves.filter(v=>group.wave_refs.includes(v.wave_id)).map(v=>v.event_ref))];
  if(eventRefs.length!==1)return unknown;
  const audit=audits[w.mission_id];
  if(!audit||audit.stage_sha256!==w.source_snapshots?.stage?.sha256)return unknown;
  const evidence=audit.events[eventRefs[0]];
  if(!evidence)return unknown;
  const labels={repeat:'반복 이벤트 확인',once:'반복 없음 확인',candidate:'반복 가능성 · 미확인',unknown:'반복 여부 미확인'};
  const status=Object.hasOwn(labels,evidence.status)?evidence.status:'unknown';
  const reason=status==='repeat'?'원본에서 같은 증원 이벤트의 반복 발생이 확인됐습니다.':status==='once'?'원본에서 한 번만 발생하는 이벤트로 확인됐습니다.':status==='candidate'?'원본에 반복 호출 구조가 있습니다. 실제 증원 반복 여부는 확인이 필요합니다.':`원본 실행 조건 ${evidence.trigger_count}곳을 확인했습니다. 반복 발생 여부는 아직 확인되지 않았습니다.`;
  return {status,label:labels[status],reason,event_ref:eventRefs[0],evidence};
}
