const idPattern=/^[a-f0-9]{32}$/;
const validId=value=>typeof value==='string'&&idPattern.test(value);
const validDraft=value=>typeof value==='string'&&/^[a-f0-9]{48}$/.test(value);

export function chartWindowTarget(hash){
  const fields=new URLSearchParams(hash.slice(1));
  const channel=fields.get('chart-window'),project=fields.get('project'),hero=fields.get('hero'),draft=fields.get('draft')||'';
  if(!validId(channel)||!validId(project)||!['male','female'].includes(hero)||(draft&&!validDraft(draft)))return null;
  return {channel,project,hero,draft};
}

export function chartWindowState(message,project){
  if(message?.project_id!==project||!Number.isSafeInteger(message.revision)||
      !Number.isSafeInteger(message.draft_revision)||!(message.draft_id===null||validDraft(message.draft_id)))return null;
  return {project_id:project,revision:message.revision,draft_id:message.draft_id,draft_revision:message.draft_revision};
}

export function chartWindowURL({channel,project,hero,draft}){
  return '/#'+new URLSearchParams({'chart-window':channel,project,hero,draft:draft||''}).toString();
}

export function chartWindowChannel(view,key){
  return new view.BroadcastChannel('srw30-chart-window-'+key);
}

export async function openChartWindow(view,target){
  const api=view.pywebview?.api;
  if(api?.open_chart){
    const show=()=>api.open_chart(target.channel,target.project,target.hero,target.draft||'');
    if(!await show())throw Error('차트 창을 열지 못했습니다.');
    return {show,isOpen:()=>api.chart_window_open(target.channel),closedState:()=>api.take_chart_window_state?.(target.channel)};
  }
  const child=view.open(chartWindowURL(target),'srw30-chart-window-'+target.channel,'popup,width=1360,height=900');
  if(!child)throw Error('팝업 창을 허용한 뒤 다시 누르세요.');
  return {show:()=>child.focus(),isOpen:()=>!child.closed};
}
