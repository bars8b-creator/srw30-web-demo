import {unitPresentation} from './unit_index.mjs';
import {unitImageMarkup} from './unit_display.mjs';
import {unitRobotChoice} from './installed_catalog.mjs';
import {robotPickerMarkup,bindRobotPicker,bindPilotChoices} from './robot_picker.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export const canSetInitialSortie=u=>u?.origin==='added'&&u.faction==='ally'&&u.editor_phase==='@initial'&&!u.editor_deleted;

const heroPilots={male:new Set(['pid_EDGE_Z','pid_EDGE','pid_EDGE2','pid_EDGE_X','pid_EDGE_S']),female:new Set(['pid_AZU_Z','pid_AZU','pid_AZU2','pid_AZU_X','pid_AZU_S'])};
// These exact native pilot IDs identify the hero. Other robot/pilot IDs and
// unresolved conditional units remain visible; no name or work-based guessing.
export const sortieRouteMatches=(unit,route)=>!heroPilots[route]||!heroPilots[route==='male'?'female':'male'].has(unit.pilot_id);
export function initialSortieRows(w,route=w.editor_story_protagonist){
  const initial=new Set(w.battle.initial_wave_refs??[]);
  const events=new Set((w.battle.waves??[]).filter(v=>initial.has(v.wave_id)).map(v=>v.event_ref));
  const links=(w.battle.event_sortie_links??[]).filter(link=>!w.battle.waves||events.has(link.event_ref));
  const refs=new Set(links.flatMap(link=>link.unit_refs));
  const original=w.battle.units.filter(u=>u.origin==='source'&&refs.has(u.unit_instance_id)&&sortieRouteMatches(u,route));
  return {mothers:original.filter(u=>/^M_\d+$/.test(u.team_ref??'')),
    units:[...original.filter(u=>!/^M_\d+$/.test(u.team_ref??'')),...w.battle.units.filter(u=>canSetInitialSortie(u)&&sortieRouteMatches(u,route))]};
}

export function initialSortieMarkup(w,route=w.editor_story_protagonist){
  const groups=initialSortieRows(w,route);
  const rows=units=>units.map(u=>{
    const p=unitPresentation(w,u),editable=canSetInitialSortie(u),checked=editable?u.initial_sortie===true:true;
    return `<label class="initial-sortie-row"><input type="checkbox" data-initial-sortie="${esc(u.unit_instance_id)}" ${checked?'checked':''} ${editable?'':'disabled'}><span>${unitImageMarkup(unitRobotChoice(u),p.robot)}<strong>${esc(p.robot)}</strong><small>${esc(p.pilot)}</small><small>${editable?'추가 기체 · '+(checked?'명단 포함':'명단 제외'):'원본 명단 · 유지'}${u.editor_deleted?' · 배치 삭제 초안':''}</small></span></label>`;
  }).join('')||'<p>연결된 기체가 없습니다.</p>';
  return `<section class="initial-sortie-panel" aria-label="이벤트 출격 명단 설정"><h3>이벤트 출격 기체</h3><p>선택한 주인공의 편성과 다른 아군을 표시합니다. 반대 주인공 편성은 원본에 보존합니다.</p><h4>모함 · 원본 연결</h4>${rows(groups.mothers)}<h4>유닛</h4>${rows(groups.units)}<details class="initial-sortie-adder"><summary>출격 명단에 새로운 기체 추가</summary><select id="battle-robot_id" hidden><option value=""></option></select>${robotPickerMarkup(w)}<label>탑승 파일럿<select id="battle-pilot_id"><option value="">기체를 먼저 선택하세요</option></select></label><button type="button" data-add-sortie-unit disabled>출격 명단에 추가</button><p data-sortie-add-hint>기체와 원본 편성에서 확인한 파일럿을 선택하세요.</p></details><p class="battle-unresolved">변경한 명단은 상단 ‘다른 이름으로 저장’으로 작업본에 저장하세요. 추가 등록 파일럿은 Lv 1로 시작하며, 기존 편성과 같은 기체·파일럿의 중복 출격은 제한합니다. 전체 갈아타기 규칙과 기체별 상세 수치 출력은 확인중입니다.</p><div class="native-trial" data-sortie-output></div></section>`;
}

export function bindInitialSortieAdder(scope,w,onAdd){
  const root=scope.querySelector('.initial-sortie-adder');if(!root)return;
  const robot=root.querySelector('#battle-robot_id'),pilot=root.querySelector('#battle-pilot_id'),button=root.querySelector('[data-add-sortie-unit]');
  const update=()=>{button.disabled=!robot.value||!pilot.value;};
  bindRobotPicker(root,w,()=>{pilot.innerHTML='<option value="">파일럿 선택</option>';bindPilotChoices(root,w,{});update();});
  pilot.onchange=update;
  button.onclick=async()=>{if(button.disabled)return;button.disabled=true;try{await onAdd({robotChoice:robot.value,pilotId:pilot.value});}finally{if(button.isConnected)update();}};
}

export function initialSortieChoiceMarkup(w,unit,phase){
  if(phase!=='@initial'||!canSetInitialSortie(unit))return '';
  return `<label class="initial-sortie-choice"><input type="checkbox" data-initial-sortie="${esc(unit.unit_instance_id)}" ${unit.initial_sortie?'checked':''}>이벤트 출격 명단에 포함</label>`;
}
