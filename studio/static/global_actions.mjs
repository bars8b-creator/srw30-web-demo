import {applyText} from './state.mjs';

export function applyPendingBodies(document){
  if(!document)throw new Error('먼저 미션 또는 저장한 프로젝트를 여세요.');
  const rows=Object.values(document.demos??{}).flatMap(d=>d.ordered_segments??[])
    .flatMap(s=>s.ordered_dialogues??[]).filter(r=>!r.editor_deleted&&r.draft_text!==r.applied_text);
  if(rows.some(r=>typeof r.draft_text!=='string'))throw new Error('대사 본문 초안을 확인하세요.');
  rows.forEach(applyText);return rows.length;
}

export function saveAsPayload(document,name,targetProjectId=''){
  if(!document)throw new Error('먼저 미션 또는 저장한 프로젝트를 여세요.');
  if(typeof name!=='string'||!name.trim())throw new Error('프로젝트 제목을 입력하세요.');
  return {document:structuredClone(document),name:name.trim(),...(targetProjectId?{target_project_id:targetProjectId}:{})};
}

export async function applyProjectToGame({check,applyDrafts,capture,stillCurrent,save,prepare,apply}){
  await check();applyDrafts();const owner=capture();
  const ensureCurrent=()=>{if(!stillCurrent(owner))throw new Error('대기 중 편집 내용이 바뀌었습니다. 현재 내용으로 게임 적용을 다시 실행하세요.');};
  await save();ensureCurrent();await prepare();ensureCurrent();return apply();
}
