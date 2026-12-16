// Source-bound flag command edits remain in the existing chart draft.
import {scriptContextLabel} from './campaign-script-contexts.mjs';
import {flagDisplayMarkup} from './source_flag_diagnostics.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const equal=(a,b)=>{
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
  return ak.length===bk.length&&ak.every((key,i)=>key===bk[i]&&equal(a[key],b[key]));
};
export function luaFlagChange(values,cap,field,value){
  if(!Array.isArray(values)||!cap||!['target','value','enabled'].includes(field))throw new Error('플래그 명령을 확인해 주세요.');
  const original=values.find(x=>x?.binding?.id===cap.id);
  const patch={binding:structuredClone(cap),target:original?.target??cap.flag,value:original?.value??cap.expected,...(original?.enabled===false?{enabled:false}:{}),[field]:value};
  if(patch.enabled===true)delete patch.enabled;
  const other=values.filter(x=>x?.binding?.id!==cap.id);
  return patch.enabled!==false&&patch.target===cap.flag&&patch.value===cap.expected?other:[...other,patch];
}
export function luaFlagRestore(values,id){return values.filter(x=>x?.binding?.id!==id)}
export function validateLuaFlags(values,caps,targets){
  if(!Array.isArray(values)||!Array.isArray(caps)||!Array.isArray(targets))return ['플래그 명령을 확인해 주세요.'];
  const names=new Set(targets.filter(x=>x&&typeof x.name==='string'&&Number.isInteger(x.id)&&x.id>=0&&x.id<=0x501).map(x=>x.name));
  const seen=new Set();
  for(const patch of values){
    if(!patch||typeof patch!=='object'||Array.isArray(patch)||!['binding,target,value','binding,enabled,target,value'].includes(Object.keys(patch).sort().join(','))||('enabled' in patch&&typeof patch.enabled!=='boolean'))return ['플래그 명령을 확인해 주세요.'];
    const id=patch.binding?.id, cap=caps.find(x=>x?.id===id);
    if(!cap||seen.has(id)||!equal(patch.binding,cap)||typeof patch.target!=='string'||!names.has(patch.target)||typeof patch.value!=='boolean')return ['플래그 명령의 원본과 대상을 다시 확인해 주세요.'];
    seen.add(id);
  }
  return [];
}
export function luaFlagsMarkup(caps,values,disabled=false,targets=[]){
  if(!caps.length&&!values.length)return '';
  const unavailable=values.some(v=>!caps.some(cap=>cap.id===v?.binding?.id));
  const dis=disabled?'disabled':'';
  const options=targets.filter(t=>t&&typeof t.name==='string'&&Number.isInteger(t.id)&&t.id>=0&&t.id<=0x501);
  return `<details class="progression-events lua-flag-authoring" data-event-group="lua-flags"><summary>이벤트 플래그 명령</summary>${caps.map(cap=>{
    const patch=values.find(v=>v?.binding?.id===cap.id),target=patch?.target??cap.flag,value=patch?.value??cap.expected;
    const original=options.find(t=>t.name===cap.flag);
    return `<div><small>${esc(scriptContextLabel(cap))}</small><p>원본 설정 · ${flagDisplayMarkup({label:original?.label,symbol:cap.flag})} · ${cap.expected?'켜기':'끄기'}</p><details><summary>플래그 명령 원문</summary><code>${esc(cap.original)}</code></details><label><input type="checkbox" data-lua-flag-enabled="${esc(cap.id)}" ${patch?.enabled===false?'':'checked'} ${dis}> 명령 실행</label><label>플래그 <select data-lua-flag-target="${esc(cap.id)}" ${dis}>${options.map(t=>`<option value="${esc(t.name)}" ${t.name===target?'selected':''}>${esc(t.id)} · ${esc(t.label??'뜻 미확인 플래그')} · ${esc(t.name)}</option>`).join('')}</select></label><label>값 <select data-lua-flag-value="${esc(cap.id)}" ${dis}><option value="true" ${value===true?'selected':''}>켜기</option><option value="false" ${value===false?'selected':''}>끄기</option></select></label><button type="button" data-lua-flag-restore="${esc(cap.id)}" ${dis}>원본 복원</button></div>`;
  }).join('')}<button type="button" id="mission-lua-flags-save" ${dis}>플래그 명령 반영</button>${unavailable?`<button type="button" id="mission-lua-flags-clear" ${dis}>저장된 설정 해제</button>`:''}</details>`;
}
