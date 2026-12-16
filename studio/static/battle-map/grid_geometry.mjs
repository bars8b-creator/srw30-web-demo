export function tileAt(map,x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=map.cols||y>=map.rows)return null;
  return {x:Math.floor(x),y:Math.floor(y)};
}
export const tileCenter=(x,y)=>({x:x+.5,y:y+.5});
export const unitsAt=(units,x,y)=>units.filter(u=>!u.editor_deleted&&u.x===x&&u.y===y);
export const gridMapId=value=>String(value).replace(/^0+(?=\d+$)/,'');
const appearanceKey=call=>JSON.stringify([call.wave_id,call.action_id,call.call_offset,
  call.branch_path?.map(row=>[row.branch_action_id,row.branch_index]),call.table_ref]);

export function placementCallSelection(workspace,residency,group,unit,selection=null,mapId=null){
  const links=residency?.placement_links,stage=workspace.source_snapshots?.stage?.sha256;
  if(!unit||!group||!stage||!workspace.source_snapshots?.preset?.sha256||
    (group.table_refs&&!group.table_refs.includes(unit.table_ref))||links?.source?.mission_id!==workspace.mission_id||
    links.source.stage_sha256!==stage||links.source.preset_sha256!==workspace.source_snapshots?.preset?.sha256){
    return {candidates:[],selected:null,shared:false,positionProtected:false};
  }
  const all=links.calls.filter(call=>call.table_ref===unit.table_ref&&call.unit_instance_ids.includes(unit.unit_instance_id));
  const candidates=all.filter(call=>group.wave_refs.includes(call.wave_id)&&
    (mapId==null||call.map_id==null||gridMapId(call.map_id)===gridMapId(mapId)));
  const selected=selection
    ? selection.source_sha256===stage&&selection.appearance
      ? candidates.find(call=>appearanceKey(call)===appearanceKey(selection.appearance))??null
      : null
    : candidates.length===1?candidates[0]:null;
  const positionProtected=residency.protected_position_tables?.includes(unit.table_ref)??false;
  return {candidates,selected,shared:all.length>1,positionProtected,
    notice:positionProtected?'복수 호출이 공유하는 편성입니다. 실제 지도 좌표는 미확정이므로 호출별 기준 좌표를 확인하세요.':
      all.length>1?'편성의 공통 값을 바꾸면 이 표를 사용하는 모든 호출에 적용됩니다.':null};
}

function flags(unit){
  const values=new Map();
  for(const {values:pair} of unit.original_fields?.['フラグ条件']??[]){
    if(pair?.length!==2||!Number.isInteger(pair[0])||pair[0]<0||![0,1].includes(pair[1]))continue;
    const [flag,value]=pair;
    if(!values.has(flag))values.set(flag,value);
    else if(values.get(flag)!==value)values.set(flag,null);
  }
  return new Map([...values].filter(([,value])=>value!==null));
}
function waves(unit){return unit.wave_refs?.length?unit.wave_refs:unit.editor_phase?[unit.editor_phase]:[];}
function sourceMaps(context,unit){
  const map=context?.maps_by_table?.[unit.table_ref];
  return map?[map]:context?.shared_maps_by_table?.[unit.table_ref]??[];
}
function currentResidency(context,edits){
  if(!context)return null;
  const shiftedTables=new Set();
  const linksChanged=Object.keys(edits).some(key=>key.startsWith('link:'));
  for(const key of Object.keys(edits)){
    if(!key.startsWith('origin:'))continue;
    const table=context.origin_tables?.[key];
    if(!table)return null;
    shiftedTables.add(table);
  }
  if(!linksChanged)return {shiftedTables,links:context.links};
  const editable=context.editable_links??{};
  const links=[...(context.fixed_links??[])];
  for(const key of Object.keys(edits)){
    if(key.startsWith('link:')&&!Object.hasOwn(editable,key))return {shiftedTables,links:[]};
  }
  for(const [key,field] of Object.entries(editable)){
    const record=Object.hasOwn(edits,key)?edits[key]:field.original;
    const value=typeof record==='object'?record?.value:record;
    if(!Object.hasOwn(field.targets,value))return {shiftedTables,links:[]};
    const target=field.targets[value];
    if(field.source&&field.source!==target)links.push([field.source,target]);
  }
  return {shiftedTables,links};
}
function sourceResidentConflict(context,residency,unit,other,x,y){
  if(!residency||residency.shiftedTables.has(unit.table_ref)||residency.shiftedTables.has(other.table_ref))return false;
  const role=context.roles[unit.table_ref],otherRole=context.roles[other.table_ref];
  if(!role||!otherRole)return false;
  if(role===otherRole&&(role==='initial'||!residency.links.some(([a,b])=>
    waves(unit).includes(a)&&waves(other).includes(b)||waves(unit).includes(b)&&waves(other).includes(a))))return false;
  const route=flags(unit).get(206),otherRoute=flags(other).get(206);
  if(route!==undefined&&otherRoute!==undefined&&route!==otherRoute)return false;
  return ![unit,other].every(row=>{
    const before=context.positions[row.unit_instance_id];
    return before?.[0]===x&&before?.[1]===y;
  });
}
export function moveOnGrid(w,map,id,x,y,placementResidency=null){
  if(!Number.isInteger(x)||!Number.isInteger(y)||!tileAt(map,x,y))throw new Error('맵 격자 범위 안의 칸을 선택하세요.');
  const next=structuredClone(w),u=next.battle.units.find(u=>u.unit_instance_id===id&&!u.editor_deleted);
  if(!u)throw new Error('배치할 기체를 먼저 선택하세요.');
  const maps=sourceMaps(placementResidency,u);
  if(maps.length&&map.map_id!=null&&!maps.includes(gridMapId(map.map_id))){
    throw new Error(`이 편성의 원본 지도는 맵 ${maps.join(', ')}입니다. 해당 지도에서 배치하세요.`);
  }
  if(u.x===x&&u.y===y)return next;
  if(placementResidency?.protected_position_tables?.includes(u.table_ref)){
    throw new Error('복수 호출이 공유하는 편성의 실제 배치 좌표를 확정할 수 없습니다. 원본 호출의 기준 좌표를 확인하세요.');
  }
  const occupants=unitsAt(next.battle.units,x,y).filter(other=>{
    if(other===u)return false;
    const otherMaps=sourceMaps(placementResidency,other);
    return !maps.length||!otherMaps.length||otherMaps.some(id=>maps.includes(id));
  });
  const ownFlags=flags(u);
  if(occupants.some(other=>waves(u).some(wave=>waves(other).includes(wave))&&
    ![...flags(other)].some(([id,value])=>ownFlags.has(id)&&ownFlags.get(id)!==value))){
    throw new Error('같은 출현 차수의 다른 기체와 배치가 겹칩니다.');
  }
  const residency=currentResidency(placementResidency,w.battle.original_wave_edits??{});
  if(occupants.some(other=>sourceResidentConflict(placementResidency,residency,u,other,x,y))){
    throw new Error(`앞 차수의 편성이 남을 수 있는 칸 (${x}, ${y})에 다음 차수 배치가 겹칩니다.`);
  }
  u.x=x;u.y=y;return next;
}
