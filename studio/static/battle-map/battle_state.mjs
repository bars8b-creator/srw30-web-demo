import {createEditHistory} from '../edit-history.mjs';
import {auditedPhaseGroups,phaseIncludesUnit} from './phase_catalog.mjs';
import {deploymentVisible} from './deployment_route.mjs';
export const fieldsForUnit=u=>u.faction==='enemy'?['robot_id','pilot_id','faction','x','y','parts']:['robot_id','pilot_id','faction','x','y'];
export function integerInput(value){
  if(typeof value!=='string'||!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value))||Number(value)>2147483647)throw new Error('0 이상의 정수를 입력하세요.');
  return Number(value);
}
export function createHistory(){
  const history=createEditHistory({limit:20});let owner=null;const key=d=>JSON.stringify([d.project_id,d.mission_id]);return {push(d){const next=key(d);if(owner!==next){owner=next;history.reset(owner);}history.push(d,owner);},undo(d){return history.undo(d,key(d))??d},redo(d){return history.redo(d,key(d))??d},get size(){return history.size},get redoSize(){return history.canRedo?1:0}};
}
export function replaceWorkspace(document,workspace,history){
  history?.push(document);const result=structuredClone(document);result.battle_workspace=structuredClone(workspace);return result;
}
export function actionRows(nodes,depth=0){
  return nodes.flatMap(action=>[{action,depth},...(action.branches??[]).flatMap(b=>actionRows(b.ordered_actions,depth+1))]);
}
export function filteredIDs(ids,query,labels={}){const q=query.trim().toLowerCase();return ids.filter(id=>(id+' '+(labels[id]??'')).toLowerCase().includes(q));}
export const factionLabel=value=>({ally:'아군',enemy:'적군',unknown:'진영 미확정'}[value]??'진영 미확정');
export function mapGroups(w){
  const phases=auditedPhaseGroups(w);if(phases)return phases;
  const initial=new Set(w.battle.initial_wave_refs??[]);
  return [...(initial.size?[{id:'@initial',label:'초기배치 · 출격 준비 포함',wave_refs:[...initial]}]:[]),
    ...w.battle.waves.filter(v=>!initial.has(v.wave_id)).map(v=>({id:v.wave_id,label:v.label,wave_refs:[v.wave_id]}))];
}
export function unitsForGroup(w,id,includeDeleted=false){
  const group=mapGroups(w).find(g=>g.id===id);if(!group)return [];
  const refs=new Set(group.wave_refs);
  return w.battle.units.filter(u=>deploymentVisible(w,u)&&(includeDeleted||!u.editor_deleted)&&u.wave_refs.some(ref=>refs.has(ref))&&phaseIncludesUnit(group,u));
}
export function selectMapGroup(w,state,id){
  const group=mapGroups(w).find(g=>g.id===id);
  if(!group)throw new Error('연결된 배치 차수를 찾을 수 없습니다.');
  state.wave=id;state.unit=null;state.tile=null;state.moveMode=false;
  state.settings=state.settings==='stages'?'stages':'unit';state.unitQuery='';state.action=null;state.indexOpen=false;state.indexMode='search';
  state.event=w.battle.waves.find(v=>group.wave_refs.includes(v.wave_id))?.event_ref??null;
  return state;
}
export function sortieLinksForGroup(w,id){
  const ids=new Set(unitsForGroup(w,id,true).map(u=>u.unit_instance_id));
  return (w.battle.event_sortie_links??[]).map(link=>({...structuredClone(link),unit_refs:link.unit_refs.filter(ref=>ids.has(ref))})).filter(link=>link.unit_refs.length);
}
