import {koreanMenuText} from './menu-korean-labels.mjs';
import {createRosterSelection} from './roster-selection.mjs';
import {observeEditMutations} from './edit-mutation-observer.mjs';
import {decorateRoster} from './roster-presentation.mjs';
import {attachTargetImageFallback} from './criteria-target-picker.mjs';
import {createEditHistory,missionHistoryAvailable} from './edit-history.mjs';
import {prerequisiteGroups} from './campaign-workspace.mjs';

const types={key:'KEY',side:'SIDE',ship:'함내',dlc:'DLC'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sameIds=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&new Set(a).size===a.length&&a.every(id=>b.includes(id));
export const sourceLabel=row=>koreanMenuText(row?.labels?.kr||row?.labels?.en||row?.labels?.jp||row?.id||'연결되지 않음','한국어 지명 미연결 · '+(row?.id??'연결 미확인'));
const originalTitle=view=>view.native_title?.title??view.original.titles[0]??view.mission_id;

export function createMetadataDraft(view){
 const saved=view.metadata??{},shared=view.native_title?.shared_mission_ids??[];
 return {missionId:view.mission_id,title:view.title,category:view.category,
  pointId:saved.location?.point_id??view.native_location?.point_id??'',
  catalogSha256:saved.location?.catalog_sha256??view.location_catalog?.baseline_catalog_sha256,
  titleBindingSha256:view.title_binding_sha256,
  titleAcknowledged:!!saved.title_scope&&saved.title_scope.binding_sha256===view.title_binding_sha256&&sameIds(saved.title_scope.mission_ids,shared)};
}

export function mergeMetadataDraft(before,draft,after){
 const previous=createMetadataDraft(before),next=createMetadataDraft(after);
 for(const field of ['title','category','pointId'])if(draft[field]!==previous[field]){
  next[field]=draft[field];
  if(field==='pointId')next.catalogSha256=draft.catalogSha256;
 }
 if(draft.title!==previous.title||draft.titleAcknowledged!==previous.titleAcknowledged){
  next.titleAcknowledged=draft.titleAcknowledged;next.titleBindingSha256=draft.titleBindingSha256;
 }
 return next;
}

export function metadataOperation(view,draft){
 if(draft.missionId!==view.mission_id)throw Error('미션이 바뀌었습니다. 다시 열어 주세요.');
 if(typeof draft.title!=='string'||!draft.title.trim())throw Error('미션 제목을 입력하세요.');
 if(!Object.hasOwn(types,draft.category))throw Error('미션 유형을 선택하세요.');
 const title=draft.title===originalTitle(view)?null:draft.title;
 const values={title,category:draft.category===view.original.category?null:draft.category,location:null,title_scope:null};
 if(title!==null){
  if(view.native_title?.status!=='resolved'||!view.title_binding_sha256)throw Error('원본 제목 연결을 확인할 수 없습니다. 다시 불러온 뒤 제목을 수정하세요.');
  const shared=view.native_title.shared_mission_ids??[view.mission_id];
  if(shared.length>1){
   if(!draft.titleAcknowledged)throw Error('공유 제목을 사용하는 미션이 함께 바뀌는 범위를 확인하세요.');
   if(draft.titleBindingSha256!==view.title_binding_sha256)throw Error('제목 원본이 바뀌었습니다. 다시 불러와 공유 범위를 확인하세요.');
   values.title_scope={binding_sha256:view.title_binding_sha256,mission_ids:[...shared]};
  }
 }
 const originalPoint=view.native_location?.point_id??'';
 if(draft.pointId!==originalPoint){
  const catalog=view.location_catalog;
  if(catalog?.status!=='VERIFIED_BASELINE')throw Error('원본 지역 자료를 확인할 수 없습니다. 다시 불러오세요.');
  if(draft.catalogSha256!==catalog.baseline_catalog_sha256)throw Error('지역 원본이 바뀌었습니다. 장소를 다시 선택하세요.');
  if(!catalog.points.some(point=>point.id===draft.pointId))throw Error('목록의 실제 지점을 선택하세요.');
  values.location={point_id:draft.pointId,catalog_sha256:catalog.baseline_catalog_sha256};
 }
 return {kind:'set_metadata',mission_id:view.mission_id,values};
}

export function visibleRoster(view,draft,query='',series=''){
 const verified=view.baseline_status==='VERIFIED',baseline=new Set(verified?view.baseline:[]);
 const lookup=new Map(view.pool.map(row=>[row.id,row]));
 const chosenIds=new Set([...baseline].filter(id=>!draft.removed.has(id)).concat([...draft.added]));
 const chosen=[...chosenIds].map(id=>({...lookup.get(id),id,name:lookup.get(id)?.name??id,series:lookup.get(id)?.series??'참전작 확인 필요',original:baseline.has(id)}));
 const q=query.trim().toLocaleLowerCase();
 return {chosen,chosenIds,pool:view.pool.filter(row=>row.addition_supported!==false&&(!series||row.series===series)&&(!q||`${row.name} ${row.series} ${row.id}`.toLocaleLowerCase().includes(q))),
  baselineVerified:verified,originalCount:verified?baseline.size:null};
}

export function createIntermissionSession({projectId,missionId,request,onChange=()=>{},onCommitted=()=>{}}){
 const state={view:null,chart:null,draft:null,busy:false,error:'',chartError:''};
 let epoch=0,alive=true,minimumRevision=0;
 const call=(path,data={})=>request(path,{project_id:projectId,...data});
 async function refresh({preserveDraft=true}={}){
  const token=++epoch;
  const results=await Promise.allSettled([call('/api/campaign/intermission',{mission_id:missionId}),call('/api/campaign/view')]);
  if(!alive||token!==epoch)return false;
  const [mission,chart]=results;
  if(mission.status==='rejected'){state.error=mission.reason?.message??'미션 자료를 불러오지 못했습니다.';onChange(state);return false;}
  const next=mission.value;
  if(next.project_id!==projectId||next.mission_id!==missionId||!Number.isInteger(next.revision)||next.revision<minimumRevision){state.error='현재 저장본과 응답이 다릅니다. 다시 불러오세요.';onChange(state);return false;}
  if(chart.status==='fulfilled'&&chart.value.project?.revision!==next.revision){state.error='다른 창에서 자료가 바뀌었습니다. 다시 불러오세요.';onChange(state);return false;}
  const previous=state.view;
  if(preserveDraft&&state.draft&&previous)state.draft=mergeMetadataDraft(previous,state.draft,next);
  state.view=next;state.chart=chart.status==='fulfilled'?chart.value:null;
  state.chartError=chart.status==='rejected'?String(chart.reason?.message??'차트 연결 확인 필요'):'';
  if(!preserveDraft||!state.draft)state.draft=createMetadataDraft(next);
  state.error='';onChange(state);return true;
 }
 async function edit(operation,{discardMetadataDraft=false}={}){
  if(state.busy||!state.view)return {ok:false,error:'자료를 불러오거나 저장하는 중입니다.'};
  epoch++;state.busy=true;onChange(state);
  try{
   const result=await call('/api/campaign/edit',{revision:state.view.revision,operation});
   if(Number.isSafeInteger(result.project?.revision)&&result.project.revision>state.view.revision&&alive)onCommitted({project_id:projectId,mission_id:missionId,revision:result.project.revision});
   if(result.project?.revision)minimumRevision=result.project.revision;
   if(discardMetadataDraft)state.draft=null;
   const loaded=await refresh({preserveDraft:!discardMetadataDraft});
   return {ok:true,refreshPending:!loaded,...(result.roster_saved?{roster_saved:result.roster_saved}:{})};
  }catch(error){
   await refresh();
   return {ok:false,error:error.message??'저장하지 못했습니다. 다시 불러온 뒤 확인하세요.'};
  }finally{state.busy=false;onChange(state)}
 }
 return {state,refresh,edit,dispose(){alive=false;epoch++}};
}

export function mountIntermission(){
 mountDismissibleNotices(document);attachTargetImageFallback(document);
 const $=id=>document.getElementById(id),boot=window.intermissionBoot??{};
 const projectId=boot.project_id??boot.project?.project_id,missionId=boot.mission_id;
 const historyQuery=new URLSearchParams(typeof location==='undefined'?'':location.search??'');
 const historyDocument=historyQuery.get('history_document')??undefined,historySession=historyQuery.get('history_session')??undefined;
 const historyBinding={history_document:historyDocument,history_session:historySession};
 const sameHistoryDocument=data=>(historyDocument===undefined||data.history_document===historyDocument)&&(historySession===undefined||data.history_session===historySession);
 let session,parents=null,parentRevision=null,parentMode='all';
 const notify=message=>{renderClosableMessage($('toast'),message);clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('toast').hidden=true,6500)};
 async function request(path,data){
  let response;try{response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Editor-Token':window.intermissionToken},body:JSON.stringify(data)})}catch{throw Error('에디터 연결을 확인한 뒤 다시 불러오세요.')}
  let result;try{result=await response.json()}catch{throw Error('자료를 읽지 못했습니다. 에디터를 다시 열어 주세요.')}
  if(!response.ok)throw Error(result.error??'요청을 처리하지 못했습니다. 다시 불러오세요.');return result;
 }
 const titleOf=id=>session.state.chart?.nodes.find(row=>row.id===id)?.title??id;
 function originalPointLabel(view){return sourceLabel(view.native_location?.region)+' · '+sourceLabel(view.native_location?.point)}
 function currentPointLabel(view,id){const point=view.location_catalog.points.find(row=>row.id===id);return point?`${sourceLabel(view.location_catalog.regions.find(row=>row.id===point.region_id))} · ${sourceLabel(point)}`:id||'원본 유지'}
 function metadataFields(){
  const {view,draft}=session.state;if(!view||!draft)return;
  $('edit-title').value=draft.title;$('edit-category').value=draft.category;
  $('shared-title-ack').checked=draft.titleAcknowledged;
  renderLocations();
 }
 function renderLocations(){
  const {view,draft}=session.state,catalog=view.location_catalog;
  const point=catalog.points.find(row=>row.id===draft.pointId);
  const selectedRegion=$('region-select').value||point?.region_id||view.native_location?.region_id||'';
  const rq=$('region-query').value.trim().toLocaleLowerCase(),pq=$('point-query').value.trim().toLocaleLowerCase();
  const regions=catalog.regions.filter(row=>row.id===selectedRegion||!rq||`${sourceLabel(row)} ${Object.values(row.labels??{}).join(' ')} ${row.id}`.toLocaleLowerCase().includes(rq));
  $('region-select').innerHTML='<option value="">모든 지역</option>'+regions.map(row=>`<option value="${esc(row.id)}">${esc(sourceLabel(row))}</option>`).join('');
  $('region-select').value=selectedRegion;
  const points=catalog.points.filter(row=>(!selectedRegion||row.region_id===selectedRegion)&&(row.id===draft.pointId||!pq||`${row.search_text??''} ${Object.values(row.labels??{}).join(' ')} ${sourceLabel(row)} ${row.id}`.toLocaleLowerCase().includes(pq)));
  $('point-select').innerHTML='<option value="">지점을 선택하세요</option>'+points.map(row=>`<option value="${esc(row.id)}">${esc(sourceLabel(row))} · ${esc(row.id)}</option>`).join('');
  $('point-select').value=draft.pointId;
  const unavailable=catalog.status!=='VERIFIED_BASELINE';
  for(const id of ['region-query','point-query','region-select','point-select'])$(id).disabled=unavailable||session.state.busy;
 }
 function ruleRow(row){
  const names={'MISSION-CLEAR':'미션 클리어','GLOBAL-FLAG':'공유 상태','CLEAR-FLAG':'상태 설정','CLOSE-FLAG':'상태 닫기','ALWAYS-TRUE':'항상 충족'};
  const refs=(row.name_fields??[]).filter(Boolean).map(name=>esc(titleOf(name))).join(' · ');
  const operand=Number.isFinite(row.operand)?` · 값 ${row.operand}`:'';
  return `<div class="rule-row">${esc(names[row.tag]??row.tag??'원본 조건')}${refs?' · '+refs:''}${operand}<small>${row.opcode===null?'해석이 끝나지 않은 원본 명령 · 보존':''}</small></div>`;
 }
 function renderRules(view){
  $('parent-summary').textContent=view.prerequisites?`${view.prerequisites.mode==='all'?'모두 클리어':'하나 이상 클리어'} · ${view.prerequisites.mission_ids.map(titleOf).join(' / ')||'선택 없음'}`:'추가로 저장한 선행 미션이 없습니다. 원본 조건을 유지합니다.';
  $('native-conditions').innerHTML=(view.native_rules?.conditions??[]).map(array=>`<h3>원본 조건 묶음 ${array.array_index+1}</h3><p class="muted">A 중 하나 또는 B 모두와 C 중 하나의 조합으로 판정합니다. 비어 있는 원본 배열은 그대로 유지합니다.</p><div class="condition-grid">${['A','B','C'].map(group=>`<section class="condition-group"><h4>${group==='A'?'A · 하나 이상':group==='B'?'B · 모두':'C · 하나 이상'}</h4>${array.entries.filter(row=>row.selector_group===group).map(ruleRow).join('')||'<p class="muted">조건 없음</p>'}</section>`).join('')}</div>${array.entries.filter(row=>!['A','B','C'].includes(row.selector_group)).map(ruleRow).join('')}`).join('')||'<p class="muted">연결된 원본 조건이 없습니다.</p>';
  $('native-effects').innerHTML='<h3>원본 완료 효과</h3><div class="effect-list">'+((view.native_rules?.effects??[]).map(ruleRow).join('')||'<p class="muted">완료 효과 없음</p>')+'</div>';
 }
 const rosterSelection=createRosterSelection({$,owner:()=>historyDocument??projectId+':'+missionId,revision:()=>session.state.view?.revision,
  load:async()=>{const view=await request('/api/campaign/roster',{project_id:projectId,mission_id:missionId,include_presentation:true});
   return decorateRoster(view,{robots:view.robot_targets});},
  save:(_kind,values)=>session.edit({kind:'set_roster',mission_id:missionId,values}),isBusy:()=>session.state.busy,onChange:()=>publishHistory()});
 function render(){
  const state=session.state,view=state.view;
  $('load-error').hidden=!state.error;$('load-error').textContent=state.error?`${state.error} 원본 차트에서 미션을 다시 선택하거나 다시 불러오세요.`:'';
  $('save-state').textContent=state.busy?'저장 중…':state.error?'불러오기 실패 · 연결 확인 필요':view?`저장본 ${view.revision} · 변경은 프로젝트 편집본으로 보관됩니다.`:'자료를 불러오는 중…';
  $('reload-view').disabled=state.busy;$('roster-reload').disabled=state.busy;
  if(!view)return;$('workspace').hidden=false;
  const protagonist={male:'엣지',female:'아즈',edge:'엣지',az:'아즈'}[view.protagonist];
  $('page-title').textContent=view.title;$('mission-identity').textContent=protagonist?`${protagonist} · 미션 설정`:'미션 설정';
  $('mission-diagnostic').textContent=`원본 미션 ID · ${view.mission_id}`;
  $('original-title').textContent=`원본 · ${originalTitle(view)}`;
  $('original-category').textContent=`원본 · ${types[view.original.category]??'분류 확인 필요'}`;
  $('original-location').textContent=`원본 · ${originalPointLabel(view)}`;
  const shared=view.native_title?.shared_mission_ids??[];
  $('shared-title').hidden=shared.length<2;$('shared-title-list').textContent=shared.map(id=>`${titleOf(id)} (${id})`).join(' / ');
  $('category-capability').textContent=(view.category_capabilities?.allowed_categories??[]).length?'KEY·SIDE 표식과 집계 변경 후보를 만들 수 있습니다. 게임의 진행·표시 확인이 필요합니다.':'원본의 유형별 처리 확인이 필요합니다. 여기서는 편집 설정을 저장합니다.';
  $('location-status').textContent=view.location_catalog.status==='VERIFIED_BASELINE'?`원본 ${view.location_catalog.regions.length}개 지역 · ${view.location_catalog.points.length}개 지점. 장소 변경의 게임 반영은 검증 중입니다.`:'원본 지역 자료가 현재 설치와 일치하는지 확인하지 못했습니다. 다시 불러와 확인하세요.';
  for(const [id,text] of [['source-title-value',originalTitle(view)],['saved-title-value',view.metadata.title??'원본 유지'],['source-category-value',types[view.original.category]??view.original.category],['saved-category-value',types[view.metadata.category]??'원본 유지'],['source-location-value',originalPointLabel(view)],['saved-location-value',view.metadata.location?currentPointLabel(view,view.metadata.location.point_id):'원본 유지']])$(id).textContent=text;
  $('source-status').textContent=(view.source_messages??[]).join(' · ');
  $('metadata-fields').disabled=state.busy;$('open-parent-picker').disabled=state.busy||!state.chart;
  metadataFields();renderRules(view);if(!rosterSelection.active)void rosterSelection.open();else rosterSelection.render();publishHistory();
 }
 session=createIntermissionSession({projectId,missionId,request,onChange:render,onCommitted:data=>{if(window.parent!==window)window.parent.postMessage({kind:'intermission-project-saved',...data},location.origin)}});
 for(const [id,path] of [['back-native','/srw30-web-demo/studio/chart.html'],['back-chart','/srw30-web-demo/studio/chart.html']])$(id).href=`${path}?project=${encodeURIComponent(projectId??'')}`;
 $('edit-title').oninput=()=>{session.state.draft.title=$('edit-title').value;session.state.draft.titleAcknowledged=false;$('shared-title-ack').checked=false};
 $('edit-category').onchange=()=>{session.state.draft.category=$('edit-category').value};
 $('shared-title-ack').onchange=()=>{session.state.draft.titleAcknowledged=$('shared-title-ack').checked;session.state.draft.titleBindingSha256=session.state.view.title_binding_sha256};
 $('restore-title').onclick=()=>{session.state.draft.title=originalTitle(session.state.view);session.state.draft.titleAcknowledged=false;metadataFields()};
 $('metadata-cancel').onclick=()=>{session.state.draft=createMetadataDraft(session.state.view);$('region-select').value='';metadataFields();$('metadata-error').textContent=''};
 $('restore-metadata').onclick=()=>{const view=session.state.view;session.state.draft={...createMetadataDraft(view),title:originalTitle(view),category:view.original.category,pointId:view.native_location?.point_id??'',catalogSha256:view.location_catalog.baseline_catalog_sha256,titleAcknowledged:false};$('region-select').value='';metadataFields();notify('원본 기본 정보를 초안에 불러왔습니다. 저장하면 편집본에 반영됩니다.')};
 for(const id of ['region-query','point-query'])$(id).oninput=renderLocations;
 $('region-select').onchange=()=>{session.state.draft.pointId='';$('point-query').value='';renderLocations()};
 $('point-select').onchange=()=>{session.state.draft.pointId=$('point-select').value;session.state.draft.catalogSha256=session.state.view.location_catalog.baseline_catalog_sha256};
 $('metadata-form').onsubmit=async event=>{event.preventDefault();$('metadata-error').textContent='';try{const result=await session.edit(metadataOperation(session.state.view,session.state.draft),{discardMetadataDraft:true});if(!result.ok)$('metadata-error').textContent=result.error;else notify(result.refreshPending?'저장했습니다. 다시 불러와 최신 저장본을 확인하세요.':'기본 정보를 편집본에 저장했습니다.')}catch(error){$('metadata-error').textContent=error.message}};
 $('reload-view').onclick=async()=>{await session.refresh();await rosterSelection.refresh()};$('roster-reload').onclick=()=>rosterSelection.refresh();
 function parentRows(){
  const chart=session.state.chart,groups=prerequisiteGroups(chart.nodes,missionId,chart.anchors?.terminal,$('prerequisite-query').value);
  $('prerequisite-groups').innerHTML=Object.entries(groups).map(([type,rows])=>`<section><h3>${types[type]} <small>${rows.length}</small></h3><div>${rows.sort((a,b)=>Number(parents.has(b.id))-Number(parents.has(a.id))).map(row=>`<label><input type="checkbox" value="${esc(row.id)}" ${parents.has(row.id)?'checked':''}><span>${esc(row.title)}</span></label>`).join('')||'<p class="empty-list">미션 없음</p>'}</div></section>`).join('');
  const known=new Set(Object.values(groups).flat().map(row=>row.id));
  $('prerequisite-count').textContent=`선택 ${parents.size}개${[...parents].some(id=>!known.has(id))?' · 검색 밖의 기존 참조 유지':''}`;
 }
 $('open-parent-picker').onclick=()=>{const state=session.state;if(!state.chart)return;parents=new Set(state.view.prerequisites?.mission_ids??[]);parentRevision=state.view.revision;$('prerequisite-owner').textContent=state.view.title;$('prerequisite-query').value='';parentMode=state.view.prerequisites?.mode??'all';$('prerequisite-mode').value=parentMode;$('prerequisite-error').textContent='';parentRows();$('prerequisite-dialog').showModal();$('prerequisite-query').focus()};
 $('prerequisite-query').oninput=parentRows;
 $('prerequisite-groups').onchange=event=>{if(event.target.type==='checkbox'){event.target.checked?parents.add(event.target.value):parents.delete(event.target.value);parentRows()}};
 $('prerequisite-reset').onclick=()=>{const visible=new Set(Object.values(prerequisiteGroups(session.state.chart.nodes,missionId,session.state.chart.anchors?.terminal)).flat().map(row=>row.id));parents=new Set([...parents].filter(id=>!visible.has(id)));parentMode='all';$('prerequisite-mode').value=parentMode;parentRows()};
 $('prerequisite-close').onclick=()=>{if(!session.state.busy)$('prerequisite-dialog').close()};
 $('prerequisite-dialog').addEventListener('cancel',event=>{if(session.state.busy)event.preventDefault()});
 $('prerequisite-apply').onclick=async()=>{if(session.state.busy)return;if(parentRevision!==session.state.view.revision){$('prerequisite-error').textContent='저장본이 바뀌었습니다. 닫은 뒤 다시 선택하세요.';return}
  $('prerequisite-apply').disabled=true;$('prerequisite-reset').disabled=true;try{const result=await session.edit({kind:'set_prerequisites',mission_id:missionId,mode:$('prerequisite-mode').value,mission_ids:[...parents].sort()});if(result.ok){$('prerequisite-dialog').close();notify('선행 조건을 편집본에 저장했습니다.')}else $('prerequisite-error').textContent=result.error}finally{$('prerequisite-apply').disabled=false;$('prerequisite-reset').disabled=false}};

 const localHistory=createEditHistory();localHistory.reset(missionId);let historyRevision=null,historyRunning=false;
 const localSnapshot=()=>({draft:session.state.draft,rosterState:rosterSelection.snapshot(),parents,parentMode});
 const fingerprint=value=>JSON.stringify(value,(_,v)=>v instanceof Set?[...v].sort():v);
 function hasLocalChanges(){const state=session.state;if(!state.view)return false;
  return fingerprint(state.draft)!==fingerprint(createMetadataDraft(state.view))||rosterSelection.dirty()||!!(parents&&$('prerequisite-dialog').open&&(fingerprint([...parents].sort())!==fingerprint([...(state.view.prerequisites?.mission_ids??[])].sort())||parentMode!==(state.view.prerequisites?.mode??'all')));
 }
 function historyAllowed(action){return !session.state.busy&&!rosterSelection.busy&&!historyRunning&&!!session.state.view&&(localHistory[action==='undo'?'canUndo':'canRedo']||(!hasLocalChanges()&&missionHistoryAvailable(session.state.chart?.project,missionId,action)));}
 function publishHistory(){if(!session?.state.view)return;const view=session.state.view;
  if(historyRevision!==view.revision){historyRevision=view.revision;localHistory.reset(missionId);}
  if(window.parent!==window)window.parent.postMessage({kind:'campaign-status',project_id:projectId,history_scope:'intermission',history_owner:missionId,...historyBinding,name:view.title,revision:view.revision,saving:session.state.busy||historyRunning,ready:true,can_undo:historyAllowed('undo'),can_redo:historyAllowed('redo'),game_apply_available:false},location.origin);
 }
 function restoreLocal(value){session.state.draft=value.draft;rosterSelection.restore(value.rosterState);parents=value.parents;parentMode=value.parentMode;render();if(parents&&$('prerequisite-dialog').open){$('prerequisite-mode').value=parentMode;parentRows();}}
 const localTargets='#metadata-fields,#restore-title,#metadata-cancel,#restore-metadata,#roster-selected,#roster-pool,#roster-baseline,[data-preparation],#roster-add,#roster-remove,#roster-reset,#roster-cancel,#prerequisite-groups,#prerequisite-mode,#prerequisite-reset';
 observeEditMutations({root:document,match:event=>!!event.target.closest(localTargets),
  enabled:()=>!historyRunning&&!session.state.busy&&!!session.state.view,getOwner:()=>missionId,
  getRevision:()=>session.state.view?.revision,getValue:localSnapshot,
  onChange:(before,owner)=>{localHistory.push(before,owner);publishHistory()}});
 $('prerequisite-mode').addEventListener('change',()=>{parentMode=$('prerequisite-mode').value});
 window.addEventListener('message',async event=>{const data=event.data;
  if(window.parent!==window&&event.source===parent&&event.origin===location.origin&&data?.kind==='campaign-history-activate'&&data.project_id===projectId&&data.history_owner===missionId&&sameHistoryDocument(data)){
   publishHistory();if(Number.isSafeInteger(data.canonical_revision)&&data.canonical_revision>(session.state.view?.revision??-1))await session.refresh();return;
  }
  if(window.parent===window||event.source!==parent||event.origin!==location.origin||data?.kind!=='campaign-global-action'||data.project_id!==projectId||typeof data.request_id!=='string'||data.request_id.length>100)return;
  const reply={kind:'campaign-global-result',project_id:projectId,history_owner:missionId,...historyBinding,request_id:data.request_id};
  try{if(data.history_scope!=='intermission'||data.history_owner!==missionId||!sameHistoryDocument(data)||data.history_revision!==session.state.view?.revision)throw Error('인터미션 대상이나 개정이 바뀌었습니다.');
   if(!['undo','redo'].includes(data.action)||!historyAllowed(data.action))throw Error('현재 미션에서 되돌릴 변경이 없습니다.');
   const value=localHistory[data.action](localSnapshot(),missionId);
   if(value){historyRunning=true;restoreLocal(value);reply.result={local:true};}
   else {const result=await session.edit({kind:data.action});if(!result.ok)throw Error(result.error);reply.result=result;}
  }catch(error){reply.error=error.message}finally{historyRunning=false;publishHistory();parent.postMessage(reply,location.origin)}
 });
 window.addEventListener('pagehide',()=>{rosterSelection.close();session.dispose()});
 window.addEventListener('beforeunload',event=>{const state=session.state;if(!state.view)return;const baseline=createMetadataDraft(state.view);let dirty=['title','category','pointId','titleAcknowledged'].some(field=>state.draft?.[field]!==baseline[field]);
  dirty ||= rosterSelection.dirty();
  if(dirty){event.preventDefault();event.returnValue=''}});
 if(!projectId||!missionId){$('load-error').hidden=false;$('load-error').textContent='선택한 프로젝트와 미션을 확인할 수 없습니다. 차트에서 미션을 다시 선택하세요.';$('save-state').textContent='연결 확인 필요';return}
 session.refresh().catch(error=>{session.state.error=error.message;render()});
 return session;
}

if(typeof window!=='undefined'&&typeof document!=='undefined'&&window.intermissionBoot)mountIntermission();
import {renderClosableMessage,mountDismissibleNotices} from './notice_actions.mjs';
