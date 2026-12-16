import {hiddenAnonymousDummy} from "../anonymous-dummy-labels.mjs";
import {referenceSearchNames} from '../menu-korean-labels.mjs';
import {robotInfoButton,bindRobotInfo} from './robot_info.mjs';
import {robotVariantTag} from '../robot-variant-tags.mjs';
import {unitPresentation} from './unit_index.mjs';
import {koreanName,unitImageMarkup} from './unit_display.mjs';
import {catalogIDs,choiceIDs,catalogEntry,unitRobotChoice,applyRobotChoice,pilotChoiceRows,pilotChoiceHint} from './installed_catalog.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function robotPresentation(w,id,entry){
  const p=unitPresentation(w,{robot_id:id,pilot_id:null});
  const robot=id!=='rid_Invalid'&&entry?.presentation===true&&!/\((?:연출용|더미)\)$/u.test(p.robot)
    ?p.robot+' (연출용)':p.robot;
  return {...p,robot};
}
export function robotCatalogGroups(w,query=''){
  const normalize=v=>String(v).normalize('NFKC').toLocaleLowerCase().replace(/\s/g,'');
  const q=normalize(query),groups=new Map(),allowed=new Set(choiceIDs(w,'robot_id'));
  for(const id of catalogIDs(w,'robot_id',{includeDisabled:true})){
    const entry=catalogEntry(w,id);
    if(entry&&hiddenAnonymousDummy({...entry,id,robot_id:entry.robot_id??entry.id}))continue;
    const p=robotPresentation(w,id,entry);
    const pilotRows=pilotChoiceRows(w,id).filter(row=>row.confirmed),pilots=pilotRows.map(row=>row.label);
    const hasKnownPilot=pilots.some(name=>!/^파일럿 (미연결|미상)(?:\s|·|$)/.test(name));
    const robot=p.robot;
    const tag=robot.endsWith(' (더미)')?'':robotVariantTag(catalogEntry(w,id)??id);
    if(q&&!normalize([id,robot,p.series,p.aliases,tag,...pilotRows.map(row=>referenceSearchNames(row,row.label))].join(' ')).includes(q))continue;
    if(!groups.has(p.series))groups.set(p.series,[]);
    groups.get(p.series).push({id,robot,tag,series:p.series,pilots,selectable:allowed.has(id),pilotHint:pilots.length?'원본 탑승 파일럿 확인':'탑승 관계 확인중'});
  }
  return [...groups].map(([series,robots])=>({series,robots})).sort((a,b)=>
    (a.series==='참전작 미분류')-(b.series==='참전작 미분류')||a.series.localeCompare(b.series,'ko'));
}
const pickerName=(w,id)=>id?robotPresentation(w,id,catalogEntry(w,id)).robot:koreanName(w,id);
const selectedTag=(w,id)=>{if(id&&pickerName(w,id).endsWith(' (더미)'))return '';const tag=robotVariantTag(catalogEntry(w,id)??id);return tag?' ['+tag+']':'';};
const robotLabelMarkup=name=>name.endsWith(' (연출용)')?`${esc(name.slice(0,-6))} <span class="robot-presentation-tag">(연출용)</span>`:esc(name);
export function chooseRobotDraft(w,draft,id){
  if(id&&!choiceIDs(w,'robot_id').includes(id))throw new Error('연결된 목록에서 선택 가능한 기체를 선택하세요.');
  return applyRobotChoice(w,draft,id);
}
export function robotCatalogMarkup(w,query='',selected=''){
  const groups=robotCatalogGroups(w,query);
  return groups.map(g=>`<details class="robot-catalog-group" ${query.trim()?'open':''}><summary class="robot-catalog-heading"><span class="unit-work-tag">${esc(g.series)}</span><small>${g.robots.length}개</small></summary><div class="robot-catalog-grid">${g.robots.map(r=>`<article class="robot-catalog-item"><button type="button" data-robot-choice="${esc(r.id)}" class="robot-choice-card ${r.id===selected?'selected':''}" aria-pressed="${r.id===selected}" title="${esc(r.selectable?r.robot:'개별 기체 연결이 불분명하여 선택을 보류합니다.')}" ${r.selectable?'':'disabled'}><span class="robot-card-image">${unitImageMarkup(r.id,r.robot)||'<span class="robot-no-image">이미지 없음</span>'}</span><strong class="robot-card-name">${robotLabelMarkup(r.robot)}${r.tag?' ['+esc(r.tag)+']':''}</strong><span class="robot-card-pilot">${esc(r.selectable?(r.pilots.join(' · ')||r.pilotHint):'개별 기체 확인중 · 선택 보류')}</span><small class="robot-card-id">${esc(r.selectable?'(설치 기체)':'(개별 연결 확인중)')}</small></button><div class="robot-card-actions">${robotInfoButton(r.id,r.robot)}</div></article>`).join('')}</div></details>`).join('')||'<p>검색 조건에 맞는 기체가 없습니다.</p>';
}

export function bindPilotChoices(scope,w,unit,query=''){
  const select=scope.querySelector('#battle-pilot_id');if(!select)return;
  const choice=scope.querySelector('#battle-robot_id')?.value??unitRobotChoice(unit);
  const current=choice===unitRobotChoice(unit??{})?(select.value||unit?.pilot_id||null):null,q=query.trim().toLocaleLowerCase();
  const rows=pilotChoiceRows(w,choice,current);
  const shown=rows.filter(row=>row.id===current||!q||referenceSearchNames(row,row.label).toLocaleLowerCase().includes(q));
  select.innerHTML='<option value="">파일럿 미연결</option>'+shown.map(row=>`<option value="${esc(row.id)}" ${row.id===current?'selected':''}>${esc(row.label)}</option>`).join('');
  const entry=catalogEntry(w,choice),locked=entry?.pilot_selection_policy==='MOD_DEFAULT_LOCKED'||['V','X','T','VXT','Y'].includes(entry?.source_tag)||(entry?.pilot_evidence??[]).some(e=>e.kind==='MOD_DEFAULT_OWNER');
  select.disabled=locked;
  if(locked&&shown.length===1)select.value=shown[0].id;
  let hint=scope.querySelector('[data-pilot-relation-hint]');
  if(!hint){hint=document.createElement('small');hint.dataset.pilotRelationHint='';select.insertAdjacentElement('afterend',hint);}
  hint.textContent=pilotChoiceHint(w,choice);
}
export function robotPickerMarkup(w,selected=''){
  const name=pickerName(w,selected);
  return `<section class="robot-picker" aria-label="기체 및 파일럿 변경하기"><label for="battle-robot-search">기체 및 파일럿 변경하기</label><div class="robot-picker-controls"><input id="battle-robot-search" role="combobox" aria-haspopup="dialog" aria-expanded="false" aria-controls="battle-robot-results" placeholder="기체 · 파일럿 · 참전작"><button type="button" data-robot-search>검색</button><button type="button" data-robot-list>목록</button></div><p class="robot-picker-current">선택 기체 · <span id="battle-robot-current" class="unit-name-line">${unitImageMarkup(selected,name)}<span>${esc(name+selectedTag(w,selected))}</span></span></p><div id="battle-robot-results" class="robot-picker-results" role="dialog" aria-label="기체 선택 목록" hidden><div class="robot-picker-top"><button type="button" data-robot-clear>선택 해제</button><button type="button" data-robot-close>닫기</button></div><div id="battle-robot-catalog"></div></div></section>`;
}
export function bindRobotPicker(properties,w,onChoose=()=>{}){
  const root=properties.querySelector('.robot-picker'),input=root.querySelector('#battle-robot-search');
  const results=root.querySelector('#battle-robot-results'),catalog=root.querySelector('#battle-robot-catalog');
  const store=properties.querySelector('#battle-robot_id'),draft={robot_id:store.value||null};
  const close=()=>{results.hidden=true;input.setAttribute('aria-expanded','false');input.focus({preventScroll:true});};
  const choose=id=>{chooseRobotDraft(w,draft,id);const name=pickerName(w,id);if(id&&![...store.options].some(o=>o.value===id))store.add(new Option(name,id));store.value=id;const current=root.querySelector('#battle-robot-current');current.innerHTML=unitImageMarkup(id,name)+`<span>${esc(name+selectedTag(w,id))}</span>`;close();onChoose();};
  const show=query=>{results.hidden=false;input.setAttribute('aria-expanded','true');catalog.innerHTML=robotCatalogMarkup(w,query,store.value);catalog.querySelectorAll('[data-robot-choice]').forEach(b=>b.onclick=()=>choose(b.dataset.robotChoice));bindRobotInfo(catalog);};
  input.oninput=()=>show(input.value);
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();show(input.value);}else if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='ArrowDown'){e.preventDefault();show(input.value);(catalog.querySelector('[data-robot-choice]')??input).focus();}};
  results.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close();}};
  root.querySelector('[data-robot-search]').onclick=()=>show(input.value);
  root.querySelector('[data-robot-list]').onclick=()=>show('');
  root.querySelector('[data-robot-close]').onclick=close;
  root.querySelector('[data-robot-clear]').onclick=()=>choose('');
}
