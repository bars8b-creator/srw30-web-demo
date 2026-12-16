export function trialMatches(prepared,document,revision){
  return !!prepared&&prepared.document===document&&prepared.revision===revision&&!!prepared.result?.trial_id;
}
export function activeTrial(result){return ['APPLIED','APPLYING','RESTORING'].includes(result?.state);}
export function blocksMissionApply(state,document){
  if(!activeTrial(state))return false;
  const ready=state?.campaign_story_ready,project=document?.campaign_workspace?.project;
  const matching=state?.state==='APPLIED'&&ready&&project&&typeof ready.project_id==='string'&&ready.project_id.length>0&&
    Number.isSafeInteger(ready.revision)&&ready.revision>=0&&ready.project_id===project.project_id&&ready.revision===project.revision&&
    document&&typeof document==='object';
  return !matching;
}
export function missionCanPrepare(support,document){
  return !!document&&support?.supported===true&&support.mission_id===document.mission_id&&support.archive_sha256===document.source_context?.mission_sha256;
}
export function trialChangeSummary(result){
  if(result.battle_changes){
    const battle=result.battle_changes;
    return `전투맵: 판정 ${battle.changed_rule_count??0}개 · 초기 출격 ${battle.sortie_unit_count??0}대 · 개별 수치 ${battle.stat_unit_count??0}대 · 배치·편성 ${battle.preset_change_count??0}건 · 승패 문구 ${battle.objective_change_count??0}건\n`+
      (result.demo_changes?trialChangeSummary(result.demo_changes):'대사 변경 없음');
  }
  const changes=result.changes??[{...result.change,original_text:result.body_before,replacement_body:result.body_after}];
  const text=`변경 대사 ${result.changed_dialogue_count??changes.length}개 · 강제 공백 없음\n`+changes.map((c,i)=>
    `${i+1}. ${c.origin==='added'?'추가 대사 · ':''}${{opening:'오프닝',ending:'엔딩'}[c.demo_kind]??''} ${c.table??''}\n${c.origin==='added'?'새 본문':('원문: '+c.original_text+'\n변경')}: ${c.replacement_body}\n본문: ${c.body_bytes_before} → ${c.body_bytes_after} UTF-8바이트`).join('\n\n');
  const presentation=(result.presentation_changes??[]).map(c=>c.kind==='background'
    ? `배경: ${c.before} → ${c.after} · 원본 명령 ${c.command_count??1}개 · 영향 구간 ${c.affected_segments?.length??1}개`
    : ['multi_actor','added_actor','added_multi_actor'].includes(c.kind)
    ? (c.kind.startsWith('added_')?'추가 대사 · ':'')+(c.kind==='added_actor'?'인물 1명 · 대화창 1개 · 종료 후 정리\n':`복수 인물 ${c.after.length}명 · 화자명 숨김 · 대화창 1개 · 종료 후 정리\n`)+c.after.map(a=>`${a.name} (${a.pid}) 표정 ${a.slot} ${a.position}`).join('\n')+((c.restore_native??[]).length?'\n대사 후 복원:\n'+c.restore_native.map(a=>`${a.name} (${a.pid}) 표정 ${a.slot} ${a.position}`).join('\n'):'')
    : `인물: ${c.before.pid} 표정 ${c.before.slot} ${c.before.position} → ${c.after.pid} 표정 ${c.after.slot} ${c.after.position}`);
  return text+(presentation.length?'\n\n표시 변경 · 설치 자료 연결 후보 · 인게임 표시 확인 전\n'+presentation.join('\n'):'');
}
