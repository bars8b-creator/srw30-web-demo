// Completed milestones, never elapsed-time estimates. Polling never repeats a write.
export function startApplyProgress(api,host=window,{isCurrent=()=>true}={}){
  let footer;
  try{footer=host.parent.document.getElementById('workspace-footer')}catch{}
  footer??=host.document.querySelector('footer');
  if(!footer||!host.crypto?.randomUUID)return null;
  const id=host.crypto.randomUUID().replaceAll('-','').toLowerCase();
  if(!/^[0-9a-f]{32}$/.test(id))return null;
  const previous=footer.querySelector('[data-apply-meter]');
  previous?._disposeApplyProgress?.();previous?.remove();
  const doc=footer.ownerDocument,box=doc.createElement('div'),label=doc.createElement('span'),
    bar=doc.createElement('progress'),number=doc.createElement('strong'),files=doc.createElement('span');
  const hidden=[];
  for(const child of footer.children){
    if(['BUTTON','A','INPUT','SELECT'].includes(child.tagName)||child.querySelector?.('button,a,input,select'))continue;
    hidden.push([child,child.style.display]);child.style.display='none';
  }
  box.dataset.applyMeter=id;box.setAttribute('role','status');box.setAttribute('aria-live','polite');
  box.style.cssText='display:flex;align-items:center;gap:10px;flex:1 1 0;min-width:0;max-width:100%;min-height:28px;background:linear-gradient(90deg,#0c1941,#182c62);color:#fff1be;padding:3px 10px;border:3px double #cbb478;font-size:12px;line-height:16px;pointer-events:none;box-sizing:border-box';
  label.style.cssText='flex:0 1 32%;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  bar.max=100;bar.style.cssText='flex:1 1 0;min-width:40px;width:0;height:16px;accent-color:#fcce60';
  number.style.cssText='flex:0 0 44px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap';
  files.style.cssText='flex:0 0 auto;white-space:nowrap;font-variant-numeric:tabular-nums';
  box.append(label,bar,number,files);footer.append(box);
  let timer,removal,alive=true,phase='prepared',percent=0,misses=0;
  function dispose(){
    if(!alive)return;alive=false;host.clearTimeout(timer);host.clearTimeout(removal);box.remove();
    for(const [node,display] of hidden)if(node.style.display==='none')node.style.display=display;
  }
  box._disposeApplyProgress=dispose;
  function owned(){
    let visible=true;
    try{const frame=host.frameElement;if(frame)visible=!frame.hidden&&host.getComputedStyle(frame).display!=='none'&&host.getComputedStyle(frame).visibility!=='hidden';}catch{visible=false;}
    if(!alive)return false;
    if(!visible||!isCurrent()||footer.querySelector('[data-apply-meter]')!==box||box.isConnected===false){dispose();return false;}
    return true;
  }
  function paint(value,text){
    percent=value;label.textContent=text;label.title=text;bar.value=value;bar.setAttribute('aria-label',text);
    bar.setAttribute('aria-valuetext',text+' · '+value+'% · '+files.textContent);number.textContent=value+'%';
  }
  files.textContent='파일 집계 중';paint(3,'게임 적용 준비');
  async function poll(){
    if(phase!=='running'||!owned())return;
    try{
      const row=await api('/api/campaign/game-apply-progress',{progress_id:id});
      if(phase!=='running'||!owned())return;
      if(typeof row?.label==='string'&&row.label.trim()&&Number.isInteger(row.percent)&&row.percent>=0&&row.percent<=100){
        misses=0;
        files.textContent=Number.isInteger(row.done)&&Number.isInteger(row.total)&&row.done>=0&&row.total>=row.done?
          '파일 '+row.done+' / '+row.total:'파일 수 미확인';
        paint(Math.min(row.percent,99),row.percent===100?'최종 적용 응답 확인 중':row.label);
      }else if(++misses>=3)paint(percent,'진척 조회 지연 · 적용 응답 대기');
    }catch{if(phase==='running'&&owned()&&++misses>=3)paint(percent,'진척 조회 지연 · 적용 응답 대기');}
    if(phase==='running'&&owned())timer=host.setTimeout(poll,600);
  }
  function watchOwnership(){if(owned())timer=host.setTimeout(watchOwnership,600);}
  return {
    id,
    start(){if(phase!=='prepared'||!owned())return;phase='running';paint(7,'게임 적용 요청');timer=host.setTimeout(poll,300);},
    verified(){if(phase!=='running'||!owned())return;phase='verified';host.clearTimeout(timer);if(/^파일 \d/.test(files.textContent))files.textContent='최근 '+files.textContent;paint(Math.max(percent,98),'적용 응답 확인 · 화면 갱신');timer=host.setTimeout(watchOwnership,600);},
    end(ok,reason=''){
      if(phase==='ended'||!owned())return;
      const confirmed=ok===true&&phase==='verified';phase='ended';host.clearTimeout(timer);
      paint(confirmed?100:Math.min(percent,99),confirmed?'게임 적용 완료':reason?'적용 중단 · '+reason:'적용 중단 · 원복·결과 확인');
      if(!confirmed)bar.style.accentColor='#ff8777';
      removal=host.setTimeout(dispose,confirmed?2500:5500);
      timer=host.setTimeout(watchOwnership,600);
    },
    dispose
  };
}
