import {dialogueBody,isSubtitle,previewSpeaker,setEditorDialogueBody} from '../dialogue_text.mjs';
import {createSourceResolver,sourceRowView} from '../source_cast.mjs';
import {mountDialogWindows} from '../dialog-windows.mjs';
import {koreanMenuName,referenceSearchNames} from '../menu-korean-labels.mjs';

const escapeDialogue=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dialogueRowId=row=>row.id??row.dialogue_id;
const originalBody=row=>dialogueBody(row,row.original_text??'');
const currentBody=row=>row.body??dialogueBody(row);
export const pendingDialogueInputs=state=>[...(state?.entries??new Map()).values()].filter(entry=>entry.changes.size).map(entry=>({dialogue_key:entry.key,action_id:entry.reference.action_id,call_offset:entry.reference.call_offset,group_id:entry.group_id,source_sha256:entry.source_sha256,dlgev_sha256:entry.dlgev_sha256,rows:[...entry.changes].map(([row_id,patch])=>({row_id,...patch}))}));

export function createDialogueSession({view,reference,context,state={}}){
 if(view.mission_id!==context.mission_id||view.source_sha256!==reference.source_sha256||view.call?.action_id!==reference.action_id||view.call?.call_offset!==reference.call_offset||reference.id!=null&&reference.id!==view.call?.id)throw Error('현재 문서와 대사 호출의 원본 연결이 다릅니다.');
 const variants=view.variants??[];if(new Set(variants.map(row=>row.id)).size!==variants.length)throw Error('대사 묶음 식별이 중복되어 편집을 열지 않았습니다.');
 for(const group of variants){const ids=(group.rows??[]).map(dialogueRowId);if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)throw Error('대사 행 연결을 확정할 수 없습니다.');}
 const callKey=JSON.stringify([context.document_id??context.project_id,context.mission_id,view.source_sha256,view.dlgev_sha256,reference.action_id,reference.call_offset]);
 state.calls??=new Map();state.entries??=new Map();if(!state.calls.has(callKey))state.calls.set(callKey,{group_id:variants.length===1?variants[0].id:null});
 const selected=state.calls.get(callKey);if(!variants.some(group=>group.id===selected.group_id))selected.group_id=variants.length===1?variants[0].id:null;
 const group=()=>variants.find(row=>row.id===selected.group_id)??null;
 function entryFor(id=selected.group_id){if(!id)return null;const key=JSON.stringify([callKey,id]);if(!state.entries.has(key)){const source=variants.find(group=>group.id===id);state.entries.set(key,{key,group_id:id,reference:{action_id:reference.action_id,call_offset:reference.call_offset},source_sha256:view.source_sha256,dlgev_sha256:view.dlgev_sha256,row_id:dialogueRowId(source?.rows?.[0]??{}),changes:new Map(),listScroll:0,contentScroll:0});}return state.entries.get(key);}
 function allowed(row,kind){return view.call?.support==='editable'&&group()?.support==='editable'&&row.editable?.[kind]===true&&typeof view.dlgev_sha256==='string'&&!!view.dlgev_sha256;}
 function validatePatch(row,patch){
  for(const [key,value] of Object.entries(patch)){
   if(key==='body'){if(!allowed(row,'body')||value!==null&&typeof value!=='string')throw Error('이 대사의 본문은 원본 연결을 확인한 뒤에만 편집할 수 있습니다.');}
   else if(key==='actor_ref'){if(!allowed(row,'actor')||value!==null&&(!(row.actor_refs??[]).includes(value)||!view.actors?.some(actor=>actor.id===value)))throw Error('이 행에서 확인된 화자·표정만 선택할 수 있습니다.');}
   else throw Error('지원하지 않는 대사 변경입니다.');
  }
 }
 return {state,view,group,entry:entryFor,
  selectGroup(id,{discard=false}={}){if(!variants.some(row=>row.id===id))throw Error('대사 묶음을 확인하세요.');if(id!==selected.group_id&&entryFor()?.changes.size&&!discard)throw Error('현재 묶음에 미반영 대사가 있습니다.');if(discard)entryFor()?.changes.clear();selected.group_id=id;entryFor();},
  selectRow(id){if(!(group()?.rows??[]).some(row=>dialogueRowId(row)===id))throw Error('선택한 묶음에 없는 대사입니다.');entryFor().row_id=id;},
  row(){const e=entryFor(),rows=group()?.rows??[];return rows.find(row=>dialogueRowId(row)===e?.row_id)??rows[0]??null;},
  editable:allowed,
  change(id,patch){const row=(group()?.rows??[]).find(row=>dialogueRowId(row)===id);if(!row)throw Error('현재 묶음의 대사를 선택하세요.');validatePatch(row,patch);const entry=entryFor(),next={...(entry.changes.get(id)??{}),...patch};if(Object.hasOwn(next,'body')&&next.body!==null&&next.body===currentBody(row))delete next.body;if(Object.keys(next).length)entry.changes.set(id,next);else entry.changes.delete(id);},
  patch(row){return entryFor()?.changes.get(dialogueRowId(row))??{};},
  preview(row){const patch=entryFor()?.changes.get(dialogueRowId(row))??{},body=Object.hasOwn(patch,'body')?(patch.body===null?originalBody(row):patch.body):currentBody(row),ref=Object.hasOwn(patch,'actor_ref')?patch.actor_ref:row.actor_ref;
   const restoring=Object.hasOwn(patch,'actor_ref')&&patch.actor_ref===null,actor=restoring?view.actors?.find(candidate=>candidate.source_pid===row.original_source_pid&&candidate.source_slot===row.original_source_slot):typeof ref==='string'?view.actors?.find(candidate=>candidate.id===ref):null,copy=structuredClone(row);setEditorDialogueBody(copy,body,actor?.speaker);return {row:copy,body,actor,restoringActor:restoring&&!actor};},
  payload(){const entry=entryFor(),g=group();if(!entry?.changes.size)throw Error('반영할 대사 변경이 없습니다.');const affected=g.affected_call_ids;if(!Array.isArray(affected)||!affected.includes(view.call.id))throw Error('공유 호출의 영향 범위를 확정할 수 없습니다.');if([...entry.changes.keys()].some(id=>!(g.rows??[]).some(row=>dialogueRowId(row)===id)))throw Error('미반영 대사의 원본 행이 바뀌어 반영하지 않았습니다.');const rows=[];for(const row of g.rows??[]){const patch=entry.changes.get(dialogueRowId(row));if(patch){validatePatch(row,patch);rows.push({row_id:dialogueRowId(row),...patch});}}return {operation:'update_dialogue',source_sha256:view.source_sha256,dlgev_sha256:view.dlgev_sha256,action_id:reference.action_id,call_offset:reference.call_offset,group_id:g.id,affected_call_ids:[...new Set(affected)],rows};},
  acknowledge(payload){const entry=entryFor(payload.group_id);for(const {row_id,...patch} of payload.rows){const current=entry.changes.get(row_id);if(!current)continue;for(const [key,value] of Object.entries(patch))if(Object.is(current[key],value))delete current[key];if(!Object.keys(current).length)entry.changes.delete(row_id);}},
  discard(){entryFor()?.changes.clear();},dirty(){return !!entryFor()?.changes.size;}
 };
}

export function dialoguePortrait(row,actor,media){
 const catalog=media?.getCatalog?.()??{},source=actor?{...row,origin:'source',source_pid:actor.source_pid,source_slot:actor.source_slot,character_id:null,cast:undefined}:row;
 const shown=sourceRowView(source,createSourceResolver(catalog)),expression=catalog.expressions?.find(item=>item.expression_id===shown?.expression_id&&item.character_id===shown?.character_id),asset=expression?.bust_asset_id??expression?.face_asset_id;
 const character=catalog.characters?.find(item=>item.character_id===shown?.character_id),pid=source?.source_pid;
 const menuName=character?koreanMenuName(character,character.name_ko):pid?koreanMenuName({pid},''):'화자 미확인';
 // Actor references are also populated for unedited rows. A slot-only expression change
 // keeps the scene's original form of address, just like the event dialogue writer.
 const manual=pid!==(row?.original_source_pid??row?.source_pid);
 return {shown,expression,asset_id:asset??null,url:asset?media?.assetURL?.(asset)??null:null,
   menuName,speaker:previewSpeaker(row,{catalogName:menuName,manual})};
}

// Thumbnail and large preview share the exact resolved character/slot, never a name match.
export function dialogueThumbnail(row,actor,media){
 const portrait=dialoguePortrait(row,actor,media),expression=portrait.expression;
 const face=expression?.face_asset_id,asset=face??expression?.bust_asset_id;
 return {...portrait,asset_id:asset??null,url:asset?media?.assetURL?.(asset)??null:null,fallback_url:face&&expression?.bust_asset_id?media?.assetURL?.(expression.bust_asset_id)??null:null,crop:!face&&!!asset?'bust-face':'face'};
}
const dialogueReason=reason=>({other_text_source:'이 호출은 다른 원문 자료를 사용합니다.',unknown_dialogue_command:'대사 명령이 확정되지 않았습니다.',dynamic_or_unconfirmed_arguments:'동적 인수로 대사 묶음을 확정할 수 없습니다.',embedded_call:'복합 명령 안의 호출은 원문을 보호합니다.',dynamic_shared_scope:'동적 호출 때문에 공유 영향을 확정할 수 없습니다.',unconfirmed_branch:'분기 구조가 확정되지 않았습니다.',stage_only:'대사 원본 자료가 연결되지 않았습니다.',no_supported_rows:'이 묶음에는 편집을 지원하는 행이 없습니다.',missing_group:'원본 대사 묶음을 찾지 못했습니다.'}[reason]??'원본과 연결 근거를 확인할 수 없어 해당 항목을 보호합니다.');

export function openEventDialogueEditor({ownerDocument=globalThis.document,reference,context,state={},onLoad,onApply,media={},isCurrent=()=>true,onClose=()=>{},opener}){
 if(state.active?.alive)return state.active;
 mountDialogWindows(ownerDocument);
 const dialog=ownerDocument.createElement('dialog');dialog.className='event-dialogue-window';dialog.setAttribute('aria-label','대사 묶음 편집');
 dialog.innerHTML='<h3>대사 묶음 편집</h3><div class="event-dialogue-body" data-dialogue-body><p>클릭한 호출의 대사 묶음을 확인하는 중입니다.</p></div><div class="event-dialogue-footer"><p data-dialogue-status role="status"></p><button data-dialogue-cancel data-switch="cancel">취소</button><button data-dialogue-apply disabled>반영</button></div>';
 dialog.studioWindowGeometry=state.windowGeometry??={};
 ownerDocument.body.append(dialog);let alive=true,session=null,loading=true,saving=false,guard=null,previewSerial=0,finishing=false;const requestedPortraits=new Set();
 state.openReference={...reference};const body=dialog.querySelector('[data-dialogue-body]'),applyButton=dialog.querySelector('[data-dialogue-apply]');
 const current=()=>alive&&isCurrent(),message=text=>{if(alive)dialog.querySelector('[data-dialogue-status]').textContent=text;};
 const rowActors=row=>(session?.view.actors??[]).filter(actor=>(row?.actor_refs??[]).includes(actor.id));
 const selectedActor=row=>{const patch=session.patch(row),id=Object.hasOwn(patch,'actor_ref')?patch.actor_ref:row.actor_ref;return id===null?session.view.actors?.find(actor=>actor.source_pid===row.original_source_pid&&actor.source_slot===row.original_source_slot):session.view.actors?.find(actor=>actor.id===id);};
 function remember(){const entry=session?.entry();if(entry){entry.listScroll=dialog.querySelector('[data-dialogue-list]')?.scrollTop??entry.listScroll;entry.contentScroll=body.scrollTop;entry.settingsScroll=dialog.querySelector('.event-dialogue-editor')?.scrollTop??entry.settingsScroll;}}
 function updateApply(){let allowed=!loading&&!saving&&current()&&session?.dirty();applyButton.title='';if(allowed){try{session.payload();}catch(error){allowed=false;applyButton.title=error.message;}}applyButton.disabled=!allowed;dialog.querySelector('[data-dialogue-cancel]').disabled=saving;}
 function finish({preserve=false,applied=false}={}){if(!alive)return;remember();alive=false;previewSerial++;finishing=true;guard?.close();guard?.remove();if(dialog.open)dialog.close();dialog.remove();if(state.active===handle)state.active=null;if(!preserve)state.openReference=null;onClose({preserve,applied});if(!preserve&&opener?.isConnected)opener.focus({preventScroll:true});}
 function confirm(title,text,accept,confirmLabel='확인'){
  if(guard?.open)return;guard=ownerDocument.createElement('dialog');guard.className='event-dialogue-guard';guard.setAttribute('aria-label',title);guard.innerHTML=`<h3>${escapeDialogue(title)}</h3><p>${escapeDialogue(text)}</p><button data-guard-cancel data-switch="cancel" autofocus>계속 편집</button><button data-guard-confirm>${escapeDialogue(confirmLabel)}</button>`;ownerDocument.body.append(guard);const active=guard;
  active.querySelector('[data-guard-cancel]').onclick=()=>active.close();active.querySelector('[data-guard-confirm]').onclick=()=>{active.close();if(current())void accept();};active.addEventListener('close',()=>{active.remove();if(guard===active)guard=null;const select=dialog.querySelector('[data-dialogue-group]');if(select&&session)select.value=session.group()?.id??'';});active.showModal();queueMicrotask(()=>{if(active.open)active.querySelector('[data-guard-cancel]')?.focus();});
 }
 function requestClose(){if(saving){message('대사 반영을 확인하는 중입니다.');return;}if(session?.dirty())confirm('미반영 대사를 버리고 닫을까요?','현재 묶음의 미반영 입력만 버립니다. 다른 카드와 묶음의 초안은 유지합니다.',()=>{session.discard();finish();},'변경 버리고 닫기');else finish();}
 async function apply(confirmed=false){
  if(!current()||saving)return;
  try{const payload=session.payload();if(payload.affected_call_ids.length>1&&!confirmed){confirm('공유 대사를 함께 반영할까요?',`이 묶음을 사용하는 ${payload.affected_call_ids.length}개 호출에 같은 변경이 반영됩니다.`,()=>apply(true),'공유 호출에 반영');return;}
   saving=true;updateApply();body.inert=true;message('대사 변경을 반영하는 중입니다.');await onApply(payload);session.acknowledge(payload);finish({applied:true});
  }catch(error){if(current())message(error.message);}finally{saving=false;if(alive){body.inert=false;updateApply();}}
 }
 function portraitFor(row,p){
  const actor=p.restoringActor?{source_pid:row.original_source_pid,source_slot:row.original_source_slot}:p.actor;
  return dialoguePortrait(row,actor,media);
 }
 function actorControls(row){
  const actors=rowActors(row),selected=selectedActor(row),pids=[...new Set(actors.map(actor=>actor.source_pid))],pid=selected?.source_pid??row.source_pid,can=session.editable(row,'actor'),query=session.entry().actorQuery??'';
  const choices=pids.map(id=>{
   const actor=selected?.source_pid===id?selected:actors.find(item=>item.source_pid===id);
   return {id,actor,label:dialoguePortrait(row,actor,media).menuName};
  });
  const speakers=choices.filter(item=>!query||item.id===pid||
   (item.label+' '+referenceSearchNames(item,item.actor.speaker??'')).toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return `<div class="event-dialogue-actor-controls"><label>화자 찾기<input data-dialogue-actor-query value="${escapeDialogue(query)}" ${can?'':'disabled'} placeholder="인물 이름 검색"></label><label>화자<select data-dialogue-speaker ${can?'':'disabled'}><option value="">원본 화자 유지</option>${speakers.map(item=>`<option value="${escapeDialogue(item.id)}" ${item.id===pid?'selected':''}>${escapeDialogue(item.label)}${choices.some(other=>other.id!==item.id&&other.label===item.label)?' · '+escapeDialogue(item.id):''}</option>`).join('')}</select></label><p>표정 선택</p><div class="expression-grid event-dialogue-expressions">${actors.filter(actor=>actor.source_pid===pid).map((actor,index)=>{const image=dialogueThumbnail(row,actor,media);return `<button data-dialogue-actor="${escapeDialogue(actor.id)}" aria-pressed="${selected?.id===actor.id}" title="원본 표정 슬롯 ${escapeDialogue(actor.source_slot)}" ${can?'':'disabled'}>${image.url?`<span class="event-dialogue-face-frame"><img data-portrait-crop="${image.crop}" data-portrait-fallback="${escapeDialogue(image.fallback_url??'')}" src="${escapeDialogue(image.url)}" alt="${escapeDialogue(image.menuName)} 표정 ${Number(actor.source_slot)+1}" loading="lazy"></span>`:'<span class="event-dialogue-image-missing">이미지 미확인</span>'}<span>${escapeDialogue(String(Number(actor.source_slot)+1).padStart(2,'0'))}</span></button>`;}).join('')||'<p>확인된 인물·표정 후보가 없습니다.</p>'}</div>${!can?'<p class="event-dialogue-warning">음성·특수 표시 또는 미확정 연결은 원본 화자·표정을 보호합니다.</p>':''}<button data-dialogue-reset-actor ${can?'':'disabled'}>원본 화자·표정</button></div>`;
 }
 function draw(){
  if(!current()||!session)return;remember();const group=session.group(),entry=session.entry(),row=session.row(),view=session.view;
  body.innerHTML=`<div class="event-dialogue-groupbar"><label>대사 묶음<select data-dialogue-group><option value="">묶음을 선택하세요</option>${view.variants.map(variant=>`<option value="${escapeDialogue(variant.id)}" ${group?.id===variant.id?'selected':''}>대사 묶음 ${escapeDialogue(variant.number)} · ${escapeDialogue(variant.branch==='direct'?'직접 호출':'원본 분기')} · ${(variant.rows??[]).length}행${variant.support==='editable'?'':' · 원문 보호'}</option>`).join('')}</select></label>${group?.affected_call_ids?.length>1?`<p class="event-dialogue-warning">공유 묶음 · ${group.affected_call_ids.length}개 호출에 영향을 줍니다.</p>`:''}</div>${view.call.support!=='editable'?`<p class="event-dialogue-warning">${escapeDialogue(dialogueReason(view.call.reason))}</p>`:''}${group&&group.support!=='editable'?`<p class="event-dialogue-warning">${escapeDialogue(dialogueReason(group.reason))}</p>`:''}${group?`<div class="event-dialogue-layout"><section class="event-dialogue-stage" aria-label="대사 미리보기와 목록">${row?`<div class="scene-preview event-dialogue-preview"><img class="cast-portrait cast-left" data-dialogue-portrait hidden alt="선택 화자 상반신"><p data-dialogue-image-state>초상 연결 확인 중</p><div class="dialogue-window"><div data-dialogue-preview-name></div><div data-dialogue-preview-text></div></div></div>`:""}<div class="event-dialogue-list" data-dialogue-list role="navigation" aria-label="선택 묶음의 대사 목록">${(group.rows??[]).map((item,index)=>`<button data-dialogue-row="${escapeDialogue(dialogueRowId(item))}" aria-pressed="${dialogueRowId(row??{})===dialogueRowId(item)}"><strong>${index+1}. ${escapeDialogue(portraitFor(item,session.preview(item)).speaker)}</strong><span data-dialogue-row-body>${escapeDialogue((session.preview(item).body??'').slice(0,110))}</span>${entry.changes.has(dialogueRowId(item))?'<small>미반영 입력</small>':''}</button>`).join('')||'<p>연결된 대사가 없습니다.</p>'}</div></section><section class="event-dialogue-editor" aria-label="대사 설정"><h3 class="event-dialogue-panel-title">대사 설정</h3>${row?`${actorControls(row)}<label>대사 본문<textarea data-dialogue-text ${session.editable(row,'body')?'':'readonly'}>${escapeDialogue(session.preview(row).body)}</textarea></label>${!session.editable(row,'body')?'<p class="event-dialogue-warning">이 행은 본문 편집을 지원하지 않아 원문을 보호합니다.</p>':''}<button data-dialogue-reset-body ${session.editable(row,'body')?'':'disabled'}>원문 본문</button><details><summary>원문·분기·공유 연결 상세</summary><pre>${escapeDialogue(row.original_text)}</pre><p>행 ${escapeDialogue(dialogueRowId(row))}</p><p>표시 방식 ${escapeDialogue(row.source_fd_mode)}</p><pre>${escapeDialogue(JSON.stringify(row.branch_path??[],null,2))}</pre><p>${escapeDialogue((group.affected_call_ids??[]).join('\n'))}</p></details>`:'<p>대사를 선택하세요.</p>'}</section></div>`:'<p>클릭한 호출에 연결된 묶음을 선택하세요. 미확정 후보는 편집할 수 없습니다.</p>'}`;
  bind();if(entry){body.scrollTop=entry.contentScroll;const list=dialog.querySelector('[data-dialogue-list]');if(list)list.scrollTop=entry.listScroll;const settings=dialog.querySelector('.event-dialogue-editor');if(settings)settings.scrollTop=entry.settingsScroll??0;}updateApply();void preview();
 }
 async function preview(){
  const row=session?.row();if(!current()||!row)return;const serial=++previewSerial,groupId=session.group()?.id,rowId=dialogueRowId(row),p=session.preview(row);
  const render=()=>{if(!current()||serial!==previewSerial||session.group()?.id!==groupId||dialogueRowId(session.row()??{})!==rowId)return;const image=portraitFor(row,p),name=dialog.querySelector('[data-dialogue-preview-name]'),text=dialog.querySelector('[data-dialogue-preview-text]'),img=dialog.querySelector('[data-dialogue-portrait]'),missing=dialog.querySelector('[data-dialogue-image-state]');if(!img)return;name.textContent=image.speaker;text.textContent=p.body;img.hidden=!image.url||p.restoringActor;missing.hidden=isSubtitle(row)||!img.hidden;missing.textContent=p.restoringActor?'원본 화자 연결을 반영 후 확인합니다.':'초상 이미지 미확인 · 대사 원본은 유지됩니다.';if(image.url&&!p.restoringActor){img.src=image.url;img.alt=image.speaker+' 상반신';img.onerror=()=>{if(current()&&serial===previewSerial){img.hidden=true;missing.hidden=false;missing.textContent='초상 이미지를 읽지 못했습니다.';}};}return image;};
  const image=render(),query={pid:p.actor?.source_pid??row.source_pid,slot:p.actor?.source_slot??row.source_slot},key=JSON.stringify(query);if(image&&!isSubtitle(row)&&!image.asset_id&&media.preparePortrait&&!p.restoringActor&&query.pid&&Number.isInteger(query.slot)&&!requestedPortraits.has(key)){requestedPortraits.add(key);try{await media.preparePortrait(query);if(current()&&session.row()){const visible=session.row(),active=session.preview(visible);if(!active.restoringActor&&JSON.stringify({pid:active.actor?.source_pid??visible.source_pid,slot:active.actor?.source_slot??visible.source_slot})===key)void preview();}}catch(error){if(current()&&serial===previewSerial)message('초상 확인 실패: '+error.message);}}
 }
 function bind(){
  dialog.querySelectorAll('.event-dialogue-face-frame img').forEach(img=>{img.onerror=()=>{const fallback=img.dataset.portraitFallback;if(fallback){img.dataset.portraitFallback='';img.dataset.portraitCrop='bust-face';img.src=fallback;}else{const missing=ownerDocument.createElement('span');missing.className='event-dialogue-image-missing';missing.textContent='이미지 미확인';img.parentElement.replaceChildren(missing);}};});
  dialog.querySelector('[data-dialogue-group]').onchange=e=>{const id=e.target.value;if(!id){draw();return;}try{session.selectGroup(id);draw();}catch(error){confirm('현재 묶음의 미반영 입력을 버릴까요?',error.message,()=>{session.selectGroup(id,{discard:true});draw();},'버리고 묶음 이동');}};
  dialog.querySelectorAll('[data-dialogue-row]').forEach(button=>button.onclick=()=>{session.selectRow(button.dataset.dialogueRow);draw();});
  const textarea=dialog.querySelector('[data-dialogue-text]');if(textarea)textarea.oninput=()=>{try{session.change(dialogueRowId(session.row()),{body:textarea.value});updateApply();const selected=dialog.querySelector('[data-dialogue-row][aria-pressed=true] [data-dialogue-row-body]');if(selected)selected.textContent=textarea.value.slice(0,110);void preview();message('미반영 대사 입력 · 반영 버튼으로 작업본에 적용합니다.');}catch(error){message(error.message);}};
  const query=dialog.querySelector('[data-dialogue-actor-query]');if(query)query.oninput=()=>{session.entry().actorQuery=query.value;const selection=query.selectionStart;draw();const input=dialog.querySelector('[data-dialogue-actor-query]');input.focus({preventScroll:true});input.setSelectionRange(selection,selection);};
  const speaker=dialog.querySelector('[data-dialogue-speaker]');if(speaker)speaker.onchange=()=>{try{const row=session.row(),actor=rowActors(row).find(item=>item.source_pid===speaker.value);session.change(dialogueRowId(row),{actor_ref:actor?.id??null});draw();}catch(error){message(error.message);}};
  dialog.querySelectorAll('[data-dialogue-actor]').forEach(button=>button.onclick=()=>{try{session.change(dialogueRowId(session.row()),{actor_ref:button.dataset.dialogueActor});draw();}catch(error){message(error.message);}});
  dialog.querySelector('[data-dialogue-reset-body]')?.addEventListener('click',()=>{try{session.change(dialogueRowId(session.row()),{body:null});draw();}catch(error){message(error.message);}});
  dialog.querySelector('[data-dialogue-reset-actor]')?.addEventListener('click',()=>{try{session.change(dialogueRowId(session.row()),{actor_ref:null});draw();}catch(error){message(error.message);}});
  dialog.querySelector('[data-dialogue-list]')?.addEventListener('scroll',remember);body.onscroll=remember;
 }
 dialog.querySelector('[data-dialogue-cancel]').onclick=requestClose;applyButton.onclick=()=>void apply();dialog.addEventListener('cancel',event=>{event.preventDefault();requestClose();});dialog.addEventListener('close',()=>{if(!finishing)finish({preserve:true});});
 const handle={get alive(){return alive;},dialog,close:requestClose,dispose:()=>finish({preserve:true}),getPendingInputs:()=>pendingDialogueInputs(state)};state.active=handle;dialog.showModal();
 handle.ready=(async()=>{try{const view=await onLoad({action_id:reference.action_id,call_offset:reference.call_offset});if(!current())return null;session=createDialogueSession({view,reference,context,state});loading=false;draw();queueMicrotask(()=>{if(current())dialog.querySelector('[data-dialogue-text]')?.focus({preventScroll:true});});return session;}catch(error){if(current()){loading=false;body.innerHTML=`<p class="event-dialogue-warning">${escapeDialogue(error.message)}</p>`;message('대사 연결을 확인하지 못해 편집을 열지 않았습니다.');updateApply();}return null;}})();
 return handle;
}
