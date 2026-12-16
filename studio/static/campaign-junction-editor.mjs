import {criteriaOperation,criteriaMarkup,validateCriteria,filterTargets,targetOptions} from './campaign-criteria.mjs';
import {targetPickerSearch,targetPickerMore,attachTargetImageFallback} from './criteria-target-picker.mjs';
import {nativeOperandChange,nativeEditChanges,validateNativeDrafts,nativeOperandMarkup} from './campaign-native-condition-edits.mjs';
const names={choice:'하나 선택',automatic:'조건으로 자동 결정',parallel:'동시 진행',all:'모두 완료 후 합류',any:'하나 이상 완료 후 합류'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// This editor contains only the selected diamond and its existing paths.
// Mission connections are made on the canvas, never through a mission list.
export function mountJunctionEditor({getView,edit,onSelected,onAddCondition,loadCriteria}){
  const dialog=document.createElement('dialog');dialog.id='junction-editor-dialog';dialog.className='workspace-dialog junction-editor';
  dialog.innerHTML=`<div class="dialog-heading"><h2>분기점 설정</h2><button id="junction-close">닫기 ×</button></div><div class="junction-fields"><label>이름<input id="junction-title" maxlength="100" aria-label="분기점 이름"></label><label>진행 방식<select id="junction-kind" aria-label="분기 진행 방식">${Object.entries(names).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label></div><p>미션과의 연결은 차트의 연결점을 선으로 이어서 만듭니다.</p><section id="junction-paths"></section><p id="junction-error" role="status" class="dialog-error"></p><div class="dialog-footer"><span>‘차트 적용’ 전까지 임시 수정입니다.</span><button id="junction-delete">분기점 제거</button><button id="junction-stage">차트에 반영</button></div>`;
  document.body.append(dialog);const $=id=>dialog.querySelector('#'+id);let current=null,draft=null,owner=null,working=false,baseToken=null,request=0;
  attachTargetImageFallback(dialog);
  let criteriaCatalog={types:[],targets:{pilots:[],robots:[],missions:[]}},loading=false;
  let originalInitial={},originalDrafts={};
  const token=()=>{const b=getView();return `${b.project.project_id}:${b.project.revision}:${b.chart_draft?.id??''}:${b.chart_draft?.revision??0}`};
  const title=id=>getView().nodes.find(n=>n.id===id)?.title??id;
  const missionIds=i=>[...new Set([...draft.inputs,...draft.paths[i].condition.mission_ids])];
  const originalMarkup=target=>{
    const rows=(criteriaCatalog.native?.rows??[]).filter(r=>r.record_id===target);
    if(!criteriaCatalog.native)return '';
    return `<details class="criteria-original"><summary>원본 미션 조건 ${rows.length}개</summary>${rows.map(r=>nativeOperandMarkup(r,criteriaCatalog.original_edits?.[r.id],originalDrafts[target]??[],criteriaCatalog.original_target_labels?.[r.id])).join('')}</details>`;
  };
  function render(){
    $('junction-paths').innerHTML=(loading?'<p role="status">현재 모드의 기체·파일럿 조건 목록을 불러오는 중입니다.</p>':'')+draft.paths.map((p,i)=>`<section class="junction-path"><h3>${esc(title(p.target))}</h3><label>경로 이름<input data-path-label="${i}" value="${esc(p.label)}" maxlength="100"></label><p>추가 완료 조건 <select data-path-mode="${i}" aria-label="${esc(p.label)} 추가 조건 방식"><option value="all" ${p.condition.mode==='all'?'selected':''}>모두 완료</option><option value="any" ${p.condition.mode==='any'?'selected':''}>하나 이상 완료</option></select><button data-condition-connect="${i}">선으로 조건 연결</button></p>${p.condition.mission_ids.map(mid=>`<button data-remove-condition="${i}" data-condition-id="${esc(mid)}">${esc(title(mid))} ×</button>`).join('')}${originalMarkup(p.target)}${criteriaMarkup(p.condition.criteria??null,criteriaCatalog,{missionIds:missionIds(i),pathIndex:i})}</section>`).join('')||'<p>아직 연결된 경로가 없습니다. 차트의 마름모와 미션 연결점을 이어주세요.</p>';
  }
  function criterionChange(e,redraw){
    if(working||loading||!criteriaCatalog.types.length)return;
    const host=e.closest?.('[data-criteria-path]');if(!host)return;
    const index=Number(host.dataset.criteriaPath),condition=draft.paths[index]?.condition;if(!condition)return;
    const path=e.dataset.criteriaNode?e.dataset.criteriaNode.split('.').map(Number):[];
    let value=e.dataset.criteriaValue??e.value;
    if(e.dataset.criteriaBoolean)value=value==='true';
    else if(['set_value','set_range','set_flag'].includes(e.dataset.criteriaAction))value=String(value).trim()===''?'':Number(value);
    try{
      const next=criteriaOperation(condition.criteria??null,{kind:e.dataset.criteriaAction,path,value,
        type:'pilot_kills',mode:'all',index:e.dataset.criteriaIndex===undefined?undefined:Number(e.dataset.criteriaIndex)},criteriaCatalog);
      if(next===null)delete condition.criteria;else condition.criteria=next;
      $('junction-error').textContent='';if(redraw)render();
    }catch(error){$('junction-error').textContent=error.message}
  }
  dialog.addEventListener('input',event=>{
    const e=event.target;if(e.dataset.pathLabel!==undefined)draft.paths[Number(e.dataset.pathLabel)].label=e.value;
    if(e.dataset.nativeCondition!==undefined&&!working&&!loading){
      const cap=criteriaCatalog.original_edits?.[e.dataset.nativeCondition];
      if(cap&&cap.record_id===e.dataset.nativeTarget&&Object.hasOwn(originalDrafts,cap.record_id)){
        originalDrafts[cap.record_id]=nativeOperandChange(originalDrafts[cap.record_id],cap,String(e.value).trim()===''?'':Number(e.value));
        $('junction-error').textContent='';
      }
    }
    if(e.dataset.criteriaSearch!==undefined){
      if(targetPickerSearch(e,criteriaCatalog.targets??{}))return;
      const host=e.closest('[data-criteria-path]'),select=host?.querySelector(`[data-criteria-target="${e.dataset.criteriaSearch}"]`);
      if(select){let rows=criteriaCatalog.targets?.[select.dataset.criteriaPool]??[];if(select.dataset.criteriaPool==='missions')rows=rows.filter(r=>missionIds(Number(host.dataset.criteriaPath)).includes(r.id));select.innerHTML=targetOptions(filterTargets(rows,e.value),select.value)}
    }else if(['set_value','set_range','set_flag'].includes(e.dataset.criteriaAction)&&!e.dataset.criteriaBoolean)criterionChange(e,false);
  });
  dialog.addEventListener('change',event=>{const e=event.target;if(e.dataset.pathMode!==undefined)draft.paths[Number(e.dataset.pathMode)].condition.mode=e.value;if(e.dataset.criteriaAction)criterionChange(e,true)});
  dialog.addEventListener('click',event=>{const button=event.target.closest?.('button[data-criteria-action]');const e=button?.dataset?.criteriaAction?button:event.target;
    if(working||loading)return;
    if(targetPickerMore(event,criteriaCatalog.targets??{}))return;
    if(e.dataset.nativeReset!==undefined&&!working&&!loading){const cap=criteriaCatalog.original_edits?.[e.dataset.nativeReset];if(cap&&cap.record_id===e.dataset.nativeTarget&&Object.hasOwn(originalDrafts,cap.record_id)){originalDrafts[cap.record_id]=nativeOperandChange(originalDrafts[cap.record_id],cap,cap.operand);render()}}
    if(['add','add_group','remove','remove_target','set_target'].includes(e.dataset.criteriaAction))criterionChange(e,true);if(e.dataset.conditionConnect!==undefined)submit(false,draft.paths[Number(e.dataset.conditionConnect)].target);if(e.dataset.removeCondition!==undefined){const p=draft.paths[Number(e.dataset.removeCondition)];p.condition.mission_ids=p.condition.mission_ids.filter(id=>id!==e.dataset.conditionId);render()}});
  $('junction-close').onclick=()=>{if(!working)dialog.close()};dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});
  async function submit(remove=false,conditionTarget=null){
    if(working)return;
    if(owner!==getView().project.project_id||baseToken!==token()){$('junction-error').textContent='차트가 변경됐습니다. 분기점을 다시 확인하세요.';return;}
    if(!remove){
      if(loading&&draft.paths.some(p=>p.condition.criteria)){$('junction-error').textContent='조건 목록을 불러온 뒤 반영하세요.';return;}
      const errors=draft.paths.flatMap(p=>validateCriteria(p.condition.criteria??null,criteriaCatalog));
      errors.push(...validateNativeDrafts(nativeEditChanges(originalInitial,originalDrafts),criteriaCatalog.original_edits));
      if(errors.length){$('junction-error').textContent=[...new Set(errors)].join(' ');return;}
    }
    working=true;for(const control of dialog.querySelectorAll('input,select,button'))control.disabled=true;
    try{
      const changedOriginals=nativeEditChanges(originalInitial,originalDrafts);
      const result=await edit(remove?{kind:'remove_junction',junction_id:current}:{kind:'set_junction',junction_id:current,values:{title:$('junction-title').value,kind:$('junction-kind').value,inputs:draft.inputs,paths:draft.paths,
        ...(Object.keys(changedOriginals).length?{native_conditions:changedOriginals}:{})}});
      if(!result.ok)throw Error(result.error??'분기 수정을 반영하지 못했습니다.');dialog.close();onSelected(remove?null:current);if(conditionTarget)onAddCondition(current,conditionTarget);
    }catch(error){$('junction-error').textContent=error.message;baseToken=token()}
    finally{working=false;for(const control of dialog.querySelectorAll('input,select,button'))control.disabled=false}
  }
  $('junction-stage').onclick=()=>submit();$('junction-delete').onclick=()=>submit(true);
  return {open(id){if(working||!id)return;const b=getView();current=id;owner=b.project.project_id;baseToken=token();draft=structuredClone(b.project.state.junctions[id]);$('junction-title').value=draft.title;$('junction-kind').value=draft.kind;$('junction-error').textContent='';
    originalInitial=Object.fromEntries(draft.paths.map(p=>[p.target,structuredClone(b.project.state.missions?.[p.target]?.native_conditions??[])]));originalDrafts=structuredClone(originalInitial);
    criteriaCatalog={types:[],targets:{pilots:[],robots:[],missions:[]}};loading=Boolean(loadCriteria);const serial=++request,expectedToken=baseToken;
    render();dialog.showModal();$('junction-title').focus();
    if(loadCriteria)Promise.resolve().then(()=>loadCriteria()).then(data=>{
      if(serial!==request||!dialog.open)return;
      if(token()!==expectedToken){loading=false;render();$('junction-error').textContent='차트가 변경됐습니다. 분기점을 다시 여세요.';return;}
      criteriaCatalog=data;loading=false;render();
    }).catch(error=>{if(serial===request&&dialog.open){loading=false;render();$('junction-error').textContent=error.message}});
  }};
}
