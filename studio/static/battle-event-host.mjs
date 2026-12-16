import {battleDocumentKey} from './battle-map-host.mjs';
import {prepareMapImage} from './battle-map/map_image.mjs';

function sourceKey(document){
  return JSON.stringify([battleDocumentKey(document),document?.document_id,document?.source_context?.mission_sha256,
    document?.source_context?.install_sha256,document?.source_context?.generated_mission]);
}

export function eventAppearanceKey(appearance){
  return JSON.stringify([appearance.wave_id,appearance.action_id,appearance.call_offset,
    appearance.branch_path?.map(row=>[row.branch_action_id,row.branch_index]),appearance.table_ref]);
}

function viewForSelection(view,selection){
  const filtered=selection?.scene_id||selection?.wave_id||selection?.wave_refs?.length||selection?.unit_instance_id||
    ['action_id','call_offset','branch_path','table_ref'].some(key=>selection?.[key]!=null);
  // An empty candidate list without a placement filter is an unrestricted view.
  if(filtered||!Array.isArray(view.selection?.candidate_route_ids))return view;
  const unrestricted={...view.selection};
  delete unrestricted.candidate_route_ids;
  return {...view,selection:unrestricted};
}

function sceneDisplayTargets(targets,characters){
  if(!targets||!characters?.length)return targets;
  const names=new Map();
  for(const row of characters){
    const pid=row.binding_candidate?.pid;
    const name=typeof row.name_ko==='string'?row.name_ko.trim():'';
    if(!pid||!name)continue;
    if(!names.has(pid))names.set(pid,name);
    else if(names.get(pid)!==name)names.set(pid,null);
  }
  const display=row=>{
    const name=names.get(row.pilot_id);
    return name?{...row,name_ko:name}:row;
  };
  return {...targets,actors:(targets.actors??[]).map(display),units:(targets.units??[]).map(display)};
}

export function createBattleEventHost({container,getDocument,getRevision,commit,api,notify,
  onNavigatePlacement,dialogueMedia,loadModule=()=>import('./battle-map/event_trigger_editor.mjs'),loadMapImage=prepareMapImage}){
  let state={},dispose=null,readPending=null,viewSerial=0,selection=null,reading=null,editing=null;
  const bookmarks=new Map();
  const visible=()=>container.isConnected&&!container.closest('[hidden]');
  const capture=()=>({document:getDocument(),revision:getRevision(),source:sourceKey(getDocument())});
  const owns=owner=>owner.document&&owner.source===sourceKey(getDocument())&&owner.revision===getRevision();
  const bookmark=()=>{
    const doc=getDocument(),saved=bookmarks.get(sourceKey(doc));
    const sha=doc?.battle_workspace?.source_snapshots?.stage?.sha256;
    return saved&&(!sha||saved.source_sha256===sha)?saved:null;
  };
  const placementSelection=()=>{
    const saved=bookmark();
    return saved?.scene_id&&!['@no-placement','@unconfirmed-scene'].includes(saved.scene_id)?{...saved}:undefined;
  };
  function suspend(){
    viewSerial++;
    reading=null;
    dispose?.();
    dispose=null;
  }
  function status(text,retry=false){
    const label=container.ownerDocument.createElement('p');
    label.setAttribute('role','status');
    label.textContent=text;
    container.replaceChildren(label);
    if(retry){
      const button=container.ownerDocument.createElement('button');
      button.type='button';button.textContent='다시 불러오기';button.onclick=()=>render();
      container.append(button);
    }
  }
  async function render(nextSelection){
    const owner=capture();
    if(nextSelection!==undefined)selection={source:owner.source,value:nextSelection};
    if(!visible())return;
    if(nextSelection===undefined&&reading&&owns(reading))return;
    suspend();
    if(!owner.document){status('미션을 선택한 뒤 전투 맵 이벤트를 열어 주세요.');return;}
    const serial=viewSerial;
    const isCurrent=()=>serial===viewSerial&&visible()&&owns(owner);
    reading=owner;
    status('전투 이벤트 원본을 불러오는 중입니다.');
    try{
      const selected=selection;
      const saved=bookmark();
      const seed=selected?.source===owner.source?selected.value:
        saved?{scene_id:saved.scene_id,map_id:saved.map_id}:undefined;
      const readonly=owner.document.event_source_only===true;
      const request=readonly?{event_source_only:true,mission_id:owner.document.mission_id,
        story_protagonist:owner.document.story_protagonist,selection:seed}:
        {document:owner.document,selection:seed,scene_revision:owner.revision};
      const [{mountEventTriggerEditor,pendingEventInputs},view]=await Promise.all([
        loadModule(),api('/api/battle/event-view',request),
      ]);
      if(!isCurrent())return;
      const source=owner.document.battle_workspace?.source_snapshots?.stage?.sha256;
      if(view.mission_id!==owner.document.mission_id||(source&&source!==view.source_sha256))
        throw new Error('전투 이벤트 응답의 미션·원본이 다릅니다.');
      if(selection===selected)selection=null;
      const scenes=new Map((view.scenes??[]).map(row=>[row.id,row]));
      const scene=scenes.get(view.selection?.scene_id);
      const picker=view.authoring?.scene_picker;
      const targets=sceneDisplayTargets(view.authoring?.scene_targets,dialogueMedia?.getCatalog?.()?.characters);
      const editorView=targets?{...view,authoring:{...view.authoring,scene_targets:targets}}:view;
      const sceneMap=view.scene_map;
      const mapId=sceneMap?.map_id??view.selection?.display_map_id??seed?.map_id??null;
      if(scene)bookmarks.set(owner.source,{scene_id:scene.id,map_id:mapId,source_sha256:view.source_sha256});
      else bookmarks.delete(owner.source);
      const appearances=new Map((view.appearances??[]).map(row=>[eventAppearanceKey(row),row]));
      const validPicker=token=>typeof token==='string'&&picker?.token===token&&sceneMap&&sceneMap.map_id===picker.map_id&&
        sceneMap.cols===picker.width&&sceneMap.rows===picker.height&&sceneMap.image_key&&sceneMap.png;
      async function onLoadSceneMap({token}={}){
        if(readonly||!isCurrent()||!validPicker(token))
          throw new Error('현재 문서의 전투맵을 다시 선택하세요.');
        const activeScene=bookmark()?.scene_id;
        const entry=loadMapImage(sceneMap);
        if(!entry)throw new Error('확인된 전투맵 그림이 없습니다.');
        const imageURL=entry.url??await entry.pending;
        if(!isCurrent()||bookmark()?.scene_id!==activeScene||!validPicker(token))
          throw new Error('문서 또는 현재 전투맵이 변경됐습니다. 다시 선택하세요.');
        const choices=picker.deployment_choices?.filter(choice=>choice.scene_id===activeScene);
        return {picker:choices?{...picker,deployment_choices:choices}:picker,
          map:sceneMap,imageURL,actors:targets?.actors??[],units:targets?.units??[]};
      }
      let dialogueRead=0,loadedDialogue=null;
      async function loadDialogue({action_id,call_offset}){
        if(!isCurrent()||!view.dialogue_calls?.some(row=>row.action_id===action_id&&row.call_offset===call_offset))
          throw new Error('수행문의 원본 대사 호출을 다시 선택하세요.');
        const serial=++dialogueRead;
        loadedDialogue=null;
        const answer=await api('/api/battle/event-view',{...request,dialogue:{action_id,call_offset}});
        if(!isCurrent()||serial!==dialogueRead)
          throw new Error('문서 또는 선택한 수행문이 바뀌었습니다.');
        const expected=owner.document.battle_workspace?.source_snapshots?.dlgev?.sha256;
        if(answer.mission_id!==view.mission_id||answer.source_sha256!==view.source_sha256||
            (expected&&answer.dlgev_sha256!==expected)||answer.call?.action_id!==action_id||
            answer.call?.call_offset!==call_offset)
          throw new Error('대사 응답의 미션·원본·호출이 다릅니다.');
        loadedDialogue={action_id,call_offset,dlgev_sha256:answer.dlgev_sha256};
        return answer;
      }
      async function editEvent(edit){
        if(readonly||!isCurrent()||!view.source_sha256||edit?.source_sha256!==view.source_sha256)
          throw new Error('문서 또는 원본이 바뀌었습니다. 변경할 항목을 다시 선택하세요.');
        if(editing&&owns(editing))throw new Error('이벤트 변경을 확인하는 중입니다.');
        if(edit.scene_pick&&!validPicker(edit.scene_pick.token))
          throw new Error('현재 문서와 지도에서 연출 위치를 다시 선택하세요.');
        const request=capture();
        editing=request;
        try{
          const active=bookmark();
          const selection=edit.operation==='upsert_trigger'&&(active?.map_id??mapId)!=null?
            {scene_id:active?.scene_id??scene?.id,map_id:String(active?.map_id??mapId)}:undefined;
          const answer=await api('/api/battle/event-edit',{document:request.document,edit,
            ...(selection?{selection}:{}),...(edit.scene_pick?{scene_revision:request.revision}:{})});
          if(!owns(request))throw new Error('문서 개정이 바뀌었습니다. 현재 작업을 유지합니다.');
          if(edit.scene_pick&&(!isCurrent()||bookmark()?.scene_id!==active?.scene_id))
            throw new Error('지도 선택 중 문서 또는 구간이 바뀌었습니다. 다시 선택하세요.');
          const workspace=answer.workspace;
          if(workspace?.mission_id!==view.mission_id||
              workspace.source_snapshots?.stage?.sha256!==view.source_sha256||
              (edit.operation==='update_dialogue'&&workspace.source_snapshots?.dlgev?.sha256!==edit.dlgev_sha256))
            throw new Error('변경 응답의 전투 이벤트 원본이 다릅니다.');
          if(answer.changed===true){
            commit(getDocument(),workspace);
            const committed=capture();
            // The editor settles its accepted input before the replacement mount.
            setTimeout(()=>{if(owns(committed)&&visible())void render();},0);
          }
          return answer;
        }finally{if(editing===request)editing=null;}
      }
      const result=mountEventTriggerEditor({container,view:viewForSelection(editorView,seed),state,isCurrent,context:{
        document_id:owner.document.document_id,project_id:owner.document.project_id,mission_id:owner.document.mission_id,part:'events',
        protagonist:owner.document.story_protagonist,source_sha256:view.source_sha256,scene_id:scene?.id??null,map_id:mapId,
      },onSelectScene:sceneId=>{
        if(!isCurrent()||!scenes.has(sceneId))return false;
        bookmarks.set(owner.source,{scene_id:sceneId,map_id:mapId,source_sha256:view.source_sha256});
        return true;
      },onReturnPlacement:()=>{
        const target=placementSelection();
        return isCurrent()&&target?onNavigatePlacement(target):false;
      },onEdit:editEvent,onLoadSceneMap,dialogueMedia:dialogueMedia&&{
        ...dialogueMedia,preparePortrait:query=>dialogueMedia.preparePortrait(query,isCurrent),
      },onLoadDialogue:loadDialogue,onEditDialogues:async edit=>{
        if(edit?.operation!=='update_dialogue'||!loadedDialogue?.dlgev_sha256||
            Object.keys(loadedDialogue).some(key=>edit[key]!==loadedDialogue[key]))
          throw new Error('변경할 대사 묶음을 다시 여세요.');
        return editEvent(edit);
      },onNavigatePlacement:(appearance,options={})=>{
        if(!appearance||!isCurrent())return false;
        const row=appearances.get(eventAppearanceKey(appearance));
        const activeScene=bookmark()?.scene_id;
        if(!row?.wave_id||(activeScene&&row.scene_ids&&!row.scene_ids.includes(activeScene)))return false;
        const {unit_instance_id:unit,route_id:route}=options;
        if(unit&&!(row.unit_ids??[]).includes(unit))return false;
        if(route&&!(row.route_ids??[]).includes(route))return false;
        return onNavigatePlacement({source_sha256:view.source_sha256,scene_id:activeScene,appearance:row,unit,route});
      }});
      state=result.state??state;
      dispose=result.dispose??null;
      readPending=result.getPendingInputs??(typeof pendingEventInputs==='function'?()=>pendingEventInputs(state):null);
      const activeScene=result.getSelection?.().scene_id;
      if(scenes.has(activeScene))bookmarks.set(owner.source,{scene_id:activeScene,map_id:mapId,source_sha256:view.source_sha256});
    }catch(error){
      if(isCurrent()){notify(error.message,true);status('전투 이벤트 원본을 불러오지 못했습니다.',true);}
    }finally{if(reading===owner)reading=null;}
  }
  function hasPendingInputs(){
    const doc=getDocument();
    if(!doc)return false;
    const stage=doc.battle_workspace?.source_snapshots?.stage?.sha256;
    const keys=readPending?readPending().map(row=>row.document_key):
      Array.from(state.documents??[]).filter(([,local])=>local.drafts?.size||local.authored?.size).map(([key])=>key);
    for(const key of keys){
      const [documentId,projectId,mission,part,route,sha]=JSON.parse(key);
      if(documentId===(doc.document_id??doc.project_id??null)&&projectId===(doc.project_id??null)&&
         mission===doc.mission_id&&part==='events'&&route===(doc.story_protagonist??null)&&
         (!stage||stage===sha))return true;
    }
    return false;
  }
  return {render,suspend,hasPendingInputs,placementSelection,get busy(){return !!editing&&owns(editing);}};
}
