// Identify the source when several scripts of the same mission are editable.
const kinds={preset:'미션 준비',stage:'전투',sdemo:'데모',dlgev:'이벤트',ai:'AI'};
export function scriptContextLabel(binding){
  return [kinds[binding.kind??'stage']??'미지원 스크립트',binding.context,
    Number.isInteger(binding.line)&&binding.line>0?`${binding.line}행`:null].filter(Boolean).join(' · ');
}
