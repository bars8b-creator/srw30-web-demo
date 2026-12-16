import {targetPickerMarkup} from './criteria-target-picker.mjs';
import {koreanMenuName,referenceSearchNames} from './menu-korean-labels.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const operators={gte:'이상',gt:'초과',lte:'이하',lt:'미만',eq:'같음',ne:'다름',between:'범위'};
const stats={hp:'HP',en:'EN',armor:'장갑',mobility:'운동성',accuracy:'조준치',weapons:'무기',all:'전체 6항목 최저 단계'};
const numeric=['pilot_kills','total_kills','robot_upgrade','mission_clear_count'],boolean=['robot_custom','global_flag'];
const group=e=>e&&('all' in e?'all':'any' in e?'any':null);
const clone=v=>v==null?null:structuredClone(v);
export const filterTargets=(rows,query)=>{const terms=String(query??'').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);return (rows??[]).filter(r=>{const search=`${referenceSearchNames(r)} ${r.id} ${r.series??''}`.toLocaleLowerCase();return terms.every(t=>search.includes(t));})};
function makeAtom(type,catalog){
  if(!(catalog.types??[]).some(t=>t.id===type))throw Error('조건 종류를 선택하세요.');
  const target=type==='pilot_kills'?{pilot_ids:[]}:type==='robot_upgrade'?{robot_id:'',stat:'hp'}:type==='robot_custom'?{robot_id:''}:type==='mission_clear_count'?{mission_id:''}:type==='global_flag'?{flag_id:0}:{};
  return {type,target,comparison:boolean.includes(type)?'eq':'gte',value:boolean.includes(type)?true:1};
}
function at(value,path){let node=value;for(const i of path){const mode=group(node);if(!mode||!Number.isInteger(i)||i<0||i>=node[mode].length)throw Error('조건이 변경됐습니다. 다시 확인하세요.');node=node[mode][i]}return node}
function replace(value,path,node){if(!path.length)return node;const parent=at(value,path.slice(0,-1)),mode=group(parent);at(value,path);parent[mode][path.at(-1)]=node;return value}
function prune(node){const mode=group(node);if(!mode)return node;const children=node[mode].map(prune).filter(v=>v!==null);return children.length?{[mode]:children}:null}
export function criteriaOperation(value,operation,catalog){
  let next=clone(value);const path=operation.path??[];
  if(!Array.isArray(path)||path.some(i=>!Number.isInteger(i)||i<0))throw Error('조건 위치 형식이 다릅니다.');
  if(operation.kind==='add'||operation.kind==='add_group'){
    const added=operation.kind==='add'?makeAtom(operation.type,catalog):{[operation.mode==='any'?'any':'all']:[]};
    if(next===null){if(path.length)throw Error('추가할 조건 위치가 없습니다.');return {all:[added]}}
    const node=at(next,path),mode=group(node);if(mode)node[mode].push(added);else next=replace(next,path,{all:[node,added]});return next;
  }
  if(next===null)throw Error('수정할 조건이 없습니다.');
  const node=at(next,path),mode=group(node);
  if(operation.kind==='remove')return prune(replace(next,path,null));
  if(operation.kind==='set_group'){
    if(!mode||!['all','any'].includes(operation.value))throw Error('조건 묶음 방식을 선택하세요.');
    return replace(next,path,{[operation.value]:node[mode]});
  }
  if(operation.kind==='set_type')return replace(next,path,makeAtom(operation.value,catalog));
  if(mode||node.native_ref)throw Error('이 항목은 수치 조건이 아닙니다.');
  if(operation.kind==='set_value')node.value=operation.value;
  else if(operation.kind==='set_range'){
    if(![0,1].includes(operation.index))throw Error('범위의 시작/끝을 선택하세요.');
    if(!Array.isArray(node.value))node.value=['',''];node.value[operation.index]=operation.value;
  }else if(operation.kind==='set_operator'){
    if(!(boolean.includes(node.type)?['eq','ne']:Object.keys(operators)).includes(operation.value))throw Error('비교 방식을 선택하세요.');
    node.comparison=operation.value;node.value=operation.value==='between'?(Array.isArray(node.value)?node.value:[node.value,node.value]):Array.isArray(node.value)?node.value[0]:node.value;
  }else if(operation.kind==='set_target'){
    const key=node.type==='pilot_kills'?'pilots':node.type==='mission_clear_count'?'missions':'robots';
    if(!(catalog.targets?.[key]??[]).some(r=>r.id===operation.value))throw Error('현재 모드/차트 목록의 대상을 선택하세요.');
    if(node.type==='pilot_kills'){if(!node.target.pilot_ids.includes(operation.value))node.target.pilot_ids.push(operation.value)}
    else if(node.type==='mission_clear_count')node.target.mission_id=operation.value;
    else node.target.robot_id=operation.value;
  }else if(operation.kind==='remove_target'){
    if(node.type!=='pilot_kills')throw Error('파일럿 합산 조건이 아닙니다.');node.target.pilot_ids=node.target.pilot_ids.filter(id=>id!==operation.value);
  }else if(operation.kind==='set_stat'){
    if(node.type!=='robot_upgrade'||!(operation.value in stats))throw Error('개조 항목을 선택하세요.');node.target.stat=operation.value;
  }else if(operation.kind==='set_flag')node.target.flag_id=operation.value;
  else throw Error('지원하지 않는 조건 편집입니다.');
  return next;
}
export function validateCriteria(value,catalog){
  const errors=[];let count=0;
  function walk(node,depth){
    if(++count>200||depth>16){errors.push('조건 묶음이 너무 크거나 깊습니다.');return}
    if(!node||typeof node!=='object'||Array.isArray(node)){errors.push('조건 형식이 올바르지 않습니다.');return}
    const mode=group(node);
    if(mode){if(Object.keys(node).length!==1||!Array.isArray(node[mode])||!node[mode].length){errors.push('빈 조건 묶음에 조건을 추가하거나 제거하세요.');return}for(const child of node[mode])walk(child,depth+1);return}
    if(node.native_ref){if(!node.native_ref.id||!/^[0-9a-f]{64}$/.test(node.native_ref.raw_sha256))errors.push('원본 조건 참조가 올바르지 않습니다.');return}
    if(!numeric.includes(node.type)&&!boolean.includes(node.type)){errors.push('조건 종류를 선택하세요.');return}
    const target=node.target??{},pool=key=>new Set((catalog.targets?.[key]??[]).map(r=>r.id));
    if(node.type==='pilot_kills'&&(!Array.isArray(target.pilot_ids)||!target.pilot_ids.length||new Set(target.pilot_ids).size!==target.pilot_ids.length||target.pilot_ids.some(id=>!pool('pilots').has(id))))errors.push('합산할 파일럿을 현재 모드 목록에서 선택하세요.');
    if(['robot_upgrade','robot_custom'].includes(node.type)&&!pool('robots').has(target.robot_id))errors.push('기체를 현재 모드 목록에서 선택하세요.');
    if(node.type==='robot_upgrade'&&!(target.stat in stats))errors.push('개조 항목을 선택하세요.');
    if(node.type==='mission_clear_count'&&!pool('missions').has(target.mission_id))errors.push('연결된 미션을 완료 조건으로 선택하세요.');
    if(node.type==='global_flag'&&(!Number.isInteger(target.flag_id)||target.flag_id<0||target.flag_id>1281))errors.push('플래그 번호 범위가 올바르지 않습니다.');
    if(boolean.includes(node.type)){if(typeof node.value!=='boolean'||!['eq','ne'].includes(node.comparison))errors.push('상태 조건은 참/거짓으로 비교하세요.');return}
    const number=v=>Number.isInteger(v)&&v>=0&&v<=2147483647;
    if(!(node.comparison in operators))errors.push('비교 방식을 선택하세요.');
    if(node.comparison==='between'){if(!Array.isArray(node.value)||node.value.length!==2||!node.value.every(number)||node.value[0]>node.value[1])errors.push('수치 범위의 시작과 끝을 확인하세요.');}
    else if(!number(node.value))errors.push('기준 수치는 0 이상의 정수로 입력하세요.');
  }
  if(value!==null&&value!==undefined)walk(value,0);return [...new Set(errors)];
}
function option(value,label,selected){return `<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`}
export function targetOptions(rows,selected=''){return option('','대상 선택',selected)+(rows??[]).map(r=>option(r.id,`${koreanMenuName(r)} · ${r.id}`,selected)).join('')}
export function criteriaMarkup(value,catalog,{missionIds=[],pathIndex=0,collapsible=false,expanded=new Map()}={}){
  const disabled=!(catalog.types??[]).length,types=catalog.types??[];
  const action=(kind,path,label,extra='')=>`<button type="button" data-criteria-action="${kind}" data-criteria-node="${path.join('.')}" ${extra} ${disabled?'disabled':''}>${label}</button>`;
  function buttons(path){return action('add',path,'＋ 조건')+action('add_group',path,'＋ 조건 묶음')}
  const menuOrder=['미션 조건','파일럿 조건','기체 조건','참전·스토리 상태','기타 조건'];
  const typeMenu=id=>({mission_clear_count:0,pilot_kills:1,total_kills:4,robot_upgrade:2,robot_custom:2,global_flag:3})[id]??4;
  function render(node,path){
    const result=renderItem(node,path);if(!collapsible)return result;
    const mode=group(node),key='criteria:'+pathIndex+':'+path.join('.'),t=types.find(x=>x.id===node.type),
      title=mode?'조건 묶음 · '+(mode==='all'?'모두 충족':'하나 이상 충족'):node.native_ref?'원본 조건 참조':menuOrder[typeMenu(node.type)]+' · '+(t?.label??node.type??'조건');
    return '<details class="criteria-collapsible" data-rule-collapse="'+esc(key)+'"'+(expanded.get(key)?' open':'')+'><summary>'+esc(title)+'</summary>'+result+'</details>';
  }
  function renderItem(node,path){
    const mode=group(node),p=path.join('.');
    if(mode)return `<fieldset class="criteria-group"><legend><select data-criteria-action="set_group" data-criteria-node="${p}" aria-label="조건 묶음 방식">${option('all','모두 충족',mode)}${option('any','하나 이상 충족',mode)}</select>${action('remove',path,'묶음 제거')}</legend>${node[mode].map((child,i)=>render(child,[...path,i])).join('')}<div>${buttons(path)}</div></fieldset>`;
    if(node.native_ref)return `<div class="criteria-native-ref">원본 조건 참조 · ${esc(node.native_ref.id)}${action('remove',path,'제거')}</div>`;
    const type=types.find(t=>t.id===node.type),target=node.target??{},isBool=boolean.includes(node.type),name=id=>[...(catalog.targets?.pilots??[]),...(catalog.targets?.robots??[]),...(catalog.targets?.missions??[])].find(r=>r.id===id)?.name??id;
    let controls='';
    if(['pilot_kills','robot_upgrade','robot_custom','mission_clear_count'].includes(node.type)){
      const key=node.type==='pilot_kills'?'pilots':node.type==='mission_clear_count'?'missions':'robots';
      let rows=catalog.targets?.[key]??[];if(key==='missions')rows=rows.filter(r=>missionIds.includes(r.id));
      const selected=node.type==='pilot_kills'?'':node.type==='mission_clear_count'?target.mission_id:target.robot_id;
      controls=key==='missions'?`<input type="search" data-criteria-search="${p}" aria-label="${esc(type?.label??'조건')} 대상 검색" placeholder="이름·ID 검색"><select data-criteria-action="set_target" data-criteria-target="${p}" data-criteria-pool="${key}" data-criteria-node="${p}" aria-label="조건 대상">${targetOptions(rows,selected)}</select>`:targetPickerMarkup(rows,key,p,node.type==='pilot_kills'?target.pilot_ids??[]:selected?[selected]:[]);
      if(node.type==='pilot_kills')controls+='<small>선택한 파일럿의 격추수를 합산합니다. 작품·이미지는 현재 설치 자료의 ID 연결 기준입니다.</small>';
      if(node.type==='robot_upgrade')controls+=`<select data-criteria-action="set_stat" data-criteria-node="${p}" aria-label="개조 항목">${Object.entries(stats).map(([k,v])=>option(k,v,target.stat)).join('')}</select>`;
    }else if(node.type==='global_flag')controls=`<label>플래그 번호<input type="number" min="0" max="1281" data-criteria-action="set_flag" data-criteria-node="${p}" value="${esc(target.flag_id)}"></label>`;
    const number=(v,index)=>`<input type="number" min="0" max="2147483647" step="1" value="${esc(v)}" data-criteria-action="${index===undefined?'set_value':'set_range'}" data-criteria-node="${p}" ${index===undefined?'':`data-criteria-index="${index}"`} aria-label="${index===0?'범위 시작':index===1?'범위 끝':'기준 수치'}">`;
    const valueControl=isBool?`<select data-criteria-action="set_value" data-criteria-boolean="true" data-criteria-node="${p}" aria-label="기준 상태">${option('true','참',String(node.value))}${option('false','거짓',String(node.value))}</select>`:node.comparison==='between'?number(node.value?.[0],0)+' ~ '+number(node.value?.[1],1):number(node.value);
    return `<div class="criteria-atom" data-criteria-leaf="${p}"><select data-criteria-action="set_type" data-criteria-node="${p}" aria-label="분기 조건 종류">${collapsible?menuOrder.map((label,i)=>{const rows=types.filter(t=>typeMenu(t.id)===i);return rows.length?'<optgroup label="'+label+'">'+rows.map(t=>option(t.id,t.label,node.type)).join('')+'</optgroup>':''}).join(''):types.map(t=>option(t.id,t.label,node.type)).join('')}</select>${controls}<select data-criteria-action="set_operator" data-criteria-node="${p}" aria-label="비교 방식">${Object.entries(operators).filter(([k])=>!isBool||['eq','ne'].includes(k)).map(([k,v])=>option(k,v,node.comparison)).join('')}</select>${valueControl}<span>${esc(type?.unit??'')}</span>${action('remove',path,'조건 제거')}</div>`;
  }
  return `<fieldset class="criteria-editor" data-criteria-path="${pathIndex}" ${disabled?'disabled':''}><p class="game-status">추가 분기 조건 · 게임 반영 지원은 적용 전에 검사합니다.</p>${value?render(value,[]):`<p>추가 수치 조건 없음</p><div>${buttons([])}</div>`}</fieldset>`;
}
