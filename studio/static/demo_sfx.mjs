export const SFX_TIMINGS=[['before','대사 전 · 소리가 끝난 뒤 대사 표시'],['start','대사와 동시 · 표시 시작에 맞춰 재생'],['after','대사 후 · 대사를 넘긴 뒤 재생']];
export const SOUND_UPLOAD_HELP='WAV PCM 16비트 · 44.1/48kHz · 모노 또는 스테레오 · 10MB 이하 · 30초 이하';
export function bindReplacement(asset,binding){
  if(binding?.mode!=='replace_sfx_slot'||!Number.isInteger(binding.numeric_code))throw new Error('교체 슬롯을 목록에서 선택하세요.');
  asset.game_binding=structuredClone(binding);asset.game_code=binding.code_raw;asset.game_binding_status='SELECTED_REPLACEMENT';
}
export function attachUploadedSound(document,row,asset){
  if(asset?.kind!=='audio'||asset.audio_kind!=='sfx'||!/^audio\.user\.[0-9a-f]{32}$/.test(asset.asset_id))throw new Error('올바른 업로드 효과음이 아닙니다.');
  document.imported_assets??=[];
  if(!document.imported_assets.some(a=>a.asset_id===asset.asset_id))document.imported_assets.push(asset);
  row.sfx_selection={mode:'uploaded',asset_id:asset.asset_id};
  row.sfx_timing??='start';
}
