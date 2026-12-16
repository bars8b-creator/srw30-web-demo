const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

const scheduleNames={
  SC_EVENT_START:'이벤트 시작 요청',
  SC_EVENT_SET_START:'이벤트 시작 예약',
  SC_GO_READY_FUNC_START:'출격 준비 이어서 실행',
};
const executionLabels={reservation_only:'예약만 기록',guarded_start:'같은 ID의 시작 가능 조건 뒤 시작'};
const linkStatuses={
  existing_target_editable:'기존 증원 대상 변경 가능',
  unresolved_target:'연결 대상이 미확정이어서 보호',
  ready_callback:'원본 출격 준비 호출 유지',
  non_reinforcement_target:'증원 외 대상 연결 유지',
  protected_path:'발동 경로 또는 연결의 영향 범위가 확정되지 않아 보호',
};
const callText=call=>`${call.name}(${call.args_raw.join(', ')})`;
const branchText=steps=>steps.map(step=>[
  ...step.excluded.map(value=>`앞 조건 불충족: ${value}`),
  step.condition===null?'그 외':step.condition,
].join(' · ')).join(' / ');
const pathMarkup=steps=>steps.length?`<small>${esc(branchText(steps))}</small>`:'';
const edgesMarkup=rows=>rows.length?`<ul>${rows.map(row=>
  `<li>${esc(row.function)} ${row.line}행 → ${esc(row.target??'동적 연결 · 대상 미확정')} · ${esc(scheduleNames[row.call.name]??row.call.name)}
     <small>${esc(executionLabels[row.execution_relation]??'')} ${esc(linkStatuses[row.edit_status]??'')}</small>${pathMarkup(row.branch_path)}<code>${esc(callText(row.call))}</code></li>`
).join('')}</ul>`:'<p>직접 확인된 원본 호출이 없습니다.</p>';
const historyMeanings={not_yet:'미발생 확인',already_started:'발생 이력 확인'};
const historyRelations={own:'이 차수의 이벤트',preceding:'선행 이벤트',other:'다른 이벤트',dynamic:'이벤트 ID 미확정'};
const stateCommands={
  ...scheduleNames, SC_EVENT_TURN_SET:'이벤트 기준 턴 설정',
  SC_GFLAG_SET:'공통 플래그 변경', SC_LFLAG_SET:'미션 플래그 변경',
};
function historyMarkup(rows,waveNames){
  if(!rows.length)return '<p>확인한 원본 경로에서 실행 이력 조회가 발견되지 않았습니다.</p>';
  return `<ul>${rows.map(row=>{
    const guard=historyMeanings[row.meaning]??'이력 비교 방식 미확정';
    const reason=row.event_id===null?'이벤트 ID를 원문 값으로만 확인할 수 있습니다.':
      !row.meaning?'조건식의 결합 또는 비교 방식 때문에 실행 이력의 뜻을 확정하지 않습니다.':'';
    const event=row.event_id===null?row.argument??'원문 참고':`ID ${row.event_id}`;
    const uses=row.uses.map(use=>use==='excluded'?'앞 분기가 성립하지 않을 때':'선택된 분기 조건');
    const shared=row.affected_waves.length>1?
      `<small>원본 분기 공유 · ${esc(row.affected_waves.map(id=>waveNames[id]??id).join(', '))}</small>`:'';
    const effects=row.effects.length?`<small>이 조건이 참인 원본 분기 안의 처리 · ${row.effects.map(effect=>
      `${esc(stateCommands[effect.command]??effect.command)} ${esc(effect.arguments.join(', '))} (${effect.line}행)`
    ).join(' · ')}</small>`:'';
    return `<li><strong>${esc(guard)}</strong> · ${esc(historyRelations[row.relation])} · ${esc(event)} · ${esc(row.function)} ${row.line}행
      <small>${esc(uses.join(' · '))}${row.compound?' · 복합 조건의 일부 또는 해석 미확정':''}</small>
      ${shared}<code>${esc(row.source)}</code>${reason?`<small>${esc(reason)}</small>`:''}${effects}</li>`;
  }).join('')}</ul>`;
}

const booleanLabels={SC_FALSE:'거짓',SC_TRUE:'참'};
function fieldControl(field){
  const disabled=field.editable||field.shared_editable?'':'disabled',current=field.draft??field.value;
  const choices=field.kind==='boolean'?Object.entries(booleanLabels):field.choices?.map(value=>[value,field.choice_labels?.[value]??value]);
  if(choices){
    return `<select ${disabled}>${choices.map(([key,label])=>
      `<option value="${esc(key)}" ${current===key?'selected':''}>${esc(label)}</option>`
    ).join('')}</select>`;
  }
  return `<input type="number" required min="${field.minimum}" max="${field.maximum}" step="1" value="${current}" ${disabled}>`;
}

function waveField(field,waveNames){
  if(field.legacy_history)return `<form data-wave-field="${esc(field.id)}"><strong>${esc(field.label)} · ${field.line}행</strong>
    <code>${esc(field.source_check)}</code><small>이전 편집값 ${esc(field.draft)} · 원본으로 복원해야 출력할 수 있습니다.</small>
    <button type="button" data-reset-wave-field>원본 값</button></form>`;
  const callScope=field.affected_calls?.length>0;
  return `<form data-wave-field="${esc(field.id)}"><label>${esc(field.label)} ${esc(field.comparison)} · 원본 ${esc(booleanLabels[field.value]??field.value)} · ${field.line}행 ${esc(field.table_ref)}
    <code>${esc(field.source_check)}</code>${fieldControl(field)}</label>
    ${field.kind==='order'?'<small>같은 호출에 다른 교환을 적용하려면 앞서 편집한 쌍을 먼저 원본으로 복원하세요.</small>':''}
    ${field.unconfirmed_origin?'<small>이전 미확인 편집값입니다. 출력하려면 호출을 확인해 다시 반영하세요.</small>':''}
    ${callScope?'<label><input type="checkbox" data-confirm-shared required>공유 편성의 호출을 확인했습니다. 이 호출의 기준점만 변경합니다.</label>':''}
    ${field.shared_editable?`<label><input type="checkbox" data-confirm-shared required>다음 차수에 함께 반영 · ${esc(field.groups.map(id=>waveNames[id]??id).join(', '))}</label>`:''}
    ${field.editable||field.shared_editable?`<button type="submit">반영</button>${field.draft==null?'':'<button type="button" data-reset-wave-field>원본 값</button>'}`:`<small>${esc(field.lock_reason??'원본 구간과 공유하는 조건')}</small>`}</form>`;
}

function sharedAppearance(row,waveNames){
  if(!row.other_calls?.length)return '';
  return `<small>같은 편성 표를 쓰는 다른 호출 · ${row.other_calls.map(peer=>
    `${esc(waveNames[peer.wave_id]??peer.wave_id)} ${esc(peer.line)}행`).join(' · ')}. 다른 호출의 기준점은 유지됩니다.</small>`;
}

export async function mountOriginalWave({root,waveId,getDocument,api,mutate,openWave,openUnit,waveNames,unitNames}){
  const owner=getDocument();
  root.innerHTML='<h3>원본 증원 발동·편성</h3><p role="status">원본 호출을 읽는 중입니다.</p>';
  try{
    const result=await api('/api/battle/original-wave',{document:owner,wave_id:waveId});
    if(!root.isConnected||getDocument()!==owner||result.id!==waveId)return;
    const fieldsById=new Map(result.fields.map(field=>[field.id,field]));
    const groupedFields=new Set(result.appearance.flatMap(row=>row.origin_field_ids??[]));
    const linkedIds=[...new Set([...result.incoming,...result.outgoing].flatMap(row=>[row.function,row.target])
      .map(name=>'appearance:'+name).filter(id=>id!==waveId&&Object.hasOwn(waveNames,id)))];
    root.innerHTML=`<h3>원본 증원 발동·편성</h3>
      <details open><summary>들어오는 발동 경로 ${result.incoming.length}개</summary>${edgesMarkup(result.incoming)}</details>
      <details open><summary>등장 호출 ${result.appearance.length}개 · 원본 코드 순서</summary><ol>${result.appearance.map((row,index)=>
        `<li>${esc(row.table_ref)} · ${row.unit_ids.length}개 원본 편성 · ${row.line}행
          <small>${esc(linkStatuses[row.edit_status]??'')}</small>${pathMarkup(row.branch_path)}<code>${esc(callText(row.call))}</code>${row.unit_ids.map(id=>
            `<button type="button" data-source-unit="${esc(id)}" data-source-call="${index}" title="${esc(id)}" ${Object.hasOwn(unitNames,id)?'':'disabled'}>${esc(unitNames[id]??id)} 배치 열기</button>`
          ).join('')}${sharedAppearance(row,waveNames)}
          ${row.position?.kind==='relative'?'<small>기준 대상에 대한 상대 좌표입니다. 실제 지도 칸은 미확정입니다.</small>':''}
          ${(row.origin_field_ids??[]).map(id=>waveField(fieldsById.get(id),waveNames)).join('')}</li>`
      ).join('')}</ol></details>
      <details><summary>다음 호출과 반복 연결 ${result.outgoing.length}개</summary>${edgesMarkup(result.outgoing)}<p>조건의 참·거짓과 실제 반복은 게임에서 결정됩니다.</p></details>
      ${linkedIds.map(id=>`<button type="button" data-source-wave="${esc(id)}">${esc(waveNames[id])} 열기</button>`).join('')}
      <details><summary>실행 구문 원문 · ${esc(result.function)}</summary><ol>${result.timeline.map(row=>
        `<li>${row.line}행${pathMarkup(row.branch_path)}<pre>${esc(row.source)}</pre></li>`
      ).join('')}</ol></details>
      <details open><summary>원본 실행 이력 조건 ${result.history_checks.length}개</summary>
        <p>이벤트 이력 확인은 원본대로 유지합니다. ${result.history_state_evidence==='start_marks_history'?
          '대조한 설치판에서 시작 요청은 이벤트 본문 전에 이력을 기록합니다. 시작 예약은 예약 상태만 기록합니다. 이력 초기화와 재발동 여부는 미확인입니다.':
          '시작 요청·시작 예약·기준 턴 설정을 각각 표시합니다. 이 설치판의 이력 갱신과 재발동 여부는 미확인입니다.'}</p>
        ${historyMarkup(result.history_checks,waveNames)}</details>
      <h4>발동 조건과 호출 연결</h4>${result.fields.filter(field=>!groupedFields.has(field.id))
        .map(field=>waveField(field,waveNames)).join('')||'<p>직접 변경할 수 있는 원본 조건 값이 없습니다.</p>'}`;
    for(const button of root.querySelectorAll('[data-source-unit]'))button.onclick=()=>{
      if(!root.isConnected||getDocument()!==owner)return;
      const appearance=result.appearance[Number(button.dataset.sourceCall)].locator;
      openUnit(button.dataset.sourceUnit,{appearance,source_sha256:result.source_sha256});
    };
    for(const button of root.querySelectorAll('[data-source-wave]'))button.onclick=()=>openWave(button.dataset.sourceWave);
    for(const form of root.querySelectorAll('[data-wave-field]')){
      const field=fieldsById.get(form.dataset.waveField);
      const confirmation=form.querySelector('[data-confirm-shared]');
      const submit=async value=>{
        if(getDocument()!==owner||!root.isConnected)return;
        const callScope=field.affected_calls?.length>0;
        if(confirmation&&(!callScope||value!==null)&&!confirmation.checked){confirmation.reportValidity();return;}
        const controls=[...form.querySelectorAll('button,input,select')];controls.forEach(control=>control.disabled=true);
        const data={wave_id:waveId,field_id:field.id,value};
        if(callScope&&value!==null){
          data.affected_calls=field.affected_calls;
          data.source_sha256=result.source_sha256;
        }else if(field.shared_editable)data.affected_waves=[...field.groups].sort();
        try{await mutate('set_original_wave_condition',data);}
        finally{controls.forEach(control=>control.disabled=false);}
      };
      form.onsubmit=event=>{
        event.preventDefault();
        if(field.legacy_history||!(field.editable||field.shared_editable))return;
        const input=form.querySelector('input[type="number"]');
        return submit(input?input.valueAsNumber:form.querySelector('select').value);
      };
      const reset=form.querySelector('[data-reset-wave-field]');if(reset)reset.onclick=()=>submit(null);
    }
  }catch(error){
    const status=root.querySelector('[role="status"]');
    if(status&&root.isConnected&&getDocument()===owner)status.textContent=error.message;
  }
}

