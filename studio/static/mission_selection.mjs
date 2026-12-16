import {koreanMenuText} from './menu-korean-labels.mjs';
import {missionTypeCode,missionTypeLabel,missionTypeSearch} from './mission-type-labels.mjs';
const categories=['KEY 시나리오','SIDE 시나리오','함내 미션','전선 미션','유산 미션'];
const compact=value=>String(value??'').normalize('NFKC').toLocaleLowerCase().replace(/[\s·－–—-]+/g,'');
export function missionLabel(row,protagonist=''){
  const prefix=row.numbers?.length?`${row.category==='KEY 시나리오'?'KEY':'SIDE'} ${row.numbers.map(n=>String(n).padStart(2,'0')).join('/') } · `:'';
  const variant=row.variant_label?` (${row.variant_label})`:row.variants>1?` (구분 확인 중 ${row.variant}/${row.variants})`:'';
  return prefix+(row.title||row.label||'제목 미연결')+variant+(protagonist==='male'?' (남주인공·엣지)':protagonist==='female'?' (여주인공·아즈)':'');
}
export function missionDetails(row){
  return [missionTypeLabel(row.category_code??row.category),...(row.routes??[]),...(row.branches??[]).map(x=>`분기 ${x}`),...(row.ending_tags??[]),...(row.packs??[]),row.subtype,row.number_basis,row.edit_block_reason].filter(Boolean).map(value=>koreanMenuText(value,'한국어 분류·안내 미연결')).join(' · ');
}
const annotation=(row,protagonist)=>row.route_annotations?.[protagonist]??row;
export function missionLocation(row,protagonist=''){
  const locations=annotation(row,protagonist).locations??[];
  return [...new Set(locations.filter(v=>typeof v==='string'&&v.trim()).map(v=>koreanMenuText(v.trim(),'한국어 장소 미연결')))].join(' / ')||'장소 미연결';
}
export function missionEventTags(row,protagonist=''){
  return [...new Set((annotation(row,protagonist).event_series_tags??[]).filter(v=>typeof v==='string'&&v.trim()).map(v=>koreanMenuText(v.trim(),'한국어 작품명 미연결')))];
}
export function missionCanEdit(row){return row?.editable!==false;}
export function filterMissions(rows,{category='',route='',pack='',query='',allCategories=false,diagnostics=false,protagonist=''}={}){
  const text=compact(query).replace(/#/g,''),whole=allCategories&&!!text;
  return rows.filter(row=>(diagnostics||!!row.title)&&(!category||whole||missionTypeCode(row.category_code??row.category)===missionTypeCode(category))&&(!route||(row.routes??[]).includes(route))&&(!pack||(row.packs??[]).includes(pack))&&(!text||compact(missionLabel(row)+' '+missionDetails(row)+' '+missionLocation(row,protagonist)+' '+missionEventTags(row,protagonist).map(t=>'#'+t).join(' ')+' '+[missionTypeSearch(row.category_code??row.category),...(row.title_aliases??[]),...(row.routes??[]),...(row.branches??[]),...(row.ending_tags??[]),...(row.packs??[]),row.subtype,row.number_basis,row.edit_block_reason].filter(Boolean).join(' ')+' '+(annotation(row,protagonist).locations??[]).join(' ')+' '+(annotation(row,protagonist).event_series_tags??[]).join(' ')+' '+row.mission_id).includes(text)))
    .sort((a,b)=>{
      const ac=categories.indexOf(a.category),bc=categories.indexOf(b.category);
      return (ac<0?5:ac)-(bc<0?5:bc)||(parseInt(a.numbers?.[0],10)||999)-(parseInt(b.numbers?.[0],10)||999)||String(a.title??'').localeCompare(String(b.title??''),'ko')||a.mission_id.localeCompare(b.mission_id);
    });
}
