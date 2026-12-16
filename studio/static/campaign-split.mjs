const defaults={list:220,settings:260};
export function fitPanels(total,list,settings){
  list=Math.round(Math.max(180,Math.min(420,Number.isFinite(list)?list:defaults.list)));
  settings=Math.round(Math.max(220,Math.min(440,Number.isFinite(settings)?settings:defaults.settings)));
  let excess=Math.max(0,list+settings+340-total);
  const a=Math.min(excess,list-180);list-=a;excess-=a;
  settings-=Math.min(excess,settings-220);
  return {list,settings,chart:total-list-settings};
}
export function mountPanels(root,listHandle,settingsHandle){
  const key='srw30.campaign.preview.panel-widths.v1';let saved={...defaults};
  try{const read=JSON.parse(localStorage.getItem(key));if(read&&typeof read==='object')saved=read;}catch{}
  let actual;
  function apply(persist=false){
    if(root.clientWidth<=0)return;
    const style=getComputedStyle(root),total=Math.floor(root.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-16);
    actual=fitPanels(total,saved.list,saved.settings);
    root.style.setProperty('--list-width',actual.list+'px');root.style.setProperty('--settings-width',actual.settings+'px');
    for(const [handle,field,min,max] of [[listHandle,'list',180,420],[settingsHandle,'settings',220,440]]){
      handle.setAttribute('aria-valuenow',actual[field]);handle.setAttribute('aria-valuemin',min);handle.setAttribute('aria-valuemax',max);
      handle.setAttribute('aria-valuetext',`${actual[field]}픽셀`);
    }
    if(persist){saved={list:actual.list,settings:actual.settings};try{localStorage.setItem(key,JSON.stringify(saved));}catch{}}
  }
  for(const [handle,field,direction] of [[listHandle,'list',1],[settingsHandle,'settings',-1]]){
    let drag=null;
    handle.addEventListener('pointerdown',event=>{drag={x:event.clientX,width:actual[field]};handle.setPointerCapture(event.pointerId);event.preventDefault();});
    handle.addEventListener('pointermove',event=>{if(!drag)return;saved[field]=drag.width+(event.clientX-drag.x)*direction;apply();});
    handle.addEventListener('pointerup',()=>{if(!drag)return;drag=null;apply(true);});
    handle.addEventListener('pointercancel',()=>{drag=null;apply(true);});
    handle.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home'].includes(event.key))return;event.preventDefault();saved[field]=event.key==='Home'?defaults[field]:actual[field]+(event.key==='ArrowRight'?12:-12)*direction;apply(true);});
    handle.addEventListener('dblclick',()=>{saved[field]=defaults[field];apply(true);});
  }
  addEventListener('resize',()=>apply());apply();
  return {resize:()=>apply()};
}
