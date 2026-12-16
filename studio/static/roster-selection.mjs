import {koreanMenuName,koreanMenuText,createKoreanMenuNameCache,referenceSearchNames,onReferenceNamesChanged} from './menu-korean-labels.mjs';
import {referenceNames} from './reference-names-data.mjs';
import {dedicatedPilotLink,hasRobotPilotLinks,robotPilotLinks} from './roster-dedicated-pilots.mjs';
import {primaryPilotMarkup,bindPrimaryPilotFaces} from './roster-primary-pilot.mjs';
import {openPilotExclusionConfirmation} from './roster-pilot-confirmation.mjs';
import {createRosterKindState} from './roster-kind-state.mjs';
import {createRosterDraft,addRosterUnits,removeRosterUnits,rosterValue,rosterModeSelect,rosterRecipeSelect,renderPreparation} from './campaign-workspace.mjs';
import {rosterPicture} from './roster-presentation.mjs';
import {robotVariantTag,robotVariantLabel} from './robot-variant-tags.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
import {rosterInfinitySnapshotSha,rosterInfinitySnapshotIds} from './roster-infinity-snapshot.mjs';
import {sortieCatalogSha,sortieRoleRows} from './roster-sortie-kinds.mjs';
// A cached roster can outlive its installation. Never request the previous
// portrait while the new name source is pending or unavailable.
const allowFaces=table=>table.status!=='PENDING'&&table.status!=='UNAVAILABLE';
let facesConnected=allowFaces(referenceNames);
onReferenceNamesChanged(table=>{facesConnected=allowFaces(table);});
const sortieRoles=new Map(sortieRoleRows.map(([id,rid,kind])=>[id,{rid,kind}]));
function sortieKind(row,view){
 if(['ship','unit'].includes(row.sortie_kind))return row.sortie_kind;
 const hit=sortieRoles.get(row.id);
 return view.catalog_binding?.sha256===sortieCatalogSha&&hit?.rid===(row.robot_id??row.id)?hit.kind:'unknown';
}
const infinityLabel='30인피니트 모드';
const infinitySnapshotIds=new Map(rosterInfinitySnapshotIds);
function isInfinityRobot(row,view){
 if(typeof row.infinity_mod==='boolean')return row.infinity_mod;
 return view.catalog_binding?.sha256===rosterInfinitySnapshotSha&&infinitySnapshotIds.get(row.id)===(row.robot_id??row.id);
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const robotNameHidden=row=>{
 const name=String(row?.name??'').normalize('NFKC').trim();
 const original=String(row?.source_name??row?.original_name??'').normalize('NFKC').trim();
 return /^\?{3}$/u.test(name)||/^\?{3}$/u.test(original)||row?.name_status==='SOURCE_ANONYMOUS'||
   /^(?:더미|.*\(더미\))$/u.test(name);
};

export function rosterViewFromSaved(view,kind,receipt){
 if(kind!=='robots')return null;
 if(!receipt||receipt.catalog_sha256!==view.catalog_binding?.sha256)return null;
 const values=receipt.values;
 if(values!==null&&(!values||values.catalog_sha256!==receipt.catalog_sha256||
   !Array.isArray(values.added)||!Array.isArray(values.removed)))return null;
 const added=values?.added??[],removed=values?.removed??[];

 const preparation=view.preparation_available?values?.preparation??{enabled:true,unit_limit:20,ship_limit:2}:undefined;
 return {...view,added,removed,pilot_links:receipt.pilot_links??view.pilot_links,saved_catalog_sha256:values?.catalog_sha256,
   addition_modes:values?.addition_modes??{},registration_recipes:values?.registration_recipes??{},preparation};
}
export function createRosterSelection({$,owner,revision,load,save,decorate=v=>v,onChange=()=>{},isBusy=()=>false,onSaveSettled=()=>{},confirmExclusions=openPilotExclusionConfirmation}){
 const names=new WeakMap();let bank=null,active=false,busy=false,epoch=0,documentKey=null,inflight=null,faceVersion=0,faceContext='',prompt=null,approval=null;
 const current=()=>bank?.get('robots'),valid=(key,token)=>active&&owner()===key&&token===epoch;
 const projection=entry=>robotPilotLinks(entry.view,entry.draft);
 const value=entry=>{const base=rosterValue(entry.draft),accepted=projection(entry).accepted;return accepted.length?{...base,accepted_pilot_exclusions:accepted}:base;};
 const dirty=entry=>!!entry?.draft&&!equal(value(entry),entry.saved);
 const ready=()=>active&&!busy&&!isBusy()&&documentKey===owner()&&!!current()?.draft&&!current().loading;
 const notify=()=>onChange();
 const contextAvailable=entry=>!!entry?.draft&&hasRobotPilotLinks(entry.view);
 function resetEntry(entry,view){entry.view=decorate(view,'robots');names.set(entry.view,createKoreanMenuNameCache());entry.draft=createRosterDraft({...view,baseline:view.baseline_status==='VERIFIED'?view.baseline:[]});entry.draft.acceptedPilotExclusions=new Set();entry.saved=value(entry);entry.error=view.saved_catalog_sha256&&view.saved_catalog_sha256!==view.catalog_binding.sha256?'저장 후 원본 목록이 바뀌었습니다. 선택 내용을 다시 확인하세요.':'';entry.conflict=false;entry.leftChecks.clear();entry.rightChecks.clear();entry.autoNotice='';}
 function canAdd(row){const entry=current();return !!row&&!robotNameHidden(row)&&row.addition_supported!==false&&(!dedicatedPilotLink(entry.view,row.id)||contextAvailable(entry));}
 const canRemove=(row,id)=>current().draft.added.has(id)||row?.removal_supported!==false;
 function chosen(entry){return new Set([...entry.draft.baseline].filter(id=>!entry.draft.removed.has(id)).concat([...entry.draft.added]));}
 function visibleRows(entry){const ids=chosen(entry),lookup=new Map(entry.view.pool.map(row=>[row.id,row])),nameFor=names.get(entry.view)??(names.set(entry.view,createKoreanMenuNameCache()),names.get(entry.view)),leftQuery=entry.leftQuery.trim().toLocaleLowerCase(),rightQuery=entry.query.trim().toLocaleLowerCase(),isMod=row=>isInfinityRobot(row,entry.view),match=(row,q)=>!q||[referenceSearchNames(row),nameFor(row),row.id,row.robot_id??'',row.series,isMod(row)?infinityLabel:'',robotVariantTag(row)].join(' ').toLocaleLowerCase().includes(q),visiblePool=entry.view.pool.filter(row=>!ids.has(row.id)&&!robotNameHidden(row));return{ids,isMod,left:[...ids].map(id=>lookup.get(id)??{id,name:id,series:'작품 연결 미확인',removal_supported:false}).filter(row=>!robotNameHidden(row)&&match(row,leftQuery)),visiblePool,pool:visiblePool.filter(row=>(!entry.series||(entry.series===infinityLabel?isMod(row):entry.series===(row.series||'작품 연결 미확인')))&&match(row,rightQuery)),visibleSelected:[...ids].filter(id=>!robotNameHidden(lookup.get(id))).length,visibleAdded:[...entry.draft.added].filter(id=>!robotNameHidden(lookup.get(id))).length,visibleRemoved:[...entry.draft.removed].filter(id=>!robotNameHidden(lookup.get(id))).length};}
 function transferChoices(entry,lists){const addable=lists.pool.filter(row=>canAdd(row)),removable=lists.left.filter(row=>canRemove(row,row.id));return{added:addable.filter(row=>entry.rightChecks.has(row.id)).map(row=>row.id),removed:removable.filter(row=>entry.leftChecks.has(row.id)).map(row=>row.id),addable:addable.length,removable:removable.length};}
 function renderTransfers(entry,blocked,lists){const choices=blocked?null:transferChoices(entry,lists),add=choices?.added.length??0,remove=choices?.removed.length??0,addHint=blocked?'명단을 준비하는 중입니다.':choices.addable?'오른쪽에서 추가할 기체를 체크하세요.':'오른쪽 목록에 추가할 수 있는 기체가 없습니다. 전용기 원본 연결도 확인하세요.',removeHint=blocked?'명단을 준비하는 중입니다.':choices.removable?'왼쪽에서 제외할 기체를 체크하세요.':'왼쪽 목록에 제외할 수 있는 기체가 없습니다.';for(const[id,label,action,count,hint]of[['roster-add','← 추가','오른쪽에서 현재 명단으로 기체 추가',add,addHint],['roster-remove','제외 →','현재 기체 명단에서 제외',remove,removeHint]]){const button=$(id);button.disabled=count===0;button.textContent=count?label+' ('+count+')':label;button.setAttribute('aria-label',count?action+' · '+count+'개':action);button.title=count?'':hint;}$('roster-transfer-hint').textContent=blocked?'명단을 처리하는 중입니다.':[add?'':addHint,remove?'':removeHint].filter(Boolean).join(' ');}
 const faceCurrent=context=>facesConnected&&active&&documentKey===owner()&&context===faceContext&&!current()?.conflict;
 function badge(row,entry){return primaryPilotMarkup(entry.view,row,{recipe:entry.draft.registrationRecipes[row.id]??null,context:faceContext,imagesEnabled:facesConnected&&!entry.conflict});}
 // Both the chart and intermission use this view. Do not reopen the roster:
 // doing so would reset the draft, checks, folded groups and scroll position.
 let stopNames;
 function relabel(){
  const entry=current();
  if(!active||documentKey!==owner()||!entry?.draft)return;
  const rows=new Map(entry.view.pool.map(row=>[row.id,row]));
  for(const side of ['roster-selected','roster-pool']){
   for(const item of $(side).querySelectorAll?.('.roster-robot-row')??[]){
    const id=item.querySelector('input[type=checkbox]')?.value;
    if(!id)continue;
    const row=rows.get(id)??{id},name=koreanMenuName(row)||id;
    const label=item.querySelector('.roster-unit-identity')?.firstChild;
    if(label)label.nodeValue=robotVariantLabel(row,name);
    const image=item.querySelector('.roster-thumbnail');
    if(image)image.alt=name;
    const pilot=item.querySelector('[data-roster-pilot-selection]');
    if(pilot)pilot.innerHTML=badge(row,entry);
   }
  }
 }
 function refreshBadge(id){const entry=current(),row=entry?.view.pool.find(row=>row.id===id),root=$('roster-selected');if(!row||!root?.querySelectorAll)return;const target=[...root.querySelectorAll('[data-roster-pilot-selection]')].find(node=>node.dataset.rosterPilotSelection===id);if(target)target.innerHTML=badge(row,entry);}
 function warning(entry){const p=projection(entry);return p.warnings.length?'저장된 전용 주 파일럿 연결 근거가 바뀌었거나 현재 목록에서 확인되지 않습니다. 기존 기록은 보존했습니다. 기체를 제외하거나 원본 연결을 다시 확인하세요.':'';}
 function render(){const entry=current(),blocked=!ready();faceContext=JSON.stringify([documentKey,epoch,++faceVersion]);$('roster-pool-heading').textContent='기체 후보 목록';$('roster-kind-status').textContent='기체 명단';$('roster-apply').textContent='기체 설정 저장';$('roster-add-mode').hidden=false;$('roster-add-mode-label').hidden=false;$('roster-query').placeholder='기체·ID·참전작 검색';$('roster-query').setAttribute('aria-label','전체 기체 검색');$('roster-error').textContent=entry?.error||(entry?.draft?warning(entry):'');for(const id of ['roster-reset','roster-cancel','roster-apply'])$(id).disabled=blocked||(id==='roster-apply'&&(entry?.conflict||entry?.view?.baseline_status!=='VERIFIED'&&entry?.draft?.removed.size>0));
  if(!entry?.draft){renderTransfers(entry,true);$('roster-selected').innerHTML='';$('roster-pool').innerHTML='';$('roster-selected-count').textContent='';$('roster-pool-count').textContent='';$('roster-baseline').textContent=entry?.loading?'기체 목록을 불러오는 중…':entry?.error||'기체 목록을 확인하세요.';renderPreparation($('roster-baseline'),null);return;}
  const lists=visibleRows(entry),{ids,isMod,left,visiblePool,pool}=lists,nameFor=names.get(entry.view);renderTransfers(entry,blocked,lists);
  function rowMarkup(row,side){const supported=side==='left'?canRemove(row,row.id):canAdd(row),checks=side==='left'?entry.leftChecks:entry.rightChecks,settings=side==='left'&&entry.draft.added.has(row.id)?rosterModeSelect(row.id,entry.draft.additionModes[row.id],blocked)+rosterRecipeSelect(row,entry.draft.registrationRecipes[row.id],blocked):'';return `<label title="${esc(row.id)}" class="roster-robot-row"><input type="checkbox" value="${esc(row.id)}" ${checks.has(row.id)?'checked':''} ${blocked||!supported?'disabled':''}>${rosterPicture(row)}<span class="roster-unit-identity">${esc(robotVariantLabel(row,nameFor(row)||row.id))}<small>${esc(row.robot_id??row.id)} · ${esc(koreanMenuText(row.series||'작품 연결 미확인','한국어 작품명 미연결'))}${isMod(row)?' · '+infinityLabel:''}${side==='left'?' · '+(entry.draft.baseline.has(row.id)?'원본':'추가'):''}${!supported?' · '+(side==='left'?'제외 지원 안 됨':dedicatedPilotLink(entry.view,row.id)&&!contextAvailable(entry)?'전용 파일럿 연결 재확인 필요':'추가 지원 안 됨'):''}</small></span><span class="roster-unit-settings">${settings}<span data-roster-pilot-selection="${esc(row.id)}">${badge(row,entry)}</span></span></label>`;}

  const rows=(items,side)=>[['ship','전함'],['unit','일반 기체'],['unknown','출격 유형 미확인']].map(([type,title])=>{const matching=items.filter(row=>sortieKind(row,entry.view)===type);if(!matching.length)return '';const groups=new Map();for(const row of matching){const series=row.series||'작품 연결 미확인';if(!groups.has(series))groups.set(series,[]);groups.get(series).push(row);}return `<div class="roster-sortie-group" data-sortie-kind="${type}"><h4 class="roster-sortie-heading">${title} · ${matching.length}</h4>${[...groups].sort(([a],[b])=>a.localeCompare(b,'ko')).map(([series,group])=>`<h4 class="series-heading">${esc(koreanMenuText(series,'한국어 작품명 미연결'))} · ${group.length}</h4>${group.map(row=>rowMarkup(row,side)).join('')}`).join('')}</div>`;}).join('');
  $('roster-selected').innerHTML=rows(left,'left')||'<p class="empty-list">선택한 기체가 없습니다.</p>';$('roster-pool').innerHTML=rows(pool,'right')||'<p class="empty-list">검색 결과가 없습니다.</p>';bindPrimaryPilotFaces($('roster-selected'),faceCurrent);bindPrimaryPilotFaces($('roster-pool'),faceCurrent);
  $('roster-query').value=entry.query;$('roster-left-query').value=entry.leftQuery;$('roster-series').innerHTML='<option value="">모든 참전작</option>'+(visiblePool.some(isMod)?'<option value="'+infinityLabel+'">'+infinityLabel+'</option>':'')+[...new Set(visiblePool.map(row=>row.series||'작품 연결 미확인'))].sort((a,b)=>a.localeCompare(b,'ko')).map(series=>`<option value="${esc(series)}">${esc(koreanMenuText(series,'한국어 작품명 미연결'))}</option>`).join('');$('roster-series').value=entry.series;$('roster-add-mode').value=entry.mode;$('roster-selected-count').textContent=`${lists.visibleSelected}개 · 추가 ${lists.visibleAdded} / 제외 ${lists.visibleRemoved}`;$('roster-pool-count').textContent=`${pool.length} / ${visiblePool.length}개`;
  const baseline=entry.view.baseline_status==='VERIFIED',scope=baseline?'원본 확인됨 · 왼쪽은 원본과 편집을 합친 전체 기체 명단':'원본 미확인 · 왼쪽은 편집에서 추가한 기체만 표시',evidence=entry.view.baseline_message||(!baseline?'현재 부대와 분기별 기본 명단을 확인할 수 없습니다.':'');$('roster-baseline').textContent=evidence?scope+' · '+evidence:scope;$('roster-draft-state').textContent=`기체 ${dirty(entry)?'미저장 변경 있음':'저장본과 같음'}${entry.autoNotice?' · '+entry.autoNotice+' 전용 주 파일럿 자동 등록 예정(기존 기록 보존)':''}`;renderPreparation($('roster-baseline'),entry.draft,blocked);
 }
 function cancelPrompt(){const pending=prompt;prompt=null;approval=null;pending?.dispose();}
 async function fetchView({discard=false}={}){if(inflight)return inflight;const key=owner(),token=epoch,requestedRevision=revision?.();let entry=current();if(!entry){entry={kind:'robots',view:null,draft:null,saved:null,query:'',series:'',leftQuery:'',mode:'mission_only',leftChecks:new Set(),rightChecks:new Set(),error:'',conflict:false,loading:false};bank.set('robots',entry);}entry.loading=true;entry.error='';render();const task=(async()=>{try{const view=await Promise.resolve().then(()=>load('robots'));if(!valid(key,token)||current()!==entry)return;if(requestedRevision!==revision?.()){entry.error='편집본 개정이 바뀌었습니다. 기체 명단을 다시 불러오세요.';entry.conflict=true;return;}if(!discard&&dirty(entry)){const next=createRosterDraft({...view,baseline:view.baseline_status==='VERIFIED'?view.baseline:[]});if(!equal(entry.saved,rosterValue(next))){entry.conflict=true;entry.error='다른 창의 저장본이 바뀌었습니다. 미저장 기체 명단을 보존했습니다. 변경 취소로 다시 불러오세요.';}else{entry.view=decorate(view,'robots');names.set(entry.view,createKoreanMenuNameCache());}}else resetEntry(entry,view);}catch(error){if(valid(key,token)&&current()===entry)entry.error=error.message??'기체 명단을 불러오지 못했습니다.';}finally{if(inflight===task)inflight=null;if(valid(key,token)&&current()===entry){entry.loading=false;render();notify();}}})();inflight=task;return task;}
 for(const[id,field,event]of[['roster-query','query','oninput'],['roster-left-query','leftQuery','oninput'],['roster-series','series','onchange'],['roster-add-mode','mode','onchange']])$(id)[event]=()=>{if(current()){current()[field]=$(id).value;render();}};
 for(const[id,field]of[['roster-selected','leftChecks'],['roster-pool','rightChecks']])$(id).onchange=event=>{if(!ready())return;const entry=current(),target=event.target;if(target.type==='checkbox'){target.checked?entry[field].add(target.value):entry[field].delete(target.value);renderTransfers(entry,false,visibleRows(entry));}else if(target.dataset?.rosterMode&&entry.draft.added.has(target.dataset.rosterMode))entry.draft.additionModes[target.dataset.rosterMode]=target.value;else if(target.dataset?.rosterRecipe&&entry.draft.added.has(target.dataset.rosterRecipe)){const choice=target.dataset.rosterRecipe;if(entry.view.pool.find(row=>row.id===choice)?.registration_options?.some(option=>option.id===target.value))entry.draft.registrationRecipes[choice]=target.value;else delete entry.draft.registrationRecipes[choice];target.title=target.selectedOptions?.[0]?.textContent??'';refreshBadge(choice);}};
 function addContext(entry,ids,mode){return JSON.stringify([documentKey,epoch,revision?.(),value(entry),ids.slice().sort(),mode,entry.view.catalog_binding,entry.view.pilot_links,entry.view.dedicated_pilots]);}
 const pilotName=id=>{const link=Object.values(current().view.dedicated_pilots??{}).find(row=>row.pilot_id===id);return koreanMenuName({id,name:link?.name??''})||id;};
 $('roster-add').onclick=()=>{if(!ready())return;const entry=current(),{added}=transferChoices(entry,visibleRows(entry));if(!added.length)return;const mode=$('roster-add-mode').value||entry.mode,context=addContext(entry,added,mode),proposed=structuredClone(entry.draft);addRosterUnits(proposed,added,mode);let links=robotPilotLinks(entry.view,proposed);const authorized=approval?.context===context;const accepted=approval?.pids??[];approval=null;
  if(links.conflicts.length&&!authorized){if(prompt)return;const key=owner(),token=epoch,reference={context,pids:links.conflicts};const stillCurrent=()=>valid(key,token)&&ready()&&current()===entry&&addContext(entry,transferChoices(entry,visibleRows(entry)).added,$('roster-add-mode').value||entry.mode)===reference.context;prompt=confirmExclusions({document:$('roster-add').ownerDocument??globalThis.document,names:links.conflicts.map(pilotName),isCurrent:stillCurrent,onConfirm:()=>{prompt=null;if(!stillCurrent())return;approval=reference;$('roster-add').click();approval=null;},onCancel:()=>{prompt=null;approval=null;}});return;}
  if(authorized){for(const id of accepted)proposed.acceptedPilotExclusions.add(id);links=robotPilotLinks(entry.view,proposed);if(links.conflicts.length)return;}
  proposed.acceptedPilotExclusions=new Set(links.accepted);entry.draft=proposed;entry.mode=mode;entry.error='';entry.autoNotice=[...links.owners].filter(([,ids])=>added.some(id=>ids.has(id))).map(([id])=>pilotName(id)).join(', ');for(const id of added)entry.rightChecks.delete(id);render();};
 $('roster-remove').onclick=()=>{if(!ready())return;const entry=current(),{removed}=transferChoices(entry,visibleRows(entry));if(!removed.length)return;removeRosterUnits(entry.draft,removed);entry.draft.acceptedPilotExclusions=new Set(projection(entry).accepted);for(const id of removed)entry.leftChecks.delete(id);entry.error='';entry.autoNotice='';render();};
 $('roster-reset').onclick=()=>{if(!ready())return;cancelPrompt();const entry=current(),view=entry.view,saved=entry.saved;resetEntry(entry,{...view,added:[],removed:[],addition_modes:{},registration_recipes:{},preparation:view.preparation?{...view.preparation,enabled:false}:undefined});entry.view=view;entry.saved=saved;render();};
 $('roster-cancel').onclick=()=>{if(!ready())return;cancelPrompt();if(current().conflict)return fetchView({discard:true});resetEntry(current(),current().view);render();};
 $('roster-apply').onclick=async()=>{const entry=current();if(!ready()||entry.conflict||entry.view.baseline_status!=='VERIFIED'&&entry.draft.removed.size>0)return;const links=projection(entry);if(!links.available&&[...entry.draft.added].some(id=>!entry.view.added.includes(id)&&dedicatedPilotLink(entry.view,id))){entry.error='전용 주 파일럿 연결을 다시 확인하세요. 기체 제외·취소와 일반 기체 편집은 유지됩니다.';render();return;}if(links.conflicts.length){entry.error='전용 주 파일럿의 기존 제외 효력을 확인한 뒤 기체를 다시 추가하세요.';render();return;}const key=owner(),token=epoch;busy=true;render();notify();let saved=false;try{const result=await save('robots',value(entry));if(!valid(key,token))return;if(!result.ok){entry.error=result.error;return;}saved=true;const view=rosterViewFromSaved(entry.view,'robots',result.roster_saved);if(view)resetEntry(entry,view);else await fetchView({discard:true});}catch(error){if(valid(key,token))entry.error=error.message;}finally{busy=false;if(valid(key,token)){render();notify();if(saved)onSaveSettled();}}};
 return{async open(){if(busy||isBusy())return;cancelPrompt();epoch++;active=true;stopNames??=onReferenceNamesChanged(relabel);busy=false;documentKey=owner();inflight=null;bank=createRosterKindState(documentKey);await fetchView();},close(){if(busy||isBusy())return false;cancelPrompt();active=false;stopNames?.();stopNames=null;epoch++;faceContext='';return true;},render,get kind(){return 'robots'},get active(){return active},get busy(){return busy||active&&!!current()?.loading},snapshot(){return bank?.snapshot()??null},restore(snapshot){if(!snapshot)return;if(snapshot.documentKey!==owner())throw Error('다른 문서의 명단 이력을 복원할 수 없습니다.');cancelPrompt();epoch++;inflight=null;bank.restore(snapshot);bank.select('robots');const entry=current();if(entry){entry.loading=false;if(entry.draft)entry.draft.acceptedPilotExclusions??=new Set();}render();if(!entry?.draft)void fetchView();},dirty(){return !!bank&&dirty(current())},async refresh(){if(!active||busy)return;cancelPrompt();await fetchView();}};
}