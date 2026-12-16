import {unitRobotChoice} from './installed_catalog.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
import {zoomPercent,zoomControls} from './grid_zoom.mjs';
export function gridMarkup({map,units,selected,positionUnconfirmed=false,name,state,image}){
  if(!map)return '<p class="grid-note">이 미션의 원본 격자 맵이 연결되지 않았습니다.</p>';
  const cells=[],badges=[],labels=[],groups=new Map();
  units.filter(u=>!u.editor_deleted).forEach((u,i)=>{const key=u.x+','+u.y;if(!groups.has(key))groups.set(key,[]);groups.get(key).push({u,index:i+1});});
  for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++)cells.push(`<rect data-cell="${x},${y}" x="${x}" y="${y}" width="1" height="1" class="grid-tile ${state.showGrid===false?'no-line':''}" aria-hidden="true"/>`);
  for(let x=0;x<map.cols;x++)labels.push(`<text x="${x+.5}" y="-.25" class="grid-axis">${x}</text>`);
  for(let y=0;y<map.rows;y++)labels.push(`<text x="-.5" y="${y+.62}" class="grid-axis">${y}</text>`);
  for(const [key,members] of groups){
    const {u,index}=members[0];if(u.x<0||u.y<0||u.x>=map.cols||u.y>=map.rows)continue;
    const chosen=members.some(m=>m.u===selected),title=members.map(m=>`${name(unitRobotChoice(m.u)??m.u.team_ref)} / ${name(m.u.pilot_id)} · ${m.u.unit_instance_id}`).join('\n');
    const actor=chosen?selected:u,sprite=mapUnitImage(unitRobotChoice(actor));
    badges.push(`<g data-cell="${key}" class="grid-unit ${u.faction} ${chosen?'selected':''}" role="button" tabindex="0" aria-label="${esc(title)}"><title>${esc(title)}</title><rect x="${u.x+.08}" y="${u.y+.08}" width=".84" height=".84" rx=".15"/>${sprite?`<image href="${esc(sprite.image)}" x="${u.x-.1}" y="${u.y-.2}" width="1.2" height="1.2" preserveAspectRatio="xMidYMid meet" class="grid-sprite"/>`:''}<text x="${u.x+.5}" y="${u.y+.95}" class="${sprite?'grid-sprite-count':''}">${members.length>1?'×'+members.length:index}</text></g>`);
    if(chosen||state.showNames){const actor=chosen?selected:u,robot=name(unitRobotChoice(actor)??actor.team_ref).split(' · ')[0],pilot=name(actor.pilot_id).split(' · ')[0];const lx=Math.max(.1,Math.min(map.cols-9,u.x-3)),ly=Math.max(.05,u.y-1.2);labels.push(`<g class="grid-name"><rect x="${lx}" y="${ly}" width="8.8" height="1.02" rx=".1"/><text x="${lx+.15}" y="${ly+.4}">${esc(robot.slice(0,22))}</text><text x="${lx+.15}" y="${ly+.82}" class="grid-pilot">${esc(pilot.slice(0,22))}</text><g data-detail-unit="${esc(actor.unit_instance_id)}" class="grid-detail-button" role="button" tabindex="0" aria-label="${esc(robot)} 상세설정"><rect x="${lx+.15}" y="${ly+1.04}" width="2.8" height=".65" rx=".1"/><text x="${lx+.35}" y="${ly+1.48}">상세설정</text></g></g>`);}
  }
  const miniDots=units.filter(u=>!u.editor_deleted&&u.x>=0&&u.y>=0&&u.x<map.cols&&u.y<map.rows).map(u=>`<circle cx="${u.x+.5}" cy="${u.y+.5}" r=".55" fill="${u.faction==='enemy'?'#f76161':'#54c9ff'}" stroke="#121a34" stroke-width=".15"/>`).join('');
  const imageUrl=image?image.url:map.png;
  const layer=map.png?`<image data-map-layer data-map-source="${esc(map.png)}" ${imageUrl?`href="${esc(imageUrl)}"`:''} x="0" y="0" width="${map.cols}" height="${map.rows}" preserveAspectRatio="none"/>`:'';
  const minimap=`<div class="grid-minimap-panel"><svg data-minimap viewBox="0 0 ${map.cols} ${map.rows}" aria-label="전투맵 미니맵" role="img"><rect width="${map.cols}" height="${map.rows}" fill="#202d40"/>${layer}${miniDots}<rect data-minimap-view x="0" y="0" width="${map.cols}" height="${map.rows}" fill="none" stroke="#fff1a0" stroke-width=".3"/></svg><span>미니맵 · ${map.cols} × ${map.rows}<br>아군 <b class="minimap-ally">●</b> 적군 <b class="minimap-enemy">●</b></span></div>`;
  const tile=state.tile;
  const target=tile?`<rect x="${tile.x}" y="${tile.y}" width="1" height="1" class="grid-target"/>`:'';
  const width=`${zoomPercent(state.zoom)}%`;
  return `<div class="grid-controls"><button data-op="grid-toggle">${state.showGrid===false?'격자 켜기':'격자 끄기'}</button><button data-op="grid-names">${state.showNames?'이름 숨기기':'기체 이름 표시'}</button></div>${minimap}
    <p class="grid-note">맵 ${esc(map.map_id)} · ${map.cols}×${map.rows}칸 · ${map.png?'원본 모델·텍스처의 탑뷰. 게임 조명·효과·화면 방향은 검증 전입니다.':'격자·배치 표시 · 이 지형 이미지의 표시 방식은 아직 지원되지 않습니다.'}</p>
    <p class="grid-hint ${state.moveMode?'placement-prompt':''}" ${state.moveMode?'role="status"':''}>${state.moveMode?'변경할 배치 위치를 맵 위에서 선택해주세요':'기체를 누르면 설정을 엽니다. ×표시는 같은 칸의 조건부/복수 편성이며 각각 선택할 수 있습니다.'}</p>
    <div role="status" data-map-image-status></div>
    <div class="grid-scroll"><svg id="battle-grid" viewBox="-1 -1 ${map.cols+2} ${map.rows+2}" style="width:${width}" aria-label="전투맵 탑뷰 격자"><rect x="-1" y="-1" width="${map.cols+2}" height="${map.rows+2}" fill="#202d40"/>${layer}${cells.join('')}${badges.join('')}${labels.join('')}${target}</svg></div>
    <div class="grid-zoom-row">${zoomControls(state)}</div>
    <div class="grid-selection"><strong class="unit-name-line">${selected?unitImageMarkup(unitRobotChoice(selected),name(unitRobotChoice(selected)))+`<span>${esc(name(unitRobotChoice(selected)??selected.team_ref))}</span>`:'기체 선택 대기'}</strong><span>${selected?esc(name(selected.pilot_id))+' · '+(positionUnconfirmed?'지도 좌표 미확정':'X '+selected.x+' / Y '+selected.y):''}</span>${selected?`<button data-detail-unit="${esc(selected.unit_instance_id)}" ${selected.editor_deleted?'disabled':''}>상세설정</button>`:''}</div>`;
}
import {mapUnitImage,unitImageMarkup} from './unit_display.mjs';
