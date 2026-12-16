export function createFrameHistory({getFrame,onStatus=()=>{},origin=location.origin,target=window}){
 let state=null,source=null,stateFrame=null,pending=null,serial=0;
 const owns=(data,frame)=>data?.project_id===frame.dataset.historyProject&&data?.history_owner===frame.dataset.historyOwner&&
  (frame.dataset.historyDocument===undefined||data.history_document===frame.dataset.historyDocument)&&
  (frame.dataset.historySession===undefined||data.history_session===frame.dataset.historySession);
 function current(){const frame=getFrame();return frame&&frame===stateFrame&&frame.contentWindow===source&&owns(state,frame)?state:null;}
 target.addEventListener('message',event=>{
  const frame=getFrame(),data=event.data;
  if(!frame||event.source!==frame.contentWindow||event.origin!==origin)return;
  if(data?.kind==='campaign-status'&&owns(data,frame)&&data.history_scope==='intermission'){
   source=event.source;stateFrame=frame;state=data;onStatus();
  }else if(data?.kind==='campaign-global-result'&&pending&&pending.frame===frame&&data.project_id===pending.project&&data.request_id===pending.id&&
    (pending.document===undefined||data.history_document===pending.document)&&(pending.session===undefined||data.history_session===pending.session)){
   const request=pending;pending=null;clearTimeout(request.timer);data.error?request.reject(Error(data.error)):request.resolve(data.result);onStatus();
  }
 });
 return {reset(){state=null;source=null;stateFrame=null;if(pending){const request=pending;pending=null;clearTimeout(request.timer);request.reject(Error('편집 문서가 바뀌어 이력 요청을 중단했습니다.'));}onStatus();},
  status(){const s=current();return {undo:s?.can_undo,redo:s?.can_redo,busy:!s||s.saving||!!pending}},
  run(action){const s=current(),frame=getFrame();if(!s||pending||s.saving||!s['can_'+action])return Promise.resolve();
   return new Promise((resolve,reject)=>{const id=`intermission-${++serial}`;const timer=setTimeout(()=>{if(pending?.id===id){pending=null;reject(Error('인터미션 응답을 확인할 수 없습니다.'));onStatus()}},30000);pending={id,frame,project:s.project_id,document:s.history_document,session:s.history_session,resolve,reject,timer};onStatus();frame.contentWindow.postMessage({kind:'campaign-global-action',project_id:s.project_id,history_scope:s.history_scope,history_owner:s.history_owner,history_document:s.history_document,history_session:s.history_session,history_revision:s.revision,request_id:id,action},origin)});
  }};
}
