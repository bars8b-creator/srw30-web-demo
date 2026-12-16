import {unitPresentation} from './unit_index.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={source:'원본 조건 유지',mother_dead:'모함 격파',ally_dead:'아군 중 한 기 격파',target_dead:'특정 기체 격파',turn_at_least:'턴 도달',enemy_wipe:'전체 적 기체 격파',enemy_remaining:'남은 적 기체 수',kills_at_least:'격파 기체 수'};
export const phaseGatesDisjoint=(a,b)=>Object.entries(a).some(([key,value])=>Object.hasOwn(b,key)&&b[key]!==value);
export function stagePhaseDefeat(document,c,group,condition){
  const row=c.phase_defeat_groups.find(g=>g.group_id===group);if(!row)throw new Error('원본 구간 연결을 다시 확인하세요.');
  const existing=document.battle_workspace.battle.phase_defeat_rules??{};
  if(condition)for(const [id,setting] of Object.entries(existing)){
    if(id===group||setting.mode!=='replace')continue;const other=c.phase_defeat_groups.find(g=>g.group_id===id);
    if(!other||!phaseGatesDisjoint(row.gate_terms,other.gate_terms))throw new Error('선택한 구간의 원본 조건 범위가 다른 재정의 구간과 겹칩니다.');
  }
  const next=structuredClone(document),battle=next.battle_workspace.battle;battle.phase_defeat_rules??={};
  battle.phase_defeat_rules[group]=condition?{mode:'replace',condition:structuredClone(condition)}:{mode:'source'};
  if(condition){battle.native_rules??={};for(const slot of c.slots)if(slot.kind==='defeat'&&battle.native_rules[slot.id])battle.native_rules[slot.id]={type:'source'};}
  return next;
}
export function mountIndependentDefeat({list,c,group,w,getDocument,onChange,notify,resultFor}){
  const row=c.phase_defeat_groups?.find(g=>g.group_id===group);if(!row)return false;
  const card=document.createElement('section');card.className='native-rule-card native-condition-builder';list.append(card);
  const current=getDocument().battle_workspace.battle.phase_defeat_rules?.[group],setting=current?.condition??{type:row.options.includes('mother_dead')?'mother_dead':row.options[0]};
  const options=row.options,initial=current?.mode==='replace';
  card.innerHTML=`<h4>패배 조건</h4><p class="native-condition-result"></p><label>사용 방식<select data-defeat-mode><option value="source" ${initial?'':'selected'}>원본 조건 유지</option><option value="replace" ${initial?'selected':''}>이 구간만 별도 조건</option></select></label><div data-defeat-builder ${initial?'':'hidden'}><p class="group-condition-note">원본으로 연결된 구간 범위 안에서 공유 패배 조건을 대신합니다. 다른 구간의 원본 조건은 유지합니다.</p><label>조건 종류<select data-defeat-category>${options.includes('turn_at_least')?'<option value="turn">턴</option>':''}<option value="destroy">기체 격파</option></select></label><label data-destroy-label>격파 조건<select data-defeat-type>${options.filter(t=>t!=='turn_at_least').map(t=>`<option value="${t}" ${setting.type===t?'selected':''}>${esc(labels[t])}</option>`).join('')}</select></label><label data-target-label hidden>특정 기체<select data-defeat-target><option value="">기체를 선택하세요</option>${c.targets.filter(t=>t.selectable&&t.groups.includes(group)).map(t=>{const unit=w.battle.units.find(u=>u.unit_instance_id===t.id),p=unitPresentation(w,unit);return `<option value="${esc(t.id)}" ${setting.target_id===t.id?'selected':''}>${esc(p.robot+' · '+p.pilot)}</option>`;}).join('')}</select></label><label data-value-label hidden><span data-value-name>턴 수</span><input data-defeat-value type="number" min="1" max="999" step="1" value="${setting.value??1}"></label></div><p data-defeat-message role="status"></p><details><summary>원본 구간 범위 연결</summary><pre>${esc([row.gate,...(row.context_guards??[])].join('\nand '))}</pre><p>이 범위는 설치 원본 조건의 표현을 그대로 사용합니다. 원본에 추가 분기 전제가 있으면 해당 전제를 포함한 범위에서만 적용됩니다. 다른 구간과 겹치는 재정의는 저장·게임 출력에서 차단합니다.</p></details>`;
  const mode=card.querySelector('[data-defeat-mode]'),category=card.querySelector('[data-defeat-category]'),type=card.querySelector('[data-defeat-type]'),target=card.querySelector('[data-defeat-target]'),value=card.querySelector('[data-defeat-value]'),message=card.querySelector('[data-defeat-message]');
  category.value=setting.type==='turn_at_least'?'turn':'destroy';
  const selected=()=>category.value==='turn'?'turn_at_least':type.value;
  const update=()=>{
    const kind=selected();card.querySelector('[data-defeat-builder]').hidden=mode.value!=='replace';card.querySelector('[data-destroy-label]').hidden=category.value!=='destroy';
    card.querySelector('[data-target-label]').hidden=kind!=='target_dead';card.querySelector('[data-value-label]').hidden=!['turn_at_least','enemy_remaining','kills_at_least'].includes(kind);
    card.querySelector('[data-value-name]').textContent=kind==='turn_at_least'?'턴 수':kind==='enemy_remaining'?'남은 적 기체 수 이하':'격파 기체 수 이상';value.min=kind==='enemy_remaining'?'0':'1';
  };
  const summary=()=>{
    const current=getDocument().battle_workspace.battle.phase_defeat_rules?.[group];
    if(current?.mode==='replace'){
      const setting=current.condition,unit=w.battle.units.find(u=>u.unit_instance_id===setting.target_id),name=unit?unitPresentation(w,unit).robot:undefined;
      card.querySelector('.native-condition-result').textContent=setting.type==='target_dead'?`${name??'특정 기체'} 격파`:setting.type==='turn_at_least'?`${setting.value}턴 이상`:['enemy_remaining','kills_at_least'].includes(setting.type)?`${labels[setting.type]} ${setting.value}기`:labels[setting.type];
    }else card.querySelector('.native-condition-result').textContent=c.slots.filter(s=>s.kind==='defeat'&&(s.group_id===group||s.group_id==='@common')).map(resultFor).join(' / ')||'원본 패배 조건 유지';
  };
  const preview=()=>{
    update();const kind=selected();let setting=null;
    if(mode.value==='replace'){
      setting=kind==='target_dead'?{type:kind,target_id:target.value}:['turn_at_least','enemy_remaining','kills_at_least'].includes(kind)?{type:kind,value:Number(value.value)}:{type:kind};
      if(kind==='target_dead'&&!target.value){message.textContent='기체를 선택하면 반영됩니다.';return;}
      if(Object.hasOwn(setting,'value')&&(!value.value||!Number.isInteger(setting.value)||setting.value<Number(value.min)||setting.value>999)){message.textContent='허용 범위의 정수를 입력하세요.';return;}
    }
    try{const previous=getDocument(),next=stagePhaseDefeat(previous,c,group,setting);onChange(next,previous);summary();message.textContent='구간별 패배 조건 반영 · 저장 후 상단 게임 적용을 사용하세요.';}catch(error){message.textContent=error.message;notify(error.message,true);}
  };
  mode.onchange=category.onchange=type.onchange=target.onchange=preview;value.oninput=preview;update();summary();return true;
}
