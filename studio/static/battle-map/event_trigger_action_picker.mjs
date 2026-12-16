import {koreanMenuText} from '../menu-korean-labels.mjs';
import {sceneCatalog} from './event_trigger_scene_templates.mjs';
import {validateAuthorCondition} from './event_trigger_authoring.mjs';
import {mountDialogWindows} from '../dialog-windows.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function createActionChoice({draft,authoring,state={}}){
 validateAuthorCondition(draft.condition,draft.hook,authoring);
 const hook=authoring.hooks.find(row=>row.id===draft.hook),used=new Set(draft.actions.filter(a=>a.kind==='reserve').map(a=>a.event_id));
 const choices={reservation:(hook.reservation_targets??[]).filter(row=>!used.has(row.event_id)).map(row=>({id:String(row.event_id),label:koreanMenuText(row.label,'한국어 액션명 미연결'),description:'기존 이벤트의 시작을 예약합니다. 이 자리에서 본문을 직접 실행하지 않습니다.',operation:'add-reservation',value:row.event_id})),templates:sceneCatalog(authoring).map(row=>({id:row.id,label:row.label,description:koreanMenuText((row.steps??[]).join(' → '),'한국어 연출 설명 미연결')+' · 초안 저장 가능, 미검증 장면의 내보내기·게임 적용은 잠깁니다.',operation:'add-scene-template',value:row.id}))};
 if(!['reservation','templates'].includes(state.category))state.category='';state.choice??='';
 return {state,choices,selectCategory(id){if(id&&!Object.hasOwn(choices,id))throw Error('제공된 카테고리를 선택하세요.');if(state.category!==id){state.category=id;state.choice='';}},selectChoice(id){if(id&&!choices[state.category]?.some(row=>row.id===id))throw Error('현재 카테고리에서 액션을 선택하세요.');state.choice=id;},selected(){return choices[state.category]?.find(row=>row.id===state.choice)??null;},payload(){const row=choices[state.category]?.find(row=>row.id===state.choice);if(!row)throw Error('추가할 액션을 선택하세요.');if(draft.actions.length>=(authoring.limits?.actions??100))throw Error('추가 가능한 액션 수를 확인하세요.');return {operation:row.operation,value:row.value};}};
}
export function actionChoiceMarkup(model){
 const {state,choices}=model,list=choices[state.category]??[],found=list.some(row=>row.id===state.choice);
 let markup='<p>선택한 액션 한 개만 현재 트리거의 마지막 순서에 추가합니다.</p><label>카테고리<select data-action-category><option value="">카테고리를 선택하세요</option><option value="reservation" '+(state.category==='reservation'?'selected':'')+'>이벤트 시작 예약</option><option value="templates" '+(state.category==='templates'?'selected':'')+'>주요 연출 템플릿</option></select></label>';
 if(state.category)markup+='<label>액션<select data-action-choice><option value="">액션을 선택하세요</option>'+(state.choice&&!found?'<option selected disabled>이전 선택은 현재 목록에서 사용할 수 없습니다</option>':'')+list.map(row=>'<option value="'+esc(row.id)+'" '+(row.id===state.choice?'selected':'')+'>'+esc(row.label)+'</option>').join('')+'</select></label>'+(!list.length?'<p class="action-choice-note">이 발동 시점에서 추가할 수 있는 항목이 없습니다. 다른 카테고리를 선택하거나 취소하세요.</p>':'');
 return markup+'<p data-action-description role="status">'+esc(model.selected()?.description??'조건과 현재 문서에서 제공된 액션만 선택할 수 있습니다.')+'</p>';
}
export function openTriggerActionPicker({ownerDocument:doc,draft,authoring,state={},contextKey,onChoose,isCurrent=()=>true,onClose=()=>{}}){
 if(state.contextKey!==contextKey){state.category='';state.choice='';state.contextKey=contextKey;}
 const model=createActionChoice({draft,authoring,state}),dialog=doc.createElement('dialog');dialog.className='event-action-picker-window';dialog.setAttribute('aria-label','액션 추가');dialog.dataset.windowMinWidth='420';dialog.dataset.windowMinHeight='300';dialog.studioWindowGeometry=state.geometry??={};
 dialog.innerHTML='<h2>액션 추가</h2><div class="action-choice-body"></div><footer class="action-choice-footer"><button type="button" data-action-cancel autofocus>취소</button><button type="button" data-action-confirm disabled>추가</button></footer>';doc.body.append(dialog);mountDialogWindows(doc);let alive=true;state.open=true;
 const body=dialog.querySelector('.action-choice-body'),confirm=dialog.querySelector('[data-action-confirm]');let changed=false;
 function status(){const selected=model.selected();body.querySelector('[data-action-description]').textContent=selected?.description??'조건과 현재 문서에서 제공된 액션만 선택할 수 있습니다.';try{model.payload();confirm.disabled=false;confirm.title='';}catch(error){confirm.disabled=true;confirm.title=error.message;}}
 function close(preserve=false){if(!alive)return;alive=false;state.open=preserve;if(!preserve){state.category='';state.choice='';}dialog.close();dialog.remove();onClose({preserve,changed});}
 function draw(){body.innerHTML=actionChoiceMarkup(model);body.querySelector('[data-action-category]').onchange=e=>{model.selectCategory(e.target.value);draw();body.querySelector('[data-action-choice]')?.focus({preventScroll:true});};const choice=body.querySelector('[data-action-choice]');if(choice)choice.onchange=e=>{try{model.selectChoice(e.target.value);status();}catch(error){body.querySelector('[data-action-description]').textContent=error.message;confirm.disabled=true;}};status();}
 draw();dialog.querySelector('[data-action-cancel]').onclick=()=>close();dialog.addEventListener('cancel',e=>{e.preventDefault();close();});confirm.onclick=()=>{if(!alive||!isCurrent())return;try{onChoose(model.payload());changed=true;close();}catch(error){body.querySelector('[data-action-description]').textContent=error.message;}};
 dialog.showModal();return {dispose(){close(true);}};
}
