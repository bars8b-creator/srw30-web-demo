import {tileAt} from './grid_geometry.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const identity=doc=>JSON.stringify([doc?.project_id,doc?.story_protagonist,doc?.battle_workspace?.mission_id,doc?.battle_workspace?.editor_story_protagonist,doc?.battle_workspace?.source_context]);
export function preparePlacementWindow(state,doc){
 const key=identity(doc);
 if(state.placementWindow?.owner!==key)state.placementWindow={owner:key,open:true,panels:true,maximized:false,pane:'properties',scroll:{x:0,y:0}};
 return state.placementWindow;
}
const selectionKey=state=>JSON.stringify([state.mapId??'',state.wave]);
export function rememberPlacementSelection(state,units){
 const ui=state.placementWindow;if(!ui)return;
 ui.selections??=new Map();
 const unit=units.find(row=>row.unit_instance_id===state.unit);
 ui.selections.set(selectionKey(state),{unit:unit?.unit_instance_id??null,tile:state.tile?{...state.tile}:null,settings:state.settings,unitQuery:state.unitQuery??'',indexMode:state.indexMode});
}
export function restorePlacementSelection(state,units){
 const saved=state.placementWindow?.selections?.get(selectionKey(state));
 const unit=units.find(row=>row.unit_instance_id===saved?.unit)??units[0];
 const cell=saved?.settings==='cell'&&Number.isInteger(saved.tile?.x)&&Number.isInteger(saved.tile?.y);
 state.unit=cell?null:unit?.unit_instance_id;state.tile=cell?{...saved.tile}:unit?{x:unit.x,y:unit.y}:null;
 state.settings=saved?.settings??state.settings??'unit';state.unitQuery=saved?.unitQuery??'';state.indexMode=saved?.indexMode??'list';state.indexOpen=true;state.moveMode=false;
}
// Read-only UI context for the current 02 selection; never added to a document/API.
export function placementContext(doc,state,group,units){
 const w=doc?.battle_workspace;if(state.part!=='battle'||!w||!group||group.id!==state.wave||doc.mission_id&&doc.mission_id!==w.mission_id)return null;
 const unit=units.find(row=>row.unit_instance_id===state.unit),refs=[...(group.wave_refs??[])];
 return {project_id:doc.project_id,mission_id:w.mission_id,part:'battle',part_number:'02',protagonist:doc.story_protagonist,source_context:structuredClone(w.source_context??null),map_id:state.mapId??null,
  group_id:group.id,wave_refs:refs,event_refs:[...new Set((w.battle?.waves??[]).filter(row=>refs.includes(row.wave_id)).map(row=>row.event_ref).filter(Boolean))],
  unit_instance_id:unit?.unit_instance_id??null,unit_wave_refs:[...(unit?.wave_refs??[])],unit_deleted:unit?.editor_deleted===true};
}
export function placementTile(map,vb,box,x,y){
 if(!map||!vb||!box.width||!box.height)return null;
 return tileAt(map,vb.x+(x-box.left)/box.width*vb.width,vb.y+(y-box.top)/box.height*vb.height);
}
// Wheel modifiers are never forged: only the existing Ctrl handler changes zoom.
export function placementWheelEvent(event){return event;}
export function placementWindowMarkup({mission,waves,wave}){
 return `<div class="studio-window-titlebar placement-titlebar"><h2>02 전투 맵 · 배치</h2><div class="studio-window-actions"><button type="button" data-placement-max aria-label="배치창 확대" aria-pressed="false">□</button><button type="button" data-placement-close aria-label="배치창 닫기">×</button></div></div>
 <div class="placement-toolbar"><strong class="placement-mission" title="${esc(mission)}">${esc(mission)}</strong><label>차수<select data-placement-wave aria-label="편집할 배치 차수">${waves.map(row=>`<option value="${esc(row.id)}" ${row.id===wave?'selected':''}>${esc(row.name)}</option>`).join('')}</select></label><div data-placement-map-picker></div><div data-placement-zoom></div><button type="button" data-placement-panels aria-expanded="true">오른쪽 접기</button><div data-placement-history></div><button type="button" data-placement-save>다른 이름으로 저장</button></div>
 <p class="placement-notice" role="status" hidden></p>
 <div class="placement-layout"><main class="placement-canvas" aria-label="전투맵 배치 작업 영역"></main><aside class="placement-inspector" aria-label="배치 목록과 편집"><nav class="placement-panel-tabs" role="tablist" aria-label="배치 패널"><button type="button" id="placement-tab-roster" role="tab" aria-controls="placement-pane-roster" data-placement-pane="roster">배치 목록</button><button type="button" id="placement-tab-properties" role="tab" aria-controls="placement-pane-properties" data-placement-pane="properties">편집</button></nav><section id="placement-pane-roster" class="placement-roster" role="tabpanel" aria-labelledby="placement-tab-roster"></section><section id="placement-pane-properties" class="placement-properties" role="tabpanel" aria-labelledby="placement-tab-properties"></section></aside></div><footer class="placement-footer"><span class="placement-input-help">휠: 세로 이동 · Ctrl+휠: 확대/축소 · Space+드래그: 지도 이동</span><div data-placement-selection></div></footer>`;
}
// Capture only display state before the existing renderer replaces its nodes.
export function rememberPlacementWindow(container,state){
 const ui=state.placementWindow;if(!ui)return;
 const scroll=container.querySelector('.grid-scroll');if(scroll)ui.scroll={x:scroll.scrollLeft,y:scroll.scrollTop};
 const activePane=container.querySelector(ui.pane==='roster'?'.placement-roster':'.placement-properties');if(activePane&&ui.panels)ui[ui.pane+'Scroll']=activePane.scrollTop;
 const focus=container.ownerDocument?.activeElement;if(focus?.id&&container.contains(focus))ui.focus=focus.id;
 state.placementDispose?.();state.placementDispose=null;
}
export function mountPlacementWindow({container,state,getDocument,waves,wave,onWave,moveUnit,map,units=[],context=null,notify=()=>{}}){
 const doc=container.ownerDocument,view=doc.defaultView,ui=preparePlacementWindow(state,getDocument());
 const abort=new view.AbortController(),signal=abort.signal;let clearMapGesture=()=>{},mapHandActive=()=>false;
 const dialog=doc.createElement('dialog');dialog.className='studio-window placement-window';dialog.dataset.windowControls='true';dialog.setAttribute('aria-label','02 전투 맵 배치 편집창');
 if(context){ui.context=context;dialog.dataset.placementContext=JSON.stringify(context);}
 dialog.studioWindowGeometry=ui.geometry??={};
 const mission=doc.getElementById('mission-label')?.textContent?.trim()||getDocument()?.mission_id||getDocument()?.battle_workspace?.mission_id||'선택 미션';
 dialog.innerHTML=placementWindowMarkup({mission,waves,wave});
 const list=dialog.querySelector('.placement-roster'),canvas=dialog.querySelector('.placement-canvas'),props=dialog.querySelector('.placement-properties');
 const selectedKey=JSON.stringify([state.mapId??'',state.wave??wave,state.unit??null]);
 if(ui.selectedKey!==undefined&&ui.selectedKey!==selectedKey){ui.pane='properties';ui.panels=true;}ui.selectedKey=selectedKey;
 const original=[...container.children],index=container.querySelector('.unit-index'),panel=container.querySelector('.battle-unit-editor-below');
 if(index){list.append(index);const results=index.querySelector('.unit-index-results');if(results){results.setAttribute('role','region');results.setAttribute('aria-label','현재 차수의 편성 목록');}const input=index.querySelector('#battle-unit-search');input?.setAttribute('role','searchbox');input?.removeAttribute('aria-haspopup');}
 if(panel)props.append(panel);
 const originalWaveEntry=container.querySelector('[data-op="original-wave"]');
 if(originalWaveEntry){
  originalWaveEntry.id='placement-original-wave';
  originalWaveEntry.setAttribute('aria-controls','placement-pane-properties');
  dialog.querySelector('.placement-panel-tabs').after(originalWaveEntry);
  originalWaveEntry.addEventListener('click',()=>{
   ui.pane='properties';ui.panels=true;ui.propertiesScroll=0;props.scrollTop=0;
  },{capture:true,signal});
 }
 const zoom=container.querySelector('.grid-zoom-controls');if(zoom)dialog.querySelector('[data-placement-zoom]').append(zoom);
 for(const selector of ['.grid-controls','.grid-minimap-panel','.grid-note','.grid-hint','[data-map-image-status]','.grid-scroll']){
  const element=container.querySelector(selector);if(element)canvas.append(element);
 }
 const selected=container.querySelector('.grid-selection');if(selected)dialog.querySelector('[data-placement-selection]').append(selected);
 const oldHistory=container.querySelectorAll('.battle-toolbar [data-op="undo"],.battle-toolbar [data-op="redo"]');
 const history=dialog.querySelector('[data-placement-history]');oldHistory.forEach(button=>history.append(button));
 const extra=doc.createElement('details');extra.className='placement-extra';extra.innerHTML='<summary>차수 안내·기존 배치 설정</summary>';
 for(const element of original)if(element.parentElement===container)extra.append(element);
 list.append(extra);
 const openButton=doc.createElement('button');openButton.type='button';openButton.className='placement-launcher';openButton.textContent='배치 편집창 열기';
 container.append(openButton,dialog);
 // The existing map selector is moved, never copied, and restored before redraw.
 const mapPicker=container.parentElement?.querySelector(':scope>.battle-map-toolbar');
 if(mapPicker)dialog.querySelector('[data-placement-map-picker]').append(mapPicker);
 const notice=dialog.querySelector('.placement-notice'),save=dialog.querySelector('[data-placement-save]');
 const sourceSave=doc.getElementById('save-as');
 const proxies=[];
 if(!oldHistory.length)for(const action of ['undo','redo']){
  const button=doc.createElement('button');button.type='button';button.textContent=action==='undo'?'↶':'↷';button.setAttribute('aria-label',action==='undo'?'현재 편집 실행취소':'현재 편집 다시실행');history.append(button);proxies.push([button,doc.getElementById('chart-'+action)]);
 }
 proxies.push([save,sourceSave]);
 for(const [button,source] of proxies)button.addEventListener('click',()=>{if(source&&!source.disabled)source.click();},{signal});
 const sourceNotice=doc.getElementById('notice');
 function sync(){
  for(const [button,source] of proxies){
   const disabled=!source||source.disabled;
   if(button.disabled!==disabled)button.disabled=disabled;
  }
  const message=[...(sourceNotice?.childNodes??[])]
   .filter(node=>!node.matches?.('.notice-actions,.notice-close'))
   .map(node=>node.textContent).join('').trim();
  const hidden=!sourceNotice||sourceNotice.hidden||!message;
  if(notice.textContent!==message)notice.textContent=message;
  if(notice.hidden!==hidden)notice.hidden=hidden;
 }
 const observer=new view.MutationObserver(sync);
 for(const [,source] of proxies)if(source)observer.observe(source,{attributes:true,attributeFilter:['disabled']});
 if(sourceNotice)observer.observe(sourceNotice,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true,characterData:true});
 sync();
 function paint(){
  for(const [name,node] of [['roster',list],['properties',props]])if(!node.hidden&&node.dataset.visible==='true'&&view.getComputedStyle(node).display!=='none')ui[name+'Scroll']=node.scrollTop;
  const viewport=dialog.querySelector('.grid-scroll'),grid=dialog.querySelector('#battle-grid'),box=grid?.getBoundingClientRect();
  const anchor=dialog.open&&viewport&&box?.width&&box?.height?{x:(viewport.scrollLeft+viewport.clientWidth/2)/box.width,y:(viewport.scrollTop+viewport.clientHeight/2)/box.height}:null;
  dialog.classList.toggle('studio-window-expanded',ui.maximized);dialog.classList.toggle('placement-panels-hidden',!ui.panels);dialog.dataset.pane=ui.pane;
  const max=dialog.querySelector('[data-placement-max]');max.textContent=ui.maximized?'▣':'□';max.setAttribute('aria-label',ui.maximized?'배치창 이전 크기로 복원':'배치창 확대');max.setAttribute('aria-pressed',String(ui.maximized));
  const panels=dialog.querySelector('[data-placement-panels]');panels.textContent=ui.panels?'오른쪽 접기':'오른쪽 펼치기';panels.setAttribute('aria-expanded',String(ui.panels));
  for(const [name,node] of [['roster',list],['properties',props]]){node.hidden=name!==ui.pane;node.dataset.visible=String(!node.hidden);if(!node.hidden)node.scrollTop=ui[name+'Scroll']??0;}
  dialog.querySelectorAll('[data-placement-pane]').forEach(b=>{const active=b.dataset.placementPane===ui.pane;b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;});
  view.requestAnimationFrame(()=>{if(!dialog.open||!dialog.isConnected)return;if(anchor&&viewport&&grid){const next=grid.getBoundingClientRect();ui.scroll={x:Math.max(0,anchor.x*next.width-viewport.clientWidth/2),y:Math.max(0,anchor.y*next.height-viewport.clientHeight/2)};}restoreViewport();});
 }
 function restoreViewport(){
  const scroll=dialog.querySelector('.grid-scroll'),mapElement=dialog.querySelector('#battle-grid');if(!scroll)return;
  const unit=units.find(row=>row.unit_instance_id===state.unit);
  if(unit&&ui.revealedUnit!==state.unit&&mapElement){const box=mapElement.getBoundingClientRect(),vb=mapElement.viewBox.baseVal;
   ui.scroll={x:Math.max(0,(unit.x+.5-vb.x)/vb.width*box.width-scroll.clientWidth/2),y:Math.max(0,(unit.y+.5-vb.y)/vb.height*box.height-scroll.clientHeight/2)};ui.revealedUnit=state.unit;
  }
  scroll.scrollLeft=ui.scroll.x;scroll.scrollTop=ui.scroll.y;scroll.dispatchEvent(new view.Event('scroll'));
 }
 function show(){
  if(!ui.open||!dialog.isConnected||identity(getDocument())!==ui.owner)return;
  const nested=[...doc.querySelectorAll('dialog[open]')].find(el=>el!==dialog&&el.matches(':modal'));
  if(nested){nested.addEventListener('close',()=>view.queueMicrotask(show),{once:true,signal});return;}
  if(!dialog.open)dialog.showModal();
  restoreViewport();if(ui.focus&&/^[A-Za-z0-9_-]+$/.test(ui.focus)){const el=dialog.querySelector('#'+ui.focus);el?.focus({preventScroll:true});}
 }
 function close(){clearMapGesture();ui.open=false;dialog.close();openButton.focus({preventScroll:true});}
 dialog.querySelector('[data-placement-close]').addEventListener('click',close,{signal});
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();},{signal});
 openButton.addEventListener('click',()=>{ui.open=true;show();},{signal});
 dialog.querySelector('[data-placement-max]').addEventListener('click',()=>{ui.maximized=!ui.maximized;paint();restoreViewport();},{signal});
 dialog.querySelector('[data-placement-panels]').addEventListener('click',()=>{ui.panels=!ui.panels;paint();},{signal});
 dialog.querySelector('[data-open-tools]')?.addEventListener('click',()=>{ui.panels=true;ui.pane='properties';paint();},{signal});
 // Observe selection intent before the existing handlers redraw their owning document.
 const showUnitEditor=event=>{if(event.target.closest('.grid-scroll')&&mapHandActive())return;if(event.target.closest('[data-unit],g.grid-unit[data-cell],[data-detail-unit]')){ui.pane='properties';ui.panels=true;paint();}};
 dialog.addEventListener('click',showUnitEditor,{capture:true,signal});
 dialog.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')showUnitEditor(event);},{capture:true,signal});
 for(const [name,node] of [['roster',list],['properties',props]])node.addEventListener('scroll',()=>{if(!node.hidden)ui[name+'Scroll']=node.scrollTop;},{passive:true,signal});
 dialog.querySelector('.placement-panel-tabs').addEventListener('keydown',event=>{const tabs=[...dialog.querySelectorAll('[data-placement-pane]')],index=tabs.indexOf(event.target);if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].click();tabs[next].focus({preventScroll:true});},{signal});
 dialog.querySelector('[data-placement-wave]').addEventListener('change',event=>onWave(event.target.value),{signal});
 dialog.querySelectorAll('[data-placement-pane]').forEach(button=>button.addEventListener('click',()=>{ui.pane=button.dataset.placementPane;ui.panels=true;paint();},{signal}));
 dialog.addEventListener('keydown',event=>{
  if(event.key==='F11'){event.preventDefault();ui.maximized=!ui.maximized;paint();return;}
  if(event.target.closest('input,select,textarea,[contenteditable="true"]'))return;
  if(event.key==='Tab'&&!event.shiftKey&&event.target===dialog.querySelector('#battle-grid')){event.preventDefault();ui.panels=!ui.panels;paint();}
 },{signal});
 const scroll=dialog.querySelector('.grid-scroll'),svg=dialog.querySelector('#battle-grid');
 if(scroll){scroll.addEventListener('scroll',()=>{ui.scroll={x:scroll.scrollLeft,y:scroll.scrollTop};},{passive:true,signal});}
 if(svg){
  svg.setAttribute('tabindex','0');
  let drag=null,suppress=false,spaceHeld=false,hover=false,handClick=false;
  mapHandActive=()=>spaceHeld||handClick||drag?.hand===true;
  const editable='input,select,textarea,button,a,[contenteditable="true"],.studio-window-titlebar,[data-window-resize]';
  const isSpace=event=>event.code==='Space'||event.key===' ';
  const handCursor=()=>{scroll.classList.toggle('placement-hand-ready',spaceHeld);scroll.classList.toggle('placement-hand-dragging',drag?.hand===true);};
  const cancelPointer=()=>{const old=drag;drag=null;svg.classList.remove('placement-dragging');if(old&&svg.hasPointerCapture(old.pointer))svg.releasePointerCapture(old.pointer);handCursor();};
  clearMapGesture=()=>{spaceHeld=false;hover=false;cancelPointer();handCursor();};
  const scope=event=>{const target=event.target,inside=scroll.contains(target);return dialog.open&&(inside||hover)&&!target.closest?.(editable)&&(inside||target===doc.body||target===doc.documentElement)&&![...doc.querySelectorAll('dialog[open]')].some(d=>d!==dialog&&d.matches(':modal'));};
  scroll.title='휠: 세로 이동 · Ctrl+휠: 커서 기준 확대/축소 · Space를 누른 채 끌기: 지도 이동';
  scroll.addEventListener('pointerenter',()=>{hover=true;},{signal});scroll.addEventListener('pointerleave',()=>{hover=false;},{signal});scroll.addEventListener('pointermove',()=>{hover=true;},{passive:true,signal});
  doc.addEventListener('keydown',event=>{if(!isSpace(event)||!scope(event))return;event.preventDefault();event.stopImmediatePropagation();if(event.repeat&&!spaceHeld)return;spaceHeld=true;handCursor();},{capture:true,signal});
  doc.addEventListener('keyup',event=>{if(!isSpace(event)||!spaceHeld)return;event.preventDefault();event.stopImmediatePropagation();spaceHeld=false;if(drag?.hand)cancelPointer();handCursor();},{capture:true,signal});
  doc.addEventListener('focusin',event=>{if(!scroll.contains(event.target))clearMapGesture();},{signal});
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clearMapGesture();},{signal});
  view.addEventListener('blur',clearMapGesture,{signal});dialog.addEventListener('close',clearMapGesture,{signal});
  const point=event=>{
   const ctm=svg.getScreenCTM?.();if(ctm){const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const q=p.matrixTransform(ctm.inverse());return tileAt(map,q.x,q.y);}
   return placementTile(map,svg.viewBox.baseVal,svg.getBoundingClientRect(),event.clientX,event.clientY);
  };
  svg.addEventListener('click',event=>{if(suppress||mapHandActive()){event.preventDefault();event.stopImmediatePropagation();suppress=false;handClick=false;}},{capture:true,signal});
  svg.addEventListener('pointerdown',event=>{
   if(event.button!==0)return;suppress=false;handClick=false;if(event.target.closest('[data-detail-unit],button,input,select,textarea,a'))return;
   const hand=spaceHeld;if(hand){event.preventDefault();event.stopPropagation();handClick=true;}
   const mark=hand?null:event.target.closest('g.grid-unit[data-cell]');let id=null;
   if(mark){const [x,y]=mark.dataset.cell.split(',').map(Number),hits=units.filter(u=>!u.editor_deleted&&u.x===x&&u.y===y);id=hits.find(u=>u.unit_instance_id===state.unit)?.unit_instance_id??(hits.length===1?hits[0].unit_instance_id:null);if(!id)return;}
   drag={pointer:event.pointerId,x:event.clientX,y:event.clientY,left:scroll.scrollLeft,top:scroll.scrollTop,id,hand,owner:getDocument(),moved:false};if(hand)svg.setPointerCapture(event.pointerId);handCursor();
  },{signal});
  svg.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.pointer)return;const moved=Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>6;if(moved&&!drag.moved){drag.moved=true;svg.setPointerCapture(event.pointerId);}if(drag.moved||drag.hand){if(!drag.id){scroll.scrollLeft=drag.left+drag.x-event.clientX;scroll.scrollTop=drag.top+drag.y-event.clientY;}svg.classList.add('placement-dragging');}},{signal});
  const finish=event=>{
   if(!drag||event.pointerId!==drag.pointer)return;const current=drag;drag=null;svg.classList.remove('placement-dragging');handCursor();
   if(svg.hasPointerCapture(event.pointerId))svg.releasePointerCapture(event.pointerId);
   if(event.type!=='pointerup'){spaceHeld=false;handCursor();return;}if(current.hand){handClick=true;return;}if(!current.moved)return;suppress=true;
   if(current.id){try{if(getDocument()!==current.owner)throw Error('문서가 바뀌어 이전 이동을 반영하지 않았습니다.');const bounds=scroll.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>=bounds.right||event.clientY<bounds.top||event.clientY>=bounds.bottom)throw Error('지도 작업 영역 안에서 배치를 놓아 주세요.');const tile=point(event);if(!tile)throw Error('맵 격자 범위 안의 칸을 선택하세요.');moveUnit(current.id,tile.x,tile.y);}catch(error){notify(error.message,true);}}
  };
  svg.addEventListener('pointerup',finish,{signal});svg.addEventListener('pointercancel',finish,{signal});svg.addEventListener('lostpointercapture',event=>{if(drag?.pointer===event.pointerId&&(drag.hand||drag.moved)&&!svg.hasPointerCapture(event.pointerId))clearMapGesture();},{signal});
 }
 state.placementDispose=()=>{clearMapGesture();observer.disconnect();abort.abort();if(mapPicker?.isConnected&&container.isConnected)container.before(mapPicker);};
 paint();show();return dialog;
}
