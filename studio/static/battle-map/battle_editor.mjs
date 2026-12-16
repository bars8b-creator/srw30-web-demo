import {bindRobotInfo} from './robot_info.mjs';
import {initialSortieMarkup,initialSortieChoiceMarkup,bindInitialSortieAdder} from './initial_sortie.mjs';
import {enemySpawnChoiceMarkup} from './enemy_spawn_choice.mjs';
import {mountGameTrialControls} from './game_trial_controls.mjs';
import {hasInstalledCatalog,unitRobotChoice,applyRobotChoice} from './installed_catalog.mjs';
import {groupConditionView,withGroupCondition} from './group_conditions.mjs';
import {stageGroupCondition} from './settings_session.mjs';
import {mountNativeConditions} from './native_conditions.mjs';
import {openUnitDetails} from './unit_details.mjs';
import {waveEventName,waveRepeatInfo} from './wave_repeat.mjs';
import {mountOriginalWave} from './original_wave_view.mjs';
import {gridMarkup} from './grid_view.mjs';
import {prepareMapImage,applyMapImage} from './map_image.mjs';
import {setGridZoom,stepGridZoom,wheelZoomDirection} from './grid_zoom.mjs';
import {unitIndexMarkup,selectIndexUnit,unitPresentation} from './unit_index.mjs';
import {koreanName,koreanText,unitImageMarkup} from './unit_display.mjs';
import {robotPickerMarkup,bindRobotPicker,bindPilotChoices} from './robot_picker.mjs';
import {moveOnGrid,placementCallSelection,unitsAt} from './grid_geometry.mjs';
import {clickGridTile,startPlacement} from './grid_interactions.mjs';
import {mountFloatingTools} from './floating_tools.mjs';
import {preparePlacementWindow,rememberPlacementWindow,mountPlacementWindow,placementWheelEvent,rememberPlacementSelection,restorePlacementSelection,placementContext} from './placement_window.mjs';
import {sameToolDocument} from './detached_tools.mjs';
import {integerInput,createHistory,replaceWorkspace,actionRows,factionLabel,mapGroups,unitsForGroup,selectMapGroup,sortieLinksForGroup} from './battle_state.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const option=(value,label,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label??value)}</option>`;

export function bindCoordinateDraft({fields,state,document,unit,isCurrent}){
  const source=document.battle_workspace?.source_snapshots;
  const key=JSON.stringify([document.project_id,document.mission_id,document.story_protagonist,
    source?.stage?.sha256,source?.preset?.sha256,state.mapId,state.wave,unit.unit_instance_id]);
  state.coordinateDrafts??=new Map();
  const drafts=state.coordinateDrafts;
  const saved=drafts.get(key);
  const baseline=[String(unit.x),String(unit.y)];
  if(saved&&saved.baseline.every((value,index)=>value===baseline[index])){
    fields.forEach((field,index)=>{field.value=saved.values[index];});
  }else{
    drafts.delete(key);
  }
  function remember(){
    if(!isCurrent())return;
    const values=fields.map(field=>field.value);
    if(values.every((value,index)=>value===baseline[index]))drafts.delete(key);
    else drafts.set(key,{baseline,values});
  }
  for(const field of fields)field.oninput=remember;
  return ()=>drafts.delete(key);
}

// Only this module's area and properties panel are touched. Demos are opaque.
export function mountBattleModule({container,properties,getDocument,onChange,onSaved,api,notify=()=>{},log=()=>{},part='battle',state={},mapInfo,renderCurrent,isRenderCurrent=()=>true,getRevision=()=>getDocument(),appearanceSelection=null,onOpenAppearance}){
  state.history??=createHistory();state.part=part;
  const w=getDocument()?.battle_workspace;
  if(!w){container.innerHTML='<p>전투 원본을 먼저 연결하세요. 기존 데모는 유지됩니다.</p>';return state;}
  if(part==='battle'){rememberPlacementWindow(container,state);const view=preparePlacementWindow(state,getDocument());if(view.open)state.indexOpen=true;state.indexMode??='list';}
  const events=w.battle_events.events,groups=mapGroups(w);state.wave??=(groups.find(g=>g.id==='@initial')??groups.find(g=>!['opening','ending'].includes(g.kind))??groups[0])?.id;state.event??=events[0]?.event_id;
  const wave=groups.find(v=>v.id===state.wave)??groups[0];state.wave=wave?.id;
  if(part==='battle'){const context=placementContext(getDocument(),state,wave,unitsForGroup(w,state.wave,state.showDeleted));state.event=context?.event_refs.length===1&&events.some(row=>row.event_id===context.event_refs[0])?context.event_refs[0]:null;}
  const event=events.find(v=>v.event_id===state.event);
  const units=unitsForGroup(w,state.wave,state.showDeleted);
  const protectedTables=new Set(state.placementResidency?.protected_position_tables??[]);
  const gridUnits=protectedTables.size?units.filter(row=>!protectedTables.has(row.table_ref)):units;
  const scopedSortie=sortieLinksForGroup(w,state.wave);
  const groupName=group=>waveEventName(w,group);
  const repeatInfo=waveRepeatInfo(w,wave);
  const originalWave=wave?.wave_refs?.length===1&&wave.id===wave.wave_refs[0];
  const groupTitle=groupName(wave);
  const scenePhase=['opening','ending'].includes(wave?.kind);
  const nativePhase=wave?.kind==='native_condition';
  const conditionOnly=nativePhase||wave?.kind==='objective';
  const mapImage=part==='battle'&&!conditionOnly?prepareMapImage(mapInfo):null;
  const groupConditions=wave&&!scenePhase&&!nativePhase?groupConditionView(w,wave.id):null;
  const name=id=>{const label=koreanName(w,id);return id&&label===id?(String(id).startsWith('pid_')?'이름 미연결 파일럿':'이름 미연결 기체'):label;};
  let unit=w.battle.units.find(u=>u.unit_instance_id===state.unit);
  if(!unit||!units.includes(unit)){unit=state.settings==='cell'?null:units[0];state.unit=unit?.unit_instance_id;}
  const linked=appearanceSelection??state.placementAppearance;
  const callView=placementCallSelection(w,state.placementResidency,wave,unit,
    linked?.unit===state.unit?linked:null,state.mapId);
  const positionProtected=protectedTables.has(unit?.table_ref);
  if(positionProtected){state.tile=null;state.moveMode=false;}
  if(part==='battle')rememberPlacementSelection(state,units);
  const redraw=()=>renderCurrent?renderCurrent():mountBattleModule({container,properties,getDocument,onChange,onSaved,api,notify,log,part:state.part,state,mapInfo,renderCurrent,isRenderCurrent,getRevision,appearanceSelection,onOpenAppearance});
  function openPlacementUnit(id,selection){
    if(!isRenderCurrent()||!units.some(row=>row.unit_instance_id===id))return;
    if(selection&&onOpenAppearance){onOpenAppearance(id,selection);return;}
    state.placementAppearance=selection?{...selection,unit:id}:null;
    selectIndexUnit(w,state,id);redraw();
  }
  function selectPlacementWave(id,settings=null){const current=getDocument().battle_workspace;if(state.part!=='battle'){selectMapGroup(current,state,id);if(settings)state.settings=settings;redraw();return;}rememberPlacementSelection(state,unitsForGroup(current,state.wave,state.showDeleted));selectMapGroup(current,state,id);restorePlacementSelection(state,unitsForGroup(current,state.wave,state.showDeleted));if(settings)state.settings=settings;redraw();}
  function bindDetails(scope){
    bindRobotInfo(scope);
    scope.querySelectorAll('[data-detail-unit]').forEach(button=>{
      const activate=e=>{
      e.preventDefault();e.stopPropagation();const id=button.dataset.detailUnit;
      if(!unitsForGroup(getDocument().battle_workspace,state.wave,state.showDeleted).some(u=>u.unit_instance_id===id&&!u.editor_deleted)){notify('현재 배치의 기체를 선택하세요.',true);return;}
      openUnitDetails({id,getDocument,notify,opener:button,onChange:(next,owner)=>{state.history.push(owner);onChange(next);log('battle-unit-details-preview');redraw();}});
      };
      button.onclick=activate;if(button.tagName.toLowerCase()!=='button')button.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){activate(e);}};
    });
  }
  function bindInitialSortie(scope){
    scope.querySelectorAll('[data-initial-sortie]').forEach(input=>input.onchange=async()=>{
      input.disabled=true;
      await mutation('set_initial_sortie',{unit_id:input.dataset.initialSortie,enabled:input.checked});
      if(input.isConnected)redraw();
    });
  }
  function commit(next,action){onChange(replaceWorkspace(getDocument(),next,state.history));log(action);redraw();}
  function modify(fn,action){try{const next=structuredClone(getDocument().battle_workspace);fn(next);for(const u of next.battle.units)if(u.faction!=='ally')delete u.initial_sortie;commit(next,action);}catch(e){notify(e.message,true);}}
  async function mutation(operation,data){
    if(!isRenderCurrent()){notify('이전 배치 화면에서 열린 요청을 실행하지 않았습니다.',true);return;}
    const owner=getDocument(),revision=getRevision(),selection=JSON.stringify([state.mapId,state.wave,state.unit,state.settings]);
    try{const result=await api('/api/battle/mutate',{document:owner,operation,data});if(getDocument()!==owner||getRevision()!==revision){notify('문서나 편집 개정이 바뀌어 이전 응답을 반영하지 않았습니다.',true);return;}if(operation==='add_unit'&&isRenderCurrent()&&selection===JSON.stringify([state.mapId,state.wave,state.unit,state.settings])){state.unit=result.workspace.battle.units.at(-1).unit_instance_id;state.settings='unit';}commit(result.workspace,operation);}catch(e){notify(e.message,true);}
  }
  const common=`<p class="battle-status">설치 원본 연결 · 작업본 편집 · 게임 출력은 항목별 지원 · 인게임 확인 필요</p><div class="battle-toolbar">${state.globalHistory?'':`<button data-op="undo" ${state.history.size?'':'disabled'}>실행취소</button><button data-op="redo" ${state.history.redoSize?'':'disabled'}>다시실행</button>`}${part==='battle'?'<button data-op="reset-deployment">전투배치 초기화</button>':''}</div>`;
  if(part==='battle'){
    container.innerHTML=common+`<div class="battle-wave-tabs" aria-label="배치 진행 순서">${groups.map((v,index)=>`<span class="battle-wave-step phase-${esc(v.kind??'unknown')}">${['objective','native_condition'].includes(v.kind)?(index&&!['objective','native_condition'].includes(groups[index-1].kind)?'<span class="battle-condition-navigation-note">원본 조건 연결 · 배치 순서 미확정</span>':''):(index?'<span class="battle-wave-arrow" aria-hidden="true">→</span>':'')}<button data-wave="${esc(v.id)}" title="${esc(groupName(v))} · ${esc(v.label)} · 원본 출현 묶음의 표시 순번" class="${v===wave?'selected':''}">${esc(groupName(v))}</button></span>`).join('')}</div>
      <h3 class="battle-group-heading">${esc(groupTitle)} · ${units.length}개 편성</h3>
      ${repeatInfo?`<div class="battle-repeat-check ${esc(repeatInfo.status)}" role="status" aria-label="증원 이벤트 반복 확인"><strong>반복 확인 · ${esc(repeatInfo.label)}</strong><span>${esc(repeatInfo.reason)}</span></div>`:''}
      ${originalWave?'<button type="button" data-op="original-wave">원본 증원 발동·편성 보기</button>':''}
      <p class="battle-group-caption">${conditionOnly?'원본 조건에 직접 연결된 구간입니다. 배치 차수와 실행 순서의 대응은 미확인입니다.':'이 구간에서 새로 등장하는 기체만 표시합니다. 기존 배치는 표시하지 않습니다.'}</p>
      ${scenePhase?`<p class="phase-scene-note">${wave.kind==='opening'?'전투 시작 전 오프닝 대사·연출 구간입니다. 배치 순서는 원본을 유지합니다.':'전투 종료 연출에서 새로 등장하는 기체입니다. 적 증원 차수에 포함하지 않습니다.'}</p>`:''}
      ${groupConditions?`<section class="group-condition-summary" aria-label="이 구간 미션목표"><h4>이 구간 미션목표 문구 · ${esc({source:'원본 조건',inherit:'앞 구간과 동일',custom:'별도 설정'}[groupConditions.mode])}</h4><p><strong>승리</strong><span>${esc(koreanText(groupConditions.victory_text,groupConditions.source_status)||'원본 연결 미확인')}</span></p><p><strong>패배</strong><span>${esc(koreanText(groupConditions.defeat_text,groupConditions.source_status)||'원본 연결 미확인')}</span></p><button data-op="stages">구간 승패조건 설정</button></section>`:''}
      ${nativePhase?'<section class="group-condition-summary"><h4>원본 판정 구간</h4><p>배치 차수와의 대응은 미확인입니다. 연결된 원본 조건을 편집할 수 있습니다.</p><button data-op="stages">원본 조건 설정</button></section>':''}
      ${wave?.id==='@initial'?'<section class="initial-sortie-entry"><h4>이벤트 출격 기체</h4><p>초기배치 아군의 이벤트 출격 명단을 설정합니다.</p><button data-op="initial-sortie">이벤트 출격 명단 설정</button></section>':''}
      ${conditionOnly?'':unitIndexMarkup(w,state)}
      ${conditionOnly?'':gridMarkup({map:mapInfo,units:gridUnits,selected:unit,positionUnconfirmed:positionProtected,name,state,image:mapImage})}
      <div class="battle-toolbar"><button data-op="sortie" ${scopedSortie.length?'':'hidden'}>출격 확인 연결 명단</button><button data-op="show-deleted">${state.showDeleted?'삭제 초안 숨기기':'삭제 초안 보기·복구'}</button></div>
      ${units.length?'':'<p>선택한 배치에 연결된 기체가 없습니다.</p>'}<button type="button" data-open-tools>편집 도구 열기</button><section class="battle-unit-editor-below" aria-label="선택 배치 편집"></section><div class="battle-toolbar battle-links-bottom"><button data-op="links">연결 보기</button></div>`;
    applyMapImage(container,mapImage);
    const toolOwner=getDocument();
    state.toolOwner=JSON.stringify([toolOwner.project_id,toolOwner.story_protagonist,w.mission_id,w.source_context,w.editor_story_protagonist]);
    properties.innerHTML='';properties=container.querySelector('.battle-unit-editor-below');
    properties.classList.add('placement-unit-properties');
    if(conditionOnly||state.settings==='stages')renderStages();else if(state.settings==='original-wave'&&originalWave){
      mountOriginalWave({root:properties,waveId:wave.id,getDocument,api,mutate:mutation,
        openWave:id=>selectPlacementWave(id,'original-wave'),
        openUnit:openPlacementUnit,
        unitNames:Object.fromEntries(units.map(unit=>[unit.unit_instance_id,name(unit.robot_id)])),
        waveNames:Object.fromEntries(groups.filter(group=>group.id===group.wave_refs?.[0])
          .map(group=>[group.id,groupName(group)]))});
    }else if(state.settings==='initial-sortie')renderInitialSortie();else if(state.settings==='sortie')renderSortie();else if(state.settings==='cell')renderCell();else renderUnit();
  }else{
    const rows=actionRows(event?.ordered_actions??[]);
    container.innerHTML=common+`<div class="battle-toolbar"><button data-op="add-event">이벤트 추가 초안</button><button data-op="duplicate-event">선택 이벤트 복제</button><button data-op="delete-event">선택 이벤트 삭제/복구</button><button data-op="move-event-up">목록 ↑</button><button data-op="move-event-down">목록 ↓</button></div><label>이벤트 검색<input id="battle-event-search" value="${esc(state.query??'')}" placeholder="함수·ID 검색"></label><div class="battle-event-list">${events.filter(e=>!state.query||(e.event_id+' '+(e.draft_label??'')).toLowerCase().includes(state.query.toLowerCase())).map(e=>`<button data-event="${esc(e.event_id)}" class="${e===event?'selected':''}">${esc(e.draft_label??e.source_function)} ${e.editor_deleted?'· 삭제 초안':''}<small>${esc(e.binding_status)}</small></button>`).join('')}</div><h3>${esc(event?.draft_label??event?.source_function)}</h3><details><summary>발생 조건·검사 시점·발동 연결 원문</summary><pre>${esc(JSON.stringify(event?.trigger_paths??[],null,2))}</pre><p>반복/발동 정책: ${esc(event?.repeat_policy)}</p></details><div class="battle-toolbar"><button data-op="add-wait">대기 항목 추가</button><button data-op="turn">턴·페이즈 조건 초안</button></div><div class="battle-actions">${rows.map(({action:a,depth})=>`<button data-action="${esc(a.action_id)}" style="margin-left:${depth*20}px" class="${a.action_id===state.action?'selected':''}"><strong>${esc(a.kind==='branch'?'분기 · 구조 보존':a.kind==='wait'?'대기 '+a.parameters.wait_argument+' · 단위 미확정':a.calls.map(c=>c.name).join(' / ')||'원문 명령')}</strong>${a.editor_deleted?' · 삭제 초안':''}<small>${esc(a.raw_block?.slice(0,130)??'추가 항목 · 게임 출력 미지원')}</small></button>`).join('')}</div><div class="battle-toolbar battle-links-bottom"><button data-op="links">연결 보기</button></div>`;
    if(state.settings==='turn')renderTurn();else renderAction();
  }
  container.querySelectorAll('[data-cell]').forEach(el=>{
    el.onclick=e=>{e.stopPropagation();const [x,y]=el.dataset.cell.split(',').map(Number);
      try{const next=clickGridTile(w,mapInfo,state,x,y,gridUnits);if(next)commit(next,'grid-position-change');else redraw();}catch(error){notify(error.message,true);}};
    if(el.tagName.toLowerCase()==='g')el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.onclick(e);}};
  });
  function changeZoom(value,direction,control){
    const scroll=container.querySelector('.grid-scroll'),svg=container.querySelector('#battle-grid');
    const width=svg?.getBoundingClientRect().width,height=svg?.getBoundingClientRect().height;
    const center=scroll&&svg?{x:width>scroll.clientWidth?(scroll.scrollLeft+scroll.clientWidth/2)/width:.5,y:height>scroll.clientHeight?(scroll.scrollTop+scroll.clientHeight/2)/height:.5}:null;
    if(direction)stepGridZoom(state,direction);else setGridZoom(state,value);
    // Scale only the existing map; retain in-progress fields and properties panels.
    if(svg)svg.style.width=`${state.zoom}%`;
    container.querySelector('#grid-zoom').value=String(state.zoom);
    container.querySelector('[data-op="grid-zoom-in"]').disabled=state.zoom===400;
    container.querySelector('[data-op="grid-zoom-out"]').disabled=state.zoom===100;
    if(center){const next=container.querySelector('.grid-scroll'),map=container.querySelector('#battle-grid');if(next&&map){const box=map.getBoundingClientRect();next.scrollLeft=center.x*box.width-next.clientWidth/2;next.scrollTop=center.y*box.height-next.clientHeight/2;}}
    if(control){const focus=container.querySelector(control);(focus?.disabled?container.querySelector('#grid-zoom'):focus)?.focus({preventScroll:true});}
  }
  container.querySelector('.grid-scroll')?.addEventListener('wheel',event=>{
    const direction=wheelZoomDirection(placementWheelEvent(event,state.placementWindow?.open));if(!direction)return;
    const viewport=event.currentTarget,map=container.querySelector('#battle-grid');if(!map)return;
    const before=map.getBoundingClientRect(),frame=viewport.getBoundingClientRect();
    const x=(event.clientX-before.left)/before.width,y=(event.clientY-before.top)/before.height;
    const px=event.clientX-frame.left-viewport.clientLeft,py=event.clientY-frame.top-viewport.clientTop;
    changeZoom(null,direction,null);
    const after=map.getBoundingClientRect();
    viewport.scrollLeft=x*after.width-px;viewport.scrollTop=y*after.height-py;
  },{passive:false});
  const mini=container.querySelector('[data-minimap]'),viewport=container.querySelector('.grid-scroll');
  if(mini&&viewport){
    const sync=()=>{const map=container.querySelector('#battle-grid'),view=mini.querySelector('[data-minimap-view]');if(!map||!view)return;
      const box=map.getBoundingClientRect(),vb=mini.viewBox.baseVal;
      for(const [k,v] of Object.entries({x:viewport.scrollLeft/box.width*vb.width,y:viewport.scrollTop/box.height*vb.height,width:Math.min(vb.width,viewport.clientWidth/box.width*vb.width),height:Math.min(vb.height,viewport.clientHeight/box.height*vb.height)}))view.setAttribute(k,String(v));};
    mini.onclick=e=>{const box=mini.getBoundingClientRect(),map=container.querySelector('#battle-grid').getBoundingClientRect();viewport.scrollLeft=(e.clientX-box.left)/box.width*map.width-viewport.clientWidth/2;viewport.scrollTop=(e.clientY-box.top)/box.height*map.height-viewport.clientHeight/2;sync();};
    viewport.addEventListener('scroll',sync,{passive:true});sync();
  }
  const zoom=container.querySelector('#grid-zoom');if(zoom)zoom.onchange=()=>changeZoom(zoom.value,0,'#grid-zoom');
  container.querySelectorAll('[data-wave]').forEach(b=>b.onclick=()=>selectPlacementWave(b.dataset.wave));
  container.querySelectorAll('[data-unit]').forEach(b=>b.onclick=()=>{
    selectIndexUnit(w,state,b.dataset.unit);redraw();
    container.querySelector('.grid-scroll')?.scrollIntoView({block:'nearest'});
    const marker=state.tile&&container.querySelector(`g.grid-unit[data-cell="${state.tile.x},${state.tile.y}"]`);
    (marker??container.querySelector('#battle-unit-search'))?.focus({preventScroll:true});
  });
  container.querySelectorAll('g[data-unit]').forEach(b=>b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.onclick();}});
  container.querySelectorAll('[data-event]').forEach(b=>b.onclick=()=>{state.event=b.dataset.event;state.action=null;state.settings='action';redraw();});
  container.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{state.action=b.dataset.action;state.settings='action';redraw();});
  const search=container.querySelector('#battle-event-search');if(search)search.oninput=()=>{const pos=search.selectionStart;state.query=search.value;redraw();const next=container.querySelector('#battle-event-search');next.focus();next.setSelectionRange(pos,pos);};
  const unitSearch=container.querySelector('#battle-unit-search');if(unitSearch){
    unitSearch.oninput=()=>{const pos=unitSearch.selectionStart;state.unitQuery=unitSearch.value;state.indexMode='search';state.indexOpen=true;redraw();const next=container.querySelector('#battle-unit-search');next.focus({preventScroll:true});next.setSelectionRange(pos,pos);};
    unitSearch.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();state.indexOpen=true;state.indexMode='search';redraw();container.querySelector('#battle-unit-search').focus({preventScroll:true});}else if(e.key==='Escape'){if(state.placementWindow?.open)return;state.indexOpen=false;redraw();container.querySelector('#battle-unit-search').focus({preventScroll:true});}else if(e.key==='ArrowDown'){e.preventDefault();state.indexOpen=true;redraw();(container.querySelector('#battle-unit-results [data-unit]')??container.querySelector('#battle-unit-search'))?.focus({preventScroll:true});}};
  }
  const actions={
    redo:()=>{state.moveMode=false;onChange(state.history.redo(getDocument()));log('battle-redo');redraw();},
    undo:()=>{state.moveMode=false;const d=state.history.undo(getDocument());onChange(d);log('battle-undo');redraw();},
    'reset-deployment':()=>{state.moveMode=false;state.tile=null;state.unit=null;state.settings='unit';mutation('reset_deployment',{});},
    links:()=>{
      if(part!=='battle'){
        properties.innerHTML='<h3>배치·조건·이벤트 연결</h3><pre>'+esc(JSON.stringify({wave,event:state.event,dependencies:event?.dependency_refs,stages:w.battle.condition_stages.map(s=>({id:s.condition_stage_id,events:s.change_event_refs}))},null,2))+'</pre>';
        return;
      }
      const sourceWaves=w.battle.waves.filter(row=>wave.wave_refs.includes(row.wave_id));
      const sourceEvents=events.filter(row=>sourceWaves.some(item=>item.event_ref===row.event_id));
      const related=new Set(sourceEvents.flatMap(row=>row.dependency_refs??[]));
      const linked=groups.filter(row=>row.id!==wave.id&&(row.event_refs??[]).some(ref=>related.has(ref)));
      properties.innerHTML=`<h3>배치·조건·이벤트 연결</h3>${sourceEvents.map(row=>`<details><summary>${esc(row.source_function)}</summary><pre>${esc(JSON.stringify(row.trigger_paths??[],null,2))}</pre></details>`).join('')||'<p>직접 연결된 원본 이벤트가 없습니다.</p>'}${linked.map(row=>`<button type="button" data-linked-wave="${esc(row.id)}">${esc(groupName(row))} 열기</button>`).join('')}<button type="button" data-linked-condition>현재 구간 승패조건 열기</button><details><summary>원본 출현 및 표시 연결</summary><pre>${esc(JSON.stringify({waves:sourceWaves,dependencies:[...related],stages:w.battle.condition_stages.map(s=>({id:s.condition_stage_id,events:s.change_event_refs}))},null,2))}</pre></details>`;
      properties.querySelectorAll('[data-linked-wave]').forEach(button=>button.onclick=()=>{state.wave=button.dataset.linkedWave;state.settings='unit';state.tile=null;state.moveMode=false;redraw();});
      properties.querySelector('[data-linked-condition]').onclick=()=>{state.settings='stages';state.moveMode=false;redraw();};
    },
    'grid-toggle':()=>{state.showGrid=state.showGrid===false;redraw();},
    'grid-names':()=>{state.showNames=!state.showNames;redraw();},
    'grid-zoom-in':()=>changeZoom(null,1,'[data-op="grid-zoom-in"]'),
    'grid-zoom-out':()=>changeZoom(null,-1,'[data-op="grid-zoom-out"]'),
    'unit-search':()=>{state.indexMode='search';state.indexOpen=true;redraw();},
    'unit-list':()=>{state.indexOpen=state.indexMode==='list'?!state.indexOpen:true;state.indexMode='list';state.moveMode=false;state.showNames=true;redraw();},
    'unit-index-close':()=>{state.indexOpen=false;redraw();container.querySelector('#battle-unit-search')?.focus({preventScroll:true});},
    stages:()=>{state.moveMode=false;state.settings='stages';redraw();},
    'original-wave':()=>{state.moveMode=false;state.settings='original-wave';redraw();},
    'initial-sortie':()=>{state.moveMode=false;state.settings='initial-sortie';redraw();},
    sortie:()=>{state.moveMode=false;state.settings='sortie';redraw();},
    'show-deleted':()=>{state.showDeleted=!state.showDeleted;redraw();},
    'add-event':()=>mutation('add_event',{}),
    'duplicate-event':()=>mutation('duplicate_event',{event_id:state.event}),
    'delete-event':()=>mutation('delete_event',{event_id:state.event}),
    'move-event-up':()=>mutation('move_event',{event_id:state.event,direction:-1}),
    'move-event-down':()=>mutation('move_event',{event_id:state.event,direction:1}),
    'add-wait':()=>mutation('add_wait',{event_id:state.event,frames:30}),
    turn:()=>{state.settings='turn';renderTurn();}
  };
  container.querySelectorAll('[data-op]').forEach(b=>b.onclick=()=>actions[b.dataset.op]?.());
  bindDetails(container);

  function renderUnit(){
    if(!unit){properties.innerHTML=`<h3>${esc(groupTitle)}</h3><p>이 구간에는 새로 배치되는 기체가 없습니다.</p>`;return;}
    const robotId=unitRobotChoice(unit)??'';
    const select=(key)=>key==='robot_id'
      ?`${robotPickerMarkup(w,robotId)}<select id="battle-robot_id" hidden>${option('','선택 해제',robotId)}${robotId?option(robotId,name(robotId),robotId):''}</select>`
      :'<label>파일럿 검색<input data-search="pilot_id" placeholder="이름 또는 원본 ID 검색"></label><select id="battle-pilot_id"></select>';
    const info=unitPresentation(w,unit);
    properties.innerHTML=`<h3>${factionLabel(unit.faction)} 편성 설정</h3><p class="unit-selected-summary"><span class="unit-work-tag">${esc(info.series)}</span><strong class="unit-name-line">${unitImageMarkup(unitRobotChoice(unit),info.robot)}<span>${esc(info.robot)}</span></strong><span>파일럿 · ${esc(info.pilot)}</span></p><div class="unit-action-row"><button data-detail-unit="${esc(unit.unit_instance_id)}" ${unit.editor_deleted?'disabled':''}>상세설정</button><button id="battle-unit-move" ${unit.editor_deleted?'disabled':''}>${state.moveMode?'배치 변경 취소':'배치 변경'}</button></div>${state.moveMode?'<p class="placement-prompt" role="status">변경할 배치 위치를 맵 위에서 선택해주세요</p>':''}<p class="battle-unresolved">설치 원본을 기준으로 편집합니다. 사각 격자 범위를 검사하며 지형 진입과 게임 내 동작은 확인이 필요합니다.</p><p>${hasInstalledCatalog(w)?'설치된 게임의 전체 기체·파일럿 목록입니다. 선택하면 미리보기에 반영됩니다. 상단 ‘다른 이름으로 저장’으로 저장하세요.':'이 미션 원본에 연결된 기체·파일럿 목록입니다.'}</p><section class="unit-edit-panel" aria-label="기체 및 파일럿 변경 옵션">${select('robot_id','기체')}${select('pilot_id','파일럿')}<label>진영<select id="battle-faction">${option('ally','아군',unit.faction)}${option('enemy','적군',unit.faction)}${option('unknown','진영 미확정',unit.faction)}</select></label><button id="battle-unit-delete">${unit.editor_deleted?'기체 복구':'기체 삭제'}</button><button id="battle-unit-reset" ${unit.origin==='source'?'':'disabled'}>원래대로</button>${unit.faction==='enemy'?`<p>강화파츠 원본: ${esc(unit.parts.join(', ')||'미연결')}</p><p>격파 경험치·획득 강화파츠는 상세설정에서 지정할 수 있습니다.</p><p>영향 범위: ${esc(unit.reward_scope)}</p>`:''}<details><summary>원본·편성 분기</summary><p>원본 코드와 주석은 작업 자료에 그대로 보존합니다.</p><pre>${esc(JSON.stringify({편성_ID:unit.unit_instance_id,편성_팀:unit.team_ref,배치_참조:unit.wave_refs,원본_상태:unit.origin==='source'?'원본 연결':'추가 초안',편성_후보:(unit.team_candidates??[]).map(c=>({기체:name(c.robot_id),파일럿:name(c.pilot_id),조건_플래그:c.flag_pairs}))},null,2))}</pre></details></section>`;
    properties.querySelector('.unit-edit-panel').insertAdjacentHTML('afterbegin',initialSortieChoiceMarkup(w,unit,state.wave));
    const actionRow=properties.querySelector('.unit-action-row');
    const sourceCall=callView.selected;
    const position=sourceCall?.position;
    const location=position?.kind==='relative'
      ? `기준 ${position.anchor_args.join(', ')}에서 상대 이동 (${position.x}, ${position.y})`
      : position?.kind==='literal' ? `호출 기준 (${position.x}, ${position.y})` : '호출 기준 좌표 미확정';
    const callLabel=row=>`${row.event_ref} · ${row.source_line==null?'행 미확인':`${row.source_line}행`}`;
    const callNotice=callView.notice??(positionProtected?'실제 지도 좌표가 미확정인 편성입니다. 원본 출현 호출에서 기준 좌표를 확인하세요.':null);
    if(callNotice||sourceCall||callView.candidates.length>1){
      const choices=callView.candidates.length>1?`<label>출현 호출
        <select data-placement-call>
          <option value="">호출을 선택하세요</option>
          ${callView.candidates.map((row,index)=>option(String(index),callLabel(row),String(callView.candidates.indexOf(sourceCall)))).join('')}
        </select></label>`:'';
      actionRow.insertAdjacentHTML('afterend',`<section aria-label="원본 출현 호출">
        ${callNotice?`<p role="status">${esc(callNotice)}</p>`:''}${choices}
        ${sourceCall?`<p>${esc(callLabel(sourceCall))} · ${esc(location)}</p>`:''}
      </section>`);
      const callPicker=properties.querySelector('[data-placement-call]');
      if(callPicker)callPicker.onchange=()=>{
        if(callPicker.value==='')return;
        const appearance=callView.candidates[Number(callPicker.value)];
        if(appearance)openPlacementUnit(unit.unit_instance_id,{appearance,source_sha256:w.source_snapshots.stage.sha256});
      };
    }
    if(positionProtected){
      properties.querySelector('#battle-unit-move').disabled=true;
      properties.querySelector('#battle-faction').disabled=true;
      if(!unit.editor_deleted)properties.querySelector('#battle-unit-delete').disabled=true;
    }else{
      actionRow.insertAdjacentHTML('afterend',`<fieldset class="placement-coordinate-fields"><legend>배치 좌표</legend><label>X <input id="placement-unit-x" type="number" step="1" min="0" max="${mapInfo?mapInfo.cols-1:0}" value="${unit.x}"></label><label>Y <input id="placement-unit-y" type="number" step="1" min="0" max="${mapInfo?mapInfo.rows-1:0}" value="${unit.y}"></label><button type="button" id="placement-unit-xy" ${!mapInfo||unit.editor_deleted?'disabled':''}>좌표 반영</button></fieldset>`);
      const fields=['x','y'].map(axis=>properties.querySelector('#placement-unit-'+axis));
      const clearCoordinateDraft=bindCoordinateDraft({fields,state,document:getDocument(),unit,isCurrent:isRenderCurrent});
      properties.querySelector('#placement-unit-xy').onclick=()=>{
        if(!isRenderCurrent())return;
        try{
          const [x,y]=fields.map(field=>integerInput(field.value));
          if(x===unit.x&&y===unit.y){clearCoordinateDraft();return;}
          const next=moveOnGrid(getDocument().battle_workspace,mapInfo,unit.unit_instance_id,x,y,state.placementResidency);
          clearCoordinateDraft();
          state.tile={x,y};
          commit(next,'battle-position-fields');
        }catch(error){notify(error.message,true);}
      };
    }
    properties.querySelector('.unit-edit-panel').insertAdjacentHTML('beforeend',enemySpawnChoiceMarkup(w,unit));
    properties.querySelector('[data-enemy-spawn-table]')?.addEventListener('change',e=>modify(next=>{next.battle.units.find(u=>u.unit_instance_id===state.unit).enemy_spawn_table=e.target.value;},'enemy-spawn-table'));
    bindInitialSortie(properties);
    properties.querySelector('#battle-unit-move').onclick=()=>{try{if(state.moveMode)state.moveMode=false;else startPlacement(w,state);redraw();}catch(error){notify(error.message,true);}};
    const editUnit=change=>modify(next=>change(next.battle.units.find(u=>u.unit_instance_id===state.unit)),'battle-unit-change');
    const pilotSelect=properties.querySelector('#battle-pilot_id');
    bindPilotChoices(properties,w,unit);
    bindRobotPicker(properties,w,()=>{
      bindPilotChoices(properties,w,unit);
      editUnit(u=>{
        applyRobotChoice(w,u,properties.querySelector('#battle-robot_id').value);
        u.pilot_id=pilotSelect.value||null;
      });
    });
    pilotSelect.onchange=()=>editUnit(u=>{u.pilot_id=pilotSelect.value||null;});
    const factionSelect=properties.querySelector('#battle-faction');
    factionSelect.onchange=()=>editUnit(u=>{
      u.faction=factionSelect.value;
      if(u.faction!=='enemy'&&u.detail_settings){
        for(const key of ['reward_exp','reward_gold','reward_parts','reward_part_ids','retreat_hp_ratio','retreat_policy']){
          delete u.detail_settings[key];
        }
      }
    });
    bindDetails(properties);
    const pilotSearch=properties.querySelector('[data-search="pilot_id"]');
    pilotSearch.oninput=()=>bindPilotChoices(properties,w,unit,pilotSearch.value);
    properties.querySelector('#battle-unit-delete').onclick=()=>modify(next=>{const u=next.battle.units.find(u=>u.unit_instance_id===state.unit);u.editor_deleted=!u.editor_deleted;},'battle-unit-delete');
    properties.querySelector('#battle-unit-reset').onclick=()=>mutation('reset_unit',{unit_id:state.unit});
  }
  function renderInitialSortie(){
    properties.innerHTML=initialSortieMarkup(w,getDocument().story_protagonist);bindInitialSortie(properties);
    bindInitialSortieAdder(properties,w,async({robotChoice,pilotId})=>{
      const owner=getDocument(),initial=groups.find(g=>g.id==='@initial');
      if(!initial){notify('원본 초기배치 연결이 없습니다.',true);return;}
      const anchor=unitsForGroup(w,'@initial').find(u=>u.faction==='ally')??unitsForGroup(w,'@initial')[0];
      const position=state.tile??anchor??{x:0,y:0};
      try{
        const result=await api('/api/battle/mutate',{document:owner,operation:'add_unit',data:{wave_id:initial.wave_refs[0],phase_id:'@initial',faction:'ally',x:position.x,y:position.y}});
        if(getDocument()!==owner){notify('작업본이 변경되어 이전 추가 요청을 반영하지 않았습니다.',true);return;}
        const added=result.workspace.battle.units.at(-1);applyRobotChoice(result.workspace,added,robotChoice);added.pilot_id=pilotId;added.initial_sortie=true;
        state.unit=added.unit_instance_id;state.settings='initial-sortie';commit(result.workspace,'initial-sortie-add');
      }catch(error){notify(error.message,true);}
    });
    mountGameTrialControls({root:properties.querySelector('[data-sortie-output]'),owner:getDocument(),getDocument,api,sortie:true});
  }
  function renderSortie(){
    const links=scopedSortie;
    const sourceConditions=unit=>(unit.original_fields?.['フラグ条件']??[])
      .map(field=>field.values).filter(values=>values?.length===2&&values[0]!==-1)
      .map(([id,value])=>`플래그 ${id} = ${value}`).join(' · ');
    properties.innerHTML='<h3>출격 확인 연결 명단</h3><p>원본 출격 확인 호출에서 직접 참조한 목록입니다. 각 행의 원본 조건을 확인하고 명단에서 제외하거나 복구할 수 있습니다. 게임 출력은 원본 호출과 나머지 행의 분기를 유지할 수 있는 편성에 한정합니다.</p>'+links.map(link=>`<section><h4>${esc(link.event_ref)}</h4>${link.unit_refs.map(id=>{const u=w.battle.units.find(u=>u.unit_instance_id===id);return u?`<button data-sortie-unit="${esc(id)}">${unitImageMarkup(unitRobotChoice(u),name(u.robot_id))}<span>${esc(name(unitRobotChoice(u)??u.team_ref))}</span><small>${esc(name(u.pilot_id))} · (${u.x}, ${u.y}) · ${esc(id)}${u.editor_deleted?' · 제외 초안':''}</small>${sourceConditions(u)?`<small>조건부 · ${esc(sourceConditions(u))}</small>`:''}</button><button data-detail-unit="${esc(id)}" ${u.editor_deleted?'disabled':''}>상세설정</button><button type="button" data-sortie-toggle="${esc(id)}">${u.editor_deleted?'명단 복구':'명단 제외 초안'}</button>`:'';}).join('')}<details><summary>원본 호출·분기 조건</summary><pre>${esc(JSON.stringify({call:link.call_raw,conditions:link.branch_path},null,2))}</pre></details></section>`).join('')+(links.length?'':'<p>이 원본에서는 직접 연결된 출격 확인 명단을 찾지 못했습니다.</p>');
    properties.querySelectorAll('[data-sortie-toggle]').forEach(button=>button.onclick=()=>modify(next=>{
      const entry=next.battle.units.find(item=>item.unit_instance_id===button.dataset.sortieToggle);
      if(entry){if(entry.editor_deleted)delete entry.editor_deleted;else entry.editor_deleted=true;}
    },'battle-sortie-availability'));
    bindDetails(properties);
    properties.querySelectorAll('[data-sortie-unit]').forEach(b=>b.onclick=()=>{const u=w.battle.units.find(u=>u.unit_instance_id===b.dataset.sortieUnit),group=groups.find(g=>g.id===state.wave&&u.wave_refs.some(ref=>g.wave_refs.includes(ref)));if(!group){notify('출현 묶음 연결이 미확정인 편성입니다.',true);return;}state.wave=group.id;state.unit=u.unit_instance_id;state.unitQuery='';state.showDeleted=!!u.editor_deleted;state.settings='unit';redraw();});
  }
  function renderCell(){
    const tile=state.tile;if(!tile)return renderUnit();const occupants=unitsAt(gridUnits,tile.x,tile.y);
    if(!occupants.length){
      properties.innerHTML='<section class="unit-add-section"><h3>기체 추가</h3><div class="unit-action-row"><button data-add-faction="ally">아군 추가 초안</button><button data-add-faction="enemy">적군 추가</button></div></section>';
      properties.querySelectorAll('[data-add-faction]').forEach(button=>button.onclick=()=>mutation('add_unit',{wave_id:wave?.wave_refs[0],phase_id:wave?.kind?wave.id:undefined,faction:button.dataset.addFaction,x:tile.x,y:tile.y}));
      return;
    }
    properties.innerHTML=`<h3>이 칸의 기체</h3><p>조건부/복수 편성을 합치지 않고 보존합니다. 각 편성을 선택하세요.</p>${occupants.map(u=>`<button data-cell-unit="${esc(u.unit_instance_id)}">${unitImageMarkup(unitRobotChoice(u),name(u.robot_id))}<span>${esc(name(unitRobotChoice(u)??u.team_ref))}</span><small>${esc(name(u.pilot_id))} · ${esc(u.unit_instance_id)}</small></button><button data-detail-unit="${esc(u.unit_instance_id)}" ${u.editor_deleted?'disabled':''}>상세설정</button>`).join('')}`;
    bindDetails(properties);
    properties.querySelectorAll('[data-cell-unit]').forEach(b=>b.onclick=()=>{selectIndexUnit(w,state,b.dataset.cellUnit);redraw();});
  }
  function renderStages(){
    if(!wave){properties.innerHTML='<p>구간을 선택하세요.</p>';return;}
    if(scenePhase){properties.innerHTML=`<h3>${esc(groupTitle)}</h3><p>대사·연출 구간입니다. 승패 판정은 전투 구간에서 설정합니다.</p>`;return;}
    if(nativePhase){properties.innerHTML=`<h3>${esc(groupTitle)}</h3><div id="native-conditions"></div>`;mountNativeConditions({root:properties.querySelector('#native-conditions'),group:wave.id,visibleUnitIds:[],owner:getDocument(),getDocument,api,notify,onChange:(next,previous)=>{state.history.push(previous);onChange(next);log('battle-native-rule-preview');}});return;}
    const view=groupConditionView(w,wave.id),first=groups.find(g=>g.kind!=='opening')?.id===wave.id;
    properties.innerHTML=`<h3>${esc(groupTitle)} · 승패조건</h3><div id="native-conditions"></div><details class="objective-text-editor"><summary>미션목표 표시 문구</summary><p class="group-condition-note">표시 문구 초안입니다. 게임 판정은 위 목록에서 선택합니다.</p><label>문구 사용 방식<select id="group-condition-mode">${option('source','원본 구간 문구',view.mode)}${first?'':option('inherit','앞 구간과 동일',view.mode)}${option('custom','이 구간 별도 문구',view.mode)}</select></label><p id="group-condition-hint" class="group-condition-note"></p><label>승리 목표 문구<textarea id="group-victory">${esc(koreanText(view.victory_text,view.source_status))}</textarea></label><label>패배 목표 문구<textarea id="group-defeat">${esc(koreanText(view.defeat_text,view.source_status))}</textarea></label><p id="group-condition-message" role="status" aria-live="polite"></p></details>`;
    mountNativeConditions({root:properties.querySelector('#native-conditions'),group:wave.id,visibleUnitIds:units.map(u=>u.unit_instance_id),owner:getDocument(),getDocument,api,notify,onChange:(next,previous)=>{state.history.push(previous);onChange(next);log('battle-native-rule-preview');}});
    const mode=properties.querySelector('#group-condition-mode'),victory=properties.querySelector('#group-victory'),defeat=properties.querySelector('#group-defeat'),hint=properties.querySelector('#group-condition-hint'),message=properties.querySelector('#group-condition-message');
    const updateHint=current=>{victory.readOnly=defeat.readOnly=mode.value!=='custom';hint.textContent=current.source_status==='ambiguous'||current.source_status==='unlinked'?'원본 조건의 연결 확인이 필요합니다. 별도 설정으로 이 구간의 문구를 작성할 수 있습니다.':mode.value==='inherit'?'앞 구간의 조건을 이어받습니다. 이 구간만 바꾸려면 별도 설정을 선택하세요.':mode.value==='custom'?'이 구간의 승리·패배 문구를 편집합니다. 상단 ‘다른 이름으로 저장’으로 저장하세요.':'원본에 연결된 조건을 사용합니다. 이 구간만 바꾸려면 별도 설정을 선택하세요.';};
    updateHint(view);properties.scrollTop=0;properties.scrollIntoView({block:'start'});
    mode.onchange=()=>{try{const settings=mode.value==='custom'?{mode:'custom',victory_text:victory.value,defeat_text:defeat.value}:{mode:mode.value};const preview=groupConditionView(withGroupCondition(w,wave.id,settings),wave.id);victory.value=koreanText(preview.victory_text,preview.source_status);defeat.value=koreanText(preview.defeat_text,preview.source_status);updateHint(preview);message.textContent='';}catch(error){message.textContent=error.message;}};
    const previewText=()=>{
      const owner=getDocument(),id=wave.id,settings=mode.value==='custom'?{mode:'custom',victory_text:victory.value,defeat_text:defeat.value}:{mode:mode.value};
      try{const next=stageGroupCondition(owner,id,settings);state.history.push(owner);onChange(next);victory.setCustomValidity('');message.textContent='미리보기 반영 · 상단 ‘다른 이름으로 저장’으로 저장하세요.';}
      catch(error){victory.setCustomValidity(error.message);message.textContent=error.message;notify(error.message,true);}
    };
    const updateMode=mode.onchange;mode.onchange=()=>{updateMode();previewText();};
    victory.oninput=defeat.oninput=previewText;
  }
  function renderTurn(){
    if(!event)return;
    properties.innerHTML=`<h3>턴·검사 시점 조건 초안</h3><p>원본 트리를 보존하며 초안을 별도로 저장합니다. 반복·HP·좌표 조건의 출력은 지원 전입니다.</p><label>검사 훅<select id="battle-hook">${w.battle_events.hooks.map(h=>option(h.event_id,h.source_function,event.draft_phase_hook??'stage:EventCheck_PPStart')).join('')}</select></label><label>턴 이상<input type="number" min="1" step="1" id="battle-turn" value="${event.draft_turn??4}"></label><button id="battle-turn-apply">조건 초안 적용</button><pre>${esc(JSON.stringify(event.trigger_paths,null,2))}</pre>`;
    properties.querySelector('#battle-turn-apply').onclick=()=>modify(next=>{const e=next.battle_events.events.find(e=>e.event_id===state.event);const t=integerInput(properties.querySelector('#battle-turn').value);if(t<1)throw new Error('턴은 1 이상입니다.');e.draft_turn=t;e.draft_phase_hook=properties.querySelector('#battle-hook').value;},'battle-trigger-draft');
  }
  function renderAction(){
    if(!event){properties.innerHTML='<p>이벤트를 선택하세요.</p>';return;}
    const a=actionRows(event.ordered_actions).find(x=>x.action.action_id===state.action)?.action;
    if(!a){properties.innerHTML='<p>실행 항목을 선택하세요. 원본 명령은 구조·인자·미해독 상태와 함께 보존됩니다.</p>';return;}
    properties.innerHTML=`<h3>실행 항목 · ${esc(a.kind)}</h3><p>${esc(a.status)}</p><p>${esc(a.action_id)}</p>${a.kind==='wait'?`<label>대기 원본 인자값<input type="number" min="0" step="1" id="battle-wait" value="${a.parameters.wait_argument}"></label><button id="battle-wait-apply">수치 적용</button>`:'<p>미해독 명령은 원문과 인자를 유지하며 읽기 전용입니다.</p>'}<div class="battle-toolbar"><button data-action-move="-1">실행 ↑</button><button data-action-move="1">실행 ↓</button><button id="battle-action-delete">삭제/복구 초안</button></div><details open><summary>원본 코드·대화 연결</summary><pre>${esc(a.raw_block??'원문 없는 추가 대기')}</pre><pre>${esc(JSON.stringify(a.dialogue_refs??[],null,2))}</pre></details>${a.branches?`<details><summary>조건 트리·분기</summary><pre>${esc(JSON.stringify(a.branches.map(b=>b.condition),null,2))}</pre></details>`:''}`;
    properties.querySelectorAll('[data-action-move]').forEach(b=>b.onclick=()=>mutation('move_action',{event_id:state.event,action_id:a.action_id,direction:Number(b.dataset.actionMove)}));
    properties.querySelector('#battle-action-delete').onclick=()=>mutation('delete_action',{event_id:state.event,action_id:a.action_id});
    const apply=properties.querySelector('#battle-wait-apply');if(apply)apply.onclick=()=>modify(next=>{const e=next.battle_events.events.find(e=>e.event_id===state.event),target=actionRows(e.ordered_actions).find(x=>x.action.action_id===a.action_id).action;target.parameters.wait_argument=integerInput(properties.querySelector('#battle-wait').value);},'battle-wait-change');
  }
  if(part==='battle'&&container.ownerDocument?.createElement)mountPlacementWindow({container,state,getDocument,waves:groups.map(group=>({id:group.id,name:groupName(group)})),wave:state.wave,map:mapInfo,units:gridUnits,notify,context:placementContext(getDocument(),state,wave,units),
    onWave:selectPlacementWave,
    moveUnit:(id,x,y)=>{const current=getDocument().battle_workspace,u=unitsForGroup(current,state.wave).find(row=>row.unit_instance_id===id);if(!u)throw Error('현재 차수의 기체를 선택하세요.');if(u.x===x&&u.y===y)return;const next=moveOnGrid(current,mapInfo,id,x,y,state.placementResidency);state.unit=id;state.tile={x,y};state.settings='unit';state.moveMode=false;commit(next,'battle-position-drag');}});
  return state;
}
