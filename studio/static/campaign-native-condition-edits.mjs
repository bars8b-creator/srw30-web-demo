const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function nativeOperandChange(values,cap,operand){
 if(!cap?.id||!/^[0-9a-f]{64}$/.test(cap.raw_sha256))throw Error('수정 가능한 원본 조건을 선택하세요.');
 const next=structuredClone(values??[]).filter(p=>p.id!==cap.id);
 if(operand!==cap.operand)next.push({id:cap.id,raw_sha256:cap.raw_sha256,operand});
 return next.sort((a,b)=>a.id.localeCompare(b.id));
}
export function nativeEditChanges(initial,current){
 return Object.fromEntries(Object.entries(current).filter(([mid,rows])=>JSON.stringify(rows)!==JSON.stringify(initial[mid]??[])).map(([mid,rows])=>[mid,structuredClone(rows)]));
}
export function validateNativeDrafts(drafts,catalog){
 const errors=[];
 for(const [mid,rows] of Object.entries(drafts)){
  const seen=new Set();
  for(const row of rows){const cap=catalog?.[row.id];
   if(!cap||cap.record_id!==mid||cap.raw_sha256!==row.raw_sha256||seen.has(row.id))errors.push('원본 조건의 미션·위치·내용 연결이 다릅니다.');
   else if(!Number.isInteger(row.operand)||row.operand<cap.minimum||row.operand>cap.maximum)errors.push('원본 격추 조건의 기준값은 1 이상의 정수로 입력하세요.');
   seen.add(row.id);
  }
 }
 return [...new Set(errors)];
}
export function nativeOperandMarkup(row,cap,values,displayTargets){
 const description=`${esc(row.label)} · ${row.array_index===0?'공개':'종료'} 조건 · 원본 ${esc(row.operand)} <small>${esc((displayTargets??[]).join(' / '))}</small>`;
 if(!cap)return `<p>${description} · 읽기 전용</p>`;
 const value=(values??[]).find(p=>p.id===row.id)?.operand??row.operand;
 return `<div class="native-edit-pair native-operand" aria-label="${esc(row.label)}"><span class="native-original-value">원본 기준값 <strong>${esc(cap.operand)}기 이상</strong>${(displayTargets??[]).length?' · '+esc(displayTargets.join(' / ')):''}</span><label>편집 기준값 <input type="number" min="${cap.minimum}" max="${cap.maximum}" step="1" value="${esc(value)}" data-native-condition="${esc(row.id)}" data-native-target="${esc(row.record_id)}" aria-label="원본 격추 조건 기준값">기 이상</label><small data-native-change-badge ${value===cap.operand?'hidden':''}>수정됨</small><button type="button" data-native-reset="${esc(row.id)}" data-native-target="${esc(row.record_id)}">기준값 되돌리기</button></div>`;
}


