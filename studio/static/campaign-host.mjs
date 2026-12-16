import {chartWindowChannel,chartWindowState,openChartWindow} from './campaign-window.mjs';
// Keep each chart frame alive while its mission document is edited.
export function mountCampaignHost({request,show,hero,preferred,onStatus,onMissingHero,onApplied,onOpenMission,onOpenGenerated,windowTarget,onDetachError}){
  const selector=document.getElementById('campaign-project'),frames=document.getElementById('campaign-frames'),
    message=document.getElementById('campaign-host-message'),cache=new Map(),statuses=new Map(),routes=new Map();
  const picker=document.getElementById('campaign-project-picker'),detachButton=document.getElementById('campaign-detach');
  let layoutStyles=document.querySelector('link[rel="stylesheet"][href="/srw30-web-demo/studio/static/campaign-host.css"]');
  let layoutRetryPending=false;
  let current=null,serial=0,allowed=new Set(),pending=null,actionSerial=0,detached=null;
  const active=()=>current&&routes.get(current)===hero()?current:null;
  function ensureChartLayout(){
    if(layoutRetryPending)return;
    try{
      if(!layoutStyles?.disabled&&layoutStyles?.sheet?.cssRules.length)return;
    }catch{
      // A failed stylesheet request can leave an inaccessible sheet.
    }
    const retry=document.createElement('link');
    retry.rel='stylesheet';
    retry.href='/srw30-web-demo/studio/static/campaign-host.css?retry=1';
    const settle=()=>{layoutRetryPending=false;};
    retry.addEventListener('load',settle,{once:true});
    retry.addEventListener('error',settle,{once:true});
    layoutRetryPending=true;
    if(layoutStyles)layoutStyles.replaceWith(retry);else document.head.append(retry);
    layoutStyles=retry;
  }
  function reattach(record){
    if(detached!==record)return;
    if(record.timer)clearInterval(record.timer);
    record.channel.close();detached=null;
    if(detachButton)detachButton.textContent='새 창으로 열기';
    const {id,frame,latest,initial}=record;
    frame.inert=false;
    if(active()===id){frame.hidden=false;message.textContent='';}
    if(latest&&(latest.revision!==initial.revision||latest.draft_id!==initial.draft_id||latest.draft_revision!==initial.draft_revision)){
      statuses.set(id,{...statuses.get(id),saving:true});
      frame.contentWindow.postMessage({kind:'campaign-window-resume',...latest},location.origin);
      if(latest.revision>initial.revision)onApplied?.(id,latest.revision);
    }
    selector.disabled=!allowed.has(current)||Boolean(statuses.get(current)?.saving);
    onStatus(statuses.get(current)??null);
  }
  async function detach(){
    if(detached){await detached.handle?.show();return;}
    const id=active(),status=id&&statuses.get(id),frame=cache.get(id);
    const initial=chartWindowState(status,id);
    if(!initial||!frame||frame.hidden||status.saving||!status.ready||pending)throw Error('차트 준비가 끝난 뒤 새 창을 열어 주세요.');
    const key=crypto.randomUUID().replaceAll('-','');
    const channel=chartWindowChannel(window,key);
    const record={id,frame,initial,latest:null,channel,handle:null,timer:null};
    detached=record;frame.inert=true;frame.hidden=true;selector.disabled=true;
    message.textContent='이 차트는 새 창에서 열려 있습니다. 새 창을 닫으면 이곳에서 이어집니다.';
    detachButton.textContent='차트 창 보기';
    onStatus(null);
    channel.onmessage=({data})=>{
      if(detached!==record||data?.kind!=='chart-window-state')return;
      const update=chartWindowState(data,id);
      if(update)record.latest=update;
    };
    try{
      record.handle=await openChartWindow(window,{channel:key,project:id,hero:hero(),draft:initial.draft_id});
      record.timer=setInterval(async()=>{
        try{
          if(await record.handle.isOpen())return;
          clearInterval(record.timer);
          try{record.latest=chartWindowState(await record.handle.closedState?.(),id)??record.latest;}
          finally{reattach(record);}
        }catch{ /* Wait for the native bridge to respond. */ }
      },400);
    }catch(error){reattach(record);throw error;}
  }

  function finishPending(error,result){
    if(!pending)return;
    const action=pending;pending=null;
    if(action.timer!==null&&typeof clearTimeout==='function')clearTimeout(action.timer);
    selector.disabled=!allowed.has(current)||Boolean(statuses.get(current)?.saving);
    if(error)action.reject(error);else action.resolve(result);
  }
  function selectProject(id){
    if(detached||pending||!id||selector.disabled||!allowed.has(id)){if(current)selector.value=current;return;}
    ensureChartLayout();
    current=id;selector.value=id;
    for(const frame of cache.values())frame.hidden=true;
    let frame=cache.get(id);
    if(!frame){frame=document.createElement('iframe');frame.title='시나리오 차트 작업';frame.src='/srw30-web-demo/studio/chart.html?project='+encodeURIComponent(id);cache.set(id,frame);frames.append(frame);}
    frame.hidden=false;message.textContent='';onStatus(statuses.get(id)??null);if(statuses.has(id)){selector.disabled=Boolean(statuses.get(id).saving);onStatus(statuses.get(id));}
  }
  selector.onchange=()=>selectProject(selector.value);
  if(detachButton){
    detachButton.hidden=Boolean(windowTarget);
    detachButton.onclick=()=>detach().catch(onDetachError);
  }
  addEventListener('message',event=>{
    const data=event.data,frame=cache.get(data?.project_id);
    if(data?.kind==='campaign-global-result'){
      if(!pending||!frame||event.origin!==location.origin||event.source!==frame.contentWindow||
          frame!==pending.frame||data.project_id!==pending.project||data.request_id!==pending.id)return;
      if(active()!==pending.project){finishPending(Error('차트가 변경되어 요청이 취소되었습니다.'));return;}
      if(typeof data.error==='string'){finishPending(Error(data.error));return;}
      if(data.result&&typeof data.result==='object'&&!Array.isArray(data.result))finishPending(null,data.result);
      else finishPending(Error('작업 결과를 확인할 수 없습니다.'));
      return;
    }
    if(frame&&event.origin===location.origin&&event.source===frame.contentWindow&&data?.kind==='campaign-open-intermission'){
      if(!detached&&data.project_id===current&&typeof data.mission_id==='string'){statuses.delete(current);onStatus(null);frame.src='/srw30-web-demo/studio/intermission.html?project='+encodeURIComponent(current)+'&mission='+encodeURIComponent(data.mission_id);}
      return;
    }
    if(frame&&event.origin===location.origin&&event.source===frame.contentWindow&&data.project_id===current&&!detached){
      if(data.kind==='campaign-open-mission'&&typeof data.mission_id==='string'){onOpenMission?.(data.mission_id,current,data);return;}
      if(data.kind==='campaign-open-generated-story'&&typeof data.mission_id==='string'&&/^draft_[0-9a-f]{32}$/.test(data.mission_id)){onOpenGenerated?.(data.mission_id,current,data);return;}
      if(data.kind==='campaign-applied'&&Number.isSafeInteger(data.revision)){onApplied?.(current,data.revision);return;}
    }
    if(!frame||event.origin!==location.origin||event.source!==frame.contentWindow||data?.kind!=='campaign-status')return;
    if(typeof data.name!=='string'||!Number.isSafeInteger(data.revision)||typeof data.saving!=='boolean')return;
    if(detached?.id===data.project_id)return; statuses.set(data.project_id,data);if(data.project_id===current){selector.disabled=Boolean(pending||data.saving);onStatus(data);}
  });
  return {detached:()=>Boolean(detached), canonicalChanged:(projectId,revision)=>{const frame=cache.get(projectId);if(frame)frame.contentWindow.postMessage({kind:'campaign-canonical-changed',project_id:projectId,revision},location.origin);},currentProject:()=>active(),currentStatus:()=>{const id=active(),status=!detached&&id&&statuses.get(id);return status?{...status}:null;},
  updateTarget:()=>{const id=active();if(!id)return null;const status=detached?.id===id?(detached.latest??detached.initial):statuses.get(id);return {project_id:id,...(status?.draft_id?{draft_id:status.draft_id,draft_revision:status.draft_revision}:{})};},
  refreshApplySupport:()=>{for(const [id,frame] of cache)frame.contentWindow?.postMessage({kind:'campaign-refresh-apply-support',project_id:id},location.origin);},
  async runAction(action,payload={}){
    const id=active(),status=id&&statuses.get(id),frame=id&&cache.get(id);
    if(!['game-apply','save-as','undo','redo'].includes(action))throw Error('지원하지 않는 작업입니다.');
    if(detached||!status||!frame||frame.hidden||!frame.contentWindow)throw Error('차트가 준비된 뒤 다시 시도하세요.');
    if(status.saving||pending)throw Error('다른 작업이 진행 중입니다.');
    if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('작업 정보가 올바르지 않습니다.');
    const requestId=`${Date.now()}-${++actionSerial}`;
    return new Promise((resolve,reject)=>{
      pending={id:requestId,project:id,frame,resolve,reject,timer:null};
      selector.disabled=true;
      if(typeof setTimeout==='function')pending.timer=setTimeout(()=>finishPending(Error('작업 응답 시간이 초과되었습니다.')),15*60*1000);
      try{frame.contentWindow.postMessage({...payload,kind:'campaign-global-action',action,history_scope:status.history_scope??'chart',history_owner:status.history_owner??id,history_revision:status.revision,project_id:id,request_id:requestId},location.origin);}
      catch(error){finishPending(error);}
    });
  },async open(projectId=null){
    if(detached){ensureChartLayout();show('campaign');return;}
    if(pending)throw Error('현재 작업이 끝난 뒤 차트를 전환하세요.');
    const route=hero();if(!['male','female'].includes(route)){
      serial++;const guidance='남/녀 주인공을 먼저 선택해주세요';
      if(onMissingHero){onMissingHero(guidance);return}throw Error(guidance);
    }
    ensureChartLayout();
    const heroTag=document.getElementById('campaign-hero');if(heroTag){const label=heroTag.querySelector?.('[data-hero-label]')??heroTag;label.textContent=route==='male'?'남주인공(엣지)':'여주인공(아즈)';}
    if(picker)picker.hidden=true;
    const ticket=++serial,previous=current;current=null;allowed=new Set();selector.disabled=true;selector.replaceChildren(new Option('차트 작업 확인 중',''));for(const f of cache.values())f.hidden=true;show('campaign');message.textContent='저장한 차트 작업을 확인하고 있습니다.';
    const result=await request('/api/campaign/list');if(ticket!==serial||hero()!==route)return;
    let projects=result.projects.filter(p=>p.story_protagonist===route);
    if(windowTarget){projects=projects.filter(p=>p.project_id===windowTarget.project);if(!projects.length)throw Error('별도 창에서 열 차트 작업을 찾을 수 없습니다.');}
    if(!projects.length){const result=await request('/api/campaign/create',{story_protagonist:route,name:(route==='male'?'엣지':'아즈')+' 전체 미션 차트'});projects=[result.project];}
    if(ticket!==serial||hero()!==route)return;
    selector.replaceChildren(new Option('차트 작업 선택',''),...projects.map(p=>new Option(p.name,p.project_id)));
    allowed=new Set(projects.map(p=>p.project_id));selector.disabled=false;
    if(picker)picker.hidden=projects.length<=1;
    for(const p of projects)routes.set(p.project_id,p.story_protagonist);
    const chosen=projects.find(p=>p.project_id===projectId)||projects.find(p=>p.project_id===previous)||projects.find(p=>p.project_id===preferred())||(projects.length===1?projects[0]:null);
    if(chosen)selectProject(chosen.project_id);else{current=null;for(const f of cache.values())f.hidden=true;message.textContent='열 작업본을 선택하세요.';}
  }};
}
