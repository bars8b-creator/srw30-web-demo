import {createFrameHistory} from './frame-history.mjs';

export function createIntermissionContextKeys(){
 const anonymous=new WeakMap();let serial=0;
 return owner=>{
  if(!owner||typeof owner!=='object')return null;
  const id=typeof owner.project_id==='string'&&owner.project_id.trim()?owner.project_id:null;
  if(!id&&!anonymous.has(owner))anonymous.set(owner,`draft:${++serial}`);
  const document=id?'document:'+id:anonymous.get(owner),route=owner.story_protagonist,mission=owner.mission_id,
   chart=owner.campaign_project_id??owner.campaign_workspace?.project?.project_id??'';
  return {document,route,mission,chart,key:JSON.stringify([document,route,mission,chart])};
 };
}

// Cached frames belong to saved documents, never just to a campaign mission.
export function createIntermissionFrameHost({container,getOwner,isActive,request,preferred=()=>null,onStatus=()=>{},doc=document,target=window,origin=location.origin,sessionId=()=>crypto.randomUUID()}){
 const contextFor=createIntermissionContextKeys(),frames=new Map();let active=null,serial=0;
 const context=()=>contextFor(getOwner());
 const currentFrame=()=>active&&active.key===context()?.key?active.frame:null;
 const history=createFrameHistory({getFrame:currentFrame,onStatus,target,origin});
 const message=doc.createElement('div');message.dataset.intermissionMessage='true';container.append(message);
 function send(frame,kind,extra={}){frame.contentWindow?.postMessage({kind,project_id:frame.dataset.historyProject,history_owner:frame.dataset.historyOwner,history_document:frame.dataset.historyDocument,history_session:frame.dataset.historySession,...extra},origin);}
 function deactivate(){active=null;for(const frame of frames.values())frame.hidden=true;history.reset();}
 function activate(frame,key){
  if(active?.frame===frame&&active.key===key)return;
  deactivate();active={frame,key};frame.hidden=false;message.replaceChildren();send(frame,'campaign-history-activate');
 }
 async function open(){
  const ctx=context();if(!isActive())return;
  if(!ctx?.mission||!['male','female'].includes(ctx.route)){deactivate();message.textContent='미션과 주인공을 먼저 선택하세요.';return;}
  if(currentFrame())return;
  const ticket=++serial,current=()=>ticket===serial&&isActive()&&context()?.key===ctx.key;
  if(frames.has(ctx.key)){activate(frames.get(ctx.key),ctx.key);return;}
  deactivate();message.textContent='미션의 원본 설정을 연결하고 있습니다.';
  try{
   let projects=(await request('/api/campaign/list')).projects.filter(p=>p.story_protagonist===ctx.route);if(!current())return;
   if(ctx.chart&&!projects.some(p=>p.project_id===ctx.chart))throw Error('미션을 연 차트를 다시 선택하세요.');
   if(!projects.length){projects=[(await request('/api/campaign/create',{story_protagonist:ctx.route,name:(ctx.route==='male'?'엣지':'아즈')+' 전체 미션 차트'})).project];if(!current())return;}
   const chosen=projects.find(p=>p.project_id===ctx.chart)??projects.find(p=>p.project_id===preferred());
   async function connect(project){
    if(!current())return;
    const result=await request('/api/campaign/resolve-context',{project_id:project.project_id,mission_id:ctx.mission});if(!current())return;
    function mount(mid){
     if(!current())return;
     const frame=doc.createElement('iframe');frame.title='미션 인터미션';frame.hidden=true;
     Object.assign(frame.dataset,{historyProject:project.project_id,historyOwner:mid,historyDocument:ctx.document,historySession:sessionId()});
     frame.src='/srw30-web-demo/studio/intermission.html?'+new URLSearchParams({project:project.project_id,mission:mid,history_document:ctx.document,history_session:frame.dataset.historySession});
     frame.addEventListener('load',()=>{if(currentFrame()===frame)send(frame,'campaign-history-activate')});
     frames.set(ctx.key,frame);container.append(frame);activate(frame,ctx.key);
    }
    if(result.missions.length===1){mount(result.missions[0].mission_id);return;}
    message.replaceChildren();const text=doc.createElement('p');text.textContent='설정할 원본 미션을 선택하세요.';message.append(text);
    for(const mission of result.missions){const button=doc.createElement('button');button.textContent=mission.titles.join(' / ')||mission.mission_id;button.onclick=()=>mount(mission.mission_id);message.append(button);}
   }
   if(chosen||projects.length===1){await connect(chosen??projects[0]);return;}
   message.textContent='이어갈 차트 작업을 선택하세요.';
   for(const project of projects){const button=doc.createElement('button');button.textContent=project.name;button.onclick=()=>connect(project).catch(error=>{if(current())message.textContent=error.message});message.append(button);}
  }catch(error){if(current())message.textContent='원본 설정을 연결하지 못했습니다. '+error.message;}
 }
 return {open,frame:currentFrame,status:()=>isActive()&&currentFrame()?history.status():{busy:true},
  runHistory:action=>isActive()&&currentFrame()?history.run(action):Promise.resolve(),
  documentChanged(){serial++;deactivate();message.replaceChildren();},
  canonicalChanged(projectId,revision){for(const frame of frames.values())if(frame.dataset.historyProject===projectId)send(frame,'campaign-history-activate',{canonical_revision:revision});}
 };
}
