// Keep source records intact; deletion changes only the editable working copy.
export function visibleDialogues(segment) {
  return (segment?.ordered_dialogues??[]).filter(row=>row.editor_deleted!==true);
}
export function deleteDialogue(segment,id,selectedId) {
  const visible=visibleDialogues(segment),index=visible.findIndex(row=>row.dialogue_id===id);
  if(index<0)throw new Error('삭제할 대사를 찾을 수 없습니다.');
  visible[index].editor_deleted=true;
  const remaining=visibleDialogues(segment);
  if(selectedId!==id&&remaining.some(row=>row.dialogue_id===selectedId))return selectedId;
  return remaining[Math.min(index,remaining.length-1)]?.dialogue_id??null;
}
export function moveDialogue(segment,index,direction) {
  const visible=visibleDialogues(segment),target=index+direction;
  if(!visible[index]||!visible[target])return;
  const rows=segment.ordered_dialogues,a=rows.indexOf(visible[index]),b=rows.indexOf(visible[target]);
  [rows[a],rows[b]]=[rows[b],rows[a]];
}
// Filtered protagonist rows can move only when their actual neighbors match.
export function routeMoveIndex(segment,shown,index,direction) {
  const row=shown[index],next=shown[index+direction];
  if(!row||!next)return -1;
  const visible=visibleDialogues(segment),a=visible.indexOf(row),b=visible.indexOf(next);
  return a>=0&&b-a===direction?a:-1;
}
