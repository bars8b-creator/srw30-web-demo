// A connection is confirmed by the server, not by a folder selection or a path.
const schema='SRWStudio.InfinityNames/1';
const empty=status=>({schema,status,robots:{},pilots:{},variants:{}});
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=value=>typeof value==='string'&&value.trim()!=='';
function validPool(pool){
 if(!record(pool))return false;
 // null is the server's explicit unresolved/conflicting identity, not a missing table.
 return Object.values(pool).every(entry=>entry===null||
  (record(entry)&&text(entry.name)&&(entry.aliases===undefined||
   (Array.isArray(entry.aliases)&&entry.aliases.every(alias=>typeof alias==='string')))));
}
export function validReferenceNames(value){
 if(value?.schema!==schema)return false;
 if(value.status==='PENDING'||value.status==='UNAVAILABLE')
  return value.revision===undefined&&[value.robots,value.pilots,value.variants].every(pool=>record(pool)&&!Object.keys(pool).length);
 return (value.status===undefined||value.status==='READY')&&text(value.revision)&&
  [value.robots,value.pilots,value.variants].every(validPool);
}

export function createReferenceNameReload({fetchNames,publish}){
 let state={generation:0,request:0,phase:'IDLE',error:null,revision:null};
 const current=ticket=>ticket?.generation===state.generation&&ticket.request===state.request;
 function emit(ticket,phase,table,error=null){
  if(!current(ticket))return null;
  const next=Object.freeze({...ticket,phase,error,revision:table.revision??null});
  state=next;
  // A valid, unchanged revision may legitimately return false from setReferenceNames.
  publish(next,table);
  return current(ticket)?next:null;
 }
 async function start(generation){
  const ticket={generation,request:state.request+1};
  state=ticket;
  if(!emit(ticket,'PENDING',empty('PENDING')))return null;
  const fail=reason=>emit(ticket,'UNAVAILABLE',empty('UNAVAILABLE'),reason);
  let response,value;
  try{response=await fetchNames();}catch{return fail('NETWORK');}
  if(!current(ticket))return null;
  if(!response?.ok)return fail('HTTP');
  try{value=await response.json();}catch{return fail('JSON');}
  if(!current(ticket))return null;
  if(!validReferenceNames(value)||value.status==='PENDING')return fail('SCHEMA');
  if(value.status==='UNAVAILABLE')return fail('UNAVAILABLE');
  return emit(ticket,'READY',value);
 }
 return {
  get state(){return state;},
  current,
  confirm:(registered=true)=>registered?start(state.generation+1):Promise.resolve(null),
  retry:(ticket=state)=>current(ticket)?start(state.generation):Promise.resolve(null)
 };
}

