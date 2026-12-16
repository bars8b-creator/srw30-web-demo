// Read-only view of the existing investigation. Never changes a selected robot or work draft.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const findRobotReportGroup=(groups,key)=>groups.find(g=>g.units.some(u=>u.key===key));
export function robotInfoURL(key,name){
  const url=new URL('./robot-info-report/index.html',import.meta.url);
  url.searchParams.set('unit',key);url.searchParams.set('name',name);return url;
}
export function robotInfoButton(key,name){
  return `<button type="button" class="robot-info-button" data-robot-info="${esc(key)}" data-robot-info-name="${esc(name)}" title="기체 무장 및 이벤트 출현 정보를 확인" aria-label="${esc(name)} 상세정보">상세정보</button>`;
}
export function bindRobotInfo(scope){
  scope.querySelectorAll('[data-robot-info]').forEach(button=>button.onclick=e=>{
    e.preventDefault();e.stopPropagation();
    if(document.querySelector('.robot-info-modal'))return;
    const dialog=document.createElement('dialog');dialog.className='robot-info-modal';dialog.setAttribute('aria-labelledby','robot-info-title');
    dialog.innerHTML='<header><h2 id="robot-info-title"></h2><button type="button" data-info-close>닫기</button></header><iframe title="기체 무장 및 이벤트 출현 조사 결과"></iframe>';
    dialog.querySelector('h2').textContent=button.dataset.robotInfoName+' · 상세정보';
    dialog.querySelector('iframe').src=robotInfoURL(button.dataset.robotInfo,button.dataset.robotInfoName).href;
    const close=()=>{dialog.close();dialog.remove();if(button.isConnected)button.focus({preventScroll:true});};
    dialog.querySelector('[data-info-close]').onclick=close;
    dialog.oncancel=event=>{event.preventDefault();close();};
    // Escape in the report frame reaches the same close action as Escape in the parent.
    dialog.querySelector('iframe').onload=()=>{dialog.querySelector('iframe').contentDocument?.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();close();}});};
    document.body.append(dialog);dialog.showModal();dialog.querySelector('[data-info-close]').focus();
  });
}
