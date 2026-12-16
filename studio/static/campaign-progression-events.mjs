// Source-bound event selections; edits stay in the chart draft until applied.
import {scriptContextLabel} from './campaign-script-contexts.mjs';
import {flagDisplayMarkup} from './source_flag_diagnostics.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const factorValue=(cap,timer=cap.timer)=>cap.requires_explicit_replacement?({record_id:cap.record_id,header_sha256:cap.header_sha256,source_array_sha256:cap.source_array_sha256,source_closure_sha256:cap.source_closure_sha256,source_effects_sha256:cap.source_effects_sha256,mode:'replace_opening',timer:cap.timer,omit_closure:false}):({record_id:cap.record_id,header_sha256:cap.header_sha256,source_array_sha256:cap.source_array_sha256,mode:'follow_chart',timer});
export function factorToggle(values,cap,selected){return selected?[...values.filter(x=>x.record_id!==cap.record_id),factorValue(cap)]:values.filter(x=>x.record_id!==cap.record_id)}
export function factorMode(values,cap,mode){
  const rest=values.filter(x=>x.record_id!==cap.record_id);
  if(mode==='keep')return rest;
  if(mode==='follow_chart')return [...rest,factorValue(cap)];
  if(mode!=='edit_conditions'||!Array.isArray(cap.editable_conditions)||!cap.editable_conditions.length)throw Error('편집할 원본 이벤트 조건을 선택하세요.');
  return [...rest,{record_id:cap.record_id,header_sha256:cap.header_sha256,source_array_sha256:cap.source_array_sha256,source_closure_sha256:cap.source_closure_sha256,source_effects_sha256:cap.source_effects_sha256,mode,timer:cap.timer,conditions:[]}];
}
export function factorConditionChange(values,cap,id,field,value){
  const source=cap.editable_conditions?.find(row=>row.id===id),current=values.find(row=>row.record_id===cap.record_id);
  if(!source||current?.mode!=='edit_conditions'||!['operand','selector'].includes(field)||(field==='selector'&&source.selector_editable===false&&value!==source.selector))throw Error('변경 가능한 원본 이벤트 조건을 선택하세요.');
  const conditions=current.conditions.filter(row=>row.array_index!==source.array_index||row.entry_index!==source.entry_index);
  const old=current.conditions.find(row=>row.array_index===source.array_index&&row.entry_index===source.entry_index);
  const next={array_index:source.array_index,entry_index:source.entry_index,raw_sha256:source.raw_sha256,operand:old?.operand??source.operand,selector:old?.selector??source.selector,[field]:value};
  if(next.operand!==source.operand||next.selector!==source.selector)conditions.push(next);
  conditions.sort((a,b)=>a.array_index-b.array_index||a.entry_index-b.entry_index);
  return values.map(row=>row===current?{...row,conditions}:row);
}
export function factorTimer(values,cap,value){return values.map(x=>x.record_id===cap.record_id?{...x,timer:value}:x)}
export function factorClosure(values,cap,keep){return values.map(x=>x.record_id===cap.record_id&&cap.requires_explicit_replacement?{...x,omit_closure:!keep}:x)}
const luaOverlaps=(a,b)=>['context','kind','source_sha256'].every(k=>typeof a[k]==='string'&&a[k].length>0&&a[k]===b[k])&&Number.isInteger(a.start)&&Number.isInteger(a.end)&&a.start<a.end&&Number.isInteger(b.start)&&Number.isInteger(b.end)&&b.start<b.end&&a.start<b.end&&b.start<a.end;
export function luaToggle(values,cap,selected){return selected?[...values.filter(x=>x.id!==cap.id&&!luaOverlaps(x,cap)),structuredClone(cap)]:values.filter(x=>x.id!==cap.id)}
export function validateFactorEvents(values,caps){
  if(!Array.isArray(values))return ['진행 이벤트를 확인해 주세요.'];const seen=new Set();
  for(const v of values){
    const cap=caps.find(c=>c.record_id===v.record_id);
    if(!cap||seen.has(v.record_id)||v.header_sha256!==cap.header_sha256||v.source_array_sha256!==cap.source_array_sha256||!Number.isInteger(v.timer)||v.timer<0||v.timer>32767||(cap.timer_editable===false&&v.timer!==cap.timer))return ['진행 이벤트와 횟수를 확인해 주세요.'];
    if(v.mode==='edit_conditions'){
      const keys=['record_id','header_sha256','source_array_sha256','source_closure_sha256','source_effects_sha256','mode','timer','conditions'],seenRows=new Set();
      if(Object.keys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k))||v.source_closure_sha256!==cap.source_closure_sha256||v.source_effects_sha256!==cap.source_effects_sha256||!Array.isArray(v.conditions)||!Array.isArray(cap.editable_conditions))return ['원본 이벤트 조건을 다시 확인해 주세요.'];
      for(const row of v.conditions){
        const source=cap.editable_conditions.find(c=>c.array_index===row.array_index&&c.entry_index===row.entry_index),key=`${row.array_index}:${row.entry_index}`;
        if(!source||seenRows.has(key)||Object.keys(row).length!==5||!['array_index','entry_index','raw_sha256','operand','selector'].every(k=>Object.hasOwn(row,k))||row.raw_sha256!==source.raw_sha256||!Number.isInteger(row.operand)||row.operand<source.minimum||row.operand>source.maximum||!Number.isInteger(row.selector)||row.selector<0||row.selector>2||(source.selector_editable===false&&row.selector!==source.selector))return ['원본 이벤트 조건을 다시 확인해 주세요.'];
        seenRows.add(key);
      }
    }else if(cap.requires_explicit_replacement){
      const keys=['record_id','header_sha256','source_array_sha256','source_closure_sha256','source_effects_sha256','mode','timer','omit_closure'];
      if(Object.keys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k))||v.mode!=='replace_opening'||v.source_closure_sha256!==cap.source_closure_sha256||v.source_effects_sha256!==cap.source_effects_sha256||v.timer!==cap.timer||typeof v.omit_closure!=='boolean'||(v.omit_closure&&!cap.original_closure?.length))return ['원본 이벤트 조건을 다시 확인해 주세요.'];
    }else if(v.mode!=='follow_chart'||Object.keys(v).length!==5)return ['진행 이벤트를 확인해 주세요.'];
    seen.add(v.record_id)
  }return [];
}
export function validateLuaEvents(values,caps){if(!Array.isArray(values))return ['이벤트 분기를 확인해 주세요.'];const seen=new Set(),selected=[];for(const v of values){const cap=caps.find(c=>c.id===v.id);if(!cap||seen.has(v.id)||JSON.stringify(v)!==JSON.stringify(cap)||selected.some(x=>luaOverlaps(x,v)))return ['이벤트 분기의 원본을 다시 확인해 주세요.'];seen.add(v.id);selected.push(v)}return []}
const conditionLabel=row=>{
  const labels={'GLOBAL-FLAG':'진행 플래그','MISSION-CLEAR':'미션 완료','CLEAR-ALL-NUM':'전체 미션 완료 수','CLEAR-STORY-NUM':'스토리 완료 수','CLEAR-SIDE-NUM':'사이드 완료 수'};
  return [row.display_kind??labels[row.tag]??'원본 조건',row.display_name,Number.isInteger(row.operand)?String(row.operand):null].filter(Boolean).join(' ');
};
function factorConditionsMarkup(cap,selected,disabled){
  if(selected?.mode!=='edit_conditions')return '';
  const groups=['단독 허용 (OR)','필수 (AND)','선택 (OR)'];
  return [0,1].map(ai=>`<div><strong>${ai===0?'공개 조건':'종료 조건'}</strong>${(cap.editable_conditions??[]).filter(row=>row.array_index===ai).map(row=>{
    const patch=selected.conditions.find(v=>v.array_index===ai&&v.entry_index===row.entry_index),operand=patch?.operand??row.operand,selector=patch?.selector??row.selector;
    return `<label>${esc(conditionLabel({...row,operand:undefined}))} <input type="number" data-factor-condition="${esc(row.id)}" data-factor-field="operand" min="${row.minimum}" max="${row.maximum}" value="${esc(operand)}" ${disabled?'disabled':''}></label><select aria-label="조건 묶음" data-factor-condition="${esc(row.id)}" data-factor-field="selector" ${disabled||row.selector_editable===false?'disabled':''}>${groups.map((label,i)=>`<option value="${i}" ${i===selector?'selected':''}>${label}</option>`).join('')}</select>`;
  }).join('')||'<p>수정할 수 있는 원본 조건이 없습니다.</p>'}</div>`).join('');
}
export function factorEventsMarkup(caps,values,disabled=false,missions=[]){
  if(!caps.length)return '';
  return `<details class="progression-events" data-event-group="factor"><summary>진행 이벤트 · ${caps.length}개</summary>${caps.map(cap=>{
    const selected=values.find(v=>v.record_id===cap.record_id),custom=selected?.mode==='edit_conditions',mode=selected?(custom?'edit_conditions':'follow_chart'):'keep';
    const affected=(cap.affected_missions??[]).map(m=>typeof m==='string'?(missions.find(x=>x.id===m)?.label??missions.find(x=>x.id===m)?.title??missions.find(x=>x.id===m)?.name??m):(m.label??m.title??m.id)).filter(Boolean);
    const controls=cap.editable_conditions?.length?`<label>진행 방식 <select data-factor-mode="${esc(cap.record_id)}" ${disabled?'disabled':''}><option value="keep" ${mode==='keep'?'selected':''}>원본 유지</option><option value="follow_chart" ${mode==='follow_chart'?'selected':''}>차트 조건에 맞춰 진행</option><option value="edit_conditions" ${custom?'selected':''}>원본 조건 직접 편집</option></select></label>`:`<label><input type="checkbox" data-factor-event="${esc(cap.record_id)}" ${selected?'checked':''} ${disabled?'disabled':''}>${cap.requires_explicit_replacement?'원본 이벤트 조건을 차트 조건으로 대체':'차트 연결에 맞춰 진행'}</label>`;
    return `<div>${controls}<span> ${esc(cap.record_id)}</span>${affected.length?`<p>함께 영향을 받는 미션: ${affected.map(esc).join(', ')}</p>`:''}${custom?factorConditionsMarkup(cap,selected,disabled):cap.requires_explicit_replacement?`<p>원본 공개 조건: ${(cap.original_opening??[]).map(r=>esc(conditionLabel(r))).join(' · ')||'없음'}</p>${cap.original_closure?.length?`<p>원본 종료 조건: ${cap.original_closure.map(r=>esc(conditionLabel(r))).join(' · ')}</p>${selected?`<label><input type="checkbox" data-factor-closure="${esc(cap.record_id)}" ${!selected.omit_closure?'checked':''} ${disabled?'disabled':''}> 원본 종료 조건 유지</label>`:''}`:''}`:''}${selected?(cap.timer_editable===false?`<p>원본 진행 횟수 유지: ${esc(cap.timer)}</p>`:`<label>진행 횟수 <input type="number" min="0" max="32767" data-factor-timer="${esc(cap.record_id)}" value="${esc(selected.timer)}" ${disabled?'disabled':''}></label>`):''}</div>`;
  }).join('')}<button id="mission-factor-save" ${disabled?'disabled':''}>진행 이벤트 반영</button></details>`;
}
export function luaEventsMarkup(caps,values,disabled=false,flagLabels={}){
  if(!caps.length)return values.length?`<details class="progression-events" data-event-group="lua"><summary>이벤트 분기 · 저장된 설정</summary><p>원본 조건을 불러오지 못했습니다. 저장된 설정을 해제할 수 있습니다.</p><button id="mission-lua-clear" ${disabled?'disabled':''}>이벤트 분기 설정 해제</button></details>`:'';
  return `<details class="progression-events" data-event-group="lua"><summary>이벤트 분기 · ${caps.length}개</summary>${caps.map(cap=>{
    const original=typeof cap.original==='string'?cap.original:cap.condition;
    const conditions=flagLabels[cap.id]??[];
    return `<div><small>${esc(scriptContextLabel(cap))}</small><p>${conditions.length?'참조 플래그 · '+conditions.map(flagDisplayMarkup).join(' / '):'조건 뜻 미확인'}</p><details><summary>이벤트 조건 원문</summary><code>${esc(typeof original==='string'?original:JSON.stringify(original??'원본 조건'))}</code></details><label><input type="checkbox" data-lua-event="${esc(cap.id)}" ${values.some(v=>v.id===cap.id)?'checked':''} ${disabled?'disabled':''}> ${['condition','expression'].includes(cap.scope)?'전체 이벤트 조건을 차트 조건으로 대체':'차트 조건으로 판정'}</label></div>`;
  }).join('')}<button id="mission-lua-save" ${disabled?'disabled':''}>이벤트 분기 반영</button></details>`;
}
