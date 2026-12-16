import {koreanMenuName} from '../menu-korean-labels.mjs';
import {tileAt} from './grid_geometry.mjs';
import {ZOOM_LEVELS,zoomPercent,stepGridZoom,wheelZoomDirection} from './grid_zoom.mjs';
import {mountDialogWindows} from '../dialog-windows.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names={cell:'위치',cells:'효과 위치',machines:'배틀 머신',arrival:'결과 등장 위치',actor:'대상 기체',unit:'등장할 편성',source:'출발 위치',destination:'도착 위치'};
export function scenePickSignature(action){const params={...(action?.params??{})};delete params.duration;return JSON.stringify([action?.template_id,params]);}
export function scenePickEnvelope(records,actions,token,sceneId){const indices=[...(records??new Map())].filter(([i,row])=>row.token===token&&(sceneId==null||row.scene_id===sceneId)&&row.signature===scenePickSignature(actions[i])).map(([i])=>i).sort((a,b)=>a-b);return indices.length?{token,action_indices:indices}:null;}
export function scenePickerSlots(action,picker){
 return (picker?.slots?.[action.template_id]??[]).flatMap(slot=>slot.kind==='five_cells'?Array.from({length:5},(_,index)=>({...slot,index,label:(names[slot.key]??'위치')+' '+(index+1)})):[{...slot,label:names[slot.key]??'선택 위치'}]);
}
export function createSceneMapSelection({action,resource,restore=false,hook,sceneId}){
 const {picker,map}=resource??{};
 if(!picker?.token||!map||String(map.map_id)!==String(picker.map_id)||map.cols!==picker.width||map.rows!==picker.height||!Number.isSafeInteger(map.cols)||!Number.isSafeInteger(map.rows)||map.cols<1||map.rows<1)throw Error('현재 지도와 선택 근거가 일치하지 않습니다. 다시 열어 주세요.');
 const slots=scenePickerSlots(action,picker);if(!slots.length)throw Error('이 연출의 지도 선택 항목이 확인되지 않았습니다.');
 const values={};let active=0;
 const deploymentIndex=new Map(),legacy=!Object.hasOwn(picker,'deployment_choices'),legacyCells=new Set((picker.deployable_cells??[]).map(p=>p.join(',')));
 for(const row of Array.isArray(picker.deployment_choices)?picker.deployment_choices:[]){if(row.scene_id!=null&&sceneId!=null&&row.scene_id!==sceneId)continue;if(typeof row.unit_id!=='string'||!row.unit_id||!Array.isArray(row.cell)||row.cell.length!==2||!row.cell.every(Number.isSafeInteger)||!tileAt(map,...row.cell))continue;const key=JSON.stringify([row.template_id,row.hook]);if(!deploymentIndex.has(key))deploymentIndex.set(key,new Map());const units=deploymentIndex.get(key);if(!units.has(row.unit_id))units.set(row.unit_id,new Set());units.get(row.unit_id).add(row.cell.join(','));}
 if(restore)for(const slot of slots){const value=action.params?.[slot.key];if(value!=null)values[slot.key]=structuredClone(value);}
 const targets=slot=>resource[slot.key==='unit'?'units':'actors']??[];
 const allowedDestinations=()=>{if(legacy)return legacyCells;const units=deploymentIndex.get(JSON.stringify([action.template_id,hook]));if(!units)return new Set();if(slots.some(slot=>slot.key==='unit'))return units.get(values.unit)??new Set();return units.size===1?units.values().next().value:new Set();};
 const reason=(slot,point)=>{
  if(!tileAt(map,...point))return '지도 작업 영역 안의 칸을 선택하세요.';
  if(slot.purpose==='deployment_destination'&&!allowedDestinations().has(point.join(',')))return allowedDestinations().size?'이 칸은 현재 발동 시점·기체의 출격 위치가 아닙니다.':'현재 발동 시점·기체에 연결된 출격 위치 근거가 없어 확정할 수 없습니다.';
  return null;
 };
 const selected=slot=>slot.kind==='five_cells'?values[slot.key]?.[slot.index]:values[slot.key];
 return {slots,map,picker,values,targets,selected,allowedDestinations,get active(){return active;},activate(index){if(!slots[index])throw Error('선택 항목을 확인하세요.');active=index;},
  choose(point){const slot=slots[active];if(slot.kind==='ref'){const found=targets(slot).filter(row=>row.x===point[0]&&row.y===point[1]);if(found.length!==1)throw Error(found.length?'같은 칸의 기체는 대상 목록에서 개별 선택하세요.':'이 칸에는 확인된 대상 기체가 없습니다.');values[slot.key]=found[0].id;return;}
   const blocked=reason(slot,point);if(blocked)throw Error(blocked);
   if(slot.kind==='cells'){const list=values[slot.key]??=[],index=list.findIndex(p=>p[0]===point[0]&&p[1]===point[1]);if(index>=0)list.splice(index,1);else{if(list.length>=(slot.max??5))throw Error('선택 가능한 위치 수를 확인하세요.');list.push([...point]);}values[slot.key]=list;}
   else if(slot.kind==='five_cells'){const list=values[slot.key]??[];if(list.some((p,i)=>i!==slot.index&&p?.[0]===point[0]&&p?.[1]===point[1]))throw Error('다른 배틀 머신과 겹치지 않는 위치를 선택하세요.');list[slot.index]=[...point];values[slot.key]=list;}
   else values[slot.key]=[...point];
  },chooseTarget(id){const slot=slots[active];if(slot.kind!=='ref'||!targets(slot).some(row=>row.id===id))throw Error('현재 지도에서 확인된 기체 인스턴스를 선택하세요.');values[slot.key]=id;},
  remove(slotIndex,pointIndex){const slot=slots[slotIndex];if(!slot)return;if(slot.kind==='cells')values[slot.key]?.splice(pointIndex,1);else if(slot.kind==='five_cells'){if(values[slot.key])values[slot.key][slot.index]=null;}else delete values[slot.key];},
  params(){for(const slot of slots){const value=selected(slot);if(slot.kind==='ref'){if(!targets(slot).some(row=>row.id===value))throw Error('각 대상 기체를 선택하세요.');}
    else{const points=slot.kind==='cells'?value:[value];if(!Array.isArray(points)||points.length<(slot.kind==='cells'?slot.min??1:1)||slot.kind==='cells'&&points.length>(slot.max??5)||points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isSafeInteger)))throw Error('각 위치를 지도에서 선택하세요.');for(const p of points){const blocked=reason(slot,p);if(blocked)throw Error(blocked);}}}
   for(const slot of slots)if(['cells','five_cells'].includes(slot.kind)){const list=values[slot.key];if(new Set(list.map(p=>JSON.stringify(p))).size!==list.length)throw Error('위치가 겹치지 않게 다시 선택하세요.');}
   return {...structuredClone(action.params),...structuredClone(values)};
  }};
}
export function sceneScreenPoint(svg,event,map){const matrix=svg.getScreenCTM?.();if(!matrix)return null;const p=svg.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const q=p.matrixTransform(matrix.inverse());return tileAt(map,q.x,q.y);}
export function moveSceneCursor(cursor,key,map){const steps={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},delta=steps[key];if(!delta)return cursor;return [Math.max(0,Math.min(map.cols-1,(cursor?.[0]??0)+delta[0])),Math.max(0,Math.min(map.rows-1,(cursor?.[1]??0)+delta[1]))];}
export function openSceneMapPicker({ownerDocument:doc,action,picker,state={},onLoad,isCurrent=()=>true,onConfirm,onClose=()=>{},restore=false,hook,sceneId}){
 const view=doc.defaultView,abort=new view.AbortController(),signal=abort.signal,dialog=doc.createElement('dialog');dialog.className='event-scene-map-window';dialog.setAttribute('aria-label','연출 지도 선택');dialog.studioWindowGeometry=state.geometry??={};
 dialog.dataset.windowMinWidth='560';dialog.dataset.windowMinHeight='420';
 dialog.innerHTML='<h2>연출 지도 선택</h2><div class="scene-map-toolbar"><strong>읽기 전용 · 기체 배치를 바꾸지 않습니다</strong><label>배율<select data-pick-zoom>'+ZOOM_LEVELS.map(z=>`<option value="${z}">${z}%</option>`).join('')+'</select></label></div><div class="scene-map-layout"><div class="scene-map-scroll" tabindex="0" aria-label="연출 위치를 고를 지도"><p data-pick-loading>현재 지도 자료를 확인하고 있습니다.</p></div><aside class="scene-map-slots" aria-label="선택할 위치와 대상"></aside></div><footer class="scene-map-footer"><p data-pick-status role="status">휠: 세로 이동 · Ctrl+휠: 확대/축소 · Space+드래그: 지도 이동</p><button data-pick-cancel>취소</button><button data-pick-confirm disabled>선택 확정</button></footer>';
 doc.body.append(dialog);mountDialogWindows(doc);dialog.showModal();state.open=true;
 let alive=true,model=null,resource=null,imageReady=false,held=false,hover=false,drag=null,suppressClick=false;
 const scroll=dialog.querySelector('.scene-map-scroll'),aside=dialog.querySelector('.scene-map-slots'),confirm=dialog.querySelector('[data-pick-confirm]'),status=dialog.querySelector('[data-pick-status]'),zoom=dialog.querySelector('[data-pick-zoom]');
 const current=()=>alive&&isCurrent();const tell=message=>{status.textContent=message;};
 function clearGesture(){if(drag&&scroll.hasPointerCapture(drag.id))scroll.releasePointerCapture(drag.id);held=false;hover=false;drag=null;scroll.classList.remove('scene-map-grab','scene-map-grabbing');}
 function close(preserve=false){if(!alive)return;alive=false;state.open=preserve;if(!preserve)delete state.values;state.zoom=zoomPercent(state.zoom);state.scroll={left:scroll.scrollLeft,top:scroll.scrollTop};clearGesture();abort.abort();dialog.close();dialog.remove();onClose({preserve});}
 function update(){if(!model||!current())return;const {slots}=model;
  aside.innerHTML=slots.map((slot,i)=>{const value=model.selected(slot),points=slot.kind==='cells'?value??[]:value?[value]:[];return `<section><button data-pick-slot="${i}" aria-pressed="${model.active===i}">${esc(slot.label)} · ${slot.kind==='cells'?points.length+'곳':value?'선택됨':'선택 필요'}</button><small>${slot.purpose==='deployment_destination'?'출격 결과 위치 · 허용 칸 검증 필요':slot.kind==='ref'?'현재 지도에서 확인된 기체':'표시용 위치 · 출격/영입 아님'}</small>${slot.kind==='ref'&&model.active===i?model.targets(slot).map((row,j)=>`<button data-pick-target="${j}" aria-pressed="${value===row.id}">${esc(koreanMenuName(row)||'기체')} · 대상 ${j+1}</button>`).join(''):''}${points.map((p,j)=>p?`<button data-pick-remove="${i}:${j}">${slot.kind==='cells'?(j+1)+'번째 위치':esc(slot.label)} 해제</button>`:'').join('')}</section>`;}).join('');
  aside.querySelectorAll('[data-pick-slot]').forEach(b=>b.onclick=()=>{model.activate(Number(b.dataset.pickSlot));update();});
  aside.querySelectorAll('[data-pick-target]').forEach(b=>b.onclick=()=>{try{model.chooseTarget(model.targets(slots[model.active])[Number(b.dataset.pickTarget)].id);update();}catch(e){tell(e.message);}});
  aside.querySelectorAll('[data-pick-remove]').forEach(b=>b.onclick=()=>{model.remove(...b.dataset.pickRemove.split(':').map(Number));update();});
  if(slots[model.active].purpose==='deployment_destination'&&!model.allowedDestinations().size){const note=doc.createElement('p');note.className='scene-map-reason';note.textContent=slots.some(slot=>slot.key==='unit')&&!model.values.unit?'대상 기체를 먼저 선택하세요.':'현재 구간·발동 시점·기체에 연결된 출격 위치가 없습니다. 기존 초안은 유지됩니다.';aside.append(note);}
  const group=scroll.querySelector('[data-pick-highlights]');if(group){const dots=[];slots.forEach((slot,i)=>{const value=model.selected(slot),points=slot.kind==='ref'?model.targets(slot).filter(r=>r.id===value).map(r=>[r.x,r.y]):slot.kind==='cells'?value??[]:value?[value]:[];points.forEach((p,j)=>{if(!p||!tileAt(model.map,...p))return;const label=slot.kind==='cells'?j+1:slot.kind==='five_cells'?slot.index+1:slot.purpose==='deployment_destination'?'결과':slot.kind==='ref'?model.targets(slot).findIndex(row=>row.id===value)+1:i+1;dots.push(`<g><rect x="${p[0]}" y="${p[1]}" width="1" height="1" class="scene-map-highlight"/><text x="${p[0]+.5}" y="${p[1]+.7}">${label}</text></g>`);});});group.innerHTML=dots.join('');}
  const actors=scroll.querySelector('[data-pick-actors]'),active=slots[model.active];if(actors)actors.innerHTML=active.kind==='ref'?model.targets(active).map((row,i)=>tileAt(model.map,row.x,row.y)?`<g class="scene-map-actor"><title>${esc(koreanMenuName(row)||'기체')} · 대상 ${i+1}</title><circle cx="${row.x+.5}" cy="${row.y+.5}" r=".43"/><text x="${row.x+.5}" y="${row.y+.7}">${i+1}</text></g>`:'').join(''):'';
  const allowed=scroll.querySelector('[data-pick-allowed]');if(allowed){const deployment=active.purpose==='deployment_destination';scroll.querySelector('svg').classList.toggle('scene-map-deployment',deployment);allowed.innerHTML=deployment?[...model.allowedDestinations()].map(key=>{const [x,y]=key.split(',').map(Number);return `<rect x="${x}" y="${y}" width="1" height="1"/>`;}).join(''):'';}
  try{model.params();if(!imageReady)throw Error('지도를 불러온 뒤 선택을 확인하세요.');confirm.disabled=false;confirm.title='';}catch(e){confirm.disabled=true;confirm.title=e.message;}
  state.values=structuredClone(model.values);
 }
 function drawCursor(){const rect=scroll.querySelector('[data-pick-cursor]');if(!rect||!state.cursor)return;rect.setAttribute('x',state.cursor[0]);rect.setAttribute('y',state.cursor[1]);rect.hidden=false;rect.style.display='';}
 function choosePoint(point){try{model.choose(point);state.cursor=[...point];update();drawCursor();tell('지도에서 선택했습니다. 확정하면 이 수행문 초안에만 반영합니다.');}catch(error){tell(error.message);}}
 function changeZoom(value,event){const svg=scroll.querySelector('svg');if(!svg)return;const box=scroll.getBoundingClientRect(),before=svg.getBoundingClientRect(),px=event?event.clientX-box.left-scroll.clientLeft:scroll.clientWidth/2,py=event?event.clientY-box.top-scroll.clientTop:scroll.clientHeight/2,cx=(scroll.scrollLeft+px)/before.width,cy=(scroll.scrollTop+py)/before.height;state.zoom=zoomPercent(value);svg.style.width=state.zoom+'%';zoom.value=String(state.zoom);const after=svg.getBoundingClientRect();scroll.scrollLeft=cx*after.width-px;scroll.scrollTop=cy*after.height-py;}
 zoom.value=String(zoomPercent(state.zoom));zoom.onchange=()=>changeZoom(zoom.value);
 scroll.addEventListener('wheel',e=>{const direction=wheelZoomDirection(e);if(direction){const next={zoom:state.zoom};stepGridZoom(next,direction);changeZoom(next.zoom,e);}},{passive:false,signal});
 scroll.addEventListener('pointerenter',()=>{hover=true;},{signal});scroll.addEventListener('pointerleave',()=>{hover=false;},{signal});
 const editable=target=>target?.closest?.('input,textarea,select,button,[contenteditable=true],.studio-window-titlebar,.studio-window-resize');
 doc.addEventListener('keydown',e=>{if(e.code!=='Space'||e.altKey||e.ctrlKey||e.metaKey||editable(e.target)||doc.querySelector('dialog[open]:last-of-type')!==dialog||!hover&&!scroll.contains(doc.activeElement))return;e.preventDefault();held=true;scroll.classList.add('scene-map-grab');},{capture:true,signal});
 doc.addEventListener('keyup',e=>{if(e.code==='Space'){held=false;scroll.classList.remove('scene-map-grab');}},{capture:true,signal});
 view.addEventListener('blur',clearGesture,{signal});
 scroll.addEventListener('pointerdown',e=>{if(!held)suppressClick=false;if(e.button!==0||!held||!e.target.closest('svg'))return;e.preventDefault();e.stopPropagation();drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:scroll.scrollLeft,top:scroll.scrollTop};suppressClick=true;scroll.setPointerCapture(e.pointerId);scroll.classList.add('scene-map-grabbing');},{signal});
 scroll.addEventListener('pointermove',e=>{if(drag&&drag.id===e.pointerId){scroll.scrollLeft=drag.left+drag.x-e.clientX;scroll.scrollTop=drag.top+drag.y-e.clientY;}},{signal});
 scroll.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;e.preventDefault();drag=null;scroll.classList.remove('scene-map-grabbing');if(scroll.hasPointerCapture(e.pointerId))scroll.releasePointerCapture(e.pointerId);},{signal});
 scroll.addEventListener('pointercancel',()=>{suppressClick=true;clearGesture();},{signal});
 scroll.addEventListener('lostpointercapture',()=>{if(drag){drag=null;scroll.classList.remove('scene-map-grabbing');}},{signal});
 scroll.addEventListener('click',e=>{if(suppressClick||held){e.preventDefault();suppressClick=false;return;}const svg=e.target.closest('svg');if(!svg||!model||!imageReady)return;const box=scroll.getBoundingClientRect();if(e.clientX<box.left||e.clientX>=box.right||e.clientY<box.top||e.clientY>=box.bottom)return;const p=sceneScreenPoint(svg,e,model.map);if(p)choosePoint([p.x,p.y]);},{signal});
 scroll.addEventListener('keydown',e=>{if(e.target.tagName?.toLowerCase()!=='svg'||!model||!imageReady||e.ctrlKey||e.metaKey||held||drag)return;if(e.key.startsWith('Arrow')){e.preventDefault();state.cursor=moveSceneCursor(state.cursor,e.key,model.map);drawCursor();scroll.querySelector('[data-pick-cursor]')?.scrollIntoView({block:'nearest',inline:'nearest'});tell('현재 칸을 이동했습니다. Enter로 선택합니다.');}else if(e.key==='Enter'){e.preventDefault();choosePoint(state.cursor??[0,0]);}},{signal});
 dialog.querySelector('[data-pick-cancel]').onclick=()=>close();dialog.addEventListener('cancel',e=>{e.preventDefault();close();},{signal});
 confirm.onclick=()=>{if(!current()||!model||confirm.disabled)return;try{onConfirm({params:model.params(),token:resource.picker.token});close();}catch(e){tell(e.message);}};
 const capturedToken=picker?.token,scope=JSON.stringify([capturedToken,sceneId]);
 state.cache??=new Map();if(!state.cache.has(scope))state.cache.set(scope,Promise.resolve().then(()=>onLoad({token:capturedToken})).catch(e=>{state.cache.delete(scope);throw e;}));while(state.cache.size>2)state.cache.delete(state.cache.keys().next().value);
 state.cache.get(scope).then(answer=>{if(!current())return;if(answer?.picker?.token!==capturedToken)throw Error('지도가 바뀌어 다시 선택해야 합니다.');resource=answer;model=createSceneMapSelection({action,resource,restore,hook,sceneId});if(state.scope===scope&&state.values)Object.assign(model.values,structuredClone(state.values));else state.cursor=null;state.scope=scope;
  if(!answer.imageURL)throw Error('지도 이미지가 연결되지 않아 위치 선택을 잠급니다.');
  const {map}=model,cells=[];for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++)cells.push(`<rect x="${x}" y="${y}" width="1" height="1" class="scene-map-tile"/>`);
  scroll.innerHTML=`<svg data-pick-grid viewBox="-1 -1 ${map.cols+2} ${map.rows+2}" style="width:${zoomPercent(state.zoom)}%" role="img" tabindex="0" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Enter Space" aria-label="읽기 전용 연출 선택 지도 · 방향키 이동, Enter 선택"><rect x="-1" y="-1" width="${map.cols+2}" height="${map.rows+2}" fill="#172940"/><image href="${esc(answer.imageURL)}" x="0" y="0" width="${map.cols}" height="${map.rows}" preserveAspectRatio="none"/>${cells.join('')}<g data-pick-allowed></g><g data-pick-actors></g><g data-pick-highlights></g><rect data-pick-cursor width="1" height="1" style="display:none"/></svg>`;
  drawCursor();
  const image=scroll.querySelector('image');image.addEventListener('load',()=>{if(current()){imageReady=true;update();}},{once:true,signal});image.addEventListener('error',()=>{if(current()){state.cache.delete(scope);imageReady=false;confirm.disabled=true;tell('지도 이미지를 확인하지 못해 선택을 잠급니다.');}},{once:true,signal});scroll.scrollLeft=state.scroll?.left??0;scroll.scrollTop=state.scroll?.top??0;update();
 }).catch(e=>{if(current()){tell(e.message);confirm.disabled=true;}});
 return {dialog,dispose(){close(true);}};
}
