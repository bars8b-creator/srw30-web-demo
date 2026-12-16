export function battleTabState(mission,document){
  if(mission?.battle_availability==='NONCOMBAT')return {kind:'NONCOMBAT',message:mission.battle_message};
  if(mission?.connected===false)return {kind:'UNCONFIRMED',message:mission.battle_message||mission.reason};
  if(!document||mission&&mission.mission_id!==document.battle_workspace?.mission_id)return {kind:'LOAD_REQUIRED',message:'전투 원본을 먼저 연결하세요.'};
  return {kind:'READY',message:''};
}
