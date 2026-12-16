import {koreanMenuName} from './menu-korean-labels.mjs';
import {targetSeries} from './criteria-target-picker.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function decorateRoster(view,targets){
 const byId=new Map((targets?.robots??[]).map(row=>[row.id,row]));
 return {...view,pool:view.pool.map(row=>{const match=byId.get(row.id);return {...row,series:targetSeries(match??row),image:match?.image??null}})};
}
export function rosterPicture(row){
 const url=typeof row?.image==='string'&&/^\/static\/battle-map\/catalog-unit-images\/[A-Za-z0-9_.-]+$/.test(row.image)?row.image:null;
 return url?`<img class="roster-thumbnail" data-criteria-image src="${esc(url)}" loading="lazy" alt="${esc(koreanMenuName(row))}"><small class="criteria-image-missing" hidden>이미지 연결 미확인</small>`:'<small class="roster-image-missing">이미지 연결 미확인</small>';
}
