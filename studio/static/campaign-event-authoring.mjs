import {criteriaMarkup,validateCriteria} from './campaign-criteria.mjs';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const flagValid = n => Number.isInteger(n) && n >= 0 && n <= 1281;
const phases = ['clear', 'close'];
const phaseLabel = phase => phase === 'close' ? '플레이할 수 없게 될 때' : '미션 완료 시';
const makeId = prefix => prefix + crypto.randomUUID().replaceAll('-', '');
const clone = value => structuredClone(value);
const attrs = disabled => disabled ? ' disabled' : '';
const targetList = (id, targets) => `<datalist id="${id}">${targets.filter(t=>Number.isInteger(t.id)).map(t=>`<option value="${esc(t.id)}" label="${esc(t.label)}"></option>`).join('')}</datalist>`;
const targetName = (targets, value) => `<span class="flag-target-name">${esc(targets.find(t=>t.id===value)?.label ?? '')}</span>`;
const phaseOptions = selected => phases.map(p => `<option value="${p}"${p === selected ? ' selected' : ''}>${phaseLabel(p)}</option>`).join('');

export const emptyFlagEffects = () => ({changes:[], added:[]});
export function flagEffectTarget(values, cap, value) {
 const next = clone(values ?? emptyFlagEffects());
 next.changes = next.changes.filter(row => row.id !== cap.id);
 if (value !== cap.flag_id) next.changes.push({id:cap.id, raw_sha256:cap.raw_sha256, flag_id:value});
 return next;
}
export function flagEffectAdd(values, id = makeId('effect_')) {
 const next = clone(values ?? emptyFlagEffects());
 next.added.push({id, phase:'clear', flag_id:null});
 return next;
}
export function flagEffectAddedChange(values, id, field, value) {
 const next = clone(values);
 if (['phase','flag_id'].includes(field)) next.added = next.added.map(row => row.id === id ? {...row, [field]:value} : row);
 return next;
}
export function flagEffectRemoveAdded(values, id) { const next=clone(values); next.added=next.added.filter(row=>row.id!==id); return next; }
export function validateFlagEffects(values, caps) {
 if (!values || !Array.isArray(values.changes) || !Array.isArray(values.added) || !Array.isArray(caps)) return ['플래그 설정을 확인해 주세요.'];
 const seen = new Set();
 for (const row of values.changes) {
  const cap = caps.find(c => c.id === row.id);
  if (!cap || seen.has(row.id) || cap.raw_sha256 !== row.raw_sha256 || !(row.flag_id === null || flagValid(row.flag_id))) return ['원본 플래그 설정을 확인해 주세요.'];
  seen.add(row.id);
 }
 for (const row of values.added) {
  if (!/^effect_[0-9a-f]{32}$/.test(row.id) || seen.has(row.id) || !phases.includes(row.phase) || !flagValid(row.flag_id)) return ['추가 플래그 번호와 시점을 확인해 주세요.'];
  seen.add(row.id);
 }
 return [];
}
export function normalizeFlagEffects(values, caps) {
 const order = new Map(caps.map(c => [c.id,c.entry_index]));
 return {changes:clone(values.changes).sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity)||a.id.localeCompare(b.id)),added:clone(values.added).sort((a,b)=>a.id.localeCompare(b.id))};
}
export function flagEffectsMarkup(caps, values, disabled=false, targets=[]) {
 const d=attrs(disabled), v=values??emptyFlagEffects();
 return `<details class="progression-events flag-effect-authoring" data-event-group="flag-effects"><summary>미션 플래그 켜기</summary>${targetList('mission-flag-targets',targets)}${caps.map(cap=>{const change=v.changes.find(x=>x.id===cap.id);const removed=change?.flag_id===null;const number=change ? change.flag_id : cap.flag_id;return `<div><label>${esc(phaseLabel(cap.phase))} 플래그 <input type="number" min="0" max="1281" step="1" value="${esc(number)}" list="mission-flag-targets" data-flag-effect="${esc(cap.id)}"${d}${removed?' disabled':''}></label> ${targetName(targets,number)} <span>원본 ${esc(cap.flag_id)}${removed?' · 삭제 예정':''}</span> <button type="button" data-flag-effect-remove="${esc(cap.id)}"${d}>삭제</button> <button type="button" data-flag-effect-restore="${esc(cap.id)}"${d}>원본으로</button></div>`}).join('')}${v.added.map(row=>`<div><label>시점 <select data-added-flag-phase="${esc(row.id)}"${d}>${phaseOptions(row.phase)}</select></label> <label>플래그 <input type="number" min="0" max="1281" step="1" value="${esc(row.flag_id)}" list="mission-flag-targets" data-added-flag-effect="${esc(row.id)}"${d}></label> ${targetName(targets,row.flag_id)} <button type="button" data-added-flag-remove="${esc(row.id)}"${d}>삭제</button></div>`).join('')}<button type="button" id="mission-flag-add"${d}>플래그 추가</button> <button type="button" id="mission-flags-save"${d}>플래그 반영</button></details>`;
}
export function newProgressionEvent(events, id=makeId('event_')) {return [...clone(events),{id,title:'새 진행 이벤트',trigger:'clear',enabled:true,flag_ids:[]}];}
export function progressionEventChange(events,id,field,value){return events.map((e,index)=>{
 if(e.id!==id||!['title','trigger','enabled','timer','priority','condition'].includes(field))return clone(e);
 const row={...clone(e),[field]:value};
 if(field==='trigger'){if(value==='automatic'){row.condition=e.condition??null;row.timer=e.timer??0;row.priority=e.priority??100000+parseInt(e.id.slice(-6),16)}else{delete row.condition;delete row.timer;delete row.priority}}
 return row;
});}
export function progressionEventAddFlag(events,id){return events.map(e=>e.id===id?{...e,flag_ids:[...e.flag_ids,null]}:clone(e));}
export function progressionEventFlagChange(events,id,index,value){return events.map(e=>e.id===id?{...e,flag_ids:e.flag_ids.map((f,i)=>i===index?value:f)}:clone(e));}
export function progressionEventRemoveFlag(events,id,index){return events.map(e=>e.id===id?{...e,flag_ids:e.flag_ids.filter((_,i)=>i!==index)}:clone(e));}
export function progressionEventRemove(events,id){return clone(events.filter(e=>e.id!==id));}
export function validateProgressionEvents(events,catalog){
 if(!Array.isArray(events)||events.length>32)return ['진행 이벤트는 최대 32개까지 만들 수 있습니다.'];
 const ids=new Set();
 for(const e of events){if(!e||!/^event_[0-9a-f]{32}$/.test(e.id)||ids.has(e.id)||typeof e.title!=='string'||e.title.trim().length<1||e.title.length>120||![...phases,'automatic'].includes(e.trigger)||typeof e.enabled!=='boolean'||!Array.isArray(e.flag_ids)||e.flag_ids.length>32||e.flag_ids.some(f=>!flagValid(f))||new Set(e.flag_ids).size!==e.flag_ids.length)return ['진행 이벤트의 이름, 시점과 플래그 번호를 확인해 주세요.'];if(e.trigger==='automatic'&&(!Number.isInteger(e.timer)||e.timer<0||e.timer>32767||!Number.isInteger(e.priority)||e.priority<0||e.priority>2147483583||(e.enabled&&!e.condition)||(e.condition&&validateCriteria(e.condition,catalog??{}).length)))return ['자동 사건의 조건, 타이머와 우선순위를 확인해 주세요.'];ids.add(e.id)}
 return [];
}
export function normalizeProgressionEvents(events){return events.map(e=>({...clone(e),flag_ids:[...e.flag_ids].sort((a,b)=>a-b)}));}
export function progressionEventsMarkup(events,disabled=false,targets=[],catalog={types:[],targets:{}}){
 const d=attrs(disabled);
 return `<details class="progression-events progress-event-authoring" data-event-group="authored-events"><summary>새 진행 이벤트</summary>${targetList('mission-event-flag-targets',targets)}${events.map(e=>`<div><label>이름 <input type="text" maxlength="120" value="${esc(e.title)}" data-event-title="${esc(e.id)}"${d}></label> <label>시점 <select data-event-trigger="${esc(e.id)}"${d}>${phaseOptions(e.trigger)}<option value="automatic"${e.trigger==='automatic'?' selected':''}>조건 충족 시 자동</option></select></label> <label><input type="checkbox" data-event-enable="${esc(e.id)}"${e.enabled?' checked':''}${d}> 사용</label>${e.trigger==='automatic'?`<fieldset data-auto-event="${esc(e.id)}"${d}><label>타이머 <input type="number" min="0" max="32767" value="${esc(e.timer)}" data-auto-timer="${esc(e.id)}"${d}></label><label>처리 우선순위 <input type="number" min="0" max="2147483583" value="${esc(e.priority)}" data-auto-priority="${esc(e.id)}"${d}></label>${criteriaMarkup(e.condition,catalog??{types:[],targets:{}},{missionIds:(catalog?.targets?.missions??[]).map(r=>r.id)}).replace('추가 분기 조건 · 게임 반영 지원은 적용 전에 검사합니다.','자동 실행 조건')}</fieldset>`:''}${e.flag_ids.map((f,i)=>`<div><label>플래그 <input type="number" min="0" max="1281" step="1" value="${esc(f)}" list="mission-event-flag-targets" data-event-flag="${esc(e.id)}" data-flag-index="${i}"${d}></label> ${targetName(targets,f)} <button type="button" data-event-flag-remove="${esc(e.id)}" data-flag-index="${i}"${d}>삭제</button></div>`).join('')}<button type="button" data-event-flag-add="${esc(e.id)}"${d}${e.flag_ids.length>=32?' disabled':''}>플래그 추가</button> <button type="button" data-event-remove="${esc(e.id)}"${d}>이벤트 삭제</button></div>`).join('')}<button type="button" id="mission-event-create"${d}${events.length>=32?' disabled':''}>진행 이벤트 추가</button> <button type="button" id="mission-events-save"${d}>진행 이벤트 반영</button></details>`;
}
