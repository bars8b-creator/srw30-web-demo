import {mapGroups,replaceWorkspace,selectMapGroup,unitsForGroup} from './battle-map/battle_state.mjs';
import {placementContext,preparePlacementWindow,restorePlacementSelection} from './battle-map/placement_window.mjs';
import {placementCallSelection} from './battle-map/grid_geometry.mjs';

const sourceCallKey=call=>JSON.stringify([call.wave_id,call.action_id,call.call_offset,
  call.branch_path?.map(row=>[row.branch_action_id,row.branch_index]),call.table_ref]);
const mapProjectionKey=workspace=>JSON.stringify([
  workspace?.source_snapshots?.stage?.sha256,workspace?.battle?.map_replacement_edits??null
]);

export function battleDocumentKey(document){
  if(!document)return '';
  return JSON.stringify([document.project_id,document.mission_id,document.story_protagonist].map(value=>String(value??'')));
}

export function isBattleRequestCurrent(document,revision,request){
  return !!document&&battleDocumentKey(document)===request.documentKey&&revision===request.revision;
}

export function resolveAppearancePlacement(workspace,residency,mapIds,request,activeGroup){
  const {appearance,unit,source_sha256}=request;
  if(workspace.source_snapshots?.stage?.sha256!==source_sha256)
    throw new Error('현재 02 원본과 출현 연결의 지문이 다릅니다.');
  const links=residency?.placement_links;
  const call=links?.source.mission_id===workspace.mission_id&&
    links.source.stage_sha256===source_sha256&&
    links.source.preset_sha256===workspace.source_snapshots?.preset?.sha256&&
    links.calls.find(row=>sourceCallKey(row)===sourceCallKey(appearance));
  if(!call||(unit&&!call.unit_instance_ids.includes(unit)))
    throw new Error('원본 호출과 편성을 다시 확인하세요.');
  const groups=mapGroups(workspace).filter(group=>group.wave_refs.includes(appearance.wave_id)&&
    (!group.table_refs||group.table_refs.includes(appearance.table_ref))&&
    (!unit||unitsForGroup(workspace,group.id).some(row=>
      row.unit_instance_id===unit&&row.table_ref===appearance.table_ref)));
  const group=groups.length===1?groups[0]:groups.find(row=>row.id===(request.scene_id??activeGroup));
  if(!group)throw new Error('이 출현과 연결된 02 구간을 하나로 확인할 수 없습니다.');
  const map=call.map_id??residency.maps_by_table?.[appearance.table_ref];
  if(map!=null&&!mapIds.includes(String(map)))
    throw new Error('확인된 원본 지도의 표시 자료가 아직 연결되지 않았습니다.');
  return {group:group.id,map:map==null?null:String(map)};
}

export function resolveScenePlacement(workspace,residency,mapIds,request){
  if(workspace.source_snapshots?.stage?.sha256!==request.source_sha256)
    throw new Error('현재 02 원본과 구간 선택의 지문이 다릅니다.');
  const group=mapGroups(workspace).find(row=>row.id===request.scene_id);
  if(!group)throw new Error('현재 원본에서 연결된 02 구간을 찾을 수 없습니다.');
  const links=residency?.placement_links;
  const calls=links?.source?.mission_id===workspace.mission_id&&
    links.source.stage_sha256===request.source_sha256&&
    links.source.preset_sha256===workspace.source_snapshots?.preset?.sha256
    ? links.calls.filter(row=>group.wave_refs.includes(row.wave_id)&&
        (!group.table_refs||group.table_refs.includes(row.table_ref))):[];
  const maps=new Set(calls.map(row=>row.map_id==null?null:String(row.map_id)));
  const [proven]=maps;
  const map=maps.size===1&&mapIds.includes(proven)?proven:
    mapIds.includes(request.map_id)?request.map_id:null;
  return {group:group.id,map};
}

export function createBattleMapHost({container,properties,getDocument,setDocument,getRevision,history,api,notify,log,onNavigateEvents}){
  let key='',serial=0,state={},mapViews={},missionMapIds=[],mountModule=null,pending=null,selectedOnly=false;
  let mountCurrent=null,targetPlacement=null,linkedAppearance=null,refreshingMap=null;
  let displayedProjection;
  const knownMaps=new Map();
  const current=()=>getDocument();
  const isVisible=()=>container.isConnected&&!container.closest('[hidden]');
  const releaseMount=()=>{mountCurrent=null;state.placementDispose?.();state.placementDispose=null;};
  const alive=(owner,revision,requestKey,requestSerial)=>serial===requestSerial&&isBattleRequestCurrent(current(),getRevision(),{documentKey:requestKey,revision})&&battleDocumentKey(owner)===requestKey;
  const applyMapProjection=(workspace,result)=>{
    const projection=mapProjectionKey(workspace);
    const snapshot={map_views:result.map_views??{},mission_map_ids:result.mission_map_ids??[],
      placement_residency:result.placement_residency??null,
      map_replacement_warning:result.map_replacement_warning??null};
    knownMaps.set(projection,snapshot);
    if(knownMaps.size>24)knownMaps.delete(knownMaps.keys().next().value);
    displayedProjection=projection;
    mapViews=snapshot.map_views;
    missionMapIds=snapshot.mission_map_ids;
    state.placementResidency=snapshot.placement_residency;
    state.mapReplacementWarning=snapshot.map_replacement_warning;
  };
  const message=(text,withRetry=false)=>{
    releaseMount();
    container.innerHTML=`<div class="battle-map-state" role="status"><p>${text}</p>${withRetry?'<button type="button" data-battle-retry>다시 불러오기</button>':''}</div>`;
    container.querySelector('[data-battle-retry]')?.addEventListener('click',()=>{key='';render();});
  };
  async function refreshMapProjection(owner,projection){
    const revision=getRevision();
    if(refreshingMap?.projection===projection&&refreshingMap.revision===revision)return;
    const request={projection,revision};
    const requestKey=key,requestSerial=serial;
    refreshingMap=request;
    message('편집한 전장 표시 자료를 확인하는 중입니다.');
    try{
      const result=await api('/api/battle/load',{document:owner});
      if(!alive(owner,revision,requestKey,requestSerial))return;
      if(mapProjectionKey(result.workspace)!==projection)
        throw new Error('표시 자료가 현재 전장 변경과 일치하지 않습니다.');
      applyMapProjection(owner.battle_workspace,result);
      draw();
    }catch(error){
      if(alive(owner,revision,requestKey,requestSerial)){notify(error.message,true);message('편집한 전장 표시 자료를 불러오지 못했습니다.',true);}
    }finally{if(refreshingMap===request)refreshingMap=null;}
  }
  let replacementMount;
  function attachMapReplacement(viewRoot,isMounted){
    const placementWindow=viewRoot.querySelector('dialog.placement-window');
    if(!placementWindow)return;
    if(state.mapReplacementWarning){
      const note=viewRoot.ownerDocument.createElement('p');
      note.className='placement-notice';
      note.setAttribute('role','status');
      note.textContent=state.mapReplacementWarning+' 원본 전장을 읽기 전용으로 표시합니다. 전장 변경에서 원복할 수 있습니다.';
      placementWindow.querySelector('.placement-layout')?.before(note);
      for(const region of placementWindow.querySelectorAll('.placement-canvas,.placement-roster,.placement-properties'))
        region.inert=true;
      for(const control of placementWindow.querySelectorAll('.placement-toolbar button,.placement-toolbar select')){
        if(!control.matches('[data-placement-panels]'))control.disabled=true;
      }
    }
    const owner=current(),mountRevision=getRevision();
    const ownsMount=()=>isMounted()&&placementWindow.isConnected&&
      isBattleRequestCurrent(current(),getRevision(),{documentKey:battleDocumentKey(owner),revision:mountRevision});
    const stillSameSource=answer=>answer?.source_sha256===owner.battle_workspace.source_snapshots.stage.sha256;
    let editing=false;
    replacementMount??=import('./battle-map/map_replacement_editor.mjs');
    void replacementMount.then(({mountMapReplacementEditor})=>{
      if(!ownsMount())return;
      const ui=mountMapReplacementEditor({
        placementWindow,state:state.mapReplacementUi??=(Object.create(null)),getDocument:current,isCurrent:ownsMount,
        async onLoadMapReplacement(selection){
          if(!ownsMount())throw new Error('현재 원본 전장을 다시 선택하세요.');
          const answer=await api('/api/battle/map-replacement-view',{document:current(),selection});
          if(!ownsMount()||!stillSameSource(answer))throw new Error('문서나 원본 전장이 변경됐습니다.');
          return answer;
        },
        async onEditMapReplacement(edit){
          if(!ownsMount()||!stillSameSource(edit))throw new Error('현재 원본 전장을 다시 선택하세요.');
          if(editing)throw new Error('전장 변경을 확인하는 중입니다.');
          editing=true;
          try{
            const doc=current();
            const answer=await api('/api/battle/map-replacement-edit',{document:doc,edit});
            if(!ownsMount())throw new Error('문서 또는 개정이 바뀌어 전장 변경을 반영하지 않았습니다.');
            const workspace=answer.workspace;
            if(workspace?.mission_id!==owner.mission_id||
                workspace.source_snapshots?.stage?.sha256!==edit.source_sha256)
              throw new Error('변경 응답의 원본 전장이 다릅니다.');
            if(answer.changed===true){
              applyMapProjection(workspace,answer);
              setDocument(replaceWorkspace(doc,workspace,state.history),{dirty:true});
              state.mapReplacementUi.open=true;
              if(edit.candidate_id===null)state.mapReplacementUi.choices?.delete(edit.target_id);
              notify(edit.candidate_id===null?'작업본의 원본 전장을 복원했습니다.':'작업본 전장을 변경했습니다.');
              const revision=getRevision();
              setTimeout(()=>{if(getRevision()===revision&&isMounted())draw();},0);
            }
            return answer;
          }finally{editing=false;}
        }
      });
      const disposePlacement=state.placementDispose;
      state.placementDispose=()=>{ui.dispose();disposePlacement?.();};
    }).catch(error=>{if(ownsMount())notify(error.message,true);});
  }
  const draw=()=>{
    if(!isVisible())return;
    const doc=current(),workspace=doc?.battle_workspace;
    if(!workspace){message('전투 원본 연결을 불러오는 중입니다.');return;}
    if(workspace.mission_id&&workspace.mission_id!==doc.mission_id){message('현재 미션과 연결된 전투 자료가 달라 불러오지 않았습니다.',true);return;}
    const projection=mapProjectionKey(workspace);
    if(projection!==displayedProjection){
      const stored=knownMaps.get(projection);
      if(!stored){void refreshMapProjection(doc,projection);return;}
      applyMapProjection(workspace,stored);
    }
    const ids=[...new Set((missionMapIds.length?missionMapIds:workspace.battle?.map_ids_raw??[]).map(String))];
    if(targetPlacement){
      const {request,documentKey}=targetPlacement;targetPlacement=null;
      try{
        if(documentKey!==battleDocumentKey(doc))throw new Error('문서가 바뀌었습니다. 02 구간을 다시 선택하세요.');
        const target=request.appearance
          ? resolveAppearancePlacement(workspace,state.placementResidency,ids,request,state.wave)
          : resolveScenePlacement(workspace,state.placementResidency,ids,request);
        if(target.group!==state.wave||(target.map!==null&&target.map!==state.mapId)){
          selectMapGroup(workspace,state,target.group);
          if(target.map!==null)state.mapId=target.map;
          restorePlacementSelection(state,unitsForGroup(workspace,target.group,state.showDeleted));
        }
        if(request.appearance){
          state.unit=request.unit??null;
          const row=unitsForGroup(workspace,target.group).find(unit=>unit.unit_instance_id===state.unit);
          state.tile=row?{x:row.x,y:row.y}:null;
          state.settings=row?'unit':'cell';
          linkedAppearance={group:target.group,map:target.map,appearance:request.appearance,
            source_sha256:request.source_sha256,unit:request.unit??null,route:request.route};
          if(target.map===null)notify('원본의 배치 지도는 미확정입니다. 연결된 차수를 열었습니다.');
        }
        preparePlacementWindow(state,doc).open=true;
      }catch(error){notify(error.message,true);}
    }
    const selected=ids.includes(state.mapId)?state.mapId:(state.mapId=ids[0]??'');
    const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const setup=selectedOnly?'<p class="grid-note" role="status">선택 미션의 원본 배치를 편집할 수 있습니다. 설치 전체 명단을 준비하는 중입니다. <button type="button" data-battle-connect>설치 목록 다시 확인</button></p>':'';
    releaseMount();
    container.innerHTML=`${setup}<div class="battle-map-toolbar" ${ids.length<2?'hidden':''}><label>이 미션의 맵<select aria-label="이 미션의 맵">${ids.map(id=>`<option value="${escape(id)}">맵 ${escape(id)}${mapViews[id]?'':' · 원본 맵 자료 미확인'}</option>`).join('')}</select></label></div><div class="battle-map-module"></div>`;
    container.querySelector('[data-battle-connect]')?.addEventListener('click',()=>{key='';render();});
    const picker=container.querySelector('select');if(picker){picker.value=selected;picker.onchange=()=>{state.mapId=picker.value;state.tile=null;state.moveMode=false;draw();};}
    if(typeof mountModule!=='function'){message('전투 편집기를 불러오는 중입니다.');return;}
    if(history){state.history=history;state.globalHistory=true;}
    const viewRoot=container.querySelector('.battle-map-module');
    let generation=0;
    const remount=()=>{
      if(mountCurrent!==remount||!isVisible())return;
      const viewGeneration=++generation;
      state=mountModule({container:viewRoot,properties,getDocument:current,getRevision,
        onChange:next=>setDocument(next,{dirty:true}),onSaved:next=>setDocument(next,{dirty:true}),
        api,notify,part:'battle',state,mapInfo:mapViews[selected],log,
        appearanceSelection:linkedAppearance&&linkedAppearance.group===state.wave&&
          (linkedAppearance.map===null||linkedAppearance.map===selected)?linkedAppearance:null,
        onOpenAppearance:(unit,selection)=>{
          if(mountCurrent!==remount||generation!==viewGeneration||!isVisible())return;
          targetPlacement={documentKey:battleDocumentKey(current()),
            request:{...selection,unit,scene_id:state.wave}};
          draw();
        },
        renderCurrent:()=>mountCurrent?.(),
        isRenderCurrent:()=>mountCurrent===remount&&generation===viewGeneration&&isVisible()});
      attachMapReplacement(viewRoot,()=>mountCurrent===remount&&generation===viewGeneration&&isVisible());
      if(onNavigateEvents){
        const group=mapGroups(workspace).find(row=>row.id===state.wave);
        const active=placementContext(current(),state,group,unitsForGroup(workspace,state.wave,state.showDeleted));
        if(!active)return;
        const toEvents=()=>{
          if(mountCurrent!==remount||generation!==viewGeneration||!isVisible())return;
          const refs=active.unit_wave_refs.length?active.wave_refs.filter(id=>active.unit_wave_refs.includes(id)):active.wave_refs;
          const linked=linkedAppearance?.group===active.group_id&&linkedAppearance.unit===active.unit_instance_id&&
            (linkedAppearance.map===null||linkedAppearance.map===active.map_id)?linkedAppearance:null;
          const unit=unitsForGroup(workspace,group.id,state.showDeleted)
            .find(row=>row.unit_instance_id===active.unit_instance_id);
          const exact=placementCallSelection(workspace,state.placementResidency,group,unit,linked,active.map_id).selected;
          const selection={scene_id:active.group_id,wave_refs:refs,map_id:active.map_id};
          if(refs.length===1)selection.wave_id=refs[0];
          if(active.unit_instance_id)selection.unit_instance_id=active.unit_instance_id;
          if(exact&&refs.includes(exact.wave_id)){
            Object.assign(selection,{action_id:exact.action_id,call_offset:exact.call_offset,
              branch_path:exact.branch_path,table_ref:exact.table_ref,wave_id:exact.wave_id});
            if(linked?.route)selection.route_id=linked.route;
          }
          onNavigateEvents(selection);
        };
        for(const toolbar of [viewRoot,viewRoot.querySelector('.placement-toolbar')]){
          if(!toolbar)continue;
          const button=container.ownerDocument.createElement('button');
          button.type='button';button.textContent='연결된 전투 이벤트 보기';
          button.onclick=toEvents;toolbar.append(button);
        }
      }
    };
    mountCurrent=remount;
    remount();
  };
  async function load(owner,revision,requestKey,requestSerial){
    try{
      const [module,result,catalog,display]=await Promise.all([
        import('./battle-map/battle_editor.mjs'),
        api('/api/battle/load',{document:owner}),
        import('./battle-map/installed_catalog.mjs'),
        import('./battle-map/unit_display.mjs')
      ]);
      if(!alive(owner,revision,requestKey,requestSerial))return;
      const workspace=result.workspace??result.document?.battle_workspace;
      if(!workspace)throw new Error('전투 원본 응답에 작업공간이 없습니다.');
      if(workspace.mission_id&&workspace.mission_id!==owner.mission_id)throw new Error('응답의 전투 미션이 선택한 미션과 일치하지 않습니다.');
      if(result.installed_catalog)catalog.setInstalledCatalog(result.installed_catalog,workspace);
      selectedOnly=result.selected_source_only===true;
      applyMapProjection(workspace,result);
      mountModule=module.mountBattleModule;display.setObjectiveLabels(result.objective_labels);
      setDocument({...owner,battle_workspace:workspace},{dirty:false});
      if(result.reconnected){log('battle-catalog-auto-reconnect');notify('현재 설치 자료에 자동 연결했습니다. 기존 편집 내용은 유지하고 연결 전 작업본을 백업했습니다.');}
      draw();
    }catch(error){if(alive(owner,revision,requestKey,requestSerial)){notify(error.message,true);message('전투 원본을 불러오지 못했습니다.',true);}}
    finally{if(pending?.serial===requestSerial)pending=null;}
  }
  function render(){
    const doc=current(),nextKey=battleDocumentKey(doc);
    if(!doc){key=nextKey;serial++;message('미션을 선택한 뒤 전투 맵을 열어 주세요.');return;}
    const revision=getRevision();
    if(nextKey===key&&pending?.key===nextKey&&pending.revision===revision)return;
    if(nextKey===key&&doc.battle_workspace){draw();return;}
    releaseMount();
    if(key!==nextKey)linkedAppearance=null;
    key=nextKey;const requestSerial=++serial;state={};mapViews={};mountModule=null;
    knownMaps.clear();displayedProjection=undefined;
    pending={key:nextKey,revision,serial:requestSerial};
    message('전투 원본 연결 확인 중입니다.');void load(doc,revision,nextKey,requestSerial);
  }
  return {
    render,
    hasPendingCoordinates(){
      const doc=current();
      if(!state.coordinateDrafts?.size||!doc||key!==battleDocumentKey(doc))return false;
      const units=new Map(doc.battle_workspace?.battle?.units?.map(u=>[u.unit_instance_id,u]));
      for(const [id,draft] of state.coordinateDrafts){
        const unit=units.get(JSON.parse(id).at(-1));
        if(unit&&draft.baseline[0]===String(unit.x)&&draft.baseline[1]===String(unit.y))return true;
      }
      return false;
    },
    eventSelection(){
      const doc=current();
      return key===battleDocumentKey(doc)&&state.wave?{scene_id:state.wave,map_id:state.mapId}:undefined;
    },
    selectPlacement(request){targetPlacement={request,documentKey:battleDocumentKey(current())};},
    suspend(){releaseMount();container.replaceChildren();},
    invalidate(){releaseMount();key='';serial++;targetPlacement=null;linkedAppearance=null;},
  };
}
