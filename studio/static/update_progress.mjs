export async function withUpdateProgress(api,render,work,{setTimer=setTimeout,clearTimer=clearTimeout}={}){
  const started=await api('/api/mod-update-start');
  const ident=started.job_id;let stopped=false,timer=null,last=started;
  render(started);
  async function poll(){
    try{
      const value=await api('/api/mod-update-status',{job_id:ident});
      if(!stopped&&value.job_id===ident){last=value;render(value);}
    }catch(error){if(!stopped)render({...last,message:'진행 상태를 다시 확인하고 있습니다.'});}
    if(!stopped)timer=setTimer(poll,700);
  }
  timer=setTimer(poll,700);
  try{
    const result=await work(ident);
    stopped=true;clearTimer(timer);
    const value=await api('/api/mod-update-status',{job_id:ident});
    if(value.job_id===ident)render(value);
    return result;
  }catch(error){
    stopped=true;clearTimer(timer);
    // Do not invent 100% or erase the last observed percentage on a failed request.
    try{last=await api('/api/mod-update-status',{job_id:ident});}catch{}
    render({...last,state:'FAILED',message:error.message});throw error;
  }finally{stopped=true;clearTimer(timer);}
}

export function renderUpdateProgress($,value){
  const box=$('mod-update-progress');box.dataset.state=value.state;
  $('mod-update-meter').value=value.percent;
  $('mod-update-percent').textContent=value.percent+'%';
  $('mod-update-stage').textContent=value.stage;
  $('mod-update-detail').textContent=value.message||(value.total?Number(value.done).toLocaleString()+' / '+Number(value.total).toLocaleString():'업데이트 대기');
}
