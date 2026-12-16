import {mountIndependentDefeat} from './independent_defeat.mjs';
import {mapGroups} from './battle_state.mjs';
import {mountGameTrialControls} from './game_trial_controls.mjs';
import {unitPresentation} from './unit_index.mjs';
import {stageNativeRule} from './settings_session.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names={source:'원본 판정 유지',mother_dead:'모함 격파',ally_dead:'아군 중 한 기 격파',target_dead:'지정 기체 격파',enemy_wipe:'적 전멸',enemy_remaining:'남은 적 수 이하',target_gone:'지정 적 기체 소멸 (격파·이탈)',turn_at_least:'지정 턴 이상',kills_at_least:'지정 격파 수 이상'};
export function targetsForSlot(c,slot,type){const group=slot.group_id==='@common'?'@initial':slot.group_id;return c.targets.filter(t=>t.groups.includes(group)&&(type!=='target_gone'||t.faction==='enemy'));}
export function ruleSetting(type,target,value){return ['target_dead','target_gone'].includes(type)?{type,target_id:target}:['enemy_remaining','turn_at_least','kills_at_least'].includes(type)?{type,value:String(value).trim()===''?'':Number(value)}:{type};}
export async function saveNativeRule({owner,slot,setting,getDocument,api,onSaved}){
  if(getDocument()!==owner)throw new Error('작업본이 변경됐습니다. 다시 여세요.');
  const next=structuredClone(owner);next.battle_workspace.battle.native_rules??={};next.battle_workspace.battle.native_rules[slot]=setting;
  const result=await api('/api/battle/save',{document:next});
  if(getDocument()!==owner)throw new Error('저장 중 작업본이 변경됐습니다. 요청 당시 작업본은 저장됐습니다.');
  onSaved(next,result,owner);return next;
}
export function conditionCards(c,group){
  const slots=c.slots.filter(s=>s.group_id===group||s.group_id==='@common'||s.deployment_group_ids?.includes(group));
  return ['victory','advance','defeat'].map(kind=>({kind,slots:slots.filter(s=>s.kind===kind)})).filter(card=>card.slots.length);
}
export function conditionChoices(slot){
  const o=slot.options;return ['source',...(o.includes('turn_at_least')?['turn']:[]),...(o.some(t=>['enemy_wipe','enemy_remaining','target_dead','target_gone','kills_at_least','mother_dead','ally_dead'].includes(t))?['destroy']:[])];
}
export function conditionResult(s,slot,targetName){
  if(s.type==='turn_at_least')return `${s.value}턴 이상`;
  if(s.type==='enemy_wipe')return '전체 적 기체 격파';
  if(s.type==='enemy_remaining')return `적 기체 ${s.value}기 이하`;
  if(s.type==='kills_at_least')return `기체 ${s.value}기 이상 격파`;
  if(s.type==='target_dead')return targetName?`${targetName} 격파`:'특정 기체 격파';
  if(s.type==='target_gone')return targetName?`${targetName} 소멸 (격파·이탈)`:'특정 적 기체 소멸 (격파·이탈)';
  return names[s.type==='source'?'__source':s.type]??slot?.label??'원본 조건 유지';
}
export async function mountNativeConditions({root,group,visibleUnitIds,owner,getDocument,api,onChange,notify}){
  root.innerHTML='<p>원본 조건을 확인하고 있습니다…</p>';
  const valid=()=>root.isConnected&&getDocument()?.project_id===owner.project_id;
  try{
    const c=await api('/api/battle/native-catalog',{document:owner});if(!valid())return;
    if(c.unsupported_reason){root.innerHTML=`<p>${esc(c.unsupported_reason)}</p>`;return;}
    const w=owner.battle_workspace,noncombat=c.noncombat_groups.includes(group),cards=noncombat?[]:conditionCards(c,group);
    root.innerHTML=`<h4>승리·증원·패배 조건</h4><p class="group-condition-note">${noncombat?'종료 이벤트의 판정은 앞 구간의 원본 조건을 유지합니다.':group.startsWith('@native:')?'원본 검사 조건에 직접 연결한 구간입니다. 배치 차수와의 대응은 미확인입니다. 원본 전제조건과 실행 처리를 유지합니다. 특정 기체는 원본 전체 편성 중 고유하게 식별되는 기체를 선택하며 이 시점의 등장 여부는 별도 확인이 필요합니다.':'원본에 연결된 조건만 편집합니다. 원본의 나머지 조건과 처리 순서는 유지합니다.'}</p><div class="native-rule-list"></div><div class="native-trial"></div>`;
    const list=root.querySelector('.native-rule-list');
    const resultFor=slot=>{const setting=getDocument().battle_workspace.battle.native_rules?.[slot.id]??{type:'source'},unit=w.battle.units.find(u=>u.unit_instance_id===setting.target_id);return conditionResult(setting,slot,unit?unitPresentation(w,unit).robot:undefined);};
    const independent=c.phase_defeat_groups?.some(g=>g.group_id===group);
    for(const entry of cards){
      if(independent&&entry.kind==='defeat')continue;
      let slot=entry.slots.find(s=>w.battle.native_rules?.[s.id]?.type!=='source'&&w.battle.native_rules?.[s.id])??entry.slots[0];
      const card=document.createElement('section');card.className='native-rule-card native-condition-builder';list.append(card);
      const render=()=>{
        const current=getDocument().battle_workspace.battle.native_rules?.[slot.id]??{type:'source'};
        const categories=conditionChoices(slot),category=current.type==='source'?'source':current.type==='turn_at_least'?'turn':'destroy';
        const destination=mapGroups(w).filter(g=>g.kind!=='opening'&&(slot.next_wave_refs??[]).some(ref=>g.wave_refs.includes(ref))).map(g=>g.label).join(' / ');
        const transition=entry.kind==='advance'?`다음 출현 대상으로 진행 · ${destination||'원본 이벤트 대상'}`:entry.kind==='victory'?'마지막 클리어 처리로 진행':'원본 패배 처리';
        const options=slot.options.filter(t=>t!=='source'&&t!=='turn_at_least');
        card.innerHTML=`<h4>${esc({victory:'최종 승리 조건',advance:'다음 증원 발생 조건',defeat:'패배 조건'}[entry.kind])}</h4><p class="native-transition-target">${esc(transition)}</p><p class="native-condition-result">${entry.slots.map(s=>esc(resultFor(s))).join(' / ')}</p>${entry.slots.length>1?`<label>편집할 원본 조건<select data-slot>${entry.slots.map(s=>`<option value="${esc(s.id)}" ${s===slot?'selected':''}>${esc(s.label)} · ${s.line}행</option>`).join('')}</select></label>`:''}${slot.group_id==='@common'?'<p class="group-condition-note">이 원본 판정을 바꾸면 다른 구간에도 함께 반영됩니다.</p>':''}<label>조건 선택<select data-category>${categories.map(k=>`<option value="${k}" ${category===k?'selected':''}>${{source:'원본 조건 유지',turn:'턴',destroy:'기체 격파'}[k]}</option>`).join('')}</select></label><label data-destroy-label ${category==='destroy'?'':'hidden'}>격파 대상<select data-destroy>${options.map(t=>`<option value="${t}" ${current.type===t?'selected':''}>${esc(({enemy_wipe:'전체 적 기체',target_dead:'특정 기체',target_gone:'특정 적 기체 · 소멸 포함',enemy_remaining:'남은 기체 수',kills_at_least:'격파 기체 수',mother_dead:'모함',ally_dead:'아군 중 한 기'})[t])}</option>`).join('')}</select></label><label data-target-label hidden>특정 기체<select data-target></select></label><label data-value-label hidden><span data-value-name>턴 수</span><input data-value type="number" min="1" max="999" step="1" value="${current.value??Number(slot.original?.match(/(?:>=|<=)\s*(\d+)/)?.[1]??1)}"></label><p data-message role="status"></p><details><summary>연결된 원본 조건 · ${slot.line}행</summary><pre>${esc(slot.original)}</pre><p>원본 전제조건</p><pre>${esc(slot.guards.join('\n')||'추가 전제조건 없음')}</pre><p>원본 실행 처리</p><pre>${esc(slot.effect)}</pre></details>`;
        const cat=card.querySelector('[data-category]'),destroy=card.querySelector('[data-destroy]'),target=card.querySelector('[data-target]'),value=card.querySelector('[data-value]'),message=card.querySelector('[data-message]');
        const selectedType=()=>cat.value==='source'?'source':cat.value==='turn'?'turn_at_least':destroy.value;
        const update=()=>{
          const type=selectedType();card.querySelector('[data-destroy-label]').hidden=cat.value!=='destroy';
          target.disabled=!['target_dead','target_gone'].includes(type);value.disabled=!['enemy_remaining','turn_at_least','kills_at_least'].includes(type);
          card.querySelector('[data-target-label]').hidden=target.disabled;card.querySelector('[data-value-label]').hidden=value.disabled;
          card.querySelector('[data-value-name]').textContent=type==='turn_at_least'?'턴 수':type==='enemy_remaining'?'남은 적 기체 수 이하':'격파 기체 수 이상';value.min=type==='enemy_remaining'?'0':'1';
          const previous=target.value||current.target_id;
          target.innerHTML='<option value="">기체를 선택하세요</option>'+targetsForSlot(c,slot,type).filter(t=>slot.group_id==='@common'||slot.group_id.startsWith('@native:')||!visibleUnitIds||visibleUnitIds.includes(t.id)).map(t=>{const u=w.battle.units.find(u=>u.unit_instance_id===t.id),p=unitPresentation(w,u);return `<option value="${esc(t.id)}" ${t.selectable?'':'disabled'}>${esc(p.robot+' · '+p.pilot)}</option>`;}).join('');
          target.value=previous??'';
        };
        const preview=()=>{
          if(!valid())return;const type=selectedType(),setting=ruleSetting(type,target.value,value.value);
          if(['target_dead','target_gone'].includes(type)&&!target.value){message.textContent='기체를 선택하면 반영됩니다.';return;}
          if(['turn_at_least','enemy_remaining','kills_at_least'].includes(type)&&(!Number.isInteger(setting.value)||setting.value<Number(value.min)||setting.value>999)){message.textContent='허용 범위의 정수를 입력하세요.';return;}
          const previous=getDocument();onChange(stageNativeRule(previous,slot.id,setting,entry.slots.map(s=>s.id)),previous);
          card.querySelector('.native-condition-result').textContent=entry.slots.map(s=>resultFor(s)).join(' / ');
          message.textContent='조건 반영 · 저장 후 게임용 출력 준비가 필요합니다.';
        };
        update();cat.onchange=destroy.onchange=()=>{update();preview();};target.onchange=value.oninput=preview;
        const picker=card.querySelector('[data-slot]');if(picker)picker.onchange=()=>{slot=entry.slots.find(s=>s.id===picker.value);render();};
      };render();
    }
    if(!noncombat)mountIndependentDefeat({list,c,group,w,getDocument,onChange,notify,resultFor});
    if(!cards.length&&!noncombat){const note=document.createElement('p');note.textContent='이 구간에 직접 연결된 편집 지원 판정은 없습니다. 원본 조건을 유지합니다.';list.append(note);}
    mountGameTrialControls({root:root.querySelector('.native-trial'),owner,getDocument,api,disabled:noncombat});
  }catch(e){if(valid())root.textContent=e.message;}
}
