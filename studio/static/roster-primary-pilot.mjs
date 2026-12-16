import {hasJapaneseText,koreanMenuName} from './menu-korean-labels.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function primaryPilot(view,row,recipe=null){
 const pilot=recipe&&Object.hasOwn(row,'primary_pilots_by_recipe')?row.primary_pilots_by_recipe?.[recipe]:view.primary_pilots?.[row.id];
 const name=String(pilot?koreanMenuName(pilot,pilot.name_ko):'').trim().replace(/\s*\(전용\)\s*$/u,'');
 if(!/^pid_/.test(pilot?.pilot_id??'')||pilot.pilot_id==='pid_Invalid'||!name||name==='미지정'||hasJapaneseText(name)||/\?{2,}|^\?$|더미|미연결|미확인/u.test(name.normalize('NFKC')))return null;
 return {...pilot,name_ko:name};
}
export function primaryFaceURL(value){
 if(typeof value!=='string'||!/^\/api\/asset\?id=[^&#?]+$/.test(value))return null;
 try{return /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(decodeURIComponent(value.slice('/api/asset?id='.length)))?value:null;}catch{return null;}
}
export function primaryPilotMarkup(view,row,{recipe=null,context='',imagesEnabled=true}={}){
 const pilot=primaryPilot(view,row,recipe);
 if(!pilot)return '<span class="roster-primary-pilot roster-primary-unassigned">주 파일럿 · 미지정</span>';
 const url=imagesEnabled?primaryFaceURL(pilot.face_url):null,name=pilot.name_ko+(pilot.dedicated===true?' (전용)':'');
 return `<span class="roster-primary-pilot" data-primary-pid="${esc(pilot.pilot_id)}"><span class="roster-pilot-avatar" data-face-state="${url?'pending':'missing'}" title="${url?'얼굴 불러오는 중':'얼굴 이미지 미연결'}">${url?`<img data-roster-face data-face-context="${esc(context)}" data-face-url="${esc(url)}" src="${esc(url)}" alt="" aria-hidden="true" loading="lazy" decoding="async" width="28" height="28">`:''}<span class="roster-face-placeholder" aria-hidden="true">·</span></span><span class="roster-pilot-name">${esc(name)}</span></span>`;
}
const bindings=new WeakMap();
export function bindPrimaryPilotFaces(root,isCurrent){
 if(!root?.addEventListener)return;
 const existing=bindings.get(root);if(existing){existing.isCurrent=isCurrent;return;}
 const binding={isCurrent};bindings.set(root,binding);
 const settle=(event,failed)=>{const img=event.target;if(!img?.matches?.('img[data-roster-face]')||!root.contains(img)||!binding.isCurrent(img.dataset.faceContext)||img.getAttribute('src')!==img.dataset.faceUrl)return;const holder=img.closest('.roster-pilot-avatar');if(!holder||holder.dataset.faceState==='missing')return;holder.dataset.faceState=failed||!img.naturalWidth||!img.naturalHeight?'missing':'ready';holder.title=holder.dataset.faceState==='ready'?'확인된 주 파일럿 얼굴':'얼굴 이미지 미연결';if(holder.dataset.faceState==='missing')img.hidden=true;};
 root.addEventListener('load',event=>settle(event,false),true);root.addEventListener('error',event=>settle(event,true),true);
}
