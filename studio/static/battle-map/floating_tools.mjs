import {bindDetached} from './detached_tools.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function panelBounds(rect,viewWidth,viewHeight){
  const top=Math.min(128,Math.max(8,viewHeight-110));
  const maxWidth=Math.max(1,viewWidth-16),maxHeight=Math.max(36,viewHeight-top-64);
  const width=clamp(Number(rect.width)||420,Math.min(300,maxWidth),maxWidth);
  const height=clamp(Number(rect.height)||520,Math.min(200,maxHeight),maxHeight);
  return {width,height,x:clamp(Number(rect.x)||8,64-width,Math.max(8,viewWidth-64)),
    y:clamp(Number(rect.y)||top,top,Math.max(top,viewHeight-96))};
}
export function preparePanel(state,selection,width,height){
  const panel=state.floatingTools??={x:width-440,y:150,width:420,height:520,collapsed:false};
  if(panel.lastSelection!==selection){panel.collapsed=false;panel.closed=false;}
  panel.lastSelection=selection;
  Object.assign(panel,panelBounds(panel,width,height));
  return panel;
}
export function mountFloatingTools(root,state,selection,isCurrent=()=>true){
  const view=root.ownerDocument.defaultView;
  const panel=preparePanel(state,selection,view.innerWidth,view.innerHeight);
  root.classList.add('battle-floating-tools');root.setAttribute('role','region');
  root.setAttribute('aria-label','전투맵 이동식 편집 도구');
  root.innerHTML='<header class="battle-floating-title" tabindex="0" aria-label="편집 도구 위치 이동"><span>편집 도구</span><span><button type="button" data-detach-tools title="별도 창으로 꺼내 편집기 바깥으로 이동">별도 창</button><button type="button" data-fold-tools></button><button type="button" data-close-tools>닫기</button></span></header><div class="battle-floating-body"></div><button type="button" class="battle-floating-resize" aria-label="편집 도구 크기 조절" title="드래그하여 크기 조절">◢</button>';
  const header=root.querySelector('header'),body=root.querySelector('.battle-floating-body');
  const fold=root.querySelector('[data-fold-tools]'),resize=root.querySelector('.battle-floating-resize');
  function paint(){
    Object.assign(panel,panelBounds(panel,view.innerWidth,view.innerHeight));
    Object.assign(root.style,{left:panel.x+'px',top:panel.y+'px',width:panel.width+'px',height:(panel.collapsed?36:panel.height)+'px'});
    body.hidden=panel.collapsed;resize.hidden=panel.collapsed;
    fold.textContent=panel.collapsed?'펼치기':'접기';fold.setAttribute('aria-expanded',String(!panel.collapsed));
  }
  fold.onclick=()=>{panel.collapsed=!panel.collapsed;paint();};
  root.querySelector('[data-close-tools]').onclick=()=>{panel.closed=true;root.hidden=true;};
  root.querySelector('[data-detach-tools]').onclick=bindDetached(root,state,isCurrent);
  const restore=root.parentElement.querySelector('[data-open-tools]');
  if(restore)restore.onclick=()=>{panel.closed=false;panel.collapsed=false;if(panel.detached)state.toolsPeer.detach();else{root.hidden=false;paint();}};
  function pointer(node,mode){
    node.onpointerdown=e=>{
      if(e.button!==0||(mode==='move'&&e.target.closest('button')))return;
      e.preventDefault();const start={...panel},x=e.clientX,y=e.clientY;
      const control=new AbortController();node.setPointerCapture(e.pointerId);
      node.addEventListener('pointermove',event=>{
        if(event.pointerId!==e.pointerId)return;
        if(mode==='move'){panel.x=start.x+event.clientX-x;panel.y=start.y+event.clientY-y;}
        else {panel.width=start.width+event.clientX-x;panel.height=start.height+event.clientY-y;}
        paint();
      },{signal:control.signal});
      const stop=()=>{control.abort();if(node.hasPointerCapture(e.pointerId))node.releasePointerCapture(e.pointerId);};
      for(const kind of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(kind,stop,{once:true,signal:control.signal});
    };
  }
  pointer(header,'move');pointer(resize,'resize');
  header.onkeydown=e=>{
    if(e.target!==header||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();const step=e.shiftKey?20:5;
    panel.x+=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0;
    panel.y+=e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0;paint();
  };
  resize.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();const step=e.shiftKey?20:5;
    panel.width+=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0;
    panel.height+=e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0;paint();
  };
  paint();return body;
}
