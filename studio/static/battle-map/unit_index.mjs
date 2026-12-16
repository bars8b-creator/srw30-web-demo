import {robotInfoButton} from './robot_info.mjs';
import {unitsForGroup} from './battle_state.mjs';
import {koreanName,unitImageMarkup} from './unit_display.mjs';
import {catalogEntry,unitRobotChoice} from './installed_catalog.mjs';
import {referenceSearchNames} from '../menu-korean-labels.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Display-only curated tags. Exact source IDs, never written into the battle document.
// Sources: installed preset comments + official SRW30 unit sheets/character pages.
// https://srw30-thirty.suparobo.jp/TKaAFd3sBb/wp-content/themes/srw30/assets/data/data001.pdf
// https://srw30-thirty.suparobo.jp/character/char10/ ; /original/
const tags={
  rid_COMV_1:['초전자 로보 컴배틀러 V','컴배틀러'],
  rid_BCRS_C:['초전자 로보 컴배틀러 V','배틀 크래셔'],
  rid_BCRT_C:['초전자 로보 컴배틀러 V','배틀 크래프트'],
  rid_BJET_C:['초전자 로보 컴배틀러 V','배틀 제트'],
  rid_BMRN_C:['초전자 로보 컴배틀러 V','배틀 마린'],
  rid_BTNK_C:['초전자 로보 컴배틀러 V','배틀 탱크'],
  rid_DRIST_1:['슈퍼로봇대전 30 오리지널','드라이스트레가'],
  rid_DRIST_Z:['슈퍼로봇대전 30 오리지널','드라이스트레가'],
  rid_HUCH30_R1:['슈퍼로봇대전 30 오리지널','휴케바인 30'],
  rid_HUCH30_L1:['슈퍼로봇대전 30 오리지널','휴케바인 30'],
  rid_T17_K1:['극장판 마징가 Z / INFINITY','이치나나식 17식'],
  rid_GDOGA_1:['기동전사 건담 역습의 샤아','기라 도가'],
  rid_JDEK_0:['용자경찰 제이데커','제이데커'],
  rid_JDEK_1:['용자경찰 제이데커','제이데커'],
  rid_DEK_C:['용자경찰 제이데커','데커드'],
  rid_JROD_C:['용자경찰 제이데커','제이로더'],
  rid_DMGN_Z:['용자경찰 제이데커','데스마그네'],
  rid_DMGN_S1:['용자경찰 제이데커','데스마그네']
};
export function unitPresentation(w,u){
  const name=id=>koreanName(w,id);
  const robot=name(unitRobotChoice(u)??u.team_ref),entry=catalogEntry(w,unitRobotChoice(u));
  const isMod=/^\[(?:VXT|Y)\]/i.test(robot);
  return {robot,pilot:u.pilot_id?name(u.pilot_id):'파일럿 미연결 · 조건부 편성',
    series:entry?.series??tags[u.robot_id]?.[0]??'참전작 미분류',
    aliases:[tags[u.robot_id]?.[1],isMod?entry?.series:null,
      ...(u.robot_id?[referenceSearchNames({id:entry?.robot_id??entry?.id??u.robot_id,robot_handle:entry?.handle??u.robot_handle},entry?.name)]:[]),
      ...(u.pilot_id?[referenceSearchNames({id:u.pilot_id},catalogEntry(w,u.pilot_id)?.name)]:[])].filter(Boolean).join(' ')};
}
export function groupUnitIndex(w,wave,query='',includeDeleted=false){
  const q=query.trim().toLocaleLowerCase(),groups=new Map();
  for(const u of unitsForGroup(w,wave,includeDeleted)){
    const p=unitPresentation(w,u);
    if(q&&![p.robot,p.pilot,p.series,p.aliases,u.robot_id,u.pilot_id,u.team_ref,u.unit_instance_id,w.catalog_labels?.[u.robot_id],w.catalog_labels?.[u.pilot_id],catalogEntry(w,unitRobotChoice(u))?.name,catalogEntry(w,u.pilot_id)?.name].join(' ').toLocaleLowerCase().includes(q))continue;
    if(!groups.has(p.series))groups.set(p.series,[]);groups.get(p.series).push(u);
  }
  return [...groups].map(([series,units])=>({series,units})).sort((a,b)=>
    (a.series==='참전작 미분류')-(b.series==='참전작 미분류')||a.series.localeCompare(b.series,'ko'));
}
export function selectIndexUnit(w,state,id){
  const u=unitsForGroup(w,state.wave,state.showDeleted).find(u=>u.unit_instance_id===id);
  if(!u)throw new Error('현재 배치에 속한 기체를 선택하세요.');
  state.unit=id;state.settings='unit';state.tile=state.placementResidency?.protected_position_tables?.includes(u.table_ref)?null:{x:u.x,y:u.y};state.moveMode=false;state.indexOpen=false;
  return state;
}
export function unitIndexMarkup(w,state){
  const groups=groupUnitIndex(w,state.wave,state.indexMode==='list'?'':state.unitQuery??'',state.showDeleted);
  const count=groups.reduce((sum,g)=>sum+g.units.length,0),open=!!state.indexOpen;
  return `<section class="unit-index" aria-label="배치기체 편집하기"><label for="battle-unit-search">배치기체 편집하기</label>
    <div class="unit-index-controls"><input id="battle-unit-search" role="combobox" aria-haspopup="dialog" aria-autocomplete="list" aria-expanded="${open}" aria-controls="battle-unit-results" value="${esc(state.unitQuery??'')}" placeholder="기체명 · 파일럿 · 참전작 검색" autocomplete="off"><button data-op="unit-search">검색</button><button data-op="unit-list" aria-expanded="${open&&state.indexMode==='list'}">목록</button></div>
    <div id="battle-unit-results" class="unit-index-results" role="dialog" aria-label="배치기체 편집하기 결과" ${open?'':'hidden'}><div class="unit-index-summary"><strong>${state.indexMode==='list'?'현재 배치 목록':'검색 결과'} · ${count}개 편성</strong><button data-op="unit-index-close" aria-label="배치기체 편집하기 닫기">닫기</button></div>
    <p class="unit-index-hint">목록에서 선택하거나 맵의 기체 표식을 직접 누르세요. 같은 칸의 여러 편성은 각각 선택할 수 있습니다.</p>
    ${groups.map(g=>`<section class="unit-work-group"><h4><span class="unit-work-tag">${esc(g.series)}</span><small>${g.units.length}개</small></h4><div class="battle-units">${g.units.map(u=>{const p=unitPresentation(w,u);return `<div class="battle-unit-row"><button data-unit="${esc(u.unit_instance_id)}" class="battle-unit ${u.unit_instance_id===state.unit?'selected':''}" title="${esc(p.robot)} / ${esc(p.pilot)}"><strong class="unit-name-line">${unitImageMarkup(unitRobotChoice(u),p.robot)}<span>${esc(p.robot)} <span class="unit-pilot">/ ${esc(p.pilot)}</span></span></strong><small>${state.placementResidency?.protected_position_tables?.includes(u.table_ref)?'지도 좌표 미확정':`(${u.x}, ${u.y})`} · ${u.origin==='source'?'(원본 편성)':'(추가 편성)'}${u.editor_deleted?' · 삭제 초안':''}</small></button><div class="battle-unit-row-actions">${robotInfoButton(unitRobotChoice(u),p.robot)}<button class="battle-unit-details" data-detail-unit="${esc(u.unit_instance_id)}" ${u.editor_deleted?'disabled':''} aria-label="${esc(p.robot)} 상세설정">상세설정</button></div></div>`;}).join('')}</div></section>`).join('')||'<p class="unit-index-empty">검색 조건에 맞는 편성이 없습니다.</p>'}</div></section>`;
}
