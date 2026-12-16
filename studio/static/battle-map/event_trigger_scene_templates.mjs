import {koreanMenuName,koreanMenuText} from '../menu-korean-labels.mjs';
// Scene authoring only. Output permission and reservation bindings belong to the server.
export const SCENE_SCHEMA='srw30.trigger-action.scene-template/1';
const types={
 'map-explosion':{cells:'cells'},'explosion-exit':{actor:'ref'},
 'stationary-gate':{cell:'cell',duration:'duration'},'single-reinforcement':{unit:'ref',cell:'cell'},
 'combattler-v':{machines:'five_cells',arrival:'cell'},'fire-j-decker':{arrival:'cell'}
};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=path=>esc(JSON.stringify(path));
const impacts={visual:'화면 효과',map_actor_removal:'현재 전장 기체 퇴장',map_deployment:'현재 전장 한 기 등장',map_replacement:'전용 합체 편성 전환'};
export function sceneCatalog(authoring){return (authoring?.scene_templates??[]).filter(row=>Object.hasOwn(types,row.id)&&row.revision===1&&JSON.stringify(Object.entries(row.inputs??{}).sort())===JSON.stringify(Object.entries(types[row.id]).sort()));}
export function createSceneAction(id,authoring){
 const template=sceneCatalog(authoring).find(row=>row.id===id);if(!template)throw Error('현재 문서에서 제공한 연출 템플릿을 선택하세요.');
 const params={};for(const [key,type] of Object.entries(template.inputs))params[key]=type==='cells'?[[0,0]]:type==='five_cells'?Array.from({length:5},(_,i)=>[i,0]):type==='cell'?[0,0]:type==='duration'?1:(authoring.scene_targets?.[key==='actor'?'actors':'units']?.[0]?.id??'');
 return {kind:'scene_template',schema:SCENE_SCHEMA,template_id:id,template_revision:template.revision,params};
}
export function validateSceneAction(action,authoring){
 const template=sceneCatalog(authoring).find(row=>row.id===action.template_id);
 if(!template||action.schema!==SCENE_SCHEMA||action.template_revision!==template.revision||action.kind!=='scene_template'||Object.keys(action).some(key=>!['kind','schema','template_id','template_revision','params'].includes(key)))throw Error('연출 템플릿 종류·리비전 또는 필드를 확인하세요.');
 if(!action.params||typeof action.params!=='object'||Array.isArray(action.params)||Object.keys(action.params).length!==Object.keys(template.inputs).length||Object.keys(action.params).some(key=>!Object.hasOwn(template.inputs,key)))throw Error('연출 입력 항목을 확인하세요.');
 const bounds=authoring.scene_targets?.map_bounds;
 const cell=value=>Array.isArray(value)&&value.length===2&&value.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647)&&(!bounds||value[0]<bounds.width&&value[1]<bounds.height);
 for(const [key,type] of Object.entries(template.inputs)){
  const value=action.params[key];
  if(type==='cell'&&!cell(value))throw Error('전장 안의 X·Y 정수 좌표를 확인하세요.');
  if(type==='cells'||type==='five_cells'){
   if(!Array.isArray(value)||value.length<(type==='five_cells'?5:1)||value.length>5||!value.every(cell)||new Set(value.map(row=>JSON.stringify(row))).size!==value.length)throw Error(type==='five_cells'?'배틀 머신 순서대로 서로 다른 5칸을 지정하세요.':'서로 다른 폭발 위치를 1~5칸 지정하세요.');
  }
  if(type==='duration'&&(!Number.isSafeInteger(value)||value<1||value>360))throw Error('게이트 대기값은 1~360 정수로 입력하세요.');
  if(type==='ref'&&(typeof value!=='string'||!authoring.scene_targets?.[key==='actor'?'actors':'units']?.some(row=>row.id===value)))throw Error('현재 미션에서 확인된 대상 편성을 선택하세요.');
 }
 return structuredClone(action);
}
function number(path,value,label){return `<label>${esc(label)}<input data-author-input="${attr(path)}" data-author-number type="text" inputmode="numeric" value="${esc(value)}"></label>`;}
export function sceneActionMarkup(action,index,authoring,{advanced=false,status=null,changed=true,picked=false}={}){
 const template=sceneCatalog(authoring).find(row=>row.id===action.template_id),inputs=template?.inputs??types[action.template_id],base=['actions',index,'params'];
 if(!inputs)return '<p class="event-scene-warning">연출 템플릿 연결 미확인 · 기존 입력은 보존됩니다.</p>';
 const rows=[],advancedRows=[];
 for(const [key,type] of Object.entries(inputs)){
  const value=action.params?.[key];
  if(type==='duration'){advancedRows.push(number([...base,key],value,'게이트 대기값 (단위 미확정)')+'<small>초안 범위 1~360. 프레임·초 단위는 검증 전입니다.</small>');continue;}
  const label={cell:'위치',cells:'폭발 위치',machines:'배틀 머신별 위치',arrival:'결과 등장 위치',actor:'퇴장 대상',unit:'한 기 편성'}[key]??'선택 위치';
  const target=type==='ref'?authoring.scene_targets?.[key==='actor'?'actors':'units']?.find(row=>row.id===value):null;
  const summary=type==='ref'?((target?koreanMenuName(target):null)??(value?'기존 대상 · 현재 지도에서 재확인':'선택 필요')):type==='cells'?(value?.length??0)+'곳 · 지도에서 순번 확인':type==='five_cells'?'배틀 머신 1·2·3·4·5와 결과 위치를 따로 선택':value?'저장된 위치 있음 · 현재 지도에서 확인':'선택 필요';
  rows.push('<p class="event-scene-location-summary"><strong>'+esc(label)+'</strong> · '+esc(summary)+'</p>');
 }
 const picker=authoring.scene_picker,available=!!picker?.token&&!!picker.slots?.[action.template_id]?.length;
 rows.push('<button data-scene-map-pick="'+index+'" '+(available?'':'disabled')+' title="'+(available?'현재 지도에서 위치와 대상을 선택합니다.':'02 지도 선택 근거가 아직 연결되지 않았습니다.')+'">지도에서 위치·대상 선택</button><small>'+(picked||status?.selection?.state==='bound'?'현재 지도 선택 근거가 있습니다.':esc(status?.selection?.reason??'이전 지도 강조를 사용하지 않습니다. 현재 지도에서 다시 선택하세요.'))+'</small>');
 let invalid='';try{validateSceneAction(action,authoring);}catch(error){invalid=error.message;}
 const verified=!changed&&!invalid&&status?.status==='verified';
 const bounds=authoring.scene_targets?.map_bounds;
 return `<div class="event-scene-action" data-scene-action="${index}"><header><strong>${esc(koreanMenuText(template?.label??'연출 연결 미확인','한국어 연출명 미연결'))}</strong><span>연출 템플릿 · ${verified?'서버 검증 확인':'초안'}</span></header><p>${esc(koreanMenuText((template?.steps??[]).join(' → '),'한국어 연출 설명 미연결'))}</p>${rows.join('')}${!bounds?'<small>지도 범위 미확인 · 좌표는 초안으로 보존하고 서버에서 재검증합니다.</small>':'<small>현재 지도 범위를 서버에서 다시 확인합니다.</small>'}${invalid?`<p class="event-scene-warning">입력 확인 · ${esc(invalid)}</p>`:''}<p class="event-scene-output" role="status">${verified?'해당 수행문의 서버 검증 상태입니다. 전체 출력 가능 여부는 공통 검사를 따릅니다.':'내보내기·게임 적용 잠금 · '+esc(changed?'입력 변경 후 장면 재검증이 필요합니다.':status?.reason??'실행 장면이 입증되지 않았습니다. 초안 수정·저장은 가능합니다.')}</p><details data-scene-advanced="${index}" ${advanced?'open':''}><summary>고급 설정·장면 설명</summary>${advancedRows.join('')}<p>${esc(koreanMenuText(template?.category??'연출','연출'))} · ${esc(impacts[template?.impact]??'영향 확인 필요')}</p><small>원본 근거 ${template?.sources?.length??0}건. 실제 편성·좌표와 장면 실행 검증은 별도입니다.</small></details></div>`;
}
