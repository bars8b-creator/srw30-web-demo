// Fixed chart labels only. Both the diagram and its key reuse the same SVG image.
const chartArt = new Map();
function chartImage(label, width, height, palette, path='') {
  const key=[label,width,height,palette,path].join('|');
  if(chartArt.has(key))return chartArt.get(key);
  const [top,base,rim,ink]=palette;
  const size=height<36||(path&&width>=140)?14:15;
  const shape='M5 1H'+(width-5)+'L'+(width-1)+' 5V'+(height-5)+'L'+(width-5)+' '+(height-1)+'H5L1 '+(height-5)+'V5Z';
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <linearGradient id="v" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${base}"/></linearGradient>
    <path d="${shape}" fill="url(#v)" stroke="${rim}" stroke-width="1.6"/>
    <path d="M6 4H${width-6}" stroke="white" opacity=".35"/>
    ${path?'<path transform="translate(9 '+(height/2-9)+')" d="'+path+'" fill="none" stroke="'+rim+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>':''}
    <text text-anchor="middle" x="${width/2+(path?11:0)}" y="${height/2+size*.34}" font-family="Malgun Gothic, Apple SD Gothic Neo, sans-serif" font-weight="bold" font-size="${size}" fill="${ink}" stroke="#090f22" stroke-width="1.6" paint-order="stroke">${label}</text></svg>`;
  const url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  chartArt.set(key,url);
  return url;
}
const tagColors={
  '신규':['#10776a','#03352e','#83ffcf','#effff7'],
  '복제':['#7946a7','#372253','#edbfff','#fff6ff'],
  '수정':['#a8540e','#532405','#ffd270','#fff5df'],
  '삭제대상':['#510e1b','#23030a','#ff4859','#ff7077']
};
function tagImage(label){
  return chartImage(label,label==='삭제대상'?92:54,24,tagColors[label]);
}
function chartButton(id,label,width,path='',height=40) {
  const button=$(id);
  if(button.dataset.chartArt===label)return;
  const colors=id==='create-mission'||id==='reset'?['#a93855','#4a1028','#ffce95','#fff8e1']:['#384e84','#121d40','#ded4a4','#fffdf3'];
  const image=document.createElement('img');
  image.alt='';image.draggable=false;image.width=width;image.height=height;
  image.src=chartImage(label,width,height,colors,path);
  button.setAttribute('aria-label',label==='＋'?'확대':label==='−'?'축소':label);
  button.dataset.chartArt=label;
  button.replaceChildren(image);
}
function cardTitle(node,badge){
  const title=String(node.title??'');
  return badge==='수정' ? title.replace(/\s+·\s*수정본\s*$/u,'')||title : title;
}
const typeIcons=Object.freeze({
  key:'M9 6a4 4 0 1 1-8 0a4 4 0 1 1 8 0M8 9l8 8m-4-4 2-2m1 5 2-2',
  side:'M9 17V10L3 4M3 9V4H8M9 10L15 4M10 4H15V9',
  ship:'M1 10H17L13 15H5ZM5 10V7H12V10M8 7V4H10M9 4V1M13 8L16 6',
  dlc:'M2 6L8 3L14 6L8 9ZM2 6V13L8 16V9M10 15L12 14M15 10V16M12 13H18',
  frontline:'M9 2L16 5V9L14 13L9 17L4 13L2 9V5ZM9 6V13',
  relic:'M1 6L9 2L17 6ZM4 9V13M9 9V13M14 9V13M2 16H16',
  combat:'M11 1L3 10H8L7 17L16 7H10Z',
  unknown:'M4 6V4L6 2H12L14 4V7L9 10V12M9 15V16'
});

function chartHeading(node,title){
  const type=missionTypeCode(node.category);
  const label=type==='key'?'KEY':type==='side'?'SIDE':missionTypeLabel(type);
  const key=type==='key';
  const width=key?76:Math.max(84,Array.from(label).length*14+48);
  const icon=typeIcons[type];
  const palette=key?['#94601b','#432605','#ffd378','#fff5ca']:['#38587f','#152b4b','#98c8fa','#ffffff'];
  const art=chartImage(label,width,22,palette,icon);
  const lines=cardLines(title,10,2);
  return `<image class="category-art" x="${-width/2}" y="-48" width="${width}" height="22" href="${art}" role="img" aria-label="${label}" pointer-events="none"/>`+
    lines.map((s,i)=>`<text class="mission-title" text-anchor="middle" x="0" y="${lines.length===1?-4:-11+i*17}">${esc(s.trim())}</text>`).join('');
}


function mountChartArt(){
  for(const key of document.querySelectorAll('.origin-legend b')){
    const label=key.textContent;
    const img=document.createElement('img');img.alt=label;img.src=tagImage(label);img.draggable=false;
    key.replaceWith(img);
  }
  chartButton('create-mission','미션 생성',108,'M9 2V16M2 9H16');
  chartButton('create-junction','분기점 추가',124,'M2 9H7L12 4H16M7 9L12 14H16M14 2L16 4L14 6M14 12L16 14L14 16');
  chartButton('remove-mission','선택 미션 제거',142,'M2 2H16V16H2ZM6 6L12 12M6 12L12 6');
  chartButton('toggle-settings','미션 설정',108,'M2 5H16M2 13H16M6 2V8M12 10V16');
  chartButton('reset','전체 차트 초기화',158,'M2 3V8H7M2 8A7 7 0 1 1 4 14');
  chartButton('chart-apply','차트 적용',108,'M2 9L7 14L16 4');
  chartButton('refresh-check','원작미션 비교',144,'M2 4H16L13 1M16 13H2L5 16',40);
  chartButton('back-to-missions','미션 선택',106,'M16 9H2L8 3M2 9L8 15',32);
  chartButton('zoom-out','−',34,'',30);chartButton('zoom-in','＋',34,'',30);
  chartButton('fit','전체 보기',86,'',30);chartButton('show-chart-help','안내 보기',86,'',30);
  chartButton('undo','실행 취소',86,'',30);chartButton('redo','다시 실행',86,'',30);
  chartButton('restore-mission','해당 미션 초기화',142,'',34);
}


import {mountChartToolbar} from './campaign-chart-toolbar.mjs';
import {startApplyProgress} from './apply-progress.mjs';
import {missionTypeCode,missionTypeLabel,showMissionOptionLabels} from './mission-type-labels.mjs';
import {readableCamera,restoreCamera,cameraPreference} from './campaign-camera.mjs';
import {gameLaunchView,gameLaunchMessage,chartApplyMessage} from './campaign-game-launch.mjs';
import {mountGameSavePicker,saveSessionMessage} from './campaign-game-saves.mjs';
import {formatProgressionObservation} from './progression-observation-view.mjs';
import {junctionLayouts,junctionMarkup} from './campaign-junctions.mjs';
import {mountJunctionEditor} from './campaign-junction-editor.mjs';
import {fixed,logicalMissionId,logicalOperation,logicalLayoutY,positions as basePositions,filterNodes,insertionAt,zoomCamera,fitCamera,installChartWheel,connectionOperation,newMissionPosition,timelineStages,timelinePendingStage,seriesLabel,cardLines,workChips,cardHeight,pathForkLayout,pathForkMarkup,activeTimelineSections,missionLinkRoute,chartViewData,endingGateLayout,endingGateMarkup,timelineStageLabel} from './campaign-view.mjs';
import {mountMissionDialogs,withRosterEdit} from './campaign-workspace.mjs';
import {mountMissionConditions} from './campaign-mission-conditions.mjs';
import {preserveNativeConditions} from './campaign-lifecycle-edits.mjs';
import {progressionEdgeBinding,progressionSummary} from './campaign-progression-contract.mjs';


import {renderClosableMessage,mountDismissibleNotices} from './notice_actions.mjs';
mountDismissibleNotices(document);
import {mountReleaseView} from './campaign-release-view.mjs';
let releaseView=null,workspaceDialogs=null,junctionEditor=null,missionConditions=null;
let gameStatus=null,gameStatusRequest=0,gameLaunching=false;
let gameApplySupport=null,gameApplySupportRequest=0;
let gameSavePicker=null;
const heroScopeNames={male:'엣지 전용',female:'아즈 전용',common:'공통 미션'};
let boot=window.campaignBoot,project=boot.project,selected=null,busy=false,plan=null,criteriaGeneration=0;
let seriesRequest=null,chartSeries=null;
// Presentation only: never introduce extra graph nodes, edges or persisted layout values.
let grouped=true,partSelection=null,groupedCamera=null;
const splitOffsets=new Map();
function partsOf(n){
  const order=n.group?.context_order;
  return Array.isArray(order)&&order.length>1?order:[];
}
const groupExceptions=new Set();
const groupKey=n=>JSON.stringify([n.logical_id??n.id,n.group.group_id,partsOf(n)]);
function isGrouped(n){
  return !partsOf(n).length || (groupExceptions.size&&groupExceptions.has(groupKey(n))?!grouped:grouped);
}
function groupControl(n,i){
  if(!partsOf(n).length)return '';
  const on=isGrouped(n),compact=(n.series_titles?.length??0)>1;
  const action=on?'묶음 보기':'다시 묶기';
  const label=action+' · '+cardTitle(n,missionBadge(project,n))+(on?'':' '+(i+1)+'/'+partsOf(n).length);
  return `<foreignObject class="part-toggle" x="${compact?-97:-60}" y="${compact?-76:38}" width="${compact?23:120}" height="${compact?23:28}">
    <label xmlns="http://www.w3.org/1999/xhtml" title="${on?'체크를 풀면 이 묶음만 분할됩니다':'이 미션의 모든 파트를 한 장으로 묶습니다'}" style="display:flex;align-items:center;justify-content:center;gap:6px;height:100%;color:#ffedb2;background:#162d4a;border:1px solid #7c9aba;border-radius:4px;font:bold 13px sans-serif;cursor:pointer">
    <input type="checkbox" aria-label="${esc(label)}" style="width:16px;height:16px;margin:0;accent-color:#bd3650;cursor:pointer" ${on?'checked':''}/>${compact?'':action}</label></foreignObject>`;
}
function syncGroupToggle(data){
  const all=$('group-missions');
  if(!groupExceptions.size){all.checked=grouped;all.indeterminate=false;return;}
  const nodes=data.nodes.filter(n=>partsOf(n).length);
  const count=nodes.filter(isGrouped).length;
  all.checked=count===nodes.length;
  all.indeterminate=count>0&&count<nodes.length;
}


function splitHeight(n){
  return cardHeight(n)+(isGrouped(n)?0:Math.max(0,partsOf(n).length-1)*(cardHeight(n)+14));
}
function makePositions(data){
  const result=basePositions(data);
  splitOffsets.clear();
  if(grouped&&!groupExceptions.size)return result;
  const columns=new Map();
  for(const n of data.nodes){
    const x=result[n.id].x;
    if(!columns.has(x))columns.set(x,[]);
    columns.get(x).push(n);
  }
  for(const column of columns.values()){
    let offset=0;
    column.sort((a,b)=>result[a.id].y-result[b.id].y);
    for(const n of column){
      splitOffsets.set(n.id,offset);
      result[n.id].y+=offset;
      offset+=splitHeight(n)-cardHeight(n);
    }
  }
  return result;
}
function visibleParts(list){
  const frames=[];
  for(const n of list){
    const p=coords[n.id];
    if(!p||p.x<=camera.x-140||p.x>=camera.x+camera.w+140)continue;
    const count=isGrouped(n)?1:partsOf(n).length||1;
    for(let i=0;i<count;i++){
      const y=p.y+i*(cardHeight(n)+14);
      if(y+cardHeight(n)-78>camera.y-22&&y<camera.y+camera.h+100)frames.push({n,i,y,count});
    }
  }
  return frames;
}
function currentPart(n){
  const order=partsOf(n);
  return !isGrouped(n)&&partSelection?.id===n.id&&order.includes(partSelection.part)?partSelection.part:order[0]??n.contexts[0];
}
function selectFrame(el){
  partSelection={id:el.dataset.id,part:el.dataset.part};
  select(el.dataset.id);
}


let coords=makePositions(viewData()),camera=matchMedia('(max-width:950px)').matches?{x:0,y:0,w:500,h:300}:{x:0,y:0,w:800,h:460},drag=null,parents=new Set();
let formOwner=null,formBase=null,pickerRevision=-1,pickerScroll=0,pickerSelected=selected;
const missionDrafts=new Map();
let pendingLink=null,initialFit=true,selectedJunction=null,conditionLink=null;
let cameraReady=false,cameraTimer=null,lastCameraPreference='',cameraViewportWidth=0;
const cameraKey='srw30.chart.camera.v1:'+project.project_id;
function saveCamera(){
  if(!cameraReady)return;
  const raw=JSON.stringify(cameraPreference(camera,$('canvas').clientWidth));
  if(raw===lastCameraPreference)return;
  lastCameraPreference=raw;try{localStorage.setItem(cameraKey,raw)}catch{}
}
function initializeCamera(){
  if(cameraReady)return;
  const rect=$('canvas').getBoundingClientRect();if(rect.width<=0||rect.height<=0)return;
  let saved;try{saved=JSON.parse(localStorage.getItem(cameraKey))}catch{}
  const restored=restoreCamera(saved,rect.width,rect.height),data=viewData();
  const first=data.nodes.find(n=>n.id===boot.anchors.start)||data.nodes.find(n=>n.role==='FIRST')||data.nodes[0];
  const anchor=coords[first?.id],near=anchor?data.nodes.filter(n=>coords[n.id]&&coords[n.id].x>=anchor.x&&coords[n.id].x<=anchor.x+360&&Math.abs(coords[n.id].y-anchor.y)<500).sort((a,b)=>Math.abs(coords[a.id].y-anchor.y)-Math.abs(coords[b.id].y-anchor.y)).slice(0,3):[];
  const bounds=near.length?{top:Math.min(...near.map(n=>coords[n.id].y-78)),bottom:Math.max(...near.map(n=>coords[n.id].y+splitHeight(n)-78))}:null;
  camera=restored??readableCamera(rect.width,rect.height,anchor,bounds);
  cameraReady=true;cameraViewportWidth=rect.width;initialFit=false;$('canvas').dataset.initialView=restored?'restored':'readable';draw();
}
const chartPending=()=>Boolean(boot.chart_draft?.pending);
let draftLoading=true;
const draftKey='srw-chart-draft:'+project.project_id;
function rememberChartDraft(){
  const id=boot.chart_draft?.id;
  try{if(id)sessionStorage.setItem(draftKey,id);else sessionStorage.removeItem(draftKey)}catch{}
  if(!window.campaignEmbedded||location.pathname!=='/srw30-web-demo/studio/chart.html')return;
  try{
    const url=new URL(location.href);
    if(id)url.searchParams.set('draft',id);else url.searchParams.delete('draft');
    if(url.href!==location.href)history.replaceState(history.state,'',url);
  }catch{}
}
function acceptChartView(next,anchor=true,rosterEdit=false){const oldSelected=selected?logical(selected):null,oldGate=anchor&&selectedJunction?junctionFor().find(g=>g.id===selectedJunction):null;boot=next;project=next.project;applyChartSeries();queueChartSeries();rememberChartDraft();if(rosterEdit){gameApplySupportRequest++;gameApplySupport=null;}else{criteriaGeneration++;if(!draftLoading)void refreshGameApplySupport();}coords=makePositions(viewData());if(oldGate){const now=junctionFor().find(g=>g.id===oldGate.id);if(now){camera.x+=now.x-oldGate.x;camera.y+=now.y-oldGate.y;}}if(selected&&!node(selected))selected=displayId(oldSelected);if(selected&&!node(selected))selected=null;select(selected,false,true);draw();if(!$('mission-selection-screen').hidden){pickerScroll=$('picker-list').scrollTop;renderPicker()}}
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const node=id=>viewData().nodes.find(n=>n.id===id),logical=id=>logicalMissionId(viewData(),id),displayId=id=>viewData().nodes.find(n=>n.id===id)?.id??viewData().nodes.find(n=>(n.logical_id??n.id)===id)?.id??id,label=id=>node(id)?.title??boot.nodes.find(n=>n.id===id)?.title??viewData().project.state.junctions?.[id]?.title??id;
import {missionBadge} from './mission-reference.mjs';
function viewData(){return chartViewData(boot,'edited')}
function junctionView(data,positions){
  const nodes=[...data.nodes],aliases={...positions},known=new Set(nodes.map(n=>n.id));
  for(const n of data.nodes){const id=n.logical_id??n.id;if(id!==n.id&&!known.has(id)&&positions[n.id]){known.add(id);nodes.push({...n,id});aliases[id]=positions[n.id]}}
  return {data:{...data,nodes},coords:aliases};
}
function junctionFor(){const v=junctionView(viewData(),coords);return junctionLayouts(v.data,v.coords)}
function endingUnverified(){return viewData().ending_binding!=='VERIFIED_NATIVE_CHAIN'}
function readOnly(){return Boolean(boot.chart_recovery)}
function notify(text){renderClosableMessage($('toast'),text);clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('toast').hidden=true,6500)}
async function api(path,data={}){if(boot.chart_recovery&&!['/api/campaign/view','/api/preview/state'].includes(path))throw Error('초안 폐기는 완료됐습니다. 정식 차트를 다시 불러온 뒤 편집하세요.');if(path==='/api/campaign/roster'&&boot.chart_draft){path='/api/campaign/draft-roster';data={...data,draft_id:boot.chart_draft.id,draft_revision:boot.chart_draft.revision}}if(window.campaignEmbedded&&(['/api/campaign/view','/api/campaign/draft-load'].includes(path)||path==='/api/campaign/draft-edit'&&!data.roster_response))data={...data,defer_series:true};const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Editor-Token':window.campaignToken},body:JSON.stringify({project_id:project.project_id,...data})});const result=await r.json();if(!r.ok)throw Error(result.error??'요청을 처리하지 못했습니다.');return result}
const seriesKey=p=>JSON.stringify([p.project_id,p.source_sha256,p.story_protagonist]);
function applyChartSeries(){
  if(!chartSeries||chartSeries.key!==seriesKey(project)||!boot.series_pending)return;
  for(const view of [boot,boot.original_timeline,boot.editable_timeline].filter(Boolean)){
    for(const node of [...view.nodes??[],...view.removed_nodes??[]]){
      const series=chartSeries.data[node.logical_id??node.id];if(series)node.series_titles=series;
    }
  }
}
function queueChartSeries(){
  if(!boot.series_pending)return;
  const key=seriesKey(project);
  if(seriesRequest===key||chartSeries?.key===key)return;
  const {source_sha256,story_protagonist}=project;
  seriesRequest=key;
  setTimeout(async()=>{
    try{
      if(seriesKey(project)!==key)return;
      const result=await api('/api/campaign/mission-series',{source_sha256,story_protagonist});
      if(seriesKey(project)!==key||result.source_sha256!==source_sha256||result.story_protagonist!==story_protagonist)return;
      chartSeries={key,data:result.series};applyChartSeries();draw();
      if(!$('mission-selection-screen').hidden)renderPicker();
      const selectedNode=node(selected),work=$('properties').querySelector('.mission-series');
      if(selectedNode&&work)work.textContent='참전작품: '+seriesLabel(selectedNode);
    }catch{}finally{if(seriesRequest===key)seriesRequest=null;}
  },0);
}
function hasNewMission(){
  const authored=project.state?.authoring,excluded=new Set(authored?.removed??[]);
  return Object.keys(authored?.created??{}).some(id=>!excluded.has(id));
}
function hasIndependentMission(){
  const authored=project.state?.authoring,removed=new Set(authored?.removed??[]);
  return Object.entries(authored?.created??{}).some(([id,row])=>!removed.has(id)&&Object.hasOwn(row,'independent'));
}
function gameApplyEligibility(support){
  if(!hasIndependentMission())return support;
  if(support?.available===false&&support.message)return support;
  if(chartPending())return {available:false,message:'독립 전투가 포함된 차트를 먼저 저장한 뒤 게임에 적용하세요.'};
  if(!support||support.available===true&&support.status==='INDEPENDENT_OWNED_READY')return support;
  return {available:false,message:'독립 전투의 게임 적용을 확인하지 못했습니다. 차트와 설치 연결을 다시 확인하세요.'};
}
function publishChartStatus(){
  if(!window.campaignEmbedded)return;
  const support=gameApplyEligibility(gameApplySupport);
  const proof=support?.registration_review;
  const registrationReview=support?.status==='INDEPENDENT_OWNED_READY' && !chartPending() &&
    proof?.project_id===project.project_id && proof.revision===project.revision ? proof : null;
  parent.postMessage({kind:'campaign-status',registrationReview,history_scope:'chart',history_owner:project.project_id,project_id:project.project_id,name:project.name,revision:project.revision,saving:busy,can_undo:!busy&&!readOnly()&&(workspaceDialogs?.historyStatus()?.can_undo??(!readOnly()&&project.undo.length>0)),can_redo:!busy&&!readOnly()&&(workspaceDialogs?.historyStatus()?.can_redo??(!readOnly()&&project.redo.length>0)),ready:!draftLoading&&!readOnly(),draft_id:boot.chart_draft?.id??null,draft_revision:boot.chart_draft?.revision??0,draft_pending:chartPending(),has_new_mission:hasNewMission(),game_apply_available:!readOnly()&&support?.available===true,game_apply_reason:window.campaignGameApply&&!support?.available?support?.message??'게임 적용 가능 여부를 확인 중입니다.':''},location.origin);
}
async function refreshGameApplySupport(){
  if(!window.campaignGameApply)return null;
  const request=++gameApplySupportRequest,draft=chartPending()?boot.chart_draft:null;
  const payload=draft?{revision:draft.base_revision,draft_id:draft.id,draft_revision:draft.revision}:{revision:project.revision};
  gameApplySupport=null;publishChartStatus();
  let result;
  try{result=await api('/api/campaign/game-apply-support',payload);}
  catch(error){result={available:false,message:error.message};}
  if(request!==gameApplySupportRequest)return null;
  gameApplySupport=result;publishChartStatus();return result;
}
async function refreshGameStatus(){
  if(!window.campaignGameApply)return true;
  let ok=true;const request=++gameStatusRequest;if(gameStatus)gameStatus={...gameStatus,can_launch:false};draw();
  try{const status=await api('/api/campaign/game-status');if(request===gameStatusRequest)gameStatus=status;}
  catch(error){ok=false;if(request===gameStatusRequest){gameStatus={can_launch:false};notify('게임 실행 상태를 확인하지 못했습니다.');}} 
  finally{if(request===gameStatusRequest)draw()}
  return ok;
}
async function launchGame(){
  if(gameLaunchView(window.campaignGameApply,gameStatus,busy,chartPending(),project.revision).disabled)return;
  busy=true;gameLaunching=true;draw();
  try{const result=await api('/api/campaign/game-launch',{revision:project.revision});if(await refreshGameStatus())notify(gameLaunchMessage(result)+(gameStatus?.save_session?' '+saveSessionMessage(gameStatus.save_session):''));}
  catch(error){notify(error.message);await refreshGameStatus();}
  finally{gameLaunching=false;busy=false;draw()}
}
async function chooseGameSave(){
  gameSavePicker??=mountGameSavePicker({api});
  return gameSavePicker.open({launch:false,freshIntermission:true});
}
async function reload(mergeGraph=false,{canonical=false,minimumRevision=null}={}){
  if(boot.chart_recovery){canonical=true;minimumRevision=Math.max(minimumRevision??0,boot.chart_recovery.minimum_revision);}
  rememberDraft();const source=boot,previous=project,d=source.chart_draft,wasBusy=busy,revision=project.revision,draftRevision=d?.revision,request=reload.request=(reload.request??0)+1;
  const useDraft=!canonical&&Boolean(d),next=useDraft?await api('/api/campaign/draft-load',{draft_id:d.id}):await api(window.campaignEmbedded?'/api/campaign/view':'/api/preview/state');
  if(request!==reload.request||boot!==source||project!==previous||project.revision!==revision||source.chart_draft?.revision!==draftRevision||busy!==wasBusy)return false;
  if(next.project?.project_id!==previous.project_id)return false;
  if(useDraft){if(next.chart_draft?.id!==d.id||next.chart_draft.revision<draftRevision)return false;}
  else if(next.chart_draft||!Number.isSafeInteger(next.project.revision)||next.project.revision<Math.max(revision,minimumRevision??revision,reload.canonicalUpdate&&reload.canonicalUpdate.project_id===previous.project_id?reload.canonicalUpdate.revision:0))return false;
  rememberDraft();if(mergeGraph)mergeRuleChanges(previous,next.project);acceptChartView(next);
  if(reload.canonicalUpdate&&reload.canonicalUpdate.project_id===project.project_id&&reload.canonicalUpdate.revision<=project.revision)reload.canonicalUpdate=null;
  try{await refreshGameStatus()}catch(error){notify('차트는 불러왔지만 상태 확인에 실패했습니다: '+error.message)}return true;
}
reload.flush=async()=>{
  const update=reload.canonicalUpdate;if(!update||update.project_id!==project.project_id)return;
  if(update.revision<=project.revision){reload.canonicalUpdate=null;return;}
  if(busy||chartPending())return;
  try{await reload(false,{canonical:true,minimumRevision:update.revision})}catch(error){notify(error.message)}
};
async function recoverChartDraft(){
  if(boot.chart_draft?.pending){rememberChartDraft();return;}
  let id=boot.chart_draft?.id;try{id??=sessionStorage.getItem(draftKey)}catch{return}
  if(!id)return;
  const source=boot,sourceProject=project,revision=project.revision,draftRevision=boot.chart_draft?.revision;
  const current=()=>boot===source&&project===sourceProject&&project.revision===revision&&source.chart_draft?.revision===draftRevision;
  busy=true;draw();
  try{let next=source.chart_draft?source:await api('/api/campaign/draft-load',{draft_id:id});
    if(!current()||next.project?.project_id!==sourceProject.project_id||next.chart_draft?.id!==id)return;
    if(!next.chart_draft.pending){const canonical=await api(window.campaignEmbedded?'/api/campaign/view':'/api/preview/state');
      if(!current()||canonical.project?.project_id!==sourceProject.project_id||canonical.chart_draft||!Number.isSafeInteger(canonical.project.revision)||canonical.project.revision<next.chart_draft.base_revision)return;
      if(canonical.project.revision>next.chart_draft.base_revision)next=canonical;
    }
    rememberDraft();acceptChartView(next);
  }catch(error){notify(error.message)}finally{busy=false;draw()}
}
async function applyChart(){
  if(busy||readOnly()||!chartPending())return;
  busy=true;pendingLink=null;conditionLink=null;drag=null;draw();
  try{const reuse=await commitChart();if(reuse){acceptChartView(reuse);void refreshGameStatus();}else await reload();
    notify('차트를 저장했습니다. 게임 반영은 우측 상단 ‘신규 미션 · 세이브 적용’에서 진행하세요.');
  }catch(error){notify(error.message)}finally{busy=false;draw()}
}
async function commitChart(){
  if(!chartPending())return;
  const d=boot.chart_draft,previous=boot;
  const result=await api('/api/campaign/chart-apply',{revision:d.base_revision,draft_id:d.id,draft_revision:d.revision});
  if(boot!==previous||result.project.project_id!==project.project_id)throw Error('다른 차트로 이동했습니다. 저장된 차트를 다시 열어 주세요.');
  const committed=result.project;
  const reuse=committed.source_sha256===project.source_sha256&&committed.story_protagonist===project.story_protagonist&&
    committed.revision===d.base_revision+1&&JSON.stringify(committed.state)===JSON.stringify(project.state);
  boot={...previous,project:committed,chart_draft:null};project=committed;rememberChartDraft();
  if(window.campaignEmbedded)parent.postMessage({kind:'campaign-applied',project_id:project.project_id,revision:project.revision},location.origin);
  if(!reuse)return null;
  if(boot.editable_timeline)boot.editable_timeline={...boot.editable_timeline,project:committed};
  if(boot.original_timeline)boot.original_timeline={...boot.original_timeline,project:{...committed,state:boot.original_timeline.project.state}};
  return boot;
}
async function loadGameApplyReview(){return import('/srw30-web-demo/studio/static/game-apply-review.mjs');}
async function applyReviewGameState(){return api('/api/game-status');}
async function applyChartToGame(review=null){
  if(busy||!window.campaignGameApply)throw Error('현재 차트의 게임 적용을 준비할 수 없습니다.');
  busy=true;pendingLink=null;conditionLink=null;drag=null;draw();
  let saved=false,preflight=false,gameOutput=null,applyRequested=false;
  let meter=null;
  try{
    const independent=hasIndependentMission(),owner=project.project_id,revision=project.revision;
    async function requireSupport(){
      const support=gameApplyEligibility(await refreshGameApplySupport());
      if(support?.available!==true)throw Error(support?.message||'게임 적용 가능 여부를 다시 확인하세요.');
      if(independent!==hasIndependentMission()||project.project_id!==owner||project.revision!==revision)
        throw Error('차트가 바뀌었습니다. 적용 전 검수를 다시 실행하세요.');
    }
    await requireSupport();
    if(independent&&(!review?.scope||!review.fingerprint))throw Error('독립 전투는 차트 적용 검토를 먼저 진행하세요.');
    const needsSlot=hasNewMission();
    const chosen=needsSlot?await chooseGameSave():{selection:null};if(!chosen)return {cancelled:true};
    if(needsSlot&&(!chosen.selection||chosen.selection.mode!=='intermission'||chosen.selection.replace))throw Error('덮어쓰지 않는 새 인터미션 슬롯을 선택하세요.');
    meter=startApplyProgress(api,window,{isCurrent:()=>project?.project_id===owner});
    await requireSupport();
    if(review){
      const {applySourceFingerprint,applyScopeKey}=await loadGameApplyReview();
      const fingerprint=applySourceFingerprint(await applyReviewGameState());
      const draft=boot.chart_draft;
      if(review.scope!==applyScopeKey({project_id:project.project_id,revision:project.revision,draft_id:draft?.id??null,draft_revision:draft?.revision??0})||
        review.fingerprint!==fingerprint)throw Error('게임 파일 또는 차트 상태가 바뀌었습니다. 적용 전 검수를 다시 실행하세요.');
    }
    if(independent&&(chartPending()||project.project_id!==owner||project.revision!==revision))
      throw Error('차트가 바뀌었습니다. 저장 후 적용 내역을 다시 확인하세요.');
    preflight=true;
    if(!independent)await commitChart();
    saved=true;
    if(needsSlot!==hasNewMission()||independent!==hasIndependentMission())throw Error('등록할 미션이 변경됐습니다. 적용 내역을 다시 확인하세요.');
    applyRequested=true;
    meter?.start();
    const result=await api('/api/campaign/game-apply',{revision:project.revision,...(meter?{progress_id:meter.id}:{}),...(chosen.selection?{selection:chosen.selection}:{}),
      ...(review?.autoImport?{auto_import:review.autoImport}:{})});
    if(review?.autoImport&&(result.import_status!=='VERIFIED'||result.registered?.length!==review.autoImport.documents.length))
      throw Error('모드 등록 결과를 확인할 수 없습니다. 다시 적용하기 전에 등록 상태를 확인하세요.');
    // Only a completed owned transaction may prepare a new slot. Recording a
    // decision can advance the saved chart by one revision in that transaction.
    if(independent&&(result?.game_output!=='APPLIED'||result.runtime!=='NOT_RUN'||
       typeof result.trial_id!=='string'||!result.trial_id.trim()||
       result.project?.project_id!==owner||![revision,revision+1].includes(result.project.revision)||
       project.project_id!==owner||project.revision!==revision||chartPending()))
      throw Error('독립 전투의 적용 결과를 확인하지 못해 세이브를 준비하지 않았습니다. 게임 적용 상태를 다시 확인하세요.');
    gameOutput=result.game_output;
    boot.project=result.project;project=result.project;
    const session=result.save_session;
    let warning=review?.autoImport?[result.registration_warning,'모드 등록 대조 완료 · '+result.registered.join(', ')].filter(Boolean).join(' '):'',slot={status:'SKIPPED'};
    if(chosen.selection){
      if(session?.status!=='READY'||session.target_slot!==chosen.selection.target_slot)
        throw Error('통합 적용 응답에 새 슬롯 확인 정보가 없습니다. 재시도 전에 적용 상태를 확인하세요.');
      slot={status:'READY',message:saveSessionMessage(session)};
    }
    const progressConfirmed=['APPLIED','UNCHANGED'].includes(gameOutput)&&result.project?.project_id===owner;
    if(progressConfirmed)meter?.verified();
    try{await reload()}catch(error){warning=[warning,'게임 적용 요청은 처리했지만 화면을 다시 불러오지 못했습니다: '+error.message].filter(Boolean).join(' ')}
    notify(warning||[chartApplyMessage(result),session?saveSessionMessage(session):''].filter(Boolean).join(' '));
    if(window.campaignEmbedded)parent.postMessage({kind:'campaign-applied',project_id:project.project_id,revision:project.revision},location.origin);
    meter?.end(progressConfirmed);
    return {applied:true,saved,preflight,game_output:gameOutput,revision:project.revision,warning,slot};
  }catch(error){
    meter?.end(false,error.message);
    notify(error.message);
    return {saved,preflight,apply_requested:applyRequested,game_output:gameOutput,error:error.message,slot:{status:'SKIPPED'}};
  }finally{busy=false;draw()}
}
async function saveChartAs(name){
  if(boot.chart_recovery)throw Error('정식 차트를 다시 불러온 뒤 저장하세요.');
  if(busy)throw Error('차트 작업이 진행 중입니다.');
  busy=true;draw();
  try{const d=chartPending()?boot.chart_draft:null;
    const result=await api('/api/campaign/save-as',{revision:d?.base_revision??project.revision,name,...(d?{draft_id:d.id,draft_revision:d.revision}:{})});
    return {project_id:result.project.project_id};}
  finally{busy=false;draw()}
}
window.addEventListener('message',async event=>{
  const data=event.data;
  if(window.campaignEmbedded&&event.source===parent&&event.origin===location.origin&&data?.kind==='campaign-refresh-apply-support'&&data.project_id===project.project_id){
    void refreshGameApplySupport();return;
  }
  if(!window.campaignEmbedded||event.source!==parent||event.origin!==location.origin||
      data?.kind!=='campaign-global-action'||data.project_id!==project.project_id||
      typeof data.request_id!=='string'||data.request_id.length>100)return;
  const reply={kind:'campaign-global-result',project_id:data.project_id,request_id:data.request_id};
  try{
    if(boot.chart_recovery)throw Error('정식 차트를 다시 불러온 뒤 편집하세요.');
    if(data.action==='game-apply')reply.result=await applyChartToGame(data.review);
    else if(data.action==='save-as')reply.result=await saveChartAs(data.name);
    else if(['undo','redo'].includes(data.action)){if(data.history_scope&&data.history_scope!=='chart'||data.history_owner&&data.history_owner!==project.project_id||data.history_revision!==undefined&&data.history_revision!==project.revision)throw Error('차트 대상이나 개정이 바뀌었습니다.');reply.result=workspaceDialogs?.runHistory(data.action)?{local:true}:await edit({kind:data.action});}
    else throw Error('지원하지 않는 차트 작업입니다.');
  }catch(error){reply.error=error.message;notify(error.message)}
  parent.postMessage(reply,location.origin);
});
async function discardChart(){
  if(busy||!boot.chart_draft&&!boot.chart_recovery)return;
  if(boot.chart_recovery){busy=true;draw();try{if(await reload(false,{canonical:true}))notify('적용된 차트로 돌아왔습니다.');else notify('정식 차트를 확인하지 못했습니다. 다시 불러오기를 눌러 주세요.');}catch(error){notify('초안 폐기는 완료됐습니다. 정식 차트 다시 불러오기: '+error.message)}finally{busy=false;draw()}return;}
  const source=boot,sourceProject=project,revision=project.revision,draft={...boot.chart_draft};
  if(chartPending()&&!confirm('차트에 아직 적용하지 않은 수정을 버릴까요?'))return;
  busy=true;pendingLink=null;conditionLink=null;drag=null;draw();
  try{await api('/api/campaign/draft-discard',{draft_id:draft.id,draft_revision:draft.revision});
    if(boot!==source||project!==sourceProject||project.revision!==revision||boot.chart_draft?.id!==draft.id||boot.chart_draft?.revision!==draft.revision)return;
    boot={...source,chart_draft:null,chart_recovery:{minimum_revision:revision}};rememberChartDraft();if(typeof missionConditions!=='undefined')missionConditions?.clear();missionDrafts.clear();formOwner=null;formBase=null;
    if(await reload(false,{canonical:true}))notify('적용된 차트로 돌아왔습니다.');else notify('초안 폐기는 완료됐지만 정식 차트를 확인하지 못했습니다. 다시 불러오기를 눌러 주세요.');
  }catch(error){notify(boot.chart_recovery?'초안 폐기는 완료됐습니다. 정식 차트 다시 불러오기: '+error.message:error.message)}finally{busy=false;draw()}
}
function mergeRuleChanges(previous,next){
  const before=previous.state.missions,after=next.state.missions;
  for(const id of new Set([...Object.keys(before),...Object.keys(after)])){
    const oldIds=before[id]?.prerequisites?.mission_ids??[],newIds=after[id]?.prerequisites?.mission_ids??[];
    const removed=new Set(oldIds.filter(mid=>!newIds.includes(mid))),added=newIds.filter(mid=>!oldIds.includes(mid));
    if(!removed.size&&!added.length)continue;
    const merge=ids=>[...new Set([...ids.filter(mid=>!removed.has(mid)),...added])].sort();
    const draft=missionDrafts.get(id);if(draft?.rule)draft.rule.ids=merge(draft.rule.ids);
    if(formOwner===id&&formBase){parents=new Set(merge([...parents]));formBase.ids=merge(formBase.ids);}
  }
}
function acceptSubmittedForm(operation,submitted){
  if(operation.kind==='reset'||operation.kind==='restore_original'){
    if(typeof missionConditions!=='undefined')missionConditions?.clear();
    missionDrafts.clear();formOwner=null;formBase=null;selected=null;selectedJunction=null;parents=new Set();
  }else if(operation.kind==='restore_mission'||operation.kind==='reset_selected_mission'){
    if(typeof missionConditions!=='undefined')missionConditions?.forget(operation.mission_id);
    missionDrafts.delete(operation.mission_id);
    if(formOwner===operation.mission_id){formOwner=null;formBase=null;}
  }else if(formOwner===operation.mission_id&&formBase){
    if(operation.kind==='set_metadata')for(const field of ['title','category'])if(field in operation.values)formBase[field]=submitted[field];
    if(operation.kind==='set_prerequisites'){formBase.mode=submitted.mode;formBase.ids=submitted.ids;}
  }
}
async function edit(operation){
  if(readOnly()){notify('차트 편집을 선택하면 수정할 수 있습니다.');return {ok:false,error:'READ_ONLY_VIEW'};}
  if(busy)return {ok:false,error:'저장 처리 중입니다.'};
  if(operation.kind==='insert_between')operation={...operation,y:logicalLayoutY(viewData(),operation.mission_id,operation.y)};
  operation=preserveNativeConditions(logicalOperation(viewData(),operation));
  const submitted=formValues(),known=new Set(boot.nodes.map(n=>n.id)),knownGates=new Set(Object.keys(project.state.junctions??{}));busy=true;pendingLink=null;conditionLink=null;draw();
  const rosterEdit=operation.kind==='set_roster';
  try{const d=boot.chart_draft,sourceProjectId=project.project_id,sourceView=boot,response=await api('/api/campaign/draft-edit',{revision:d?.base_revision??project.revision,draft_id:d?.id??null,draft_revision:d?.revision??0,operation,...(rosterEdit?{roster_response:true}:{})});
    if(boot!==sourceView||project.project_id!==sourceProjectId)throw Error('차트 문서가 바뀌어 이전 저장 응답을 화면에 반영하지 않았습니다.');
    const next=rosterEdit?withRosterEdit(sourceView,response,operation.mission_id):response;
    if(['connect','disconnect','disconnect_original','insert_between','remove_mission'].includes(operation.kind))mergeRuleChanges(project,next.project);acceptSubmittedForm(operation,submitted);acceptChartView(next,operation.kind!=='move_junction',rosterEdit);
    if(['create_mission','restore_removed_mission'].includes(operation.kind)){const added=boot.nodes.find(n=>!known.has(n.id));if(added){if(operation.kind==='create_mission'){$('search').value='';for(const type of document.querySelectorAll('[data-chart-type]'))if(type.dataset.chartType===missionTypeCode(added.category))type.checked=true;}select(displayId(added.id),true);}}
    if(operation.kind==='connect')select(displayId(operation.target));
    const addedJunction=Object.keys(project.state.junctions??{}).find(id=>!knownGates.has(id));if(addedJunction)selectJunction(addedJunction);
    const roster_context=rosterEdit?{project_id:sourceProjectId,next_project_id:next.project?.project_id,mission_id:operation.mission_id,from_draft_id:d?.id??null,to_draft_id:next.chart_draft?.id??null}:undefined;
    const roster_saved=rosterEdit?response.roster_saved:undefined;
    notify('임시 수정에 반영했습니다. 차트 적용을 누르면 확정됩니다.');return {ok:true,junction_id:addedJunction,...(roster_context?{roster_context,roster_saved}:{})};
  }catch(e){notify(e.message);return {ok:false,error:e.message};}finally{busy=false;draw();if(typeof reload==='function')void reload.flush?.();}
}
function shown(){return filterNodes(viewData(),{query:$('search').value,categories:[...document.querySelectorAll('[data-chart-type]:checked')].map(el=>el.dataset.chartType)})}
function formValues(){return {title:$('edit-title').value,category:$('edit-category').value,mode:$('rule-mode').value,ids:[...parents].sort(),search:$('parent-search').value}}
function rememberDraft(){
  if(readOnly()||!formOwner||!formBase)return;
  const value=formValues(),draft={search:value.search};
  for(const key of ['title','category'])if(value[key]!==formBase[key])draft[key]=value[key];
  if(value.mode!==formBase.mode||JSON.stringify(value.ids)!==JSON.stringify(formBase.ids))draft.rule={mode:value.mode,ids:value.ids};
  missionDrafts.set(formOwner,draft);
}
function select(id,focus=false,refresh=false){
  if(id&&!node(id))id=displayId(id);
  if(id)selectedJunction=null;
  if(!id){rememberDraft();selected=null;formOwner=null;formBase=null;parents=new Set();properties();return;}
  const owner=logical(id);
  if(selected===id&&formOwner===owner&&!refresh){if(focus)focusSelected();draw();return;}
  rememberDraft();selected=id;const rule=viewData().project.state.missions[owner]?.prerequisites;
  parents=new Set(rule?.mission_ids??[]);$('rule-mode').value=rule?.mode??'all';$('parent-search').value='';properties();
  formBase=formValues();formOwner=owner;const draft=readOnly()?null:missionDrafts.get(owner);
  if(draft){if('title' in draft)$('edit-title').value=draft.title;if('category' in draft)$('edit-category').value=draft.category;
    if(draft.rule){const preserved=new Set(rule?.mission_ids??[]);parents=new Set(draft.rule.ids.filter(mid=>boot.nodes.some(n=>n.id===mid)||preserved.has(mid)));$('rule-mode').value=draft.rule.mode;}$('parent-search').value=draft.search;}
  renderParents();if(focus)focusSelected();draw();
}
function focusSelected(){const p=coords[selected];if(!p)return;const rect=$('canvas').getBoundingClientRect(),w=Math.max(matchMedia('(max-width:950px)').matches?500:750,(splitHeight(node(selected))+60)*Math.max(1,rect.width)/Math.max(1,rect.height)),h=w*Math.max(1,rect.height)/Math.max(1,rect.width);camera={x:p.x-w/2,y:p.y+(splitHeight(node(selected))-156)/2-h/2,w,h};draw()}
function draw(){
  const focusedPort=document.activeElement?.dataset?.portId,focusedKind=document.activeElement?.dataset?.portKind;
  const data=viewData(),readonly=readOnly(),list=shown(),stages=timelineStages(data),plotted=list,visible=new Set(plotted.map(n=>n.id));
  const listScroll=$('mission-list').scrollTop;
  $('mission-list').innerHTML=list.map(n=>`<button class="mission-row ${n.id===selected?'active':''}" data-select="${esc(n.id)}">${esc(n.title)}<small>${missionTypeLabel(n.category)} · ${n.group?'▣ 묶음 미션':n.contexts.length?'◇ 단일 미션':'문맥 확인 대기'}${n.locked?' · 잠금':''}${n.edited?' · 편집됨':''}${stages[n.id]===undefined?' · 조건부 미션':''}</small></button>`).join('');
  $('mission-list').scrollTop=listScroll;
  const screen=visibleParts(plotted);syncGroupToggle(data);
  $('list-count').textContent=`목록 ${new Set(list.map(n=>n.logical_id??n.id)).size} / ${data.coverage.logical_missions}개 · 경로별 표시 ${list.length}개 · 화면 ${screen.length}개`;
  $('canvas').setAttribute('viewBox',`${camera.x} ${camera.y} ${camera.w} ${camera.h}`);const percent=$('canvas').clientWidth/camera.w*100;$('zoom').textContent=(percent<10?percent.toFixed(1):Math.round(percent))+'%';
  if(cameraReady){clearTimeout(cameraTimer);cameraTimer=setTimeout(saveCamera,120);}
  const edges=[...data.edited_edges,...(data.timeline_edges??[])];
  $('links').innerHTML=edges.filter(e=>visible.has(e.source)&&visible.has(e.target)&&coords[e.source]&&coords[e.target]).map(e=>{
    const route=missionLinkRoute(e.source,e.target,coords,plotted),binding=e.native_seed?progressionEdgeBinding(data,e):null;
    const attrs=e.native_seed?`data-native-edge-source="${esc(e.source)}" data-native-edge-target="${esc(e.target)}"`:`data-edge-source="${esc(e.source)}" data-edge-target="${esc(e.target)}"`;
    return `<path class="edge ${e.native_seed?'native '+binding.kind:''} ${e.close?'close':''}" ${attrs} d="${route.d}"><title>${esc(e.native_seed?binding.kind==='condition'?'공개 조건 편집':'경로 관계 · 미션 조건 열기':'선행 조건 편집')}</title></path><text class="edge-label" x="${route.labelX}" y="${route.labelY}">${esc(e.close?'폐쇄 참조':binding?binding.label:e.mode==='any'?'하나 이상':'모두')}</text>`}).join('');
  $('links').insertAdjacentHTML('beforeend',pathForkLayout(viewData(),coords,visible).map(pathForkMarkup).join(''));
  const endingGate=endingGateLayout(data,coords,visible);if(endingGate)$('links').insertAdjacentHTML('beforeend',endingGateMarkup(endingGate));
  drawStageGuides(stages,plotted);
  $('cards').innerHTML=screen.map(({n,i,y,count})=>{const badge=missionBadge(project,n),displayTitle=cardTitle(n,badge),pending=badge==='삭제대상',p=coords[n.id],detail=stages[n.id]===undefined?'조건부 미션':n.created?(pending?'빈 미션':heroScopeNames[project.state.authoring?.created?.[n.logical_id??n.id]?.hero_scope]??''):n.timeline_route&&stages[n.id]===0?`1화 · ${esc(n.timeline_route)}`:n.role==='FIRST'?'1화 · 고정':n.role==='LAST'?(endingUnverified()?'기준 끝점 · 엔딩 확인 중':'진엔딩 마지막화 · 고정'):n.timeline_ending_role==='prelude'?'추가 선행 참조 · 시기 별도':n.timeline_ending_role==='base'?'본편 엔딩 · 경로별':n.timeline_ending_role==='chapter'?'진엔딩 연속 미션':n.timeline_occurrence_label?esc(n.timeline_occurrence_label):n.timeline_timing_pending?'조건부 미션':n.timeline_requirement_label?esc(n.timeline_requirement_label):n.timeline_choice_group?'조건부 동시 선택':'';const kind=count>1?'분할 미션('+(i+1)+'/'+count+')':n.group?'▣ 묶음 미션':'◇ 단일 미션';return `<g class="node ${pending?'empty-mission':''} ${n.id===selected&&(count===1||currentPart(n)===partsOf(n)[i])?'selected':''} ${n.locked?'locked':''}" data-id="${esc(n.id)}" data-index="${i}" data-part="${esc(partsOf(n)[i]??n.contexts?.[0])}" role="button" tabindex="0" aria-label="${esc(displayTitle)} ${kind} ${badge} 선택" transform="translate(${p.x} ${y})"><rect x="-100" y="-78" width="200" height="${cardHeight(n)}" rx="2"/><rect class="ribbon" x="-98" y="-76" width="196" height="25"/><text x="0" y="-59" text-anchor="middle" class="kind">${badge&&!pending?'<tspan x="'+(partsOf(n).length&&n.series_titles?.length>1?-19:-30)+'">'+kind+'</tspan>':kind}</text>${chartHeading(n,displayTitle)}${workChips(n,{top:12})}${groupControl(n,i)}${badge?'<g class="origin-tag '+(pending?'pending':badge==='복제'?'copy':badge==='수정'?'changed':'new')+'" transform="'+(pending?'translate(0 16) rotate(-11)':'translate(66 -64)')+'"><image x="'+(pending?-46:-27)+'" y="-12" width="'+(pending?92:54)+'" height="24" href="'+tagImage(badge)+'" role="img" aria-label="'+badge+'"/></g>':''}<text x="0" y="${cardHeight(n)-85}" text-anchor="middle" class="minor">${[detail,n.locked?'잠금':'',n.timing?(n.timing.initial_count===0?'긴급 전환: 즉시':`긴급 전환: ${n.timing.initial_count}회`):''].filter(Boolean).join(' · ')}</text><title>${esc(displayTitle+'\n참전작품: '+seriesLabel(n))}</title></g>`}).join('');
  $('chart-note').textContent='X: 진행 단계 · Y: 같은 단계의 선택지. 빈 공간을 끌어 차트를 이동할 수 있습니다.';
  $('scope-summary').textContent=`미션 ${data.coverage.logical_missions}개${data.nodes.length>data.coverage.logical_missions?' · 경로별 표시 '+data.nodes.length+'개':''} · 화면 ${screen.length}개`;$('unlinked-toggle').hidden=true;$('unlinked-list').hidden=true;
  $('coverage').textContent=`미션 ${boot.coverage.logical_missions}개`;
  $('hero').textContent=project.story_protagonist==='male'?'엣지 · 현재 프로젝트':'아즈 · 현재 프로젝트';
  $('save-state').textContent=(boot.chart_recovery?'초안 폐기 완료 · 정식 차트 재조회 필요':busy?'차트 처리 중':chartPending()?'차트 적용 대기':'차트 적용됨')+` · 개정 ${project.revision} · 실행 취소 ${project.undo.length} / 다시 실행 ${project.redo.length}`;

  $('chart-apply').disabled=busy||readonly||!chartPending();$('chart-discard').disabled=busy||!boot.chart_draft&&!boot.chart_recovery;chartButton('chart-discard',boot.chart_recovery?'정식 차트 다시 불러오기':'미적용 수정 버리기',boot.chart_recovery?203:174,'M3 3L15 15M3 15L15 3');$('reset').disabled=busy||readonly;$('refresh-check').disabled=busy||readonly||chartPending();
  $('undo').disabled=busy||readonly||!project.undo.length;$('redo').disabled=busy||readonly||!project.redo.length;

  $('save-rule').disabled=busy||!selected||logical(selected)===boot.anchors.start||readonly;
  $('open-parent-picker').disabled=$('save-rule').disabled;$('apply-metadata').disabled=busy||!selected||readonly;$('restore-mission').disabled=busy||!selected||readonly;$('intermission-tab').disabled=busy||readonly||!selected;$('open-roster-editor').disabled=busy||readonly||!selected;
  for(const id of ['edit-title','edit-category','rule-mode','parent-search'])$(id).disabled=readonly;
  $('empty-chart').hidden=!!list.length;$('empty-chart').textContent=$('search').value.trim()?'검색 결과가 없습니다.':'표시할 미션 유형을 선택하세요.';
  $('unlinked-toggle').textContent=`연결 미확인 문맥 ${boot.coverage.unlinked_contexts}개 보기`;
  if(!readonly)for(const group of $('cards').children){if(group.dataset.index!=='0')continue;const id=group.dataset.id,n=node(id);group.insertAdjacentHTML('beforeend',
    (logical(id)===boot.anchors.start?'':`<circle class="port input" cx="-100" cy="0" r="10" data-port-id="${esc(id)}" data-port-kind="in" role="button" tabindex="0" aria-label="${esc(n.title)}로 선 연결 (${esc(id)})"><title>연결 도착</title></circle>`)+
    (logical(id)===boot.anchors.terminal?'':`<circle class="port output" cx="100" cy="0" r="10" data-port-id="${esc(id)}" data-port-kind="out" role="button" tabindex="0" aria-label="${esc(n.title)}에서 선 연결 (${esc(id)})"><title>연결 출발</title></circle>`));}
  const visibleCoords=Object.fromEntries(Object.entries(coords).filter(([id])=>visible.has(id))),junctions=junctionView(data,visibleCoords);$('junctions').innerHTML=list.length?junctionMarkup(junctions.data,junctions.coords,selectedJunction,readonly):'';
  if(pendingLink?.junction){const a=junctionFor().find(g=>g.id===pendingLink.junction),b=pendingLink.point;if(a)$('links').insertAdjacentHTML('beforeend',`<path class="draft-edge" d="M${a.x+42},${a.y}L${b.x},${b.y}"/>`);}
  if(pendingLink&&coords[pendingLink.source]){const a=coords[pendingLink.source],b=pendingLink.point;$('links').insertAdjacentHTML('beforeend',`<path class="draft-edge" d="M${a.x+100},${a.y}L${b.x},${b.y}"/>`);}
  if(focusedPort)[...$('cards').querySelectorAll('[data-port-id]')].find(port=>port.dataset.portId===focusedPort&&port.dataset.portKind===focusedKind)?.focus({preventScroll:true});
  $('link-status').textContent=conditionLink?'조건으로 사용할 미션의 오른쪽 점 선택 · Esc 취소':readonly?'읽기 전용 · 편집본을 선택하면 수정할 수 있습니다.':pendingLink?.junction?'분기점 → 연결할 미션의 왼쪽 점 선택 · Esc 취소':pendingLink?`${label(pendingLink.source)} → 연결할 미션의 왼쪽 점을 선택 · Esc 취소`:'오른쪽 점 → 왼쪽 점으로 연결 · Esc 취소';
  const missionButton=$('open-mission');if(missionButton)missionButton.disabled=busy||chartPending()||!node(selected)?.contexts.length||!window.campaignEmbedded;
  $('toggle-settings').disabled=busy||!node(selected);$('create-junction').disabled=busy||readonly;$('create-mission').disabled=busy||readonly;$('remove-mission').disabled=busy||readonly||!node(selected)?.removable;
  const removed=data.removed_nodes??[];$('removed-tray').hidden=!removed.length;$('removed-count').textContent=`제거한 미션 ${removed.length}개`;
  $('removed-list').innerHTML=removed.map(n=>`<button data-restore-removed="${esc(n.id)}" ${busy?'disabled':''}>${esc(n.title)} · 다시 넣기</button>`).join('');
  publishChartStatus();
}
function drawStageGuides(stages,plotted){
  const end=stages[boot.anchors.terminal],pending=timelinePendingStage(viewData()),forkTitles=new Map();
  const sections=activeTimelineSections(viewData()),sectionStarts=new Map();
  const entry=viewData().timeline_entry;
  if(entry?.connected){sectionStarts.set(stages[entry.members[0]],entry);forkTitles.set(stages[entry.members[0]],'초반 → 중반 진입');}
  for(const section of sections){
    sectionStarts.set(stages[section.members[0]],section);
    section.members.forEach((id,index)=>forkTitles.set(stages[id],index===0?'중반 분기':'선행 클리어 조건'));
  }
  for(const cohort of viewData().timeline_cohorts??[]){
    if(!cohort.members.length)continue;
    sectionStarts.set(stages[cohort.members[0]],{...cohort,label:cohort.label??'케레스 이후 동시 선택',description:cohort.description??'미클리어·폐쇄 조건이 맞는 경우의 동시 선택'});
    for(const id of cohort.members)forkTitles.set(stages[id],'조건부 동시 선택');
  }
  for(const fork of pathForkLayout(viewData(),coords)){
    forkTitles.set(stages[fork.source],'후반 · 분기 진입');
    forkTitles.set(stages[fork.source]+1,fork.label);
    fork.branches.forEach(b=>forkTitles.set(stages[b.target],'분기별 후속 미션'));
  }
  const ending=viewData().timeline_ending,endingGate=endingGateLayout(viewData(),coords);
  if(ending&&endingGate){
    ending.finales.forEach(id=>forkTitles.set(stages[id],'본편 엔딩 · 경로별'));
    forkTitles.set(stages[ending.finales[0]]+1,'본편 종결 조건');
    forkTitles.set(stages[ending.finales[0]]+2,'진엔딩 진입 조건');
    ending.chain.forEach((id,i)=>{if(id!==boot.anchors.terminal)forkTitles.set(stages[id],`진엔딩 연속 ${i+1}/6`)});
    sectionStarts.set(stages[ending.chain[0]],{...ending,members:ending.chain,description:'원본 클리어 조건으로 이어지는 여섯 미션 · 두 번 눌러 확대'});
  }
  const columns=new Set([...Object.values(stages),pending,...forkTitles.keys()]),bottom=Math.max(450,...plotted.map(n=>coords[n.id].y+splitHeight(n)-56));
  const guideScale=camera.w/Math.max(1,$('canvas').clientWidth),guideTitleY=camera.y+27*guideScale,guideLineY=camera.y+42*guideScale;
  $('stage-guides').innerHTML=[...columns].sort((a,b)=>a-b).map(stage=>{
    const x=stage===end&&coords[boot.anchors.terminal]?coords[boot.anchors.terminal].x:120+stage*320,title=stage===end?(endingUnverified()?'엔딩 연결 확인 중':'진엔딩 마지막화'):stage===pending?'조건부 미션':timelineStageLabel(viewData(),stages,stage,forkTitles.get(stage)??(stage===0?'1화':`${stage+1}단계 · 동시 선택`));
    const section=sectionStarts.get(stage);
    return `<g class="stage-guide ${stage===pending?'waiting':''}" ${section?`data-section="${esc(section.id)}" role="img" aria-label="${esc(section.label??'중반 진행 연결')}"`:''}><line x1="${x}" y1="${guideLineY}" x2="${x}" y2="${bottom}"/><text x="${x}" y="${guideTitleY}" text-anchor="middle">${title}</text>${section?`<title>${esc(section.description??(section.connected?'원본 조건을 확인한 초반 → 중반 진입':'앞 구간과의 진입 연결은 확인 중'))} · 두 번 눌러 확대</title>`:''}</g>`;
  }).join('');
}
function selectJunction(id){rememberDraft();selectedJunction=id;selected=null;formOwner=null;formBase=null;parents=new Set();properties();draw();}
function junctionProperties(){
  const row=viewData().project.state.junctions[selectedJunction];$('mission-settings').hidden=true;$('selection-empty').hidden=true;$('junction-settings').hidden=false;$('selection-heading-label').textContent='선택한 분기점';
  $('junction-settings').innerHTML=`<h3>${esc(row.title)}</h3><p>${({choice:'하나 선택',automatic:'조건으로 자동 결정',parallel:'동시 진행',all:'모두 완료 후 합류',any:'하나 이상 완료 후 합류'})[row.kind]}</p><p>들어오는 미션 ${row.inputs.length}개 · 나가는 경로 ${row.paths.length}개</p><button id="edit-junction" ${readOnly()?'disabled':''}>분기·경로 조건 수정</button><button id="remove-junction" ${readOnly()?'disabled':''}>분기점 제거</button><p class="small">${window.campaignGameApply?'지원되는 조건은 차트 적용 시 게임 파일에도 반영합니다. 미지원 조건이 포함되면 전체 적용을 보류합니다.':'차트 적용으로 확정됩니다. 이 실행 모드에서는 게임 파일을 변경하지 않습니다.'}</p>`;
  $('edit-junction').onclick=()=>junctionEditor.open(selectedJunction);
  $('remove-junction').onclick=()=>{edit({kind:'remove_junction',junction_id:selectedJunction}).then(r=>{if(r.ok)selectJunction(null)})};
}
function properties(){$('toggle-settings').disabled=busy||!node(selected);workspaceDialogs?.renderTemplateEditor?.();if(!boot.chart_recovery&&typeof missionConditions!=='undefined')missionConditions?.sync();if(typeof selectedJunction!=='undefined'&&selectedJunction&&viewData().project.state.junctions?.[selectedJunction]){junctionProperties();return;}$('junction-settings').hidden=true;const n=node(selected);$('mission-settings').hidden=!n;$('selection-empty').hidden=!!n;$('selection-heading-label').textContent=n?'선택한 미션':'미션을 선택하세요';if(!n){$('properties').innerHTML='';return;}
  const rule=viewData().project.state.missions[logical(selected)]?.prerequisites;
  const scopeLabel=heroScopeNames[project.state.authoring?.created?.[n.logical_id??n.id]?.hero_scope];
  $('properties').innerHTML=`<h3>${esc(n.title)}</h3>${scopeLabel?'<span class="pill">'+scopeLabel+'</span>':''}<span class="pill">${missionTypeLabel(n.category)}</span>${n.category_detail?`<span class="pill">${esc(n.category_detail)}</span>`:''}<span class="pill">${n.group?'묶음 미션':'단일 미션'}</span>${n.locked?'<span class="pill">이동 잠금</span>':''}${n.role==='FIRST'?'<span class="pill">1화 고정</span>':n.role==='LAST'&&!endingUnverified()?'<span class="pill">진엔딩 마지막화 고정</span>':''}<p class="small">원본 공개 조건 ${n.condition_counts[0]}개 · 폐쇄 조건 ${n.condition_counts[1]}개</p><button id="open-mission">미션편집</button><button id="open-intermission">이 미션 인터미션</button>`;
  if(n.timing){const note=document.createElement('p');note.className='small';note.textContent=n.timing.initial_count===0?'원본 조건: 공개 즉시 긴급 선택 대상입니다.':`원본 조건: 공개 후 다른 대상 미션 ${n.timing.initial_count}회 완료 시 긴급 선택 대상으로 전환됩니다. 그 전에 먼저 선택할 수 있으며, 함내 미션 완료는 횟수에서 제외됩니다.`;$('properties').prepend(note);}
  const ending=viewData().timeline_ending;
  if(ending&&n.timeline_ending_role){const note=document.createElement('p');note.className='small';const index=ending.chain.indexOf(n.id);note.textContent=n.timeline_ending_role==='prelude'?'진엔딩 진입에 필요한 사전 완료 조건입니다. 이 카드의 발생 시기는 별도 원본 조건에 따릅니다.':index===0?'진입 조건: 본편 엔딩 중 하나와 열린 문을 모두 완료.':index>0?`${label(ending.chain[index-1])} 클리어 후 이어집니다.`:'선택한 칼레움 경로에 이어지는 본편 엔딩입니다.';$('properties').prepend(note);}
  const works=document.createElement('p');works.className='mission-series';works.textContent='참전작품: '+seriesLabel(n);$('properties').querySelector('h3').after(works);
  $('open-mission').disabled=busy||chartPending()||!n.contexts.length||!window.campaignEmbedded;$('open-mission').onclick=()=>{if(!busy&&!chartPending()&&n.contexts.length)parent.postMessage({kind:n.created?'campaign-open-generated-story':'campaign-open-mission',project_id:project.project_id,mission_id:n.created?n.logical_id??n.id:currentPart(n),logical_id:n.logical_id??n.id,edited:missionBadge(project,n)==='수정'},location.origin)};
  $('open-intermission').disabled=readOnly();$('open-intermission').onclick=()=>{if(!readOnly())workspaceDialogs.openRoster()};$('mission-title').textContent=n.title;$('edit-title').value=n.title;
  $('edit-category').value=['key','side','ship','dlc'].includes(n.category)?n.category:'unknown';
  $('intermission-rule').textContent=progressionSummary(viewData(),logical(selected));
  $('restore-mission').textContent='해당 미션 초기화';
  if(n.needs_connection){const info=document.createElement('p');info.className='pending-connection';info.textContent='연결 검토 필요 · 사용자가 다시 잇거나 선행 설정을 확인해 저장하세요.';$('properties').prepend(info);}
}
function renderParents(){
  const values=[...parents].map(label);$('parent-summary').textContent=values.length?`${$('rule-mode').value==='all'?'모두':'하나 이상'} 클리어 · ${values.length}개: ${values.slice(0,3).join(', ')}${values.length>3?' 외 '+(values.length-3)+'개':''}`:'원본 조건 유지 · 편집한 선행 없음';
  $('open-parent-picker').textContent=`해금조건 설정${values.length?' ('+values.length+')':''}`;
}
function show(part){
  $('chart-toolbar-toggle').hidden=part!=='chart'&&part!=='release';const reviewing=part==='release';$('release-panel').hidden=!reviewing;$('release-detail').hidden=!reviewing;$('release-edit-return').hidden=!reviewing;$('release-open').hidden=true;$('properties').hidden=reviewing;document.body.classList.toggle('release-mode',reviewing);releaseView?.setVisible(reviewing);
$('chart-panel').hidden=part!=='chart';$('intermission-panel').hidden=part!=='intermission';$('update-panel').hidden=part!=='update';$('panel-title').textContent=part==='chart'?'◇ 시나리오 차트':part==='intermission'?'◇ 인터미션':part==='release'?'◇ 원본 분기 조건 검토':'◇ 새 근거 연결';$('intermission-tab').classList.toggle('active',part==='intermission')}
const workspaceControls=['intermission-tab','refresh-check','reset'];
function renderPicker(){
  const route=$('picker-route').value;
  const rows=filterNodes(boot,{query:$('picker-search').value,category:$('picker-category').value,status:'all'}).filter(n=>!route||n.routes.includes(route));
  $('picker-count').textContent=`${rows.length} / ${boot.coverage.logical_missions}개 미션 · ${project.name}`;
  $('picker-list').innerHTML=rows.length?rows.map(n=>`<button class="selection-row ${n.id===pickerSelected?'active':''}" data-picker-id="${esc(n.id)}"><span><strong>${esc(n.title)}</strong><small>${missionTypeLabel(n.category)} · ${n.group?'▣ 묶음 미션':n.contexts.length?'단일 미션':'문맥 연결 대기'}${n.routes.length?' · '+esc(n.routes.join(' / ')):''}</small><small>${esc(n.id)}</small></span><span class="selection-action">설정 열기 →</span></button>`).join(''):'<p class="selection-empty">검색 결과가 없습니다. 검색어나 분류·루트를 바꿔보세요.</p>';
  pickerRevision=project.revision;$('picker-list').scrollTop=pickerScroll;
}
function enterPicker(){
  rememberDraft();document.querySelector('main').hidden=true;$('mission-selection-screen').hidden=false;$('back-to-missions').hidden=true;
  for(const id of workspaceControls)$(id).hidden=true;
  if(pickerRevision!==project.revision)renderPicker();$('picker-list').scrollTop=pickerScroll;$('open-campaign-chart').focus();
}
function enterWorkspace(part='chart',id=null){
  if(id&&busy){notify('저장이 끝나면 다른 미션을 열 수 있습니다.');return;}
  pickerScroll=$('picker-list').scrollTop;$('mission-selection-screen').hidden=true;document.querySelector('main').hidden=false;$('back-to-missions').hidden=false;
  for(const control of workspaceControls)$(control).hidden=false;
  panels.resize();if(id)select(id,part==='chart');show(part);draw();if(initialFit)initializeCamera();$('back-to-missions').focus();
}
$('back-to-missions').onclick=enterPicker;$('open-campaign-chart').onclick=()=>enterWorkspace();
$('picker-category').innerHTML=$('category').innerHTML;
for(const route of [...new Set(boot.nodes.flatMap(n=>n.routes))].sort())$('picker-route').add(new Option(route,route));
for(const id of ['picker-search','picker-category','picker-route'])$(id).addEventListener(id==='picker-search'?'input':'change',()=>{pickerScroll=0;renderPicker()});
$('picker-list').onclick=event=>{const button=event.target.closest('[data-picker-id]');if(!button||busy)return;pickerSelected=button.dataset.pickerId;for(const row of $('picker-list').querySelectorAll('[data-picker-id]'))row.classList.toggle('active',row===button);enterWorkspace('intermission',pickerSelected)};
function point(event){const p=$('canvas').createSVGPoint();p.x=event.clientX;p.y=event.clientY;return p.matrixTransform($('canvas').getScreenCTM().inverse())}
function armLink(id){if(busy||readOnly())return;const p=coords[id];pendingLink={source:id,point:{x:p.x+100,y:p.y},moved:false};drag=null;draw();}
function finishLink(id){if(!pendingLink)return;if(pendingLink.junction){const jid=pendingLink.junction;pendingLink=null;edit({kind:'connect_junction',junction_id:jid,mission_id:id,direction:'out'});return;}try{const operation=connectionOperation(viewData(),pendingLink.source,id);pendingLink=null;edit(operation);}catch(error){pendingLink=null;notify(error.message);draw();}}
$('canvas').onpointerdown=event=>{if(busy||event.target.closest('.part-toggle'))return;const target=event.target.closest('[data-id]'),edge=event.target.closest('[data-edge-source]');
  const nativeEdge=event.target.closest('[data-native-edge-target]');if(nativeEdge){const binding=progressionEdgeBinding(viewData(),{source:nativeEdge.dataset.nativeEdgeSource,target:nativeEdge.dataset.nativeEdgeTarget});select(nativeEdge.dataset.nativeEdgeTarget);workspaceDialogs.openParents();missionConditions?.focusConditions(binding.conditionIds);draw();return;}
  const conditionEdge=event.target.closest('[data-junction-condition-id]');
  if(conditionEdge){if(readOnly())return;const row=structuredClone(project.state.junctions[conditionEdge.dataset.junctionConditionId]);const path=row.paths.find(p=>p.target===conditionEdge.dataset.junctionPathTarget);path.condition.mission_ids=path.condition.mission_ids.filter(mid=>mid!==conditionEdge.dataset.junctionConditionSource);edit({kind:'set_junction',junction_id:conditionEdge.dataset.junctionConditionId,values:{title:row.title,kind:row.kind,inputs:row.inputs,paths:row.paths}});return;}
  const jp=event.target.closest('[data-junction-port-id]'),je=event.target.closest('[data-junction-edge-id]'),jn=event.target.closest('[data-junction-id]');
  if(jp){if(readOnly())return;event.preventDefault();if(jp.dataset.junctionPortKind==='in'&&pendingLink?.source){const source=pendingLink.source;pendingLink=null;edit({kind:'connect_junction',junction_id:jp.dataset.junctionPortId,mission_id:source,direction:'in'});}else if(jp.dataset.junctionPortKind==='out'){const p=junctionFor().find(g=>g.id===jp.dataset.junctionPortId);pendingLink={junction:p.id,point:{x:p.x+42,y:p.y},moved:false};$('canvas').setPointerCapture(event.pointerId);draw();}return;}
  if(je){if(readOnly())return;edit({kind:'disconnect_junction',junction_id:je.dataset.junctionEdgeId,mission_id:je.dataset.junctionMissionId,direction:je.dataset.junctionDirection});return;}
  if(jn){selectJunction(jn.dataset.junctionId);if(!readOnly()){const row=project.state.junctions[selectedJunction];drag={junction:selectedJunction,start:point(event),old:{x:row.x,y:row.y},moved:false};$('canvas').setPointerCapture(event.pointerId);}return;}
  const port=event.target.closest('[data-port-id]');
  if(port&&conditionLink&&port.dataset.portKind==='out'){event.preventDefault();const link=conditionLink;conditionLink=null;const row=structuredClone(project.state.junctions[link.junction]);const path=row.paths.find(p=>p.target===link.target),mid=logical(port.dataset.portId);if(path&&!path.condition.mission_ids.includes(mid))path.condition.mission_ids.push(mid);edit({kind:'set_junction',junction_id:link.junction,values:{title:row.title,kind:row.kind,inputs:row.inputs,paths:row.paths}});return;}
  if(port){event.preventDefault();if(port.dataset.portKind==='out'){armLink(port.dataset.portId);$('canvas').setPointerCapture(event.pointerId);}else finishLink(port.dataset.portId);return;}
  if(pendingLink){pendingLink=null;draw();return;}
  if(event.target.closest('[data-fork],[data-section],[data-ending-gate]')){drag=null;event.preventDefault();return;}
  if(edge){if(confirm(`편집한 선행 연결을 삭제할까요?\n${label(edge.dataset.edgeSource)} → ${label(edge.dataset.edgeTarget)}`))edit({kind:'disconnect',source:edge.dataset.edgeSource,target:edge.dataset.edgeTarget});return}
  if(target){selectFrame(target);if(node(selected).locked||readOnly())return;drag={id:selected,start:point(event),old:{...coords[selected]},moved:false};}
  else drag={pan:true,startX:event.clientX,startY:event.clientY,old:{...camera}};
  $('canvas').setPointerCapture(event.pointerId);
};
$('canvas').onpointermove=event=>{if(busy)return;if(pendingLink){const p=point(event),a=pendingLink.junction?junctionFor().find(g=>g.id===pendingLink.junction):coords[pendingLink.source];pendingLink.moved ||= Math.hypot(p.x-a.x-(pendingLink.junction?42:100),p.y-a.y)>6;pendingLink.point=p;draw();return;}if(!drag)return;if(drag.junction){const p=point(event),row=project.state.junctions[drag.junction],free=!row.inputs.length&&!row.paths.length;drag.moved=Math.hypot(free?p.x-drag.start.x:0,p.y-drag.start.y)>3;if(free)row.x=Math.round(Math.max(0,Math.min(1000000,drag.old.x+p.x-drag.start.x)));row.y=Math.round(Math.max(0,Math.min(1000000,drag.old.y+p.y-drag.start.y)));draw();return;}if(drag.pan){const rect=$('canvas').getBoundingClientRect();camera.x=drag.old.x-(event.clientX-drag.startX)*drag.old.w/rect.width;camera.y=drag.old.y-(event.clientY-drag.startY)*drag.old.h/rect.height;}else{const p=point(event);drag.moved=Math.hypot(p.x-drag.start.x,p.y-drag.start.y)>3;coords[drag.id]={x:Math.round(Math.max(0,Math.min(1000000,drag.old.x+p.x-drag.start.x))),y:Math.round(Math.max(0,Math.min(1000000,drag.old.y+p.y-drag.start.y)))};}draw()};
$('canvas').onpointerup=event=>{if(pendingLink){const hit=document.elementFromPoint(event.clientX,event.clientY),jp=hit?.closest('[data-junction-port-kind="in"]');if(jp&&pendingLink.source){const mid=pendingLink.source;pendingLink=null;edit({kind:'connect_junction',junction_id:jp.dataset.junctionPortId,mission_id:mid,direction:'in'});return;}const port=hit?.closest('[data-port-kind="in"]');if(port)finishLink(port.dataset.portId);else if(pendingLink.moved){pendingLink=null;draw();}return;}if(!drag)return;const d=drag;drag=null;if(d.junction){const {x,y}=project.state.junctions[d.junction];Object.assign(project.state.junctions[d.junction],d.old);if(d.moved)edit({kind:'move_junction',junction_id:d.junction,x,y});return;}if(d.pan)return;if(!d.moved)return;const p=coords[d.id],insert=insertionAt(viewData(),d.id,p,coords);if(insert)edit(insert);else if(p.y!==d.old.y)edit({kind:'move_node',mission_id:d.id,x:d.old.x,y:logicalLayoutY(viewData(),d.id,p.y-(splitOffsets.get(d.id)??0))});else{coords=makePositions(viewData());draw();}};
$('canvas').onpointercancel=()=>{if(drag?.junction&&project.state.junctions?.[drag.junction])Object.assign(project.state.junctions[drag.junction],drag.old);pendingLink=null;drag=null;coords=makePositions(viewData());draw()};
$('canvas').addEventListener('click',event=>{
  // Assistive invocation emits click without the pointer drag sequence.
  if(event.detail!==0||busy||event.target.closest('.part-toggle,[data-port-id],[data-junction-port-id]'))return;
  const card=event.target.closest('[data-id]');
  if(card){selectFrame(card);draw();}
});
$('canvas').ondblclick=event=>{
  const j=event.target.closest('[data-junction-id]'),p=point(event),g=selectedJunction?junctionFor().find(g=>g.id===selectedJunction):null;const jid=j?.dataset.junctionId??(g&&document.querySelector(`[data-junction-id="${g.id}"]`)&&Math.abs(p.x-g.x)/42+Math.abs(p.y-g.y)/32<1.1?g.id:null);if(jid){pendingLink=null;if(!readOnly())junctionEditor.open(jid);return;}
  const target=event.target.closest('[data-fork],[data-section],[data-ending-gate]');if(!target)return;
  const fork=pathForkLayout(viewData(),coords).find(f=>f.id===target.dataset.fork);
  const entry=viewData().timeline_entry,ending=viewData().timeline_ending;
  const endingGate=target.dataset.endingGate?endingGateLayout(viewData(),coords):null;
  const cohort=(viewData().timeline_cohorts??[]).find(c=>c.id===target.dataset.section);
  const section=activeTimelineSections(viewData()).find(s=>s.id===target.dataset.section)??(entry?.connected&&entry.id===target.dataset.section?entry:null)??cohort??(ending?.id===target.dataset.section?{members:ending.chain}:null);
  if(!fork&&!section&&!endingGate)return;
  const members=endingGate?endingGate.members:cohort?[cohort.source,...cohort.members]:section?section.members:[fork.source,...fork.branches.map(b=>b.target)],rect=$('canvas').getBoundingClientRect();
  camera=fitCamera({left:Math.min(...members.map(id=>coords[id].x-130)),
    right:Math.max(...members.map(id=>coords[id].x+130)),top:Math.min(...members.map(id=>coords[id].y-110)),
    bottom:Math.max(...members.map(id=>coords[id].y+cardHeight(node(id))-56))},rect.width,rect.height,24);
  draw();
};
$('canvas').onkeydown=event=>{if(busy||event.target.closest('.part-toggle'))return;if(event.key==='Escape'){const linking=pendingLink||conditionLink;pendingLink=null;conditionLink=null;if(!linking){selectedJunction=null;select(null);}draw();return;}const junction=event.target.closest('[data-junction-id]');if(junction&&['Enter',' '].includes(event.key)){event.preventDefault();if(!readOnly())junctionEditor.open(junction.dataset.junctionId);return;}const port=event.target.closest('[data-port-id]');if(!port){const card=event.target.closest('[data-id]');if(card&&['Enter',' '].includes(event.key)){event.preventDefault();selectFrame(card);draw()}return;}if(!['Enter',' '].includes(event.key))return;event.preventDefault();if(port.dataset.portKind==='out')armLink(port.dataset.portId);else finishLink(port.dataset.portId)};
function zoom(factor,anchor=null){camera=zoomCamera(camera,factor,anchor??undefined);draw()}
installChartWheel($('canvas'),(factor,event)=>zoom(factor,point(event)),event=>{camera.y+=event.deltaY*camera.h/Math.max(1,$('canvas').clientHeight);camera.x+=event.deltaX*camera.w/Math.max(1,$('canvas').clientWidth);draw()});
$('mission-list').onclick=e=>{if(busy)return;const target=e.target.closest('[data-select]');if(target){select(target.dataset.select,true);if(matchMedia('(max-width:950px)').matches){document.querySelector('main').classList.remove('show-list');$('toggle-list').setAttribute('aria-expanded','false');}}};
for(const id of ['search','category','status'])$(id).addEventListener(id==='search'?'input':'change',draw);
$('parent-search').oninput=renderParents;$('parent-list').onchange=e=>{if(e.target.type==='checkbox'){if(e.target.checked)parents.add(e.target.value);else parents.delete(e.target.value)}};
$('save-rule').onclick=()=>edit({kind:'set_prerequisites',mission_id:selected,mode:$('rule-mode').value,mission_ids:[...parents]});
$('apply-metadata').onclick=()=>{const title=$('edit-title').value;const values={title:title===node(selected).original_titles[0]?null:title,category:$('edit-category').value==='unknown'?null:$('edit-category').value};edit({kind:'set_metadata',mission_id:selected,values})};
$('restore-mission').onclick=async()=>{
 const n=node(selected);if(!n||busy)return;
 const badge=missionBadge(project,n);
 const effect=badge==='신규'?'신규 전투 내용과 미션 설정을 비웁니다. 빈 카드는 흑백으로 남고 삭제대상으로 표시됩니다. 자동 삭제되지 않습니다.':'선택 미션의 차트 설정·명단·추가 조건을 초기화합니다. 복제 미션의 바탕은 유지합니다.';
 if(confirm('「'+n.title+'」 해당 미션 초기화\n'+effect+'\n다른 미션, 선행 연결, 순서, 별도 편집 문서와 게임·세이브는 유지합니다. 차트 적용 전에는 취소할 수 있습니다.'))await edit({kind:'reset_selected_mission',mission_id:n.id});
};
$('chart-apply').onclick=applyChart;$('chart-discard').onclick=discardChart;
$('undo').onclick=()=>edit({kind:'undo'});$('redo').onclick=()=>edit({kind:'redo'});
$('reset').onclick=()=>{if(confirm('전체 차트를 초기화할까요?\n이 차트의 신규·복제 미션과 편집한 설정, 분기, 연결, 배치를 원작 기준으로 되돌립니다. 별도 미션 작업본과 게임·세이브는 유지합니다.\n차트 적용 전에는 미적용 수정 버리기로 취소할 수 있습니다.'))edit({kind:'restore_original'})};
$('close-update').onclick=()=>show('chart');$('intermission-tab').onclick=$('open-roster-editor').onclick=()=>{if(selected&&!readOnly())workspaceDialogs.openRoster()};
$('focus').onclick=focusSelected;$('zoom-in').onclick=()=>zoom(.8);$('zoom-out').onclick=()=>zoom(1.25);
function fitAll(){initialFit=false;const list=shown();if(!list.length)return;const gates=search.value.trim()?[]:junctionFor(),xs=[...list.map(n=>coords[n.id].x),...gates.map(g=>g.x)],ys=[...list.map(n=>coords[n.id].y),...gates.map(g=>g.y)],rect=$('canvas').getBoundingClientRect();camera=fitCamera({left:Math.min(...xs)-100,top:Math.min(...ys)-78,right:Math.max(...xs)+100,bottom:Math.max(...list.map(n=>coords[n.id].y+splitHeight(n)-78),...gates.map(g=>g.y+100))},rect.width,rect.height);draw()}
$('fit').onclick=fitAll;
$('cards').addEventListener('change',event=>{
  const input=event.target.closest('.part-toggle input');
  if(!input)return;
  const el=input.closest('[data-id]'),n=node(el.dataset.id);
  if(!n||!partsOf(n).length)return;
  if(busy||drag||pendingLink){input.checked=isGrouped(n);return;}
  const key=groupKey(n);
  if(input.checked===grouped)groupExceptions.delete(key);
  else groupExceptions.add(key);
  coords=makePositions(viewData());
  const top=coords[n.id].y-78,bottom=top+splitHeight(n);
  if(!input.checked){
    const rect=$('canvas').getBoundingClientRect(),height=splitHeight(n)+106;
    if(height>camera.h&&rect.height>0){
      const center=camera.x+camera.w/2;
      camera.h=height;camera.w=height*rect.width/rect.height;
      camera.x=center-camera.w/2;
    }
    if(top<camera.y+64||bottom>camera.y+camera.h-16)camera.y=top+(splitHeight(n)-camera.h)/2-22;
  }else if(top<camera.y||bottom>camera.y+camera.h)camera.y=top-72;
  draw();
  const next=[...$('cards').children].find(card=>card.dataset.id===n.id);
  next?.querySelector('.part-toggle input')?.focus({preventScroll:true});
});


$('group-missions').onchange=event=>{
  if(busy||drag||pendingLink){syncGroupToggle(viewData());return;}
  const anchor=shown().find(n=>partsOf(n).length&&Math.abs(coords[n.id].x-camera.x-camera.w/2)<camera.w/2);
  if(grouped)groupedCamera={...camera};
  groupExceptions.clear();grouped=event.target.checked;
  coords=makePositions(viewData());
  if(grouped&&groupedCamera){camera=groupedCamera;groupedCamera=null;}
  else if(anchor){
    const rect=$('canvas').getBoundingClientRect(),height=splitHeight(anchor)+106;
    if(height>camera.h){camera.h=height;camera.w=height*rect.width/Math.max(1,rect.height);}
    camera.y=coords[anchor.id].y-78+(splitHeight(anchor)-camera.h)/2-22;
  }
  draw();
};
for(const kind of ['chart','release']){
  const help=$(`${kind}-help`),close=$(`close-${kind}-help`),open=$(`show-${kind}-help`);
  close.onclick=()=>{help.hidden=true;open.hidden=false;open.focus()};
  open.onclick=()=>{help.hidden=false;open.hidden=true;close.focus()};
}
$('unlinked-toggle').onclick=()=>{$('unlinked-list').hidden=!$('unlinked-list').hidden;$('unlinked-list').innerHTML=boot.unlinked_contexts.map(c=>`<p>${esc(c.title||c.mission_id)}<br>${esc(c.mission_id)} · 연결 미확인</p>`).join('')};
$('check').onclick=async()=>{if(busy)return;busy=true;draw();try{const r=await (boot.chart_draft?api('/api/campaign/draft-check',{draft_id:boot.chart_draft.id,draft_revision:boot.chart_draft.revision}):api('/api/campaign/check')),p=r.native_condition_preview;$('check-result').textContent=`${p.status==='BLOCKED'?'게임 출력 보류':p.status==='NO_GAME_CHANGE'?'조건 출력 변경 없음':'조건 후보 생성'}\n${(p.blockers??[]).map(b=>`${label(b.mission_id)}: ${b.message}`).join('\n')}\n전체 캠페인 진행·게임 출력은 미완료입니다.`;}catch(e){notify(e.message)}finally{busy=false;draw()}};
$('refresh-check').onclick=async()=>{if(busy)return;busy=true;draw();try{plan=(await api('/api/campaign/refresh-check')).refresh;show('update');$('update-result').innerHTML=`<p>현재 개정 ${plan.revision} · ${plan.status==='UP_TO_DATE'?'연결된 근거가 같습니다.':plan.status==='CONFLICT'?'기존 편집과 새 원본의 충돌을 해결해야 합니다.':'기존 편집을 유지하며 새 근거를 연결할 수 있습니다.'}</p><p>변경 레코드 ${plan.changed_records.length} · 새 미션 ${plan.added_missions.length} · 빠진 미션 ${plan.removed_missions.length} · 충돌 ${plan.conflicts.length}</p><p>원문·기존 기준·사용자 수정과 실행 취소 기록을 비교합니다. 적용 전 전체 연결 백업을 만들고 새 개정으로 저장합니다.</p><p>대화 근거: ${plan.evidence_before==='NOT_ATTACHED'?'미연결':'연결된 부분 근거'} → ${plan.evidence_after==='NOT_ATTACHED'?'미연결':'연결된 부분 근거'}</p><pre>${esc(plan.conflicts.map(c=>`${c.mission_id??''} ${c.history}: ${c.message??'원본과 사용자 수정이 함께 변경됨'}`).join('\n'))}</pre>`;$('apply-refresh').disabled=plan.status!=='UPDATE_AVAILABLE';}catch(e){notify(e.message)}finally{busy=false;draw()}};
$('apply-refresh').onclick=async()=>{if(busy||!plan)return;busy=true;draw();try{await api('/api/campaign/refresh-apply',{revision:project.revision,plan_id:plan.plan_id});await reload();show('chart');notify('기존 편집을 보존하고 새 근거를 연결했습니다. 수정·복제 미션의 편집 화면에서 원작 참조 이력을 확인하세요.');}catch(e){notify(e.message)}finally{busy=false;draw()}};

function openMissionSettings(){if(!readOnly()&&selected&&!$('mission-settings-dialog').open)$('mission-settings-dialog').showModal();}
$('mission-settings-close').onclick=()=>$('mission-settings-dialog').close();
for(const [id,kind,other] of [['toggle-list','show-list','show-settings'],['toggle-settings','show-settings','show-list']])$(id).onclick=()=>{const main=document.querySelector('main');main.classList.remove(other);const open=main.classList.toggle(kind);$(id).setAttribute('aria-expanded',String(open));$(id==='toggle-list'?'toggle-settings':'toggle-list').setAttribute('aria-expanded','false')};
for(const [id,kind,toggle] of [['close-list','show-list','toggle-list'],['close-settings','show-settings','toggle-settings']])$(id).onclick=()=>{document.querySelector('main').classList.remove(kind);$(toggle).setAttribute('aria-expanded','false');$(toggle).focus()};
const panels={resize(){}};select(selected);draw();
const filterBar=document.createElement('div');filterBar.id='chart-filterbar';
filterBar.append($('chart-toolbar-content').querySelector('.tools'),$('mission-type-filters'));
$('chart-toolbar-content').prepend($('authoring-tools'),filterBar);
const viewControls=document.createElement('div');
viewControls.className='chart-view-controls';
viewControls.append(...['zoom-out','zoom','zoom-in','focus','fit','show-chart-help'].map(id=>$(id)));
document.querySelector('#chart-panel .origin-legend').append(viewControls);
mountChartArt();
mountChartToolbar($('chart-toolbar-toggle'),['chart-toolbar-actions','chart-toolbar-content','release-toolbar-content','release-search-container'].map(id=>$(id)),document);$('chart-panel').append($('scope-summary'));document.querySelector('main aside').append($('removed-tray'));
$('toggle-settings').onclick=openMissionSettings;$('authoring-tools').querySelector('.authoring-group').append($('toggle-settings'));
$('close-settings').onclick=()=>$('mission-settings-dialog').close();
function setCreationScope(scope){
  const hero=project.story_protagonist;
  for(const key of Object.keys(heroScopeNames)){
    const input=$('scope-'+key);
    input.disabled=key!=='common'&&key!==hero;
    input.checked=key===scope;
  }
  $('creation-scope-note').textContent=scope==='common'
    ?'공통 미션은 두 주인공이 대상입니다. 현재 차트에만 저장되며 다른 차트에는 별도로 등록하세요.'
    :'다른 주인공 전용 미션은 미션 선택에서 주인공을 바꿔 만드세요.';
}
for(const key of Object.keys(heroScopeNames))$('scope-'+key).onchange=()=>setCreationScope(key);
function creationParents(chosen=''){
  const query=$('new-template-query').value.trim().toLowerCase(),seen=new Set();
  const options=['<option value="">선행 미션 선택</option>'];
  for(const n of boot.nodes){
    const id=n.logical_id??n.id;
    if(!id||seen.has(id)||project.state.authoring?.created?.[id]?.pending_delete)continue;
    const title=n.title+' ('+missionTypeLabel(n.category)+')';
    if(query&&!title.toLowerCase().includes(query)&&!id.toLowerCase().includes(query))continue;
    seen.add(id);options.push('<option value="'+esc(id)+'">'+esc(title)+'</option>');
  }
  $('new-template-select').innerHTML=options.join('');
  $('new-template-select').value=seen.has(chosen)?chosen:'';
}
$('new-mission-dialog').addEventListener('input',()=>{$('new-mission-error').textContent='';});
$('new-template-query').oninput=()=>creationParents($('new-template-select').value);
$('create-mission').onclick=()=>{
  setCreationScope(project.story_protagonist);
  $('new-mission-error').textContent='';
  $('new-template-query').value='';
  creationParents(selected?logical(selected):'');
  showMissionOptionLabels($('new-mission-category'));
  $('new-mission-dialog').showModal();$('new-mission-title').focus();$('new-mission-title').select();
};
$('cancel-create-mission').onclick=()=>$('new-mission-dialog').close();
$('create-mission-confirm').onclick=async()=>{
  const scope=Object.keys(heroScopeNames).filter(k=>$('scope-'+k).checked);
  const title=$('new-mission-title').value.trim(),parent=$('new-template-select').value;
  const error=$('new-mission-error'),button=$('create-mission-confirm');
  if(button.disabled)return;
  if(!title){error.textContent='미션 제목을 입력하세요.';$('new-mission-title').focus();return;}
  if(!parent){error.textContent='새 미션 앞에 놓을 선행 미션을 선택하세요.';$('new-template-select').focus();return;}
  if(scope.length!==1||!['common',project.story_protagonist].includes(scope[0])){error.textContent='현재 주인공 또는 공통 미션을 선택하세요.';return;}
  button.disabled=true;error.textContent='';
  try{
    const result=await edit({kind:'create_mission',hero_scope:scope[0],predecessor_id:parent,title,category:$('new-mission-category').value,...newMissionPosition(coords,camera)});
    if(result.ok)$('new-mission-dialog').close();
    else error.textContent=/[가-힣]/.test(result.error)?result.error:'미션을 만들지 못했습니다. 선행 미션과 차트 상태를 확인하세요.';
  }catch{error.textContent='생성 결과를 확인하지 못했습니다. 입력값은 유지됩니다. 차트를 확인하세요.';}
  finally{button.disabled=false;}
};

$('remove-mission').onclick=()=>{if(confirm(`${label(selected)}를 캠페인에서 제거할까요?\n붙어 있는 선은 풀리고, 다음 연결은 직접 잇습니다. 실행 취소로 미션과 선을 함께 복원할 수 있습니다.`))edit({kind:'remove_mission',mission_id:selected})};
$('removed-list').onclick=event=>{const button=event.target.closest('[data-restore-removed]');if(button)edit({kind:'restore_removed_mission',mission_id:button.dataset.restoreRemoved})};
new ResizeObserver(()=>{const rect=$('canvas').getBoundingClientRect();if(rect.width<=0||rect.height<=0)return;if(cameraReady&&cameraViewportWidth>0&&Math.abs(rect.width-cameraViewportWidth)>1){camera=restoreCamera(cameraPreference(camera,cameraViewportWidth),rect.width,rect.height)??camera;cameraViewportWidth=rect.width;draw();return;}const height=camera.w*rect.height/rect.width;if(Math.abs(height-camera.h)<.1)return;camera={...camera,y:camera.y+(camera.h-height)/2,h:height};draw()}).observe($('canvas'));
releaseView=mountReleaseView({api,notify,onSelect:id=>{if(node(id))select(id)}});
$('release-open').onclick=()=>{rememberDraft();show('release')};$('release-edit-return').onclick=()=>show('chart');$('release-details').onclick=openMissionSettings;
workspaceDialogs=mountMissionDialogs({onHistoryChange:()=>publishChartStatus(),onRosterSaveSettled:()=>void refreshGameApplySupport(),
  getState:()=>({boot,selected:selected?logical(selected):null,title:label(selected),parents:new Set(parents),mode:$('rule-mode').value}),api,edit,
  applyPrerequisites:async(owner,ids,mode)=>{
    const previous=formValues();parents=new Set(ids);$('rule-mode').value=mode;renderParents();
    const result=await edit({kind:'set_prerequisites',mission_id:owner,mode,mission_ids:ids});
    if(!result.ok){parents=new Set(previous.ids);$('rule-mode').value=previous.mode;rememberDraft();renderParents()}
    return result;
  }
});
workspaceDialogs.renderTemplateEditor();
missionConditions=mountMissionConditions({root:$('mission-conditions'),getState:()=>({boot,criteriaGeneration,selected:selected?logical(selected):null}),edit,
  loadCriteria:mission_id=>api('/api/campaign/criteria-catalog',{mission_id,...(boot.chart_draft?{draft_id:boot.chart_draft.id,draft_revision:boot.chart_draft.revision}:{})})});
missionConditions.sync();
const typeChecks=[...document.querySelectorAll('[data-chart-type]')];
showMissionOptionLabels($('category'));
showMissionOptionLabels($('edit-category'));
function updateTypeFilters(){
  $('filter-all').checked=typeChecks.every(el=>el.checked);$('filter-all').indeterminate=typeChecks.some(el=>el.checked)&&!$('filter-all').checked;
  if(selected&&!shown().some(n=>n.id===selected))select(null);draw();fitAll();
}
$('filter-all').onchange=()=>{for(const el of typeChecks)el.checked=$('filter-all').checked;updateTypeFilters()};
for(const el of typeChecks){
  el.onchange=updateTypeFilters;
  if(el.nextSibling?.nodeType===3)el.nextSibling.textContent=missionTypeLabel(el.dataset.chartType);
}
if(window.campaignEmbedded){$('undo').hidden=true;$('redo').hidden=true;$('authoring-tools').append($('refresh-check'));show('chart');requestAnimationFrame(initializeCamera);}else enterPicker();

addEventListener('beforeunload',event=>{saveCamera();if(chartPending()){event.preventDefault();event.returnValue='';}});
recoverChartDraft().finally(()=>{draftLoading=false;draw();queueChartSeries();}).then(()=>Promise.all([refreshGameStatus(),refreshGameApplySupport()]));

$('edit-category').onchange=()=>{if(!readOnly()&&!busy)$('apply-metadata').click()};

junctionEditor=mountJunctionEditor({getView:()=>boot,edit,onSelected:selectJunction,loadCriteria:()=>api('/api/campaign/criteria-catalog',boot.chart_draft?{draft_id:boot.chart_draft.id,draft_revision:boot.chart_draft.revision}:{}),onAddCondition:(junction,target)=>{conditionLink={junction,target};notify('추가 완료 조건으로 사용할 미션의 오른쪽 연결점을 선택하세요. Esc로 취소합니다.');draw()}});
$('create-junction').onclick=async()=>{if(busy||readOnly())return;const p=coords[selected],x=p?p.x+160:Math.max(160,Math.round((camera.x+camera.w/2-280)/320)*320+280),y=p?.y??camera.y+camera.h/2;const r=await edit({kind:'create_junction',title:'새 분기점',junction_kind:'choice',x:Math.round(x),y:Math.round(Math.max(0,y))});if(r.ok){const g=junctionFor().find(g=>g.id===r.junction_id);if(g){const rect=$('canvas').getBoundingClientRect(),w=900,h=w*rect.height/Math.max(1,rect.width);camera={x:g.x-w/2,y:g.y-h/2,w,h};draw()}}};

window.addEventListener('message',event=>{
  if(event.source!==parent||event.origin!==location.origin||event.data?.kind!=='campaign-canonical-changed'||event.data.project_id!==project.project_id||!Number.isSafeInteger(event.data.revision)||event.data.revision<=project.revision)return;
  reload.canonicalUpdate={project_id:project.project_id,revision:Math.max(event.data.revision,reload.canonicalUpdate&&reload.canonicalUpdate.project_id===project.project_id?reload.canonicalUpdate.revision:0)};
  if(busy||chartPending()){notify('다른 편집에서 차트 적용본이 갱신됐습니다. 현재 미적용 수정은 보존합니다.');return;}
  void reload.flush();
});

window.addEventListener('message',async event=>{
  const update=event.data;
  if(event.source!==parent||event.origin!==location.origin||update?.kind!=='campaign-window-resume'||
      update.project_id!==project.project_id||!Number.isSafeInteger(update.revision)||
      !(update.draft_id===null||typeof update.draft_id==='string'&&/^[a-f0-9]{48}$/.test(update.draft_id)))return;
  if(busy){notify('차트 작업이 끝난 뒤 다시 열어 주세요.');return;}
  if(boot.chart_recovery){await discardChart();return;}
  const source=boot,sourceProject=project,revision=project.revision,draftRevision=boot.chart_draft?.revision;
  busy=true;draw();
  try{
    rememberDraft();
    let next=update.draft_id?await api('/api/campaign/draft-load',{draft_id:update.draft_id}):await api('/api/campaign/view');
    if(boot!==source||project!==sourceProject||project.revision!==revision||source.chart_draft?.revision!==draftRevision||next.project?.project_id!==sourceProject.project_id)return;
    if(update.draft_id?(next.chart_draft?.id!==update.draft_id||update.draft_id===source.chart_draft?.id&&next.chart_draft.revision<draftRevision):(next.chart_draft||next.project.revision<revision))return;
    if(next.chart_draft&&!next.chart_draft.pending){const canonical=await api('/api/campaign/view');
      if(boot!==source||project!==sourceProject||project.revision!==revision||source.chart_draft?.revision!==draftRevision||canonical.project?.project_id!==sourceProject.project_id||canonical.chart_draft||!Number.isSafeInteger(canonical.project.revision)||canonical.project.revision<next.chart_draft.base_revision)return;
      if(canonical.project.revision>next.chart_draft.base_revision)next=canonical;
    }
    rememberDraft();acceptChartView(next);
    void refreshGameStatus();
  }catch(error){notify(error.message);}
  finally{busy=false;draw();}
});
