import {unitsForGroup} from './battle_state.mjs';
import {gridMapId,unitsAt,moveOnGrid,tileAt} from './grid_geometry.mjs';
import {selectIndexUnit} from './unit_index.mjs';

export function startPlacement(w,state){
  const unit=unitsForGroup(w,state.wave).find(u=>u.unit_instance_id===state.unit);
  if(!unit)throw Error('배치할 기체를 먼저 선택하세요.');
  if(state.placementResidency?.protected_position_tables?.includes(unit.table_ref))
    throw Error('이 편성의 지도 좌표를 확정할 수 없습니다. 원본 호출의 기준 좌표를 확인하세요.');
  state.moveMode=true;state.settings='unit';state.indexOpen=false;
}
export function clickGridTile(w,map,state,x,y,visibleUnits=unitsForGroup(w,state.wave)){
  if(map?.map_id!=null&&state.mapId&&gridMapId(map.map_id)!==gridMapId(state.mapId)){
    throw Error('지도가 바뀌었습니다. 현재 지도에서 칸을 다시 선택하세요.');
  }
  if(!map||!Number.isInteger(x)||!Number.isInteger(y)||!tileAt(map,x,y))throw Error('맵 격자 범위 안의 칸을 선택하세요.');
  if(state.moveMode){
    startPlacement(w,state);
    const next=moveOnGrid(w,map,state.unit,x,y,state.placementResidency);
    state.tile={x,y};state.moveMode=false;state.settings='unit';return next;
  }
  state.tile={x,y};state.indexOpen=false;
  const occupants=unitsAt(visibleUnits,x,y);
  if(occupants.length===1)selectIndexUnit(w,state,occupants[0].unit_instance_id);
  else{state.unit=null;state.settings='cell';}
  return null;
}
