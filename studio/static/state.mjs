export function applyText(row) {row.applied_text=row.draft_text;}
export function resetText(row) {row.draft_text=row.original_text??'';}
export function selectCharacter(row, id, expressions) {
  row.character_id=id;
  row.expression_id=expressions.find(e=>e.character_id===id)?.expression_id??null;
}
export function selectExpression(row, id) {row.expression_id=id;}
export function moveItem(items,index,direction) {
  const target=index+direction;
  if(target<0||target>=items.length)return;
  [items[index],items[target]]=[items[target],items[index]];
}
export async function saveSnapshot(document,revision,persist,current) {
  const snapshot=structuredClone(document);
  return requestForCurrent(document,revision,()=>persist(snapshot),current);
}
export async function requestForCurrent(document,revision,request,current) {
  const result=await request();
  const active=current();
  return {result,stillCurrent:active.document===document&&active.revision===revision};
}
export async function uploadForDocument(document,segment,upload,current,beforeAttach) {
  const result=await upload();
  if(current()!==document)return {result,attached:false};
  beforeAttach();
  document.imported_assets.push(result.asset);
  segment.background_asset_id=result.asset.asset_id;
  segment.background_selection={mode:'asset',asset_id:result.asset.asset_id};
  return {result,attached:true};
}
