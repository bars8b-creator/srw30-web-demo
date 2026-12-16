import {koreanMenuName,koreanMenuText,referenceSearchNames,resolveNameKey,onReferenceNamesChanged} from './menu-korean-labels.mjs';
import {hiddenAnonymousDummy} from "./anonymous-dummy-labels.mjs";
import {robotVariantTag,robotVariantLabel} from './robot-variant-tags.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function targetSeries(row){
  const series=String(row?.series??'').trim();
  return !series||series==='참전작 미분류'?'작품 연결 미확인':series.includes('모더 추가 기체')?'작품 연결 미확인 · '+series:koreanMenuText(series,'한국어 작품명 미연결');
}
function picture(row,loading){
  const image=typeof row?.image==='string'&&/^(?:\/static\/battle-map\/catalog-unit-images\/piece-[0-9]{1,5}-front\.png|\/api\/asset\?id=[A-Za-z0-9_.%-]+)$/.test(row.image)?row.image:null;
  if(!image)return '<span class="criteria-image-missing">이미지 연결 미확인</span>';
  return `<span class="criteria-image"><img data-criteria-image data-criteria-image-state="pending" src="${esc(image)}" loading="${loading}" decoding="async" alt="${esc(koreanMenuName(row))}"><span class="criteria-image-missing">이미지 불러오는 중</span></span>`;
}
// Bind only identity, never the old display name or original row contents.
function referenceMarker(row){
 const {id,handle,nw}=resolveNameKey(row);
 return /^(?:rid|pid)_/.test(id)?' data-criteria-reference="'+esc(JSON.stringify([row.id,id,handle,nw]))+'"':'';
}
export function refreshTargetNames(root){
 for(const item of root.querySelectorAll('[data-criteria-reference]')){
  const [choice,id,handle,nw]=JSON.parse(item.dataset.criteriaReference);
  const name=koreanMenuName({id,handle,nw_row:nw})||choice;
  item.querySelector('strong').textContent=robotVariantLabel({id:choice,robot_id:id,handle},name);
  const image=item.parentElement.querySelector('img[data-criteria-image]');
  if(image)image.alt=name;
  const remove=item.parentElement.querySelector('[data-criteria-action="remove_target"]');
  if(remove)remove.setAttribute('aria-label',name+' 선택 제거');
 }
}
if(typeof document!=='undefined')onReferenceNamesChanged(()=>refreshTargetNames(document));
function identity(row,loading='lazy'){return `${picture(row,loading)}<span class="criteria-target-identity"${referenceMarker(row)}><strong>${esc(robotVariantLabel(row,koreanMenuName(row)||row.id))}</strong><small>${esc(targetSeries(row))}</small><code>${esc(row.id)}</code></span>`;}
export function selectedTargetMarkup(rows,ids,path,{multiple=false}={}){
  return ids.map(id=>{
    const row=rows.find(r=>r.id===id)??{id,name:id};
    return `<div class="criteria-selected-target">${identity(row,'eager')}${multiple?`<button type="button" data-criteria-action="remove_target" data-criteria-node="${esc(path)}" data-criteria-value="${esc(id)}" aria-label="${esc(koreanMenuName(row)||id)} 선택 제거">제거 ×</button>`:''}</div>`;
  }).join('');
}
export function targetListMarkup(rows,path,ids=[],limit=80){
  rows=rows.filter(row=>!hiddenAnonymousDummy(row));
  const groups=new Map();
  for(const row of rows){const series=targetSeries(row);if(!groups.has(series))groups.set(series,[]);groups.get(series).push(row);}
  let shown=0;
  const body=[...groups].sort(([a],[b])=>a.localeCompare(b,'ko')).map(([series,group])=>{
    const visible=group.slice(0,Math.max(0,limit-shown));shown+=visible.length;
    if(!visible.length)return '';
    return `<section class="criteria-work-group"><h4>${esc(series)} <small>(${group.length})</small></h4><div>${visible.map(row=>`<button type="button" class="criteria-target-choice" data-criteria-action="set_target" data-criteria-node="${esc(path)}" data-criteria-value="${esc(row.id)}" aria-pressed="${ids.includes(row.id)}">${identity(row)}</button>`).join('')}</div></section>`;
  }).join('');
  return `<p class="criteria-result-count">${shown} / ${rows.length}개 표시</p>${body||'<p>검색 결과가 없습니다.</p>'}${shown<rows.length?`<button type="button" data-criteria-target-more="${limit+80}">더 보기</button>`:''}`;
}
export function targetPickerMarkup(rows,pool,path,ids=[]){
  return `<div class="criteria-target-picker" data-target-picker data-target-pool="${pool}" data-target-path="${esc(path)}" data-target-selected="${esc(JSON.stringify(ids))}"><div class="criteria-selected-targets">${selectedTargetMarkup(rows,ids,path,{multiple:pool==='pilots'})}</div><details ${ids.length?'':'open'}><summary>${pool==='pilots'?'파일럿 추가·변경':'기체 선택·변경'}</summary><input type="search" data-criteria-search="${esc(path)}" aria-label="${pool==='pilots'?'파일럿':'기체'} 이름·ID·작품 검색" placeholder="이름·ID·작품 검색"><div class="criteria-target-results" data-target-results>${targetListMarkup(rows,path,ids)}</div></details></div>`;
}
function refresh(picker,targets,limit=80){
  const query=picker.querySelector('[data-criteria-search]').value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const rows=(targets[picker.dataset.targetPool]??[]).filter(row=>{
    const search=`${referenceSearchNames(row)} ${row.id} ${targetSeries(row)} ${robotVariantTag(row)}`.toLocaleLowerCase();
    return query.every(q=>search.includes(q));
  });
  picker.querySelector('[data-target-results]').innerHTML=targetListMarkup(rows,picker.dataset.targetPath,JSON.parse(picker.dataset.targetSelected),limit);
}
export function targetPickerSearch(input,targets){
  const picker=input.closest?.('[data-target-picker]');if(!picker?.dataset?.targetPool)return false;
  refresh(picker,targets);return true;
}
export function targetPickerMore(event,targets){
  const more=event.target.closest?.('[data-criteria-target-more]');if(more?.dataset?.criteriaTargetMore===undefined)return false;
  refresh(more.closest('[data-target-picker]'),targets,Number(more.dataset.criteriaTargetMore));return true;
}
export function hasVisiblePixels(pixels){for(let i=3;i<pixels.length;i+=4)if(pixels[i])return true;return false;}
export function attachTargetImageFallback(root){
  const current=image=>image.matches?.('img[data-criteria-image]')&&root.contains(image);
  const missing=(image,message)=>{
    image.dataset.criteriaImageState='missing';image.hidden=true;
    const status=image.nextElementSibling;
    if(status){status.textContent=message;status.hidden=false;}
  };
  root.addEventListener('error',event=>{
    const image=event.target;if(!current(image))return;
    missing(image,'이미지 연결 미확인');
  },true);
  root.addEventListener('load',event=>{
    const image=event.target;
    if(!current(image)||image.currentSrc!==image.src||!image.naturalWidth||!image.naturalHeight)return;
    const canvas=image.ownerDocument.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    try{const context=canvas.getContext('2d');
      if(context){
        context.drawImage(image,0,0);
        if(!hasVisiblePixels(context.getImageData(0,0,canvas.width,canvas.height).data)){
          missing(image,'원본 이미지 비어 있음');return;
        }
      }
    }catch{/* Keep the ID-bound image if this browser cannot inspect its pixels. */}
    image.dataset.criteriaImageState='ready';image.hidden=false;
    if(image.nextElementSibling)image.nextElementSibling.hidden=true;
  },true);
}
