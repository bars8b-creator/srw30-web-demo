const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const valid=value=>Number.isInteger(value)&&value>=0&&value<=2;
export function nativeLogicChange(values,cap,selector){
  if(!cap?.id||!/^[0-9a-f]{64}$/.test(cap.raw_sha256)||!valid(cap.selector)||!valid(selector))throw Error('변경 가능한 원본 조건 묶음을 선택하세요.');
  const next=structuredClone(values??[]).filter(row=>row.id!==cap.id);
  if(selector!==cap.selector)next.push({id:cap.id,raw_sha256:cap.raw_sha256,selector});
  return next.sort((a,b)=>a.id.localeCompare(b.id));
}
export function validateNativeLogic(values,catalog,owner){
  const seen=new Set(),errors=[];
  for(const row of values){const cap=catalog?.[row.id];
    if(!cap||cap.record_id!==owner||cap.raw_sha256!==row.raw_sha256||seen.has(row.id)||!valid(cap.selector)||!valid(row.selector))errors.push('원본 조건 묶음의 미션·위치·내용을 다시 확인하세요.');
    seen.add(row.id);
  }
  return [...new Set(errors)];
}
export function nativeLogicMarkup(row,cap,values){
  if(!cap||cap.id!==row.id||cap.record_id!==row.record_id||!valid(cap.selector)||!/^[0-9a-f]{64}$/.test(cap.raw_sha256))return '';
  const selected=(values??[]).find(item=>item.id===cap.id)?.selector??cap.selector;
  const options=['단독 허용(OR)','필수(AND)','선택 중 하나(OR)'];
  return `<div class="native-edit-pair"><span class="native-original-value">원본 묶음 <strong>${options[cap.selector]}</strong></span><label>편집 묶음 <select data-native-logic="${esc(cap.id)}" data-native-target="${esc(cap.record_id)}" aria-label="조건 묶음">${options.map((label,index)=>`<option value="${index}" ${index===selected?'selected':''}>${label}</option>`).join('')}</select></label><small data-native-change-badge ${selected===cap.selector?'hidden':''}>수정됨</small><button type="button" data-native-logic-reset="${esc(cap.id)}" data-native-target="${esc(cap.record_id)}">묶음 되돌리기</button></div>`;
}
