const fingerprint=value=>JSON.stringify(value,(_,item)=>item instanceof Set?[...item].sort():item);

// Native input may run a microtask checkpoint between DOM listeners. Keep the
// before state in the capture phase and compare after the target handler has
// run, in the bubble phase of the SAME event, without scheduling a microtask.
export function observeEditMutations({root,match,enabled=()=>true,getOwner,getRevision=()=>0,getValue,onChange}){
 const pending=new WeakMap();
 const capture=event=>{
  if(!enabled()||!match(event))return;
  const owner=getOwner();if(owner==null)return;
  pending.set(event,{owner,revision:getRevision(),before:structuredClone(getValue())});
 };
 const bubble=event=>{
  const record=pending.get(event);pending.delete(event);
  if(!record||!enabled()||record.owner!==getOwner()||record.revision!==getRevision())return;
  if(fingerprint(record.before)!==fingerprint(getValue()))onChange(record.before,record.owner);
 };
 for(const kind of ['input','change','click']){
  root.addEventListener?.(kind,capture,true);root.addEventListener?.(kind,bubble,false);
 }
 return ()=>{for(const kind of ['input','change','click']){root.removeEventListener?.(kind,capture,true);root.removeEventListener?.(kind,bubble,false)}};
}
