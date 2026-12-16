import {unitRobotChoice} from './installed_catalog.mjs';
import {unitPresentation} from './unit_index.mjs';
import {unitImageMarkup} from './unit_display.mjs';
import {mountPartsPicker,validatePartSelection} from './parts_picker.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fields=['hp_ratio','pilot_morale','sp_ratio'];
export function experienceComparison(workspace,id,value){
  const baseline=workspace.experience_catalog?.baselines?.[id];
  const known=baseline?.status==='KNOWN'&&Number.isInteger(baseline.original_base_exp);
  const original=known?baseline.original_base_exp:null,text=String(value??'').trim();
  const number=Number(text),entered=text&&/^\d+$/.test(text)&&Number.isSafeInteger(number)&&number<=2147483647?number:null;
  return {original,entered,difference:original!=null&&entered!=null?entered-original:null,known};
}
function numberValue(value,label,max=2147483647){
  if(value==null||String(value).trim()==='')return null;
  const text=String(value).trim();
  if(!/^\d+$/.test(text)||!Number.isSafeInteger(Number(text))||Number(text)>max)throw new Error(`${label} 값을 올바른 범위의 정수로 입력하세요.`);
  return Number(text);
}
export function unitDetailsDraft(unit,values){
  const draft={hp_ratio:numberValue(values.hp_ratio,'체력 비율',100),pilot_morale:numberValue(values.pilot_morale,'파일럿 기력'),sp_ratio:numberValue(values.sp_ratio,'SP 비율',100)};
  if(unit.faction==='enemy'){
    const retreatMode=values.retreat_mode??'original';
    if(!['original','threshold','unit_hp'].includes(retreatMode))throw new Error('퇴각 조건 설정 방식을 선택하세요.');
    draft.retreat_hp_ratio=retreatMode!=='original'?numberValue(values.retreat_hp_ratio,'퇴각 체력 비율',100):null;
    if(retreatMode!=='original'&&(draft.retreat_hp_ratio==null||draft.retreat_hp_ratio<1))throw new Error('퇴각 체력 비율은 1~100%로 입력하세요.');
    if(retreatMode==='unit_hp')draft.retreat_policy='unit_hp';
    draft.reward_exp=numberValue(values.reward_exp,'획득 경험치');
    draft.reward_gold=numberValue(values.reward_gold,'추가 크레딧(금괴)',99999999);
    draft.reward_parts=values.reward_parts_mode==='custom'?String(values.reward_parts??'').split(/\r?\n/).map(v=>v.trim()).filter(Boolean):null;
    if(draft.reward_parts&&(draft.reward_parts.length>32||draft.reward_parts.some(v=>v.length>100||/[\x00-\x1f]/.test(v))))throw new Error('강화파츠는 한 줄에 한 이름씩, 최대 32개까지 입력하세요.');
    if(Object.hasOwn(values,'reward_part_ids')){
      try{draft.reward_part_ids=values.reward_parts_mode==='custom'?JSON.parse(values.reward_part_ids):null;}catch{throw new Error('강화파츠 목록 형식 오류');}
      validatePartSelection(draft.reward_parts,draft.reward_part_ids);
    }
  }
  return draft;
}
export function applyUnitDetails(document,id,draft,{sharedRetreat=false,sharedExperience=false}={}){
  const next=structuredClone(document),unit=next.battle_workspace.battle.units.find(u=>u.unit_instance_id===id);
  if(!unit||unit.editor_deleted)throw new Error('현재 배치의 기체를 선택하세요.');
  const keys=[...fields,...(unit.faction==='enemy'?['reward_exp','reward_gold','reward_parts','reward_part_ids','retreat_hp_ratio','retreat_policy']:[])];
  if(Object.keys(draft).some(k=>!keys.includes(k)))throw new Error('이 기체에 지정할 수 없는 상세설정입니다.');
  const previousPolicy=unit.detail_settings?.retreat_policy;
  unit.detail_settings=structuredClone(draft);
  if(sharedRetreat){
    const common=draft.retreat_policy==='unit_hp'||draft.retreat_hp_ratio==null&&previousPolicy==='unit_hp';
    const catalog=common?next.battle_workspace.hp_retreat_links:next.battle_workspace.retreat_links;
    const links=catalog?.filter(link=>link.unit_ids.includes(id))??[];
    if(links.length!==1)throw new Error('연결된 원본 퇴각 판정을 다시 확인하세요.');
    for(const targetId of links[0].unit_ids){const target=next.battle_workspace.battle.units.find(u=>u.unit_instance_id===targetId);if(!target||target.editor_deleted||target.faction!=='enemy')throw new Error('공유 퇴각 배치가 변경됐습니다.');target.detail_settings={...target.detail_settings,retreat_hp_ratio:draft.retreat_hp_ratio??null};if(draft.retreat_policy)target.detail_settings.retreat_policy=draft.retreat_policy;else delete target.detail_settings.retreat_policy;}
  }
  if(sharedExperience){
    const links=next.battle_workspace.experience_catalog?.links?.filter(link=>link.unit_ids.includes(id))??[];
    if(links.length!==1)throw new Error('공유 경험치 배치를 다시 확인하세요.');
    for(const targetId of links[0].unit_ids){
      const target=next.battle_workspace.battle.units.find(u=>u.unit_instance_id===targetId);
      if(!target||target.faction!=='enemy')throw new Error('공유 경험치 배치가 변경됐습니다.');
      if(!target.editor_deleted)target.detail_settings={...target.detail_settings,reward_exp:draft.reward_exp??null};
    }
  }
  return next;
}
export async function saveUnitDetails({owner,id,draft,getDocument,api,onSaved}){
  if(getDocument()!==owner)throw new Error('다른 작업본으로 변경됐습니다. 팝업을 다시 여세요.');
  const next=applyUnitDetails(owner,id,draft),result=await api('/api/battle/save',{document:next});
  if(getDocument()!==owner)throw new Error('저장 요청 뒤 다른 작업본으로 변경됐습니다. 요청 당시 작업본은 저장됐습니다.');
  onSaved(next,result,owner);return next;
}
export function openUnitDetails({id,getDocument,onChange,notify=()=>{},opener}){
  if(document.querySelector('.unit-details-modal'))return;
  let owner=getDocument(),unit=owner?.battle_workspace.battle.units.find(u=>u.unit_instance_id===id);
  if(!unit||unit.editor_deleted){notify('현재 배치의 기체를 선택하세요.',true);return;}
  const w=owner.battle_workspace,p=unitPresentation(w,unit),settings=unit.detail_settings??{},enemy=unit.faction==='enemy';
  const input=(key,label,max=2147483647)=>`<label>${label}<input name="${key}" type="number" min="0" max="${max}" step="1" placeholder="원본값 유지" value="${esc(settings[key]??'')}"></label>`;
  const retreatLink=owner.battle_workspace.retreat_links?.find(link=>link.unit_ids.includes(id));
  const commonRetreatLink=w.hp_retreat_links?.find(link=>link.unit_ids.includes(id));
  const currentRetreat=settings.retreat_hp_ratio==null?'original':settings.retreat_policy==='unit_hp'?'unit_hp':'threshold';
  const commonRetreatHint='선택한 적에게 HP 기준 퇴각 규칙을 추가합니다. 원본 이벤트가 먼저 처리됩니다. 미출현 기체·이미 격파된 기체에는 실행하지 않으며, 같은 출현 ID가 재등장하면 다시 적용됩니다. 기존 스토리 퇴각의 대화·연출을 앞당기거나 늦추는 설정과는 별개입니다.';
  const retreatHint=retreatLink?`기존 퇴각 이벤트의 HP 기준을 변경합니다. 연결된 대화·연출도 같은 시점에 실행됩니다. 원본 기준 ${retreatLink.source_percent}%. 현재는 원본 편성을 유지한 작업에서 지원하며, 편성 추가·기체/파일럿 교체와 동시에 출력할 수 없습니다.`:'연결된 원본 퇴각 이벤트가 없습니다.';
  const dialog=document.createElement('dialog');dialog.className='unit-details-modal';dialog.setAttribute('aria-labelledby','unit-details-title');
  dialog.innerHTML=`<header><h2 id="unit-details-title">기체 상세설정</h2><strong class="unit-name-line">${unitImageMarkup(unitRobotChoice(unit),p.robot)}<span>${esc(p.robot)}</span></strong><p>파일럿 · ${esc(p.pilot)}</p></header>
    <form><div class="unit-details-content"><p class="unit-details-hint">공란으로 두면 원본값을 유지합니다. 원본에서 출격과 대상이 확인된 편성의 HP·SP·기력은 출격 직후 적용됩니다. 확인을 누르면 미리보기에 반영됩니다. 상단 ‘다른 이름으로 저장’으로 작업본에 저장하세요.</p><div class="unit-details-fields">${input('hp_ratio','체력 비율 (%)',100)}${input('pilot_morale','파일럿 기력')}${input('sp_ratio','파일럿 SP 비율 (%)',100)}</div>
    ${enemy?`<section><h3>퇴각(소실) 조건</h3><label>퇴각 조건<select name="retreat_mode"><option value="original" ${currentRetreat==='original'?'selected':''}>원본 유지</option><option value="unit_hp" ${currentRetreat==='unit_hp'?'selected':''}>HP 기준 퇴각 규칙 추가</option>${retreatLink||currentRetreat==='threshold'?`<option value="threshold" ${currentRetreat==='threshold'?'selected':''}>기존 퇴각 이벤트 기준 변경</option>`:''}</select></label><label class="unit-retreat-ratio-label">퇴각 체력 기준 (%)<input name="retreat_hp_ratio" type="number" min="1" max="100" step="1" placeholder="예: 20" value="${esc(settings.retreat_hp_ratio??'')}"></label><p class="unit-details-hint unit-retreat-hint"></p><label class="unit-retreat-shared"><input name="shared_retreat" type="checkbox"><span></span></label></section><section><h3>격파 시 획득 보상</h3>${input('reward_exp','기본 획득 경험치')}<p class="unit-details-hint unit-exp-comparison" role="status"></p><label class="unit-exp-shared"><input name="shared_experience" type="checkbox"><span></span></label>${input('reward_gold','추가 크레딧 (금괴)',99999999)}<p class="unit-details-hint">원본 추가 크레딧: ${esc(unit.original_fields?.['金塊']?.[0]?.values?.[0]??'연결 없음')}. 기본 격추 자금에 더하는 별도 보상입니다. 공란은 원본 유지, 0은 추가 보상 없음입니다. 경험치는 선택한 적의 기본값을 변경합니다. 실제 지급량에는 게임의 레벨 차이·정신기 보정이 적용됩니다. 기체·파일럿 공통 원본값은 바꾸지 않습니다. 입력 범위와 실제 지급 상한은 다를 수 있으며 게임 재생은 공동 검수 전입니다.</p><label>획득 강화파츠<select name="reward_parts_mode"><option value="original" ${settings.reward_parts==null?'selected':''}>원본 유지</option><option value="custom" ${settings.reward_parts!=null?'selected':''}>직접 지정</option></select></label><div class="unit-details-parts-picker"></div><p class="unit-details-hint">직접 지정에서 선택하지 않으면 획득 강화파츠 없음으로 저장합니다.</p></section>`:''}
    <p class="unit-details-message" role="status" aria-live="polite"></p></div><footer class="unit-details-actions"><button type="submit">확인</button><button type="button" data-close>닫기</button></footer></form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),save=form.querySelector('[type=submit]'),close=form.querySelector('[data-close]'),message=dialog.querySelector('.unit-details-message');let saving=false;
  const finish=()=>{if(saving)return;dialog.close();dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});else document.querySelector(`[data-detail-unit="${CSS.escape(id)}"]`)?.focus({preventScroll:true});};
  close.onclick=finish;dialog.oncancel=e=>{e.preventDefault();finish();};
  const mode=form.elements.namedItem('reward_parts_mode');
  if(mode){const picker=mountPartsPicker(dialog.querySelector('.unit-details-parts-picker'),settings),update=()=>picker.setEnabled(mode.value==='custom');mode.onchange=update;update();}
  const experience=form.elements.namedItem('reward_exp');
  if(experience){
    const update=()=>{
      const c=experienceComparison(w,id,experience.value),f=value=>value.toLocaleString('ko-KR');
      const original=c.known?f(c.original):'미확인',entered=c.entered==null?'원본 유지':f(c.entered);
      const difference=c.difference==null?'':` · 차이 ${c.difference>0?'+':''}${f(c.difference)}`;
      dialog.querySelector('.unit-exp-comparison').textContent=`원본 기본 EXP ${original} → 입력 ${entered}${difference}`;
    };
    experience.addEventListener('input',update);update();
    const link=w.experience_catalog?.links?.find(link=>link.unit_ids.includes(id)),shared=dialog.querySelector('.unit-exp-shared');
    const count=link?.unit_ids.filter(unitId=>w.battle.units.some(unit=>unit.unit_instance_id===unitId&&!unit.editor_deleted)).length??0;
    shared.hidden=count<2;shared.querySelector('span').textContent=`같은 출현 ID를 사용하는 ${count}개 배치에 함께 적용 (재등장 포함)`;
  }
  const retreatMode=form.elements.namedItem('retreat_mode'),retreatRatio=form.elements.namedItem('retreat_hp_ratio');
  if(retreatMode){const update=()=>{
    const custom=retreatMode.value!=='original',common=retreatMode.value==='unit_hp'||retreatMode.value==='original'&&currentRetreat==='unit_hp';
    retreatRatio.disabled=!custom;retreatRatio.required=custom;dialog.querySelector('.unit-retreat-ratio-label').hidden=!custom;
    dialog.querySelector('.unit-retreat-hint').textContent=retreatMode.value==='original'?'추가한 퇴각 설정을 해제하고 원본 진행을 유지합니다.':common?commonRetreatHint:retreatHint;
    const link=common?commonRetreatLink:retreatLink,shared=dialog.querySelector('.unit-retreat-shared');
    shared.hidden=!link||link.unit_ids.length<2;
    shared.querySelector('input').checked=false;
    shared.querySelector('span').textContent=common?`같은 출현 ID를 사용하는 ${link?.unit_ids.length??0}개 배치에 함께 적용 (재등장 포함)`:`같은 원본 퇴각 판정을 공유하는 ${link?.unit_ids.length??0}개 배치에 함께 적용`;
  };retreatMode.onchange=update;update();}
  form.onsubmit=event=>{
    event.preventDefault();if(saving||!form.reportValidity())return;
    try{
      const values=Object.fromEntries([...fields,...(enemy?['reward_exp','reward_gold','reward_parts_mode','reward_parts','reward_part_ids','retreat_mode','retreat_hp_ratio']:[])].map(key=>[key,form.elements.namedItem(key)?.value??'']));
      if(getDocument()!==owner)throw new Error('작업본이 변경됐습니다. 팝업을 다시 여세요.');
      const draft=unitDetailsDraft(unit,values),next=applyUnitDetails(owner,id,draft,{sharedRetreat:form.elements.namedItem('shared_retreat')?.checked===true,sharedExperience:form.elements.namedItem('shared_experience')?.checked===true});
      onChange(next,owner);finish();notify('상세설정을 미리보기에 반영했습니다. 상단 ‘다른 이름으로 저장’으로 저장하세요.');
    }catch(error){message.textContent=error.message;message.classList.add('error');}
    finally{saving=false;save.disabled=close.disabled=false;}
  };
  dialog.showModal();form.elements.namedItem('hp_ratio').focus();
}
