import {koreanMenuName,koreanMenuText} from '../menu-korean-labels.mjs';
import {NEW_TRIGGER,isNewTrigger,getAuthorDraft,newAuthorDraft,editAuthorDraft,validateAuthorDraft,authorConditionMarkup,authorActionMarkup} from './event_trigger_authoring.mjs';
import {openEventDialogueEditor,pendingDialogueInputs} from './event_trigger_dialogue.mjs';
import {openSceneMapPicker,scenePickSignature,scenePickEnvelope} from './event_trigger_scene_picker.mjs';
import {validateSceneAction} from './event_trigger_scene_templates.mjs';
import {openTriggerActionPicker} from './event_trigger_action_picker.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const modes={immediate:'즉시 실행',reserve:'시작 예약',reserved_start:'예약 확인 후 실행',callback:'콜백',direct:'직접 실행',mission_hook:'미션 검사',authored:'사용자 지정'};
const hooks={EventCheck_MapStart:'전투맵 시작',EventCheck_PPStart:'아군 페이즈 시작',EventCheck_EPStart:'적군 페이즈 시작',EventCheck_ActionEnd:'행동 종료',EventCheck_BomBefore:'폭발 직전'};
export function triggerName(route,index=0){
 if(route.origin==='added')return route.label??'새 트리거';
 if(route.name)return koreanMenuText(route.name,'원본 트리거 '+(index+1));
 const number=String(route.body_id??route.target_body_id??'').match(/(?:^|:)event_(\d+)$/)?.[1];
 const mode={immediate:'즉시 시작',reserve:'시작 예약',reserved_start:'예약 확인',callback:'호출',direct:'직접 실행',mission_hook:'시점 행동'}[route.kind]??'원본 경로';
 return `${number!=null?'이벤트 '+Number(number):'트리거 '+(index+1)} · ${mode}`;
}
export const eventDocumentKey=context=>JSON.stringify([context.document_id??context.project_id,context.project_id,context.mission_id,context.part,context.protagonist,context.source_sha256]);
export const pendingEventInputs=state=>[...(state.documents??new Map())].flatMap(([document_key,local])=>[...[...local.drafts].map(([field_id,value])=>({document_key,field_id,value})),...[...(local.authored??new Map())].map(([trigger_id,value])=>{const scene_pick=scenePickEnvelope(local.scenePicks?.get(trigger_id),value.actions,local.scenePickerToken,local.scene);return {document_key,trigger_id,value:structuredClone(value),...(scene_pick?{scene_pick}:{})};}),...[...(local.notTooLateDraft??[])].map(([id,text])=>({document_key,id,text})),...pendingDialogueInputs(local.dialogueUI).map(value=>({document_key,...value}))]);
export function eventFields(view){return [...(view.conditions??[]),...(view.actions??[])].flatMap(row=>(row.fields??[]).map(field=>({...field,support:field.support??row.support})));}
const sceneIds=scene=>[...new Set([...(scene?.route_ids??[]),...(scene?.trigger_ids??[])])];
function rememberScene(local){if(local.scene!=null){local.scenes??=new Map();local.scenes.set(local.scene,{route:local.route,query:local.query,scroll:local.scroll});}}
function changeScene(local,id){if(local.scene===id)return;rememberScene(local);const saved=local.scenes?.get(id);Object.assign(local,{scene:id,route:saved?.route??null,query:saved?.query??'',scroll:saved?.scroll??0});}
export function parseEventField(field,value){
 if(field.support!=='editable')throw Error('원본 보호 항목은 편집할 수 없습니다.');
 if(field.kind==='integer'){
  if(!/^-?\d+$/.test(String(value).trim()))throw Error('정수를 입력하세요.');
  const number=Number(value);if(!Number.isSafeInteger(number)||field.minimum!=null&&number<field.minimum||field.maximum!=null&&number>field.maximum)throw Error('입력 가능한 범위를 확인하세요.');return number;
 }
 if(field.kind==='choice'){const choice=(field.choices??[]).find(row=>String(typeof row==='object'?row.value:row)===String(value));if(choice===undefined)throw Error('확인된 후보를 선택하세요.');return typeof choice==='object'?choice.value:choice;}
 throw Error('입력 형식이 확인되지 않았습니다.');
}
export function createEventSession({view,context,state={},onEdit,isCurrent=()=>true}){
 if(context.mission_id!==view.mission_id||context.source_sha256!=null&&context.source_sha256!==view.source_sha256)throw Error('현재 문서와 이벤트 원본 연결이 다릅니다.');
 const key=eventDocumentKey({...context,source_sha256:view.source_sha256});
 state.documents??=new Map();if(!state.documents.has(key))state.documents.set(key,{drafts:new Map(),route:null,query:'',scroll:0});
 const local=state.documents.get(key),fields=eventFields(view),token={};state.active=token;state.activeKey=key;let disposed=false,busy=false;
 const current=()=>!disposed&&state.active===token&&isCurrent();
 local.scenePickerToken=view.authoring?.scene_picker?.token;
 const routes=[...(view.routes??[]),...(view.trigger_cards??[]).filter(row=>row.origin==='added')];
 const scenes=view.scenes,requestedScene=context.scene_id??view.selection?.scene_id;
 if(Array.isArray(scenes))changeScene(local,scenes.some(row=>row.id===requestedScene)?requestedScene:scenes.some(row=>row.id===local.scene)?local.scene:scenes[0]?.id??null);
 const inScene=id=>!Array.isArray(scenes)||sceneIds(scenes.find(row=>row.id===local.scene)).includes(id)||local.authoredScenes?.get(id)===local.scene;
 const requested=view.selection?.candidate_route_ids;
 const candidates=(Array.isArray(requested)?routes.filter(row=>requested.includes(row.id)):routes).filter(row=>inScene(row.id));
 if(candidates.some(row=>row.id===view.selection?.route_id))local.route=view.selection.route_id;
 else if(!local.authored?.has(local.route)&&!routes.some(row=>row.id===local.route&&row.origin==='added'&&inScene(row.id))&&!candidates.some(row=>row.id===local.route))local.route=candidates.length===1?candidates[0].id:null;
 if(local.route&&!inScene(local.route))local.route=null;
 if(local.pendingCreated&&routes.some(row=>row.id===local.pendingCreated.id)){local.lastCreatedId=local.pendingCreated.id;if(inScene(local.pendingCreated.id)){if(local.pendingCreated.allowSelect&&local.scene===local.pendingCreated.scene)local.route=local.pendingCreated.id;local.creationNotice='저장한 트리거를 이 구간 목록에서 찾을 수 있습니다.';}else local.creationNotice='저장한 트리거는 다른 구간 목록에 있습니다. 씬 연결 미확정도 확인하세요.';delete local.pendingCreated;}
 async function send(payload){if(!current())throw Error('이전 문서의 입력은 반영하지 않았습니다.');if(busy)throw Error('변경을 반영하는 중입니다.');busy=true;try{return await onEdit(payload);}finally{busy=false;}}
 const allowedField=(id,triggerId=local.route)=>{if(!view.trigger_cards)return true;const card=view.trigger_cards.find(row=>row.id===triggerId);return card?.origin==='source'&&card.editable_field_ids?.includes(id);};
 return {local,current,select(id){if(current()&&inScene(id)&&(routes.some(row=>row.id===id)||local.authored?.has(id)))local.route=id;},
  async prepareNotTooLate(){
   const answer=await send({source_sha256:view.source_sha256,operation:'prepare_not_too_late_event'});
   if(state.activeKey===key&&answer?.trigger_id)local.pendingCreated={id:answer.trigger_id,scene:local.scene,allowSelect:false};
  },
  async applyNotTooLate(){const pending=local.notTooLateDraft,rows=[...(pending??[])].map(([id,text])=>({id,text}));if(!rows.length)return;
   await send({source_sha256:view.source_sha256,operation:'update_not_too_late_event',rows});
   if(state.activeKey===key)for(const {id,text} of rows)if(pending.get(id)===text)pending.delete(id);
  },
  findCreated(){if(!current()||!local.lastCreatedId)return false;const scene=scenes?.find(row=>row.id===local.scene&&sceneIds(row).includes(local.lastCreatedId))??scenes?.find(row=>sceneIds(row).includes(local.lastCreatedId));if(!scene)return false;changeScene(local,scene.id);local.route=local.lastCreatedId;local.query='';local.expanded??=new Map();if(!local.expanded.has(scene.id))local.expanded.set(scene.id,new Set());local.expanded.get(scene.id).add(local.route);return true;},
  selectScene(id){if(!current()||!scenes?.some(row=>row.id===id))return false;changeScene(local,id);if(!inScene(local.route))local.route=null;return true;},
  toggleTrigger(id){if(!current()||!inScene(id))return;local.expanded??=new Map();const key=local.scene??'@unscoped';if(!local.expanded.has(key))local.expanded.set(key,new Set());const open=local.expanded.get(key);if(open.has(id))open.delete(id);else open.add(id);local.route=id;},
  newTrigger(){if(!current())return;local.authored??=new Map();local.authoredScenes??=new Map();const id=local.scene==null?NEW_TRIGGER:NEW_TRIGGER+':'+local.scene;if(!local.authored.has(id)){local.authored.set(id,newAuthorDraft(view));local.authoredScenes.set(id,local.scene);}local.route=id;local.expanded??=new Map();const key=local.scene??'@unscoped';if(!local.expanded.has(key))local.expanded.set(key,new Set());local.expanded.get(key).add(id);},
  editTrigger(change,id=local.route){if(!current())return;const draft=getAuthorDraft(local,view,id);if(!draft)throw Error('작성할 트리거를 선택하세요.');const next=editAuthorDraft(draft,change,view.authoring),records=local.scenePicks?.get(id);if(records){const path=change.path??[];if(path[0]==='hook')records.clear();else if(path[0]==='actions'&&path.length===2&&['up','down','remove'].includes(change.operation)){const index=path[1],other=index+(change.operation==='up'?-1:1),shifted=new Map();for(const [i,row] of records){if(change.operation==='remove'){if(i!==index)shifted.set(i>index?i-1:i,row);}else shifted.set(i===index?other:i===other?index:i,row);}local.scenePicks.set(id,shifted);}for(const [i,row] of local.scenePicks.get(id))if(row.signature!==scenePickSignature(next.actions[i]))local.scenePicks.get(id).delete(i);}local.authored??=new Map();local.authored.set(id,next);},
  chooseSceneAction(index,params,pickToken,id=local.route){if(!current()||!pickToken||pickToken!==view.authoring?.scene_picker?.token)throw Error('지도 선택 근거가 바뀌었습니다. 다시 선택하세요.');const draft=getAuthorDraft(local,view,id),action=draft?.actions?.[index];if(action?.kind!=='scene_template')throw Error('연출 수행문을 확인하세요.');const nextAction=validateSceneAction({...action,params},view.authoring);const next=editAuthorDraft(draft,{operation:'set',path:['actions',index,'params'],value:nextAction.params},view.authoring);local.authored??=new Map();local.authored.set(id,next);local.scenePicks??=new Map();if(!local.scenePicks.has(id))local.scenePicks.set(id,new Map());local.scenePicks.get(id).set(index,{token:pickToken,signature:scenePickSignature(nextAction),scene_id:local.scene});},
  async saveTrigger({confirmed=false,trigger_id:requestedId}={}){
   const id=requestedId??local.route,scene=local.scene,draft=getAuthorDraft(local,view,id);
   if(draft){const trigger=validateAuthorDraft(draft,view.authoring),snapshot=JSON.stringify(draft),scene_pick=scenePickEnvelope(local.scenePicks?.get(id),trigger.actions,view.authoring?.scene_picker?.token,local.scene),answer=await send({source_sha256:view.source_sha256,operation:'upsert_trigger',...(!isNewTrigger(id)?{trigger_id:id}:{}),trigger,...(scene_pick?{scene_pick}:{})});if(state.activeKey===key&&JSON.stringify(local.authored?.get(id))===snapshot){local.authored.delete(id);local.scenePicks?.delete(id);if(isNewTrigger(id)){const allowSelect=local.route===id&&local.scene===scene;if(allowSelect)local.route=null;if(answer?.trigger_id)local.pendingCreated={id:answer.trigger_id,scene,allowSelect};}}return {applied:true};}
   const relevant=fields.filter(field=>allowedField(field.id,id)&&(view.trigger_cards||(field.affected_route_ids??[]).includes(id))&&local.drafts.has(field.id));
   const unique=[...new Map(relevant.map(field=>[field.id,field])).values()];if(!unique.length)throw Error('이 트리거에 반영할 변경값이 없습니다.');
   const values=unique.map(field=>({field_id:field.id,value:parseEventField(field,local.drafts.get(field.id)),...(field.affected_route_ids?.length?{affected_route_ids:field.affected_route_ids}:{})}));
   const affected=[...new Set(values.flatMap(field=>field.affected_route_ids??[]))];if(affected.some(route=>route!==id)&&!confirmed)return {confirmation:affected};
   const raw=new Map(unique.map(field=>[field.id,local.drafts.get(field.id)]));await send({source_sha256:view.source_sha256,operation:'update_source',trigger_id:id,fields:values});if(state.activeKey===key)for(const [field,value] of raw)if(local.drafts.get(field)===value)local.drafts.delete(field);return {applied:true};
  },
  async deleteTrigger(id=local.route){if(!view.trigger_cards?.some(row=>row.id===id&&row.origin==='added'))throw Error('저장된 사용자 트리거만 삭제할 수 있습니다.');await send({source_sha256:view.source_sha256,operation:'delete_trigger',trigger_id:id});if(state.activeKey===key){local.authored?.delete(id);if(local.route===id)local.route=null;}},
  input(id,value,triggerId=local.route){if(current()&&allowedField(id,triggerId)&&fields.some(row=>row.id===id))local.drafts.set(id,value);},
  async apply(id,{restore=false,confirmed=false,trigger_id:triggerId=local.route}={}){
   if(!current())throw Error('이전 문서의 입력은 반영하지 않았습니다.');if(busy)throw Error('변경을 반영하는 중입니다.');
   const field=fields.find(row=>row.id===id);if(!field||field.support!=='editable'||!allowedField(id,triggerId))throw Error('편집 가능한 원본 필드를 선택하세요.');
   const affected=[...new Set(field.affected_route_ids??[])];if(affected.length>1&&!confirmed)return {confirmation:affected};
   const raw=local.drafts.get(id),value=restore?null:parseEventField(field,raw??field.value);
   const payload={source_sha256:view.source_sha256,field_id:id,value,...(affected.length?{affected_route_ids:affected}:{})};
   await send(payload);
   if(state.activeKey===key&&local.drafts.get(id)===raw)local.drafts.delete(id);
   return {applied:true};
  },dispose(){rememberScene(local);disposed=true;}};
}
function fieldMarkup(field,local){
 const value=local.drafts.get(field.id)??field.value,enabled=field.support==='editable'&&['integer','choice'].includes(field.kind);
 const input=field.kind==='choice'?`<select data-field="${esc(field.id)}" ${enabled?'':'disabled'}>${(field.choices??[]).map(row=>{const v=typeof row==='object'?row.value:row,label=typeof row==='object'?row.label??v:({original:'원본 순서',swapped:'인접 등장 순서 교환','<':'미만','<=':'이하','==':'같음','~=':'다름','>=':'이상','>':'초과'}[row]??row);return `<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(koreanMenuText(label,'한국어 선택명 미연결'))}</option>`;}).join('')}</select>`:`<input data-field="${esc(field.id)}" type="text" inputmode="numeric" value="${esc(value)}" ${enabled?'':'disabled'}>`;
 return `<div class="event-trigger-field"><label>${esc(koreanMenuText(field.label??'편집값','한국어 필드명 미연결'))}${input}</label><span>${local.drafts.has(field.id)?'미저장 입력':''}</span><div class="event-trigger-field-actions"><button data-apply="${esc(field.id)}" ${enabled?'':'disabled'}>반영</button><button data-restore="${esc(field.id)}" ${enabled?'':'disabled'}>원복</button></div></div>`;
}
export function conditionTreeMarkup(tree,depth=0){
 if(!tree||depth>20)return '<p>조건 구조 미확인 · 원문 보호</p>';
 const label={AND:'모두 만족',OR:'하나 이상 만족',NOT:'다음 조건의 부정'}[tree.kind];
 return label?`<fieldset><legend>${label}</legend>${(tree.children??[]).map(child=>conditionTreeMarkup(child,depth+1)).join('')}</fieldset>`:`<p>${esc(tree.label??tree.raw??'조건 의미 미확인')} ${tree.label?'':'· 원문 조건'}</p>`;
}
const displayEventLabel=row=>/^SC_[A-Z0-9_]+/.test(row.label??'')?(row.tree?'원문 조건 · 의미 미확인':'원문 수행문 · 의미 미확인'):koreanMenuText(row.label??'원본 항목','한국어 항목명 미연결');
function sourceRow(row,local,allowed=null){return `<article class="event-trigger-row"><strong>${esc(displayEventLabel(row))}</strong><small>${esc(row.support==='editable'?'편집 가능':row.support==='protected'?'원문 보호':'자료 미확인')}</small>${(row.fields??[]).map(field=>fieldMarkup({...field,support:allowed&&!allowed.has(field.id)?'protected':field.support??row.support},local)).join('')}<details><summary>원문·연결 근거</summary><p>${esc(row.label)}</p><pre>${esc(row.raw)}</pre>${row.tree?conditionTreeMarkup(row.tree):''}<p>${esc(row.reason??row.message??'')}</p></details></article>`;}
const appearanceKey=a=>JSON.stringify([a.wave_id,a.action_id,a.call_offset,a.branch_path,a.table_ref]);
export function placementNavigation(appearance,route_id,unit){
 if(!appearance?.wave_id)return null;
 return {appearance:structuredClone(appearance),options:{route_id,...((appearance.unit_ids??[]).includes(unit)?{unit_instance_id:unit}:{})}};
}
export const eventAppearances=(view,local,routeId)=>(view.appearances??[]).filter(row=>row.route_ids?.includes(routeId)&&(!view.scenes||row.scene_ids?.includes(local.scene)));
export function dialogueCallHasPendingFields(view,local,call){
 const action=view.actions?.find(row=>row.id===call?.action_id);if(!action)return false;
 const pending=id=>{if(!local.drafts.has(id))return false;const field=action.fields?.find(row=>row.id===id);return !field||String(local.drafts.get(id))!==String(field.value);};
 if(Array.isArray(call.group_field_ids))return call.group_field_ids.some(pending);
 // Current service exposes this selector only for one literal, standalone SC_MESS_B.
 // Its producer field label is a semantic tag here; unrelated fields never block the popup.
 if(call.command!=='SC_MESS_B'||action.source_offset!==call.call_offset||action.calls?.filter(row=>row.name.startsWith('SC_MESS')).length!==1)return false;
 return (action.fields??[]).some(field=>field.kind==='choice'&&field.label==='연결된 맵 대사 묶음'&&pending(field.id));
}
export function placementLinkMarkup(a,index,local){
 const selected=local.placementUnits?.get(appearanceKey(a));
 return `<div><button data-appearance="${index}" ${a.wave_id?'':'disabled'}>${esc(a.label??a.table_ref)} · ${esc(a.wave_id??'구간 연결 미확인')} · 호출 ${esc(a.call_offset)}</button>${!a.wave_id?`<p>${esc(a.reason??'원본 배치 구간이 확인되지 않아 이동할 수 없습니다.')}</p>`:''}${a.wave_id&&(a.unit_ids??[]).length?`<label>편성 행 선택<select data-formation="${index}"><option value="">구간만 이동</option>${a.unit_ids.map(id=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(id)}</option>`).join('')}</select></label>`:''}</div>`;
}
function eventTriggerCardMarkup(view,local,routes,route){
 if(route.kind==='not_too_late')return notTooLateMarkup(route,local,routes.indexOf(route));
 const body=(view.bodies??[]).find(row=>row.id===route.body_id),draft=route.origin==='added'?getAuthorDraft(local,view,route.id):null;
 const sourceCard=view.trigger_cards?.find(row=>row.id===route?.id&&row.origin==='source');
 const allowed=sourceCard?new Set(sourceCard.editable_field_ids??[]):null;
 const shared=body?routes.filter(row=>row.body_id===body.id):[];
 const execution=body?.ordered_action_ids??(route?.action_id?[route.action_id]:[]);
 const actions=new Map((view.actions??[]).map(row=>[row.id,row]));
 const renderActions=(ids,seen=new Set())=>`<ol>${(ids??[]).map(id=>{
  const row=actions.get(id);if(!row)return `<li>행동 연결 미확인 · ${esc(id)}</li>`;if(seen.has(id))return '<li>반복 참조 · 원문 보호</li>';const next=new Set([...seen,id]);
  const dialogueButtons=(view.dialogue_calls??[]).map((call,index)=>({call,index})).filter(item=>item.call.action_id===row.id).map(({call,index})=>`<button class="event-trigger-dialogue-button" data-dialogue-call="${index}" aria-label="대사 편집하기 · ${index+1}번째 호출">대사 편집하기${call.support==='editable'?'':' · 원문 보기'}</button>`).join('');
  return `<li><div class="event-trigger-action-line"><details class="event-trigger-action" data-action-details="${esc(row.id)}" ${local.openActions?.has(row.id)?'open':''}><summary>${esc(displayEventLabel(row))} · ${esc(row.support==='editable'?'편집 가능':row.support==='protected'?'원문 보호':'미확인')}</summary>${sourceRow(row,local,allowed)}${(row.branches??[]).map(branch=>{
   const condition=(view.conditions??[]).find(c=>c.id===branch.condition_id);
   const excluded=(branch.excluded_condition_ids??[]).map(id=>(view.conditions??[]).find(c=>c.id===id)?.label??id);
   return `<section><h4>${esc(branch.label??(branch.condition_id?'조건 분기':'그 외 분기'))}</h4>${excluded.length?`<p>앞선 조건 불성립: ${excluded.map(esc).join(' 그리고 ')}</p>`:''}${condition?sourceRow(condition,local,allowed):branch.condition_id?'<p>조건 연결 미확인</p>':''}${renderActions(branch.ordered_action_ids,next)}</section>`;
  }).join('')}</details>${dialogueButtons?`<div class="event-trigger-dialogue-buttons">${dialogueButtons}</div>`:''}</div></li>`;
 }).join('')}</ol>`;
 const reservation=`<p>이벤트 시작 예약 · ${esc(route?.target_body_id)}</p>${route?.action_id?renderActions([route.action_id]):'<p>예약 명령 연결 미확인</p>'}`;
 const name=route?triggerName(route,routes.indexOf(route)):'';
 const sourceCondition=node=>node?.kind==='source'?sourceRow((view.conditions??[]).find(c=>c.id===node.condition_id)??{label:'조건 연결 미확인'},local,allowed):node?.kind==='not'?`<fieldset><legend>다음 조건의 부정 · 앞선 분기 불성립</legend>${sourceCondition(node.child)}</fieldset>`:['all','any'].includes(node?.kind)?`<fieldset><legend>${node.kind==='all'?'모두 만족':'하나 이상 만족'}</legend>${node.children.map(sourceCondition).join('')}</fieldset>`:'<p>조건 구조 미확인</p>';
 const conditionRows=draft?authorConditionMarkup(draft,view.authoring):sourceCard?.condition_tree?sourceCondition(sourceCard.condition_tree):(route?.condition_ids??[]).map(id=>{const row=(view.conditions??[]).find(c=>c.id===id);return row?sourceRow(row,local,allowed):'<p>조건 연결 미확인</p>';}).join('');
 const scenes=view.scenes??[],scene=scenes.find(row=>row.id===local.scene);
 const sharedScenes=id=>scenes.filter(row=>sceneIds(row).includes(id)).length;
 const open=local.expanded?.get(local.scene??'@unscoped')?.has(route.id)??false,control='event-trigger-content-'+routes.indexOf(route);
 return `<article class="event-trigger-card ${local.route===route.id?'active':''}" data-trigger-id="${esc(route.id)}">
     <button class="event-trigger-card-heading" data-toggle-trigger="${esc(route.id)}" aria-expanded="${open}" aria-controls="${control}"><span class="event-trigger-heading-title">${esc(name)}${sharedScenes(route.id)>1?' · 공유':''}</span><span>발동 시점 · ${esc(hooks[route.hook]??view.authoring?.hooks?.find(row=>row.id===route.hook)?.label??'원본 검사 시점')}</span><span class="event-trigger-expand-mark">${open?'▾ 접기':'▸ 펼치기'}</span></button>
     <div id="${control}" class="event-trigger-card-content" ${open?'':'hidden'}>${open?`
     <div class="event-trigger-timing"><p class="event-trigger-current-scene">현재 구간 · ${esc(scene?.label??'구간 연결 대기')}${route&&sharedScenes(route.id)>1?' · 여러 구간 공유':''}</p><h3>${esc(name)}</h3>${draft?`<label>발동 시점<select data-author-input="[&quot;hook&quot;]">${view.authoring.hooks.map(h=>`<option value="${esc(h.id)}" ${h.id===draft.hook?'selected':''}>${esc(h.label)}</option>`).join('')}</select></label>`:`<p><b>발동 시점</b> · ${esc(hooks[route.hook]??'원본 검사 시점')}</p>`}<p>${esc(modes[route.kind]??'호출 방식 미확인')}${route.returns?' · 현재 검사 함수 종료':''} · ${shared.length>1?'공유 본문 '+shared.length+'개 경로':'독립 경로'}</p>${route.kind==='reserve'?'<p>시작을 예약합니다. 이 시점에 대상 본문은 실행하지 않습니다.</p>':''}</div>
     ${route.draft_selection_scene_ids?.includes(local.scene)?'<p class="event-trigger-editor-reference">검증된 선택 위치의 편집용 씬 참조입니다. 실제 실행 연결·출력 가능 여부와는 구분됩니다.</p>':''}
     <div class="event-trigger-stack">
      <section class="event-trigger-conditions" aria-label="자연어 조건"><div class="event-trigger-section-heading"><h3>조건문</h3><span>아래 조건이 충족되면</span></div>${conditionRows||'<p>추가 조건 없음</p>'}</section>
      <section class="event-trigger-execution" aria-label="순서 있는 행동"><div class="event-trigger-section-heading"><h3>충족 시 수행문</h3><span>번호 순서로 수행</span></div>${draft?authorActionMarkup(draft,view.authoring,{advanced:local.sceneAdvanced?.get(route.id),statuses:route.scene_action_statuses??[],savedActions:draft.hook===route.hook?route.actions??[]:[],picked:new Set(scenePickEnvelope(local.scenePicks?.get(route.id),draft.actions,view.authoring?.scene_picker?.token,local.scene)?.action_indices??[])}):route.kind==='reserve'?reservation:execution.length?renderActions(execution):'<p>실행 본문 연결 미확인</p>'}${draft?.actions.length>1?'<small>예약 요청 순서와 실제 장면 실행 순서는 다를 수 있으며 서버의 장면 검증을 따릅니다.</small>':''}</section>
     </div>
     <div class="event-trigger-savebar"><button data-save-trigger>트리거 반영</button>${route.origin==='added'?isNewTrigger(route.id)?'<button data-discard-trigger>작성 취소</button>':'<button data-delete-trigger>트리거 삭제</button>':''}</div>
     <details class="event-trigger-capabilities"><summary>조건·수행문 편집 범위</summary><p>${draft?'턴·격추 수 조건을 묶거나 부정하고, 기존 이벤트 시작 예약과 제공된 연출 템플릿 초안을 추가·편집·삭제할 수 있습니다. 미검증 연출의 초안 저장은 가능하며 내보내기·게임 적용은 장면 검증 전까지 잠깁니다.':'원본 조건 값과 확인된 인접 등장 순서를 편집하고 한 번에 반영합니다. 원본의 조건 그룹 구조와 임의 수행문 추가는 보호합니다.'} 본문 실행과 예약은 구분되며 새로운 게임 이벤트 번호를 만들지 않습니다.</p></details>
     <details class="event-trigger-links"><summary>02 배치 연결</summary>${eventAppearances(view,local,route.id).map((a,index)=>placementLinkMarkup(a,index,local)).join('')||'<p>연결된 배치 없음</p>'}</details>
     <details class="event-trigger-source"><summary>원본 ID·공유 경로 상세</summary><dl><dt>미션</dt><dd>${esc(view.mission_id)}</dd><dt>발동 경로</dt><dd>${esc(route.id)}</dd><dt>검사 함수</dt><dd>${esc(route.hook)}</dd><dt>본문</dt><dd>${esc(route.body_id??route.target_body_id??'직접 명령')}</dd></dl>${shared.length>1?`<p>공유 본문을 사용하는 경로</p><ul>${shared.map(r=>`<li>${esc(r.id)}</li>`).join('')}</ul>`:''}</details>
    `:''}</div></article>`;
}
function notTooLateMarkup(scene,local,index){
 const open=local.expanded?.get(local.scene??'@unscoped')?.has(scene.id)??false;
 const control='event-trigger-content-'+index;
 const steps=scene.actions.map(step=>{
  if(step.kind==='dialogue')return `<li><label>${esc(koreanMenuName(step,step.speaker))}<textarea rows="2" data-not-too-late-row="${esc(step.id)}">${esc(local.notTooLateDraft?.get(step.id)??step.text)}</textarea></label></li>`;
  if(step.kind==='reinforcement')return `<li>${esc(koreanMenuName({id:step.robot_id},'제이데커'))} · ${step.side==='west'?'서쪽 ':''}아군 증원 ${esc(step.count)}기</li>`;
  return '<li>조작권 반환</li>';
 });
 const original=scene.execution?.original_reservation;
 return `<article class="event-trigger-card ${local.route===scene.id?'active':''}" data-trigger-id="${esc(scene.id)}">
  <button class="event-trigger-card-heading" data-toggle-trigger="${esc(scene.id)}" aria-expanded="${open}" aria-controls="${control}"><span class="event-trigger-heading-title">${esc(scene.label)}</span><span>발동 시점 · ${esc(hooks[scene.trigger.hook])}</span><span>${open?'▾ 접기':'▸ 펼치기'}</span></button>
  <div id="${control}" class="event-trigger-card-content" ${open?'':'hidden'}>${open?`
   <div class="event-trigger-stack">
    <section class="event-trigger-conditions" aria-label="자연어 조건"><h3>조건문</h3><p>${scene.trigger.faction==='ally'?'아군':'적군'} 정확히 ${esc(scene.trigger.turn)}턴 · ${scene.trigger.once?'이 장면 미발생':''}</p></section>
    ${scene.defeat_text?`<p>전 구간 패배 · ${esc(scene.defeat_text)}</p>`:''}
    ${scene.rules?.victory?.kind==='enemy_wipe'?'<p>4턴 전에 적을 전멸시키면 이 장면보다 승리가 먼저 처리될 수 있습니다.</p>':''}
    <section class="event-trigger-execution" aria-label="순서 있는 행동"><h3>충족 시 수행문</h3><ol>${steps.join('')}</ol></section>
   </div>
   <div class="event-trigger-savebar"><button type="button" data-not-too-late-apply>트리거 반영</button><button type="button" data-not-too-late-cancel>미반영 대사 취소</button></div>
   ${scene.output?.supported===false?`<details class="event-scene-output"><summary>내보내기·게임 적용 잠금</summary><ul>${scene.output.reasons.map(row=>`<li>${esc(row.message)}</li>`).join('')}</ul></details>`:''}
   ${original?`<details><summary>원본 이벤트 예약과의 관계</summary><p>원본 이벤트 ${esc(original.event_id)} · ${esc(hooks[original.hook])} · ${esc(original.minimum_kills)}기 격추 후 예약(${esc(original.reserve_line)}행) 및 예약 확인(${esc(original.confirm_line)}행). 이 트리거의 발동에는 연결되지 않습니다.</p><p>게임 전체의 중복 발동 차단은 미확인입니다.</p></details>`:''}
  `:''}</div></article>`;
}

export function eventTriggerMarkup(view,local){
 const routes=[...(view.routes??[]),...(view.trigger_cards??[]).filter(row=>row.origin==='added')];
 const hasSceneDrafts=[...(view.trigger_cards??[]).filter(row=>row.origin==='added'),...[...(local.authored??new Map()).values()]].some(row=>row.actions?.some(action=>action.kind==='scene_template'));
 const pendingSceneDrafts=[...(local.authored??new Map()).values()].some(row=>row.actions?.some(action=>action.kind==='scene_template'));
 for(const [id,draft] of local.authored??[])if(isNewTrigger(id))routes.push({id,origin:'added',label:'새 트리거',kind:'authored',hook:draft.hook});
 const scenes=view.scenes??[],scene=scenes.find(row=>row.id===local.scene),special=['@no-placement','@unconfirmed-scene'].includes(local.scene);
 const all=routes.filter(row=>!view.scenes||sceneIds(scene).includes(row.id)||local.authoredScenes?.get(row.id)===local.scene);
 const list=all.filter(row=>`${triggerName(row,routes.indexOf(row))} ${row.label??''} ${row.id} ${hooks[row.hook]??row.hook}`.toLowerCase().includes(local.query.toLowerCase()));
 return `<section class="event-trigger-editor" aria-label="03 전투맵 이벤트">
  <div class="event-trigger-topbar"><h2>전투맵 이벤트</h2><p>${esc(local.drafts.size||local.authored?.size||local.notTooLateDraft?.size||pendingDialogueInputs(local.dialogueUI).length?'미저장 입력 있음':'원본·작업본 연결')}</p>${local.creationNotice?`<p role="status">${esc(local.creationNotice)}</p>`:''}${local.lastCreatedId&&routes.some(row=>row.id===local.lastCreatedId)?'<button data-find-created>저장한 트리거 찾기</button>':''}</div>
  <div class="event-trigger-scene-bar"><strong>현재 구간 · ${esc(scene?.label??'구간 연결 대기')}</strong>${view.scenes?`<div class="event-trigger-scene-tabs" role="tablist" aria-label="전투맵 구간">${scenes.map(row=>`<button role="tab" data-scene="${esc(row.id)}" aria-selected="${row.id===local.scene}" tabindex="${row.id===local.scene?'0':'-1'}">${esc(row.label)} <small>${sceneIds(row).length}개</small></button>`).join('')}</div><label class="event-trigger-scene-select">구간 선택<select data-scene-select>${scenes.map(row=>`<option value="${esc(row.id)}" ${row.id===local.scene?'selected':''}>${esc(row.label)} · ${sceneIds(row).length}개</option>`).join('')}</select></label><button data-return-placement ${!scene||special?'disabled':''}>02 이 구간 보기</button>${special?`<p>${local.scene==='@no-placement'?'배치가 없는 이벤트 구간입니다.':'원본 씬 연결이 미확정이어서 02로 이동하지 않습니다.'}</p>`:''}`:'<p>02 구간 연결 자료를 확인하는 중입니다.</p>'}</div>
  <div class="event-trigger-searchbar"><label>트리거 찾기<input data-event-query value="${esc(local.query)}" placeholder="이름·발동 시점"></label><span>${list.length}개 트리거${local.query?' / 전체 '+all.length+'개':''}</span><button data-new-trigger ${view.authoring?.hooks?.length?'':'disabled'}>트리거 추가</button></div>
  ${hasSceneDrafts&&(pendingSceneDrafts||view.authoring?.scene_output?.supported===false)?`<p class="event-scene-output" role="status">내보내기·게임 적용 잠금 · ${esc(pendingSceneDrafts?'미반영 연출 입력을 저장한 뒤 장면 재검증이 필요합니다.':view.authoring.scene_output.reason??'연출 장면 검증이 필요합니다.')} · 초안 수정·저장은 가능합니다.</p>`:''}
  ${view.authoring?.not_too_late_can_create?'<button type="button" data-not-too-late-prepare>늦지 않았어 · 4턴 장면 추가</button>':''}
  <div class="event-trigger-cards">${list.map(route=>eventTriggerCardMarkup(view,local,routes,route)).join('')||`<p class="event-trigger-empty">${local.query?'검색 결과가 없습니다.':'이 구간에 연결된 트리거가 없습니다.'}</p>`}</div><p data-event-status role="status"></p>
 </section>`;
}
export function mountEventTriggerEditor({container,view,context,state={},onEdit,onNavigatePlacement=()=>{},onSelectScene=()=>{},onReturnPlacement=()=>{},onLoadDialogue,onEditDialogues,dialogueMedia={},onLoadSceneMap,isCurrent=()=>true}){
 state.dispose?.();const session=createEventSession({view,context,state,onEdit,isCurrent});let confirmation=null,dialoguePopup=null,sceneMapPopup=null,actionPopup=null;
 const syncSceneWidth=()=>{const bar=container.querySelector('.event-trigger-scene-bar');if(!bar)return;bar.classList.remove('scene-compact');const tabs=bar.querySelector('.event-trigger-scene-tabs');bar.classList.toggle('scene-compact',container.clientWidth<1050||(view.scenes?.length??0)>6||!!tabs&&tabs.scrollWidth>tabs.clientWidth+1);};
 const draw=()=>{if(!session.current())return;container.innerHTML=eventTriggerMarkup(view,session.local);container.scrollTop=session.local.scroll;bind();syncSceneWidth();};
 const status=message=>{const node=container.querySelector('[data-event-status]');if(node)node.textContent=message;};
 async function apply(id,triggerId,restore=false,confirmed=false){try{const result=await session.apply(id,{restore,confirmed,trigger_id:triggerId});if(!session.current())return;if(result.confirmation){showConfirmation('연결된 경로를 함께 변경할까요?',result.confirmation,()=>apply(id,triggerId,restore,true));return;}draw();status('변경을 작업본에 반영했습니다.');}catch(error){if(session.current())status(error.message);}}
 async function saveTrigger(triggerId,confirmed=false){try{const result=await session.saveTrigger({confirmed,trigger_id:triggerId});if(!session.current())return;if(result.confirmation){showConfirmation('공유 경로를 함께 반영할까요?',result.confirmation,()=>saveTrigger(triggerId,true));return;}draw();status('트리거를 작업본에 반영했습니다.');}catch(error){if(session.current())status(error.message);}}
 function revealControl(node){if(!node||!session.current())return;const area=container.getBoundingClientRect(),bar=container.querySelector('.event-trigger-scene-bar'),rect=node.getBoundingClientRect(),top=area.top+(bar?.getBoundingClientRect().height??0)+8,bottom=area.bottom-8;if(rect.bottom>bottom)container.scrollTop+=rect.bottom-bottom;else if(rect.top<top)container.scrollTop+=rect.top-top;session.local.scroll=container.scrollTop;}
 const ownerTrigger=node=>node.closest('[data-trigger-id]')?.dataset.triggerId;
 function openActionChoice(triggerId){
  if(!session.current())return;
  const draft=getAuthorDraft(session.local,view,triggerId);if(!draft)return;
  const snapshot=JSON.stringify(draft),token=view.authoring?.scene_picker?.token,ref={triggerId,snapshot,scene:session.local.scene,token};
  session.local.actionChoiceStates??=new Map();if(!session.local.actionChoiceStates.has(triggerId))session.local.actionChoiceStates.set(triggerId,{});
  const ui=session.local.actionChoiceStates.get(triggerId);session.local.actionChoiceReference=ref;
  const valid=()=>session.current()&&session.local.scene===ref.scene&&view.authoring?.scene_picker?.token===ref.token&&JSON.stringify(getAuthorDraft(session.local,view,triggerId))===snapshot;
  try{actionPopup=openTriggerActionPicker({ownerDocument:container.ownerDocument,draft,authoring:view.authoring,state:ui,contextKey:JSON.stringify([view.source_sha256,token,snapshot]),isCurrent:valid,onChoose:change=>{if(!valid())throw Error('조건이나 문서가 바뀌었습니다. 다시 선택하세요.');session.editTrigger(change,triggerId);},onClose:({preserve,changed})=>{if(!preserve){if(session.local.actionChoiceReference===ref)delete session.local.actionChoiceReference;if(session.current()){if(changed){draw();const article=[...container.querySelectorAll('[data-trigger-id]')].find(row=>row.dataset.triggerId===triggerId);article?.querySelector('.event-trigger-execution>ol>li:last-child')?.scrollIntoView({block:'nearest'});status('선택한 액션 한 개를 초안의 마지막 순서에 추가했습니다.');}const opener=[...container.querySelectorAll('[data-open-action-picker]')].find(button=>ownerTrigger(button)===triggerId);revealControl(opener);opener?.focus({preventScroll:true});}}}});}catch(error){delete session.local.actionChoiceReference;status(error.message);}
 }
 function openSceneMap(index,triggerId,opener){
  if(!session.current())return;
  if(typeof onLoadSceneMap!=='function'){status('현재 지도 선택 연결이 아직 준비되지 않았습니다.');return;}
  const draft=getAuthorDraft(session.local,view,triggerId),action=draft?.actions?.[index],picker=view.authoring?.scene_picker;
  if(action?.kind!=='scene_template'||!picker?.token){status('현재 지도에서 선택할 연출을 확인하세요.');return;}
  sceneMapPopup?.dispose();session.local.sceneMapStates??=new Map();const key=JSON.stringify([triggerId,index]);if(!session.local.sceneMapStates.has(key))session.local.sceneMapStates.set(key,{});const ui=session.local.sceneMapStates.get(key),snapshot=JSON.stringify(action);
  if(ui.signature!==snapshot)delete ui.values;ui.signature=snapshot;ui.cache=session.local.sceneMapCache??=new Map();
  const ref={triggerId,index,scene:session.local.scene,token:picker.token,snapshot,hook:draft.hook};session.local.sceneMapReference=ref;
  const valid=()=>{const current=getAuthorDraft(session.local,view,triggerId);return session.current()&&session.local.scene===ref.scene&&view.authoring?.scene_picker?.token===ref.token&&current?.hook===ref.hook&&JSON.stringify(current.actions[index])===ref.snapshot;};
  const saved=view.trigger_cards?.find(row=>row.id===triggerId),bound=saved?.scene_action_statuses?.find(row=>row.action_index===index)?.selection?.state==='bound'&&(saved.draft_selection_scene_ids?.length?saved.draft_selection_scene_ids.includes(session.local.scene):view.selection?.scene_id===session.local.scene)&&JSON.stringify(saved.actions?.[index])===snapshot&&saved.hook===draft.hook,picked=scenePickEnvelope(session.local.scenePicks?.get(triggerId),draft.actions,picker.token,session.local.scene)?.action_indices.includes(index);
  sceneMapPopup=openSceneMapPicker({ownerDocument:container.ownerDocument,action,picker,state:ui,onLoad:onLoadSceneMap,isCurrent:valid,restore:!!(bound||picked),hook:draft.hook,sceneId:session.local.scene,onConfirm:({params,token})=>{if(!valid())throw Error('문서·수행문이 바뀌어 다시 선택해야 합니다.');session.chooseSceneAction(index,params,token,triggerId);},onClose:({preserve})=>{if(!preserve){if(session.local.sceneMapReference===ref)delete session.local.sceneMapReference;if(session.current()){draw();[...container.querySelectorAll('[data-scene-map-pick]')].find(b=>ownerTrigger(b)===triggerId&&Number(b.dataset.sceneMapPick)===index)?.focus({preventScroll:true});}}}});
 }
 function openDialogue(call,triggerId,opener){
  if(!session.current()||!call)return;if(typeof onLoadDialogue!=='function'||typeof onEditDialogues!=='function'){status('대사 묶음 조회·반영 경로가 아직 연결되지 않았습니다.');return;}
  const actionLine=opener?.closest('.event-trigger-action-line'),oldWarning=actionLine?.querySelector('[data-dialogue-entry-warning]');
  if(dialogueCallHasPendingFields(view,session.local,call)){const message='이 대사 수행문의 묶음 선택값이 미반영 상태입니다. 먼저 변경을 반영하거나 원래 값으로 되돌린 뒤 여세요.';status(message);if(actionLine){const warning=oldWarning??container.ownerDocument.createElement('p');warning.dataset.dialogueEntryWarning='true';warning.className='event-dialogue-warning';warning.setAttribute('role','alert');warning.style.flexBasis='100%';warning.textContent=message;if(!oldWarning)actionLine.append(warning);}return;}oldWarning?.remove();
  session.select(triggerId);session.local.dialogueUI??={};const reference={id:call.id,action_id:call.action_id,call_offset:call.call_offset,source_sha256:view.source_sha256,trigger_id:triggerId,scene_id:session.local.scene};
  dialoguePopup=openEventDialogueEditor({ownerDocument:container.ownerDocument,reference,context,state:session.local.dialogueUI,onLoad:onLoadDialogue,onApply:onEditDialogues,media:dialogueMedia,isCurrent:session.current,opener,onClose:({preserve})=>{if(!preserve&&session.current()){draw();const button=[...container.querySelectorAll('[data-dialogue-call]')].find(node=>ownerTrigger(node)===triggerId&&view.dialogue_calls?.[Number(node.dataset.dialogueCall)]?.id===call.id);button?.focus({preventScroll:true});}}});
 }
 function showConfirmation(title,ids,accept){
  const routeRows=view.routes??[],known=ids.filter(value=>routeRows.some(row=>row.id===value));
  confirmation?.remove();const dialog=container.ownerDocument.createElement('dialog');dialog.setAttribute('aria-label',title);dialog.innerHTML=`<h3>${esc(title)}</h3><ul>${ids.map(value=>{const index=routeRows.findIndex(row=>row.id===value);return `<li>${esc(index>=0?triggerName(routeRows[index],index)+' · '+(hooks[routeRows[index].hook]??'원본 검사 시점'):value)}</li>`;}).join('')}</ul>${known.length?`<details><summary>원본 경로 ID 상세</summary><ul>${known.map(value=>`<li>${esc(value)}</li>`).join('')}</ul></details>`:''}<button data-cancel autofocus>취소</button><button data-confirm>확인</button>`;container.append(dialog);confirmation=dialog;
  dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.querySelector('[data-confirm]').onclick=()=>{dialog.close();if(session.current())void accept();};dialog.addEventListener('close',()=>{dialog.remove();if(confirmation===dialog)confirmation=null;});dialog.showModal();queueMicrotask(()=>{if(dialog.open&&session.current())dialog.querySelector('[data-cancel]')?.focus();});
 }
 function bind(){
  const selectScene=id=>{if(!session.selectScene(id))return;draw();const bar=container.querySelector('.event-trigger-scene-bar'),target=bar?.classList.contains('scene-compact')?bar.querySelector('[data-scene-select]'):[...container.querySelectorAll('[data-scene]')].find(row=>row.dataset.scene===id);target?.focus({preventScroll:true});try{Promise.resolve(onSelectScene(id)).catch(error=>{if(session.current())status(error.message);});}catch(error){status(error.message);}};
  container.querySelectorAll('[data-scene]').forEach(button=>{button.onclick=()=>selectScene(button.dataset.scene);button.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const scenes=view.scenes,index=scenes.findIndex(row=>row.id===session.local.scene),target=e.key==='Home'?0:e.key==='End'?scenes.length-1:(index+(e.key==='ArrowRight'?1:-1)+scenes.length)%scenes.length;selectScene(scenes[target].id);[...container.querySelectorAll('[data-scene]')].find(row=>row.dataset.scene===session.local.scene)?.focus();};});
  const sceneSelect=container.querySelector('[data-scene-select]');if(sceneSelect)sceneSelect.onchange=()=>selectScene(sceneSelect.value);
  container.querySelector('[data-return-placement]')?.addEventListener('click',()=>{if(session.current()&&view.scenes?.some(row=>row.id===session.local.scene)&&!['@no-placement','@unconfirmed-scene'].includes(session.local.scene))onReturnPlacement();});
  container.querySelectorAll('[data-toggle-trigger]').forEach(button=>button.onclick=()=>{const id=button.dataset.toggleTrigger;session.toggleTrigger(id);draw();const heading=[...container.querySelectorAll('[data-toggle-trigger]')].find(row=>row.dataset.toggleTrigger===id);revealControl(heading);heading?.focus({preventScroll:true});});
  container.querySelector('[data-event-query]').oninput=e=>{session.local.query=e.target.value;const start=e.target.selectionStart;draw();const input=container.querySelector('[data-event-query]');input.focus();input.setSelectionRange(start,start);};
  container.querySelectorAll('[data-field]').forEach(input=>{const remember=()=>{session.input(input.dataset.field,input.value,ownerTrigger(input));container.querySelectorAll('[data-field]').forEach(other=>{if(other!==input&&other.dataset.field===input.dataset.field)other.value=input.value;});status('미저장 입력 있음 · 접거나 이동해도 유지됩니다.');};input.oninput=remember;if(input.tagName==='SELECT')input.onchange=remember;});
  container.querySelectorAll('[data-apply]').forEach(button=>button.onclick=()=>void apply(button.dataset.apply,ownerTrigger(button)));container.querySelectorAll('[data-restore]').forEach(button=>button.onclick=()=>void apply(button.dataset.restore,ownerTrigger(button),true));
  container.querySelector('[data-new-trigger]').onclick=()=>{try{session.newTrigger();draw();revealControl([...container.querySelectorAll('[data-open-action-picker]')].at(-1));}catch(error){status(error.message);}};
  container.querySelector('[data-find-created]')?.addEventListener('click',()=>{if(session.findCreated()){draw();Promise.resolve(onSelectScene(session.local.scene)).catch(error=>{if(session.current())status(error.message);});}});
  container.querySelectorAll('[data-save-trigger]').forEach(button=>button.onclick=()=>void saveTrigger(ownerTrigger(button)));
  container.querySelector('[data-not-too-late-prepare]')?.addEventListener('click',async()=>{
   try{await session.prepareNotTooLate();if(session.current())status('4턴 장면을 작업본에 추가했습니다.');}
   catch(error){if(session.current())status(error.message);}
  });
  const lateScene=view.trigger_cards?.find(row=>row.kind==='not_too_late');
  if(lateScene&&container.querySelector('[data-not-too-late-apply]')){
   container.querySelectorAll('[data-not-too-late-row]').forEach(input=>input.oninput=()=>{
    if(!session.current())return;
    const id=input.dataset.notTooLateRow,step=lateScene.actions.find(row=>row.id===id);
    const values=session.local.notTooLateDraft??=new Map();
    if(input.value===step?.text)values.delete(id);else values.set(id,input.value);
    status(values.size?'미저장 대사 있음 · 트리거 반영으로 확인합니다.':'미저장 대사 없음');
   });
   container.querySelector('[data-not-too-late-apply]').onclick=async()=>{
    try{await session.applyNotTooLate();if(session.current())status('장면을 작업본에 반영했습니다.');}
    catch(error){if(session.current())status(error.message);}
   };
   container.querySelector('[data-not-too-late-cancel]').onclick=()=>{
    if(!session.current())return;
    session.local.notTooLateDraft?.clear();draw();
   };
  }
  container.querySelectorAll('[data-delete-trigger]').forEach(button=>button.onclick=()=>{const id=ownerTrigger(button);showConfirmation('이 트리거를 삭제할까요?',['작업본의 사용자 트리거를 제거합니다.'],async()=>{try{await session.deleteTrigger(id);draw();}catch(error){if(session.current())status(error.message);}});});
  container.querySelectorAll('[data-discard-trigger]').forEach(button=>button.onclick=()=>{const id=ownerTrigger(button);showConfirmation('작성 중인 트리거를 버릴까요?',['반영하지 않은 새 트리거 입력을 버립니다.'],()=>{session.local.authored?.delete(id);if(session.local.route===id)session.local.route=null;draw();});});
  container.querySelectorAll('[data-author-input]').forEach(input=>{
   const change=()=>{try{const raw=input.value,value=input.hasAttribute('data-author-number')&&/^-?\d+$/.test(raw)?Number(raw):raw;session.editTrigger({operation:'set',path:JSON.parse(input.dataset.authorInput),value},ownerTrigger(input));status('미저장 입력 있음 · 트리거 반영으로 확인합니다.');const scene=input.closest('[data-scene-action]');if(scene){scene.querySelector('.event-scene-output').textContent='내보내기·게임 적용 잠금 · 입력 변경 후 장면 재검증이 필요합니다.';const label=scene.querySelector('header>span');if(label)label.textContent='연출 템플릿 · 미반영 초안';}if(input.tagName==='SELECT')draw();}catch(error){status(error.message);}};
   if(input.tagName==='SELECT')input.onchange=change;else input.oninput=change;
  });
  container.querySelectorAll('[data-author-op]').forEach(button=>button.onclick=()=>{try{session.editTrigger({operation:button.dataset.authorOp,path:JSON.parse(button.dataset.authorPath)},ownerTrigger(button));draw();}catch(error){status(error.message);}});
  container.querySelectorAll('[data-open-action-picker]').forEach(button=>button.onclick=()=>openActionChoice(ownerTrigger(button)));
  container.querySelectorAll('[data-scene-map-pick]').forEach(button=>button.onclick=()=>openSceneMap(Number(button.dataset.sceneMapPick),ownerTrigger(button),button));
  container.querySelectorAll('[data-scene-advanced]').forEach(details=>details.ontoggle=()=>{if(!session.current())return;const id=ownerTrigger(details);session.local.sceneAdvanced??=new Map();if(!session.local.sceneAdvanced.has(id))session.local.sceneAdvanced.set(id,new Set());const open=session.local.sceneAdvanced.get(id),index=Number(details.dataset.sceneAdvanced);if(details.open)open.add(index);else open.delete(index);});
  container.querySelectorAll('[data-action-details]').forEach(details=>details.ontoggle=()=>{if(session.current()){session.local.openActions??=new Set();if(details.open)session.local.openActions.add(details.dataset.actionDetails);else session.local.openActions.delete(details.dataset.actionDetails);}});
  container.querySelectorAll('[data-formation]').forEach(input=>input.onchange=()=>{if(session.current()){const appearances=eventAppearances(view,session.local,ownerTrigger(input));session.local.placementUnits??=new Map();session.local.placementUnits.set(appearanceKey(appearances[Number(input.dataset.formation)]),input.value);}});
  container.querySelectorAll('[data-appearance]').forEach(button=>button.onclick=()=>{if(!session.current())return;const id=ownerTrigger(button),a=eventAppearances(view,session.local,id)[Number(button.dataset.appearance)],navigation=placementNavigation(a,id,session.local.placementUnits?.get(appearanceKey(a)));if(navigation)onNavigatePlacement(navigation.appearance,navigation.options);});
  container.querySelectorAll('[data-dialogue-call]').forEach(button=>button.onclick=event=>{event.stopPropagation();openDialogue(view.dialogue_calls?.[Number(button.dataset.dialogueCall)],ownerTrigger(button),button);});
 }
 const scroll=()=>{session.local.scroll=container.scrollTop;};container.addEventListener('scroll',scroll);draw();
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(syncSceneWidth):null;resize?.observe(container);
 const pendingPopup=session.local.dialogueUI?.openReference;if(pendingPopup)queueMicrotask(()=>{if(session.current()&&pendingPopup.scene_id===session.local.scene){const call=view.dialogue_calls?.find(row=>row.id===pendingPopup.id&&row.action_id===pendingPopup.action_id&&row.call_offset===pendingPopup.call_offset);if(call&&pendingPopup.source_sha256===view.source_sha256)openDialogue(call,pendingPopup.trigger_id);}});
 const pendingAction=session.local.actionChoiceReference;if(pendingAction)queueMicrotask(()=>{if(session.current()&&pendingAction.scene===session.local.scene&&pendingAction.token===view.authoring?.scene_picker?.token&&pendingAction.snapshot===JSON.stringify(getAuthorDraft(session.local,view,pendingAction.triggerId)))openActionChoice(pendingAction.triggerId);else if(session.current())delete session.local.actionChoiceReference;});
 const pendingMap=session.local.sceneMapReference;if(pendingMap)queueMicrotask(()=>{const draft=getAuthorDraft(session.local,view,pendingMap.triggerId);if(session.current()&&pendingMap.scene===session.local.scene&&pendingMap.token===view.authoring?.scene_picker?.token&&pendingMap.hook===draft?.hook&&pendingMap.snapshot===JSON.stringify(draft?.actions?.[pendingMap.index]))openSceneMap(pendingMap.index,pendingMap.triggerId);else if(session.current())delete session.local.sceneMapReference;});
 const dispose=()=>{session.local.scroll=container.scrollTop;session.dispose();dialoguePopup?.dispose();sceneMapPopup?.dispose();actionPopup?.dispose();confirmation?.close();confirmation?.remove();resize?.disconnect();container.removeEventListener('scroll',scroll);};state.dispose=dispose;return {state,dispose,getPendingInputs:()=>pendingEventInputs(state),getSelection:()=>({scene_id:session.local.scene,route_id:session.local.route})};
}
