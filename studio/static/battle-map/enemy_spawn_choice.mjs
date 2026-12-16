const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function enemySpawnChoices(w,u){
  const refs=new Set(u.wave_refs),tables=new Set(w.battle.waves.filter(v=>refs.has(v.wave_id)).flatMap(v=>v.appearance_calls??[]).filter(a=>a.table_ref.startsWith('ENEMY_TBL_')).map(a=>a.table_ref));
  return [...tables].map(id=>({id,count:w.battle.units.filter(v=>v.origin==='source'&&v.table_ref===id&&v.faction==='enemy').length})).filter(v=>v.count);
}
export function enemySpawnChoiceMarkup(w,u){
  if(u.origin!=='added'||u.faction!=='enemy')return '';
  const choices=enemySpawnChoices(w,u);
  return `<label>추가 적 출현 표<select data-enemy-spawn-table><option value="">${choices.length===1?'기존 적 출현 표 자동 연결':'출현 표 선택'}</option>${choices.map((c,i)=>`<option value="${esc(c.id)}" ${u.enemy_spawn_table===c.id?'selected':''}>기존 적 출현 표 ${i+1} · ${c.count}대</option>`).join('')}</select></label><p class="battle-unresolved">확인된 원본 표의 레벨·개조 기본값을 이어받습니다. 추가 적의 HP·SP·기력은 아직 개별 지정할 수 없습니다. 원본 좌표 자동 보정이나 공유 출현 표는 검사 후 차단됩니다.</p>`;
}
