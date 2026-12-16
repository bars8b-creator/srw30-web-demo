import {syncProtagonistArtwork} from './protagonist-artwork.mjs';
import {mountHomeSaveRoster} from './home-save-roster.mjs';
const headerObserver=new ResizeObserver(entries=>{document.documentElement.style.setProperty('--studio-header-height',(entries[0].borderBoxSize?.[0]?.blockSize??entries[0].target.getBoundingClientRect().height)+'px');});headerObserver.observe(document.querySelector('body>header'));
import {createIntermissionFrameHost} from './intermission-frame-host.mjs';
import {createEditHistory} from './edit-history.mjs';
import {applyText,resetText,moveItem,saveSnapshot,uploadForDocument,requestForCurrent} from './state.mjs';
import {automaticDemoTables,selectResourceCode} from './import_flow.mjs';
import {toggleSegment,restoreSelection,previewAsset,mediaDescription,annotateMedia,audioCode,audioPreviewMarkup} from './media.mjs';
import {dialogueBody,setEditorDialogueBody,setDialogueCastMode,isSubtitle,previewSpeaker,sourceSpeaker} from './dialogue_text.mjs';
import {getCast as storedCast,setCastCharacter,setCastExpression,chorusMode as storedChorus,editorCastPositions as storedPositions,addCastEditor,moveCastPosition,removeCastEditor,resetDialogue} from './cast.mjs';
import {createSourceResolver,sourceRowView,materializeSourceCast} from './source_cast.mjs';
import {backgroundItems,backgroundPreview,backgroundMember,selectBackground,bindBackgroundReplacement,firstOpeningBackground,showBackgroundImage} from './backgrounds.mjs';
import {sourceFlagBranchesMarkup} from './source_flag_diagnostics.mjs';
import {prepareBackgroundUpload,readImageDimensions} from './background_upload.mjs';
import {SFX_TIMINGS,SOUND_UPLOAD_HELP,attachUploadedSound,bindReplacement} from './demo_sfx.mjs';
import {BGM_UPLOAD_HELP,attachUploadedBgm,bindBgmReplacement} from './demo_bgm.mjs';
import {filterMissions,missionLabel,missionDetails,missionCanEdit,missionLocation,missionEventTags} from './mission_selection.mjs';
import {koreanMenuName,referenceSearchNames,setReferenceNames} from './menu-korean-labels.mjs';
import {createReferenceNameReload} from './reference-name-reload.mjs';
import {referenceNames} from './reference-names-data.mjs';
import {visibleDialogues,deleteDialogue,moveDialogue,routeMoveIndex} from './dialogue_actions.mjs';
import {rowProtagonist,routeDialogues,protagonistLabel} from './protagonist.mjs';
import {storyFilePayload,createWriteGate} from './persistence.mjs';
import {activeTrial,blocksMissionApply,missionCanPrepare} from './game_trial.mjs';
import {applyPendingBodies,saveAsPayload} from './global_actions.mjs';
import {requestDesktopClose} from './desktop_bridge.mjs';
import {withUpdateProgress,renderUpdateProgress as drawUpdateProgress} from './update_progress.mjs';
import {attachEditorSplitter} from './editor_splitter.mjs';
import {attachDemoViewport} from './demo_layout.mjs';
import {splitDemoLocked} from './demo_access.mjs';
import {createBattleMapHost} from './battle-map-host.mjs';
import {createBattleEventHost} from './battle-event-host.mjs';
import {renderNotice,attachHelpActions} from './notice_actions.mjs';
import {mountCampaignHost} from './campaign-host.mjs';
import {createResetConfirmation} from './reset_confirmation.mjs';
import {chartWindowTarget,chartWindowState,chartWindowChannel,chartWindowURL} from './campaign-window.mjs';
import {mountMissionProgression,acceptIntermissionCommit} from './mission-progression.mjs';

import {applySourceFingerprint,applyScopeKey,chartApplyOutcome,createGameApplyReview} from './game-apply-review.mjs';
import {openBundle} from './game-bundle.mjs';

const $=id=>document.getElementById(id);
const gameApplyReview=createGameApplyReview($);
attachEditorSplitter({editor:$('editor'),handle:$('editor-splitter'),center:$('editor-center-pane'),properties:$('editor-properties-pane')});
const syncDemoViewport=attachDemoViewport({editor:$('editor'),footer:$('workspace-footer')});
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const chartWindow=chartWindowTarget(location.hash);
const chartChannel=chartWindow?chartWindowChannel(window,chartWindow.channel):null;
if(chartWindow){
  document.title='시나리오 차트 · 새 창';
  if(chartWindow.draft)sessionStorage.setItem('srw-chart-draft:'+chartWindow.project,chartWindow.draft);
  window.history.replaceState(null,'',chartWindowURL({...chartWindow,draft:''}));
}
let lastChartWindowState='',chartWindowWrite=Promise.resolve();
function reportChartWindowState(data){
  if(!chartChannel||!data?.ready||data.saving)return;
  const state=chartWindowState(data,chartWindow.project),key=JSON.stringify(state);
  if(!state||key===lastChartWindowState)return;
  lastChartWindowState=key;
  chartChannel.postMessage({kind:'chart-window-state',...state});
  const native=window.pywebview?.api;
  if(native?.remember_chart_window)chartWindowWrite=chartWindowWrite
    .then(()=>native.remember_chart_window(chartWindow.channel,state)).catch(()=>{});
}
const token=document.querySelector('meta[name="editor-token"]').content;
let boot,doc=null,dirty=false,tab='home',part='opening',missionRows=[],sourceChoice=null,sourceDiagnostics=null,selectedLog=null;
let missionOpenSerial=0;
let campaignStatus=null;
let battleMapHost=null,battleEventHost=null,battlePanel=null;
let selection={opening:{segment:null,row:null},ending:{segment:null,row:null}},documentHistory=createEditHistory(),editRevision=0,switchRequestRevision=0;
let activeCastPosition='left',castRow=null;
let sourceResolver=null,characterNameCounts=new Map();
let gamePrepared=null,gameState=null;
let gameSupport=null,gameSupportSerial=0;
let globalActionBusy=false;
let emergencyJob=null,emergencyOwner=null,handledEmergency=null,emergencyPolling=false,emergencySubmitting=false;
let globalActionError='';
const storyRouteLabel=route=>({male:'남주인공(엣지)',female:'여주인공(아즈)'}[route]??'주인공 경로 미지정');
const selectedMissionLabel=row=>missionLabel(row,$('mission-protagonist').value);
function shownDialogues(segment){return routeDialogues(doc?.demos[part],segment,doc?.story_protagonist??'all');}
const projectWrites=createWriteGate(()=>status());
const castPositions=['left','center','right'],castLabels={left:'좌측',center:'중앙',right:'우측'};
function castView(row){return sourceRowView(row,sourceResolver);}
function getCast(row){return storedCast(castView(row));}
function chorusMode(row){return storedChorus(castView(row));}
function editorCastPositions(row){return storedPositions(castView(row));}
function editCast(row){materializeSourceCast(row,sourceResolver);}
function updateCharacterCatalog(){
  sourceResolver=createSourceResolver(boot.catalog);characterNameCounts=new Map();
  for(const c of boot.catalog.characters){const name=characterDisplay(c);characterNameCounts.set(name,(characterNameCounts.get(name)??0)+1);}
}
const characterDisplay=c=>koreanMenuName(c,c.name_ko);
function speakerLabel(c){const name=characterDisplay(c);return name+(characterNameCounts.get(name)>1?' · '+(c.binding_candidate?.pid??c.character_id):'')+(c.sync_availability==='MOD_PENDING'?' · 모드 제작 대기':c.sync_availability==='UNRESOLVED_IMAGE'?' · 이미지 연결 확인 필요':c.expression_ids?.length===0?' · 이미지 없음':'');}
const nameReload=createReferenceNameReload({
  fetchNames:()=>fetch('/api/reference-names',{cache:'no-store'}),
  publish(state,table){
    setReferenceNames(table,{announce:true});
    showNameStatus(state);
    refreshNameViews();
  }
});
function showNameStatus(state){
  let status=$('reference-name-status');
  if(!status){
    status=document.createElement('div');status.id='reference-name-status';status.setAttribute('role','status');
    $('workspace-summary').after(status);
  }
  status.hidden=state.phase==='READY';
  if(state.phase==='UNAVAILABLE'){
    const retry=document.createElement('button');
    retry.type='button';retry.textContent='이름 자료 다시 읽기';retry.onclick=()=>nameReload.retry(state);
    status.replaceChildren('이름 자료 미연결 · ',retry);
  }else status.replaceChildren(status.hidden?'':'이름 자료 준비 중');
}
function refreshNameViews(){
  updateCharacterCatalog();
  if(!doc)return;
  // Refresh names without remounting the property form or creating an undo entry.
  const list=$('segments'),top=list.scrollTop,left=list.scrollLeft;
  $('cast-controls')?.dispatchEvent(new Event('reference-names'));
  renderPreview();renderSegments();
  list.scrollTop=top;list.scrollLeft=left;
}
async function reloadDisplayNames({prepare=false}={}){
  // Only called after registration/update succeeds, never while a picker is open.
  clearTimeout(resourcePollTimer);++resourcePollSerial;
  priorityPortraits.clear();portraitRequests.delete(boot);
  boot.resource_preparation={state:'WAITING_CONNECTION',generation:null};
  boot.catalog={...boot.catalog,characters:[],expressions:[]};
  const ticket=await nameReload.confirm();
  if(!ticket)return null;
  // Retrying names does not cancel the current connection's character preparation.
  const active=()=>nameReload.state.generation===ticket.generation;
  let current;
  try{
    if(prepare){
      const progress=await api('/api/resource-prepare');
      if(!active())return null;
      if(progress.state!=='READY'){watchResourcePreparation(progress);return {active};}
    }
    const response=await fetch('/api/bootstrap',{cache:'no-store'});
    if(!active())return null;
    if(!response.ok)throw Error('현재 연결의 인물 자료를 읽을 수 없습니다.');
    current=await response.json();
    if(!active())return null;
  }catch(error){
    if(!active())return null;
    throw error;
  }
  if(current.resource_preparation?.state==='READY'){
    boot.catalog=current.catalog;boot.resource_preparation=current.resource_preparation;refreshNameViews();
  }else watchResourcePreparation(current.resource_preparation);
  return {active,current};
}
function characterSummary(){const images=boot.catalog.characters.filter(c=>c.expression_ids?.length).length;return `이미지 인물·외형 ${images}항목 · 전체 목록 ${boot.catalog.characters.length}항목`;}
let resourcePollTimer=null,resourcePollSerial=0;
const priorityPortraits=new Set();
const portraitRequests=new WeakMap();
const priorityBackgrounds=new Map();
let pendingScenePreviews=0,loadedSupportTimer=null;
function watchResourcePreparation(state=boot?.resource_preparation){
  clearTimeout(resourcePollTimer);const serial=++resourcePollSerial;
  if(boot&&state){
    if(boot.resource_preparation?.generation!==state.generation)priorityPortraits.clear();
    boot.resource_preparation=state;
  }
  if(!state||state.state==='READY')return;
  $('workspace-summary').textContent=state.message||'설치 원본 자료를 준비하고 있습니다.';
  if(state.state==='WAITING_CONNECTION')return;
  if(state.state==='FAILED'){notify('원본 자료를 준비하지 못했습니다. 게임 경로를 확인한 뒤 인물 자료 새로고침을 누르세요: '+state.message,true);return;}
  resourcePollTimer=setTimeout(async()=>{
    try{
      const response=await fetch('/api/resource-status');const progress=await response.json();
      if(!response.ok)throw new Error(progress.error||'자료 준비 상태 확인 실패');
      if(serial!==resourcePollSerial)return;
      if(progress.state!=='READY'){watchResourcePreparation(progress);return;}
      const current=await (await fetch('/api/bootstrap')).json();
      if(serial!==resourcePollSerial)return;
      if(current.resource_preparation?.state!=='READY'){watchResourcePreparation(current.resource_preparation);return;}
      boot.catalog=current.catalog;boot.resource_preparation=current.resource_preparation;refreshNameViews();
      $('workspace-summary').textContent=`${characterSummary()} · 표정 ${boot.catalog.expressions.length}개 · 저장 작업 ${current.projects.length}개`;
      if(missionRows.length)void refreshMissionAnnotations();
      if(!scenePreviewLoading())void refreshSourceAudio();
    }catch(error){if(serial===resourcePollSerial)notify('원본 자료 준비 상태를 읽지 못했습니다: '+error.message,true);}
  },1500);
}


function remedyAction(id){
  $('notice').hidden=true;
  if(id==='home'){showTab('home');return;}
  if(id==='missions'){showTab('missions');if(!missionRows.length)readMissions().catch(e=>notify(e.message,true));return;}
  if(id==='battle'&&doc){part='battle';showTab('editor');return;}
  if(id==='battle'){remedyAction('missions');return;}
  showTab('home');const target=$(id==='reconnect'?'battle-reconnect':id==='projects'?'saved-projects':id==='game'?'game-prepare':'mod-update');
  target?.closest('article')?.scrollIntoView({block:'center'});target?.focus({preventScroll:true});
}
function notify(message,error=false){renderNotice($('notice'),message,error,remedyAction);clearTimeout(notify.timer);if(!error)notify.timer=setTimeout(()=>$('notice').hidden=true,12000);}
attachHelpActions(document.body,remedyAction);
function confirmBackgroundSize({width,height}){
  const dialog=$('background-size-dialog');$('background-size-actual').textContent=`선택한 이미지: ${width} × ${height} px`;
  return new Promise(resolve=>{
    let accepted=false;
    $('background-size-continue').onclick=()=>{accepted=true;dialog.close();};
    $('background-size-cancel').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>resolve(accepted),{once:true});dialog.showModal();$('background-size-cancel').focus();
  });
}
async function uploadBackground(segment){
  const input=$('background-upload'),file=input.files[0],target=doc;if(!file)return;
  input.disabled=true;
  try{
    const size=await prepareBackgroundUpload(file,readImageDimensions,confirmBackgroundSize,()=>doc===target);
    if(!size.allowed){if(size.reason==='project_changed')notify('프로젝트가 바뀌어 배경 업로드를 취소했습니다.');return;}
    const uploaded=await uploadForDocument(target,segment,async()=>{
      const bytes=new Uint8Array(await file.arrayBuffer());
      if(doc!==target)throw new Error('프로젝트가 바뀌어 배경 업로드를 취소했습니다.');
      let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      const result=await api('/api/background',{project_id:target.project_id,filename:file.name,data:btoa(binary)});
      result.asset.width??=size.width;result.asset.height??=size.height;result.asset.size_warning??=size.size_warning;return result;
    },()=>doc,snapshot);
    if(!uploaded.attached){notify('업로드 중 프로젝트가 바뀌어 현재 작업에 연결하지 않았습니다. 원래 프로젝트에서 다시 등록하세요.');return;}
    mark();renderProperties();notify(`배경 ${size.width} × ${size.height} px를 등록했습니다. 구간 미리보기 적용을 눌러 확인하세요.`);log('upload-background');
  }catch(e){notify(e.message,true);}finally{input.value='';input.disabled=false;}
}
async function uploadSound(row){
  const input=$('sfx-upload'),file=input.files[0],owner=doc,revision=editRevision;if(!file)return;
  input.disabled=true;
  try{
    if(file.size>10*1024*1024)throw new Error('효과음은 10MB 이하로 선택하세요.');
    if(!/\.wav$/i.test(file.name))throw new Error('WAV PCM 16비트 파일을 선택하세요.');
    const bytes=new Uint8Array(await file.arrayBuffer());let binary='';
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    if(doc!==owner||editRevision!==revision)throw new Error('작업이 변경되어 효과음 업로드를 취소했습니다.');
    notify('효과음을 게임 형식으로 변환하고 교체 가능한 슬롯을 확인하고 있습니다.');
    const result=await api('/api/sound-upload',{project_id:owner.project_id,filename:file.name,data:btoa(binary)});
    if(doc!==owner||editRevision!==revision)throw new Error('업로드 중 작업이 변경되어 현재 대사에 연결하지 않았습니다.');
    snapshot();attachUploadedSound(doc,row,result.asset);mark();renderProperties();
    notify('효과음을 업로드했습니다. 교체할 기존 슬롯을 직접 선택하세요.');log('upload-sfx');
    chooseSoundSlot(result.asset,result,owner);
  }catch(error){notify(error.message,true);}finally{input.value='';input.disabled=false;}
}
function chooseSoundSlot(asset,result,owner=doc){
  pauseAudio();$('media-dialog').classList.add('sound-slot-picker');$('close-media').textContent='취소';$('media-reset').hidden=true;$('media-title').textContent='업로드 효과음 · 교체할 기존 슬롯 선택';$('media-search').value='';$('media-detail').hidden=true;
  const close=()=>{pauseAudio();$('media-dialog').close();};
  const show=slot=>{
    const label=mediaDescription(owner,'sfx',slot.code_raw);
    $('media-detail').hidden=false;
    $('media-detail').innerHTML=`<h3>${esc(label.name||slot.code_raw)}</h3><p class="hint">이 슬롯을 쓰는 다른 장면의 효과음도 함께 바뀝니다. 실제 파일 교체는 상단 ‘게임 적용’ 때 진행하며, ‘전체 초기화’로 원복합니다.</p><p class="code">${esc(slot.code_raw)} · 변환 ${result.encoded_bytes.toLocaleString()} / 용량 ${slot.capacity.toLocaleString()} 바이트</p><button id="choose-sound-slot" class="primary">이 슬롯 교체로 설정</button><label>기존 효과음</label><audio id="slot-source-audio" controls preload="metadata" src="/api/audio?id=${encodeURIComponent(slot.asset_id)}"></audio><label>업로드 효과음 · ${esc(asset.name)}</label><audio id="slot-upload-audio" controls preload="metadata" src="${assetURL(asset.asset_id)}"></audio>`;
    bindAudio('slot-source');bindAudio('slot-upload');
    $('choose-sound-slot').onclick=()=>{if(doc!==owner){close();return;}snapshot();bindReplacement(asset,slot.binding);mark();close();renderProperties();notify('교체 슬롯을 설정했습니다. 상단 게임 적용 전까지 게임 파일은 바뀌지 않습니다.');};
  };
  function render(){const q=$('media-search').value.trim().toLowerCase(),slots=result.slots.filter(s=>(s.code_raw+' '+mediaDescription(owner,'sfx',s.code_raw).name+' '+mediaDescription(owner,'sfx',s.code_raw).description).toLowerCase().includes(q));
    $('media-items').innerHTML=slots.map((s,i)=>`<button class="media-card" data-slot-index="${i}"><strong>${esc(mediaDescription(owner,'sfx',s.code_raw).name||s.code_raw)}</strong><small>원본 ${s.duration_seconds.toFixed(2)}초 · 교체 가능</small></button>`).join('')||'<p class="hint">이 파일이 들어갈 슬롯이 없습니다. 취소한 뒤 대사 설정의 업로드에서 더 짧은 파일을 선택하세요.</p>';
    $('media-items').querySelectorAll('[data-slot-index]').forEach(b=>b.onclick=()=>show(slots[Number(b.dataset.slotIndex)]));
  }
  $('close-media').onclick=close;$('media-dialog').onclose=pauseAudio;$('media-search').oninput=render;render();$('media-dialog').show();
}
async function reopenSoundSlots(asset){const owner=doc;notify('교체 가능한 효과음 슬롯을 확인하고 있습니다.');try{const result=await api('/api/sound-slots',{project_id:owner.project_id,asset});if(doc===owner)chooseSoundSlot(asset,result,owner);}catch(error){notify(error.message,true);}}
async function uploadBgm(segment){
  const input=$('bgm-upload'),file=input.files[0],owner=doc,revision=editRevision;if(!file)return;input.disabled=true;
  try{
    if(file.size>60*1024*1024||!file.name.toLowerCase().endsWith('.wav'))throw new Error(BGM_UPLOAD_HELP);
    const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    if(doc!==owner||editRevision!==revision)throw new Error('작업이 변경되어 BGM 업로드를 취소했습니다.');
    notify('BGM을 업로드하고 교체 가능한 슬롯을 확인하고 있습니다.');
    const result=await api('/api/bgm-upload',{project_id:owner.project_id,filename:file.name,data:btoa(binary)});
    if(doc!==owner||editRevision!==revision)throw new Error('업로드 중 작업이 변경되어 현재 구간에 연결하지 않았습니다.');
    snapshot();attachUploadedBgm(doc,segment,result.asset);mark();renderProperties();chooseBgmSlot(result.asset,result,owner);log('upload-bgm');
  }catch(error){notify(error.message,true);}finally{input.value='';input.disabled=false;}
}
function chooseBgmSlot(asset,result,owner=doc){
  const resources=audioResources()?.by_kind.bgm??[];
  const items=result.slots.map(slot=>({id:slot.code_raw,name:slot.name||slot.code_raw,description:`원본 ${slot.duration_seconds.toFixed(1)}초 · ${slot.binding.looping?'반복':'한 번 재생'} · ${slot.code_raw}`,resource:resources.find(r=>r.code_raw===slot.code_raw)??{code_raw:slot.code_raw,selectable:true},slot}));
  openMedia('bgm',null,{items,title:`BGM 교체 슬롯 · 형식 일치 ${items.length}/${result.total_slots}개`,uploadedAsset:asset,
    warning:'이 슬롯을 사용하는 다른 미션·양쪽 주인공의 장면도 함께 바뀝니다. 원본은 자동 백업하며 전체 초기화로 복원합니다. 선택할 때 변환 용량을 검사합니다.',
    onSelect:async(item,currentOwner,revision)=>{const button=$('choose-media');button.disabled=true;try{
      const value=await api('/api/bgm-bind',{project_id:owner.project_id,asset,code_raw:item.slot.code_raw});
      if(doc!==currentOwner||editRevision!==revision)throw new Error('작업이 변경되어 BGM 슬롯 선택을 취소했습니다.');
      bindBgmReplacement(asset,value.binding);
    }finally{button.disabled=false;}}
  });
}
async function reopenBgmSlots(asset){const owner=doc,revision=editRevision;notify('BGM 교체 슬롯을 확인하고 있습니다.');try{const result=await api('/api/bgm-slots',{project_id:owner.project_id,asset});if(doc===owner&&editRevision===revision)chooseBgmSlot(asset,result,owner);}catch(error){notify(error.message,true);}}
async function api(path,data){
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Editor-Token':token},body:JSON.stringify(data??{})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'작업에 실패했습니다.');if(result._log_warning)notify(result._log_warning,true);return result;
}
function bind(id,fn){$(id).addEventListener('click',async event=>{const button=event.currentTarget;button.disabled=true;try{await fn();}catch(error){notify(error.message,true);}finally{button.disabled=false;if(id==='add-segment')button.disabled=!doc;if(id==='add-dialogue')button.disabled=!doc||!current().segment;if(['save','check','export-story','reset-project'].includes(id))button.disabled=!doc||!!sourceChoice||projectWrites.busy||globalActionBusy;if(['import-story','reopen'].includes(id))button.disabled=projectWrites.busy;if(id.startsWith('game-')||['save-as','reset-project','chart-undo','chart-redo'].includes(id))status();}});}
function mark(){editRevision++;dirty=true;globalActionError='';if(emergencyJob&&!['QUEUED','WAIT_GAME_EXIT','RUNNING'].includes(emergencyJob.state))emergencyJob=null;status();}
function status(){
  missionControls();
  for(const button of document.querySelectorAll('[data-tab]'))button.disabled=globalActionBusy;
  $('mission-protagonist').disabled=globalActionBusy||Boolean(chartWindow);
  syncProtagonistButtons();
  const historyState=activeHistoryState();for(const action of ['undo','redo']){const b=$('chart-'+action);b.hidden=false;b.disabled=globalActionBusy||projectWrites.busy||historyState.busy||!historyState[action];}
  $('campaign-return').disabled=globalActionBusy;
  $('dirty-indicator').textContent=doc?(dirty?'● 미저장 변경':'저장됨'):'프로젝트 없음';
  $('footer-game-state').textContent=globalActionBusy?'현재 작업 처리 중':projectWrites.busy?'프로젝트 처리 중':globalActionError?'작업 중단: '+globalActionError:activeTrial(gameState)?'게임 수정본 적용 중 · 전체 초기화로 게임·편집본 복구':gameState?.state==='RESTORED'&&gameState.current_sha256===boot.game?.mission_sha256&&gameState.current_sha256!==gameState.original_sha256?'설치 업데이트 확인 · 게임 적용 재검증 필요':gameState?.expected_current===false?'게임 파일 변경 감지 · 적용 중단':gameState?'게임 원본 상태':'웹 검수 · 게임 연결 없음';
  $('footer-game-state').title=$('footer-game-state').textContent;
  const chartReady=tab==='campaign'&&campaignStatus?.project_id===campaignHost.currentProject();
  const chartBusy=!chartReady||campaignStatus?.saving||projectWrites.busy||globalActionBusy;
  document.getElementById('campaign-detach').disabled=globalActionBusy||projectWrites.busy||!campaignHost.detached()&&(chartBusy||!campaignStatus?.ready);
  $('save-as').disabled=tab==='campaign'?chartBusy:part==='intermission'||!doc||!!sourceChoice||projectWrites.busy||globalActionBusy;
  const single=$('game-apply-current');
  $('game-apply-current').disabled=tab==='campaign'?chartBusy:part==='intermission'||!doc||!!sourceChoice||Boolean(doc?.source_context?.generated_mission)||projectWrites.busy||globalActionBusy;
  const singleLabel=tab==='campaign'?'패치 직접 선택':'기존 미션 · 모드 적용';
  if(single.lastChild?.nodeType===3&&single.lastChild.textContent!==singleLabel)single.lastChild.textContent=singleLabel;
  single.title=tab==='campaign'?'함께 등록할 편집본을 직접 고르거나 패치 파일만 만듭니다.':'현재 미션을 실행 중인 모드툴에 등록합니다.';
  const newSave=$('game-apply-new-save');
  newSave.disabled=chartBusy||!campaignStatus?.ready;
  newSave.title=tab!=='campaign'?'시나리오 차트를 먼저 여세요.':'차트·인터미션과 기존 미션 패치를 함께 확인합니다.';
  $('project-name').disabled=!doc||!!sourceChoice;$('project-name').value=doc?.name??'';
  for(const id of ['save','check','export-story','reset-project'])$(id).disabled=!doc||!!sourceChoice||projectWrites.busy||globalActionBusy;
  $('import-story').disabled=projectWrites.busy;$('reopen').disabled=projectWrites.busy;
  $('game-prepare').disabled=!doc||!!sourceChoice||Boolean(doc?.source_context?.generated_mission)||projectWrites.busy||globalActionBusy;
  $('game-trial-row').disabled=!missionCanPrepare(gameSupport,doc)||!!sourceChoice||projectWrites.busy||globalActionBusy;
  $('game-apply').disabled=projectWrites.busy||globalActionBusy||!missionPatchMatches(gamePrepared);
  $('game-status').disabled=projectWrites.busy||globalActionBusy;
  $('reset-global').disabled=false;$('reset-project').disabled=false;
  if(emergencyJob&&emergencyJob.state!=='IDLE')$('footer-game-state').textContent=emergencyJob.message;
  $('cancel-emergency').hidden=!['QUEUED','WAIT_GAME_EXIT'].includes(emergencyJob?.state);
  $('game-mission-label').textContent=sourceChoice?.label??doc?.name??'미션을 선택하면 원본 출력 대상을 자동으로 확인합니다.';
  $('game-support-result').textContent=sourceChoice?('자동 데모 연결 미지원: '+Object.values(sourceChoice.flow?.phases??{}).filter(p=>p.status==='UNSUPPORTED').map(p=>p.reason).join(' / ')):
    !doc?'미션을 선택하세요.':'현재 편집값으로 Infinity 패치 파일을 준비합니다. 미리보기에서 지원 범위를 확인한 뒤 파일을 만들고 ModTool에서 직접 가져오세요.';
}
function remember(){if(doc&&['opening','ending'].includes(part))doc.demos[part].editor_state={...selection[part],scroll:$('demo-scroll').scrollTop};}
function setBattlePanelStyles(active){const enabled=active&&tab==='editor';const battle=enabled&&part==='battle'&&!sourceChoice;document.body.classList.toggle('battle-map-active',battle);$('battle-map-grid-stylesheet').disabled=!battle;$('battle-event-stylesheet').disabled=!(enabled&&part==='events'&&(!sourceChoice||sourceChoice.event_source_only));}
const pageScroll=new Map();
function showTab(next){if(globalActionBusy&&next!==tab){notify('현재 작업이 끝난 뒤 화면을 전환하세요.',true);return;}remember();if(next!=='editor')chartSelection=null;pageScroll.set(tab,{x:window.scrollX,y:window.scrollY});tab=next;for(const id of ['home','missions','editor','campaign'])$(id).hidden=id!==next;document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===next));setBattlePanelStyles(next==='editor');status();if(next==='editor'){if(['opening','ending'].includes(part))window.scrollTo(0,0);renderEditor();}else{const point=pageScroll.get(next)??{x:0,y:0};requestAnimationFrame(()=>{if(tab===next)window.scrollTo(point.x,point.y);});}}
function log(action,row){if(!doc)return;api('/api/ui-log',{action,project_id:doc.project_id,mission_id:doc.mission_id,demo_kind:part,dialogue_id:row?.dialogue_id}).catch(error=>notify('작업 기록 실패: '+error.message,true));}
function documentSnapshot(value=doc){return {document:value,selection,part,activeCastPosition};}
function snapshot(value=doc){if(value)documentHistory.push(documentSnapshot(value),value.project_id);}
function activeHistoryState(){if(tab==='campaign'){const s=campaignHost.currentStatus();return {undo:s?.can_undo,redo:s?.can_redo,busy:!s||s.saving};}if(tab!=='editor')return {};if(part==='intermission')return intermissionHistoryState();if(!doc||sourceChoice||!['opening','ending','battle','events'].includes(part))return {};return {undo:documentHistory.canUndo,redo:documentHistory.canRedo};}
async function runHistory(action){if(globalActionBusy||projectWrites.busy||!activeHistoryState()[action])return;if(tab==='campaign')return campaignHost.runAction(action);if(part==='intermission')return runIntermissionHistory(action);remember();const previous=documentHistory[action](documentSnapshot(),doc.project_id);if(!previous)return;doc=previous.document;selection=previous.selection;part=previous.part;activeCastPosition=previous.activeCastPosition;castRow=current().row?.dialogue_id??null;mark();renderEditor();log(action);}
function current(){const demo=doc?.demos[part],sel=selection[part];const segment=demo?.ordered_segments.find(s=>s.segment_id===sel?.segment);const row=shownDialogues(segment).find(r=>r.dialogue_id===sel?.row);return {demo,segment,row};}
function assetURL(id){const asset=doc?.imported_assets?.find(a=>a.asset_id===id);return '/api/asset?id='+encodeURIComponent(id)+'&project='+encodeURIComponent(doc?.project_id??'')+(asset?.audio_kind?'&audio_kind='+encodeURIComponent(asset.audio_kind):'');}
function projectOptions(projects){boot.projects=projects;$('saved-projects').innerHTML='<option value="">프로젝트 선택</option>'+projects.map(p=>`<option value="${esc(p.project_id)}">${esc(p.name)}</option>`).join('');$('workspace-summary').textContent=`예시 자료 ${boot.game?.mission_ready?'연결됨':'확인 필요'} · 모드 ${boot.mod?.catalog_ready?'연결됨':'선택'} · ${characterSummary()} · 저장 작업 ${projects.length}개`;}
function sourceResources(result,flagBranches=[]){
  if(!result){$('source-resource-summary').textContent='';$('source-resource-list').innerHTML='';return;}
  const names={background:'배경',bgm:'배경음악',sfx:'효과음'};
  const cueCount=Object.values(result.by_kind).flat().filter(r=>r.cue_evidence?.status==='STATIC_CUE_TABLE_MATCH').length;
  $('source-resource-summary').textContent=`원본 관찰 명령 ${result.calls.length}개 · 음원 목록 연결 ${cueCount}개 · 재생·대사 귀속 미검증`;
  $('source-resource-list').innerHTML=Object.entries(names).map(([kind,label])=>`<label>${label} 원본 코드 확인<select data-resource-kind="${kind}"><option value="">코드 선택</option>${result.by_kind[kind].map((r,i)=>`<option value="${i}">${esc(r.code_raw)}</option>`).join('')}</select></label><p class="code" id="resource-result-${kind}">선택 결과: 없음</p>`).join('');
  $('source-resource-list').insertAdjacentHTML('beforeend',sourceFlagBranchesMarkup(flagBranches));
  document.querySelectorAll('[data-resource-kind]').forEach(el=>el.onchange=()=>{
    const kind=el.dataset.resourceKind,item=result.by_kind[kind][el.value];
    if(!item){$('resource-result-'+kind).textContent='선택 결과: 없음';return;}
    const definition=item.source_definition?`\n원본 헤더 숫자 코드: ${item.source_definition.raw} · 선언 위치 ${item.source_definition.source_offset}`:'';
    const cue=item.cue_evidence;
    const file=cue?.status==='STATIC_CUE_TABLE_MATCH'?`\n음원 목록 연결 확인: ${cue.path}\n목록 항목: ${cue.cue_id} · 실제 재생 미검증`:cue?.status==='STALE'?'\n설치 자료 또는 코드가 연결 근거와 다릅니다. 재확인 필요':'\n실제 파일 연결 미확정';
    $('resource-result-'+kind).textContent=`원본 코드: ${item.code_raw} · 관찰 위치 ${item.first_offset}${definition}${file}\n원본 확인용 · 작업본/게임 적용 없음`;
  });
}
function updateSourceDiagnostics(source,id,label,{preview=true}={}){
  sourceDiagnostics={...source,mission_id:id,label};
  $('diagnostic-mission').textContent=label??id;
  const labels={opening_candidate:'오프닝',ending_candidate:'엔딩',map_event_candidate:'맵 이벤트'};
  if(source.flow?.phases){
    const text=Object.entries(source.flow.phases).map(([kind,p])=>`${kind==='opening'?'오프닝':'엔딩'}: ${p.tables.length?p.tables.join(' → '):p.reason}`).join('\n');
    $('flow-candidates').textContent=text+'\n정적 호출 근거 · 실제 게임 재생 미검증';
    $('source-choice-reasons').textContent=text;
    sourceResources(source.resources,source.source_flag_branches);
    if(preview&&doc?.mission_id===id&&['opening','ending'].includes(part))renderPreview();
    return;
  }
  $('flow-candidates').textContent=source.flow?.status==='STATIC_CALL_CHAIN'?
    '원본 호출 구분: '+source.flow.bindings.map(b=>`${labels[b.role]} ${b.table}`).join(' · ')+'\n정적 호출 근거 · 실제 게임 재생 미검증':
    '원본 구간 구분: '+(source.flow?.status==='STALE'?'자료 변경으로 재확인 필요':'지원 준비 중');
  sourceResources(source.resources,source.source_flag_branches);
}
let audioSourceRequest=null;
async function refreshSourceAudio(){
  const pending=sourceDiagnostics,owner=doc,choice=sourceChoice;
  if(pending?.audio_evidence_ready!==false||boot?.resource_preparation?.state!=='READY'||audioSourceRequest===pending)return;
  if((choice?.mission_id??owner?.mission_id)!==pending.mission_id)return;
  audioSourceRequest=pending;
  try{
    const source=await api('/api/mission-source',{mission_id:pending.mission_id});
    if(sourceDiagnostics!==pending||doc!==owner||sourceChoice!==choice||source.hash!==pending.hash||!source.audio_evidence_ready)return;
    updateSourceDiagnostics(source,pending.mission_id,pending.label);
    if(doc)renderProperties();
  }catch(error){if(sourceDiagnostics===pending&&doc===owner&&sourceChoice===choice)console.warn('원본 음원 연결 확인 실패',error);}
  finally{if(audioSourceRequest===pending)audioSourceRequest=null;}
}
function resourcesForDoc(){return doc&&sourceDiagnostics&&sourceDiagnostics.mission_id===doc.mission_id&&sourceDiagnostics.hash===doc.source_context.mission_sha256?sourceDiagnostics.resources:null;}
function audioResources(){const resources=resourcesForDoc();if(!resources)return null;const by_kind={...resources.by_kind};for(const kind of ['bgm','sfx']){const own=by_kind[kind]??[],known=new Set(own.map(r=>r.code_raw));by_kind[kind]=[...own,...(resources.library_by_kind?.[kind]??[]).filter(r=>!known.has(r.code_raw))];}return {...resources,by_kind};}
function audioResult(selection,original){if(selection?.mode==='uploaded'){const asset=doc?.imported_assets?.find(a=>a.asset_id===selection.asset_id);return asset?.game_binding?.code_raw??'업로드 음원 · 교체 슬롯 미선택';}return selection?.mode==='source_code'?`${selection.code_raw}${selection.numeric_code!==null?' · '+selection.numeric_code:''}`:original??'지정 없음';}
function audioContext(){return {mission_id:doc.mission_id,mission_sha256:doc.source_context.mission_sha256,exe_sha256:boot.game?.exe_sha256,install_sha256:boot.game?.install_sha256};}
function selectedAudio(kind,target){if(target[kind+'_selection']?.mode==='uploaded')return doc.imported_assets.find(a=>a.asset_id===target[kind+'_selection'].asset_id&&a.audio_kind===kind)??null;const code=audioCode(kind,target);const resource=audioResources()?.by_kind[kind]?.find(r=>r.code_raw===code);return previewAsset(boot.catalog.assets,kind,code,audioContext(),resource);}
function audioMarkup(kind,target){const asset=selectedAudio(kind,target);return audioPreviewMarkup(kind,asset,asset?.source_kind==='user_audio'?assetURL(asset.asset_id):null);}
function pauseAudio(){document.querySelectorAll('audio').forEach(audio=>audio.pause());}
function bindAudio(kind){const audio=$(kind+'-audio');if(!audio)return;audio.onplay=()=>document.querySelectorAll('audio').forEach(other=>{if(other!==audio)other.pause();});audio.onerror=()=>notify('미리듣기 음원을 읽지 못했습니다.',true);}
function backgroundList(){return backgroundItems(doc,boot.catalog,resourcesForDoc()?.by_kind.background??[],boot.game?.background_archive_sha256);}
function sourceBackgroundState(segment){
  if(!segment||!resourcesForDoc())return null;
  const route=doc.story_protagonist==='female'?1:0;
  const {row}=current();
  const index=segment.ordered_dialogues.indexOf(row);
  const nearby=segment.ordered_dialogues.slice(0,index+1).reverse().find(r=>Number.isInteger(r.source_anchor))??
    segment.ordered_dialogues.find(r=>Number.isInteger(r.source_anchor));
  if(!nearby)return null;
  const occurrence=/\.call\.(\d+)\./.exec(nearby.dialogue_id);
  const call=sourceDiagnostics.source_backgrounds?.[part]?.[route]?.[Number(occurrence?.[1]??1)-1];
  return call?.rows?.[nearby.source_anchor]??null;
}
function sourceBackgroundFor(segment){const state=sourceBackgroundState(segment);return Number.isInteger(state)?String(state):null;}
function currentBackground(segment){return backgroundPreview(segment,doc,boot.catalog,resourcesForDoc()?.by_kind.background??[],boot.game?.background_archive_sha256,sourceBackgroundFor(segment));}
function currentBackgroundMember(segment){return backgroundMember(segment,doc,resourcesForDoc()?.by_kind.background??[],sourceBackgroundFor(segment));}
function prepareSourceBackground(member){
  const hash=boot?.game?.background_archive_sha256;
  if(!hash||member===null)return null;
  const key=JSON.stringify([hash,member]);
  if(priorityBackgrounds.has(key))return priorityBackgrounds.get(key);
  const request={asset:null,pending:true};
  priorityBackgrounds.set(key,request);
  pendingScenePreviews++;
  void api('/api/source-background',{member}).then(({asset})=>{
    if(boot.game?.background_archive_sha256!==hash||asset?.source_archive_sha256!==hash||asset.member_id!==member)return;
    request.asset=asset;
    if(!boot.catalog.assets.some(a=>a.asset_id===asset.asset_id))boot.catalog.assets.push(asset);
  }).catch(error=>console.warn('선택한 배경 그림을 준비하지 못했습니다',error)).finally(()=>{
    request.pending=false;pendingScenePreviews--;
    if(boot.game?.background_archive_sha256===hash&&['opening','ending'].includes(part)&&currentBackgroundMember(current().segment)===member)renderPreview();
  });
  return request;
}
function openMedia(kind,target,options={}){
  $('media-dialog').classList.remove('sound-slot-picker');$('close-media').textContent='닫기';pauseAudio();
  const owner=doc,labels={background:'배경 갤러리',bgm:'배경음악 선택·미리듣기',sfx:'효과음 선택·미리듣기'};
  $('media-title').textContent=labels[kind];$('media-search').value='';$('media-detail').hidden=true;
  const codes=audioResources()?.by_kind[kind]??[];
  const items=kind==='background'?backgroundList():codes.map(r=>({id:r.code_raw,name:mediaDescription(doc,kind,r.code_raw).name||r.library_name||r.display_name||r.code_raw,description:mediaDescription(doc,kind,r.code_raw).description||r.library_description||'사용자 설명 미등록',resource:r}));
  if(kind==='sfx'||kind==='bgm')items.push(...doc.imported_assets.filter(a=>a.audio_kind===kind).map(a=>({id:a.asset_id,name:a.name,description:'업로드 음원 · '+(a.game_binding?.code_raw??'교체 슬롯 미선택'),asset:a,uploaded:true})));
  if(kind!=='background')$('media-title').textContent=`${labels[kind]} · 전체 ${items.length}항목`;
  if(kind==='background')$('media-title').textContent=`배경 갤러리 · 원본 ${items.filter(i=>i.asset?.source_kind==='native_bgdata').length}개`;
  const close=()=>{const audio=$('media-detail').querySelector('audio');if(audio)audio.pause();$('media-dialog').close();};
  $('media-reset').hidden=kind==='background'||!!options.onSelect;$('media-reset').onclick=()=>{if(doc!==owner){close();return;}snapshot();selectResourceCode(target,kind,'',resourcesForDoc());mark();renderSegments();renderProperties();log('reset-'+kind+'-selection');close();};
  if(options.items)items.splice(0,items.length,...options.items);
  if(options.filter)items.splice(0,items.length,...items.filter(options.filter));
  if(options.title)$('media-title').textContent=options.title;
  const select=async item=>{if(doc!==owner){close();return;}const revision=editRevision;snapshot();try{if(options.onSelect)await options.onSelect(item,owner,revision);else if(kind==='background'){selectBackground(target,item);}else if(item.uploaded){if(kind==='bgm')attachUploadedBgm(doc,target,item.asset);else attachUploadedSound(doc,target,item.asset);}else selectResourceCode(target,kind,item.id,audioResources());if(doc!==owner||editRevision!==revision)return;mark();renderSegments();renderProperties();log('select-'+kind+'-gallery');close();}catch(error){notify(error.message,true);}};
  const show=item=>{
    const annotation=mediaDescription(doc,kind,item.id),preview=item.asset??previewAsset(boot.catalog.assets,kind,item.id,audioContext(),item.resource);
    const image=kind==='background'&&preview;
    $('media-detail').hidden=false;$('media-detail').innerHTML=`<h3>${esc(item.name)}</h3>${image?`<img class="media-large" src="${assetURL(preview.asset_id)}" alt="${esc(item.name)}">`:kind!=='background'&&preview?`<audio id="media-audio" controls preload="metadata" src="${item.uploaded?assetURL(preview.asset_id):'/api/audio?id='+encodeURIComponent(preview.asset_id)}"></audio><p class="hint">${item.uploaded?'업로드 음원 전체':kind==='sfx'?'전체 '+Number(preview.duration_seconds).toFixed(2)+'초':'처음 15초'} · 편집용 미리듣기 · 게임 내 명령 재생 검증과 구별</p>`:'<p class="hint">'+(kind==='background'?'이 원본 코드에 연결된 배경 이미지를 찾지 못했습니다.':'실제 음원 파일 연결 전입니다. 코드만으로 소리나 제목을 추정하지 않습니다.')+'</p>'}<p class="code">코드: ${esc(item.resource?.code_raw??(item.asset?.source_kind==='native_bgdata'?item.id:item.uploaded?(item.asset.game_binding?.code_raw??'업로드 음원 · 교체 슬롯 미선택'):'업로드 이미지 · 게임 코드 미연결'))}${item.asset?.source_kind==='native_bgdata'?' · 이미지 연결 후보 · 게임 재생 미검증':''}</p>${item.resource?`<label for="media-name">내 표시 이름</label><input id="media-name" value="${esc(annotation.name)}" placeholder="직접 확인한 이름"><label for="media-description">내 설명</label><textarea id="media-description" placeholder="장소·분위기·소리 내용">${esc(annotation.description)}</textarea><button id="save-media-label">이름·설명 저장</button>`:''}<button id="choose-media" class="primary">이 항목 선택</button>`;
    if(options.warning)$('media-detail').insertAdjacentHTML('afterbegin',`<p class="hint">${esc(options.warning)}</p>`);
    if(options.uploadedAsset){$('media-detail').insertAdjacentHTML('beforeend',`<label>업로드 BGM · ${esc(options.uploadedAsset.name)}</label><audio id="upload-bgm-audio" controls preload="metadata" src="${assetURL(options.uploadedAsset.asset_id)}"></audio>`);bindAudio('upload-bgm');}
    bindAudio('media');
    $('choose-media').onclick=()=>select(item);
    if(item.resource?.selectable===false){$('choose-media').disabled=true;$('choose-media').textContent='미리듣기 전용 · 시나리오 코드 확인 중';}
    if(item.resource)$('save-media-label').onclick=()=>{if(doc!==owner)return; snapshot();annotateMedia(doc,kind,item.id,$('media-name').value,$('media-description').value);mark();item.name=$('media-name').value.trim()||item.id;item.description=$('media-description').value.trim()||'사용자 설명 미등록';renderItems();notify('표시 이름과 설명을 작업본에 기록했습니다. 원본 코드는 유지됩니다.');};
  };
  function renderItems(){const q=$('media-search').value.trim().toLowerCase(),visible=items.filter(i=>(i.name+' '+i.description+' '+i.id).toLowerCase().includes(q));$('media-items').innerHTML=visible.map((i,index)=>`<button data-media-index="${index}" class="media-card">${kind==='background'&&i.asset?`<img loading="lazy" src="${assetURL(i.asset.asset_id)}" alt="${esc(i.name)}">`:`<span class="media-placeholder">${kind==='background'?'▧':'♪'}</span>`}<strong>${esc(i.name)}</strong><small>${esc(i.description)}</small><small>${esc(i.id)}</small>${kind!=='background'?`<small>${i.uploaded||previewAsset(boot.catalog.assets,kind,i.id,audioContext(),i.resource)?'▶ 미리듣기 가능':'음원 미연결'}</small>`:''}</button>`).join('')||'<p class="empty">표시할 자료가 없습니다. 검색어 또는 업로드 파일과 슬롯의 형식을 확인하세요.</p>';document.querySelectorAll('[data-media-index]').forEach(b=>b.onclick=()=>{const previous=$('media-detail').querySelector('audio');if(previous)previous.pause();show(visible[Number(b.dataset.mediaIndex)]);});}
  $('media-dialog').onclose=()=>{const audio=$('media-detail').querySelector('audio');if(audio)audio.pause();};$('close-media').onclick=close;$('media-search').oninput=renderItems;renderItems();$('media-dialog').showModal();
  const choice=target?.[kind+'_selection'];const chosen=target&&items.find(i=>i.id===(choice?.mode==='uploaded'?choice.asset_id:audioCode(kind,target)));if(chosen)show(chosen);
}
const homeSaveRoster=mountHomeSaveRoster({api});
function connectionDisplay(kind,result){
  const ready=kind==='game'?result?.exe_exists:result?.catalog_ready;
  $(kind+'-badge').textContent=ready?'확인됨':kind==='mod'?'선택':'확인 필요';
  $(kind+'-result').innerHTML=(result?.statuses??[]).map(s=>`<div>${esc(s)}</div>`).join('')+
    (result?.pack?`<div>패키지 ${esc(result.pack.version)}</div>`:'')+
    (result?.catalog_ready?`<div>작품 패키지 ${result.bundle_count} · 기체 ${result.robot_count} · 파일럿 ${result.pilot_count}</div>`:'');
}
for(const kind of ['game','mod']){
  bind(kind+'-browse',async()=>{const result=await api('/api/folder');if(result.path)$(kind+'-path').value=result.path;});
  bind(kind+'-connect',async()=>{
    notify('자료를 읽고 설치 기록을 확인하고 있습니다.');
    const result=await api('/api/connect',{kind,path:$(kind+'-path').value});connectionDisplay(kind,result.result);
    if(result.registered)boot[kind]=result.result;
    if(result.registered&&!await reloadDisplayNames({prepare:true}))return;
    if(result.registered&&kind==='game')homeSaveRoster.connected(result.result.path||$('game-path').value,{prompt:true});
    $('comparison').textContent=result.comparison;notify(result.registered?'경로를 등록했습니다.':'등록하지 못했습니다. 이전 연결과 작업을 유지합니다.',!result.registered);
    if(doc&&kind==='game'&&doc.source_context.mission_sha256!==result.result.mission_sha256)notify('현재 프로젝트 기준과 새 연결이 다릅니다. 수정본은 유지됩니다.',true);
  });
}
async function checkModUpdate(){
  if(globalActionBusy||projectWrites.busy)throw new Error('현재 저장·적용 작업이 끝난 뒤 업데이트를 점검하세요.');
  globalActionBusy=true;status();
  $('mod-update-result').textContent='설치 버전·전체 미션·이미지·음원·게임 적용 기준을 검수 중입니다. 대용량 파일 확인에는 시간이 걸릴 수 있습니다. 기존 작업은 유지됩니다.';
  try{
    const game_path=$('game-path').value,requested_mod_path=$('mod-path').value;
    const resolved=await api('/api/mod-update-resolve',{game_path,mod_path:requested_mod_path});
    const mod_path=resolved.mod.path;
    const preview=await api('/api/game-update-preview',{game_path,mod_path});
    if(preview.available){
      if(!confirm(preview.message)){$('mod-update-result').textContent='업데이트를 취소했습니다.';return;}
      await api('/api/game-update-adopt',{trial_id:preview.trial_id,confirmed:true});
    }
    const snapshot=doc?structuredClone(doc):null;
    if(snapshot)applyPendingBodies(snapshot);
    const chart=campaignHost.updateTarget();
    const result=await withUpdateProgress(api,value=>drawUpdateProgress($,value),job_id=>api('/api/mod-update',{game_path,mod_path,document:snapshot,chart,job_id}));
    boot.game=result.game;boot.mod=result.mod;connectionDisplay('game',result.game);connectionDisplay('mod',result.mod);
    campaignHost.refreshApplySupport();
    boot.settings.game_path=result.game.path;boot.settings.mod_path=result.mod.path;
    const connection=await reloadDisplayNames();
    if(!connection)return;
    if($('game-path').value===game_path)$('game-path').value=result.game.path;
    if($('mod-path').value===requested_mod_path)$('mod-path').value=result.mod.path;
    if(result.refresh?.status==='REFRESHED'){
      const current=connection.current;
      projectOptions(current.projects);
      $('workspace-summary').textContent=`게임 연결됨 · 모드 연결됨 · ${characterSummary()} · 저장 작업 ${current.projects.length}개`;
      await refreshGameState();
      if(!connection.active())return;
    }
    $('comparison').textContent=result.comparison;
    gamePrepared=null;gameSupport=null;missionRows=[];sourceDiagnostics=null;
    await readMissions();
    if(!connection.active())return;
    $('mod-update-result').textContent=result.message+'\n설치 도구: '+result.game.tool+' · 미션 '+result.coverage.metadata_groups+'개'+(result.backup?'\n백업: '+result.backup:'')+'\n'+(result.limits??[]).join('\n');
    if(result.validation){
      const labels={PASS:'통과',FAIL:'오류',STALE:'재검증 필요',LIMITED:'일부 미지원'};
      for(const check of result.validation.checks)$('mod-update-result').textContent+='\n['+(labels[check.status]??check.status)+'] '+check.label+' — '+check.message;
      $('mod-update-result').textContent+='\n게임 적용 기준: '+(result.validation.game_apply_ready?'파일 검사 일치':'재검증 필요 · 기존 적용 안전 검사 유지');
      $('mod-update-result').textContent+='\n'+result.validation.runtime_message+'\n검수 보고서: '+result.validation.report_path;
    }
    if(result.refresh){
      $('mod-update-result').textContent+='\n갱신 결과: '+result.refresh.message+(result.refresh.backup?'\n갱신 백업: '+result.refresh.backup:'');
      const summary=result.refresh.summary;
      $('mod-update-result').textContent+='\n자동 반영: '+(result.refresh.status==='REFRESHED'?'추가·변경 자료 가져오기 완료':result.refresh.status==='CURRENT'?'변경 없음 · 기존 연결 유지':'설치 확인 필요 · 기존 연결 보존');
      if(summary)$('mod-update-result').textContent+='\n인물 '+summary.active_characters+'명 · 새 인물 '+summary.new_characters+'명 · BGM '+summary.bgm_selectable+'개 · 효과음 '+summary.sfx_selectable+'개 · 음원 확인 필요 '+summary.unresolved_audio+'개';
      if(summary?.native_rows){const n=summary.native_rows,c=summary.mod_coverage,d=summary.data_delta;$('mod-update-result').textContent+='\n전체 데이터: 기체 '+n.robots+'행 · 파일럿 '+n.pilots+'행 · 무장 '+n.weapons+'행 · 파츠 '+n.parts+'행 · 원본 테이블 '+summary.native_tables+'개 · 파일 '+summary.data_files+'개\n예약·더미 행 포함 · 모드 등록 기체 '+c.robots_total+'대(제작 대기 '+c.robots_pending+'대) · 파일럿 '+c.pilots_total+'명(이미지 연결 '+c.pilots_with_images+'명 · 제작 대기 '+c.pilots_pending+'명)\n변경 대조: 추가 '+d.added+' · 변경 '+d.changed+' · 제거 '+d.removed+' · 동일 '+d.unchanged;}
      if(summary?.changes_preview?.length){const types={added:'추가',changed:'변경',removed:'현재 설치에서 미제공'};$('mod-update-result').textContent+='\n반영 내역(최대 30건):\n'+summary.changes_preview.map(r=>'['+types[r.type]+'] '+r.name+' · '+r.key).join('\n')+'\n전체 변경 기록: '+summary.changes_report;}
    }
    if(doc&&doc.source_context.mission_sha256!==result.game.mission_sha256)$('mod-update-result').textContent+='\n현재 작업본은 이전 설치 기준입니다. 보존된 작업을 참고해 새 미션 프로젝트에서 편집하세요.';
    notify(result.message,result.validation?.status==='NEEDS_REVIEW');
  }catch(error){$('mod-update-result').textContent='점검 중단: '+error.message+'\n기존 작업본은 유지됩니다.';throw error;}
  finally{globalActionBusy=false;status();}
}
bind('mod-update',checkModUpdate);
bind('battle-reconnect',async()=>{
  if(!doc?.battle_workspace){remedyAction('missions');return;}
  const owner=doc,revision=editRevision;
  const result=await api('/api/battle/reconnect',{document:owner});
  if(doc!==owner||editRevision!==revision)throw new Error('재연결 중 작업본이 변경됐습니다. 현재 편집을 유지합니다.');
  snapshot();doc=result.document;battleMapHost?.invalidate();mark();part='battle';showTab('editor');
  notify('자료를 재연결했습니다. 이전 작업본은 자동 보존했고 현재 편집 내용은 유지했습니다.');
});

function showPersistence(result,label){
  const box=$('persistence-result');box.replaceChildren(document.createTextNode(label+'\n백업 위치: '+result.backup+'\n'));
  if(result.recovery_download){const recovery=document.createElement('a');recovery.href=result.recovery_download;recovery.textContent='백업 편집 파일 다운로드 · 불러오기로 복구';recovery.download='';box.append(recovery);}
  if(result.recovery_block_reason)box.append(document.createTextNode('\n복구 파일은 로컬에 보존했습니다. 다운로드 제한 · '+result.recovery_block_reason));
  if(result.recovery_warning){box.append(document.createTextNode('\n복구 파일을 만들지 못했습니다: '+result.recovery_warning+' · 원본·편집본·업로드 자료는 위 백업 폴더에 보존됩니다.'));}
}
function requireSettledEventEdits(){
  if(battleMapHost?.hasPendingCoordinates?.())throw new Error('02 전투 맵에 미반영 좌표가 있습니다. 해당 기체의 위치를 반영하거나 원래 좌표로 되돌린 뒤 저장하세요.');
  if(battleEventHost?.busy)throw new Error('전투 이벤트 변경 확인이 끝난 뒤 저장하세요.');
  if(battleEventHost?.hasPendingInputs())throw new Error('03 전투 맵 이벤트의 미반영 입력을 반영하거나 원본 복원 또는 대사 입력 취소를 선택한 뒤 저장하세요.');
}
async function save(){if(!doc)throw new Error('먼저 미션을 선택해 작업 프로젝트를 만드세요.');requireSettledEventEdits();remember();const target=doc;const saved=await projectWrites.run(()=>saveSnapshot(target,editRevision,document=>api('/api/save',{document}),()=>({document:doc,revision:editRevision})));const result=saved.result;if(saved.stillCurrent)dirty=false;status();projectOptions(result.projects);notify(saved.stillCurrent?'원본·이전 저장본을 백업하고 프로젝트를 저장했습니다.':'저장 요청 당시 내용을 백업·저장했습니다. 이후 수정분은 미저장 상태입니다.');$('check-result').textContent='저장 위치: '+result.path;showPersistence(result,'원본·이전 저장본·현재 편집본 백업 완료');return result;}
bind('save',save);
function chooseSaveAs(owner,{chart=false}={}){
  const dialog=$('save-as-dialog'),projects=chart?[]:boot.projects??[];let choice=null;
  $('save-as-project').disabled=chart;
  $('save-as-name').value=(owner.name??'새 프로젝트')+' 복사본';
  $('save-as-project').innerHTML='<option value="">새 프로젝트로 저장</option>'+projects.map(p=>`<option value="${esc(p.project_id)}">${esc(p.name)}</option>`).join('');
  $('save-as-project').value='';
  $('save-as-warning').textContent='새 프로젝트를 만들고 현재 프로젝트를 보존합니다.';
  $('save-as-project').onchange=()=>{
    const target=projects.find(p=>p.project_id===$('save-as-project').value);
    $('save-as-name').value=target?target.name:(owner.name??'새 프로젝트')+' 복사본';
    $('save-as-warning').textContent=target?'선택한 프로젝트를 백업한 뒤 덮어씁니다. 같은 미션과 원본 기준인 프로젝트만 저장할 수 있습니다.':'새 프로젝트를 만들고 현재 프로젝트를 보존합니다.';
  };
  return new Promise(resolve=>{
    $('save-as-confirm').onclick=()=>{
      const name=$('save-as-name').value.trim();if(!name){notify('프로젝트 제목을 입력하세요.',true);$('save-as-name').focus();return;}
      choice={name,...($('save-as-project').value?{target_project_id:$('save-as-project').value}:{})};dialog.close();
    };
    $('save-as-cancel').onclick=()=>dialog.close();
    $('save-as-name').onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();$('save-as-confirm').click();}};
    dialog.addEventListener('close',()=>resolve(choice),{once:true});dialog.showModal();$('save-as-name').focus();$('save-as-name').select();
  });
}
async function saveAs(){
  if(tab==='campaign'){
    if(globalActionBusy||projectWrites.busy||!campaignHost.currentStatus())throw new Error('차트 작업을 불러온 뒤 다시 저장하세요.');
    const owner=campaignHost.currentStatus();globalActionBusy=true;status();
    try{
      const choice=await chooseSaveAs(owner,{chart:true});if(!choice)return;
      const current=campaignHost.currentStatus();
      if(!current||current.project_id!==owner.project_id||current.revision!==owner.revision)throw new Error('차트가 변경됐습니다. 현재 차트에서 다시 저장하세요.');
      const result=await campaignHost.runAction('save-as',{name:choice.name});
      if(result?.project_id&&!chartWindow)await campaignHost.open(result.project_id);
      notify('차트를 다른 이름으로 저장했습니다. 원래 차트는 보존했습니다.');
    }finally{globalActionBusy=false;status();}
    return;
  }
  if(!doc||sourceChoice)throw new Error('먼저 미션 또는 저장한 프로젝트를 여세요.');
  requireSettledEventEdits();
  if(globalActionBusy||projectWrites.busy)throw new Error('현재 작업을 마친 뒤 다시 저장하세요.');
  const owner=doc,revision=editRevision;globalActionBusy=true;status();
  try{
    const choice=await chooseSaveAs(owner);if(!choice)return;
    if(doc!==owner||editRevision!==revision)throw new Error('저장 위치를 선택하는 동안 편집이 바뀌었습니다. 다시 저장하세요.');
    remember();
    const saved=await projectWrites.run(()=>saveSnapshot(owner,revision,document=>api('/api/save-as',saveAsPayload(document,choice.name,choice.target_project_id)),()=>({document:doc,revision:editRevision})));
    const result=saved.result;
    const projects=result.projects??[...(boot.projects??[]).filter(p=>p.project_id!==result.document.project_id),{project_id:result.document.project_id,name:result.document.name}];
    projectOptions(projects);
    if(saved.stillCurrent){gamePrepared=null;loadDocument(result.document);$('saved-projects').value=result.document.project_id;}
    if(result.backup)showPersistence(result,'다른 이름으로 저장 · 이전 작업 백업 완료');
    notify(saved.stillCurrent?'프로젝트를 “'+result.document.name+'”으로 저장했습니다.':'요청 당시 편집본을 “'+result.document.name+'”으로 저장했습니다. 이후 수정분은 현재 화면에 유지합니다.');
  }finally{globalActionBusy=false;status();}
}
bind('save-as',saveAs);
bind('export-story',async()=>{
  if(!doc)throw new Error('프로젝트가 없습니다.');requireSettledEventEdits();remember();
  const exported=await projectWrites.run(()=>saveSnapshot(doc,editRevision,document=>api('/api/export-story',{document}),()=>({document:doc,revision:editRevision})));
  const result=exported.result;
  const link=document.createElement('a');link.href=result.download;link.download=result.filename;link.textContent='편집 파일 다운로드';
  showPersistence(result,'편집 파일: '+result.path);$('persistence-result').append(document.createTextNode('\n'),link);link.click();
  notify(exported.stillCurrent?'.srw30story 편집 파일을 내보냈습니다.': '요청 당시 편집 내용을 파일로 내보냈습니다. 이후 수정분은 현재 화면에 유지됩니다.');
});
bind('import-story',()=>{$('story-upload').click();});
$('story-upload').addEventListener('change',async()=>{
  const input=$('story-upload'),file=input.files[0];if(!file)return;
  input.disabled=true;$('import-story').disabled=true;
  try{
    const payload=await storyFilePayload(file);
    if(!await allowSwitch())return;
    const result=await projectWrites.run(()=>transitionRequest('/api/import-story',payload));if(!result)return;
    loadDocument(result.document);projectOptions(result.projects);part='opening';showTab('editor');
    $('persistence-result').textContent='불러온 편집 파일 원본 백업: '+result.backup;
    notify('편집 파일을 새 프로젝트로 불러왔습니다. 기존 프로젝트는 보존됩니다.');
    await refreshDocumentSource();
  }catch(error){notify(error.message,true);}finally{input.value='';input.disabled=false;$('import-story').disabled=projectWrites.busy;}
});
async function refreshDocumentSource(){
  if(doc?.source_context?.generated_mission){sourceDiagnostics=null;sourceResources(null);$('source-resource-list').innerHTML='';await refreshGameSupport();return;}
  try{const source=await transitionRequest('/api/mission-source',{mission_id:doc.mission_id});if(source){updateSourceDiagnostics(source,doc.mission_id,doc.name);renderProperties();}}
  catch(error){notify('작업본은 열렸지만 현재 게임의 자료 연결을 확인하지 못했습니다: '+error.message,true);}
}
async function resetCurrentProject(){
  if(!doc)throw new Error('프로젝트가 없습니다.');
  if(globalActionBusy||projectWrites.busy)throw new Error('현재 작업을 마친 뒤 전체 초기화를 실행하세요.');
  const owner=doc,revision=editRevision,dialog=$('reset-dialog');$('reset-project-label').textContent=doc.name;
  globalActionBusy=true;status();
  try{
    const confirmed=await new Promise(resolve=>{let accepted=false;$('confirm-reset').onclick=()=>{accepted=true;dialog.close();};$('cancel-reset').onclick=()=>dialog.close();dialog.addEventListener('close',()=>resolve(accepted),{once:true});dialog.showModal();$('cancel-reset').focus();});
    if(!confirmed)return;
    if(doc!==owner||editRevision!==revision)throw new Error('확인 중 작업이 바뀌어 초기화를 취소했습니다.');
    const reset=await projectWrites.run(()=>saveSnapshot(owner,revision,document=>api('/api/reset-project',{document,confirmed:true}),()=>({document:doc,revision:editRevision})));
    gamePrepared=null;globalActionError='';displayGameState(reset.result.game_state);
    showPersistence(reset.result,'게임 원복·전체 초기화 · 초기화 직전 편집본 백업 완료');
    projectOptions(reset.result.projects);
    if(reset.stillCurrent){part='opening';loadDocument(reset.result.document,{refreshSupport:false});}
    await refreshGameConnection();
    notify(reset.stillCurrent?'게임 적용분을 원복하고 현재 프로젝트 전체를 원문으로 되돌렸습니다.':'게임 적용분과 요청 당시 편집본을 복구했습니다. 대기 중 추가 수정한 화면은 유지합니다.');
  }catch(error){
    globalActionError='전체 초기화 실패: '+error.message;
    await refreshGameState().catch(()=>{});
    await refreshGameConnection().catch(()=>{});
    throw error;
  }finally{globalActionBusy=false;status();}
}
async function requestEmergencyReset(){
  if(emergencySubmitting||['QUEUED','WAIT_GAME_EXIT','RUNNING'].includes(emergencyJob?.state)){notify('전체 초기화 요청을 유지하고 있습니다.');return;}
  emergencySubmitting=true;
  try{
    emergencyOwner={document:doc,revision:editRevision};
    const snapshot=doc?structuredClone(doc):null;
    if(snapshot)applyPendingBodies(snapshot);
    emergencyJob=await api('/api/emergency-reset',{document:snapshot,confirmed:true});
    status();notify(emergencyJob.message);await pollEmergency();
  }catch(error){notify('전체 초기화 요청 실패: '+error.message,true);}
  finally{emergencySubmitting=false;}
}
async function pollEmergency(){
  if(emergencyPolling)return;emergencyPolling=true;
  try{
    const job=await api('/api/emergency-reset-status',{});
    if(!job.id)return;
    if(job.id===handledEmergency&&!['QUEUED','WAIT_GAME_EXIT','RUNNING'].includes(job.state))return;
    if(job.id!==emergencyJob?.id)emergencyOwner={document:doc,revision:editRevision};
    emergencyJob=job;status();
    if(['DONE','PARTIAL','FAILED','CANCELLED'].includes(job.state)&&handledEmergency!==job.id){
      handledEmergency=job.id;
      const result=await api('/api/emergency-reset-status',{include_result:true});
      const restored=result.result?.documents?.find(d=>d.project_id===doc?.project_id);
      if(restored&&emergencyOwner?.document===doc&&emergencyOwner.revision===editRevision){
        part='opening';loadDocument(restored,{refreshSupport:false});
      }
      if(result.result?.projects)projectOptions(result.result.projects);
      gamePrepared=null;
      await refreshGameState().catch(()=>{});await refreshGameConnection().catch(()=>{});
      if(result.backups?.length)$('persistence-result').textContent='초기화 전 편집본 백업: '+result.backups.join(' · ');
      notify(result.message,['FAILED','PARTIAL'].includes(result.state));status();
    }
  }catch(error){if(emergencyJob&&['QUEUED','WAIT_GAME_EXIT','RUNNING'].includes(emergencyJob.state))$('footer-game-state').textContent='복구 상태 확인 중: '+error.message;}
  finally{emergencyPolling=false;}
}
const confirmGlobalReset=createResetConfirmation({dialog:$('emergency-reset-confirm-dialog'),
  cancel:$('cancel-emergency-reset-confirm'),confirm:$('accept-emergency-reset-confirm'),
  request:requestEmergencyReset,fallbackFocus:$('reset-global')});
for(const id of ['reset-global','reset-project'])$(id).addEventListener('click',()=>{
  confirmGlobalReset().catch(error=>notify('전체 초기화 확인창을 열지 못했습니다: '+error.message,true));
});
$('cancel-emergency').addEventListener('click',async()=>{emergencyJob=await api('/api/emergency-reset-cancel',{});status();});
window.__srwEmergencySnapshot=()=>({document:doc?structuredClone(doc):null});
setInterval(pollEmergency,1500);
bind('check',async()=>{if(!doc)throw new Error('프로젝트가 없습니다.');const result=await api('/api/check',{document:doc});$('check-result').textContent='작업본 검사 '+result.status+' · 대사 '+result.dialogues+'개\n'+result.warnings.join('\n');notify('작업본 검사를 완료했습니다. 게임 적용 검증은 포함하지 않습니다.');});

function displayGameState(result){
  if(result.state==='EDIT_ONLY'){gameState=result;$('game-trial-result').textContent=result.reason;status();return;}
  gameState=result;const names={ORIGINAL:'원본 상태',APPLIED:'시험 대사 적용 중',APPLYING:'적용 중단 기록 · 원복 필요',RESTORING:'원복 중단 기록 · 원복 재시도',RESTORED:'게임 원복 완료'};
  $('game-trial-result').textContent=(names[result.state]??result.state)+'\n대상: '+result.target+'\n'+(result.expected_current?'현재 파일 해시 확인됨':'다른 변경 감지 · 자동 덮어쓰기 중단')+(result.backup?'\n백업: '+result.backup:'');status();
}
async function refreshGameState(){const result=await api('/api/game-status',{});displayGameState(result);return result;}
async function confirmGameAction(title,text,label){
  const dialog=$('game-trial-dialog');$('game-trial-title').textContent=title;$('game-trial-confirm-text').textContent=text;$('game-trial-confirm').textContent=label;
  return new Promise(resolve=>{let accepted=false;$('game-trial-confirm').onclick=()=>{accepted=true;dialog.close();};$('game-trial-cancel').onclick=()=>dialog.close();dialog.addEventListener('close',()=>resolve(accepted),{once:true});dialog.showModal();$('game-trial-cancel').focus();});
}
async function refreshGameSupport(){
  const owner=doc,revision=editRevision,serial=++gameSupportSerial;gameSupport=null;status();
  if(!owner||sourceChoice||blocksMissionApply(gameState,owner))return;
  try{const generated=!!owner.source_context?.generated_mission;const result=await api(generated?'/api/campaign/generated-story-support':'/api/game-support',generated?{document:owner}:{mission_id:owner.mission_id});if(doc!==owner||serial!==gameSupportSerial||sourceChoice||generated&&revision!==editRevision)return;gameSupport=result;status();}
  catch(error){if(doc===owner&&serial===gameSupportSerial&&(!owner.source_context?.generated_mission||revision===editRevision)){gameSupport={supported:false,reason:'원본 출력 연결 확인 실패: '+error.message};status();}}
}
async function refreshGameConnection(){const refreshed=await (await fetch('/api/bootstrap')).json();boot.game=refreshed.game;connectionDisplay('game',boot.game);projectOptions(refreshed.projects);await refreshGameSupport();}
bind('game-status',refreshGameState);
bind('game-trial-row',async()=>{
  if(!missionCanPrepare(gameSupport,doc))throw new Error('현재 미션의 원본 출력 연결을 먼저 확인하세요.');
  const target=gameSupport.first_row;const demo=doc.demos[target.demo_kind],segment=demo.ordered_segments.find(s=>s.ordered_dialogues.some(r=>r.source_anchor===target.source_anchor));
  const row=segment?.ordered_dialogues.find(r=>r.source_anchor===target.source_anchor);if(!row)throw new Error('편집 가능한 첫 대사 연결을 찾지 못했습니다.');
  part=target.demo_kind;selection[part]={segment:segment.segment_id,row:row.dialogue_id,expanded:true};showTab('editor');notify('현재 미션의 편집 가능한 첫 대사로 이동했습니다. 편집 후 홈에서 패치 미리보기를 준비할 수 있습니다.');
});
function missionPatchMatches(prepared,document=doc,revision=editRevision){
  return Boolean(prepared?.kind==='mission-patch'&&prepared.document===document&&prepared.revision===revision&&prepared.result?.preview_id&&!sourceChoice);
}
function missionPatchDetail(prepared){
  const names={stage:'트리거·수행문',preset:'배치·편성',sdemo:'연출·데모',dlgev:'대사'},kinds=prepared.result.member_kinds??[];
  const target=prepared.result.mission_id;
  return (target?'ModTool 미션 ID '+target+'\n':'')+'패치 구성: '+(kinds.length?kinds.map(kind=>names[kind]??'미션 자료').join(' · '):'서버 확인 항목 없음')+'\n'+(prepared.result.notice??'')+'\n'+missionReviewChanges(prepared.snapshot);
}
async function prepareMissionPatch(){
  requireSettledEventEdits();
  if(!doc||sourceChoice)throw new Error('편집할 미션 문서를 먼저 여세요.');
  const owner=doc,revision=editRevision,document=structuredClone(owner);
  applyPendingBodies(document);gamePrepared=null;
  const result=await api('/api/game-mission-patch-preview',{document});
  if(doc!==owner||editRevision!==revision||sourceChoice)throw new Error('미리보기 중 편집 내용이나 대상이 바뀌었습니다. 패치를 다시 준비하세요.');
  if(typeof result.preview_id!=='string'||!result.preview_id||(result.source_mission_id??result.mission_id)!==owner.mission_id||!Array.isArray(result.member_kinds))throw new Error('미션 패치 미리보기 응답을 확인하지 못했습니다.');
  const prepared={kind:'mission-patch',document:owner,revision,snapshot:document,result};gamePrepared=prepared;
  $('game-trial-result').textContent='패치 파일 준비 확인 · 아직 파일을 만들지 않았습니다.\n'+missionPatchDetail(prepared);
  status();return prepared;
}
async function runMissionPatch(prepared=null,{previewOnly=false,automatic=false}={}){
  if(globalActionBusy||projectWrites.busy)throw new Error('현재 작업을 마친 뒤 패치를 준비하세요.');
  requireSettledEventEdits();
  const owner=doc,revision=editRevision;if(!owner||sourceChoice)throw new Error('편집할 미션 문서를 먼저 여세요.');
  const current=()=>doc===owner&&editRevision===revision&&!sourceChoice;
  globalActionBusy=true;globalActionError='';status();let phase='preview';
  if(!previewOnly)gameApplyReview.start({mode:'mission-patch',context:owner.name??'현재 미션 편집본',save:'snapshot',preflight:'checking',game:'pending',slot:'not_run',slotDetail:automatic?'모드툴을 열어 두세요. 등록 중에는 조작하지 마세요.':'ModTool에서 패치 가져오기를 직접 실행하세요.',target:'Infinity 본편 미션 패치 파일',detail:missionReviewChanges(owner)});
  try{
    const ready=prepared??await prepareMissionPatch();
    if(!current()||!missionPatchMatches(ready))throw new Error('준비 후 편집 내용이나 대상이 바뀌었습니다. 패치를 다시 준비하세요.');
    if(previewOnly){notify('패치 미리보기를 준비했습니다. 아직 파일을 만들거나 게임에 가져오지 않았습니다.');return ready;}
    const accepted=await confirmApplyReview({preflight:'ready',expand:true,detail:missionPatchDetail(ready),confirmLabel:automatic?'모드툴 자동 등록':'패치 파일 생성',notice:automatic?'실행 중인 모드툴에서 현재 미션 패치를 가져옵니다. 기존 등록 파일을 백업합니다.':'현재 편집값으로 파일만 만듭니다. 편집본 저장과 ModTool 가져오기는 자동 실행하지 않습니다.'});
    if(!accepted)return {cancelled:true};
    requireSettledEventEdits();
    if(!current()||!missionPatchMatches(ready))throw new Error('확인 중 편집 내용이나 대상이 바뀌었습니다. 패치를 다시 준비하세요.');
    phase='export';gamePrepared=null;gameApplyReview.update({game:'running'});
    const result=await api(automatic?'/api/game-mission-patch-register':'/api/game-mission-patch-export',{document:ready.snapshot,preview_id:ready.result.preview_id});
    if(!current())throw new Error('파일 생성 요청 후 대상이 바뀌었습니다. 원래 미션에서 생성 결과를 확인하세요.');
    if(!['PATCH_CREATED','PATCH_UNCHANGED'].includes(result.state)||result.import_status!==(automatic?'VERIFIED':'NOT_RUN')||typeof result.path!=='string'||!result.path||typeof result.filename!=='string'||!result.filename||!/^([a-f0-9]{64})$/i.test(result.sha256??''))throw new Error('패치 파일 생성 결과를 확인하지 못했습니다. 게임 가져오기 상태를 완료로 표시하지 않습니다.');
    if(result.source_mission_id!==undefined&&result.source_mission_id!==ready.snapshot.mission_id||result.mission_id!==undefined&&result.mission_id!==ready.result.mission_id||ready.result.sha256!==undefined&&result.sha256!==ready.result.sha256)throw new Error('미리보기와 생성 파일의 미션 또는 지문이 다릅니다. 생성 결과를 다시 확인하세요.');
    if(automatic){
      if(result.registered?.length!==1||result.registered[0]!==ready.result.mission_id)throw Error('등록된 미션 확인 필요');
      const notice=result.imported?.length?'모드툴 등록 및 원문 대조 완료':'기존 등록 내용 일치';
      gameApplyReview.finish({game:'patch_created',slot:'registered',slotDetail:notice,target:result.path,notice:result.registration_warning||notice});
      $('game-trial-result').textContent=notice+' · '+result.registered[0];notify(notice);return result;
    }
    const guide=result.guide??'ModTool 맵 에디터 → 본편 미션 트리거 편집 → 패치 가져오기에서 가져오세요.';
    const notice=(result.state==='PATCH_UNCHANGED'?'동일한 패치 파일을 재사용합니다.':'패치 파일을 생성했습니다.')+' '+guide+' 가져오기는 아직 실행하지 않았습니다.';
    const detail='파일: '+result.filename+'\n경로: '+result.path+'\nSHA-256: '+result.sha256;
    gameApplyReview.finish({game:result.state==='PATCH_UNCHANGED'?'patch_unchanged':'patch_created',slot:'not_run',target:result.path,detail,notice:[notice,result.notice].filter(Boolean).join('\n')});
    $('game-trial-result').textContent=detail+'\n'+notice;notify(notice);return result;
  }catch(error){
    globalActionError=error.message;
    if(!previewOnly)gameApplyReview.finish({preflight:phase==='preview'?'blocked':'ready',game:phase==='export'?'unknown':'skipped',slot:automatic?'unknown':'not_run',notice:automatic?error.message:error.message+'\nModTool 가져오기는 실행하지 않았습니다.'});
    throw error;
  }finally{globalActionBusy=false;status();}
}
async function prepareGame(){return runMissionPatch(null,{previewOnly:true});}
bind('game-prepare',prepareGame);
async function applyPreparedGame(){
  if(!missionPatchMatches(gamePrepared))throw new Error('현재 편집값으로 패치를 먼저 준비하세요.');
  return runMissionPatch(gamePrepared);
}
bind('game-apply',applyPreparedGame);
function confirmApplyReview(values){return gameApplyReview.confirm(values);}
async function readChartApplyReview(summary){
  const payload={project_id:summary.project_id},draft=summary.draft_pending&&summary.draft_id;
  if(draft)Object.assign(payload,{draft_id:summary.draft_id,draft_revision:summary.draft_revision});
  const response=await api(draft?'/api/campaign/draft-check':'/api/campaign/check',payload);
  if(!draft&&response.project?.revision!==summary.revision)throw new Error('저장된 차트 개정이 바뀌었습니다. 다시 검수하세요.');
  const preview=response.native_condition_preview;
  if(!preview)throw new Error('차트 조건 검사 결과를 읽지 못했습니다.');
  const review=summary.registrationReview;
  if(!summary.draft_pending&&summary.has_new_mission&&summary.game_apply_available&&
     review?.project_id===summary.project_id&&review?.revision===summary.revision&&
     review?.registration?.status==='REGISTRATION_PREVIEW_ONLY'&&preview.status==='BLOCKED'&&
     preview.blockers?.length&&preview.blockers.every(b=>b.code==='AUTHORING_WRITER_PENDING')){
    return '진행 조건 단독 검사에서는 신규 미션을 처리할 수 없습니다.\n아래 신규 미션 검사에서 등록 대상과 해금 조건을 확인하세요.';
  }
  const status=({BLOCKED:'검사 보류',NO_GAME_CHANGE:'조건 출력 변경 없음',CONDITIONS_COMPILED:'조건 출력 후보 확인'})[preview.status]??'조건 출력 상태 미확인';
  const changes=preview.changes??[],files=Object.keys(preview.files??{}).length;
  const count='조건 변경 기록 '+changes.length+'건 · 후보 파일 '+files+'개';
  const blockers=(preview.blockers??[]).slice(0,8).map(b=>(b.mission_id?b.mission_id+': ':'')+b.message);
  const rows=changes.slice(0,8).map(r=>r.mission_id??r.file??'조건 변경');
  return [status,count,...rows,...blockers,'이 검사는 진행 조건만 봅니다. 전체 차트·명단·게임 실행을 검증한 결과는 아닙니다.'].join('\n');
}
function missionReviewChanges(owner){
  const changes=Object.values(owner?.demos??{}).flatMap(d=>d.ordered_segments??[]).flatMap(s=>s.ordered_dialogues??[])
    .filter(row=>!row.editor_deleted&&typeof row.draft_text==='string'&&row.draft_text!==(row.original_text??row.applied_text));
  if(!changes.length)return '대사 변경을 찾지 못했습니다. 배치·연출 등 실제 출력 범위는 적용 준비에서 검증합니다.';
  return '변경 대사 '+changes.length+'개\n'+changes.slice(0,8).map(row=>(row.source_pid&&row.source_pid!=='pid_MUZIN'?'화자: '+rowName(row)+'\n':'')+'원문: '+(row.original_text??row.applied_text??'')+'\n편집: '+row.draft_text).join('\n\n')+
    (changes.length>8?'\n외 '+(changes.length-8)+'개':'')+'\n다른 변경 항목은 적용 준비에서 확인합니다.';
}
async function applyCurrentGame(autoImport=null,patchSummary=''){
  if(globalActionBusy||projectWrites.busy)throw new Error('현재 작업을 마친 뒤 다시 게임에 적용하세요.');
  if(tab!=='campaign')return runMissionPatch();
  const isChart=tab==='campaign',owner=doc,revision=editRevision;
  if(!isChart)requireSettledEventEdits();
  const scope=isChart?applyScopeKey(campaignStatus):null;
  const chartOwner=isChart?{project_id:campaignStatus.project_id,revision:campaignStatus.revision}:null;
  let completedScope=null;
  const isCurrent=()=>isChart?tab==='campaign'&&scope===applyScopeKey(campaignStatus):doc===owner&&editRevision===revision&&!sourceChoice;
  const reviewCurrent=()=>isCurrent()||completedScope!==null&&tab==='campaign'&&completedScope===applyScopeKey(campaignStatus);
  gameApplyReview.start({
    context:isChart?(campaignStatus?.name??'현재 시나리오 차트'):(owner?.name??'현재 미션 편집본'),
    save:(isChart?campaignStatus?.draft_pending:dirty)?'pending':'saved',
    slot:isChart&&campaignStatus?.has_new_mission?'pending':'skipped',
    slotDetail:isChart&&campaignStatus?.has_new_mission?'신규 미션을 먼저 게임에 등록한 다음 새 인터미션 슬롯을 준비합니다. 원본 슬롯은 보존합니다.':'세이브를 직접 수정하거나 새 슬롯을 만들지 않습니다.',
    detail:isChart?(campaignStatus?.draft_pending?'차트에 미저장 변경이 있습니다. 정확한 출력 범위와 차단 여부는 차트 적용 검사에서 확인합니다.':'저장된 차트 개정으로 검사합니다. 현재 화면에서 개별 원본·편집값의 전체 비교는 제공되지 않습니다.'):missionReviewChanges(owner)
  });
  globalActionBusy=true;globalActionError='';status();
  let phase='preflight',committed=false,approved=null;
  async function currentGame(expected){
    await refreshGameState();
    const now=applySourceFingerprint(gameState);
    if(!now||expected&&expected!==now)throw new Error('게임 파일 상태가 바뀌었거나 확인되지 않습니다. 적용 전 검수를 다시 실행하세요.');
    return now;
  }
  function assertDocument(){
    if(!isCurrent()||!isChart&&!owner)throw new Error('검수 대기 중 편집 내용이나 대상이 바뀌었습니다. 적용 전 검수를 다시 실행하세요.');
    if(isChart&&!campaignStatus?.game_apply_available)throw new Error(campaignStatus?.game_apply_reason||'차트의 게임 적용 가능 여부를 다시 확인하세요.');
    if(!isChart&&blocksMissionApply(gameState,owner))throw new Error('먼저 게임을 종료하고 홈의 전체 초기화로 게임·편집본을 복구하세요.');
    if(!isChart&&!missionCanPrepare(gameSupport,owner))throw new Error('현재 미션의 원본 출력 연결을 먼저 확인하세요.');
  }
  try{
    approved=await currentGame();assertDocument();
    const chartDetail=isChart?[patchSummary&&'모드 자동 등록 대상\n'+patchSummary,await readChartApplyReview(campaignStatus)].filter(Boolean).join('\n\n'):null;
    assertDocument();
    const review=campaignStatus?.registrationReview;
    const registrationReview=isChart && !campaignStatus.draft_pending && review &&
      review.project_id===campaignStatus.project_id && review.revision===campaignStatus.revision ? review : null;
    const accepted=await confirmApplyReview({
      registrationReview,
      preflight:'ready',target:gameState.game_path||gameState.target||'연결된 Steam SRW30 설치',
      ...(isChart?{detail:chartDetail,expand:true,confirmLabel:campaignStatus?.has_new_mission?'세이브 선택으로 이동':'차트 변경 적용'}:{confirmLabel:'편집본 저장 후 출력 검수'}),
      notice:autoImport?'선택한 기존 미션을 모드툴로 가져온 다음 차트를 적용합니다. 등록 중에는 모드툴을 조작하지 마세요.':'설치 파일 지문을 확인했습니다. 게임 실행 여부와 최종 출력 대상은 적용 직전 다시 확인합니다.'
    });
    if(!accepted)return;
    await currentGame(approved);assertDocument();
    if(isChart){
      phase='game';
      const result=await campaignHost.runAction('game-apply',{review:{scope,fingerprint:approved,...(autoImport?{autoImport}:{})}});
      if(!isCurrent()){
        // An owned transaction may advance its chart once. A different document or unrelated revision may not adopt it.
        if(tab!=='campaign'||campaignStatus?.project_id!==chartOwner.project_id||result?.applied!==true||
           result.revision!==chartOwner.revision+1||campaignStatus.revision!==result.revision||
           campaignStatus.draft_pending||campaignStatus.draft_id)return;
        completedScope=applyScopeKey(campaignStatus);
      }
      if(result?.cancelled)return;
      committed=result?.game_output==='APPLIED'||result?.game_output==='UNCHANGED';
      const state=chartApplyOutcome(result);
      let note=state.notice;
      if(committed){
        try{await refreshGameState();if(!reviewCurrent())return;await refreshGameConnection();}
        catch{if(!reviewCurrent())return;note=[note,'적용 결과를 받았지만 화면 상태를 다시 읽지 못했습니다.'].filter(Boolean).join(' ');}
      }
      if(!reviewCurrent())return;
      gameApplyReview.finish({...state,notice:note});
      return;
    }

  }catch(error){
    if(!reviewCurrent()){
      // Report a cancelled preflight to the caller without repainting a different chart.
      if(phase==='preflight'&&tab==='campaign'&&campaignStatus?.project_id===chartOwner?.project_id)throw error;
      return;
    }
    globalActionError=error.message;
    gameApplyReview.finish({[phase]:phase==='game'?'unknown':phase==='save'?'failed':'blocked',notice:error.message});
    throw error;
  }finally{globalActionBusy=false;status();}
}
bind('game-apply-current',()=>{if(tab==='campaign')return openChartBundle(false);if(!doc?.source_context?.generated_mission)return runMissionPatch(null,{automatic:true});});
bind('game-apply-new-save',()=>openChartBundle(true));
function openChartBundle(automatic){
  if(tab!=='campaign'||!campaignStatus?.ready)throw new Error('시나리오 차트를 먼저 여세요.');
  return openBundle({api,current:()=>tab==='campaign'?campaignStatus:null,projects:[...(boot.projects??[]),...(boot.bundle_sources??[])],
    dirtyId:dirty||battleEventHost?.hasPendingInputs()||battleMapHost?.hasPendingCoordinates?.()?doc?.project_id:null,
    automatic,apply:applyCurrentGame});
}
$('project-name').addEventListener('input',()=>{if(doc){snapshot();doc.name=$('project-name').value;mark();}});
async function allowSwitch(){if(projectWrites.busy||battleEventHost?.busy)throw new Error('프로젝트 변경 확인이 끝난 뒤 전환하세요.');if(!dirty&&!battleEventHost?.hasPendingInputs()&&!battleMapHost?.hasPendingCoordinates?.())return true;const dialog=$('switch-dialog');dialog.showModal();const choice=await new Promise(resolve=>{dialog.oncancel=()=>resolve('cancel');dialog.querySelectorAll('[data-switch]').forEach(b=>b.onclick=()=>{dialog.close();resolve(b.dataset.switch);});});if(choice==='cancel')return false;if(choice==='save'){await save();return !dirty;}return true;}
function scenePreviewLoading(){
  return pendingScenePreviews>0||['preview-bg','preview-actor','preview-actor-center','preview-actor-right']
    .some(id=>{const img=$(id);return img?.getAttribute('src')&&!img.complete&&(id==='preview-bg'||!img.hidden);});
}
function refreshSupportAfterPreview(owner){
  clearTimeout(loadedSupportTimer);
  const started=performance.now();
  function check(){
    if(doc!==owner)return;
    const elapsed=performance.now()-started;
    const awaitingSource=!owner.source_context?.generated_mission&&!resourcesForDoc()&&elapsed<2000;
    if(elapsed<10000&&(awaitingSource||scenePreviewLoading())){
      loadedSupportTimer=setTimeout(check,150);
      return;
    }
    refreshGameSupport();
    void refreshSourceAudio();
  }
  loadedSupportTimer=setTimeout(check,150);
}
function loadDocument(value,{refreshSupport=true,source=null}={}){
  chartSelection=null;
  intermissionHost.documentChanged();battleMapHost?.invalidate();battleEventHost?.suspend();doc=value;$('mission-protagonist').value=doc.story_protagonist??'';
  if(source)updateSourceDiagnostics(source,doc.mission_id,doc.name,{preview:false});
  globalActionError='';dirty=false;documentHistory.reset(doc.project_id);
  for(const kind of ['opening','ending'])selection[kind]=restoreSelection(doc.demos[kind]);
  sourceChoice=null;gameSupport=null;status();
  const variant=doc.editor_state?.mission_variant_label;
  $('mission-label').textContent=variant?doc.name.replace(/\(구분 확인 중 \d+\/\d+\)/u,()=>`(${variant})`):doc.name;
  renderEditor();if(refreshSupport)refreshSupportAfterPreview(doc);
}
async function transitionRequest(path,data){const serial=++switchRequestRevision;const pending=await requestForCurrent(doc,editRevision,()=>api(path,data),()=>({document:doc,revision:editRevision}));if(!pending.stillCurrent||serial!==switchRequestRevision){notify('대기 중 작업이 바뀌어 화면 전환을 중단했습니다. 현재 수정본을 유지합니다.');return null;}return pending.result;}
bind('reopen',async()=>{const id=$('saved-projects').value;if(!id)return;if(!await allowSwitch())return;const result=await transitionRequest('/api/load',{project_id:id});if(!result)return;loadDocument(result.document);showTab('editor');notify('저장한 작업본을 열었습니다.');if(doc?.source_context?.generated_mission){sourceDiagnostics=null;sourceResources(null);$('source-resource-list').innerHTML='';return;}const owner=doc;try{const source=await api('/api/mission-source',{mission_id:owner.mission_id,include_audio_evidence:false});if(doc===owner){updateSourceDiagnostics(source,owner.mission_id,owner.name);renderProperties();refreshSupportAfterPreview(owner);}}catch(error){if(doc===owner)notify('원본 코드 목록을 읽지 못했습니다. 작업본은 유지됩니다: '+error.message,true);}});
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=async()=>{if(b.dataset.tab==='campaign'){const owner=tab==='editor'?(sourceChoice??doc):null;const route=owner?.story_protagonist;if(['male','female'].includes(route))$('mission-protagonist').value=route;await campaignHost.open(owner?.campaign_project_id??owner?.campaign_workspace?.project?.project_id??null);return;}showTab(b.dataset.tab);if(b.dataset.tab==='missions'&&!missionRows.length){try{await readMissions();}catch(error){notify(error.message,true);}}});
document.querySelector('.brand').onclick=event=>{event.preventDefault();showTab('home');};
bind('start-editing',async()=>{showTab('missions');if(!missionRows.length)await readMissions();});
bind('refresh-characters',async()=>{if(await reloadDisplayNames({prepare:true}))notify('설치 원본 자료를 다시 확인합니다. 현재 수정본은 유지됩니다.');});
bind('go-missions',async()=>{showTab('missions');if(!missionRows.length)await readMissions();});
import {missionReference,restoreReference} from './mission-reference.mjs';
let chartSelection=null,referenceTicket=0;
async function fromChart(open,id,pid,data){
 const ticket=++referenceTicket;
 const target={id:data?.logical_id??id,context:id,project:pid,edited:data?.edited===true};
 await open(id,pid);
 if(ticket!==referenceTicket||tab!=='editor'||doc?.campaign_workspace?.project?.project_id!==pid)return;
 const generated=doc.source_context?.generated_mission;
 if(generated?generated.draft_id!==target.id:doc.mission_id!==id)return;
 chartSelection={...target,context:doc.mission_id,document:doc.project_id};missionControls()
}
function missionControls(){
 const reset=$('reset-this-mission'),restore=$('restore-this-reference'),detail=$('active-reference');
 if(!reset||!restore||!detail)return;
 const active=tab==='editor'&&doc&&!sourceChoice;
 reset.hidden=!active;reset.disabled=globalActionBusy||projectWrites.busy;
 const selected=active&&chartSelection?.document===doc.project_id?chartSelection:null
 const stored=active&&doc.editor_state?.mission_reference;
 const ref=selected?missionReference(doc,selected):stored?missionReference(doc,{...stored,id:stored.mission}):null;
 restore.hidden=!selected||!ref;detail.hidden=!ref||(!selected&&!ref.restored);
 if(!ref)return;
 restore.disabled=reset.disabled||!ref.enabled||ref.restored;
 detail.textContent=(ref.restored?'갱신 전 참조':ref.enabled?'원작 참조':'복원 이력 없음')+(ref.record?.titles?.[0]?' · '+ref.record.titles[0]:'');
 detail.title=restore.title=ref.restored?'선택한 미션만 이전 원작 자료를 참조합니다.':ref.enabled?'선택 미션의 원작 참조만 갱신 전으로 되돌립니다.':'현재 미션과 일치하는 이전 참조 자료가 없거나 변경이 없습니다.';
}
$('restore-this-reference').onclick=()=>{
 const info=missionReference(doc,chartSelection);
 if(!info?.enabled||info.restored||globalActionBusy||projectWrites.busy||tab!=='editor'||chartSelection.document!==doc.project_id)return;
 if(!confirm('「'+doc.name+'」의 원작 참조만 갱신 전으로 되돌릴까요?\n현재 편집 내용과 다른 미션·분기·순서·게임·세이브는 유지합니다.'))return;
 const next=restoreReference(doc,chartSelection);snapshot();doc=next;mark();
 notify('이 미션의 원작 참조를 되돌렸습니다. 작업본을 저장하면 유지됩니다.');
};
$('active-reference').onclick=()=>{
 const stored=doc.editor_state?.mission_reference;const ref=missionReference(doc,chartSelection??(stored&&{...stored,id:stored.mission}));if(!ref?.record)return;
 const row=ref.record;
 alert(['원작 참조 · '+ref.pointer.key,(row.titles??[]).join(' / '),(row.contexts??[]).join(' / '),ref.restored?'갱신 전 자료 사용':'현재 자료 사용'].join('\n'))
};
$('reset-this-mission').onclick=async()=>{
 if(!doc||sourceChoice||globalActionBusy||projectWrites.busy||tab!=='editor')return;
 const owner=doc,rev=editRevision;
 if(!confirm('「'+owner.name+'」 해당 미션 초기화\n이 작업본의 대사·전투 배치·이벤트를 처음 상태로 되돌립니다. 차트의 설정·연결과 다른 작업본, 게임·세이브는 유지합니다. 저장 전에는 실행 취소할 수 있습니다.'))return;
 try{
  requireSettledEventEdits();globalActionBusy=true;status();
  const next=(await api('/api/mission-editor-baseline',{document:owner})).document;
  if(owner!==doc||rev!==editRevision||tab!=='editor'||next?.project_id!==owner.project_id||next.mission_id!==owner.mission_id||next.story_protagonist!==owner.story_protagonist)throw Error('현재 문서에 맞는 원본을 다시 확인하세요.');
  snapshot();battleMapHost?.invalidate();battleEventHost?.suspend();doc=next;
  for(const k of ['opening','ending'])selection[k]=restoreSelection(doc.demos[k]);
  part='opening';mark();renderEditor();notify('선택한 미션 작업본을 초기화했습니다. 아직 저장하지 않았습니다.');
 }catch(e){notify(e.message,true)}finally{globalActionBusy=false;status()}
};

const campaignHost=mountCampaignHost({request:api,show:showTab,hero:()=>chartWindow?.hero??$('mission-protagonist').value,
  windowTarget:chartWindow,onDetachError:error=>notify(error.message,true),
  onMissingHero:message=>{$('campaign-hero-guidance').textContent=message;const dialog=$('campaign-hero-dialog');if(!dialog.open)dialog.showModal();},
  onApplied:(pid,revision)=>{intermissionHost.canonicalChanged(pid,revision);missionProgression.applied(pid,revision);},onOpenMission:(id,pid,data)=>fromChart(openMission,id,pid,data).catch(error=>notify(error.message,true)),onOpenGenerated:(id,pid,data)=>fromChart(openGeneratedStory,id,pid,data).catch(error=>notify(error.message,true)),
  preferred:()=>boot?.campaign?.project_id,onStatus:data=>{reportChartWindowState(data);campaignStatus=data;status();if(tab==='campaign'&&data)$('dirty-indicator').textContent=`${data.name==='화면 시안 전용'?'시나리오 차트':data.name} · ${data.saving?'차트 처리 중':data.draft_pending?'차트 적용 대기':'차트 적용됨'} · 개정 ${data.revision}`;}});
const missionProgression=mountMissionProgression({panel:$('mission-progression'),getDocument:()=>sourceChoice?null:doc,request:api,onChanged:()=>{mark();refreshGameSupport();},onChart:()=>campaignHost.open()});
window.addEventListener('message',event=>{const change=acceptIntermissionCommit(event,intermissionHost.frame(),location.origin);if(change){intermissionHost.canonicalChanged(change.projectId,change.revision);missionProgression.applied(change.projectId,change.revision);campaignHost.canonicalChanged(change.projectId,change.revision);}});
bind('open-campaign',()=>campaignHost.open());bind('campaign-return',async()=>showTab('missions'));
$('campaign-hero-confirm').onclick=()=>$('campaign-hero-dialog').close();
$('campaign-hero-dialog').addEventListener('close',()=>$('mission-protagonist').focus());
let missionListRequest=null,missionAnnotationRequest=null;
async function readMissions(){
  const game=boot?.game;
  if(missionListRequest&&missionListRequest.game===game)return missionListRequest.promise;
  const request={game};
  missionListRequest=request;
  request.promise=readBasicMissions(request);
  try{return await request.promise;}
  finally{if(missionListRequest===request)missionListRequest=null;}
}
async function readBasicMissions(request){
  const {game}=request;
  const result=await api('/api/missions',{include_annotations:false});
  if(result.schema!=='SRWStudio.MissionSelection/1')throw new Error('새 미션 목록은 업데이트된 에디터에서 열 수 있습니다. 현재 변경을 먼저 저장한 뒤 새 화면을 이용하세요.');
  if(missionListRequest!==request||boot?.game!==game||result.archive_sha256!==game?.mission_sha256)return;
  missionRows=result.rows;
  const c=result.coverage;$('mission-coverage').textContent=`한국어 제목 ${c.verified_titles}개 · 공략 분류 ${c.categories_linked}개`;
  const previous=$('mission-pack').value;
  $('mission-pack').innerHTML='<option value="">모든 콘텐츠</option>'+[...new Set(missionRows.flatMap(r=>r.packs??[]))].sort().map(p=>`<option>${esc(p)}</option>`).join('');
  if([...$('mission-pack').options].some(o=>o.value===previous))$('mission-pack').value=previous;
  renderMissions();
  void refreshMissionAnnotations();
}
async function refreshMissionAnnotations(){
  if(boot?.resource_preparation?.state!=='READY')return;
  const rows=missionRows,generation=boot.resource_preparation.generation,game=boot.game;
  const pending=missionAnnotationRequest;
  if(pending&&pending.rows===rows&&pending.game===game&&pending.generation===generation)return;
  const request={rows,game,generation};
  missionAnnotationRequest=request;
  let applied=false;
  try{
    const result=await api('/api/missions',{include_annotations:true});
    if(missionAnnotationRequest!==request||missionRows!==rows||boot.game!==game||boot.resource_preparation?.generation!==generation||
      (result.series_annotation_status&&result.series_annotation_status!=='READY')||
      result.archive_sha256!==game?.mission_sha256||result.schema!=='SRWStudio.MissionSelection/1'||!Array.isArray(result.rows)||
      result.rows.length!==rows.length||result.rows.some((row,i)=>row.mission_id!==rows[i].mission_id))return;
    missionRows=result.rows;request.rows=missionRows;renderMissions();applied=true;
  }catch(error){if(missionRows===rows&&boot.game===game)console.warn('미션 참전작 표시 자료 확인 실패',error);}
  finally{if(!applied&&missionAnnotationRequest===request)missionAnnotationRequest=null;}
}
bind('reload-missions',readMissions);
function filteredMissions(){return filterMissions(missionRows,{category:$('category').value,route:$('route').value,pack:$('mission-pack').value,query:$('mission-search').value,allCategories:$('mission-all-search').checked,diagnostics:$('mission-diagnostics').checked,protagonist:$('mission-protagonist').value});}
function renderMissions(){
  syncProtagonistButtons();
  const chosen=$('mission-protagonist').value;const rows=filteredMissions();$('mission-dropdown').disabled=!chosen;$('mission-count').textContent=`${rows.length}개 설치 미션 · 목록과 드롭다운에 같은 검색 결과 표시`;
  $('mission-dropdown').innerHTML='<option value="">미션 선택</option>'+rows.map(r=>`<option value="${esc(r.mission_id)}" ${missionCanEdit(r)?'':'disabled'}>${esc(selectedMissionLabel(r))} — ${esc(missionDetails(r))} · ${esc(missionLocation(r,chosen))}</option>`).join('');
  const currentId=sourceChoice?.mission_id??doc?.mission_id;if((sourceChoice?.story_protagonist??doc?.story_protagonist)===chosen&&rows.some(r=>r.mission_id===currentId))$('mission-dropdown').value=currentId;
  $('mission-list').innerHTML=rows.length?rows.map(r=>`<article class="mission-item"><button class="mission-row" data-mission="${esc(r.mission_id)}" ${chosen&&missionCanEdit(r)?'':'disabled'}><div><strong>${esc(selectedMissionLabel(r))}</strong><small>${esc(missionDetails(r))}</small>${missionLocation(r,chosen)==='장소 미연결'?'':`<small class="mission-location">장소 · ${esc(missionLocation(r,chosen))}</small>`}<div class="mission-series-tags" aria-label="이벤트 참전작">${missionEventTags(r,chosen).map(tag=>`<span class="mission-series-tag">#${esc(tag)}</span>`).join('')}</div></div><span>${missionCanEdit(r)?'미션편집 →':'편집 불가'}</span></button><details><summary>원본 정보</summary><p>미션 ID: ${esc(r.mission_id)}<br>제목: ${esc(r.title_binding)} · 분류: ${esc(r.category_binding??'UNLINKED')}<br>설치 파일 ${r.files.filter(f=>f.available).length}개${r.title_evidence?.redirects?.length?' · 제목 참조 별칭':''}</p></details></article>`).join(''):'<div class="empty">검색 결과가 없습니다. 검색어나 카테고리·루트·콘텐츠 조건을 바꿔보세요.</div>';
  document.querySelectorAll('[data-mission]').forEach(b=>b.onclick=()=>openMission(b.dataset.mission).catch(e=>notify(e.message,true)));
  for(const [index,article] of [...$('mission-list').querySelectorAll('.mission-item')].entries()){
    const row=rows[index],files=row.files.filter(file=>file.available);
    if(!chosen||!files.some(file=>file.kind==='stage')||files.some(file=>file.kind==='preset'))continue;
    const button=document.createElement('button');button.type='button';button.textContent='03 전투 맵 이벤트 원본 보기';
    button.onclick=()=>openProtectedEventSource(row,chosen).catch(error=>notify(error.message,true));
    article.querySelector('details').append(button);
  }
}
function syncProtagonistButtons(){
  syncProtagonistArtwork({buttons:document.querySelectorAll('button[data-protagonist]'),selected:$('mission-protagonist').value,disabled:$('mission-protagonist').disabled,badge:$('campaign-hero'),face:$('campaign-hero-face')});
}
for(const b of document.querySelectorAll('button[data-protagonist]'))b.onclick=()=>{if($('mission-protagonist').disabled)return;$('mission-protagonist').value=b.dataset.protagonist;renderMissions();};
for(const action of ['undo','redo'])bind('chart-'+action,()=>runHistory(action));
for(const id of ['mission-protagonist','category' ,'route','mission-pack','mission-all-search','mission-diagnostics'])$(id).onchange=renderMissions;$('mission-search').oninput=renderMissions;
$('mission-dropdown').onchange=()=>{if($('mission-dropdown').value)openMission($('mission-dropdown').value).catch(e=>notify(e.message,true));};
async function openGeneratedStory(id,chartProject){
  if(doc?.mission_id===id&&doc.story_protagonist===$('mission-protagonist').value&&doc.campaign_workspace?.project?.project_id===chartProject){sourceChoice=null;showTab('editor');return;}
  missionOpenSerial++;
  const chosen=$('mission-protagonist').value;
  if(!/^draft_[0-9a-f]{32}$/.test(id)||!chartProject||!['male','female'].includes(chosen)||campaignHost.currentProject()!==chartProject)throw new Error('현재 차트와 주인공을 다시 확인하세요.');
  if(globalActionBusy||projectWrites.busy)throw new Error('현재 작업이 끝난 뒤 미션을 여세요.');
  if(!await allowSwitch())return;
  if(campaignHost.currentProject()!==chartProject||$('mission-protagonist').value!==chosen)throw new Error('차트 또는 주인공이 바뀌었습니다. 다시 선택하세요.');
  const result=await projectWrites.run(()=>transitionRequest('/api/campaign/open-generated-story',{project_id:chartProject,mission_id:id}));
  if(!result)return;
  if(campaignHost.currentProject()!==chartProject||$('mission-protagonist').value!==chosen)throw new Error('차트 또는 주인공이 바뀌어 화면 전환을 중단했습니다.');
  if(!result.document?.source_context?.generated_mission||result.document.story_protagonist!==chosen||result.document.campaign_workspace?.project?.project_id!==chartProject||!Array.isArray(result.projects))throw new Error('생성 미션의 작업 연결을 확인하지 못했습니다.');
  sourceDiagnostics=null;sourceResources(null);$('source-resource-list').innerHTML='';$('flow-candidates').textContent='';$('source-choice-reasons').textContent='';$('diagnostic-mission').textContent='';
  part='opening';loadDocument(result.document,{refreshSupport:false});gameSupport=result.support??null;gameSupportSerial++;projectOptions(result.projects);status();showTab('editor');
}
async function openMission(id,chartProject=campaignHost.currentProject()){
  missionOpenSerial++;
  if(chartProject)await api('/api/campaign/resolve-context',{project_id:chartProject,mission_id:id});
  const mission=missionRows.find(row=>row.mission_id===id);if(!missionCanEdit(mission))throw new Error(mission.edit_block_reason||'현재 편집할 수 없는 미션입니다.');
  const chosen=$('mission-protagonist').value;if(!['male','female'].includes(chosen))throw new Error('먼저 스토리 주인공을 선택하세요.');
  if(doc?.mission_id===id&&doc.story_protagonist===chosen){if(chartProject&&doc.campaign_workspace?.project?.project_id!==chartProject){snapshot();const attached=await api('/api/campaign/attach-story',{project_id:chartProject,document:doc});doc=attached.document;mark();}sourceChoice=null;status();showTab('editor');refreshGameSupport();if(sourceDiagnostics?.mission_id!==id){try{const source=await transitionRequest('/api/mission-source',{mission_id:id});if(source){updateSourceDiagnostics(source,id,doc.name);renderProperties();}}catch(error){notify('원본 자료 목록 재확인 실패: '+error.message,true);}}return;}
  if(!await allowSwitch())return;
  notify('선택한 미션의 원본 데모를 읽고 있습니다.');
  const source=await transitionRequest('/api/mission-source',{mission_id:id,include_audio_evidence:false});if(!source)return;
  const label=missionLabel(missionRows.find(r=>r.mission_id===id)??{},chosen);
  const tables=automaticDemoTables(source);
  if(!tables){sourceChoice={...source,mission_id:id,label,story_protagonist:chosen,campaign_project_id:chartProject};status();updateSourceDiagnostics(source,id,label);showTab('editor');void refreshSourceAudio();return;}
  if(source.hash===boot.game?.mission_sha256)prepareSourceBackground(firstOpeningBackground(source,chosen));
  const result=await transitionRequest('/api/new-project',{mission_id:id,name:label,story_protagonist:chosen,...tables});if(!result)return;
  boot.projects.push({project_id:result.document.project_id,name:result.document.name});projectOptions(boot.projects);
  if(chartProject)result.document=(await api('/api/campaign/attach-story',{project_id:chartProject,document:result.document})).document;
  part='opening';loadDocument(result.document,{source});showTab('editor');
  notify('기존 오프닝·엔딩 구간을 불러왔습니다. 홈에서 이 미션의 게임 출력 지원 여부를 확인하세요.');
}
bind('source-diagnostics',async()=>{if(doc?.source_context?.generated_mission){await refreshGameSupport();return;}const id=sourceChoice?.mission_id??doc?.mission_id??sourceDiagnostics?.mission_id;if(!id)throw new Error('미션을 먼저 선택하세요.');const source=await transitionRequest('/api/mission-source',{mission_id:id});if(!source)return;updateSourceDiagnostics(source,id,sourceChoice?.label??doc?.name??sourceDiagnostics?.label);$('source-diagnostics-panel').open=true;});
async function openProtectedEventSource(row,route){
  const ticket=++missionOpenSerial;
  if(globalActionBusy||!await allowSwitch()||ticket!==missionOpenSerial||$('mission-protagonist').value!==route)return;
  sourceChoice={event_source_only:true,mission_id:row.mission_id,story_protagonist:route,
    label:missionLabel(row,route),source_context:{mission_sha256:boot.game?.mission_sha256}};
  part='events';showTab('editor');
}
async function selectEditorPart(next){
  remember();
  if(sourceChoice?.event_source_only)return;
  if(['battle','events'].includes(next)&&sourceChoice){
    const choice=sourceChoice,ticket=++missionOpenSerial;
    const current=()=>sourceChoice===choice&&ticket===missionOpenSerial&&$('mission-protagonist').value===choice.story_protagonist;
    if(!await allowSwitch()||!current())return;
    const result=await transitionRequest('/api/new-project',{mission_id:choice.mission_id,name:choice.label,story_protagonist:choice.story_protagonist,battle_only:true});
    if(!result||!current())return;
    if(choice.campaign_project_id){
      const attached=await api('/api/campaign/attach-story',{project_id:choice.campaign_project_id,document:result.document});
      if(!current())return;
      if(attached.mission_progression?.status!=='BOUND')throw new Error('적용된 차트에서 미션 연결을 다시 확인하세요.');
      result.document=attached.document;
    }
    if(!boot.projects.some(project=>project.project_id===result.document.project_id))boot.projects.push({project_id:result.document.project_id,name:result.document.name});
    projectOptions(boot.projects);part=next;loadDocument(result.document);showTab('editor');
    notify('전투 편집용 작업 프로젝트를 만들었습니다. 기존 데모 원문은 보존됩니다.');return;
  }
  const eventSelection=part==='battle'&&next==='events'?battleMapHost?.eventSelection():undefined;
  if(part==='events'&&next==='battle'){
    const placement=battleEventHost?.placementSelection();
    if(placement)battleMapHost?.selectPlacement(placement);
  }
  part=next;status();renderEditor(eventSelection);
}
document.querySelectorAll('[data-part]').forEach(b=>b.onclick=()=>selectEditorPart(b.dataset.part).catch(error=>notify(error.message,true)));

const intermissionHost=createIntermissionFrameHost({container:$('intermission-area'),getOwner:()=>sourceChoice??doc,
  isActive:()=>tab==='editor'&&part==='intermission',request:api,preferred:()=>boot?.campaign?.project_id,onStatus:()=>status()});
function intermissionHistoryState(){return intermissionHost.status();}
function runIntermissionHistory(action){return intermissionHost.runHistory(action);}
function openIntermissionPart(){return intermissionHost.open();}

function battlePanelMode(next){
  if(battlePanel===next)return;
  if(battlePanel==='battle')battleMapHost?.suspend();
  if(battlePanel==='events')battleEventHost?.suspend();
  battlePanel=next;
}

function renderEditor(eventSelection){
  missionProgression.refresh();
  const protectedEvent=sourceChoice?.event_source_only&&part==='events';
  battlePanelMode((!sourceChoice||protectedEvent)&&['battle','events'].includes(part)?part:null);
  $('editor').classList.toggle('events-part-active',part==='events'&&(!sourceChoice||protectedEvent));
  document.querySelectorAll('[data-part]').forEach(button=>{button.disabled=!!protectedEvent&&button.dataset.part!=='events';});
  $('editor').classList.toggle('intermission-part-active',part==='intermission');
  $('intermission-area').hidden=part!=='intermission';
  if(part==='intermission'){
    $('demo-area').hidden=true;$('future-area').hidden=true;$('source-choice').hidden=true;
    $('part-heading').textContent='인터미션';$('source-status').textContent='미션 원본 설정';
    document.querySelectorAll('[data-part]').forEach(b=>b.classList.toggle('active',b.dataset.part===part));
    setBattlePanelStyles(false);openIntermissionPart();return;
  }
  $('editor').classList.toggle('demo-part-active',['opening','ending'].includes(part)&&!sourceChoice);syncDemoViewport();
  $('editor').classList.toggle('battle-part-active',part==='battle');setBattlePanelStyles(true);
  $('project-story-route').textContent='주인공 경로: '+storyRouteLabel(sourceChoice?.story_protagonist??doc?.story_protagonist);
  const names={opening:'오프닝 데모',ending:'엔딩 데모',battle:'전투 맵',events:'전투 맵 이벤트'};
  $('part-heading').textContent=names[part];document.querySelectorAll('[data-part]').forEach(b=>b.classList.toggle('active',b.dataset.part===part));
  $('source-choice').hidden=!sourceChoice||protectedEvent;$('demo-area').hidden=!!sourceChoice||!['opening','ending'].includes(part);
  $('future-area').hidden=(!!sourceChoice&&!protectedEvent)||['opening','ending'].includes(part);
  if(sourceChoice){$('mission-label').textContent=sourceChoice.label;if(!protectedEvent){$('source-status').textContent='불러오기 지원 준비 중';$('properties').innerHTML='<p class="hint">이 미션의 원본 구간 구분은 아직 지원 준비 중입니다.</p>';$('save').disabled=true;$('check').disabled=true;return;}}
  if(part==='battle'||part==='events'){
    $('source-status').textContent=protectedEvent?'편성 자료 미연결 · 원본 보호 조회':part==='battle'?'전투 원본·편성 연결':'원본 발동 경로·실행 행동';
    $('property-title').textContent='전투 설정';
    if(!$('battle-map-root')){
      $('future-area').innerHTML='<div class="battle-map-host" id="battle-map-root" hidden></div><div id="battle-event-root" hidden></div>';
      const go=(next,selection)=>{
        if(globalActionBusy||projectWrites.busy)return false;
        part=next;
        if(next==='battle')battleMapHost.selectPlacement(selection);
        status();renderEditor(next==='events'?selection:undefined);
        return true;
      };
      battleMapHost=createBattleMapHost({container:$('battle-map-root'),properties:$('properties'),getDocument:()=>doc,
        setDocument:(next,{dirty:changed=false}={})=>{
          doc=next;
          if(changed){
            mark();
            if(tab==='editor'&&part==='events')void battleEventHost?.render();
          }
        },getRevision:()=>editRevision,history:{push:owner=>snapshot(owner),get size(){return documentHistory.size;}},
        api,notify,log:action=>log(action),onNavigateEvents:selection=>go('events',selection)});
      battleEventHost=createBattleEventHost({container:$('battle-event-root'),getDocument:()=>sourceChoice?.event_source_only?sourceChoice:doc,getRevision:()=>editRevision,
        commit:(owner,workspace)=>{
          snapshot(owner);doc={...owner,battle_workspace:workspace};mark();log('battle-event-edit');
          if(tab==='editor'&&part==='battle')battleMapHost.render();
        },
        api,notify,onNavigatePlacement:selection=>go('battle',selection),
        dialogueMedia:{getCatalog:()=>boot.catalog,preparePortrait:prepareSourcePortrait,assetURL}});
    }
    $('battle-map-root').hidden=part!=='battle';$('battle-event-root').hidden=part!=='events';
    if(part==='battle'){
      $('properties').innerHTML='<p class="hint">전투 기체나 배치 항목을 선택하세요.</p>';
      battleMapHost.render();
    }else{
      $('properties').replaceChildren();
      void battleEventHost.render(eventSelection);
    }
    return;
  }
  $('property-title').textContent='항목 설정';
  if(!['opening','ending'].includes(part)){
    $('future-area').innerHTML=`<h2>${names[part]} 원본 연결 준비</h2><p>이 화면은 다음 구현 단계입니다. 실제 조건·배치·이벤트 인자를 해독한 뒤 편집 항목에 연결합니다.</p><p>시안용 유닛이나 가짜 조건을 현재 미션 정보로 표시하지 않습니다.</p>`;
    $('properties').innerHTML='<p class="hint">현재 지원 상태: 미구현</p>';$('source-status').textContent='편집 명령 연결 전';return;
  }
  const {demo}=current();$('source-status').textContent=demo?.role_binding==='NO_DIRECT_DEMO'?'직접 호출 데모 없음 · 게임 재생 미검증':demo?.table?'원본 구간 · 게임 적용 미검증':'원본 구간 불러오기 전';
  if(splitDemoLocked(doc,demo)){
    pauseAudio();
    const reason=demo.role_binding==='NO_DIRECT_DEMO'?'원본 데모 없음':'원본 데모 연결 미확정';
    $('source-status').textContent=`분할 미션 · ${reason} · 읽기 전용`;
    $('support').textContent='이 분할 파트에는 편집 가능한 데모 원본이 연결되어 있지 않습니다. 구간·대사 추가와 편집은 잠겨 있습니다. 다른 데모나 전투 맵은 해당 원본 연결 상태에 따라 편집할 수 있습니다.';
    $('segments').innerHTML=`<p class="hint">${reason} · 분할 파트입니다.</p>`;
    $('properties').innerHTML=`<p class="hint">${reason} · 이 파트는 읽기 전용입니다.</p>`;
    for(const id of ['add-segment','add-dialogue'])$(id).disabled=true;
    showBackgroundImage($('preview-bg'),null,'',()=>{});
    for(const id of ['preview-actor','preview-actor-center','preview-actor-right'])$(id).hidden=true;
    $('preview-name').textContent='';$('preview-text').textContent=reason+' · 분할 파트';
    $('actor-missing').hidden=true;$('bg-missing').hidden=true;$('background-evidence').hidden=true;
    return;
  }
  $('support').textContent=demo?.role_binding==='NO_DIRECT_DEMO'?'원본 시작·클리어 훅에는 직접 데모 호출이 없습니다. 일반 미션의 추가 구간은 작업본 초안이며 새 호출 등록은 지원하지 않습니다.':demo?.table?'상단 게임 적용에서 저장·검사·백업 후 출력합니다. 같은 구간의 일반 대사는 원본 연출 명령을 넘지 않는 범위에서 순서를 바꿀 수 있습니다. 추가 대사와 새 구간은 기존 원본 대사 뒤에 연결합니다. 엔딩은 이전 상태가 확인된 인물 위치만 지원합니다. 새 구간은 선택한 구간 바로 뒤에 추가되며 설치 배경·BGM을 사용한 뒤 원래 상태로 복원합니다. 같은 원본이 반복되면 표시된 모든 호출에 동일한 추가 대사·구간·복수 인물을 지정해야 합니다. 앞선 특수 텍스트는 보존하며 원본 얼굴 삭제 명령 뒤에서 확인된 위치만 복원합니다. 미해독 연출·원본 구간 재배열과 재정렬/추가/복수 인물의 동시 조합은 제한됩니다.':'미션 선택 탭에서 기존 미션을 고르세요.';
  if(demo&&current().segment&&selection[part]?.row!=null&&!current().row){
    const segment=shownDialogues(current().segment).length?current().segment:demo.ordered_segments.find(s=>shownDialogues(s).length);
    selection[part]={segment:segment?.segment_id??null,row:shownDialogues(segment)[0]?.dialogue_id??null,expanded:true};
  }
  renderSegments();renderProperties();renderPreview();
  $('demo-scroll').scrollTop=demo?.editor_state?.scroll??0;
  $('add-segment').disabled=!doc;$('add-dialogue').disabled=!doc||!current().segment;
}
function renderSegments(){
  const {demo}=current();if(!demo){$('segments').innerHTML='<div class="empty">작업 프로젝트를 열어 주세요.</div>';return;}
  $('segments').innerHTML=demo.ordered_segments.map((s,i)=>`<article ${!shownDialogues(s).length&&s.ordered_dialogues.length?'hidden':''} class="segment ${selection[part].segment===s.segment_id?'selected':''}"><div class="segment-head" data-segment="${esc(s.segment_id)}"><div><h3>${selection[part].segment===s.segment_id&&selection[part].expanded!==false?'▾':'▸'} ${esc(s.name)}</h3><small>배경 ${esc(s.background_asset_id?(boot.catalog.assets.some(a=>a.asset_id===s.background_asset_id&&a.source_kind==='native_bgdata')?'원본 배경 후보':'업로드 배경'):s.background_selection?.code_raw??s.source_background_code??'미연결')} · BGM ${esc(s.bgm_selection?.code_raw??s.source_bgm_code??'미연결')} · 대사 ${shownDialogues(s).length}개</small></div><div class="arrows"><button data-move-segment="${i}" data-direction="-1" ${s.origin==='source'?'disabled':''}>↑</button><button data-move-segment="${i}" data-direction="1" ${s.origin==='source'?'disabled':''}>↓</button></div></div>${selection[part].segment===s.segment_id&&selection[part].expanded!==false?shownDialogues(s).map((r,j)=>`<div class="dialogue-row ${selection[part].row===r.dialogue_id?'selected':''}" data-row="${esc(r.dialogue_id)}"><div><small>${esc(rowName(r))} · ${r.origin==='source'?'원문 보존':'추가 대사'} · ${protagonistLabel(rowProtagonist(demo,s,r))}</small><p>${esc(dialogueBody(r))}</p></div><div class="arrows"><button data-move-row="${j}" data-direction="-1" ${routeMoveIndex(s,shownDialogues(s),j,-1)<0?'disabled':''}>↑</button><button data-move-row="${j}" data-direction="1" ${routeMoveIndex(s,shownDialogues(s),j,1)<0?'disabled':''}>↓</button><button class="delete-dialogue" data-delete-row="${esc(r.dialogue_id)}" title="대사 삭제 · 실행 취소로 복원" aria-label="대사 삭제">X</button></div></div>`).join(''):''}</article>`).join('')||(demo.role_binding==='NO_DIRECT_DEMO'?'<div class="empty">이 훅 함수에 직접 데모 호출이 없습니다.<br>추가 구간은 작업본 초안으로 작성할 수 있습니다.</div>':'<div class="empty">연결된 데모의 표준 대사가 없거나 구간을 불러오기 전입니다.</div>');
  document.querySelectorAll('[data-segment]').forEach(el=>el.onclick=()=>{remember();selection[part]=toggleSegment(selection[part],el.dataset.segment);renderEditor();});
  document.querySelectorAll('[data-row]').forEach(el=>el.onclick=()=>{selection[part].row=el.dataset.row;renderSegments();renderProperties();renderPreview();});
  document.querySelectorAll('[data-move-segment]').forEach(el=>el.onclick=e=>{e.stopPropagation();const list=current().demo.ordered_segments;const index=Number(el.dataset.moveSegment),direction=Number(el.dataset.direction);if(list[index+direction]?.origin==='source')return notify('원본 분기 구간을 넘겨 이동할 수 없습니다.',true);snapshot();moveItem(list,index,direction);mark();renderEditor();log('move-segment');});
  document.querySelectorAll('[data-move-row]').forEach(el=>el.onclick=e=>{e.stopPropagation();const segment=current().segment,direction=Number(el.dataset.direction),index=routeMoveIndex(segment,shownDialogues(segment),Number(el.dataset.moveRow),direction);if(index<0)return;snapshot();moveDialogue(segment,index,direction);mark();renderEditor();log('move-dialogue');});
  document.querySelectorAll('[data-delete-row]').forEach(el=>el.onclick=e=>{e.stopPropagation();const {segment}=current(),row=visibleDialogues(segment).find(r=>r.dialogue_id===el.dataset.deleteRow);if(!row)return;snapshot();selection[part].row=deleteDialogue(segment,row.dialogue_id,selection[part].row);castRow=null;mark();renderEditor();log('delete-dialogue',row);notify('대사를 삭제했습니다. 실행 취소로 되돌릴 수 있습니다.');});
}
function selectedSpeaker(row,{castChanged=false}={}){
  // Reconnecting/renaming a catalog is not a cast edit. Use only this row's saved choice.
  if(!castChanged&&row?.origin==='source')return retainedSpeaker(row);
  // Undefined preserves the exact original speech frame, including punctuation and spacing.
  if(row?.origin==='source'&&!hasManualSpeaker(row))return undefined;
  return boot.catalog.characters.find(c=>c.character_id===row?.character_id)?.name_ko;
}
function retainedSpeaker(row){
  if(!row?.character_id||row.dialogue_mode==='chorus')return undefined;
  const name=sourceSpeaker({source_pid:row.source_pid,original_text:row.draft_text})??
    sourceSpeaker({source_pid:row.source_pid,original_text:row.applied_text});
  return name&&name!==sourceSpeaker(row)?name:undefined;
}
function hasManualSpeaker(row){
  // Editing an expression can materialize an automatic binding without replacing the speaker.
  return row.character_id!=null&&row.character_id!==sourceResolver?.({...row,character_id:null,cast:undefined})?.character_id;
}
function rowName(row){
  if(!row||isSubtitle(row))return '';
  const display=id=>{const c=boot.catalog.characters.find(item=>item.character_id===id);return c?characterDisplay(c):null;};
  const cast=getCast(row);
  if(cast.length>1)return previewSpeaker(row,{chorusNames:cast.map(m=>display(m.character_id)??m.character_id)});
  const manual=hasManualSpeaker(row);
  const catalogName=display(row.character_id??cast[0]?.character_id)??
    (!manual&&row.source_pid?koreanMenuName({pid:row.source_pid},''):null);
  const saved=manual&&!catalogName&&row.origin==='source'?retainedSpeaker(row):null;
  const fallback=saved&&!/\$|^(?:pid_|rid_)/u.test(saved)?saved:'인물 미선택';
  return previewSpeaker(row,{catalogName,manual,unlinked:fallback});
}
async function prepareSourcePortrait(query,isCurrent){
  const owner=boot;
  if(!owner?.catalog||!isCurrent())return null;
  const generation=owner.resource_preparation?.generation;
  let requests=portraitRequests.get(owner);
  if(!requests){requests=new Map();portraitRequests.set(owner,requests);}
  const key=JSON.stringify([generation,query]);
  let pending=requests.get(key);
  if(!pending){
    pendingScenePreviews++;
    pending=api('/api/source-portrait',query).finally(()=>{
      if(requests.get(key)===pending)requests.delete(key);
      pendingScenePreviews--;
    });
    requests.set(key,pending);
  }
  const media=await pending;
  if(boot!==owner||portraitRequests.get(owner)!==requests||boot.resource_preparation?.generation!==generation||!isCurrent())return null;
  const characters=new Map(boot.catalog.characters.map(c=>[c.character_id,c]));
  for(const character of media.characters){
    const prior=characters.get(character.character_id);
    characters.set(character.character_id,{...character,expression_ids:[...new Set([...(prior?.expression_ids??[]),...character.expression_ids])]});
  }
  boot.catalog.characters=[...characters.values()];
  for(const [name,id] of [['expressions','expression_id'],['assets','asset_id']])
    boot.catalog[name]=[...new Map([...boot.catalog[name],...media[name]].map(value=>[value[id],value])).values()];
  updateCharacterCatalog();
  return media;
}
async function prepareSelectedPortrait(row,query){
  const progress=boot?.resource_preparation,owner=doc;
  if(progress?.state!=='RUNNING')return;
  const key=JSON.stringify([progress.generation,query]);
  if(priorityPortraits.has(key))return;
  priorityPortraits.add(key);
  try{
    const media=await prepareSourcePortrait(query,()=>doc===owner&&current().row===row&&boot.resource_preparation?.state==='RUNNING');
    if(!media){priorityPortraits.delete(key);return;}
    if(!$('properties').contains(document.activeElement))renderProperties();
    renderPreview();renderSegments();
  }catch(error){console.warn('선택한 초상 미리보기 준비 실패',error);}
}
function renderPreview(){
  const {segment,row}=current(),cast=row&&!isSubtitle(row)?getCast(row):[];let visible=0;
  if(row?.origin==='source'&&row.source_pid&&row.source_pid!=='pid_MUZIN'&&Number.isInteger(row.source_slot)&&
     row.character_id==null&&!Array.isArray(row.cast)&&!cast.some(member=>member.expression_id)){
    void prepareSelectedPortrait(row,{pid:row.source_pid,slot:row.source_slot});
  }else{
    for(const member of cast){
      if(member.character_id&&member.expression_id&&!boot.catalog.expressions.some(e=>e.expression_id===member.expression_id&&e.character_id===member.character_id)){
        void prepareSelectedPortrait(row,{character_id:member.character_id,expression_id:member.expression_id});
      }
    }
  }
  castPositions.forEach((position,index)=>{
    const member=cast.find(m=>m.position===position);
    const expression=member&&boot?.catalog.expressions.find(e=>e.expression_id===member.expression_id&&e.character_id===member.character_id);
    const imageAsset=expression?.bust_asset_id??expression?.face_asset_id;
    const img=$(index===0?'preview-actor':'preview-actor-'+position);img.hidden=!imageAsset;
    if(imageAsset){img.src=assetURL(imageAsset);img.alt=castLabels[position]+' · '+(boot.catalog.characters.filter(c=>c.character_id===member.character_id).map(characterDisplay)[0]??'인물');visible++;}
    else{img.removeAttribute('src');img.alt='';}
  });$('actor-missing').hidden=!row||isSubtitle(row)||visible>0;
  const member=currentBackgroundMember(segment);
  const backgroundRequest=prepareSourceBackground(member);
  const explicitBackground=segment?.preview_background_asset_id??segment?.background_asset_id;
  const prepared=backgroundRequest?.asset;
  const bg=prepared&&(!explicitBackground||prepared.asset_id===explicitBackground)?prepared:
    backgroundRequest?.pending?null:currentBackground(segment);
  const fallback=$('bg-missing');
  const image=showBackgroundImage($('preview-bg'),bg?assetURL(bg.asset_id):null,bg?.name??'',state=>{
    fallback.hidden=state==='ready';
    if(state==='error')fallback.textContent='배경 이미지를 읽지 못했습니다.';
  });
  fallback.hidden=!image.hidden;
  const bgState=sourceBackgroundState(segment);
  fallback.textContent=backgroundRequest?.pending||bg&&!image.complete?'배경 이미지 불러오는 중':bgState==='UNSET_AT_ENTRY'?'확인된 원본 배경 표시 명령 없음':bgState==='AMBIGUOUS_BRANCH'?'이전 분기에 따라 배경이 달라집니다':'배경 이미지 미연결';
  image.title=bg?.source_kind==='native_bgdata'?'원본 배경 · 코드 연결 후보 · 게임 재생 미검증':'';
  $('background-evidence').hidden=bg?.source_kind!=='native_bgdata';$('background-evidence').textContent=bg?.source_kind==='native_bgdata'?`${bg.name} · 원본 코드와 이미지의 연결 후보 · 게임 재생 미검증`:'';
  const name=rowName(row);
  $('preview-name').hidden=!name||cast.length>1;$('preview-name').textContent=name;
  $('preview-text').textContent=row?dialogueBody(row,row.applied_text):'대사를 선택하세요.';
}
function renderProperties(){
  pauseAudio();
  const {segment,row}=current();$('property-title').textContent=row?'대사 설정':segment?'구간 설정':'항목 설정';
  if(row&&castRow!==row.dialogue_id){castRow=row.dialogue_id;activeCastPosition=getCast(row)[0]?.position??'left';}
  if(!segment){$('properties').innerHTML='<p class="hint">구간 또는 대사를 선택하세요.</p>';return;}
  const backgrounds=backgroundList();
  const savedBackground=segment.background_selection?.code_raw;
  const storedBackground=savedBackground&&!backgrounds.some(i=>i.id===savedBackground)?`<option value="code:${esc(savedBackground)}" selected disabled>저장값 ${esc(savedBackground)} · 현재 목록 미확인</option>`:'';
  const backgroundOptions='<option value="">원본 유지</option>'+storedBackground+backgrounds.map(i=>{const value=i.asset?.source_kind!=='native_bgdata'&&i.asset?'asset:'+i.asset.asset_id:'code:'+i.id;const chosen=value.startsWith('asset:')?segment.background_asset_id===i.asset.asset_id:segment.background_selection?.code_raw===i.id;return `<option value="${esc(value)}" ${chosen?'selected':''}>${esc(mediaDescription(doc,'background',i.id).name||i.name)}${i.asset?.source_kind==='native_bgdata'?' · 연결 후보':''}</option>`;}).join('');
  const backgroundStatus=currentBackground(segment);
  if(!row){
    $('properties').innerHTML=`<label for="segment-name">구간 이름</label><input id="segment-name" value="${esc(segment.name)}"><label for="background-select">배경 화면</label><select id="background-select">${backgroundOptions}</select><p class="code">원본 코드: ${esc(segment.source_background_code??'없음')}<br>선택 결과: ${backgroundStatus?.source_kind==='native_bgdata'?'원본 이미지 · 코드 '+esc(segment.background_selection?.code_raw??segment.source_background_code)+' · 연결 후보':backgroundStatus?(backgroundStatus.game_binding?'업로드 배경 · 교체 번호 '+esc(backgroundStatus.game_binding.member_id):'업로드 배경 · 교체 슬롯 미선택'):segment.background_selection?.mode==='source_code'?'코드 '+esc(segment.background_selection.code_raw)+' · 이미지 미연결':'원본 유지'}</p><button id="background-gallery">격자 갤러리에서 선택</button><label for="background-upload">내 배경 표본 업로드 (PNG/JPEG)</label><p class="hint" id="background-upload-guide">사용할 배경 이미지를 직접 업로드하세요. 권장: <strong>1920 × 1080 px</strong> · 10MB 이하. 다른 크기는 업로드 전 경고하며 자동 조정하지 않습니다.</p><input id="background-upload" type="file" accept="image/png,image/jpeg"><label>배경음악</label><button id="bgm-browser">배경음악 목록에서 선택</button>${audioMarkup('bgm',segment)}<p class="code" id="bgm-result">결과 코드: ${esc(audioResult(segment.bgm_selection,segment.source_bgm_code))}</p><button id="apply-segment" class="primary">구간 미리보기 적용</button><p class="hint">설치 BGM 선택은 구간의 원본 재생 명령에 연결됩니다. 플레이어나 음원 목록에서 미리들을 수 있습니다. 게임 적용 전에 출력 검사를 수행합니다.<br>원본 분기·전환 명령은 별도로 보존합니다.</p>`;
    bindAudio('bgm');$('background-gallery').onclick=()=>openMedia('background',segment);$('bgm-browser').onclick=()=>openMedia('bgm',segment);
    $('bgm-browser').insertAdjacentHTML('afterend',`<label for="bgm-upload">BGM 업로드</label><input id="bgm-upload" type="file" accept=".wav,audio/wav"><p class="hint">${BGM_UPLOAD_HELP}</p>`);
    $('bgm-upload').onchange=()=>uploadBgm(segment);
    const uploadedBgm=selectedAudio('bgm',segment);
    if(uploadedBgm?.audio_kind==='bgm'&&uploadedBgm.source_kind==='user_audio'){
      $('bgm-upload').insertAdjacentHTML('afterend',`<button id="bgm-slot">BGM 교체 슬롯 선택</button><p class="hint">${uploadedBgm.game_binding?'교체 코드: '+esc(uploadedBgm.game_binding.code_raw):'교체 슬롯 미선택'} · 이 번호를 사용하는 다른 장면에도 반영됩니다.</p>`);
      $('bgm-slot').onclick=()=>reopenBgmSlots(uploadedBgm);
    }
    if(backgroundStatus?.asset_id?.startsWith('background.user.')){
      $('background-gallery').insertAdjacentHTML('afterend',`<button id="background-slot">게임 교체 배경 선택</button><p class="hint">${backgroundStatus.game_binding?'교체할 원본 배경: '+esc(backgroundStatus.game_binding.member_id):'교체할 원본 배경을 선택하세요.'} · 이 번호를 쓰는 다른 미션·양쪽 주인공의 장면에도 반영됩니다. 게임 적용 전 자동 백업하며 전체 초기화로 복원합니다.</p>`);
      $('background-slot').onclick=()=>openMedia('background',null,{filter:item=>item.asset?.source_kind==='native_bgdata'&&item.asset.texture_index===0,warning:'선택한 원본 배경 슬롯을 이 업로드 이미지로 교체합니다. 같은 번호를 사용하는 모든 장면이 함께 바뀝니다.',onSelect:item=>bindBackgroundReplacement(backgroundStatus,item.asset)});
      if(backgroundStatus.width!==1920||backgroundStatus.height!==1080){$('background-slot').disabled=true;$('background-slot').insertAdjacentHTML('afterend','<p class="hint">게임 출력에는 1920×1080 이미지가 필요합니다. 아래 배경 업로드에서 새 파일을 선택하세요.</p>');}
    }
    $('segment-name').oninput=()=>{snapshot();segment.name=$('segment-name').value;mark();};
    $('background-select').onchange=()=>{snapshot();const value=$('background-select').value;if(value){const item=backgrounds.find(i=>value===(i.asset?.source_kind!=='native_bgdata'&&i.asset?'asset:'+i.asset.asset_id:'code:'+i.id));if(item)selectBackground(segment,item);}else{segment.background_asset_id=null;segment.background_selection={mode:'source',asset_id:null};delete segment.preview_background_asset_id;}mark();renderProperties();log('select-background');};
    bind('apply-segment',async()=>{snapshot();segment.preview_background_asset_id=currentBackground({...segment,preview_background_asset_id:null})?.asset_id??null;mark();renderPreview();log('apply-segment-preview');});
    $('background-upload').onchange=()=>uploadBackground(segment);
    return;
  }
  $('properties').innerHTML=`<label>화자 · 상반신 위치</label><p class="hint">기본 인물 한 명에서 최대 세 명까지 추가하세요. 위치는 중복되지 않습니다. 두 명 이상이면 한 대화창에서 함께 말합니다.</p><div id="cast-controls"></div><label id="cast-expression-label">표정 선택</label><div id="expression-buttons" class="expression-grid"></div><p class="code" id="expression-code"></p><label for="dialogue-text">대사 본문</label><p class="hint">본문만 입력하세요. 화자와 바깥 기호는 자동으로 처리됩니다.</p><textarea id="dialogue-text">${esc(dialogueBody(row))}</textarea><div class="actions property-actions"><button id="apply-text" class="primary">본문 적용</button><button id="reset-text">초기화(원문·인물)</button></div><label>대사 효과음</label><button id="sfx-browser">효과음 목록에서 선택</button>${audioMarkup('sfx',row)}<p class="code" id="sfx-result">결과 코드: ${esc(audioResult(row.sfx_selection,row.origin==='source'?'원본 명령 유지':'지정 없음'))}</p><p class="hint">효과음 선택은 작업본에 저장됩니다. 선택한 효과음은 게임 적용 시 지정한 시점에 추가됩니다. 미리듣기는 현재 설치 자료 기준입니다.<br>${row.original_text===null?'신규 대사에는 원문이 없습니다.':'원문은 별도로 보관됩니다.'}<br>입력한 본문은 적용 버튼을 누를 때 미리보기에 반영됩니다.</p>`;
  $('sfx-browser').onclick=()=>openMedia('sfx',row);
  $('sfx-browser').insertAdjacentHTML('afterend',`<label for="sfx-timing">추가 효과음 재생 시점</label><select id="sfx-timing">${SFX_TIMINGS.map(([value,label])=>`<option value="${value}" ${value===(row.sfx_timing??'start')?'selected':''}>${esc(label)}</option>`).join('')}</select><p class="hint">원본 효과음은 기존 위치를 유지합니다. 선택한 효과음은 이 대사에 추가됩니다. ‘대사 후’는 대사를 넘긴 뒤입니다.</p><label for="sfx-upload">효과음 업로드</label><input id="sfx-upload" type="file" accept=".wav,audio/wav"><p class="hint">${SOUND_UPLOAD_HELP}<br>변환 후 실제 슬롯 용량도 검사합니다. 큰 파일은 더 짧게 준비하세요. 교체 슬롯은 직접 선택하며, 같은 소리를 사용하는 다른 장면도 바뀝니다.</p>`);
  $('sfx-timing').onchange=()=>{snapshot();row.sfx_timing=$('sfx-timing').value;mark();log('sfx-timing');};
  $('sfx-upload').onchange=()=>uploadSound(row);
  const effect=selectedAudio('sfx',row);
  if(row.sfx_selection?.mode==='uploaded'){
    $('sfx-result').textContent='업로드 효과음: '+(effect?.name??'파일 확인 필요')+' · '+(effect?.game_binding?.code_raw??'교체 슬롯 미선택');
    if(effect){$('sfx-result').insertAdjacentHTML('afterend','<button id="sfx-replacement-slot">교체 슬롯 선택·변경</button>');$('sfx-replacement-slot').onclick=()=>reopenSoundSlots(effect);}
    $('sfx-audio')?.closest('.audio-preview')?.remove();
    $('sfx-result').insertAdjacentHTML('beforebegin',audioPreviewMarkup('sfx',effect,effect?assetURL(effect.asset_id):null));
  }
  const soundHelp=[...$('properties').querySelectorAll('.hint')].find(p=>p.textContent.startsWith('효과음 선택은 작업본'));
  if(soundHelp)soundHelp.textContent='대사 본문과 효과음 설정을 저장한 뒤 상단 게임 적용을 사용하세요. 업로드 효과음은 선택한 기존 슬롯을 교체합니다. 게임 적용 때 음원 원본을 자동 백업하며 전체 초기화로 복원합니다.';
  bindAudio('sfx');
  function castControls(){
    const positions=editorCastPositions(row);
    if(!positions.includes(activeCastPosition))activeCastPosition=positions[0];
    $('cast-controls').innerHTML=positions.map((position,index)=>{
      const id=index===0?'speaker-select':'speaker-select-'+(index+1),label='인물 '+(index+1);
      return `<section class="cast-slot ${activeCastPosition===position?'active':''}"><div class="cast-member-heading"><button data-cast-position="${position}" class="cast-heading">${label} · 표정 선택</button>${index?`<button data-cast-remove="${position}" aria-label="${label} 삭제">삭제</button>`:''}</div><label>${label} 위치<select data-cast-location="${position}" aria-label="${label} 위치">${castPositions.map(p=>`<option value="${p}" ${p===position?'selected':''} ${p!==position&&positions.includes(p)?'disabled':''}>${castLabels[p]}</option>`).join('')}</select></label><input data-cast-search="${position}" aria-label="${label} 검색" placeholder="인물 이름 검색"><select id="${id}" data-cast-select="${position}" aria-label="${label}"></select></section>`;
    }).join('')+`<button id="add-cast" ${positions.length>=3?'disabled':''}>＋ 인물 추가 (${positions.length}/3)</button>`;
    function options(position,query=''){
      const selected=getCast(row).find(m=>m.position===position)?.character_id;
      const select=document.querySelector(`[data-cast-select="${position}"]`);
      select.innerHTML='<option value="">'+(row.origin==='added'?'인물을 선택하세요':'인물 없음 · 원본 정보 보존')+'</option>'+boot.catalog.characters.filter(c=>referenceSearchNames(c,c.name_ko).toLocaleLowerCase().includes(query.toLocaleLowerCase())||c.character_id===selected).map(c=>`<option value="${esc(c.character_id)}" ${selected===c.character_id?'selected':''} ${c.editor_selectable===false?'disabled':''}>${esc(speakerLabel(c))}</option>`).join('');
    }
    positions.forEach(position=>options(position));
    $('add-cast').onclick=()=>{snapshot();editCast(row);addCastEditor(row);activeCastPosition=editorCastPositions(row).at(-1);mark();castControls();expressions();log('add-cast-editor',row);};
    document.querySelectorAll('[data-cast-location]').forEach(select=>select.onchange=()=>{snapshot();editCast(row);const old=select.dataset.castLocation;moveCastPosition(row,old,select.value);activeCastPosition=select.value;mark();castControls();expressions();renderPreview();log('move-cast-position',row);});
    document.querySelectorAll('[data-cast-remove]').forEach(button=>button.onclick=()=>{snapshot();editCast(row);removeCastEditor(row,button.dataset.castRemove);activeCastPosition=editorCastPositions(row)[0];setDialogueCastMode(row,chorusMode(row),selectedSpeaker(row,{castChanged:true}));mark();renderProperties();renderPreview();renderSegments();log('remove-cast-editor',row);});
    document.querySelectorAll('[data-cast-position]').forEach(button=>button.onclick=()=>{activeCastPosition=button.dataset.castPosition;castControls();expressions();});
    document.querySelectorAll('[data-cast-search]').forEach(input=>input.oninput=()=>options(input.dataset.castSearch,input.value.trim()));
    document.querySelectorAll('[data-cast-select]').forEach(select=>select.onchange=()=>{
      snapshot();editCast(row);activeCastPosition=select.dataset.castSelect;setCastCharacter(row,activeCastPosition,select.value||null,boot.catalog.expressions);
      setDialogueCastMode(row,chorusMode(row),selectedSpeaker(row,{castChanged:true}));mark();renderProperties();renderPreview();renderSegments();log('select-cast',row);
    });
  }
  function expressions(){
    const member=getCast(row).find(m=>m.position===activeCastPosition),list=boot.catalog.expressions.filter(e=>e.character_id===member?.character_id);
    $('cast-expression-label').textContent=castLabels[activeCastPosition]+' 인물 · 표정 선택';
    $('expression-buttons').innerHTML=list.map(e=>{const display=boot.catalog.icons.find(i=>i.expression_id===e.expression_id);return `<button data-expression="${esc(e.expression_id)}" class="${member?.expression_id===e.expression_id?'active':''}" title="${esc(e.label_ko)}"><img loading="lazy" src="${assetURL(e.face_asset_id??e.bust_asset_id)}" alt="${esc(e.label_ko)}">${String(display?.display_number??(Number(e.slot)+1)).padStart(2,'0')}</button>`;}).join('')||'<p class="hint">'+(member?'이 인물의 이미지 자료가 없습니다. 원본 정보는 보존됩니다.':'이 위치에 인물을 먼저 선택하세요.')+'</p>';
    const selected=list.find(e=>e.expression_id===member?.expression_id);$('expression-code').textContent=selected?`원본 슬롯 후보: ${selected.slot} · 실행 바인딩 미검증`:`원본 슬롯: ${row.source_slot??'없음'}`;
    document.querySelectorAll('[data-expression]').forEach(b=>b.onclick=()=>{snapshot();editCast(row);setCastExpression(row,activeCastPosition,b.dataset.expression,boot.catalog.expressions);mark();expressions();renderPreview();log('select-expression',row);});
  }
  castControls();expressions();
  $('cast-controls').addEventListener('reference-names',()=>{
    for(const input of $('cast-controls').querySelectorAll('[data-cast-search]'))input.oninput?.();
    expressions();
  });
  let textEditRecorded=false;
  $('dialogue-text').oninput=()=>{if(!textEditRecorded){snapshot();textEditRecorded=true;}setEditorDialogueBody(row,$('dialogue-text').value,selectedSpeaker(row));mark();};
  bind('apply-text',async()=>{snapshot();applyText(row);mark();renderPreview();renderSegments();log('apply-text',row);});
  bind('reset-text',async()=>{snapshot();resetDialogue(row);activeCastPosition=editorCastPositions(row)[0];mark();renderProperties();renderPreview();renderSegments();log('reset-dialogue',row);});
}
bind('add-segment',async()=>{if(!doc||splitDemoLocked(doc,current().demo))return;snapshot();const id=crypto.randomUUID();const s={segment_id:part+'.s.'+id,origin:'added',name:'추가 장면구간',source_code:null,source_background_code:null,source_bgm_code:null,background_asset_id:null,bgm_selection:{mode:'unresolved',asset_id:null},ordered_dialogues:[]};const list=current().demo.ordered_segments;list.splice(Math.max(0,list.findIndex(s=>s.segment_id===selection[part].segment)+1),0,s);selection[part]={segment:s.segment_id,row:null};mark();renderEditor();log('add-segment');});
bind('add-dialogue',async()=>{if(splitDemoLocked(doc,current().demo))return;const {segment}=current();if(!segment)throw new Error('구간을 먼저 선택하세요.');snapshot();const row={dialogue_id:part+'.d.'+crypto.randomUUID(),origin:'added',original_text:null,draft_text:'',applied_text:'',character_id:null,expression_id:null,sfx_selection:{mode:'none',asset_id:null}};const index=segment.ordered_dialogues.findIndex(r=>r.dialogue_id===selection[part].row);segment.ordered_dialogues.splice(index<0?segment.ordered_dialogues.length:index+1,0,row);selection[part].row=row.dialogue_id;selection[part].expanded=true;mark();renderEditor();log('add-dialogue',row);});

async function refreshLogs(){const result=await (await fetch('/api/logs?previous='+($('previous-logs').checked?'1':'0'))).json();const level=$('log-level').value;const rows=result.rows.filter(r=>!level||r.level===level).reverse();$('log-rows').innerHTML=rows.map((r,i)=>`<button data-log="${i}">${esc(new Date(r.time).toLocaleString('ko-KR'))} · ${esc(r.level)}<br>${esc(r.action)} · ${esc(r.status)}</button>`).join('')||'기록 없음';document.querySelectorAll('[data-log]').forEach(b=>b.onclick=()=>{selectedLog=rows[Number(b.dataset.log)];$('log-detail').textContent=JSON.stringify(selectedLog,null,2);});if(result.warning)notify(result.warning,true);}
bind('logs',async()=>{await refreshLogs();$('log-dialog').showModal();});bind('refresh-logs',refreshLogs);$('log-level').onchange=refreshLogs;$('previous-logs').onchange=refreshLogs;bind('close-logs',async()=>$('log-dialog').close());
bind('copy-log',async()=>{if(selectedLog){await navigator.clipboard.writeText(JSON.stringify(selectedLog,null,2));notify('로그 상세를 복사했습니다.');}});
bind('export-diagnostics',async()=>{const result=await api('/api/diagnostics');$('diagnostic-result').innerHTML=`내보낸 파일: ${esc(result.path)}<br><a href="${esc(result.download)}" download>진단 파일 내려받기</a>`;notify('진단 파일을 내보냈습니다.');});
let desktopCloseApproved=false;
window.__srwDesktopRequestClose=()=>requestDesktopClose({
  busy:()=>campaignHost.detached()||Boolean(chartWindow&&campaignStatus?.saving)||projectWrites.busy||globalActionBusy||['QUEUED','WAIT_GAME_EXIT','RUNNING'].includes(emergencyJob?.state),
  allow:async()=>{await chartWindowWrite;return allowSwitch();},
  freeze:()=>{desktopCloseApproved=true;document.documentElement.inert=true;},
  onError:error=>notify(error.message,true)
});
window.addEventListener('beforeunload',event=>{if((campaignHost.detached()||dirty||battleEventHost?.busy||battleEventHost?.hasPendingInputs()||battleMapHost?.hasPendingCoordinates?.())&&!desktopCloseApproved){event.preventDefault();event.returnValue='';}});
try{boot=await (await fetch('/api/bootstrap')).json();updateCharacterCatalog();$('game-path').value=boot.settings.game_path;$('mod-path').value=boot.settings.mod_path;if(boot.game)connectionDisplay('game',boot.game);homeSaveRoster.connected(boot.game?.exe_exists?$('game-path').value:'');if(boot.mod)connectionDisplay('mod',boot.mod);$('comparison').textContent=boot.comparison;projectOptions(boot.projects);$('workspace-summary').textContent=`게임 ${boot.game?.mission_ready?'연결됨':'확인 필요'} · 모드 ${boot.mod?.catalog_ready?'연결됨':'선택'} · ${characterSummary()} · 저장 작업 ${boot.projects.length}개`;status();if(boot.log_warning)notify(boot.log_warning,true);}catch(error){notify('시작 정보를 읽지 못했습니다: '+error.message,true);}

if(boot&&referenceNames.status==='UNAVAILABLE')showNameStatus({...nameReload.state,phase:'UNAVAILABLE'});
watchResourcePreparation();
// Protagonist selection precedes chart entry; a preview project is not a choice.
if(boot?.game?.exe_exists)await refreshGameState().catch(error=>{$('game-trial-result').textContent='적용 상태를 확인하지 못했습니다: '+error.message;});
else $('game-trial-result').textContent='게임 폴더를 연결하면 적용 상태를 확인할 수 있습니다.';

if(chartWindow&&boot){
  $('mission-protagonist').value=chartWindow.hero;
  await campaignHost.open(chartWindow.project).catch(error=>notify(error.message,true));
}
