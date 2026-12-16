export const BGM_UPLOAD_HELP='WAV PCM 16비트 · 44.1/48kHz · 모노/스테레오 · 60MB 이하 · 5분 이하. 48kHz 스테레오 권장. 같은 채널·샘플레이트의 슬롯만 표시하며 변환 후 실제 용량을 검사합니다. 반복 슬롯은 업로드한 음원 전체를 반복합니다.';
export function attachUploadedBgm(document,segment,asset){
 if(asset?.kind!=='audio'||asset.audio_kind!=='bgm'||!/^audio\.user\.[0-9a-f]{32}$/.test(asset.asset_id))throw new Error('올바른 업로드 BGM이 아닙니다.');
 document.imported_assets??=[];
 if(!document.imported_assets.some(a=>a.asset_id===asset.asset_id))document.imported_assets.push(asset);
 segment.bgm_selection={mode:'uploaded',asset_id:asset.asset_id};
}
export function bindBgmReplacement(asset,binding){
 if(asset?.audio_kind!=='bgm'||binding?.mode!=='replace_bgm_slot'||!Number.isInteger(binding.numeric_code))throw new Error('교체할 BGM 슬롯을 목록에서 선택하세요.');
 asset.game_binding=structuredClone(binding);asset.game_code=binding.code_raw;asset.game_binding_status='SELECTED_REPLACEMENT';
}
