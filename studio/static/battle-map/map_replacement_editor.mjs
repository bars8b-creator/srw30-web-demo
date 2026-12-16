import {mountDialogWindows} from '../dialog-windows.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fingerprint=value=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
export const MAP_SERIES_TABS=Object.freeze(['30','V','X','all']);
export const MAP_SERIES_LOGOS=Object.freeze({'30':'/srw30-web-demo/studio/static/battle-map/steam-series-logos/898750.png',V:'/srw30-web-demo/studio/static/battle-map/steam-series-logos/1031500.png',X:'/srw30-web-demo/studio/static/battle-map/steam-series-logos/1031510.png'});
export function mapCandidateSources(candidate){return Array.isArray(candidate?.source_candidates)?candidate.source_candidates.filter(row=>row&&['30','V','X'].includes(row.series)&&typeof row.map_id==='string'&&row.map_id):[];}
export function mapCandidateBlockReason(candidate,series='all'){
 const sources=mapCandidateSources(candidate),active=series==='all'?sources:sources.filter(row=>row.series===series);
 if(!sources.length)return '출처 미확정 · 원작 연결을 확인할 수 없습니다.';
 if(!active.length)return '선택한 작품에 연결된 원본 후보가 아닙니다.';
 if(!active.some(row=>row.attributes_match===true||row.series==='30'&&row.attributes_match!==false))return active.some(row=>row.attributes_match===false)?'선택한 작품의 모델만 일치하며 속성이 일치하지 않습니다.':'선택한 작품의 속성 일치가 확인되지 않았습니다.';
 if(candidate.supported!==true)return candidate.reason||'이 후보의 설치·배치·이벤트 좌표 연결이 확인되지 않았습니다.';
 if(!Number.isInteger(candidate.cols)||!Number.isInteger(candidate.rows)||candidate.cols<1||candidate.rows<1)return '전장 크기를 확인할 수 없습니다.';
 return null;
}
const sourceText=row=>row.series+' 원작 맵 '+row.map_id+' · '+(row.attributes_match===true?'모델·속성 일치':row.attributes_match===false?'모델만 일치 · 속성 불일치':row.series==='30'?'설치 원본':'속성 일치 미확정');
export function createMapReplacementSession({view,state={},targetId}){
 if(!fingerprint(view?.source_sha256)||!Array.isArray(view.targets)||!Array.isArray(view.candidates))throw Error('전장 원본·목록 연결을 확인할 수 없습니다.');
 if(view.targets.some(row=>typeof row.id!=='string'||!row.id)||new Set(view.targets.map(row=>row.id)).size!==view.targets.length)throw Error('원본 전장 고유 식별자가 모호하여 변경을 잠급니다.');
 const unique=new Map();for(const row of view.candidates){if(typeof row.id!=='string'||!row.id)throw Error('전장 후보 식별자가 없습니다.');if(unique.has(row.id)&&JSON.stringify(unique.get(row.id))!==JSON.stringify(row))throw Error('같은 전장 ID의 연결 정보가 서로 달라 변경을 잠급니다.');unique.set(row.id,row);}view={...view,candidates:[...unique.values()]};
 state.targetId=targetId??state.targetId??'';if(!view.targets.some(row=>row.id===state.targetId))state.targetId=view.targets.length===1?view.targets[0].id:'';
 state.choices??=new Map();if(!MAP_SERIES_TABS.includes(state.series))state.series='all';
 const target=()=>view.targets.find(row=>row.id===state.targetId)??null;
 const selectedId=()=>state.choices.has(state.targetId)?state.choices.get(state.targetId):target()?.current_candidate_id??null;
 const candidate=()=>view.candidates.find(row=>row.id===selectedId())??null;
 return {view,state,target,candidate,reason:row=>mapCandidateBlockReason(row,state.series),
  selectCandidate(id){if(!view.candidates.some(row=>row.id===id))throw Error('목록에 없는 전장은 선택할 수 없습니다.');state.choices.set(state.targetId,id);},
  visible(){return view.candidates.filter(row=>state.series==='all'||mapCandidateSources(row).some(source=>source.series===state.series));},
  payload(reset=false){const t=target();if(!t)throw Error('변경할 원본 전장을 선택하세요.');
   if(reset){if(t.restore_supported!==true)throw Error(t.restore_reason||'이 원본 변경의 복원 연결이 확인되지 않았습니다.');if(!fingerprint(t.restore_catalog_sha256))throw Error('원복에 필요한 저장 지문을 확인할 수 없습니다.');return {source_sha256:view.source_sha256,catalog_sha256:t.restore_catalog_sha256,target_id:t.id,candidate_id:null};}
   if(t.supported!==true)throw Error(t.reason||'이 원본 전장은 교체 연결이 확인되지 않았습니다.');if(!fingerprint(view.catalog_sha256))throw Error('설치 목록 지문을 확인할 수 없어 원복만 가능합니다.');const c=candidate();if(!c)throw Error('교체할 전장을 선택하세요.');const reason=mapCandidateBlockReason(c,state.series);if(reason)throw Error(reason);return {source_sha256:view.source_sha256,catalog_sha256:view.catalog_sha256,target_id:t.id,candidate_id:c.id};}
 };
}

export function mountMapReplacementEditor({placementWindow,state={},getDocument,onLoadMapReplacement,onEditMapReplacement,isCurrent=()=>true}){
 if(!placementWindow?.ownerDocument)return {dispose(){}};
 const doc=placementWindow.ownerDocument,owner=getDocument(),key=JSON.stringify([owner?.project_id,owner?.mission_id,owner?.story_protagonist,owner?.battle_workspace?.source_context]);
 if(state.owner!==key){for(const name of Object.keys(state))delete state[name];state.owner=key;state.open=false;}
 const tabs=placementWindow.querySelector('.placement-inspector>.placement-panel-tabs');if(!tabs)return {dispose(){}};const entry=doc.createElement('div');entry.className='map-replacement-entry';tabs.after(entry);
 let alive=true,dialog=null,model=null,loading=false,saving=false,request=0,error='',outcome='';
 const button=doc.createElement('button');button.type='button';button.textContent='전장 변경';button.dataset.mapReplacementOpen='true';button.setAttribute('aria-label','전장 전체 변경 · 작업본 편집');entry.append(button);
 const mapLabel=placementWindow.querySelector('[data-placement-map-picker] label'),mapText=[...(mapLabel?.childNodes??[])].find(n=>n.nodeType===3),originalMapText=mapText?.textContent;if(mapText)mapText.textContent='지도 보기 ';
 const available=typeof onLoadMapReplacement==='function'&&typeof onEditMapReplacement==='function';button.disabled=!available;if(!available)button.title='전장 교체 저장 연결이 아직 준비되지 않았습니다.';
 const current=()=>alive&&isCurrent()&&getDocument()===owner;
 const find=selector=>dialog?.querySelector(selector);
 function pendingChoice(){return model?.candidate()?.id??null;}
 function close(){if(saving)return;state.open=false;request++;dialog?.close();dialog?.remove();dialog=null;model=null;button.focus({preventScroll:true});}
 function draw(){
  if(!dialog||!current())return;
  const t=model?.target(),c=model?.candidate(),view=model?.view;
  const status=error||outcome||(loading?'검증된 전장 목록을 확인하는 중입니다.':'적용은 현재 작업본의 전장을 바꿉니다. 게임 적용은 별도입니다.');
  const evidence=row=>{const sources=mapCandidateSources(row);return sources.length?sources.map(source=>`<span class="map-replacement-source-line" data-source-series="${esc(source.series)}" data-attributes-match="${source.attributes_match===true?'true':source.attributes_match===false?'false':'unknown'}" data-current-series="${source.series===state.series}">${esc(sourceText(source))}</span>`).join(''):'<span class="map-replacement-source-line">출처 미확정</span>';};
  const count=id=>(view?.candidates??[]).filter(row=>id==='all'||mapCandidateSources(row).some(source=>source.series===id)).length;
  find('[data-map-replacement-content]').innerHTML=`<nav class="map-replacement-series map-replacement-bookmarks" role="tablist" aria-label="전장 작품 책갈피">${MAP_SERIES_TABS.map(id=>`<button type="button" role="tab" data-map-series="${id}" aria-selected="${state.series===id}" tabindex="${state.series===id?0:-1}" aria-label="${id==='all'?'전체 전장':'슈퍼로봇대전 '+id+' 전장'} ${count(id)}개" ${loading||saving?'disabled':''}>${MAP_SERIES_LOGOS[id]?`<img data-map-series-logo="${id}" src="${MAP_SERIES_LOGOS[id]}" alt="" aria-hidden="true">`:''}<span class="map-replacement-tab-label">${id==='all'?'전체':id}<small>${count(id)}개</small></span></button>`).join('')}</nav><div class="map-replacement-body"><p class="map-replacement-notice">지도 보기는 화면 전환만, 전장 변경은 작업본 편집입니다. 타일별 편집은 제공하지 않습니다.</p><label>변경할 원본 전장<select data-map-target ${loading||saving?'disabled':''}><option value="">원본 전장을 선택하세요</option>${(view?.targets??[]).map((row,index)=>`<option value="${esc(row.id)}" ${row.id===state.targetId?'selected':''}>원본 맵 ${esc(row.map_id)}${view.targets.length>1?' · 대상 '+(index+1):''}${row.supported===true?'':' · 제한'}</option>`).join('')}</select></label>${t?`<p>현재 적용 · ${esc(t.current_candidate_id??'원본 맵 '+t.map_id)}</p>${t.supported!==true?`<p class="map-replacement-warning">${esc(t.reason||'원본 전장 연결 미확인')}</p>`:''}${t.current_candidate_id!=null?`<p class="map-replacement-restore-state">${esc(t.restore_supported===true?'저장된 원본 연결로 원복할 수 있습니다.':t.restore_reason||'원복 연결을 확인할 수 없습니다.')}</p>`:''}`:''}${model&&!fingerprint(view.catalog_sha256)?'<p class="map-replacement-warning">설치 자료를 확인할 수 없어 새 전장 적용은 잠깁니다. 확인된 원본 변경의 원복은 별도로 검사합니다.</p>':''}<div class="map-replacement-layout"><div class="map-replacement-list" role="group" aria-label="확인된 전장 후보">${(model?.visible()??[]).map(row=>`<button type="button" data-map-candidate="${esc(row.id)}" aria-pressed="${pendingChoice()===row.id}" ${loading||saving?'disabled':''}><strong>${esc(row.label)}</strong><span>설치 맵 ${esc(row.map_id)} · ${esc(row.cols??'?')} × ${esc(row.rows??'?')}</span>${evidence(row)}<small>${esc(model.reason(row)||'후보 연결 확인')}</small></button>`).join('')||'<p>이 작품의 확인된 후보가 없습니다.</p>'}</div><section class="map-replacement-preview" aria-label="선택 전장 미리보기">${c?`<h3>${esc(c.label)}</h3><p>설치 맵 ${esc(c.map_id)} · ${esc(c.cols??'?')} × ${esc(c.rows??'?')}</p><div class="map-replacement-sources">${evidence(c)}</div>${typeof c.preview?.url==='string'&&c.preview.url.startsWith('/')&&!c.preview.url.startsWith('//')?`<img src="${esc(c.preview.url)}" alt="${esc(c.label)} 검증된 지도 미리보기"><p data-map-image-error hidden>미리보기 이미지를 읽지 못했습니다.</p>`:'<p>검증된 지도 미리보기가 연결되지 않았습니다.</p>'}${model.reason(c)?`<p class="map-replacement-warning">${esc(model.reason(c))}</p>`:''}`:'<p>후보를 선택하면 크기와 확인된 미리보기를 표시합니다.</p>'}</section></div></div><footer class="map-replacement-footer"><p role="status" data-map-status>${esc(status)}</p><button type="button" data-map-reset ${loading||saving||!t||t.current_candidate_id==null?'disabled':''}>원본으로 원복</button><button type="button" data-map-cancel ${saving?'disabled':''}>닫기</button><button type="button" data-map-apply ${loading||saving?'disabled':''}>작업본에 적용</button></footer>`;
  mountDialogWindows(doc);
  find('[data-map-cancel]').onclick=close;
  find('[data-map-target]').onchange=e=>{state.targetId=e.target.value;void load(state.targetId);};
  const chooseSeries=id=>{(state.seriesScrolls??=new Map()).set(JSON.stringify([state.targetId,state.series]),find('.map-replacement-list')?.scrollTop??0);state.series=id;state.listScroll=state.seriesScrolls.get(JSON.stringify([state.targetId,id]))??0;draw();[...dialog.querySelectorAll('[data-map-series]')].find(b=>b.dataset.mapSeries===id)?.focus({preventScroll:true});};
  dialog.querySelectorAll('[data-map-series]').forEach(b=>b.onclick=()=>chooseSeries(b.dataset.mapSeries));
  find('.map-replacement-bookmarks').onkeydown=event=>{const button=event.target.closest('[data-map-series]'),index=MAP_SERIES_TABS.indexOf(button?.dataset.mapSeries);if(index<0||loading||saving||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();const next=event.key==='Home'?0:event.key==='End'?MAP_SERIES_TABS.length-1:(index+(event.key==='ArrowRight'?1:-1)+MAP_SERIES_TABS.length)%MAP_SERIES_TABS.length;chooseSeries(MAP_SERIES_TABS[next]);};
  dialog.querySelectorAll('[data-map-candidate]').forEach(b=>b.onclick=async()=>{
    const id=b.dataset.mapCandidate;
    model.selectCandidate(id);
    state.listScroll=find('.map-replacement-list')?.scrollTop??0;
    if(model.candidate()?.preview_pending)await load(state.targetId,id);
    else draw();
    if(current()&&model?.candidate()?.id===id)
      [...dialog.querySelectorAll('[data-map-candidate]')].find(item=>item.dataset.mapCandidate===id)?.focus({preventScroll:true});
  });
  find('[data-map-apply]').onclick=()=>void apply(false);find('[data-map-reset]').onclick=()=>void apply(true);
  if(c&&!model.visible().some(row=>row.id===c.id)){const warning=doc.createElement('p');warning.className='map-replacement-warning';warning.textContent='이 책갈피에서 숨겨진 선택입니다. 선택한 ID는 유지하며 적용은 잠깁니다.';find('.map-replacement-preview').prepend(warning);}
  for(const [reset,selector] of [[false,'[data-map-apply]'],[true,'[data-map-reset]']]){try{model?.payload(reset);if(!model)throw Error('전장 목록을 먼저 확인하세요.');}catch(e){find(selector).disabled=true;find(selector).title=e.message;}}
  if(t?.current_candidate_id==null)find('[data-map-reset]').title='원복할 변경이 없습니다.';
  dialog.querySelectorAll('[data-map-series-logo]').forEach(image=>{image.onerror=()=>{image.hidden=true;image.dataset.logoState='missing';};image.onload=()=>{image.hidden=false;image.dataset.logoState='ready';};if(image.complete){if(image.naturalWidth)image.dataset.logoState='ready';else if(image.currentSrc)image.onerror();}});
  const img=find('.map-replacement-preview img');if(img)img.onerror=()=>{img.hidden=true;find('[data-map-image-error]').hidden=false;};
  if(c?.preview?.note){
    const note=doc.createElement('p');note.className='map-replacement-notice';note.textContent=c.preview.note;
    find('.map-replacement-preview').append(note);
  }
  const list=find('.map-replacement-list');if(list){list.scrollTop=state.listScroll??0;list.onscroll=()=>{state.listScroll=list.scrollTop;};}
 }
 async function load(targetId,candidateId=state.choices?.get(targetId)){
  const ticket=++request;loading=true;error='';outcome='';draw();
  const selection={};
  if(targetId)selection.target_id=targetId;
  if(candidateId?.startsWith('vx:'))selection.candidate_id=candidateId;
  try{const view=await onLoadMapReplacement(selection);if(!current()||!state.open||ticket!==request)return;model=createMapReplacementSession({view,state,targetId});}
  catch(e){if(current()&&ticket===request){model=null;error=e.message||'전장 목록 조회에 실패했습니다.';}}
  finally{if(current()&&ticket===request){loading=false;draw();}}
 }
 async function apply(reset){
  if(!current()||loading||saving||!model)return;
  try{const payload=model.payload(reset);saving=true;error='';outcome='반영 결과를 확인하는 중입니다.';state.open=false;draw();
   const response=await onEditMapReplacement(payload);
   if(!current())return;
   if(!response?.workspace||typeof response.changed!=='boolean')throw Error('반영 결과를 확인할 수 없습니다. 성공으로 표시하지 않습니다.');
   const confirmed=response.changed?'작업본 전장 변경을 확인했습니다.':'현재 작업본과 같은 전장입니다.';if(reset)state.choices.delete(payload.target_id);state.open=true;
   await load(payload.target_id);outcome=confirmed;
  }catch(e){if(current()){error=e.message||'전장 변경에 실패했습니다.';state.open=true;}}
  finally{if(current()){saving=false;draw();}}
 }
 function open(){
  if(!current()||!available||dialog)return;
  state.open=true;dialog=doc.createElement('dialog');dialog.className='map-replacement-window';dialog.setAttribute('aria-label','전장 전체 변경');dialog.innerHTML='<h2>전장 전체 변경</h2><div data-map-replacement-content></div>';doc.body.append(dialog);mountDialogWindows(doc);draw();
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',()=>{if(saving&&alive){dialog?.showModal();return;}if(dialog){state.open=false;request++;dialog.remove();dialog=null;} });
  dialog.showModal();void load(state.targetId);
 }
 button.onclick=open;if(state.open)queueMicrotask(open);
 return {dispose(){if(!alive)return;alive=false;request++;entry.remove();if(mapText&&mapText.textContent==='지도 보기 ')mapText.textContent=originalMapText;if(dialog){const old=dialog;dialog=null;old.close();old.remove();}}};
}
