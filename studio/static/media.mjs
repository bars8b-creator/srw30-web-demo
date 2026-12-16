import {visibleDialogues} from './dialogue_actions.mjs';

export function toggleSegment(selection,id) {
  return {segment:id,row:null,expanded:selection.segment===id?selection.expanded===false:true};
}
export function restoreSelection(demo) {
  const state=demo.editor_state??{},segments=demo.ordered_segments??[];
  const segment=segments.find(s=>s.segment_id===state.segment)??segments[0];
  const expanded=state.expanded!==false;
  const rows=visibleDialogues(segment);
  const row=expanded&&state.row!==null?(rows.find(r=>r.dialogue_id===state.row)??rows[0]):null;
  return {...state,segment:segment?.segment_id??null,row:row?.dialogue_id??null,expanded};
}
export function previewAsset(assets,kind,code,context,resource) {
  const evidence=resource?.cue_evidence;
  const rows=assets.filter(a=>a.kind==='audio'&&a.audio_kind===kind&&a.code_raw===code&&
    a.binding_status==='STATIC_WAVEFORM_MATCH'&&
    (a.binding_scope==='installed_audio_library'?
      evidence?.binding_scope===a.binding_scope&&!!a.sha256&&a.sha256===evidence.preview_sha256&&
      !!a.install_sha256&&a.install_sha256===context?.install_sha256&&a.install_sha256===evidence.install_sha256&&
      !!a.native_exe_sha256&&a.native_exe_sha256===context?.exe_sha256&&a.native_exe_sha256===evidence.exe_sha256:
      a.mission_id===context?.mission_id&&a.mission_sha256===context?.mission_sha256)&&
    evidence?.status==='STATIC_CUE_TABLE_MATCH'&&
    Number.isInteger(a.cue_id)&&a.cue_id===evidence.cue_id&&
    (a.source_kind==='native_sound_member_map'?
      kind==='sfx'&&!!a.source_evidence_sha256&&a.source_evidence_sha256===evidence.sha256&&
      a.source_evidence_path===evidence.path&&!!a.native_exe_sha256&&a.native_exe_sha256===context.exe_sha256&&
      !!a.install_sha256&&a.install_sha256===context.install_sha256:
      !!a.source_acb_sha256&&a.source_acb_sha256===evidence.sha256));
  return rows.length===1?rows[0]:null;
}
export function audioCode(kind,target) {
  return target[kind+'_selection']?.mode==='source_code'?target[kind+'_selection'].code_raw:
    target['source_'+kind+'_code']??null;
}
export function audioPreviewMarkup(kind,asset,previewURL=null) {
  const label=kind==='bgm'?'BGM':'효과음';
  return `<div class="audio-preview">`+
    (asset?`<audio id="${kind}-audio" controls preload="metadata" aria-label="${label} 미리듣기" src="${previewURL??'/api/audio?id='+encodeURIComponent(asset.asset_id)}"></audio><p class="hint">${Number(asset.duration_seconds).toFixed(2)}초 · ${previewURL?'업로드 '+label:'설치 음원'} 미리듣기</p>`:
    `<p class="hint">선택한 코드의 음원이 아직 연결되지 않았습니다. 목록에서 연결된 음원을 선택하세요.</p>`)+`</div>`;
}
export function mediaDescription(document,kind,code) {
  return document?.media_annotations?.[kind]?.[code]??{name:'',description:''};
}
export function annotateMedia(document,kind,code,name,description) {
  document.media_annotations??={};document.media_annotations[kind]??={};
  document.media_annotations[kind][code]={name:name.trim(),description:description.trim()};
}
