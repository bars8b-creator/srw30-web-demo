import {koreanMenuText} from '../menu-korean-labels.mjs';
import {createSceneAction,validateSceneAction,sceneActionMarkup} from './event_trigger_scene_templates.mjs';
const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=path=>html(JSON.stringify(path));
export const NEW_TRIGGER='@new-trigger';
export const isNewTrigger=id=>id===NEW_TRIGGER||String(id).startsWith(NEW_TRIGGER+':');
export function getAuthorDraft(local,view,id){
 local.authored??=new Map();if(local.authored.has(id))return local.authored.get(id);
 const card=view.trigger_cards?.find(row=>row.id===id&&row.origin==='added');if(card)return {hook:card.hook,condition:structuredClone(card.condition),actions:structuredClone(card.actions)};
 return null;
}
export function newAuthorDraft(view){
 const hook=view.authoring?.hooks?.[0];if(!hook)throw Error('검증된 발동 시점이 없어 트리거를 추가할 수 없습니다.');
 if((view.trigger_cards??[]).filter(row=>row.origin==='added').length>=(view.authoring.limits?.triggers??64))throw Error('추가 가능한 트리거 수를 확인하세요.');
 return {hook:hook.id,condition:{kind:'all',children:[{kind:hook.condition_kinds[0],comparison:'>=',value:1}]},actions:[]};
}
function at(root,path){return path.reduce((value,key)=>value?.[key],root);}
export function editAuthorDraft(draft,{operation,path=[],value},authoring){
 if(!Array.isArray(path)||path.some(key=>typeof key==='number'?!Number.isInteger(key)||key<0:!['hook','condition','actions','kind','children','child','comparison','value','event_id','params','cells','cell','duration','machines','arrival','actor','unit'].includes(key)))throw Error('편집 위치를 확인하세요.');
 const next=structuredClone(draft),target=at(next,path),hook=authoring.hooks.find(row=>row.id===next.hook);
 if(operation==='set'){
  if(!path.length)throw Error('편집 위치를 확인하세요.');const parent=at(next,path.slice(0,-1));if(!parent)throw Error('편집 위치가 바뀌었습니다.');parent[path.at(-1)]=value;
 }else if(operation==='add-condition'||operation==='add-group'||operation==='add-not'){
  if(!Array.isArray(target?.children))throw Error('조건 묶음을 선택하세요.');
  const leaf={kind:hook?.condition_kinds[0]??'turn',comparison:'>=',value:1};
  target.children.push(operation==='add-group'?{kind:'all',children:[leaf]}:operation==='add-not'?{kind:'not',child:leaf}:leaf);
 }else if(operation==='add-action'){
  const target=hook?.reservation_targets.find(row=>!next.actions.some(action=>action.event_id===row.event_id));if(!target)throw Error('추가할 수 있는 다른 예약 대상이 없습니다.');next.actions.push({kind:'reserve',event_id:target.event_id});
 }else if(operation==='add-reservation'){
  const target=hook?.reservation_targets.find(row=>row.event_id===value);if(!target||next.actions.some(action=>action.kind==='reserve'&&action.event_id===value))throw Error('현재 발동 시점의 다른 예약 대상을 선택하세요.');next.actions.push({kind:'reserve',event_id:target.event_id});
 }else if(operation==='add-scene-template'){
  next.actions.push(createSceneAction(value,authoring));
 }else if(operation==='add-scene-cell'){
  if(path.length!==4||path[0]!=='actions'||path[2]!=='params'||path[3]!=='cells'||!Array.isArray(target)||target.length>=5)throw Error('폭발 위치는 1~5칸입니다.');
  let x=0;while(target.some(cell=>cell[0]===x&&cell[1]===0))x++;target.push([x,0]);
 }else if(['remove','up','down'].includes(operation)){
  const index=path.at(-1),list=at(next,path.slice(0,-1));if(!Array.isArray(list)||!Number.isInteger(index)||!list[index])throw Error('편집 행을 확인하세요.');
  if(operation==='remove')list.splice(index,1);else{const other=index+(operation==='up'?-1:1);if(other>=0&&other<list.length)[list[index],list[other]]=[list[other],list[index]];}
 }else throw Error('지원하지 않는 편집입니다.');
 return next;
}
export function validateAuthorCondition(conditionValue,hookId,authoring){
 const hook=authoring?.hooks?.find(row=>row.id===hookId);if(!hook)throw Error('검증된 발동 시점을 선택하세요.');
 const limits=authoring.limits??{};let count=0;
 function condition(node,depth=1){
  if(!node||++count>(limits.conditions??100)||depth>(limits.condition_depth??10))throw Error('조건 수나 중첩 범위를 확인하세요.');
  if(['all','any'].includes(node.kind)){if(!Array.isArray(node.children)||!node.children.length)throw Error('조건 묶음에 하나 이상의 조건을 넣으세요.');node.children.forEach(child=>condition(child,depth+1));}
  else if(node.kind==='not')condition(node.child,depth+1);
  else if(!hook.condition_kinds.includes(node.kind)||!authoring.comparisons.includes(node.comparison)||!Number.isInteger(node.value)||node.value<0||node.value>9999)throw Error('조건 종류·비교·0~9999 정수 값을 확인하세요.');
 }
 condition(conditionValue);return structuredClone(conditionValue);
}
export function validateAuthorDraft(draft,authoring){
 const hook=authoring?.hooks?.find(row=>row.id===draft.hook);validateAuthorCondition(draft.condition,draft.hook,authoring);const limits=authoring.limits??{};
 if(!Array.isArray(draft.actions)||!draft.actions.length||draft.actions.length>(limits.actions??100))throw Error('수행문 개수를 확인하세요.');
 const used=new Set();for(const action of draft.actions){if(action.kind==='scene_template'){validateSceneAction(action,authoring);continue;}if(action.kind!=='reserve'||!Number.isInteger(action.event_id)||!hook.reservation_targets.some(row=>row.event_id===action.event_id)||used.has(action.event_id))throw Error('검증된 예약 대상을 중복 없이 선택하세요.');used.add(action.event_id);}
 return structuredClone(draft);
}
const compareNames={'<':'미만','<=':'이하','==':'같음','~=':'다름','>=':'이상','>':'초과'};
function input(path,options,value,label){const found=options.some(row=>String(row.value)===String(value));return `<label>${label}<select data-author-input="${attr(path)}">${!found?`<option value="${html(value)}" selected disabled>현재값 유지 · 이 발동 시점에서 다시 선택하세요</option>`:''}${options.map(row=>`<option value="${html(row.value)}" ${String(row.value)===String(value)?'selected':''}>${html(row.label)}</option>`).join('')}</select></label>`;}
function op(operation,path,label,disabled=false){return `<button data-author-op="${operation}" data-author-path="${attr(path)}" ${disabled?'disabled':''}>${label}</button>`;}
export function authorConditionMarkup(draft,authoring){
 const hook=authoring.hooks.find(row=>row.id===draft.hook),kinds=(hook?.condition_kinds??[]).map(value=>({value,label:{turn:'현재 턴',kills:'미션 격추 수'}[value]??value}));
 function render(node,path){
  if(['all','any'].includes(node.kind))return `<fieldset class="event-trigger-author-group"><legend>조건 묶음</legend>${input([...path,'kind'],[{value:'all',label:'모두 만족'},{value:'any',label:'하나 이상 만족'}],node.kind,'조건 연결')}<ol>${node.children.map((child,index)=>`<li>${render(child,[...path,'children',index])}${op('remove',[...path,'children',index],'조건 제거')}</li>`).join('')}</ol><div class="event-trigger-author-tools">${op('add-condition',path,'조건 추가')}${op('add-group',path,'조건 묶음 추가')}${op('add-not',path,'부정 조건 추가')}</div></fieldset>`;
  if(node.kind==='not')return `<fieldset><legend>다음 조건의 부정</legend>${render(node.child,[...path,'child'])}</fieldset>`;
  return `<div class="event-trigger-author-predicate">${input([...path,'kind'],kinds,node.kind,'대상')}${input([...path,'comparison'],authoring.comparisons.map(value=>({value,label:compareNames[value]??value})),node.comparison,'비교')}<label>값<input data-author-input="${attr([...path,'value'])}" data-author-number type="text" inputmode="numeric" value="${html(node.value)}"></label></div>`;
 }
 return render(draft.condition,['condition']);
}
export function authorActionMarkup(draft,authoring,{advanced=new Set(),statuses=[],savedActions=[],picked=new Set()}={}){
 const hook=authoring.hooks.find(row=>row.id===draft.hook),targets=(hook?.reservation_targets??[]).map(row=>({value:row.event_id,label:koreanMenuText(row.label,'이벤트 '+row.event_id)}));
 let conditionError='';try{validateAuthorCondition(draft.condition,draft.hook,authoring);}catch(error){conditionError=error.message;}
 return `<ol>${draft.actions.map((action,index)=>`<li>${action.kind==='scene_template'?sceneActionMarkup(action,index,authoring,{advanced:advanced.has(index),status:statuses.find(row=>row.action_index===index),changed:JSON.stringify(savedActions[index])!==JSON.stringify(action),picked:picked.has(index)}):`<strong>이벤트 시작 예약</strong>${input(['actions',index,'event_id'],targets,action.event_id,'예약 대상').replace('data-author-input=','data-author-number data-author-input=')}`}<div class="event-trigger-author-tools">${op('up',['actions',index],'위로',index===0)}${op('down',['actions',index],'아래로',index===draft.actions.length-1)}${op('remove',['actions',index],'수행문 제거')}</div></li>`).join('')}</ol>${!draft.actions.length?'<p>조건문을 확인한 뒤 액션을 추가하세요.</p>':''}<button data-open-action-picker ${conditionError?'disabled':''} title="${html(conditionError||'카테고리에서 추가할 액션을 선택합니다.')}">액션 추가</button>${conditionError?'<p class="event-scene-warning">조건문을 먼저 확인하세요. '+html(conditionError)+'</p>':''}`;
}
