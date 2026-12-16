const managers=new WeakMap();
const finite=(value,fallback)=>Number.isFinite(Number(value))?Number(value):fallback;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
export function windowLimits(viewport,minimum={}){
 const width=Math.max(1,finite(viewport.width,1)),height=Math.max(1,finite(viewport.height,1)),gap=Math.min(8,width/4,height/4);
 return {width,height,gap,minWidth:Math.min(width-2*gap,Math.max(1,finite(minimum.width,320))),minHeight:Math.min(height-2*gap,Math.max(1,finite(minimum.height,160)))};
}
export function boundWindowRect(rect,viewport,minimum={}){
 const v=windowLimits(viewport,minimum),width=clamp(finite(rect.width,v.minWidth),v.minWidth,v.width-2*v.gap),height=clamp(finite(rect.height,v.minHeight),v.minHeight,v.height-2*v.gap);
 return {x:clamp(finite(rect.x,v.gap),v.gap,v.width-v.gap-width),y:clamp(finite(rect.y,v.gap),v.gap,v.height-v.gap-height),width,height};
}
export function resizeWindowRect(rect,edge,dx,dy,viewport,minimum={}){
 const v=windowLimits(viewport,minimum),r=boundWindowRect(rect,viewport,minimum);let x=r.x,y=r.y,right=x+r.width,bottom=y+r.height;
 if(edge.includes('w'))x=clamp(x+finite(dx,0),v.gap,right-v.minWidth);
 if(edge.includes('e'))right=clamp(right+finite(dx,0),x+v.minWidth,v.width-v.gap);
 if(edge.includes('n'))y=clamp(y+finite(dy,0),v.gap,bottom-v.minHeight);
 if(edge.includes('s'))bottom=clamp(bottom+finite(dy,0),y+v.minHeight,v.height-v.gap);
 return {x,y,width:right-x,height:bottom-y};
}
const edges={n:'위',ne:'오른쪽 위',e:'오른쪽',se:'오른쪽 아래',s:'아래',sw:'왼쪽 아래',w:'왼쪽',nw:'왼쪽 위'};
const interactive='button,input,select,textarea,a,summary,[contenteditable="true"],[data-no-window-drag],.studio-window-actions';
export function mountDialogWindows(doc=globalThis.document){
 if(!doc?.documentElement)return;
 if(doc.__srwStudioWindowManager)return doc.__srwStudioWindowManager;
 if(managers.has(doc))return managers.get(doc);
 if(!doc.body){doc.addEventListener('DOMContentLoaded',()=>mountDialogWindows(doc),{once:true});return;}
 const view=doc.defaultView;if(!view)return;
 doc.documentElement.dataset.studioWindowControls='true';
 if(!doc.querySelector('link[data-studio-window-style]')){const link=doc.createElement('link');link.rel='stylesheet';link.href='/srw30-web-demo/studio/static/dialog-windows.css';link.dataset.studioWindowStyle='true';doc.head.append(link);}
 const records=new Map(),frames=new WeakSet();let active=null,queued=false;
 const viewport=()=>({width:view.innerWidth,height:view.innerHeight});
 const read=element=>{const r=element.getBoundingClientRect();return {x:r.left,y:r.top,width:r.width,height:r.height};};
 const minimum=element=>{const sizes=element.matches('.placement-window')?[600,420]:element.matches('.event-dialogue-window')?[640,500]:element.matches('.map-replacement-window')?[560,420]:element.matches('.unit-details-modal')?[480,400]:element.matches('.robot-info-modal')?[420,300]:[320,160];return {width:finite(element.dataset.windowMinWidth,sizes[0]),height:finite(element.dataset.windowMinHeight,sizes[1])};};
 function place(record,rect){
  if(!record.element.isConnected||!view.innerWidth||!view.innerHeight)return;
  const element=record.element,r=boundWindowRect(rect,viewport(),minimum(element));
  record.rect=r;element.dataset.windowGeometry='true';
  for(const [key,value] of Object.entries(r)){const name='--studio-window-'+key,text=value+'px';if(element.style.getPropertyValue(name)!==text)element.style.setProperty(name,text);}
  if(!record.expanded)record.normal={...r};if(record.store){record.store.rect={...r};if(record.normal)record.store.normal={...record.normal};}
  // Existing map/minimap listeners only refresh display state on scroll.
  for(const scroll of element.querySelectorAll('.grid-scroll'))scroll.dispatchEvent(new view.Event('scroll'));
  element.dispatchEvent(new view.Event('studio-window-resize'));
 }
 function sync(record){
  if(!record)return;const element=record.element;if(!element.isConnected)return;
  const expanded=element.classList.contains('studio-window-expanded');
  if(expanded!==record.expanded){
   if(expanded){record.normal??=record.rect??read(element);record.expanded=true;}
   else {record.expanded=false;if(record.normal)place(record,record.normal);}
  }
  if(!element.open)return;
  if(expanded&&!record.normal){element.classList.remove('studio-window-expanded');const natural=read(element);element.classList.add('studio-window-expanded');record.normal=natural.width&&natural.height?natural:{x:24,y:24,width:view.innerWidth*.85,height:view.innerHeight*.85};}
  if(expanded)place(record,{x:8,y:8,width:view.innerWidth-16,height:view.innerHeight-16});
  else if(record.rect)place(record,record.rect);
  else {const r=read(element),v=viewport();if(r.width&&r.height&&(r.x<0||r.y<0||r.x+r.width>v.width||r.y+r.height>v.height))place(record,r);}
 }
 function end(){
  if(!active)return;const previous=active;active=null;previous.control.abort();
  if(previous.node.hasPointerCapture?.(previous.pointer))previous.node.releasePointerCapture(previous.pointer);
  doc.documentElement.classList.remove('studio-window-gesturing');previous.record.element.classList.remove('studio-window-moving','studio-window-sizing');
 }
 function begin(event,record,edge){
  if(event.button!==0||event.isPrimary===false||!record.element.open||active||!record.element.isConnected)return;
  if(!edge&&event.target.closest(interactive))return;
  if(record.expanded){if(edge)return;record.zoom?.click();sync(record);if(record.expanded)return;}
  const node=event.currentTarget,element=record.element,start=boundWindowRect(read(element),viewport(),minimum(element)),control=new view.AbortController();
  active={record,node,pointer:event.pointerId,control};event.preventDefault();event.stopPropagation();place(record,start);
  doc.documentElement.classList.add('studio-window-gesturing');element.classList.add(edge?'studio-window-sizing':'studio-window-moving');node.setPointerCapture?.(event.pointerId);
  const x=event.clientX,y=event.clientY;
  node.addEventListener('pointermove',next=>{if(!active||next.pointerId!==event.pointerId)return;if(!element.isConnected||!element.open){end();return;}const dx=next.clientX-x,dy=next.clientY-y;place(record,edge?resizeWindowRect(start,edge,dx,dy,viewport(),minimum(element)):{...start,x:start.x+dx,y:start.y+dy});},{signal:control.signal});
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(kind,next=>{if(next.pointerId===event.pointerId)end();},{signal:control.signal});
 }
 function geometry(element,bar){
  let record=records.get(element);if(!record){const parent=[...records.values()].filter(r=>r.element.open&&r.element!==element).at(-1),store=element.studioWindowGeometry??(parent?.store?((parent.store.children??=new Map()).get(element.className+'|'+element.getAttribute('aria-label'))??(()=>{const value={};parent.store.children.set(element.className+'|'+element.getAttribute('aria-label'),value);return value;})()):null);record={element,store,expanded:element.classList.contains('studio-window-expanded'),bar:null,normal:store?.normal?{...store.normal}:null,rect:store?.rect?{...store.rect}:null};records.set(element,record);element.addEventListener('close',()=>{if(active?.record===record)end();});}
  if(record.bar!==bar){
   record.binding?.abort();record.binding=new view.AbortController();const signal=record.binding.signal;record.bar=bar;
   record.zoom=bar.querySelector('[data-placement-max],.studio-window-actions>button[aria-pressed]');
   bar.dataset.windowMoveHandle='true';if(!bar.hasAttribute('tabindex'))bar.tabIndex=0;bar.title='제목줄을 끌어 이동 · Alt+방향키';bar.addEventListener('pointerdown',event=>begin(event,record,''),{signal});
   // Preserve custom titlebar owners, including the placement window's own maximize state.
   record.zoom?.addEventListener('click',()=>{if(!element.classList.contains('studio-window-expanded'))record.normal=record.rect??read(element);},{capture:true,signal});
   bar.addEventListener('keydown',event=>{if(event.target!==bar||!event.altKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||record.expanded)return;event.preventDefault();const r=record.rect??read(element),step=event.shiftKey?20:5;place(record,{...r,x:r.x+(event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0),y:r.y+(event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0)});},{signal});
  }
  for(const [edge,label] of Object.entries(edges))if(!element.querySelector(':scope>[data-window-resize="'+edge+'"]')){
   const grip=doc.createElement('span');grip.className='studio-window-resize';grip.dataset.windowResize=edge;grip.setAttribute('role','button');grip.tabIndex=0;grip.setAttribute('aria-label',label+' 방향 크기 조절');grip.title=label+' 크기 조절';element.append(grip);
   grip.addEventListener('pointerdown',event=>begin(event,record,edge));
   grip.addEventListener('keydown',event=>{if(record.expanded||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();event.stopPropagation();const step=event.shiftKey?20:5;place(record,resizeWindowRect(record.rect??read(element),edge,event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0,event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0,viewport(),minimum(element)));});
  }
  sync(record);
 }
 function decorate(dialog){
  let bar=dialog.querySelector(':scope>.studio-window-titlebar');if(!dialog.classList.contains('studio-window'))dialog.classList.add('studio-window');
  if(!bar){
   dialog.dataset.windowControls='true';dialog.classList.add('studio-window');
   const heading=dialog.querySelector('h1,h2,h3'),name=heading?.textContent.trim()||dialog.getAttribute('aria-label')||'설정';
   bar=doc.createElement('div');bar.className='studio-window-titlebar';
   const title=heading??doc.createElement('h2');if(!heading)title.textContent=name;bar.append(title);
   const actions=doc.createElement('div');actions.className='studio-window-actions';
   const zoom=doc.createElement('button');zoom.type='button';zoom.textContent='□';zoom.title=name+' 확대';zoom.setAttribute('aria-label',zoom.title);zoom.setAttribute('aria-pressed','false');
   zoom.onclick=()=>{const expanded=dialog.classList.toggle('studio-window-expanded');zoom.textContent=expanded?'▣':'□';zoom.title=name+' '+(expanded?'이전 크기로 복원':'확대');zoom.setAttribute('aria-label',zoom.title);zoom.setAttribute('aria-pressed',String(expanded));sync(records.get(dialog));};
   const original=[...dialog.querySelectorAll('button')].find(b=>/close/.test(b.id)&&!/notice/.test(b.id));
   const close=original??doc.createElement('button');close.type='button';close.textContent='×';close.title=name+' 닫기';close.setAttribute('aria-label',close.title);
   if(!original)close.onclick=()=>{const cancel=[...dialog.querySelectorAll('button')].find(b=>b!==close&&(/cancel/.test(b.id)||b.dataset.switch==='cancel'||b.value==='cancel'));if(cancel){if(!cancel.disabled)cancel.click();return;}const event=new view.Event('cancel',{cancelable:true});if(dialog.dispatchEvent(event))dialog.close('cancel');};
   actions.append(zoom,close);bar.append(actions);
   const content=doc.createElement('div');content.className='studio-window-content';while(dialog.firstChild)content.append(dialog.firstChild);dialog.append(bar,content);
   dialog.addEventListener('close',()=>{dialog.classList.remove('studio-window-expanded');zoom.textContent='□';zoom.title=name+' 확대';zoom.setAttribute('aria-label',zoom.title);zoom.setAttribute('aria-pressed','false');sync(records.get(dialog));});
  }
  geometry(dialog,bar);
 }
 function apply(){
  queued=false;
  for(const [element,record] of records)if(!element.isConnected){if(active?.record===record)end();record.binding?.abort();records.delete(element);}
  for(const dialog of doc.querySelectorAll('dialog'))decorate(dialog);
  for(const frame of doc.querySelectorAll('iframe')){const attach=()=>{try{if(frame.contentDocument)mountDialogWindows(frame.contentDocument);}catch{/* Cross-origin/native windows keep their own frame controls. */}};if(!frames.has(frame)){frames.add(frame);frame.addEventListener('load',attach);}attach();}
 }
 function schedule(){if(!queued){queued=true;view.queueMicrotask(apply);}}
 const observer=new view.MutationObserver(schedule);observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','open','hidden']});
 view.addEventListener('resize',()=>{end();for(const record of records.values())sync(record);});
 view.addEventListener('blur',end);view.addEventListener('pagehide',end);
 const manager={refresh:apply};managers.set(doc,manager);doc.__srwStudioWindowManager=manager;apply();return manager;
}
if(typeof document!=='undefined')mountDialogWindows();
