import {missionTypeLabel,missionTypeSearch} from './mission-type-labels.mjs';
import {createRosterSelection} from './roster-selection.mjs';
import {observeEditMutations} from './edit-mutation-observer.mjs';
import {createEditHistory} from './edit-history.mjs';
import {decorateRoster} from './roster-presentation.mjs';
import {attachTargetImageFallback} from './criteria-target-picker.mjs';
import {missionType} from './campaign-view.mjs';
import {mountCopyPoints} from './campaign-copy-points.mjs';

export function withRosterEdit(view,response,missionId){
  const old=view.project, project=response.project, before=view.chart_draft, draft=response.chart_draft;
  if(response.roster_mission!==missionId||project?.project_id!==old.project_id||
    project.revision!==old.revision||project.source_sha256!==old.source_sha256||
    !draft?.id||(before&&draft.id!==before.id)||draft.base_revision!==(before?.base_revision??old.revision)||
    draft.revision!==(before?.revision??0)+1){
    throw Error('참전 명단 저장 응답의 차트가 다릅니다. 최신 작업을 다시 여세요.');
  }
  // Only the project and edited indicators change in the editable projections.
  const updateNodes=nodes=>nodes?.map(node=>(node.logical_id??node.id)===missionId
    ? {...node,edited:Boolean(node.created||Object.hasOwn(project.state.missions,missionId))}:node);
  const updateView=part=>({...part,project,nodes:updateNodes(part.nodes),removed_nodes:updateNodes(part.removed_nodes)});
  const next={...updateView(view),chart_draft:draft};
  if(view.editable_timeline)next.editable_timeline=updateView(view.editable_timeline);
  if(view.original_timeline){
    next.original_timeline={...view.original_timeline,project:{...project,state:view.original_timeline.project.state}};
  }
  return next;
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const copyTypes=new Set(['key','side','ship','dlc']);
const openingRoutes={m0_01_1001:'지상',m0_10_0601:'우주'};
function prerequisiteLabels(nodes){
  const counts=new Map();for(const n of nodes)counts.set(n.title,(counts.get(n.title)??0)+1);
  return new Map(nodes.map(n=>[n.id,counts.get(n.title)>1?`${n.title} (${openingRoutes[n.id]??n.id})`:n.title]));
}
export function prerequisiteGroups(nodes,owner,terminal,query=''){
  const result={key:[],side:[],ship:[],dlc:[]},q=query.trim().toLocaleLowerCase(),labels=prerequisiteLabels(nodes);
  for(const n of nodes)if(n.id!==owner&&n.id!==terminal&&(!q||[labels.get(n.id),n.id,missionTypeSearch(n.category),...(n.original_titles??[])].join(' ').toLocaleLowerCase().includes(q))){
    const type=missionType(n);if(copyTypes.has(type))result[type].push(n);
  }
  return result;
}
export function templateMissions(nodes,query='',authoring=null){
  const seen=new Set(),rows=[],q=query.trim().toLocaleLowerCase();
  for(const n of nodes){
    const id=n.logical_id??n.id;
    if(n.created && authoring?.created?.[id]?.independent && !authoring.removed?.includes(id) && !seen.has(id)){
      seen.add(id);rows.push({...n,id});continue;
    }
    if(n.created||typeof id!=='string'||!id||seen.has(id)||!copyTypes.has(missionType(n)))continue;
    if(!Array.isArray(n.contexts)||n.contexts.length!==1||typeof n.contexts[0]!=='string')continue;
    const context=n.contexts[0];
    if(!/^[A-Za-z0-9_]{1,15}$/.test(context)||!context.startsWith(id)||!/^[a-z]?$/.test(context.slice(id.length)))continue;
    seen.add(id);rows.push({...n,id});
  }
  return rows.sort((a,b)=>a.title.localeCompare(b.title,'ko')||a.id.localeCompare(b.id)).filter(n=>!q||
    [n.title,n.id,...(n.original_titles??[])].join(' ').toLocaleLowerCase().includes(q)||
    q===missionTypeLabel(n.category).toLocaleLowerCase());
}
export const createRosterDraft=view=>({baseline:new Set(view.baseline),added:new Set(view.added),removed:new Set(view.removed),sha:view.catalog_binding.sha256,additionModes:{...(view.addition_modes??{})},registrationRecipes:{...(view.registration_recipes??{})},...(view.preparation_available&&view.preparation?{preparation:{...view.preparation}}:{})});
export function addRosterUnits(draft,ids,mode='mission_only'){for(const id of ids)if(draft.baseline.has(id)||draft.removed.has(id))draft.removed.delete(id);else if(!draft.added.has(id)){draft.added.add(id);draft.additionModes[id]=mode}}
export function removeRosterUnits(draft,ids){for(const id of ids){if(draft.baseline.has(id))draft.removed.add(id);draft.added.delete(id);delete draft.additionModes[id];delete draft.registrationRecipes[id]}}
export const rosterValue=draft=>{const value={added:[...draft.added].sort(),removed:[...draft.removed].sort(),catalog_sha256:draft.sha};const modes=Object.fromEntries(Object.entries(draft.additionModes).filter(([id])=>draft.added.has(id)).sort(([a],[b])=>a.localeCompare(b)));if(Object.keys(modes).length)value.addition_modes=modes;const recipes=Object.fromEntries(Object.entries(draft.registrationRecipes).filter(([id,value])=>draft.added.has(id)&&value).sort(([a],[b])=>a.localeCompare(b)));if(Object.keys(recipes).length)value.registration_recipes=recipes;if(draft.preparation)value.preparation={...draft.preparation};return value};
export const rosterModeSelect=(id,mode,disabled=false)=>`<select data-roster-mode="${esc(id)}" aria-label="${esc(id)} 추가 처리 방식" ${disabled?'disabled':''}>${[['mission_only','미션에서만 사용'],['permanent','부대 영구 합류'],['owned_only','보유 기체만 허용']].map(([value,label])=>`<option value="${value}" ${value===(mode??'owned_only')?'selected':''}>${label}</option>`).join('')}</select>`;
export const rosterRecipeSelect=(row,selected,disabled=false)=>{const options=row.registration_options??[];if(options.length<2)return '';return `<select data-roster-recipe="${esc(row.id)}" aria-label="${esc(row.id)} 원본 편성" ${disabled?'disabled':''}><option value="">원본 편성 선택</option>${options.map(option=>`<option value="${esc(option.id)}" ${option.id===selected?'selected':''}>${esc(option.label)}</option>`).join('')}</select>`};
export function renderPreparation(anchor,draft,disabled=false){
 let box=anchor._preparationBox;
 if(!box&&draft?.preparation){box=document.createElement('fieldset');anchor.insertAdjacentElement('afterend',box);anchor._preparationBox=box}
 if(!box)return;
 box.hidden=!draft?.preparation;if(box.hidden)return;
 const p=draft.preparation;box.disabled=disabled;
 box.innerHTML=`<legend>출격 준비</legend><label><input type="checkbox" data-preparation="enabled" ${p.enabled?'checked':''}> 출격 선택 화면 추가</label> <label>일반 기체 최대 <input type="number" data-preparation="unit_limit" min="1" max="20" value="${esc(p.unit_limit)}" ${p.enabled?'':'disabled'}></label> <label>함선 최대 <input type="number" data-preparation="ship_limit" min="0" max="2" value="${esc(p.ship_limit)}" ${p.enabled?'':'disabled'}></label>`;
 box.onchange=e=>{const field=e.target.dataset?.preparation;if(field==='enabled'){p.enabled=e.target.checked;renderPreparation(anchor,draft,disabled)}else if(field==='unit_limit'||field==='ship_limit'){p[field]=e.target.value===''?null:Number(e.target.value)}};
}

export function mountMissionDialogs({getState,api,edit,applyPrerequisites,onHistoryChange=()=>{},onRosterSaveSettled=()=>{}}){
  const $=id=>document.getElementById(id);let parentDraft=null,parentOwner=null,parentBusy=false,parentMode='all';
  function choices(prefix,query=''){
    const {boot}=getState(),independent=prefix==='new'&&$('creation-type')?.value;
    return templateMissions(boot.nodes,query,independent?boot.project?.state?.authoring:null);
  }
  function templateOptions(prefix,selected=''){
    const all=choices(prefix),matches=choices(prefix,$(`${prefix}-template-query`).value);
    const chosen=all.find(n=>n.id===selected),labels=prerequisiteLabels(all);
    if(chosen&&!matches.some(n=>n.id===selected))matches.unshift(chosen);
    $(`${prefix}-template-select`).innerHTML='<option value="">기본 미션을 선택하세요</option>'+matches.map(n=>`<option value="${esc(n.id)}">${esc(labels.get(n.id))} (${esc(missionTypeLabel(missionType(n)))})</option>`).join('');
    $(`${prefix}-template-select`).value=chosen?selected:'';
  }
  function openTemplatePicker(){
    const state=getState(),node=state.boot.nodes.find(n=>n.id===state.selected);
    $('new-template-query').value='';templateOptions('new',node?(node.logical_id??node.id):'');
  }
  const templateValue=()=>{
    const value=$('new-template-select').value;
    return choices('new').some(n=>n.id===value)?value:'';
  };
  for(const prefix of ['new','edit'])$(`${prefix}-template-query`).oninput=()=>templateOptions(prefix,$(`${prefix}-template-select`).value);
  const templateCopyPoints=mountCopyPoints({region:$('edit-copy-region'),point:$('edit-copy-point'),
    note:$('edit-copy-point-note'),api,context:()=>{
      const {boot,selected}=getState(),p=boot.project,d=boot.chart_draft;
      return [p?.project_id,p?.revision,d?.id,d?.revision,selected];
    }});
  let templateOwner=null,templateSaved=null,templatePointSaved=null,templateContext='',templateBusy=false;
  function renderTemplateEditor(){
    const state=getState(),node=state.boot.nodes.find(n=>n.id===state.selected),created=node?.created;
    const id=node?.logical_id??node?.id,scene=state.boot.project?.state?.authoring?.created?.[id]?.independent;
    $('template-editor').hidden=!created||!!scene;
    const panel=$('independent-preview');
    if(panel)panel.hidden=!scene;
    if(scene){
      const owner=state.boot.project,draft=state.boot.chart_draft;
      const result=$('independent-result'),button=$('independent-check');
      const combo={'combattler-v':'컴배틀러 V','fire-j-decker':'파이어 제이데커',
                   'combattler-v-then-fire-j-decker':'컴배틀러 V → 파이어 제이데커'}[scene.action];
      $('independent-description').textContent=combo?combo+' 합체 · '+scene.turn+'턴':'합체 연출 확인 필요';
      const key=JSON.stringify([owner.project_id,owner.revision,draft?.id,draft?.revision,id]);
      if(panel.dataset.owner!==key){panel.dataset.owner=key;result.textContent='출력 검사 전 · 검사만으로 게임에 적용되지 않습니다.';button.disabled=false;}
      button.onclick=async()=>{
        if(button.disabled)return;
        button.disabled=true;result.textContent='전투와 해금 조건을 확인하고 있습니다.';
        try{
          const version=draft?{revision:draft.base_revision,draft_id:draft.id,draft_revision:draft.revision}:{revision:owner.revision};
          const proof=await api('/api/campaign/independent-preview',{...version,mission_id:id});
          if(panel.dataset.owner===key)result.textContent='출력 검사 완료 · '+proof.native_id+' · '+proof.trigger_output.turn+'턴 · 게임에는 적용하지 않았습니다.';
        }catch(error){if(panel.dataset.owner===key)result.textContent=error.message;}
        finally{if(panel.dataset.owner===key)button.disabled=false;}
      };
    }else if(panel?.dataset)delete panel.dataset.owner;
    if(!created||scene){templateOwner=null;templateSaved=null;templateContext='';void templateCopyPoints.reset(false);return}
    const owner=node.logical_id??node.id,saved=state.boot.project?.state?.authoring?.created?.[owner]?.template_id??'';
    const savedPoint=state.boot.project?.state?.authoring?.created?.[owner]?.copy_point_id??null;
    const p=state.boot.project,d=state.boot.chart_draft,context=JSON.stringify([p?.project_id,p?.revision,d?.id,d?.revision]);
    if(owner===templateOwner&&saved===templateSaved&&savedPoint===templatePointSaved&&context===templateContext)return;
    templatePointSaved=savedPoint;templateContext=context;
    void templateCopyPoints.reset(true,{edit:true,savedPoint});
    templateOwner=owner;templateSaved=saved;$('edit-template-query').value='';$('edit-template-error').textContent='';
    templateOptions('edit',saved);
  }
  $('edit-template-apply').onclick=async()=>{
    const owner=templateOwner,value=$('edit-template-select').value,context=templateContext;
    if(templateBusy||!owner)return;
    if(!templateMissions(getState().boot.nodes).some(n=>n.id===value)){$('edit-template-error').textContent='기본 미션을 선택하세요.';return}
    templateBusy=true;$('edit-template-apply').disabled=true;
    try{const result=await edit({kind:'set_mission_template',mission_id:owner,template_id:value,...templateCopyPoints.fields()});
      if(templateOwner===owner&&templateContext===context)$('edit-template-error').textContent=result.ok?'저장했습니다.':result.error;
    }catch(e){if(templateOwner===owner&&templateContext===context)$('edit-template-error').textContent=e.message}finally{templateBusy=false;$('edit-template-apply').disabled=false}
  };
  function parentRows(){
    const state=getState(),labels=prerequisiteLabels(state.boot.nodes),groups=prerequisiteGroups(state.boot.nodes,parentOwner,state.boot.anchors.terminal,$('prerequisite-query').value);
    for(const rows of Object.values(groups))rows.sort((a,b)=>Number(parentDraft.has(b.id))-Number(parentDraft.has(a.id)));
    $('prerequisite-groups').innerHTML=Object.entries(groups).map(([type,rows])=>`<section><h3>${missionTypeLabel(type)} <small>${rows.length}</small></h3><div>${rows.map(n=>`<label><input type="checkbox" value="${esc(n.id)}" ${parentDraft.has(n.id)?'checked':''}><span>${esc(labels.get(n.id))}</span></label>`).join('')||'<p class="small">미션 없음</p>'}</div></section>`).join('');
    const known=new Set(state.boot.nodes.filter(n=>copyTypes.has(missionType(n))).map(n=>n.id)),hidden=[...parentDraft].filter(id=>!known.has(id)).length;
    $('prerequisite-count').textContent=`선택 ${parentDraft.size}개${hidden?' · 차트 밖의 기존 참조 '+hidden+'개 유지':''}`;
  }
  function openParents(){
    const state=getState();if(!state.selected)return;
    parentOwner=state.selected;parentDraft=new Set(state.parents);$('prerequisite-owner').textContent=state.title;
    $('prerequisite-query').value='';parentMode=state.mode;$('prerequisite-mode').value=parentMode;$('prerequisite-error').textContent='';parentRows();
    $('prerequisite-dialog').showModal();localHistory.reset('parents:'+parentOwner);onHistoryChange();$('prerequisite-query').focus();
  }
  $('open-parent-picker').onclick=openParents;
  $('prerequisite-query').oninput=parentRows;
  $('prerequisite-groups').onchange=e=>{if(e.target.type!=='checkbox')return;if(e.target.checked){if($('prerequisite-mode').value==='single')parentDraft.clear();parentDraft.add(e.target.value)}else parentDraft.delete(e.target.value);parentRows()};
  $('prerequisite-reset').onclick=()=>{const ids=new Set(getState().boot.nodes.filter(n=>copyTypes.has(missionType(n))).map(n=>n.id));parentDraft=new Set([...parentDraft].filter(id=>!ids.has(id)));parentMode='all';$('prerequisite-mode').value=parentMode;parentRows()};
  $('prerequisite-close').onclick=()=>{if(!parentBusy)$('prerequisite-dialog').close()};
  $('prerequisite-dialog').addEventListener('cancel',e=>{if(parentBusy)e.preventDefault()});
  $('prerequisite-apply').onclick=async()=>{
    if(parentBusy)return;if(getState().selected!==parentOwner){$('prerequisite-error').textContent='선택한 미션이 바뀌었습니다. 창을 다시 여세요.';return}
    if($('prerequisite-mode').value==='single'&&parentDraft.size!==1){$('prerequisite-error').textContent='단일 미션은 한 개만 선택하세요.';return}
    parentBusy=true;$('prerequisite-apply').disabled=true;$('prerequisite-reset').disabled=true;
    try{const result=await applyPrerequisites(parentOwner,[...parentDraft],$('prerequisite-mode').value==='single'?'all':$('prerequisite-mode').value);
      if(result.ok)$('prerequisite-dialog').close();else $('prerequisite-error').textContent=result.error;
    }catch(e){$('prerequisite-error').textContent=e.message}finally{parentBusy=false;$('prerequisite-apply').disabled=false;$('prerequisite-reset').disabled=false}
  };

  let rosterOwner=null,rosterSessionIdentity=null,rosterCurrentIdentity=null;
  const rosterIdentity=()=>{const state=getState();return JSON.stringify([state.boot?.project?.project_id??state.boot?.project_id??'chart',state.boot?.chart_draft?.id??null,state.selected])};
  // A first draft issued by this save continues the existing UI session and history.
  // Every other navigation still changes the owner, including a return to saved state.
  const rosterDocument=()=>{const actual=rosterIdentity();return actual===rosterCurrentIdentity?rosterSessionIdentity:'different:'+actual};
  async function saveRoster(_kind,values){
    const source=rosterIdentity(),session=rosterSessionIdentity;
    const result=await edit({kind:'set_roster',mission_id:rosterOwner,values});
    const context=result.roster_context;
    if(result.ok&&context&&session===rosterSessionIdentity&&source===rosterCurrentIdentity
      &&typeof context.to_draft_id==='string'&&context.to_draft_id
      &&(context.from_draft_id===null||context.from_draft_id===context.to_draft_id)
      &&context.project_id===context.next_project_id
      &&source===JSON.stringify([context.project_id,context.from_draft_id,context.mission_id])
      &&rosterIdentity()===JSON.stringify([context.next_project_id,context.to_draft_id,context.mission_id])){
      rosterCurrentIdentity=rosterIdentity();
      return result;
    }
    const {roster_saved,...withoutReceipt}=result;
    return withoutReceipt;
  }
  const rosterSelection=createRosterSelection({$,owner:rosterDocument,revision:()=>String(getState().boot?.project?.revision)+'/'+(getState().boot?.chart_draft?.revision??''),
    load:async()=>{
      const mission_id=rosterOwner;
      const view=await api('/api/campaign/roster',{mission_id,include_presentation:true});
      return decorateRoster(view,{robots:view.robot_targets});
    },
    save:saveRoster,onChange:onHistoryChange,onSaveSettled:onRosterSaveSettled});
  async function openRoster(){
    const state=getState();if(!state.selected||rosterSelection.busy)return;rosterOwner=state.selected;
    rosterSessionIdentity=rosterCurrentIdentity=rosterIdentity();
    $('roster-owner').textContent=state.title;attachTargetImageFallback($('roster-dialog'));$('roster-dialog').showModal();
    localHistory.reset('roster:'+rosterOwner);onHistoryChange();await rosterSelection.open();
  }
  $('roster-close').onclick=()=>{if(rosterSelection.close())$('roster-dialog').close()};
  $('roster-dialog').addEventListener('cancel',e=>{if(!rosterSelection.close())e.preventDefault()});
  $('roster-dialog').addEventListener('close',()=>rosterSelection.close());
  $('prerequisite-mode').addEventListener('change',()=>{parentMode=$('prerequisite-mode').value});
  const localHistory=createEditHistory();let replaying=false;
  const localOwner=()=>$('roster-dialog').open&&getState().selected===rosterOwner?'roster:'+rosterOwner:$('prerequisite-dialog').open&&getState().selected===parentOwner?'parents:'+parentOwner:null;
  const value=()=>({rosterState:rosterSelection.snapshot(),parentDraft,mode:parentMode});
  observeEditMutations({root:document,
    match:event=>!!event.target.closest?.('#roster-selected,#roster-pool,#roster-baseline,[data-preparation],#roster-add,#roster-remove,#roster-reset,#prerequisite-groups,#prerequisite-mode,#prerequisite-reset'),
    enabled:()=>!replaying&&!rosterSelection.busy&&!parentBusy,getOwner:localOwner,
    getRevision:()=>getState().boot?.project?.revision,getValue:value,
    onChange:(before,owner)=>{localHistory.push(before,owner);onHistoryChange()}});
  for(const id of ['roster-dialog','prerequisite-dialog'])$(id).addEventListener('close',onHistoryChange);
  function historyStatus(){if(!$('roster-dialog').open&&!$('prerequisite-dialog').open)return null;const ready=!!localOwner()&&!rosterSelection.busy&&!parentBusy;return {can_undo:ready&&localHistory.canUndo,can_redo:ready&&localHistory.canRedo};}
  function runHistory(action){const owner=localOwner();if(!owner){if($('roster-dialog').open||$('prerequisite-dialog').open)throw Error('선택한 미션이 바뀌었습니다. 창을 다시 여세요.');return false;}if(rosterSelection.busy||parentBusy)throw Error('현재 저장 작업이 끝난 뒤 다시 시도하세요.');const state=localHistory[action](value(),owner);if(state){replaying=true;parentDraft=state.parentDraft;parentMode=state.mode;$('prerequisite-mode').value=parentMode;if(owner.startsWith('roster:'))rosterSelection.restore(state.rosterState);else parentRows();replaying=false;}onHistoryChange();return true;}
  return {openParents,openRoster,openTemplatePicker,templateValue,renderTemplateEditor,historyStatus,runHistory};
}
