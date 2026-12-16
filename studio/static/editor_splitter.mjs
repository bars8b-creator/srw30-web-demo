const MIN_CENTER=360,MIN_RIGHT=260,DEFAULT_RIGHT=350;
export function splitWidths(total,right=DEFAULT_RIGHT){
  if(!Number.isFinite(total)||total<MIN_CENTER+MIN_RIGHT)return null;
  right=Number.isFinite(right)?right:DEFAULT_RIGHT;
  right=Math.round(Math.max(MIN_RIGHT,Math.min(total-MIN_CENTER,right)));
  return {center:Math.round(total-right),right,minRight:MIN_RIGHT,maxRight:Math.floor(total-MIN_CENTER)};
}
export function rightWidthAtPointer(total,startRight,startX,currentX){
  return splitWidths(total,startRight+startX-currentX)?.right??startRight;
}
export function attachEditorSplitter({editor,handle,center,properties,win=window,root=document.documentElement}){
  if(!editor||!handle||!center||!properties)return ()=>{};
  editor.classList.add('resizable-editor');
  let drag=null,wanted=DEFAULT_RIGHT;const subscriptions=[];
  const listen=(target,event,fn)=>{target.addEventListener(event,fn);subscriptions.push([target,event,fn]);};
  const total=()=>center.getBoundingClientRect().width+properties.getBoundingClientRect().width;
  const enabled=()=>win.matchMedia('(min-width:1051px)').matches&&!!splitWidths(total(),wanted);
  const apply=(requested=wanted)=>{
    if(!enabled()){handle.setAttribute('aria-disabled','true');return;}
    const widths=splitWidths(total(),requested);wanted=widths.right;
    editor.style.setProperty('--properties-width',widths.right+'px');
    handle.setAttribute('aria-disabled','false');
    handle.setAttribute('aria-valuemin',MIN_CENTER);
    handle.setAttribute('aria-valuemax',Math.floor(total()-MIN_RIGHT));
    handle.setAttribute('aria-valuenow',widths.center);
    handle.setAttribute('aria-valuetext',`중앙 ${widths.center}px · 우측 ${widths.right}px`);
  };
  const end=()=>{
    if(drag&&handle.hasPointerCapture?.(drag.id))handle.releasePointerCapture(drag.id);
    drag=null;root.classList.remove('editor-is-resizing');
  };
  listen(handle,'pointerdown',event=>{
    if(event.button!==0||!enabled()||!Number.isFinite(event.clientX))return;
    event.preventDefault();drag={id:event.pointerId,x:event.clientX,right:properties.getBoundingClientRect().width};
    try{handle.setPointerCapture?.(event.pointerId);}catch{/* Window listeners still release the drag. */}
    root.classList.add('editor-is-resizing');
  });
  listen(win,'pointermove',event=>{
    if(!drag||drag.id!==event.pointerId||!Number.isFinite(event.clientX))return;
    if(!enabled()){end();return;}
    event.preventDefault();apply(rightWidthAtPointer(total(),drag.right,drag.x,event.clientX));
  });
  for(const event of ['pointerup','pointercancel'])listen(win,event,e=>{if(drag?.id===e.pointerId)end();});
  listen(win,'blur',end);
  listen(handle,'lostpointercapture',end);
  listen(handle,'dblclick',()=>apply(DEFAULT_RIGHT));
  listen(handle,'keydown',event=>{
    if(!enabled())return;
    const bounds=splitWidths(total(),wanted),step=event.shiftKey?48:24;
    const value={ArrowLeft:wanted+step,ArrowRight:wanted-step,Home:bounds.maxRight,End:bounds.minRight}[event.key];
    if(value===undefined)return;event.preventDefault();apply(value);
  });
  listen(win,'resize',()=>{end();apply();});
  const observer=win.ResizeObserver?new win.ResizeObserver(()=>apply()):null;
  observer?.observe(editor);apply();
  return ()=>{end();observer?.disconnect();for(const [target,event,fn] of subscriptions)target.removeEventListener(event,fn);};
}
