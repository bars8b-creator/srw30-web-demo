// In-memory only: switching an owning document explicitly starts a new timeline.
export function createEditHistory({limit=80}={}){
 let owner=null,past=[],future=[];
 const valid=key=>key===owner;
 return {
  reset(key){owner=key;past=[];future=[]},
  push(value,key=owner){if(!valid(key))return false;past.push(structuredClone(value));if(past.length>limit)past.shift();future=[];return true},
  undo(value,key=owner){if(!valid(key)||!past.length)return null;future.push(structuredClone(value));return past.pop()},
  redo(value,key=owner){if(!valid(key)||!future.length)return null;past.push(structuredClone(value));return future.pop()},
  get size(){return past.length},get canUndo(){return !!past.length},get canRedo(){return !!future.length}
 };
}
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
// A campaign operation may affect several missions or chart topology. Such an
// operation belongs to the chart, never to a single intermission document.
export function missionHistoryAvailable(project,missionId,action){
 const previous=project?.[action]?.at(-1),current=project?.state;
 if(!previous||!current||!['undo','redo'].includes(action))return false;
 const without=state=>{const copy=structuredClone(state);if(copy.missions)delete copy.missions[missionId];return copy};
 return canonical(current.missions?.[missionId])!==canonical(previous.missions?.[missionId])&&canonical(without(current))===canonical(without(previous));
}
