// Revision-bound refresh coordinator. Only callers holding a confirmed save
// receipt may commit. "compute" must resolve the affected chart conditions.
export function affectedRosters(dependents, roots) {
  const ids=new Set(), queue=[...roots];
  for(let i=0;i<queue.length;i++){
    const node=queue[i];
    if(ids.has(node))continue;
    ids.add(node);
    const next=Object.hasOwn(dependents,node)?dependents[node]:[];
    for(const child of next)if(!ids.has(child))queue.push(child);
  }
  return [...ids].sort();
}
export function makeRosterRefresh({compute,render}){
  let generation=0, project=null, revision=-1, changed=new Set(), controller=null, failed=false;
  async function refresh(){
    controller?.abort();
    const c=new AbortController(); controller=c; const token=++generation;
    const request={project,revision,changed:[...changed].sort(),signal:c.signal};
    const base={project,revision};
    failed=false;
    render({status:'refreshing',...base});
    try{
      const value=await compute(request);
      if(token!==generation||c.signal.aborted)return;
      changed.clear();
      render({status:'ready',...base,value});
    }catch(error){
      if(token!==generation||c.signal.aborted)return;
      failed=true;
      render({status:'error',...base,message:error?.message||'분기 편성을 다시 확인해 주세요.'});
    }
  }
  return {commit(next){
    if(!next||typeof next.project!=='string'||!next.project||!Number.isSafeInteger(next.revision)||next.revision<0||
       !Array.isArray(next.changed)||!next.changed.length||next.changed.some(id=>typeof id!=='string'||!id))return;
    if(project===next.project&&next.revision<=revision)return;
    if(project!==next.project)changed.clear();
    project=next.project;revision=next.revision;
    for(const id of next.changed)changed.add(id);
    return refresh();
  },retry(){if(failed&&changed.size)return refresh();},reset(){
    ++generation;controller?.abort();controller=null;project=null;revision=-1;changed.clear();failed=false;
    render({status:'idle'});
  }};
}

