const POSITIONS=Object.freeze(['left','center','right']);
const SOURCE_POSITION=Object.freeze({WPos_a:'left',WPos_b:'center',WPos_c:'right'});

function sourcePosition(row) {
  const raw=typeof row?.raw_row==='string'?row.raw_row:'';
  const match=raw.match(/\b(WPos_[abc])\b/u);
  return match?SOURCE_POSITION[match[1]]:null;
}

function validateCast(cast) {
  if(!Array.isArray(cast))throw new TypeError('cast must be an array');
  if(cast.length>3)throw new RangeError('cast supports at most 3 members');
  const seen=new Set();
  for(const member of cast) {
    if(!member||!POSITIONS.includes(member.position))throw new TypeError('invalid cast position');
    if(seen.has(member.position))throw new TypeError('duplicate cast position');
    seen.add(member.position);
    if(member.character_id==null||member.character_id==='')throw new TypeError('cast member requires a character');
    if(member.expression_id===undefined)throw new TypeError('cast member requires an expression_id field');
  }
  return cast;
}

function readLegacy(row) {
  if(row?.character_id==null||row.character_id==='')return [];
  return [{position:sourcePosition(row)??'left',character_id:row.character_id,expression_id:row.expression_id??null}];
}

export function getCast(row) {
  if(!row)return [];
  if(!Array.isArray(row.cast))return readLegacy(row);
  const result=[],seen=new Set();
  for(const member of row.cast) {
    if(result.length===3)break;
    if(!member||!POSITIONS.includes(member.position)||seen.has(member.position)||member.character_id==null||member.character_id===''||member.expression_id===undefined)continue;
    seen.add(member.position);
    result.push({position:member.position,character_id:member.character_id,expression_id:member.expression_id??null});
  }
  return result;
}

function primary(cast,row) {
  const preferred=sourcePosition(row);
  if(preferred) {
    const original=cast.find(member=>member.position===preferred);
    if(original)return original;
  }
  return [...cast].sort((a,b)=>POSITIONS.indexOf(a.position)-POSITIONS.indexOf(b.position))[0]??null;
}

function store(row,cast) {
  validateCast(cast);
  row.cast=cast;
  const first=primary(cast,row);
  row.character_id=first?.character_id??null;
  row.expression_id=first?.expression_id??null;
}

function defaultExpression(characterId,expressions) {
  return expressions.find(expression=>expression.character_id===characterId)?.expression_id??null;
}

function validateExpression(characterId,expressionId,expressions) {
  if(expressionId==null)return;
  if(!expressions.some(expression=>expression.character_id===characterId&&expression.expression_id===expressionId))
    throw new TypeError('expression does not belong to cast character');
}

export function setCastCharacter(row,position,characterId,expressions=[]) {
  if(!row||typeof row!=='object')throw new TypeError('row is required');
  if(!POSITIONS.includes(position))throw new TypeError('invalid cast position');
  if(!Array.isArray(expressions))throw new TypeError('expressions must be an array');
  const cast=getCast(row).filter(member=>member.position!==position);
  if(characterId!=null) {
    if(characterId==='')throw new TypeError('character id must be null or non-empty');
    const expressionId=defaultExpression(characterId,expressions);
    cast.push({position,character_id:characterId,expression_id:expressionId});
    cast.sort((a,b)=>POSITIONS.indexOf(a.position)-POSITIONS.indexOf(b.position));
  }
  store(row,cast);
}

export function setCastExpression(row,position,expressionId,expressions) {
  if(!POSITIONS.includes(position))throw new TypeError('invalid cast position');
  const cast=getCast(row);
  const member=cast.find(item=>item.position===position);
  if(!member)throw new TypeError('cast position has no character');
  if(expressionId!=null&&expressions!==undefined) {
    if(!Array.isArray(expressions))throw new TypeError('expressions must be an array');
    validateExpression(member.character_id,expressionId,expressions);
  }
  member.expression_id=expressionId??null;
  store(row,cast);
}

export function chorusMode(row) {return getCast(row).length>=2;}

export function editorCastPositions(row){
  const stored=row?.editor_cast_positions;
  if(Array.isArray(stored)&&stored.length>=1&&stored.length<=3&&new Set(stored).size===stored.length&&stored.every(p=>POSITIONS.includes(p))&&getCast(row).every(m=>stored.includes(m.position)))return [...stored];
  const cast=getCast(row);return cast.length?cast.map(m=>m.position):[sourcePosition(row)??'left'];
}
export function addCastEditor(row){
  const positions=editorCastPositions(row);if(positions.length>=3)throw new RangeError('최대 3인까지 추가할 수 있습니다.');
  positions.push(POSITIONS.find(p=>!positions.includes(p)));row.editor_cast_positions=positions;
}
export function moveCastPosition(row,from,to){
  const positions=editorCastPositions(row);
  if(!POSITIONS.includes(to)||!positions.includes(from)||(from!==to&&positions.includes(to)))throw new TypeError('duplicate or invalid cast position');
  const cast=getCast(row);const member=cast.find(m=>m.position===from);if(member)member.position=to;
  store(row,cast);row.editor_cast_positions=positions.map(p=>p===from?to:p);
}
export function removeCastEditor(row,position){
  const positions=editorCastPositions(row);if(positions.length<=1)throw new RangeError('기본 인물 편집은 하나 이상 유지합니다.');
  store(row,getCast(row).filter(m=>m.position!==position));row.editor_cast_positions=positions.filter(p=>p!==position);
}
export function resetDialogue(row){
  row.draft_text=row.original_text??'';row.applied_text=row.original_text??'';
  row.character_id=null;row.expression_id=null;
  for(const key of ['cast','editor_cast_positions','dialogue_mode','speech_format'])delete row[key];
  row.sfx_selection={mode:'none',asset_id:null};
  delete row.sfx_timing;
}
