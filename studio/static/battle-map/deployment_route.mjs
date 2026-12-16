// Flag 206 is read only for the source-authored EDGE/AZU counterpart rows.
function sourcePilot(unit,flags){
  if(unit.origin!=='source'||!unit.table_ref)return unit.pilot_id;
  if(unit.table_ref.startsWith('ENEMY_TBL_'))return unit.original_fields?.['パイロット']?.[0]?.values?.[0];
  const teams=unit.team_candidates??[];
  const sameFlags=teams.filter(team=>JSON.stringify(team.flag_pairs)===JSON.stringify(flags));
  if(sameFlags.length===1)return sameFlags[0].pilot_id;
  return teams.length===1?teams[0].pilot_id:null;
}
export function deploymentRoute(unit){
  const flags=(unit.original_fields?.['フラグ条件']??[]).map(f=>f.values);
  const route=flags.filter(v=>v?.[0]===206);
  if(route.length!==1||![0,1].includes(route[0][1]))return null;
  if(!['pid_EDGE','pid_EDGE_Z','pid_AZU','pid_AZU_Z'].includes(sourcePilot(unit,flags)))return null;
  return route[0][1]===1?'male':'female';
}
export function deploymentVisible(w,unit){
  const route=w.editor_story_protagonist;
  const owner=deploymentRoute(unit);
  return !['male','female'].includes(route)||!owner||owner===route;
}
