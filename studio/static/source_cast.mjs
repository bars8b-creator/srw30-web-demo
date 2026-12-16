import {getCast} from './cast.mjs';

// Display-only resolution: never rewrite source rows or a user's cast choice.
export function createSourceResolver(catalog) {
  const characters=new Map(),originals=new Map(),expressions=new Map();
  for(const character of catalog.characters??[]) {
    const pid=character.binding_candidate?.pid;
    if(!pid)continue;
    if(!characters.has(pid))characters.set(pid,[]);
    characters.get(pid).push(character.character_id);
    if(character.original_source_actor===true)originals.set(pid,originals.has(pid)?null:character.character_id);
  }
  for(const expression of catalog.expressions??[]) {
    if(expression.binding_status==='NOT_IN_CURRENT_INSTALL')continue;
    const key=JSON.stringify([expression.character_id,Number(expression.slot)]);
    if(expressions.has(key))expressions.set(key,null);
    else expressions.set(key,expression.expression_id);
  }
  return row=>{
    if(row?.origin!=='source'||row.source_pid==='pid_MUZIN'||row.character_id!=null||Array.isArray(row.cast))return null;
    const slot=Number(row.source_slot);
    if(originals.has(row.source_pid)) {
      const character_id=originals.get(row.source_pid);
      if(!character_id)return null;
      return {character_id,expression_id:expressions.get(JSON.stringify([character_id,slot]))??null};
    }
    const candidates=characters.get(row.source_pid)??[];
    // Installed NW includes placeholder rows sharing a PID. Require a unique
    // exact image slot among those rows; never select the first duplicate.
    const matches=candidates.length>1?candidates.filter(id=>expressions.get(JSON.stringify([id,slot]))):candidates;
    if(matches.length!==1)return null;
    const character_id=matches[0];
    const expression_id=expressions.get(JSON.stringify([character_id,slot]))??null;
    return {character_id,expression_id};
  };
}

export function sourceRowView(row,resolve) {
  const binding=resolve?.(row);
  return binding?{...row,...binding}:row;
}

export function materializeSourceCast(row,resolve) {
  const view=sourceRowView(row,resolve);
  if(view!==row) {
    row.character_id=view.character_id;row.expression_id=view.expression_id;
    row.cast=getCast(view);
  }
}
