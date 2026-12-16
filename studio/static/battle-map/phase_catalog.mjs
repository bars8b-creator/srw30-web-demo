import {phaseAudit} from './phase_audit_data.mjs';
export function auditedPhaseGroups(w){
  if(w.phase_views?.some(p=>Object.hasOwn(p,'condition_stage_refs')))return w.phase_views.map(p=>structuredClone(p));
  const a=phaseAudit[w.mission_id];
  if(!a||a.stage_sha256!==w.source_snapshots?.stage?.sha256||a.preset_sha256!==w.source_snapshots?.preset?.sha256)return w.phase_views?.length?w.phase_views.map(p=>structuredClone(p)):null;
  return a.phases.map(p=>({...structuredClone(p)}));
}
export function phaseIncludesUnit(group,u){
  if(!group.table_refs)return true;
  if(u.origin==='added')return u.editor_phase?u.editor_phase===group.id:group.kind!=='opening';
  return group.unit_refs.includes(u.unit_instance_id);
}
