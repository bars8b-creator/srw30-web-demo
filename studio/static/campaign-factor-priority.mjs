const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function factorPriorityChange(values,cap,value){
  const rest=values.filter(v=>v.record_id!==cap.record_id);
  return value===cap.priority?rest:[...rest,{record_id:cap.record_id,header_sha256:cap.header_sha256,priority:value}];
}
export function validateFactorPriority(values,caps){
  if(!Array.isArray(values)||!Array.isArray(caps))return ['처리 우선순위를 확인해 주세요.'];
  const seen=new Set();
  for(const v of values){
    const cap=caps.find(c=>c.record_id===v?.record_id);
    if(!v||Object.keys(v).sort().join(',')!=='header_sha256,priority,record_id'||!cap||seen.has(v.record_id)||v.header_sha256!==cap.header_sha256||!Number.isInteger(v.priority)||v.priority<0||v.priority>2147483647)return ['처리 우선순위는 원본에 연결된 0 이상의 정수여야 합니다.'];
    seen.add(v.record_id);
  }
  return [];
}
export function factorPriorityMarkup(caps,values,disabled=false){
  if(!caps.length&&!values.length)return '';
  const dis=disabled?'disabled':'';
  return `<details class="progression-events" data-event-group="factor-priority"><summary>처리 우선순위</summary><p>낮은 값이 먼저입니다.</p>${caps.map(cap=>{
    const value=values.find(v=>v.record_id===cap.record_id)?.priority??cap.priority;
    return `<div><label>${esc(cap.record_id)} <input type="number" min="0" max="2147483647" step="1" data-factor-priority="${esc(cap.record_id)}" value="${esc(value)}" ${dis}></label><button type="button" data-factor-priority-reset="${esc(cap.record_id)}" ${dis}>원본 복원</button></div>`;
  }).join('')}<button type="button" id="mission-factor-priority-save" ${dis}>처리 우선순위 반영</button>${values.some(v=>!caps.some(c=>c.record_id===v.record_id))?`<button type="button" id="mission-factor-priority-clear" ${dis}>저장된 설정 해제</button>`:''}</details>`;
}
